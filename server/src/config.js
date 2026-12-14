import crypto from 'node:crypto';

export const PROD = process.env.NODE_ENV === 'production';
const DEV_SECRET = 'dev-secret-change-me';

// En production, un secret fort est obligatoire : on refuse de démarrer sans lui.
export function jwtSecret() {
  const s = process.env.JWT_SECRET;
  if (PROD && (!s || s === DEV_SECRET || s.length < 24)) {
    throw new Error('JWT_SECRET manquant ou trop faible (24 caractères minimum). Voir .env.example.');
  }
  return s || DEV_SECRET;
}

export const requireTableCode = () => process.env.REQUIRE_TABLE_CODE !== 'false';
export const retentionDays = () => Number(process.env.RETENTION_DAYS || 30);
export const corsOrigins = () => (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);

// Code à 4 chiffres propre à chaque table, imprimé à côté du QR code (et inclus dans le QR).
// Il prouve que la personne est devant la table. Changer l'« epoch » invalide tous les anciens codes.
export function tableCode(table, epoch = 0) {
  const h = crypto.createHmac('sha256', jwtSecret() + ':table-codes').update(`${epoch}:${table}`).digest();
  return String(h.readUInt32BE(0) % 10000).padStart(4, '0');
}
export function sameCode(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Limiteur de débit en mémoire (suffisant pour un seul serveur).
export function limiter({ windowMs, max, message = 'Trop de tentatives, réessayez dans quelques minutes.', key = (req) => req.ip }) {
  const hits = new Map();
  const timer = setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  void timer;
  const mw = (req, res, next) => {
    if (process.env.RATE_LIMIT_OFF === 'true') return next();
    const k = key(req), now = Date.now();
    let e = hits.get(k);
    if (!e || e.reset < now) { e = { n: 0, reset: now + windowMs }; hits.set(k, e); }
    if (++e.n > max) { res.setHeader('Retry-After', Math.ceil((e.reset - now) / 1000)); return res.status(429).json({ error: message }); }
    next();
  };
  // compte une tentative sans bloquer (pour les échecs seulement)
  mw.count = (req) => { const k = key(req), now = Date.now(); let e = hits.get(k); if (!e || e.reset < now) { e = { n: 0, reset: now + windowMs }; hits.set(k, e); } e.n++; return e.n; };
  mw.blocked = (req) => { const e = hits.get(key(req)); return !!e && e.reset > Date.now() && e.n > max; };
  return mw;
}
