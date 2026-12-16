import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import mongoose from 'mongoose';
import helmet from 'helmet';
import { User, Dish, Order, Call, Counter, Audit, Setting, Shift, Attendance, FaceTemplate, Image, nextOrderNumber, localDay, TABLE_COUNT } from './models.js';
import * as push from './push.js';
import { recordError } from './alerts.js';
import { ErrorLog } from './models.js';
import { verifyToken, signToken, passwordProblem, cookieToken, sessionCookie, clearCookie, newTotpSecret, checkTotp, otpauthUrl } from './auth.js';
import { jwtSecret, requireConfirmation, require2fa, requireTableCode, tableCode, sameCode, limiter, corsOrigins, PROD } from './config.js';

jwtSecret(); // refuse de démarrer en production sans secret solide
const DUMMY_HASH = bcrypt.hashSync('mot-de-passe-factice', 11);
const ROLE_ORDER = { cuisine: 1, salle: 1, gerant: 2 };

export function createApp({ io, relay, publicUrl = 'http://localhost:5173' } = {}) {
  const app = express();
  if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'", 'ws:', 'wss:'],
      objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"]
    } },
    crossOriginEmbedderPolicy: false, hsts: PROD
  }));
  const origins = corsOrigins();
  if (origins.length) app.use(cors({ origin: origins }));
  else if (!PROD) app.use(cors());
  const small = express.json({ limit: '100kb' }), big = express.json({ limit: '700kb' });
  app.use((req, res, next) => (req.path === '/api/upload' ? big : small)(req, res, next));

  // Limites de débit : connexion, commandes, appels, annulations, essais de code de table.
  const loginLimit = limiter({ name: 'login', windowMs: 15 * 60000, max: 10, message: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.' });
  const orderLimit = limiter({ name: 'order', windowMs: 10 * 60000, max: 12, message: 'Trop de commandes envoyées. Patientez quelques minutes ou appelez un serveur.' });
  const callLimit = limiter({ name: 'call', windowMs: 10 * 60000, max: 20, message: 'Trop d\'appels. Un serveur arrive.' });
  const cancelLimit = limiter({ name: 'cancel', windowMs: 10 * 60000, max: 15 });
  const codeFails = limiter({ name: 'code', windowMs: 10 * 60000, max: 8, message: 'Trop d\'essais de code. Demandez le code à un serveur.' });

  // Code de table : prouve la présence à table. Désactivable (REQUIRE_TABLE_CODE=false) pour les essais.
  const epoch = async () => (await Counter.findById('codeEpoch'))?.seq || 0;
  const checkTable = async (req, res, table) => {
    if (!requireTableCode()) return true;
    if (await codeFails.blocked(req)) { bad(res, 'Trop d\'essais de code. Demandez le code à un serveur.', 429); return false; }
    if (!sameCode(req.body?.code, tableCode(table, await epoch()))) {
      await codeFails.count(req);
      bad(res, 'Code de table incorrect. Le code à 4 chiffres est inscrit sur votre table, à côté du QR code.', 403);
      return false;
    }
    return true;
  };
  // Plan de salle : liste des tables modifiable par le gérant (par défaut 1 à TABLE_COUNT).
  const tableList = async () => {
    const s = await Setting.findById('tables');
    return s?.list?.length ? s.list.map(t => ({ number: t.number, label: t.label || '', zone: t.zone || 'Salle', seats: t.seats || 4 })) : Array.from({ length: TABLE_COUNT }, (_, i) => ({ number: i + 1, label: '', zone: 'Salle', seats: 4 }));
  };
  const tableExists = async (n) => Number.isInteger(n) && (await tableList()).some(t => t.number === n);
  const codeList = async (e) => (await tableList()).map(t => ({ table: t.number, label: t.label, zone: t.zone, code: tableCode(t.number, e) }));
  const pendingMinutes = () => Number(process.env.PENDING_MINUTES || 10);
  // Les numéros de téléphone ne sortent jamais vers le public.
  const clean = (o) => { const j = o.toObject ? o.toObject() : { ...o }; if (j.status === 'pending') j.pendingMinutes = pendingMinutes();
  delete j.phone; delete j.accessKey; delete j.confirmedBy; delete j.readyBy; delete j.servedBy; delete j.paidBy; return j; };
  const keyOk = (o, k) => !!o && typeof k === 'string' && sameCode(k, o.accessKey);
  const emit = (event, payload, room = 'staff') => { io && io.to(room).emit(event, payload); relay?.publish(room, event, payload); };

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
  const validId = (id) => mongoose.isValidObjectId(id);

  // Le rôle vient toujours de la base (jamais du jeton) : un compte désactivé ou révoqué est refusé immédiatement.
  const auth = (minRole) => async (req, res, next) => {
    const h = req.headers.authorization || '';
    let token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) {
      token = cookieToken(req.headers.cookie);
      // Session par cookie : en plus de SameSite=Strict, toute écriture doit porter l'en-tête maison (bloque les requêtes venues d'un autre site).
      if (token && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers['x-tablo'] !== '1') return bad(res, 'Requête refusée', 403);
    }
    if (!token) return bad(res, 'Authentification requise', 401);
    const p = await verifyToken(token).catch(() => null);
    if (!p) return bad(res, 'Session expirée', 401);
    req.user = p;
    // Politique : gérant et super admin doivent activer la double authentification (REQUIRE_2FA=true).
    if (require2fa() && ['gerant', 'superadmin'].includes(p.role) && !p.totp && !req.originalUrl.startsWith('/api/auth/')) return res.status(403).json({ error: 'Activez la double authentification pour continuer.', need2fa: true });
    const top = p.role === 'superadmin';
    if (minRole && !top && p.role !== 'gerant' && !(minRole === 'staff' && ROLE_ORDER[p.role]) && p.role !== minRole) return bad(res, 'Accès refusé', 403);
    if (minRole === 'superadmin' && !top) return bad(res, 'Accès refusé', 403);
    next();
  };
  // Journal des actions du personnel (sans bloquer la requête).
  const audit = (req, action, detail = '') => { Audit.create({ actor: req.user?.name || req.body?.email || '?', role: req.user?.role || '', action, detail: String(detail).slice(0, 300), ip: req.ip }).catch(() => {}); };
  // Déconnecte immédiatement les écrans temps réel d'un compte révoqué.
  const kick = (userId) => io && io.sockets.sockets.forEach(s => { if (s.data?.userId === String(userId)) s.disconnect(true); });
  const staff = auth('staff');
  const manager = auth('gerant');
  const root = auth('superadmin');
  const kiosk = auth('borne'); // borne de pointage, gérant, super admin

  // Pour les outils de surveillance (UptimeRobot, Docker…) : 200 si le site ET la base répondent, 503 sinon.
  app.get('/api/health', async (req, res) => {
    try { await mongoose.connection.db.admin().ping(); res.json({ ok: true, uptime: Math.round(process.uptime()) }); }
    catch { res.status(503).json({ ok: false, error: 'base de données injoignable' }); }
  });
  // Erreurs vues par les navigateurs des clients et du personnel.
  const clientErrLimit = limiter({ name: 'clienterr', windowMs: 10 * 60000, max: 10 });
  app.post('/api/client-error', clientErrLimit, wrap(async (req, res) => {
    await ErrorLog.create({ where: 'client', message: String(req.body?.message || '').slice(0, 300), stack: String(req.body?.stack || '').slice(0, 600), extra: String(req.body?.url || '').slice(0, 200) });
    res.status(204).end();
  }));
  app.get('/api/errors', root, wrap(async (req, res) => res.json(await ErrorLog.find().sort({ at: -1 }).limit(100))));

  // ---------- Auth ----------
  app.post('/api/auth/login', loginLimit, wrap(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) return bad(res, 'E-mail et mot de passe requis');
    const u = await User.findOne({ email: String(email).toLowerCase().trim() });
    // Même durée de calcul que le compte existe ou non (pas de devinette d'adresses).
    const okPw = await bcrypt.compare(String(password), u ? u.passwordHash : DUMMY_HASH);
    if (u && u.lockedUntil && u.lockedUntil > new Date()) {
      audit(req, 'connexion.verrouillé', email);
      return bad(res, 'Compte verrouillé après trop d\'échecs. Réessayez dans 15 minutes ou demandez au super admin de le débloquer.', 423);
    }
    if (!u || !okPw) {
      if (u) {
        u.failedLogins = (u.failedLogins || 0) + 1;
        if (u.failedLogins >= 5) { u.lockedUntil = new Date(Date.now() + 15 * 60000); u.failedLogins = 0; audit(req, 'compte.verrouillé', u.email); }
        await u.save();
      }
      audit(req, 'connexion.échec', email);
      return bad(res, 'Identifiants incorrects', 401);
    }
    if (u.active === false) return bad(res, 'Ce compte est désactivé. Contactez l\'administrateur.', 403);
    if (u.totpEnabled) {
      if (!req.body.otp) return res.status(401).json({ error: 'Entrez le code à 6 chiffres de votre application d\'authentification', otpRequired: true });
      const step = checkTotp(u.totpSecret, req.body.otp);
      if (!step || step <= (u.totpLastStep || 0)) {
        u.failedLogins = (u.failedLogins || 0) + 1;
        if (u.failedLogins >= 5) { u.lockedUntil = new Date(Date.now() + 15 * 60000); u.failedLogins = 0; audit(req, 'compte.verrouillé', u.email); }
        await u.save();
        audit(req, 'connexion.échec (code 2FA)', u.email);
        return res.status(401).json({ error: 'Code de double authentification incorrect', otpRequired: true });
      }
      u.totpLastStep = step;
    }
    u.failedLogins = 0; u.lockedUntil = undefined; u.lastLoginAt = new Date();
    await u.save();
    req.user = { name: u.name, role: u.role };
    audit(req, 'connexion', u.email);
    const token = signToken(u);
    res.setHeader('Set-Cookie', sessionCookie(token, PROD));
    // Le navigateur n'a jamais accès au jeton (cookie HttpOnly). Les outils/scripts peuvent le demander explicitement.
    res.json({ user: { id: u.id, name: u.name, role: u.role, email: u.email, avatar: u.avatar || '', mustChange: !!u.mustChange, totp: !!u.totpEnabled, need2fa: require2fa() && ['gerant', 'superadmin'].includes(u.role) && !u.totpEnabled }, ...(req.body.returnToken === true ? { token } : {}) });
  }));

  app.post('/api/auth/logout', (req, res) => { res.setHeader('Set-Cookie', clearCookie(PROD)); res.json({ ok: true }); });
  app.get('/api/auth/me', staff, wrap(async (req, res) => { const u = await User.findById(req.user.id); res.json({ id: u.id, name: u.name, role: u.role, email: u.email, avatar: u.avatar || '', mustChange: !!u.mustChange, totp: !!u.totpEnabled, need2fa: require2fa() && ['gerant', 'superadmin'].includes(u.role) && !u.totpEnabled }); }));

  // Double authentification : activation par l'utilisateur (QR à scanner avec une application d'authentification).
  app.post('/api/auth/2fa/setup', staff, wrap(async (req, res) => {
    const u = await User.findById(req.user.id);
    if (u.totpEnabled) return bad(res, 'La double authentification est déjà activée', 409);
    u.totpSecret = newTotpSecret(); await u.save();
    res.json({ secret: u.totpSecret, otpauth: otpauthUrl(u.totpSecret, u.email) });
  }));
  app.post('/api/auth/2fa/enable', staff, loginLimit, wrap(async (req, res) => {
    const u = await User.findById(req.user.id);
    const step = u.totpSecret && checkTotp(u.totpSecret, req.body?.code);
    if (!step) return bad(res, 'Code incorrect. Vérifiez l\'heure de votre téléphone et réessayez.', 400);
    u.totpEnabled = true; u.totpLastStep = step; await u.save();
    audit(req, 'double authentification activée', u.email);
    res.json({ ok: true });
  }));
  app.post('/api/auth/2fa/disable', staff, loginLimit, wrap(async (req, res) => {
    const u = await User.findById(req.user.id);
    if (!(await bcrypt.compare(String(req.body?.password || ''), u.passwordHash))) return bad(res, 'Mot de passe incorrect', 403);
    u.totpEnabled = false; u.totpSecret = undefined; await u.save();
    audit(req, 'double authentification désactivée', u.email);
    res.json({ ok: true });
  }));

  // Changer son propre mot de passe : les autres appareils sont déconnectés.
  app.patch('/api/auth/password', staff, loginLimit, wrap(async (req, res) => {
    const { current, password } = req.body || {};
    const u = await User.findById(req.user.id);
    if (!u || !(await bcrypt.compare(String(current || ''), u.passwordHash))) return bad(res, 'Mot de passe actuel incorrect', 403);
    const problem = passwordProblem(password, u.email);
    if (problem) return bad(res, problem);
    u.passwordHash = await bcrypt.hash(String(password), 11);
    u.mustChange = false;
    u.tokenVersion = (u.tokenVersion || 0) + 1;
    await u.save();
    kick(u.id);
    audit(req, 'mot de passe modifié', u.email);
    const token = signToken(u);
    res.setHeader('Set-Cookie', sessionCookie(token, PROD));
    res.json({ ok: true, ...(req.body?.returnToken === true ? { token } : {}) });
  }));

  // Journal des actions (gérant et super admin).
  app.get('/api/audit', manager, wrap(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    res.json(await Audit.find().sort({ at: -1 }).limit(limit));
  }));

  // ---------- Comptes du personnel (super admin uniquement) ----------
  const ROLES = ['cuisine', 'salle', 'gerant', 'borne'];
  const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, avatar: u.avatar || '', mustChange: !!u.mustChange, active: u.active !== false, createdAt: u.createdAt, locked: !!(u.lockedUntil && u.lockedUntil > new Date()), totp: !!u.totpEnabled, lastLoginAt: u.lastLoginAt });
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  app.get('/api/users', root, wrap(async (req, res) => res.json((await User.find().sort({ role: 1, name: 1 })).map(pub))));

  app.post('/api/users', root, wrap(async (req, res) => {
    const { name, email, role, password } = req.body || {};
    if (!name || !String(name).trim()) return bad(res, 'Le nom est requis');
    if (!emailOk(String(email || '').trim())) return bad(res, 'Adresse e-mail invalide');
    if (!ROLES.includes(role)) return bad(res, 'Poste invalide');
    const mail = String(email).toLowerCase().trim();
    const problem = passwordProblem(password, mail);
    if (problem) return bad(res, problem);
    if (await User.findOne({ email: mail })) return bad(res, 'Cette adresse e-mail est déjà utilisée', 409);
    const u = await User.create({ name: String(name).trim(), email: mail, role, mustChange: process.env.FORCE_PASSWORD_CHANGE !== 'false', passwordHash: await bcrypt.hash(String(password), 11) });
    audit(req, 'compte créé', `${u.email} (${role})`);
    res.status(201).json(pub(u));
  }));

  app.patch('/api/users/:id', root, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Compte introuvable', 404);
    const u = await User.findById(req.params.id);
    if (!u) return bad(res, 'Compte introuvable', 404);
    const { name, role, active, password, unlock, reset2fa } = req.body || {};
    if (u.role === 'superadmin' && (role !== undefined || active === false)) return bad(res, 'Le compte super admin ne peut pas être modifié ainsi', 409);
    if (name !== undefined) { if (!String(name).trim()) return bad(res, 'Le nom est requis'); u.name = String(name).trim(); }
    if (role !== undefined) { if (!ROLES.includes(role)) return bad(res, 'Poste invalide'); u.role = role; }
    if (active !== undefined) u.active = !!active;
    let revoke = (role !== undefined && role !== u.role) || active === false;
    if (password !== undefined && password !== '') { const problem = passwordProblem(password, u.email); if (problem) return bad(res, problem); u.mustChange = process.env.FORCE_PASSWORD_CHANGE !== 'false'; u.passwordHash = await bcrypt.hash(String(password), 11); revoke = true; }
    if (unlock) { u.lockedUntil = undefined; u.failedLogins = 0; }
    if (reset2fa) { u.totpEnabled = false; u.totpSecret = undefined; revoke = true; }
    if (revoke) u.tokenVersion = (u.tokenVersion || 0) + 1;
    await u.save();
    if (revoke) kick(u.id);
    audit(req, 'compte modifié', `${u.email}${revoke ? ' (sessions révoquées)' : ''}${unlock ? ' (débloqué)' : ''}`);
    res.json(pub(u));
  }));

  app.delete('/api/users/:id', root, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Compte introuvable', 404);
    const u = await User.findById(req.params.id);
    if (!u) return bad(res, 'Compte introuvable', 404);
    if (u.role === 'superadmin') return bad(res, 'Le compte super admin ne peut pas être supprimé', 409);
    await u.deleteOne();
    await FaceTemplate.deleteOne({ user: u._id });
    kick(u.id);
    audit(req, 'compte supprimé', u.email);
    res.json({ ok: true });
  }));

  // ---------- Carte ----------
  // Le stock exact n'est visible que du personnel ; le public voit seulement « bientôt épuisé » (low).
  const pubDish = (d) => { const j = d.toObject ? d.toObject() : { ...d }; j.low = j.stock != null && j.stock <= Number(process.env.LOW_STOCK || 5); delete j.stock; delete j.soldOutAuto; return j; };
  const hasSession = async (req) => { const h = req.headers.authorization || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : cookieToken(req.headers.cookie); return !!(tok && await verifyToken(tok).catch(() => null)); };
  app.get('/api/menu', wrap(async (req, res) => {
    const dishes = await Dish.find().sort({ category: 1, createdAt: 1 });
    const full = await hasSession(req);
    res.json(dishes.map(d => (full ? d : pubDish(d))));
  }));

  app.post('/api/dishes', manager, wrap(async (req, res) => {
    const d = pickDish(req.body);
    if (!d.name || !(d.price >= 0) || !d.category) return bad(res, 'Nom, prix et catégorie requis');
    const dish = await Dish.create(d);
    audit(req, 'plat créé', dish.name);
    emit('menu:updated', pubDish(dish), 'all');
    emit('menu:added', { name: dish.name, category: dish.category, by: req.user.name });
    res.status(201).json(dish);
  }));

  app.put('/api/dishes/:id', manager, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Plat introuvable', 404);
    const upd = pickDish(req.body, true);
    const before = await Dish.findById(req.params.id);
    if (before && 'stock' in upd) {
      if (upd.stock === 0) { upd.available = false; upd.soldOutAuto = true; }
      else if (upd.stock > 0 && before.soldOutAuto) { upd.available = true; upd.soldOutAuto = false; }
      else if (upd.stock === null) upd.soldOutAuto = false;
    }
    const dish = await Dish.findByIdAndUpdate(req.params.id, upd, { returnDocument: 'after', runValidators: true });
    if (!dish) return bad(res, 'Plat introuvable', 404);
    audit(req, 'plat modifié', `${dish.name} (${dish.price} FCFA)`);
    emit('menu:updated', pubDish(dish), 'all');
    res.json(dish);
  }));

  app.patch('/api/dishes/:id/availability', staff, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Plat introuvable', 404);
    const dish = await Dish.findByIdAndUpdate(req.params.id, { available: !!req.body.available, soldOutAuto: false }, { returnDocument: 'after' });
    if (!dish) return bad(res, 'Plat introuvable', 404);
    audit(req, dish.available ? 'plat remis en vente' : 'plat épuisé', dish.name);
    emit('menu:updated', pubDish(dish), 'all');
    res.json(dish);
  }));

  app.delete('/api/dishes/:id', manager, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Plat introuvable', 404);
    const dish = await Dish.findByIdAndDelete(req.params.id);
    if (!dish) return bad(res, 'Plat introuvable', 404);
    audit(req, 'plat supprimé', dish.name);
    emit('menu:updated', { _id: dish.id, deleted: true }, 'all');
    res.json({ ok: true });
  }));

  // ---------- Commandes ----------
  // Vérifie un panier et calcule les lignes et le total (prix toujours recalculés côté serveur).
  const buildLines = async (items) => {
    const ids = items.map(i => i?.dishId);
    if (ids.some(id => !validId(id))) return { error: 'Plat invalide', code: 400 };
    const dishes = await Dish.find({ _id: { $in: ids } });
    const byId = new Map(dishes.map(d => [d.id, d]));
    const lines = [];
    let total = 0;
    for (const i of items) {
      const d = byId.get(String(i.dishId));
      const qty = Number(i.qty);
      if (!d) return { error: 'Plat introuvable', code: 400 };
      if (!d.available) return { error: `« ${d.name} » n'est plus disponible`, code: 409 };
      if (!Number.isInteger(qty) || qty < 1 || qty > 20) return { error: 'Quantité invalide', code: 400 };
      const picked = [];
      for (const o of d.options || []) {
        const sel = (Array.isArray(i.options) ? i.options : []).find(x => x && x.name === o.name);
        const ch = sel && o.choices.find(c => c.label === sel.label);
        if (sel && !ch) return { error: `Option invalide pour « ${d.name} »`, code: 400 };
        if (!ch && o.required) return { error: `Choisissez « ${o.name} » pour ${d.name}`, code: 400 };
        if (ch) picked.push({ name: o.name, label: ch.label, extra: ch.extra || 0 });
      }
      const unit = d.price + picked.reduce((s, p) => s + p.extra, 0);
      total += unit * qty;
      lines.push({ dish: d._id, name: d.name, nameEn: d.nameEn || '', price: unit, qty, options: picked, note: String(i.note || '').slice(0, 200), photo: d.photo, station: d.station });
    }
    return { lines, total };
  };
  // Stock : retire les quantités (opération atomique, jamais de stock négatif) ; à 0 le plat passe en « épuisé ».
  const sumQty = (lines) => { const m = new Map(); for (const l of lines) m.set(String(l.dish), (m.get(String(l.dish)) || 0) + l.qty); return m; };
  const giveStock = async (lines) => {
    for (const [id, q] of sumQty(lines)) {
      const d = await Dish.findOneAndUpdate({ _id: id, stock: { $ne: null } }, { $inc: { stock: q } }, { returnDocument: 'after' });
      if (d && d.soldOutAuto && d.stock > 0) { d.available = true; d.soldOutAuto = false; await d.save(); }
      if (d) emit('menu:updated', pubDish(d), 'all');
    }
  };
  const takeStock = async (lines) => {
    const taken = [];
    for (const [id, q] of sumQty(lines)) {
      const d = await Dish.findOneAndUpdate({ _id: id, stock: { $ne: null, $gte: q } }, { $inc: { stock: -q } }, { returnDocument: 'after' });
      if (d) {
        taken.push({ dish: id, qty: q });
        if (d.stock <= 0) { d.available = false; d.soldOutAuto = true; await d.save(); }
        emit('menu:updated', pubDish(d), 'all');
        continue;
      }
      const cur = await Dish.findById(id);
      if (cur && cur.stock == null) continue; // plat sans suivi de stock
      await giveStock(taken);
      return cur ? `« ${cur.name} » : il n'en reste que ${cur.stock}` : 'Plat introuvable';
    }
    return null;
  };
  app.post('/api/orders', orderLimit, wrap(async (req, res) => {
    const { customerName, phone, table, items, note, geo } = req.body || {};
    const tableNo = Number(table);
    if (!customerName || !String(customerName).trim()) return bad(res, 'Votre nom est requis');
    if (!phone || String(phone).replace(/\D/g, '').length < 8) return bad(res, 'Numéro de téléphone invalide');
    if (!(await tableExists(tableNo))) return bad(res, 'Numéro de table invalide');
    if (!Array.isArray(items) || !items.length || items.length > 40) return bad(res, 'Le panier est vide ou trop grand');
    if (!(await checkTable(req, res, tableNo))) return;
    const cleanPhone = String(phone).trim().slice(0, 30);
    if (await Order.countDocuments({ phone: cleanPhone, status: { $in: ['new', 'preparing', 'ready'] } }) >= 6) return bad(res, 'Vous avez déjà plusieurs commandes en cours. Attendez qu\'elles soient servies.', 429);
    // Contrôle de position (facultatif, activé par le gérant) : une commande passée depuis la maison est bloquée ou confirmée par un serveur.
    const site = (await Setting.findById('worksite'))?.value;
    let where = 'inconnu'; // 'sur place' | 'loin' | 'inconnu'
    if (site?.customerCheck && Number.isFinite(site.lat)) {
      if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
        const d = metres(site, geo);
        if (d > 1500) return bad(res, 'Vous semblez loin du restaurant : la commande à table n\'est possible que sur place.', 403);
        where = d <= Math.max(Number(site.radius) || 150, 150) + Math.min(Number(geo.acc) || 0, 100) ? 'sur place' : 'loin';
      }
    }
    const built = await buildLines(items);
    if (built.error) return bad(res, built.error, built.code);
    const { lines, total } = built;
    const stockErr = await takeStock(lines);
    if (stockErr) return bad(res, stockErr, 409);
    // Client déjà vu à cette table (commande acceptée il y a moins de 3 h, non encaissée) : envoi direct en cuisine.
    // Sinon, un serveur confirme d'abord que la personne est bien à la table : un code de table photographié ne suffit plus.
    let status = 'new';
    if (requireConfirmation() && !(await Order.exists({ table: tableNo, phone: cleanPhone, paid: false, status: { $in: ['new', 'preparing', 'ready', 'served'] }, createdAt: { $gte: new Date(Date.now() - 3 * 3600 * 1000) } }))) status = 'pending';
    if (site?.customerCheck && Number.isFinite(site.lat)) status = where === 'sur place' ? 'new' : 'pending'; // sur place : direct en cuisine ; sinon un serveur confirme
    const order = await Order.create({
      status, ...(await nextOrderNumber()), table: tableNo, customerName: String(customerName).trim().slice(0, 60),
      phone: String(phone).trim().slice(0, 30), items: lines, note: String(note || '').slice(0, 300), total
    });
    emit(status === 'pending' ? 'order:pending' : 'order:new', clean(order));
    res.status(201).json({ ...clean(order), accessKey: order.accessKey });
  }));

  // Modifier sa commande tant que la cuisine n'a pas commencé (quantités, plats retirés ou ajoutés).
  app.put('/api/orders/:id/items', cancelLimit, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Commande introuvable', 404);
    const o = await Order.findById(req.params.id);
    if (!keyOk(o, req.body?.key)) return bad(res, 'Commande introuvable', 404);
    if (o.status !== 'new' && o.status !== 'pending') return bad(res, 'La cuisine a déjà commencé : demandez à un serveur', 409);
    const items = req.body?.items;
    if (!Array.isArray(items) || !items.length || items.length > 40) return bad(res, 'La commande doit garder au moins un plat (sinon, annulez-la)');
    const built = await buildLines(items);
    if (built.error) return bad(res, built.error, built.code);
    const old = o.items.map(i => ({ dish: i.dish, qty: i.qty }));
    await giveStock(old);
    const err = await takeStock(built.lines);
    if (err) { await takeStock(old); return bad(res, err, 409); }
    o.items = built.lines; o.total = built.total;
    if (typeof req.body.note === 'string') o.note = req.body.note.slice(0, 300);
    await o.save();
    emit('order:updated', o);
    emit('order:updated', clean(o), `order:${o.id}`);
    res.json(clean(o));
  }));

  // Notifications même page fermée.
  app.get('/api/push/key', wrap(async (req, res) => res.json({ key: (await push.vapid()).publicKey })));
  app.post('/api/push/subscribe', cancelLimit, wrap(async (req, res) => {
    const { orderId, k, subscription } = req.body || {};
    if (!validId(orderId)) return bad(res, 'Commande introuvable', 404);
    const o = await Order.findById(orderId);
    if (!keyOk(o, k)) return bad(res, 'Commande introuvable', 404);
    try { await push.subscribe(o._id, subscription); } catch (e) { return bad(res, e.message); }
    res.status(201).json({ ok: true });
  }));

  // Retrouver ses commandes après avoir vidé son navigateur : table + téléphone + code de table (présence à table).
  app.post('/api/orders/recover', cancelLimit, wrap(async (req, res) => {
    const n = Number(req.body?.table);
    if (!(await tableExists(n))) return bad(res, 'Table invalide');
    if (!(await checkTable(req, res, n))) return;
    const list = await Order.find({ table: n, phone: String(req.body?.phone || '').trim().slice(0, 30), createdAt: { $gte: new Date(Date.now() - 12 * 3600 * 1000) } }).sort({ createdAt: -1 }).limit(20);
    res.json(list.map(o => ({ _id: o.id, accessKey: o.accessKey })));
  }));

  // plusieurs commandes d'un coup (« Mon espace » du client)
  app.post('/api/orders/batch', wrap(async (req, res) => {
    const refs = (Array.isArray(req.body?.items) ? req.body.items : []).filter(x => x && validId(x.id)).slice(0, 30);
    const found = await Order.find({ _id: { $in: refs.map(x => x.id) } }).sort({ createdAt: -1 });
    res.json(found.filter(o => keyOk(o, refs.find(x => x.id === o.id)?.k)).map(clean));
  }));

  app.get('/api/orders/:id', wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Commande introuvable', 404);
    const o = await Order.findById(req.params.id);
    if (!keyOk(o, req.query.k)) return bad(res, 'Commande introuvable', 404);
    res.json(clean(o));
  }));

  // commandes d'une table (pour l'addition du client): même nom + téléphone requis
  app.post('/api/orders/lookup', cancelLimit, wrap(async (req, res) => {
    const { table, phone } = req.body || {};
    const since = new Date(Date.now() - 6 * 3600 * 1000);
    const orders = await Order.find({ table: Number(table), phone: String(phone || '').trim(), createdAt: { $gte: since }, status: { $nin: ['cancelled', 'pending'] } }).sort({ createdAt: 1 });
    res.json(orders.map(clean));
  }));

  app.get('/api/orders', staff, wrap(async (req, res) => {
    const q = {};
    if (req.query.status) q.status = { $in: String(req.query.status).split(',') };
    const since = new Date(); since.setHours(0, 0, 0, 0);
    if (!req.query.status || req.query.status.includes('served')) q.createdAt = { $gte: since };
    const list = await Order.find(q).sort({ createdAt: 1 });
    res.json(list.map(o => (o.status === 'pending' ? { ...o.toObject({ virtuals: true }), pendingMinutes: pendingMinutes() } : o)));
  }));

  const NEXT = { new: 'preparing', preparing: 'ready', ready: 'served' };
  app.patch('/api/orders/:id/status', staff, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Commande introuvable', 404);
    const o = await Order.findById(req.params.id);
    if (!o) return bad(res, 'Commande introuvable', 404);
    const { status } = req.body || {};
    if (!['preparing', 'ready', 'served'].includes(status)) return bad(res, 'Statut invalide');
    if (NEXT[o.status] !== status) return bad(res, `Transition impossible de « ${o.status} » à « ${status} »`, 409);
    if (status === 'served' && req.user.role === 'cuisine') return bad(res, 'Seule la salle peut marquer une commande servie', 403);
    o.status = status;
    if (status === 'ready') o.readyBy = req.user.name;
    if (status === 'served') o.servedBy = req.user.name;
    o.set(`times.${status}`, new Date());
    await o.save();
    audit(req, 'commande ' + status, `n°${o.number} table ${o.table}`);
    emit('order:updated', o);
    emit('order:updated', clean(o), `order:${o.id}`);
    if (status === 'ready') push.notifyOrder(o.id, { title: `Commande n° ${o.number} prête`, body: 'Un serveur arrive à votre table.', url: `/suivi/${o.id}?k=${o.accessKey}` }).catch(() => {});
    res.json(o);
  }));

  // Un serveur confirme qu'il a vu le client à sa table : la commande part en cuisine. (Refuser = annuler.)
  app.patch('/api/orders/:id/confirm', staff, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Commande introuvable', 404);
    if (req.user.role === 'cuisine') return bad(res, 'Seuls la salle et le gérant confirment', 403);
    const o = await Order.findById(req.params.id);
    if (!o) return bad(res, 'Commande introuvable', 404);
    if (o.status !== 'pending') return bad(res, 'Cette commande n\'attend pas de confirmation', 409);
    o.status = 'new';
    o.confirmedBy = req.user.name;
    await o.save();
    audit(req, 'commande confirmée', `n°${o.number} table ${o.table}`);
    emit('order:new', clean(o));
    emit('order:updated', o);
    emit('order:updated', clean(o), `order:${o.id}`);
    res.json(o);
  }));

  // Annulation : le client le peut tant que la cuisine n'a pas commencé (nom + téléphone requis),
  // le personnel jusqu'au service, avec un motif.
  app.patch('/api/orders/:id/cancel', cancelLimit, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Commande introuvable', 404);
    const o = await Order.findById(req.params.id);
    if (!o) return bad(res, 'Commande introuvable', 404);
    if (o.status === 'served' || o.status === 'cancelled') return bad(res, 'Cette commande ne peut plus être annulée', 409);
    // Personnel (jeton ou cookie de session) ou client (clé secrète de la commande).
    const hasSession = (req.headers.authorization || '').startsWith('Bearer ') || !!cookieToken(req.headers.cookie);
    let by = 'client';
    if (hasSession) {
      const bearer = (req.headers.authorization || '').startsWith('Bearer ');
      if (!bearer && req.headers['x-tablo'] !== '1') return bad(res, 'Requête refusée', 403);
      const p = await verifyToken(bearer ? req.headers.authorization.slice(7) : cookieToken(req.headers.cookie)).catch(() => null);
      if (!p) return bad(res, 'Session expirée', 401);
      by = p.name || p.role;
    } else {
      if (!keyOk(o, req.body?.key)) return bad(res, 'Commande introuvable', 404);
      if (o.status !== 'new' && o.status !== 'pending') return bad(res, 'La cuisine a déjà commencé : demandez à un serveur', 409);
    }
    o.status = 'cancelled';
    o.cancelledBy = by;
    o.cancelReason = String(req.body?.reason || (by === 'client' ? 'Annulée par le client' : '')).slice(0, 120);
    o.set('times.cancelled', new Date());
    await o.save();
    await giveStock(o.items);
    if (by !== 'client') audit({ ...req, user: { name: by, role: 'personnel' } }, 'commande annulée', `n°${o.number} table ${o.table} : ${o.cancelReason}`);
    emit('order:updated', o);
    emit('order:updated', clean(o), `order:${o.id}`);
    if (by !== 'client') push.notifyOrder(o.id, { title: `Commande n° ${o.number} annulée`, body: o.cancelReason || 'Un serveur va vous expliquer.', url: `/suivi/${o.id}?k=${o.accessKey}` }).catch(() => {});
    res.json(by === 'client' ? clean(o) : o);
  }));

  // ---------- Appels ----------
  app.post('/api/calls', callLimit, wrap(async (req, res) => {
    const { table, type, customerName } = req.body || {};
    const t = Number(table);
    if (!(await tableExists(t))) return bad(res, 'Table invalide');
    if (!['waiter', 'bill'].includes(type)) return bad(res, 'Type invalide');
    if (!(await checkTable(req, res, t))) return;
    let call = await Call.findOne({ table: t, type, resolved: false });
    if (!call) { call = await Call.create({ table: t, type, customerName: String(customerName || '').slice(0, 60) }); emit('call:new', call); }
    res.status(201).json(call);
  }));

  app.get('/api/calls', staff, wrap(async (req, res) => res.json(await Call.find({ resolved: false }).sort({ createdAt: 1 }))));

  app.patch('/api/calls/:id/resolve', staff, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Appel introuvable', 404);
    const c = await Call.findByIdAndUpdate(req.params.id, { resolved: true }, { returnDocument: 'after' });
    if (!c) return bad(res, 'Appel introuvable', 404);
    emit('call:updated', c);
    res.json(c);
  }));

  // ---------- Salle, QR, stats ----------
  app.get('/api/floor', staff, wrap(async (req, res) => {
    const [orders, calls] = await Promise.all([Order.find({ status: { $in: ['pending', 'new', 'preparing', 'ready'] } }), Call.find({ resolved: false })]);
    const eating = await Order.find({ status: 'served', paid: false, updatedAt: { $gte: new Date(Date.now() - 90 * 60000) } });
    const tables = [];
    for (const def of await tableList()) {
      const n = def.number;
      const o = orders.filter(x => x.table === n);
      const c = calls.filter(x => x.table === n);
      let state = 'libre';
      if (c.length) state = 'appel';
      else if (o.some(x => x.status === 'pending')) state = 'confirm';
      else if (o.some(x => x.status === 'ready')) state = 'servir';
      else if (o.length) state = 'prep';
      else if (eating.some(x => x.table === n)) state = 'mange';
      tables.push({ number: n, label: def.label, zone: def.zone, seats: def.seats, state, orders: o.map(x => x.id), calls: c.map(x => ({ id: x.id, type: x.type })), customer: (o[0] || eating.find(x => x.table === n))?.customerName || null });
    }
    res.json(tables);
  }));

  app.get('/api/tables/config', staff, wrap(async (req, res) => res.json(await tableList())));
  app.put('/api/tables/config', manager, wrap(async (req, res) => {
    const src = Array.isArray(req.body?.tables) ? req.body.tables : null;
    if (!src || !src.length || src.length > 200) return bad(res, 'Liste de tables invalide (1 à 200 tables)');
    const list = [], seen = new Set();
    for (const t of src) {
      const number = Number(t?.number);
      if (!Number.isInteger(number) || number < 1 || number > 999) return bad(res, 'Numéro de table invalide (1 à 999)');
      if (seen.has(number)) return bad(res, `La table ${number} est en double`);
      seen.add(number);
      list.push({ number, label: String(t.label || '').trim().slice(0, 20), zone: String(t.zone || 'Salle').trim().slice(0, 30) || 'Salle', seats: Math.min(50, Math.max(1, Math.round(Number(t.seats) || 4))) });
    }
    list.sort((x, y) => x.number - y.number);
    const removed = (await tableList()).filter(t => !seen.has(t.number)).map(t => t.number);
    if (removed.length && await Order.exists({ table: { $in: removed }, $or: [{ status: { $in: ['pending', 'new', 'preparing', 'ready'] } }, { paid: false, status: { $ne: 'cancelled' }, createdAt: { $gte: new Date(Date.now() - 12 * 3600 * 1000) } }] })) return bad(res, 'Une table à retirer a des commandes en cours ou non encaissées', 409);
    await Setting.findOneAndUpdate({ _id: 'tables' }, { $set: { list } }, { upsert: true });
    audit(req, 'plan de salle modifié', `${list.length} tables`);
    emit('tables:updated', list);
    res.json(list);
  }));

  // Codes de table pour l'impression des QR (gérant) ; « rotate » invalide tous les anciens codes.
  app.get('/api/tables/codes', manager, wrap(async (req, res) => {
    const e = await epoch();
    res.json({ required: requireTableCode(), codes: await codeList(e) });
  }));
  app.post('/api/tables/codes/rotate', manager, wrap(async (req, res) => {
    await Counter.findOneAndUpdate({ _id: 'codeEpoch' }, { $inc: { seq: 1 } }, { upsert: true });
    audit(req, 'codes de table renouvelés');
    const e = await epoch();
    res.json({ required: requireTableCode(), codes: await codeList(e) });
  }));

  // Encaissement à la table (espèces, Mobile Money, carte) : le personnel enregistre le règlement.
  const METHODS = ['cash', 'momo', 'card'];
  const unpaid = (n) => Order.find({ table: n, status: { $nin: ['cancelled', 'pending'] }, paid: false, createdAt: { $gte: new Date(Date.now() - 12 * 3600 * 1000) } }).sort({ createdAt: 1 });
  app.get('/api/tables/:n/bill', staff, wrap(async (req, res) => {
    const n = Number(req.params.n);
    if (!(await tableExists(n))) return bad(res, 'Table invalide');
    const orders = await unpaid(n);
    res.json({ table: n, orders: orders.map(clean), total: orders.reduce((s, o) => s + o.total, 0) });
  }));
  app.post('/api/tables/:n/pay', staff, wrap(async (req, res) => {
    const n = Number(req.params.n);
    if (!(await tableExists(n))) return bad(res, 'Table invalide');
    if (req.user.role === 'cuisine') return bad(res, 'Seuls la salle et le gérant encaissent', 403);
    const method = req.body?.method;
    if (!METHODS.includes(method)) return bad(res, 'Mode de paiement invalide');
    const orders = await unpaid(n);
    if (!orders.length) return bad(res, 'Rien à encaisser sur cette table', 409);
    if (orders.some(o => o.status !== 'served' && req.body?.force !== true)) return bad(res, 'Des plats ne sont pas encore servis. Confirmez pour encaisser quand même.', 409);
    const now = new Date();
    await Order.updateMany({ _id: { $in: orders.map(o => o._id) } }, { $set: { paid: true, payMethod: method, paidAt: now, paidBy: req.user.name } });
    audit(req, 'encaissement', `table ${n} : ${orders.reduce((s, o) => s + o.total, 0)} FCFA (${method})`);
    emit('order:updated', { table: n, paid: true });
    res.json({ table: n, total: orders.reduce((s, o) => s + o.total, 0), method, orders: orders.length });
  }));

  app.get('/api/tables/:n/qr', manager, wrap(async (req, res) => {
    const n = Number(req.params.n);
    if (!(await tableExists(n))) return bad(res, 'Table invalide');
    const url = `${publicUrl}/t/${n}?c=${tableCode(n, await epoch())}`;
    const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 360 });
    res.json({ table: n, url, dataUrl });
  }));

  app.get('/api/stats', manager, wrap(async (req, res) => {
    const since = new Date(); since.setHours(0, 0, 0, 0);
    const orders = await Order.find({ createdAt: { $gte: since }, status: { $nin: ['cancelled', 'pending'] } });
    const total = orders.reduce((s, o) => s + o.total, 0);
    const prepTimes = orders.filter(o => o.times?.ready).map(o => (o.times.ready - o.createdAt) / 60000);
    const avgPrep = prepTimes.length ? prepTimes.reduce((a, b) => a + b, 0) / prepTimes.length : 0;
    res.json({ orders: orders.length, revenue: total, basket: orders.length ? Math.round(total / orders.length) : 0, avgPrepMinutes: Math.round(avgPrep * 10) / 10 });
  }));

  // ---------- Rapports (gérant) ----------
  const range = (q) => {
    const day = (s, end) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? new Date(s + 'T00:00:00') : null; if (d && end) d.setDate(d.getDate() + 1); return d; };
    const to = day(q.to, true) || (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); return d; })();
    const from = day(q.from) || new Date(to.getTime() - 7 * 86400000);
    return [from, to];
  };
  const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  app.get('/api/reports', manager, wrap(async (req, res) => {
    const [from, to] = range(req.query);
    const all = await Order.find({ createdAt: { $gte: from, $lt: to } }).sort({ createdAt: 1 });
    const ok = all.filter(o => o.status !== 'cancelled' && o.status !== 'pending');
    const days = {}, dishes = {}, hours = Array(24).fill(0);
    for (let d = new Date(from); d < to; d.setDate(d.getDate() + 1)) days[ymd(d)] = { date: ymd(d), orders: 0, revenue: 0 };
    for (const o of ok) {
      const k = ymd(o.createdAt);
      (days[k] ||= { date: k, orders: 0, revenue: 0 }); days[k].orders++; days[k].revenue += o.total;
      hours[o.createdAt.getHours()]++;
      for (const i of o.items) { const x = (dishes[i.name] ||= { name: i.name, qty: 0, revenue: 0 }); x.qty += i.qty; x.revenue += i.price * i.qty; }
    }
    const revenue = ok.reduce((s, o) => s + o.total, 0);
    const byMethod = { cash: 0, momo: 0, card: 0, unpaid: 0 };
    for (const o of ok) byMethod[o.paid ? o.payMethod : 'unpaid'] += o.total;
    // Par personne : qui a confirmé, préparé, servi, encaissé.
    const staffMap = {};
    const who = (n) => n && (staffMap[n] ||= { name: n, confirmed: 0, prepared: 0, served: 0, servedRevenue: 0, collected: 0, collectedRevenue: 0 });
    for (const o of ok) {
      if (who(o.confirmedBy)) who(o.confirmedBy).confirmed++;
      if (who(o.readyBy)) who(o.readyBy).prepared++;
      if (who(o.servedBy)) { who(o.servedBy).served++; who(o.servedBy).servedRevenue += o.total; }
      if (who(o.paidBy)) { who(o.paidBy).collected++; who(o.paidBy).collectedRevenue += o.total; }
    }
    // Comparaison avec la période précédente de même durée.
    const span = to - from, pFrom = new Date(from.getTime() - span);
    const prev = (await Order.find({ createdAt: { $gte: pFrom, $lt: from }, status: { $nin: ['cancelled', 'pending'] } })).reduce((s, o) => ({ orders: s.orders + 1, revenue: s.revenue + o.total }), { orders: 0, revenue: 0 });
    const pct = (now, before) => before ? Math.round((now - before) / before * 1000) / 10 : null;
    res.json({
      staff: Object.values(staffMap).sort((x, y) => y.servedRevenue - x.servedRevenue),
      previous: { from: ymd(pFrom), to: ymd(new Date(from.getTime() - 86400000)), orders: prev.orders, revenue: prev.revenue, basket: prev.orders ? Math.round(prev.revenue / prev.orders) : 0, ordersChange: pct(ok.length, prev.orders), revenueChange: pct(revenue, prev.revenue) },
      byMethod,
      from: ymd(from), to: ymd(new Date(to.getTime() - 86400000)),
      orders: ok.length, cancelled: all.filter(o => o.status === 'cancelled').length, revenue, basket: ok.length ? Math.round(revenue / ok.length) : 0,
      days: Object.values(days).sort((a, b) => a.date.localeCompare(b.date)),
      dishes: Object.values(dishes).sort((a, b) => b.qty - a.qty),
      hours
    });
  }));

  app.get('/api/reports/export.csv', manager, wrap(async (req, res) => {
    const [from, to] = range(req.query);
    const orders = await Order.find({ createdAt: { $gte: from, $lt: to } }).sort({ createdAt: 1 });
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['Numéro', 'Date', 'Heure', 'Table', 'Client', 'Téléphone', 'Statut', 'Plats', 'Total FCFA', 'Paiement', 'Motif annulation']];
    for (const o of orders) rows.push([o.number, ymd(o.createdAt), o.createdAt.toTimeString().slice(0, 5), o.table, o.customerName, o.phone, o.status,
      o.items.map(i => `${i.qty}x ${i.name}${i.options?.length ? ' (' + i.options.map(p => p.label).join(', ') + ')' : ''}`).join(' | '), o.total, o.paid ? { cash: 'Espèces', momo: 'Mobile Money', card: 'Carte' }[o.payMethod] : '', o.cancelReason]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="commandes-${ymd(from)}.csv"`);
    res.send('\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n'));
  }));

  // Export comptable : une écriture par commande encaissée (débit trésorerie, crédit ventes HT et TVA).
  // Comptes et taux modifiables (ACCT_CASH, ACCT_MOMO, ACCT_CARD, ACCT_SALES, ACCT_VAT, VAT_RATE) : à valider avec votre comptable.
  app.get('/api/reports/export-compta.csv', manager, wrap(async (req, res) => {
    const [from, to] = range(req.query);
    const rate = Number(process.env.VAT_RATE ?? 18);
    const acct = { cash: process.env.ACCT_CASH || '571000', momo: process.env.ACCT_MOMO || '585000', card: process.env.ACCT_CARD || '521000' };
    const sales = process.env.ACCT_SALES || '701000', vat = process.env.ACCT_VAT || '443100';
    const orders = await Order.find({ paid: true, paidAt: { $gte: from, $lt: to } }).sort({ paidAt: 1 });
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['Journal', 'Date', 'Pièce', 'Compte', 'Libellé', 'Débit', 'Crédit']];
    for (const o of orders) {
      const ttc = o.total, ht = Math.round(ttc / (1 + rate / 100)), tva = ttc - ht;
      const d = ymd(o.paidAt), piece = 'CMD' + (o.day || ymd(o.createdAt)).replace(/-/g, '') + '-' + o.number, lib = `Vente table ${o.table} cmd ${o.number}`;
      rows.push(['VT', d, piece, acct[o.payMethod] || acct.cash, lib, ttc, 0]);
      rows.push(['VT', d, piece, sales, lib, 0, ht]);
      if (tva) rows.push(['VT', d, piece, vat, lib + ' (TVA ' + rate + '%)', 0, tva]);
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ecritures-ventes-${ymd(from)}.csv"`);
    res.send('\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n'));
  }));

  // ---------- Horaires du personnel ----------
  app.get('/api/staff-list', manager, wrap(async (req, res) => res.json((await User.find({ active: true, role: { $nin: ['superadmin', 'borne'] } }).sort({ name: 1 })).map(u => ({ id: u.id, name: u.name, role: u.role })))));
  const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const dayOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s));
  app.get('/api/shifts', staff, wrap(async (req, res) => {
    const q = {};
    if (dayOk(req.query.from) || dayOk(req.query.to)) q.date = { ...(dayOk(req.query.from) ? { $gte: req.query.from } : {}), ...(dayOk(req.query.to) ? { $lte: req.query.to } : {}) };
    if (!['gerant', 'superadmin'].includes(req.user.role)) q.user = req.user.id; // chacun ne voit que son planning
    res.json(await Shift.find(q).sort({ date: 1, start: 1 }));
  }));
  app.post('/api/shifts', manager, wrap(async (req, res) => {
    const { userId, date, start, end, note } = req.body || {};
    if (!validId(userId)) return bad(res, 'Employé introuvable', 404);
    const u = await User.findById(userId);
    if (!u || u.role === 'superadmin') return bad(res, 'Employé introuvable', 404);
    if (!dayOk(date) || !HM.test(start || '') || !HM.test(end || '')) return bad(res, 'Date ou heures invalides');
    if (end <= start) return bad(res, 'La fin doit être après le début');
    if (await Shift.exists({ user: u._id, date, start: { $lt: end }, end: { $gt: start } })) return bad(res, 'Cette personne a déjà un horaire qui chevauche celui-ci', 409);
    const s = await Shift.create({ user: u._id, userName: u.name, role: u.role, date, start, end, note: String(note || '').slice(0, 100) });
    audit(req, 'horaire ajouté', `${u.name} ${date} ${start}-${end}`);
    res.status(201).json(s);
  }));
  app.delete('/api/shifts/:id', manager, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Horaire introuvable', 404);
    const s = await Shift.findByIdAndDelete(req.params.id);
    if (!s) return bad(res, 'Horaire introuvable', 404);
    audit(req, 'horaire supprimé', `${s.userName} ${s.date}`);
    res.json({ ok: true });
  }));

  // ---------- Présence du personnel ----------
  // Chaque employé pointe son arrivée et son départ ; le gérant et le super admin voient qui est présent.
  // Une présence restée ouverte la veille est clôturée à 23:59 de son jour.
  const closeStale = async () => {
    const today = localDay();
    const stale = await Attendance.find({ end: null, day: { $lt: today } });
    for (const r of stale) { const e = new Date(r.day + 'T23:59:00'); r.end = e > r.start ? e : r.start; r.by = (r.by || '') + ' (clôturé automatiquement)'; await r.save(); }
  };
  const minutesOf = (r) => Math.max(0, Math.round(((r.end || new Date()) - r.start) / 60000));
  const stateOf = async (userId) => {
    const open = await Attendance.findOne({ user: userId, end: null }).sort({ start: -1 });
    return { present: !!open, since: open?.start || null };
  };
  const punch = async (u, by, method, extra = {}) => {
    await closeStale();
    const open = await Attendance.findOne({ user: u._id, end: null }).sort({ start: -1 });
    let kind;
    if (open) { open.end = new Date(); await open.save(); kind = 'départ'; }
    else { await Attendance.create({ user: u._id, userName: u.name, role: u.role, day: localDay(), start: new Date(), method, by, ...extra }); kind = 'arrivée'; }
    emit('presence:updated', { user: u.id, kind });
    return kind;
  };
  app.get('/api/attendance/me', staff, wrap(async (req, res) => { await closeStale(); res.json({ ...(await stateOf(req.user.id)), face: !!(await FaceTemplate.exists({ user: req.user.id })) }); }));
  app.post('/api/attendance/punch', staff, wrap(async (req, res) => {
    const u = await User.findById(req.user.id);
    if (!u || !u.active) return bad(res, 'Compte introuvable', 404);
    // Si le visage est enregistré (ou exigé), le pointage simple est refusé : il faut passer le contrôle du visage.
    const enrolled = !!(await FaceTemplate.exists({ user: u._id }));
    if (enrolled && process.env.FACE_STRICT !== 'false') return res.status(403).json({ error: 'Votre visage est enregistré : pointez avec la reconnaissance faciale.', needFace: true });
    if (!enrolled && process.env.FACE_REQUIRED === 'true') return res.status(403).json({ error: 'Votre visage n\'est pas encore enregistré. Demandez au gérant de l\'enregistrer.', needEnroll: true });
    const kind = await punch(u, u.name, 'pointage');
    audit(req, 'pointage ' + kind, u.name);
    res.json({ kind, ...(await stateOf(u._id)) });
  }));
  // Le gérant corrige un oubli : arrivée ou départ saisi pour quelqu'un d'autre.
  app.post('/api/attendance/:userId/punch', manager, wrap(async (req, res) => {
    if (!validId(req.params.userId)) return bad(res, 'Employé introuvable', 404);
    const u = await User.findById(req.params.userId);
    if (!u || u.role === 'superadmin') return bad(res, 'Employé introuvable', 404);
    const kind = await punch(u, req.user.name, 'manuel');
    audit(req, 'pointage ' + kind + ' (saisi par ' + req.user.name + ')', u.name);
    res.json({ kind, ...(await stateOf(u._id)) });
  }));
  app.get('/api/attendance', manager, wrap(async (req, res) => {
    await closeStale();
    const day = dayOk(req.query.date) ? req.query.date : localDay();
    const tpls = await FaceTemplate.find().select('user');
    const [users, recs, shifts] = await Promise.all([
      User.find({ active: true, role: { $nin: ['superadmin', 'borne'] } }).sort({ name: 1 }),
      Attendance.find({ day }).sort({ start: 1 }),
      Shift.find({ date: day }).sort({ start: 1 })
    ]);
    const nowHM = new Date().toTimeString().slice(0, 5), isToday = day === localDay();
    const grace = Number(process.env.LATE_GRACE_MINUTES || 10);
    const plus = (hm, n) => { const [h, mi] = hm.split(':').map(Number); const t = h * 60 + mi + n; return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
    const people = users.map(u => {
      const r = recs.filter(x => String(x.user) === String(u._id));
      const sh = shifts.filter(x => String(x.user) === String(u._id));
      const open = r.find(x => !x.end);
      const first = r[0];
      let status = 'absent';
      if (open) status = 'present'; else if (r.length) status = 'parti';
      else if (sh.length && (!isToday || nowHM < plus(sh[0].start, grace))) status = sh.length && isToday ? 'attendu' : 'absent';
      const late = !!(first && sh.length && new Date(first.start).toTimeString().slice(0, 5) > plus(sh[0].start, grace)) || (status === 'absent' && isToday && sh.length > 0 && nowHM >= plus(sh[0].start, grace));
      return { id: u.id, name: u.name, role: u.role, avatar: u.avatar || '', verified: r.some(x => x.verified), place: first?.place || '', onTime: !!(first && sh.length && new Date(first.start).toTimeString().slice(0, 5) <= plus(sh[0].start, grace)), status, late, since: open?.start || null, firstIn: first?.start || null, lastOut: r.filter(x => x.end).pop()?.end || null, minutes: r.reduce((s, x) => s + minutesOf(x), 0), shifts: sh.map(s => ({ start: s.start, end: s.end })), lastLoginAt: u.lastLoginAt || null, manual: r.some(x => x.method === 'manuel'), viaFace: r.some(x => x.method === 'visage'), face: tpls.some(t => String(t.user) === String(u._id)), photos: r.filter(x => x.thumb).length };
    });
    res.json({ day, people, present: people.filter(p => p.status === 'present').length, late: people.filter(p => p.late).length, planned: people.filter(p => p.shifts.length).length });
  }));

  // ---------- Images (photos de plats, photos de profil) ----------
  const uploadLimit = limiter({ name: 'upload', windowMs: 60000, max: 20, message: 'Trop d\'envois. Patientez une minute.' });
  app.post('/api/upload', staff, uploadLimit, wrap(async (req, res) => {
    const kind = req.body?.kind === 'avatar' ? 'avatar' : 'dish';
    if (kind === 'dish' && !['gerant', 'superadmin'].includes(req.user.role)) return bad(res, 'Réservé au gérant', 403);
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.data || '');
    if (!m) return bad(res, 'Image non valide (JPEG attendu)');
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length < 200 || buf.length > 500000 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return bad(res, 'Image non valide ou trop lourde (500 Ko maximum)');
    const img = await Image.create({ data: buf, kind, by: req.user.name });
    res.status(201).json({ url: '/api/img/' + img.id });
  }));
  app.get('/api/img/:id', wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Image introuvable', 404);
    const img = await Image.findById(req.params.id);
    if (!img) return bad(res, 'Image introuvable', 404);
    res.set({ 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
    res.send(img.data);
  }));
  app.patch('/api/auth/profile', staff, wrap(async (req, res) => {
    const u = await User.findById(req.user.id);
    if (!u) return bad(res, 'Compte introuvable', 404);
    const { name, avatar } = req.body || {};
    if (name !== undefined) { const n = String(name).trim(); if (n.length < 2 || n.length > 60) return bad(res, 'Le nom doit faire entre 2 et 60 caractères'); u.name = n; }
    if (avatar !== undefined) { if (avatar !== '' && !/^\/api\/img\/[0-9a-f]{24}$/.test(avatar)) return bad(res, 'Photo non valide'); u.avatar = avatar; }
    await u.save();
    audit(req, 'profil modifié', u.name);
    res.json({ id: u.id, name: u.name, role: u.role, email: u.email, avatar: u.avatar || '' });
  }));

  // ---------- Tableaux de bord par poste ----------
  // cuisine : la production du jour ; salle : le service ; système : tout le restaurant, pour le super admin.
  app.get('/api/dashboard/:kind', staff, wrap(async (req, res) => {
    const kind = req.params.kind, role = req.user.role, boss = ['gerant', 'superadmin'].includes(role);
    if (!['cuisine', 'salle', 'systeme'].includes(kind)) return bad(res, 'Tableau de bord introuvable', 404);
    if (kind === 'systeme' ? role !== 'superadmin' : !(boss || role === kind)) return bad(res, 'Accès refusé', 403);
    const since = new Date(); since.setHours(0, 0, 0, 0);
    const today = await Order.find({ createdAt: { $gte: since } });
    const live = today.filter(o => o.status !== 'cancelled');
    const by = (st) => today.filter(o => o.status === st);
    const mins = (d) => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
    const prep = live.filter(o => o.times?.ready && o.times?.preparing).map(o => (o.times.ready - o.times.preparing) / 60000);
    const wait = live.filter(o => o.times?.preparing).map(o => (o.times.preparing - o.createdAt) / 60000);
    const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : 0);
    const hours = Array.from({ length: 24 }, () => 0);
    for (const o of live) hours[new Date(o.createdAt).getHours()]++;
    const top = {};
    for (const o of live) for (const i of o.items) top[i.name] = (top[i.name] || 0) + i.qty;
    const topDishes = Object.entries(top).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([name, qty]) => ({ name, qty }));
    if (kind === 'cuisine') {
      const open = [...by('new'), ...by('preparing')];
      const stations = {};
      for (const o of open) for (const i of o.items) stations[i.station || 'chaud'] = (stations[i.station || 'chaud'] || 0) + i.qty;
      const dishes = await Dish.find();
      return res.json({ kind, toStart: by('new').length, preparing: by('preparing').length, ready: by('ready').length,
        doneToday: by('ready').length + by('served').length, dishesMade: [...by('ready'), ...by('served')].reduce((s, o) => s + o.items.reduce((t, i) => t + i.qty, 0), 0),
        avgPrep: avg(prep), avgWait: avg(wait), oldest: open.length ? mins(open.sort((x, y) => x.createdAt - y.createdAt)[0].createdAt) : 0,
        stations, hours, topDishes, soldOut: dishes.filter(d => !d.available).map(d => d.name).slice(0, 8), low: dishes.filter(d => d.available && d.stock != null && d.stock <= Number(process.env.LOW_STOCK || 5)).map(d => ({ name: d.name, stock: d.stock })).slice(0, 8) });
    }
    if (kind === 'salle') {
      const calls = await Call.find({ resolved: false }).sort({ createdAt: 1 });
      const tables = new Set([...by('new'), ...by('preparing'), ...by('ready'), ...by('pending')].map(o => o.table));
      return res.json({ kind, pending: by('pending').length, ready: by('ready').length, served: by('served').length, cancelled: by('cancelled').length,
        tables: tables.size, calls: calls.map(c => ({ table: c.table, type: c.type, minutes: mins(c.createdAt) })),
        oldestReady: by('ready').length ? mins(by('ready').sort((x, y) => x.createdAt - y.createdAt)[0].createdAt) : 0,
        hours, topDishes, revenue: boss ? live.filter(o => o.status === 'served').reduce((s, o) => s + o.total, 0) : null });
    }
    // système (super admin)
    const [users, dishCount, faces, logs, tables] = await Promise.all([User.find(), Dish.countDocuments(), FaceTemplate.countDocuments(), Audit.find().sort({ at: -1 }).limit(8), tableList().then(t => t.length)]);
    const present = await Attendance.countDocuments({ day: localDay(), end: { $exists: false } }).catch(() => 0);
    res.json({ kind, orders: live.length, revenue: live.reduce((s, o) => s + o.total, 0), pending: by('pending').length, inKitchen: by('new').length + by('preparing').length, ready: by('ready').length, served: by('served').length,
      avgPrep: avg(prep), hours, topDishes, dishCount, tables, present, faces,
      accounts: { total: users.length, active: users.filter(u => u.active).length, byRole: users.reduce((m2, u) => ({ ...m2, [u.role]: (m2[u.role] || 0) + 1 }), {}), without2fa: users.filter(u => ['gerant', 'superadmin'].includes(u.role) && !u.totpEnabled).length },
      logs: logs.map(l => ({ at: l.at, actor: l.actor, action: l.action, detail: l.detail })) });
  }));

  // ---------- Lieu de travail, performance et tableau d'honneur ----------
  const metres = (a, b) => { const R = 6371000, rad = (x) => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  // Public : le navigateur du client sait s'il doit demander sa position.
  app.get('/api/site/policy', wrap(async (req, res) => { const v = (await Setting.findById('worksite'))?.value; res.json({ geo: !!(v?.customerCheck && Number.isFinite(v.lat)) }); }));
  app.get('/api/attendance/site', manager, wrap(async (req, res) => res.json((await Setting.findById('worksite'))?.value || null)));
  app.put('/api/attendance/site', manager, wrap(async (req, res) => {
    const { lat, lng, radius, customerCheck } = req.body || {};
    if (lat === null) { await Setting.findByIdAndDelete('worksite'); audit(req, 'lieu de travail retiré'); return res.json(null); }
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || typeof lat !== 'number' || typeof lng !== 'number') return bad(res, 'Position invalide');
    const value = { lat, lng, radius: Math.min(2000, Math.max(30, Math.round(Number(radius) || 150))), customerCheck: customerCheck === true };
    await Setting.findByIdAndUpdate('worksite', { value }, { upsert: true });
    audit(req, 'lieu de travail défini', `rayon ${value.radius} m`);
    res.json(value);
  }));

  // Classement : ponctualité (40 %), assiduité (30 %), activité (30 %) sur l'année.
  const ranking = async (year) => {
    const grace = Number(process.env.LATE_GRACE_MINUTES || 10);
    const plus = (hm, n) => { const [h, mi] = hm.split(':').map(Number); const t = h * 60 + mi + n; return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
    const today = localDay(), from = new Date(year, 0, 1), to = new Date(year + 1, 0, 1);
    const [users, recs, shifts, orders] = await Promise.all([
      User.find({ active: true, role: { $nin: ['superadmin', 'borne'] } }),
      Attendance.find({ day: { $regex: '^' + year } }).sort({ start: 1 }),
      Shift.find({ date: { $regex: '^' + year } }),
      Order.find({ createdAt: { $gte: from, $lt: to }, status: { $in: ['ready', 'served'] } }).select('readyBy servedBy')
    ]);
    const rows = users.map(u => {
      const id = String(u._id), mine = recs.filter(r => String(r.user) === id), sh = shifts.filter(s => String(s.user) === id && s.date <= today);
      const days = [...new Set(mine.map(r => r.day))];
      const sched = [...new Set(sh.map(s => s.date))];
      const first = (d) => mine.find(r => r.day === d);
      const presentOn = sched.filter(d => first(d));
      const onTime = presentOn.filter(d => { const s = sh.find(x => x.date === d); return new Date(first(d).start).toTimeString().slice(0, 5) <= plus(s.start, grace); });
      const count = orders.filter(o => (u.role === 'cuisine' ? o.readyBy : o.servedBy) === u.name).length;
      return { id: u.id, name: u.name, role: u.role, avatar: u.avatar || '', daysPresent: days.length, scheduled: sched.length, late: presentOn.length - onTime.length,
        hours: Math.round(mine.reduce((s, r) => s + minutesOf(r), 0) / 6) / 10, verified: mine.filter(r => r.verified).length, count,
        punctuality: presentOn.length ? Math.round(onTime.length / presentOn.length * 100) : null,
        attendance: sched.length ? Math.round(Math.min(1, presentOn.length / sched.length) * 100) : null };
    });
    for (const role of ['cuisine', 'salle', 'gerant']) { const g = rows.filter(r => r.role === role), max = Math.max(0, ...g.map(r => r.count)); for (const r of g) r.activity = max ? Math.round(r.count / max * 100) : null; }
    for (const r of rows) {
      const parts = [[r.punctuality, .4], [r.attendance, .3], [r.activity, .3]].filter(p => p[0] != null);
      const w = parts.reduce((s, p) => s + p[1], 0);
      r.score = w && r.daysPresent ? Math.round(parts.reduce((s, p) => s + p[0] * p[1], 0) / w) : null;
    }
    rows.sort((x, y) => (y.score ?? -1) - (x.score ?? -1) || y.daysPresent - x.daysPresent || x.name.localeCompare(y.name));
    let rk = 0; for (const r of rows) r.rank = r.score == null ? null : ++rk;
    return rows;
  };
  const winnersOf = (rows) => ({ top: rows.filter(r => r.rank && r.rank <= 3), best: Object.fromEntries(['cuisine', 'salle', 'gerant'].map(role => [role, rows.find(r => r.role === role && r.score != null) || null])) });
  app.get('/api/performance', manager, wrap(async (req, res) => {
    const year = Number(req.query.year) || new Date().getFullYear();
    if (!(year >= 2020 && year <= 2100)) return bad(res, 'Année invalide');
    const rows = await ranking(year);
    res.json({ year, rows, ...winnersOf(rows), saved: !!(await Setting.findById('honor-' + year)) });
  }));
  const saveHonor = async (year, by) => {
    const rows = await ranking(year);
    const w = winnersOf(rows);
    if (!w.top.length) return null;
    const value = { year, savedAt: new Date(), savedBy: by, ...w };
    await Setting.findByIdAndUpdate('honor-' + year, { value }, { upsert: true });
    return value;
  };
  app.saveHonor = saveHonor;
  app.autoHonor = async () => { const y = new Date().getFullYear() - 1; if (!(await Setting.findById('honor-' + y))) { const v = await saveHonor(y, 'automatique'); if (v) console.log('Tableau d\'honneur ' + y + ' enregistré'); } };
  app.post('/api/honor/:year', manager, wrap(async (req, res) => {
    const year = Number(req.params.year);
    if (!(year >= 2020 && year <= 2100)) return bad(res, 'Année invalide');
    const v = await saveHonor(year, req.user.name);
    if (!v) return bad(res, 'Aucune donnée de présence pour cette année');
    audit(req, 'tableau d\'honneur publié', String(year));
    emit('honor:updated', { year });
    res.status(201).json(v);
  }));
  app.get('/api/honor', staff, wrap(async (req, res) => res.json((await Setting.find({ _id: /^honor-/ }).sort({ _id: -1 })).map(s => s.value))));

  // ---------- Reconnaissance faciale (pointage) ----------
  // Le navigateur calcule un gabarit (128 nombres) à partir de la caméra ; le serveur le compare aux gabarits enregistrés.
  // Aucune photo n'est utilisée pour comparer. Une petite vignette est gardée FACE_PHOTO_DAYS jours comme preuve pour le gérant.
  const faceThr = () => Number(process.env.FACE_THRESHOLD || 0.45);
  const faceMargin = () => Number(process.env.FACE_MARGIN || 0.05);
  const validDesc = (d) => Array.isArray(d) && d.length === 128 && d.every(x => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 5);
  const dist = (a, b) => { let s = 0; for (let i = 0; i < 128; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
  const bestOf = (probes, templates) => { let m = Infinity; for (const p of probes) for (const t of templates) m = Math.min(m, dist(p, t)); return m; };
  const thumbOk = (t) => typeof t === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t) && t.length < 30000 ? t : undefined;
  const faceLimit = limiter({ name: 'face', windowMs: 60000, max: 40, message: 'Trop d\'essais. Patientez une minute.' });

  app.get('/api/face/status', manager, wrap(async (req, res) => {
    const [users, tpls] = await Promise.all([User.find({ active: true, role: { $nin: ['superadmin', 'borne'] } }).sort({ name: 1 }), FaceTemplate.find()]);
    res.json(users.map(u => { const t = tpls.find(x => String(x.user) === String(u._id)); return { id: u.id, name: u.name, role: u.role, enrolled: !!t, enrolledAt: t?.updatedAt || null }; }));
  }));
  app.post('/api/face/enroll/:userId', manager, wrap(async (req, res) => {
    if (!validId(req.params.userId)) return bad(res, 'Employé introuvable', 404);
    const u = await User.findById(req.params.userId);
    if (!u || ['superadmin', 'borne'].includes(u.role)) return bad(res, 'Employé introuvable', 404);
    const ds = req.body?.descriptors;
    if (req.body?.consent !== true) return bad(res, 'Le consentement de l\'employé est requis');
    if (!Array.isArray(ds) || ds.length < 3 || ds.length > 8 || !ds.every(validDesc)) return bad(res, 'Capture du visage invalide : recommencez');
    // Les captures doivent venir de la même personne.
    for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) if (dist(ds[i], ds[j]) > 0.55) return bad(res, 'Les captures ne correspondent pas à un même visage : recommencez face à la caméra, seul(e) dans l\'image.');
    // Un même visage ne peut pas être enregistré sous deux comptes.
    for (const t of await FaceTemplate.find({ user: { $ne: u._id } })) if (bestOf(ds, t.descriptors) < faceThr()) { const o = await User.findById(t.user); return bad(res, `Ce visage est déjà enregistré pour ${o?.name || 'un autre compte'}`, 409); }
    await FaceTemplate.findOneAndUpdate({ user: u._id }, { descriptors: ds, enrolledBy: req.user.name }, { upsert: true });
    audit(req, 'visage enregistré', u.name);
    res.status(201).json({ ok: true });
  }));
  app.delete('/api/face/:userId', manager, wrap(async (req, res) => {
    if (!validId(req.params.userId)) return bad(res, 'Employé introuvable', 404);
    const r = await FaceTemplate.findOneAndDelete({ user: req.params.userId });
    if (r) audit(req, 'visage effacé', String(req.params.userId));
    res.json({ ok: true });
  }));

  // Pointage par le visage. Borne (1 contre tous) ou employé connecté (1 contre 1 : son propre visage).
  const facePunch = (self) => wrap(async (req, res) => {
    const probes = req.body?.descriptors;
    if (!Array.isArray(probes) || probes.length < 1 || probes.length > 3 || !probes.every(validDesc)) return bad(res, 'Capture du visage invalide');
    if (req.body?.liveness !== true) return bad(res, 'Le contrôle de présence réelle (clignement ou mouvement de tête) n\'a pas été réussi');
    if (probes.length > 1 && dist(probes[0], probes[probes.length - 1]) > 0.5) return bad(res, 'Le visage a changé pendant le contrôle : recommencez');
    const pool = self ? await FaceTemplate.find({ user: req.user.id }) : await FaceTemplate.find();
    const scored = [];
    for (const t of pool) { const u = await User.findById(t.user); if (u && u.active && !['superadmin', 'borne'].includes(u.role)) scored.push({ u, d: bestOf(probes, t.descriptors) }); }
    scored.sort((x, y) => x.d - y.d);
    const best = scored[0], second = scored[1];
    const refuse = (why, d) => { audit(req, 'pointage visage refusé', `${why}${Number.isFinite(d) ? ' (distance ' + d.toFixed(2) + ')' : ''}`); return res.status(403).json({ error: why }); };
    if (!best) return refuse(self ? 'Votre visage n\'est pas enregistré. Demandez au gérant de l\'enregistrer.' : 'Aucun visage enregistré');
    if (best.d >= faceThr()) return refuse('Visage non reconnu', best.d);
    if (second && second.d - best.d < faceMargin()) return refuse('Reconnaissance incertaine : rapprochez-vous et regardez la caméra', best.d);
    const u = best.u;
    // Évite un « départ » immédiat par un second passage involontaire.
    const recent = await Attendance.findOne({ user: u._id, $or: [{ start: { $gt: new Date(Date.now() - 45000) } }, { end: { $gt: new Date(Date.now() - 45000) } }] });
    if (recent) return res.json({ kind: 'déjà', name: u.name, role: u.role, at: new Date(), message: 'Déjà pointé à l\'instant' });
    // Lieu de travail : la borne est dans le restaurant ; depuis un téléphone, la position doit être celle du restaurant.
    let place = 'borne';
    if (self) {
      const site = (await Setting.findById('worksite'))?.value;
      if (site && Number.isFinite(site.lat)) {
        const g = req.body?.geo;
        if (!g || !Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return refuse('Activez la localisation : le pointage n\'est possible que sur le lieu de travail');
        const d = metres(site, g);
        if (d > Number(site.radius || 150) + Math.min(Number(g.acc) || 0, 100)) return refuse(`Vous n'êtes pas sur le lieu de travail (à ${Math.round(d)} m)`);
        place = 'sur site';
      } else place = 'non contrôlé';
    }
    const kind = await punch(u, u.name, 'visage', { place, verified: place !== 'non contrôlé' });
    const thumb = thumbOk(req.body?.thumb);
    const last = await Attendance.findOne({ user: u._id }).sort({ updatedAt: -1 });
    if (last) { if (thumb) last.thumb = thumb; last.score = Number(best.d.toFixed(3)); await last.save(); }
    audit(req, 'pointage ' + kind + ' (visage)', `${u.name} · distance ${best.d.toFixed(2)}`);
    res.json({ kind, name: u.name, role: u.role, at: new Date(), ...(await stateOf(u._id)) });
  });
  app.post('/api/attendance/face', kiosk, faceLimit, facePunch(false));
  app.post('/api/attendance/face/self', staff, faceLimit, facePunch(true));

  // Preuves du jour (vignettes) pour le gérant.
  app.get('/api/attendance/photos', manager, wrap(async (req, res) => {
    if (!validId(req.query.userId)) return bad(res, 'Employé introuvable', 404);
    const day = dayOk(req.query.date) ? req.query.date : localDay();
    const recs = await Attendance.find({ user: req.query.userId, day }).sort({ start: 1 });
    res.json(recs.map(r => ({ id: r.id, start: r.start, end: r.end, method: r.method, score: r.score ?? null, by: r.by || '', thumb: r.thumb || null })));
  }));

  // Heures de la semaine : minutes travaillées par personne et par jour.
  app.get('/api/attendance/week', manager, wrap(async (req, res) => {
    await closeStale();
    const to = dayOk(req.query.to) ? req.query.to : localDay();
    const days = Array.from({ length: 7 }, (_, i) => localDay(new Date(new Date(to + 'T12:00').getTime() - (6 - i) * 864e5)));
    const [users, recs] = await Promise.all([User.find({ active: true, role: { $nin: ['superadmin', 'borne'] } }).sort({ name: 1 }), Attendance.find({ day: { $in: days } })]);
    res.json({ days, people: users.map(u => ({ id: u.id, name: u.name, role: u.role, minutes: days.map(d => recs.filter(r => String(r.user) === String(u._id) && r.day === d).reduce((s, r) => s + minutesOf(r), 0)) })) });
  }));

  // Commandes « à confirmer » que personne n'a confirmées à temps : annulées automatiquement (PENDING_MINUTES, 10 par défaut).
  app.expirePending = async () => {
    const old = await Order.find({ status: 'pending', createdAt: { $lt: new Date(Date.now() - pendingMinutes() * 60000) } });
    let n = 0;
    for (const o of old) {
      const r = await Order.findOneAndUpdate({ _id: o._id, status: 'pending' }, { $set: { status: 'cancelled', cancelledBy: 'système', cancelReason: 'Aucun serveur n\'a pu confirmer la commande. Appelez un serveur ou recommandez.', 'times.cancelled': new Date() } }, { returnDocument: 'after' });
      if (!r) continue;
      n++;
      await giveStock(r.items);
      emit('order:updated', r);
      emit('order:updated', clean(r), `order:${r.id}`);
      push.notifyOrder(r.id, { title: `Commande n° ${r.number} annulée`, body: 'Aucun serveur n\'a pu la confirmer. Appelez un serveur.', url: `/suivi/${r.id}?k=${r.accessKey}` }).catch(() => {});
    }
    return n;
  };

  // ---------- Erreurs ----------
  app.use('/api', (req, res) => bad(res, 'Route inconnue', 404));
  app.use((err, req, res, next) => {
    if (err.name === 'ValidationError' || err.name === 'CastError') return bad(res, err.message);
    console.error(err);
    recordError('serveur', err, `${req.method} ${req.path}`);
    res.status(500).json({ error: 'Erreur serveur' });
  });
  return app;
}

function pickDish(b = {}, partial = false) {
  const out = {};
  const set = (k, v) => { if (!partial || b[k] !== undefined) out[k] = v; };
  set('name', typeof b.name === 'string' ? b.name.trim() : b.name);
  set('description', b.description);
  set('nameEn', typeof b.nameEn === 'string' ? b.nameEn.trim().slice(0, 80) : b.nameEn);
  set('descriptionEn', typeof b.descriptionEn === 'string' ? b.descriptionEn.trim().slice(0, 300) : b.descriptionEn);
  if (!partial || b.price !== undefined) out.price = Number(b.price);
  set('category', typeof b.category === 'string' ? b.category.trim().slice(0, 30) : b.category);
  if (!partial || b.photo !== undefined) { const ok = typeof b.photo === 'string' && /^\/(api\/)?img\/[\w.-]+$/.test(b.photo); if (ok) out.photo = b.photo; else if (!partial) out.photo = '/img/pizza3.jpg'; }
  if (!partial || b.available !== undefined) out.available = b.available !== false;
  if (!partial || b.featured !== undefined) out.featured = !!b.featured;
  if (!partial || b.stock !== undefined) { const n = b.stock === '' || b.stock == null ? null : Math.floor(Number(b.stock)); out.stock = Number.isFinite(n) && n >= 0 ? n : null; }
  set('allergens', Array.isArray(b.allergens) ? b.allergens : []);
  set('station', b.station);
  if (!partial || b.options !== undefined) out.options = (Array.isArray(b.options) ? b.options : []).slice(0, 6).map(o => ({ name: String(o?.name || '').trim().slice(0, 40), required: !!o?.required, choices: (Array.isArray(o?.choices) ? o.choices : []).slice(0, 12).map(c => ({ label: String(c?.label || '').trim().slice(0, 40), extra: Math.max(0, Math.round(Number(c?.extra) || 0)) })).filter(c => c.label) })).filter(o => o.name && o.choices.length);
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}
