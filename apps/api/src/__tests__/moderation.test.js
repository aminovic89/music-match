const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const db = require('../database/db');
const chat = require('../services/chat');
const { purgeExpiredMessages } = require('../services/purge');
const { getBetaStats } = require('../database/beta-stats');
const { signToken } = require('../utils/jwt');

const PASSWORD = 'motdepasse1';
const ids = [];

async function createUser(label, { password = PASSWORD, daysAgo = 0 } = {}) {
  const hash = password ? await bcrypt.hash(password, 4) : null;
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, first_name, age, intent, created_at)
     VALUES ($1, $2, $3, 25, 'friendship', NOW() - $4 * INTERVAL '1 day') RETURNING id`,
    [`mod-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@musicmatch.test`, hash, label, daysAgo]
  );
  const { id } = rows[0];
  ids.push(id);
  await db.query(
    `INSERT INTO music_profiles (user_id, top_genres, top_artists, avg_energy, avg_valence, avg_tempo, top_moods)
     VALUES ($1, '{pop}', '{Adele}', 0.5, 0.5, 120, '{chill}')`,
    [id]
  );
  return { id, auth: { Authorization: `Bearer ${signToken({ sub: id })}` } };
}

const like = (from, to) => request(app).post('/api/matching/like').set(from.auth).send({ to_user_id: to.id });
const discoverIds = async (user) =>
  (await request(app).get('/api/matching/discover').set(user.auth)).body.candidates.map((c) => c.id);
const conversations = async (user) =>
  (await request(app).get('/api/chat/conversations').set(user.auth)).body.conversations;

async function createMatch() {
  const a = await createUser('Alice');
  const b = await createUser('Bilal');
  await like(a, b);
  expect((await like(b, a)).body.matched).toBe(true);
  const [conversation] = await conversations(a);
  return { a, b, conversationId: conversation.id };
}

afterAll(async () => {
  await db.query('DELETE FROM reports WHERE reporter_id = ANY($1) OR reported_id = ANY($1)', [ids]);
  await db.query('DELETE FROM users WHERE id = ANY($1)', [ids]);
  await db.pool.end();
});

describe('POST /api/users/:id/block', () => {
  it('masque chacun à l\'autre dans la découverte et empêche le like', async () => {
    const [a, b] = [await createUser('A'), await createUser('B')];
    expect(await discoverIds(a)).toContain(b.id);

    expect((await request(app).post(`/api/users/${b.id}/block`).set(a.auth)).status).toBe(200);

    expect(await discoverIds(a)).not.toContain(b.id);
    expect(await discoverIds(b)).not.toContain(a.id);
    expect((await like(a, b)).status).toBe(404);
    expect((await like(b, a)).status).toBe(404);
  });

  it('ferme le match et la conversation des deux côtés, envoi compris', async () => {
    const { a, b, conversationId } = await createMatch();
    await chat.createMessage(conversationId, b.id, 'coucou');

    await request(app).post(`/api/users/${b.id}/block`).set(a.auth);

    for (const user of [a, b]) {
      expect(await conversations(user)).toHaveLength(0);
      expect((await request(app).get('/api/matching/matches').set(user.auth)).body.matches).toHaveLength(0);
      expect((await request(app).get(`/api/chat/conversations/${conversationId}/messages`).set(user.auth)).status).toBe(404);
      await expect(chat.createMessage(conversationId, user.id, 'encore')).rejects.toMatchObject({ status: 404 });
    }
  });

  it('est idempotent ; refuse soi-même, un id invalide ou inconnu, et sans token', async () => {
    const [a, b] = [await createUser('A'), await createUser('B')];
    const block = (id) => request(app).post(`/api/users/${id}/block`).set(a.auth);
    expect((await block(b.id)).status).toBe(200);
    expect((await block(b.id)).status).toBe(200);
    expect((await block(a.id)).status).toBe(400);
    expect((await block('nope')).status).toBe(400);
    expect((await block('00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await request(app).post(`/api/users/${b.id}/block`)).status).toBe(401);
  });
});

describe('POST /api/users/:id/report', () => {
  it('enregistre le signalement et bloque', async () => {
    const [a, b] = [await createUser('A'), await createUser('B')];
    const res = await request(app).post(`/api/users/${b.id}/report`).set(a.auth)
      .send({ reason: 'harassment', details: '  insultes  ' });
    expect(res.status).toBe(201);

    const { rows } = await db.query('SELECT * FROM reports WHERE reporter_id = $1', [a.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reported_id: b.id, reason: 'harassment', details: 'insultes', handled_at: null });
    expect(await discoverIds(a)).not.toContain(b.id);
  });

  it('refuse un motif inconnu', async () => {
    const [a, b] = [await createUser('A'), await createUser('B')];
    const res = await request(app).post(`/api/users/${b.id}/report`).set(a.auth).send({ reason: 'moche' });
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/users/me', () => {
  it('refuse un mauvais mot de passe sans rien supprimer', async () => {
    const a = await createUser('A');
    const res = await request(app).delete('/api/users/me').set(a.auth).send({ password: 'faux' });
    expect(res.status).toBe(403);
    expect((await request(app).delete('/api/users/me').set(a.auth)).status).toBe(403);
    expect((await request(app).get('/api/users/me').set(a.auth)).body.user.has_password).toBe(true);
  });

  it('efface toutes les données liées, mais garde les signalements', async () => {
    const { a, b, conversationId } = await createMatch();
    await chat.createMessage(conversationId, a.id, 'salut');
    const c = await createUser('C');
    await request(app).post(`/api/users/${a.id}/report`).set(c.auth).send({ reason: 'spam' });

    const res = await request(app).delete('/api/users/me').set(a.auth).send({ password: PASSWORD });
    expect(res.status).toBe(200);

    expect((await request(app).get('/api/users/me').set(a.auth)).status).toBe(404);
    expect(await conversations(b)).toHaveLength(0);
    const { rows } = await db.query(
      `SELECT (SELECT COUNT(*) FROM messages WHERE conversation_id = $1)
            + (SELECT COUNT(*) FROM music_profiles WHERE user_id = $2)
            + (SELECT COUNT(*) FROM likes WHERE $2 IN (from_user_id, to_user_id))
            + (SELECT COUNT(*) FROM user_activity WHERE user_id = $2) AS left_over`,
      [conversationId, a.id]
    );
    expect(Number(rows[0].left_over)).toBe(0);
    const reports = await db.query('SELECT reported_id FROM reports WHERE reporter_id = $1', [c.id]);
    expect(reports.rows).toEqual([{ reported_id: null }]);
  });

  it('accepte un compte sans mot de passe (Spotify)', async () => {
    const a = await createUser('A', { password: null });
    expect((await request(app).get('/api/users/me').set(a.auth)).body.user.has_password).toBe(false);
    expect((await request(app).delete('/api/users/me').set(a.auth)).status).toBe(200);
  });
});

describe('découverte au-delà de 50 profils', () => {
  it('trouve le meilleur profil même s\'il est le plus ancien', async () => {
    const me = await createUser('Moi');
    const best = await createUser('Meilleur', { daysAgo: 300 });
    const { rows } = await db.query(
      `INSERT INTO users (email, first_name, age, intent)
       SELECT 'fill-' || g || '-' || uuid_generate_v4() || '@musicmatch.test', 'F', 25, 'friendship'
       FROM generate_series(1, 80) g RETURNING id`
    );
    const fill = rows.map((r) => r.id);
    ids.push(...fill);
    await db.query(
      `INSERT INTO music_profiles (user_id, top_genres, avg_energy, avg_valence, avg_tempo)
       SELECT unnest($1::uuid[]), '{metal}', 0.9, 0.1, 180`,
      [fill]
    );
    expect(await discoverIds(me)).toContain(best.id);
  });
});

describe('purge et mesure d\'usage', () => {
  it('supprime les messages expirés et garde les autres', async () => {
    const { a, conversationId } = await createMatch();
    const old = await chat.createMessage(conversationId, a.id, 'vieux');
    const recent = await chat.createMessage(conversationId, a.id, 'récent');
    await db.query("UPDATE messages SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1", [old.id]);
    await purgeExpiredMessages();
    const { rows } = await db.query('SELECT id FROM messages WHERE conversation_id = $1', [conversationId]);
    expect(rows).toEqual([{ id: recent.id }]);
  });

  it('compte un jour d\'activité et les retours à J+7', async () => {
    const before = await getBetaStats();
    const returning = await createUser('Revient', { daysAgo: 10 });
    await createUser('Parti', { daysAgo: 10 });
    await conversations(returning);
    await conversations(returning);
    await new Promise((r) => setTimeout(r, 100)); // écriture en arrière-plan

    const { rows } = await db.query('SELECT date FROM user_activity WHERE user_id = $1', [returning.id]);
    expect(rows).toHaveLength(1);
    const after = await getBetaStats();
    // ≥ : d'autres suites créent des comptes en parallèle.
    expect(after.signups - before.signups).toBeGreaterThanOrEqual(2);
    expect(after.onboarded - before.onboarded).toBeGreaterThanOrEqual(2);
    expect(after.eligible_d7 - before.eligible_d7).toBe(2);
    expect(after.back_d7 - before.back_d7).toBe(1);
  });
});
