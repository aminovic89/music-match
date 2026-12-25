const db = require('../database/db');
const { sendReportEmail } = require('./email');

const REPORT_REASONS = ['fake_profile', 'harassment', 'inappropriate', 'minor', 'spam', 'other'];

class ModerationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function assertTarget(userId, targetId) {
  if (userId === targetId) {
    throw new ModerationError(400, 'Impossible de te bloquer ou de te signaler toi-même');
  }
  const { rows } = await db.query('SELECT id FROM users WHERE id = $1', [targetId]);
  if (rows.length === 0) throw new ModerationError(404, 'Utilisateur introuvable');
}

// Bloquer ferme aussi le match : la conversation disparaît des deux côtés
// (voir services/chat.js). Les likes restent, sans effet, pour les statistiques.
async function applyBlock(client, userId, targetId) {
  await client.query(
    'INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [userId, targetId]
  );
  await client.query(
    `UPDATE matches SET status = 'blocked'
     WHERE (user_a_id = $1 AND user_b_id = $2) OR (user_a_id = $2 AND user_b_id = $1)`,
    [userId, targetId]
  );
}

async function blockUser(userId, targetId) {
  await assertTarget(userId, targetId);
  await db.withTransaction((client) => applyBlock(client, userId, targetId));
}

// Signaler bloque toujours : personne ne devrait rester en contact avec
// quelqu'un qu'il vient de signaler.
async function reportUser(userId, targetId, { reason, details }) {
  await assertTarget(userId, targetId);
  const report = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO reports (reporter_id, reported_id, reason, details)
       VALUES ($1, $2, $3, $4) RETURNING id, reason, details`,
      [userId, targetId, reason, details || null]
    );
    await applyBlock(client, userId, targetId);
    return rows[0];
  });
  // Un email en échec ne doit pas faire échouer le signalement déjà enregistré.
  await sendReportEmail({ ...report, reported_id: targetId }).catch((err) => {
    console.error('[report] Notification non envoyée :', err.message);
  });
}

module.exports = { ModerationError, REPORT_REASONS, blockUser, reportUser };
