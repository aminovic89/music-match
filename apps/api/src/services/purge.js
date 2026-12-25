const db = require('../database/db');

const PURGE_INTERVAL_MS = 60 * 60 * 1000;

// L'app annonce que les messages « s'effacent » : jusqu'ici ils étaient
// seulement masqués. On les supprime réellement une fois expirés.
async function purgeExpiredMessages() {
  const { rowCount } = await db.query('DELETE FROM messages WHERE expires_at <= NOW()');
  return rowCount;
}

// Au démarrage puis toutes les heures. L'API gratuite se met en veille :
// le passage au réveil rattrape ce qui a expiré entre-temps.
function startPurge() {
  const run = () => purgeExpiredMessages().catch((err) => console.error('[purge]', err.message));
  run();
  setInterval(run, PURGE_INTERVAL_MS).unref();
}

module.exports = { purgeExpiredMessages, startPurge };
