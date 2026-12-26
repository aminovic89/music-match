const express = require('express');
const Joi = require('joi');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');
const { deleteAccountLimiter, reportLimiter } = require('../middleware/rateLimit');
const moderation = require('../services/moderation');
const { uploadProfilePhoto, deleteProfilePhoto } = require('../services/storage');

const router = express.Router();

const INTENTS = ['romantic', 'friendship'];

const PUBLIC_FIELDS = `
  id, email, first_name, avatar_url, age, city,
  intent, gender, looking_for, is_verified, is_premium,
  created_at, updated_at, (password_hash IS NOT NULL) AS has_password
`;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Seules les images sont acceptées'));
    }
    cb(null, true);
  },
});

const updateSchema = Joi.object({
  first_name: Joi.string().min(1).max(100),
  age: Joi.number().integer().min(18).max(99),
  city: Joi.string().max(100).allow(null, ''),
  intent: Joi.string().valid(...INTENTS),
  gender: Joi.string().valid('male', 'female', 'other').allow(null),
  looking_for: Joi.string().valid('male', 'female', 'other').allow(null),
  avatar_url: Joi.string().uri().allow(null, ''),
}).min(1);

// GET /api/users/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT ${PUBLIC_FIELDS} FROM users WHERE id = $1`,
      [req.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }
    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/me
router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const { error, value } = updateSchema.validate(req.body);
    if (error) return res.status(400).json({ error: error.details[0].message });

    const fields = Object.keys(value);
    const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
    const values = fields.map((f) => value[f]);

    const result = await db.query(
      `UPDATE users SET ${setClause} WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`,
      [req.userId, ...values]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }
    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/users/me/photo
router.post('/me/photo', requireAuth, upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Aucune photo fournie (champ "photo")' });
    }

    const previous = await db.query('SELECT avatar_url FROM users WHERE id = $1', [req.userId]);
    const previousUrl = previous.rows[0]?.avatar_url;

    const avatarUrl = await uploadProfilePhoto(
      req.userId,
      req.file.buffer,
      req.file.mimetype
    );

    const result = await db.query(
      `UPDATE users SET avatar_url = $1 WHERE id = $2 RETURNING ${PUBLIC_FIELDS}`,
      [avatarUrl, req.userId]
    );

    if (previousUrl && previousUrl !== avatarUrl) await deleteProfilePhoto(previousUrl);

    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

const deleteSchema = Joi.object({ password: Joi.string().allow('') });

// DELETE /api/users/me — suppression définitive du compte
router.delete('/me', requireAuth, deleteAccountLimiter, async (req, res, next) => {
  try {
    const { error, value } = deleteSchema.validate(req.body || {});
    if (error) return res.status(400).json({ error: error.details[0].message });

    const { rows } = await db.query('SELECT password_hash, avatar_url FROM users WHERE id = $1', [req.userId]);
    const user = rows[0];
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    // Les comptes créés via Spotify/Deezer n'ont pas de mot de passe.
    // 403 et non 401 : la session reste valide, les apps ne déconnectent pas.
    if (user.password_hash) {
      const valid = await bcrypt.compare(value.password || '', user.password_hash);
      if (!valid) return res.status(403).json({ error: 'Mot de passe incorrect' });
    }

    // Les FK ON DELETE CASCADE effacent profil musical, titres, likes, matchs,
    // conversations, messages, jetons, blocages et activité.
    await db.withTransaction(async (client) => {
      await client.query('DELETE FROM users WHERE id = $1', [req.userId]);
      await client.query('INSERT INTO account_deletions DEFAULT VALUES');
    });
    if (user.avatar_url) await deleteProfilePhoto(user.avatar_url);

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

const userIdSchema = Joi.string().uuid().required();

const reportSchema = Joi.object({
  reason: Joi.string().valid(...moderation.REPORT_REASONS).required(),
  details: Joi.string().trim().max(1000).allow(null, ''),
});

function handleModerationError(err, res, next) {
  if (err instanceof moderation.ModerationError) {
    return res.status(err.status).json({ error: err.message });
  }
  next(err);
}

// POST /api/users/:id/block
router.post('/:id/block', requireAuth, async (req, res, next) => {
  try {
    if (userIdSchema.validate(req.params.id).error) {
      return res.status(400).json({ error: "id d'utilisateur invalide" });
    }
    await moderation.blockUser(req.userId, req.params.id);
    res.json({ blocked: true });
  } catch (err) {
    handleModerationError(err, res, next);
  }
});

// DELETE /api/users/:id/block — débloquer
router.delete('/:id/block', requireAuth, async (req, res, next) => {
  try {
    if (userIdSchema.validate(req.params.id).error) {
      return res.status(400).json({ error: "id d'utilisateur invalide" });
    }
    await moderation.unblockUser(req.userId, req.params.id);
    res.json({ blocked: false });
  } catch (err) {
    handleModerationError(err, res, next);
  }
});

// GET /api/users/me/blocks — personnes que j'ai bloquées
router.get('/me/blocks', requireAuth, async (req, res, next) => {
  try {
    res.json({ users: await moderation.getBlockedUsers(req.userId) });
  } catch (err) {
    next(err);
  }
});

// POST /api/users/:id/report — signale ET bloque
router.post('/:id/report', requireAuth, reportLimiter, async (req, res, next) => {
  try {
    if (userIdSchema.validate(req.params.id).error) {
      return res.status(400).json({ error: "id d'utilisateur invalide" });
    }
    const { error, value } = reportSchema.validate(req.body);
    if (error) return res.status(400).json({ error: error.details[0].message });

    await moderation.reportUser(req.userId, req.params.id, value);
    res.status(201).json({ reported: true, blocked: true });
  } catch (err) {
    handleModerationError(err, res, next);
  }
});

module.exports = router;
