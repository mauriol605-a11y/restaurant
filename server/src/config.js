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
// Une commande d'un client que le restaurant ne connaît pas encore à cette table attend la validation d'un serveur.
export const require2fa = () => process.env.REQUIRE_2FA === 'true';
export const requireConfirmation = () => process.env.REQUIRE_CONFIRMATION !== 'false';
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

// Limiteur de débit stocké en base (MongoDB) : les compteurs survivent aux redémarrages et sont partagés
// entre plusieurs serveurs. Si la base est injoignable, il retombe sur la mémoire du processus.
import { RateHit } from './models.js';
const fallback = new Map();
async function bump(id, windowMs) {
  const bucket = Math.floor(Date.now() / windowMs);
  const k = `${id}:${bucket}`, expireAt = new Date((bucket + 1) * windowMs + 60000);
  try {
    const r = await RateHit.findOneAndUpdate({ _id: k }, { $inc: { n: 1 }, $setOnInsert: { expireAt } }, { upsert: true, returnDocument: 'after' });
    return { n: r.n, reset: (bucket + 1) * windowMs };
  } catch {
    const e = fallback.get(k) || { n: 0, reset: (bucket + 1) * windowMs };
    e.n++; fallback.set(k, e);
    if (fallback.size > 5000) fallback.clear();
    return e;
  }
}
async function peek(id, windowMs) {
  const bucket = Math.floor(Date.now() / windowMs);
  const k = `${id}:${bucket}`;
  try { return (await RateHit.findById(k).lean())?.n || 0; } catch { return fallback.get(k)?.n || 0; }
}

export function limiter({ name = 'rl', windowMs, max, message = 'Trop de tentatives, réessayez dans quelques minutes.', key = (req) => req.ip }) {
  const mw = async (req, res, next) => {
    if (process.env.RATE_LIMIT_OFF === 'true') return next();
    try {
      const e = await bump(`${name}:${key(req)}`, windowMs);
      if (e.n > max) { res.setHeader('Retry-After', Math.max(1, Math.ceil((e.reset - Date.now()) / 1000))); return res.status(429).json({ error: message }); }
      next();
    } catch (err) { next(err); }
  };
  // compte une tentative sans bloquer (pour les échecs seulement)
  mw.count = (req) => bump(`${name}:${key(req)}`, windowMs).then(e => e.n);
  mw.blocked = async (req) => (await peek(`${name}:${key(req)}`, windowMs)) > max;
  return mw;
}

// Nom du restaurant (alertes, application d'authentification). Modifiable : BRAND_NAME dans .env.
export const BRAND_NAME = process.env.BRAND_NAME || 'Casa Demo';
