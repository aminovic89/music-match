const db = require('../database/db');
const { sendMatchEmail } = require('./email');
const { computeMatchScore } = require('@music-match/shared/src/scoring');

const DAILY_MATCH_LIMIT = parseInt(process.env.DAILY_MATCH_LIMIT || '5', 10);
// Le score est calculé pour tout le vivier, puis on garde les meilleurs. Au-delà
// de 1000 profils éligibles, seuls les plus récents sont notés.
const DISCOVER_POOL_SIZE = 1000;
const DISCOVER_RESULT_SIZE = 20;
const MAX_SHARED_ARTISTS = 5;
const MAX_SHARED_MOODS = 3;
const MAX_PROFILE_ARTISTS = 8;

class MatchingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Clampe le score dans [0, 1] — la similarité cosinus peut légèrement dépasser 1
// à cause de l'arrondi flottant, ce qui violerait le CHECK constraint en base.
function clampScore(score) {
  return Math.min(1, Math.max(0, score));
}

// Intersection insensible à la casse ; on garde la casse et l'ordre du candidat.
function sharedItems(mine, theirs, max) {
  if (!Array.isArray(mine) || !Array.isArray(theirs) || mine.length === 0) return [];
  const mySet = new Set(mine.filter((x) => typeof x === 'string').map((x) => x.trim().toLowerCase()));
  const seen = new Set();
  const out = [];
  for (const item of theirs) {
    if (typeof item !== 'string') continue;
    const key = item.trim().toLowerCase();
    if (!mySet.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

async function getMusicProfile(userId) {
  const result = await db.query(
    `SELECT top_genres, top_artists, avg_energy, avg_valence, avg_tempo, top_moods
     FROM music_profiles WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

async function getDiscoverCandidates(userId) {
  const meResult = await db.query(
    `SELECT intent, gender, looking_for FROM users WHERE id = $1`,
    [userId]
  );
  if (meResult.rows.length === 0) {
    throw new MatchingError(404, 'Utilisateur introuvable');
  }
  const me = meResult.rows[0];

  const myProfile = await getMusicProfile(userId);
  if (!myProfile) {
    throw new MatchingError(404, "Profil musical non créé — importe ta musique avant de découvrir des profils");
  }

  const candidatesResult = await db.query(
    `SELECT u.id, u.first_name, u.avatar_url, u.age, u.city,
            mp.top_genres, mp.top_artists, mp.avg_energy, mp.avg_valence, mp.avg_tempo, mp.top_moods
     FROM users u
     JOIN music_profiles mp ON mp.user_id = u.id
     WHERE u.id != $1
       AND u.intent = $2
       AND ($3::gender_type IS NULL OR u.gender = $3::gender_type)
       AND (u.looking_for IS NULL OR u.looking_for = $4::gender_type)
       AND u.id NOT IN (SELECT to_user_id FROM likes WHERE from_user_id = $1)
       AND u.id NOT IN (
         SELECT CASE WHEN user_a_id = $1 THEN user_b_id ELSE user_a_id END
         FROM matches
         WHERE (user_a_id = $1 OR user_b_id = $1) AND status = 'active' AND expires_at > NOW()
       )
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = $1 AND b.blocked_id = u.id)
            OR (b.blocker_id = u.id AND b.blocked_id = $1)
       )
     ORDER BY u.created_at DESC, u.id
     LIMIT $5`,
    [userId, me.intent, me.looking_for, me.gender, DISCOVER_POOL_SIZE]
  );

  // Pas de seuil minimal : avec peu d'inscrits, il laisserait la découverte
  // vide. Le classement par score suffit à montrer les meilleurs d'abord.
  return candidatesResult.rows
    .map((c) => ({
      id: c.id,
      first_name: c.first_name,
      avatar_url: c.avatar_url,
      age: c.age,
      city: c.city,
      score: clampScore(computeMatchScore(myProfile, c)),
      shared_artists: sharedItems(myProfile.top_artists, c.top_artists, MAX_SHARED_ARTISTS),
      shared_moods: sharedItems(myProfile.top_moods, c.top_moods, MAX_SHARED_MOODS),
      top_artists: (c.top_artists || []).slice(0, 5),
      top_moods: (c.top_moods || []).slice(0, 3),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, DISCOVER_RESULT_SIZE);
}

async function getDailyMatchCount(userId) {
  const result = await db.query(
    `SELECT matches_count FROM daily_limits WHERE user_id = $1 AND date = CURRENT_DATE`,
    [userId]
  );
  return result.rows[0]?.matches_count || 0;
}

async function incrementDailyMatchCount(client, userId) {
  await client.query(
    `INSERT INTO daily_limits (user_id, date, matches_count)
     VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (user_id, date)
     DO UPDATE SET matches_count = daily_limits.matches_count + 1`,
    [userId]
  );
}

async function likeUser(fromUserId, toUserId) {
  if (fromUserId === toUserId) {
    throw new MatchingError(400, 'Impossible de te liker toi-même');
  }

  // Un profil bloqué (dans un sens ou l'autre) répond comme s'il n'existait pas.
  const targetResult = await db.query(
    `SELECT id FROM users u WHERE u.id = $1 AND NOT EXISTS (
       SELECT 1 FROM blocks b
       WHERE (b.blocker_id = $2 AND b.blocked_id = $1) OR (b.blocker_id = $1 AND b.blocked_id = $2)
     )`,
    [toUserId, fromUserId]
  );
  if (targetResult.rows.length === 0) {
    throw new MatchingError(404, 'Utilisateur introuvable');
  }

  const myDailyCount = await getDailyMatchCount(fromUserId);
  if (myDailyCount >= DAILY_MATCH_LIMIT) {
    throw new MatchingError(429, 'Limite quotidienne de matchs atteinte, reviens demain !');
  }

  await db.query(
    `INSERT INTO likes (from_user_id, to_user_id) VALUES ($1, $2)
     ON CONFLICT (from_user_id, to_user_id) DO NOTHING`,
    [fromUserId, toUserId]
  );

  const reciprocalResult = await db.query(
    `SELECT id FROM likes WHERE from_user_id = $1 AND to_user_id = $2`,
    [toUserId, fromUserId]
  );
  if (reciprocalResult.rows.length === 0) {
    return { liked: true, matched: false };
  }

  // L'autre personne a peut-être atteint sa limite entre-temps (via d'autres matchs)
  const theirDailyCount = await getDailyMatchCount(toUserId);
  if (theirDailyCount >= DAILY_MATCH_LIMIT) {
    return { liked: true, matched: false };
  }

  const [myProfile, theirProfile] = await Promise.all([
    getMusicProfile(fromUserId),
    getMusicProfile(toUserId),
  ]);
  const score = clampScore(computeMatchScore(myProfile, theirProfile));

  const [userAId, userBId] = fromUserId < toUserId ? [fromUserId, toUserId] : [toUserId, fromUserId];

  let created = false;
  const match = await db.withTransaction(async (client) => {
    const insertResult = await client.query(
      `INSERT INTO matches (user_a_id, user_b_id, score)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_a_id, user_b_id) DO NOTHING
       RETURNING id, user_a_id, user_b_id, score, status, matched_at, expires_at`,
      [userAId, userBId, score]
    );

    let matchRow = insertResult.rows[0];
    if (!matchRow) {
      // Déjà créé par un appel concurrent — on récupère la ligne existante
      const existing = await client.query(
        `SELECT id, user_a_id, user_b_id, score, status, matched_at, expires_at
         FROM matches WHERE user_a_id = $1 AND user_b_id = $2`,
        [userAId, userBId]
      );
      matchRow = existing.rows[0];
    } else {
      created = true;
      await client.query(
        `INSERT INTO conversations (match_id) VALUES ($1) ON CONFLICT (match_id) DO NOTHING`,
        [matchRow.id]
      );
      await incrementDailyMatchCount(client, fromUserId);
      await incrementDailyMatchCount(client, toUserId);
    }

    return matchRow;
  });

  if (created) await notifyMatch(toUserId, fromUserId);

  return { liked: true, matched: true, match };
}

// Prévient par email la personne qui avait liké en premier (toUserId) ; celle
// qui vient de liker voit le match directement dans la réponse. Un échec
// d'envoi ne doit pas faire échouer le like.
async function notifyMatch(recipientId, matchedUserId) {
  try {
    const { rows } = await db.query(
      'SELECT id, email, first_name FROM users WHERE id = ANY($1::uuid[])',
      [[recipientId, matchedUserId]]
    );
    const recipient = rows.find((u) => u.id === recipientId);
    const matchedUser = rows.find((u) => u.id === matchedUserId);
    if (recipient && matchedUser) await sendMatchEmail(recipient, matchedUser);
  } catch (err) {
    console.error('[match] Notification email non envoyée :', err.message);
  }
}

async function getUserMatches(userId) {
  await db.query(
    `UPDATE matches SET status = 'expired'
     WHERE status = 'active' AND expires_at <= NOW() AND (user_a_id = $1 OR user_b_id = $1)`,
    [userId]
  );

  const result = await db.query(
    `SELECT m.id, m.score, m.matched_at, m.expires_at,
            u.id as user_id, u.first_name, u.avatar_url, u.age, u.city
     FROM matches m
     JOIN users u ON u.id = CASE WHEN m.user_a_id = $1 THEN m.user_b_id ELSE m.user_a_id END
     WHERE (m.user_a_id = $1 OR m.user_b_id = $1)
       AND m.status = 'active' AND m.expires_at > NOW()
     ORDER BY m.matched_at DESC`,
    [userId]
  );

  return result.rows;
}

// Fiche d'une personne avec qui on a matché. Reste accessible après
// l'expiration du match, comme la conversation ; jamais après un blocage.
async function getMatchProfile(userId, otherId) {
  const { rows } = await db.query(
    `SELECT u.id, u.first_name, u.avatar_url, u.age, u.city, m.score, mp.top_artists, mp.top_moods
     FROM matches m
     JOIN users u ON u.id = $2
     LEFT JOIN music_profiles mp ON mp.user_id = u.id
     WHERE m.status <> 'blocked'
       AND ((m.user_a_id = $1 AND m.user_b_id = $2) OR (m.user_a_id = $2 AND m.user_b_id = $1))`,
    [userId, otherId]
  );
  const other = rows[0];
  if (!other) throw new MatchingError(404, 'Profil introuvable');

  const mine = await getMusicProfile(userId);
  return {
    ...other,
    top_artists: (other.top_artists || []).slice(0, MAX_PROFILE_ARTISTS),
    top_moods: (other.top_moods || []).slice(0, MAX_SHARED_MOODS),
    shared_artists: sharedItems(mine?.top_artists, other.top_artists, MAX_SHARED_ARTISTS),
    shared_moods: sharedItems(mine?.top_moods, other.top_moods, MAX_SHARED_MOODS),
  };
}

module.exports = {
  MatchingError,
  getDiscoverCandidates,
  likeUser,
  getUserMatches,
  getMatchProfile,
};
