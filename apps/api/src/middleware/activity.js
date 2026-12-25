const db = require('../database/db');

// Mesure d'usage : note que l'utilisateur est venu aujourd'hui, une seule
// fois par jour. À placer après requireAuth. Ne ralentit ni ne fait jamais
// échouer la requête.
let day = null;
let seen = new Set();

function trackActivity(req, res, next) {
  next();

  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    seen = new Set();
  }
  const { userId } = req;
  if (seen.has(userId)) return;
  seen.add(userId);

  db.query(
    'INSERT INTO user_activity (user_id, date) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [userId, today]
  ).catch((err) => {
    seen.delete(userId);
    // 23503 : compte supprimé entre-temps, rien à signaler.
    if (err.code !== '23503') console.error('[activity]', err.message);
  });
}

module.exports = { trackActivity };
