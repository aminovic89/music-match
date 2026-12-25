const rateLimit = require('express-rate-limit');

// Compteurs en mémoire : suffisant tant que l'API tourne sur une seule
// instance (Render gratuit). Avec plusieurs instances, prévoir un store Redis.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// Sur Render, tout le trafic passe par Cloudflare, qui fixe lui-même
// cf-connecting-ip : le client ne peut pas le falsifier, contrairement au
// début de x-forwarded-for. Sans lui, req.ip serait l'IP du proxy et tous les
// utilisateurs partageraient le même compteur.
const clientIp = (req) => req.headers['cf-connecting-ip'] || req.ip;

const bodyEmail = (req) => String(req.body?.email ?? '').trim().toLowerCase();

// Désactivé pendant les tests, sauf ceux qui portent sur la limitation.
const skipInTests = () => process.env.NODE_ENV === 'test' && process.env.TEST_RATE_LIMIT !== 'true';

function limiter({ windowMs, limit, key, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    keyGenerator: key,
    skip: skipInTests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: message }),
  });
}

const TRY_LATER = 'Trop de tentatives. Réessaie dans quelques minutes.';

// Connexion : seuls les échecs comptent. Clé IP + email pour qu'un tiers ne
// puisse pas bloquer le compte de quelqu'un d'autre en se trompant exprès ;
// plafond par IP large, car un Wi-Fi ou un réseau mobile partage son IP.
const loginLimiter = [
  limiter({
    windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true,
    key: (req) => `${clientIp(req)}|${bodyEmail(req)}`, message: TRY_LATER,
  }),
  limiter({
    windowMs: 15 * MINUTE, limit: 100, skipSuccessfulRequests: true,
    key: clientIp, message: TRY_LATER,
  }),
];

const registerLimiter = limiter({ windowMs: HOUR, limit: 50, key: clientIp, message: TRY_LATER });

// Mot de passe oublié : la limite par email évite d'inonder une boîte mail.
// Elle s'applique que le compte existe ou non, donc ne révèle rien.
const forgotPasswordLimiter = [
  limiter({
    windowMs: HOUR, limit: 3, key: bodyEmail,
    message: 'Trop de demandes pour cet email. Réessaie dans une heure.',
  }),
  limiter({ windowMs: HOUR, limit: 30, key: clientIp, message: TRY_LATER }),
];

const resetPasswordLimiter = limiter({ windowMs: 15 * MINUTE, limit: 20, key: clientIp, message: TRY_LATER });

// Après requireAuth : clé = utilisateur.
const deleteAccountLimiter = limiter({
  windowMs: 15 * MINUTE, limit: 10, key: (req) => req.userId, message: TRY_LATER,
});
const reportLimiter = limiter({
  windowMs: 24 * HOUR, limit: 20, key: (req) => req.userId,
  message: 'Tu as envoyé beaucoup de signalements aujourd\'hui. Réessaie demain.',
});

module.exports = {
  loginLimiter,
  registerLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  deleteAccountLimiter,
  reportLimiter,
};
