require('dotenv').config();
const db = require('./db');

// Chiffres de la bêta, en lecture seule :
//
//   npm run stats:beta --workspace=apps/api
//   npm run stats:beta --workspace=apps/api -- --since=2027-01-15
//
// --since : ne compter que les personnes inscrites à partir de cette date.

async function getBetaStats(since = '1970-01-01') {
  const { rows } = await db.query(
    `WITH cohort AS (
       SELECT id, created_at::date AS joined FROM users WHERE created_at >= $1::date
     ), flags AS (
       SELECT c.id,
         EXISTS (SELECT 1 FROM music_profiles p WHERE p.user_id = c.id) AS onboarded,
         EXISTS (SELECT 1 FROM likes l WHERE l.from_user_id = c.id) AS liked,
         EXISTS (SELECT 1 FROM matches m WHERE c.id IN (m.user_a_id, m.user_b_id)) AS matched,
         EXISTS (SELECT 1 FROM daily_limits d WHERE d.user_id = c.id AND d.messages_count > 0) AS wrote,
         c.joined <= CURRENT_DATE - 7 AS eligible_d7,
         EXISTS (SELECT 1 FROM user_activity a WHERE a.user_id = c.id AND a.date >= c.joined + 7) AS back_d7
       FROM cohort c
     )
     SELECT COUNT(*)::int AS signups,
       COUNT(*) FILTER (WHERE onboarded)::int AS onboarded,
       COUNT(*) FILTER (WHERE liked)::int AS liked,
       COUNT(*) FILTER (WHERE matched)::int AS matched,
       COUNT(*) FILTER (WHERE wrote)::int AS wrote,
       COUNT(*) FILTER (WHERE eligible_d7)::int AS eligible_d7,
       COUNT(*) FILTER (WHERE eligible_d7 AND back_d7)::int AS back_d7,
       (SELECT COUNT(*)::int FROM reports WHERE handled_at IS NULL) AS open_reports,
       (SELECT COUNT(*)::int FROM account_deletions WHERE deleted_on >= $1::date) AS deletions
     FROM flags`,
    [since]
  );
  return rows[0];
}

const pct = (n, total) => (total > 0 ? `${Math.round((n / total) * 100)} %` : '—');

function formatStats(s) {
  return [
    `Inscrits                      ${s.signups}`,
    `Onboarding terminé            ${s.onboarded} (${pct(s.onboarded, s.signups)})`,
    `Ont liké au moins un profil   ${s.liked} (${pct(s.liked, s.signups)})`,
    `Ont eu au moins un match      ${s.matched} (${pct(s.matched, s.signups)})`,
    `Ont écrit au moins un message ${s.wrote} (${pct(s.wrote, s.signups)})`,
    `Revenus à J+7 ou après        ${s.back_d7} sur ${s.eligible_d7} inscrits depuis 7 jours (${pct(s.back_d7, s.eligible_d7)})`,
    `Comptes supprimés             ${s.deletions} (absents des lignes ci-dessus)`,
    `Signalements à traiter        ${s.open_reports}`,
  ].join('\n');
}

module.exports = { getBetaStats, formatStats };

if (require.main === module) {
  const since = process.argv.find((a) => a.startsWith('--since='))?.slice('--since='.length) || undefined;
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    console.error('Format attendu : --since=AAAA-MM-JJ');
    process.exit(1);
  }
  getBetaStats(since)
    .then((stats) => console.log(formatStats(stats)))
    .catch((err) => {
      console.error('Erreur :', err.message);
      process.exitCode = 1;
    })
    .finally(() => db.pool.end());
}
