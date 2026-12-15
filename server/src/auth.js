import jwt from 'jsonwebtoken';
import { User } from './models.js';
import { jwtSecret } from './config.js';

// Un jeton n'est valable que si le compte existe, est actif et n'a pas été « révoqué »
// (changement de mot de passe, désactivation, rôle modifié → tokenVersion augmente).
export async function verifyToken(token) {
  try {
    const p = jwt.verify(token, jwtSecret());
    const u = await User.findById(p.id).select('role active tokenVersion name');
    if (!u || u.active === false || (u.tokenVersion || 0) !== (p.tv || 0)) return null;
    return { id: u.id, role: u.role, name: u.name };
  } catch { return null; }
}
export const signToken = (u) => jwt.sign({ id: u.id, tv: u.tokenVersion || 0 }, jwtSecret(), { expiresIn: '12h' });

const COMMON = new Set(['motdepasse', 'password', '1234567890', '0123456789', 'azertyuiop', 'qwertyuiop', 'cigusta123', 'abcdefghij', 'administrateur', 'superadmin1', 'tablo12345']);
// Politique : 10 caractères minimum, ni trop courant, ni l'e-mail, ni un seul caractère répété.
export function passwordProblem(pw, email = '') {
  const s = String(pw ?? '');
  if (s.length < 10) return 'Le mot de passe doit faire au moins 10 caractères';
  if (s.length > 100) return 'Le mot de passe est trop long';
  if (COMMON.has(s.toLowerCase().replace(/[^a-z0-9]/g, '')) || /^(.)\1+$/.test(s)) return 'Ce mot de passe est trop courant : choisissez-en un moins prévisible';
  if (email && s.toLowerCase() === String(email).toLowerCase()) return 'Le mot de passe ne peut pas être l\'adresse e-mail';
  return null;
}
