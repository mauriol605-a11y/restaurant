import jwt from 'jsonwebtoken';
import { User } from './models.js';
import { jwtSecret, BRAND_NAME } from './config.js';

// Un jeton n'est valable que si le compte existe, est actif et n'a pas été « révoqué »
// (changement de mot de passe, désactivation, rôle modifié → tokenVersion augmente).
export async function verifyToken(token) {
  try {
    const p = jwt.verify(token, jwtSecret());
    const u = await User.findById(p.id).select('role active tokenVersion name totpEnabled');
    if (!u || u.active === false || (u.tokenVersion || 0) !== (p.tv || 0)) return null;
    return { id: u.id, role: u.role, name: u.name, totp: !!u.totpEnabled };
  } catch { return null; }
}
export const signToken = (u) => jwt.sign({ id: u.id, tv: u.tokenVersion || 0 }, jwtSecret(), { expiresIn: '12h' });

const COMMON = new Set(['motdepasse', 'password', '1234567890', '0123456789', 'azertyuiop', 'qwertyuiop', 'casademo123', 'abcdefghij', 'administrateur', 'superadmin1', 'tablo12345']);
// Politique : 10 caractères minimum, ni trop courant, ni l'e-mail, ni un seul caractère répété.
export function passwordProblem(pw, email = '') {
  const s = String(pw ?? '');
  if (s.length < 10) return 'Le mot de passe doit faire au moins 10 caractères';
  if (s.length > 100) return 'Le mot de passe est trop long';
  if (COMMON.has(s.toLowerCase().replace(/[^a-z0-9]/g, '')) || /^(.)\1+$/.test(s)) return 'Ce mot de passe est trop courant : choisissez-en un moins prévisible';
  if (email && s.toLowerCase() === String(email).toLowerCase()) return 'Le mot de passe ne peut pas être l\'adresse e-mail';
  return null;
}

// ---------- Cookie de session ----------
export const COOKIE = 'cg_session';
export function cookieToken(header = '') {
  for (const part of String(header).split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim()); }
  return null;
}
export const sessionCookie = (token, prod) => `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${12 * 3600}${prod ? '; Secure' : ''}`;
export const clearCookie = (prod) => `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${prod ? '; Secure' : ''}`;

// ---------- Double authentification (TOTP, RFC 6238 : Google Authenticator, Authy, Microsoft Authenticator…) ----------
import crypto from 'node:crypto';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newTotpSecret = () => { const b = crypto.randomBytes(20); let bits = '', out = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)]; return out; };
const b32decode = (s) => { let bits = ''; for (const ch of s.replace(/=+$/, '')) bits += B32.indexOf(ch).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export const totpAt = (secret, step) => {
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1000000)).padStart(6, '0');
};
export const currentStep = (now = Date.now()) => Math.floor(now / 30000);
// Renvoie le pas de temps valide (pour empêcher qu'un même code serve deux fois), ou null.
export function checkTotp(secret, code, now = Date.now()) {
  const c = String(code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const s = currentStep(now);
  for (const d of [0, -1, 1]) if (totpAt(secret, s + d) === c) return s + d;
  return null;
}
export const otpauthUrl = (secret, account) => `otpauth://totp/${encodeURIComponent(BRAND_NAME)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(BRAND_NAME)}&digits=6&period=30`;
