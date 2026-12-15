import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import mongoose from 'mongoose';
import helmet from 'helmet';
import { User, Dish, Order, Call, Counter, Audit, nextOrderNumber, TABLE_COUNT } from './models.js';
import { verifyToken, signToken, passwordProblem } from './auth.js';
import { jwtSecret, requireTableCode, tableCode, sameCode, limiter, corsOrigins, PROD } from './config.js';

jwtSecret(); // refuse de démarrer en production sans secret solide
const DUMMY_HASH = bcrypt.hashSync('mot-de-passe-factice', 11);
const ROLE_ORDER = { cuisine: 1, salle: 1, gerant: 2 };

export function createApp({ io, publicUrl = 'http://localhost:5173' } = {}) {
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
  app.use(express.json({ limit: '100kb' }));

  // Limites de débit : connexion, commandes, appels, annulations, essais de code de table.
  const loginLimit = limiter({ windowMs: 15 * 60000, max: 10, message: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.' });
  const orderLimit = limiter({ windowMs: 10 * 60000, max: 12, message: 'Trop de commandes envoyées. Patientez quelques minutes ou appelez un serveur.' });
  const callLimit = limiter({ windowMs: 10 * 60000, max: 20, message: 'Trop d\'appels. Un serveur arrive.' });
  const cancelLimit = limiter({ windowMs: 10 * 60000, max: 15 });
  const codeFails = limiter({ windowMs: 10 * 60000, max: 8, message: 'Trop d\'essais de code. Demandez le code à un serveur.' });

  // Code de table : prouve la présence à table. Désactivable (REQUIRE_TABLE_CODE=false) pour les essais.
  const epoch = async () => (await Counter.findById('codeEpoch'))?.seq || 0;
  const checkTable = async (req, res, table) => {
    if (!requireTableCode()) return true;
    if (codeFails.blocked(req)) { bad(res, 'Trop d\'essais de code. Demandez le code à un serveur.', 429); return false; }
    if (!sameCode(req.body?.code, tableCode(table, await epoch()))) {
      codeFails.count(req);
      bad(res, 'Code de table incorrect. Le code à 4 chiffres est inscrit sur votre table, à côté du QR code.', 403);
      return false;
    }
    return true;
  };
  // Les numéros de téléphone ne sortent jamais vers le public.
  const clean = (o) => { const j = o.toObject ? o.toObject() : { ...o }; delete j.phone; return j; };
  const emit = (event, payload, room = 'staff') => io && io.to(room).emit(event, payload);

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
  const validId = (id) => mongoose.isValidObjectId(id);

  // Le rôle vient toujours de la base (jamais du jeton) : un compte désactivé ou révoqué est refusé immédiatement.
  const auth = (minRole) => async (req, res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return bad(res, 'Authentification requise', 401);
    const p = await verifyToken(token).catch(() => null);
    if (!p) return bad(res, 'Session expirée', 401);
    req.user = p;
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

  app.get('/api/health', (req, res) => res.json({ ok: true }));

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
    u.failedLogins = 0; u.lockedUntil = undefined; u.lastLoginAt = new Date();
    await u.save();
    req.user = { name: u.name, role: u.role };
    audit(req, 'connexion', u.email);
    res.json({ token: signToken(u), user: { id: u.id, name: u.name, role: u.role, email: u.email } });
  }));

  // Changer son propre mot de passe : les autres appareils sont déconnectés.
  app.patch('/api/auth/password', staff, loginLimit, wrap(async (req, res) => {
    const { current, password } = req.body || {};
    const u = await User.findById(req.user.id);
    if (!u || !(await bcrypt.compare(String(current || ''), u.passwordHash))) return bad(res, 'Mot de passe actuel incorrect', 403);
    const problem = passwordProblem(password, u.email);
    if (problem) return bad(res, problem);
    u.passwordHash = await bcrypt.hash(String(password), 11);
    u.tokenVersion = (u.tokenVersion || 0) + 1;
    await u.save();
    kick(u.id);
    audit(req, 'mot de passe modifié', u.email);
    res.json({ token: signToken(u) });
  }));

  // Journal des actions (gérant et super admin).
  app.get('/api/audit', manager, wrap(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    res.json(await Audit.find().sort({ at: -1 }).limit(limit));
  }));

  // ---------- Comptes du personnel (super admin uniquement) ----------
  const ROLES = ['cuisine', 'salle', 'gerant'];
  const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active !== false, createdAt: u.createdAt, locked: !!(u.lockedUntil && u.lockedUntil > new Date()), lastLoginAt: u.lastLoginAt });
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
    const u = await User.create({ name: String(name).trim(), email: mail, role, passwordHash: await bcrypt.hash(String(password), 11) });
    audit(req, 'compte créé', `${u.email} (${role})`);
    res.status(201).json(pub(u));
  }));

  app.patch('/api/users/:id', root, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Compte introuvable', 404);
    const u = await User.findById(req.params.id);
    if (!u) return bad(res, 'Compte introuvable', 404);
    const { name, role, active, password, unlock } = req.body || {};
    if (u.role === 'superadmin' && (role !== undefined || active === false)) return bad(res, 'Le compte super admin ne peut pas être modifié ainsi', 409);
    if (name !== undefined) { if (!String(name).trim()) return bad(res, 'Le nom est requis'); u.name = String(name).trim(); }
    if (role !== undefined) { if (!ROLES.includes(role)) return bad(res, 'Poste invalide'); u.role = role; }
    if (active !== undefined) u.active = !!active;
    let revoke = (role !== undefined && role !== u.role) || active === false;
    if (password !== undefined && password !== '') { const problem = passwordProblem(password, u.email); if (problem) return bad(res, problem); u.passwordHash = await bcrypt.hash(String(password), 11); revoke = true; }
    if (unlock) { u.lockedUntil = undefined; u.failedLogins = 0; }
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
    kick(u.id);
    audit(req, 'compte supprimé', u.email);
    res.json({ ok: true });
  }));

  // ---------- Carte ----------
  app.get('/api/menu', wrap(async (req, res) => {
    const dishes = await Dish.find().sort({ category: 1, createdAt: 1 });
    res.json(dishes);
  }));

  app.post('/api/dishes', manager, wrap(async (req, res) => {
    const d = pickDish(req.body);
    if (!d.name || !(d.price >= 0) || !d.category) return bad(res, 'Nom, prix et catégorie requis');
    const dish = await Dish.create(d);
    audit(req, 'plat créé', dish.name);
    emit('menu:updated', dish, 'all');
    res.status(201).json(dish);
  }));

  app.put('/api/dishes/:id', manager, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Plat introuvable', 404);
    const dish = await Dish.findByIdAndUpdate(req.params.id, pickDish(req.body, true), { returnDocument: 'after', runValidators: true });
    if (!dish) return bad(res, 'Plat introuvable', 404);
    audit(req, 'plat modifié', `${dish.name} (${dish.price} FCFA)`);
    emit('menu:updated', dish, 'all');
    res.json(dish);
  }));

  app.patch('/api/dishes/:id/availability', staff, wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Plat introuvable', 404);
    const dish = await Dish.findByIdAndUpdate(req.params.id, { available: !!req.body.available }, { returnDocument: 'after' });
    if (!dish) return bad(res, 'Plat introuvable', 404);
    audit(req, dish.available ? 'plat remis en vente' : 'plat épuisé', dish.name);
    emit('menu:updated', dish, 'all');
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
  app.post('/api/orders', orderLimit, wrap(async (req, res) => {
    const { customerName, phone, table, items, note } = req.body || {};
    const tableNo = Number(table);
    if (!customerName || !String(customerName).trim()) return bad(res, 'Votre nom est requis');
    if (!phone || String(phone).replace(/\D/g, '').length < 8) return bad(res, 'Numéro de téléphone invalide');
    if (!Number.isInteger(tableNo) || tableNo < 1 || tableNo > TABLE_COUNT) return bad(res, `Numéro de table invalide (1 à ${TABLE_COUNT})`);
    if (!Array.isArray(items) || !items.length || items.length > 40) return bad(res, 'Le panier est vide ou trop grand');
    if (!(await checkTable(req, res, tableNo))) return;
    const cleanPhone = String(phone).trim().slice(0, 30);
    if (await Order.countDocuments({ phone: cleanPhone, status: { $in: ['new', 'preparing', 'ready'] } }) >= 6) return bad(res, 'Vous avez déjà plusieurs commandes en cours. Attendez qu\'elles soient servies.', 429);
    const ids = items.map(i => i.dishId);
    if (ids.some(id => !validId(id))) return bad(res, 'Plat invalide');
    const dishes = await Dish.find({ _id: { $in: ids } });
    const byId = new Map(dishes.map(d => [d.id, d]));
    const lines = [];
    let total = 0;
    for (const i of items) {
      const d = byId.get(String(i.dishId));
      const qty = Number(i.qty);
      if (!d) return bad(res, 'Plat introuvable');
      if (!d.available) return bad(res, `« ${d.name} » n'est plus disponible`, 409);
      if (!Number.isInteger(qty) || qty < 1 || qty > 20) return bad(res, 'Quantité invalide');
      const picked = [];
      for (const o of d.options || []) {
        const sel = (Array.isArray(i.options) ? i.options : []).find(x => x && x.name === o.name);
        const ch = sel && o.choices.find(c => c.label === sel.label);
        if (sel && !ch) return bad(res, `Option invalide pour « ${d.name} »`);
        if (!ch && o.required) return bad(res, `Choisissez « ${o.name} » pour ${d.name}`);
        if (ch) picked.push({ name: o.name, label: ch.label, extra: ch.extra || 0 });
      }
      const unit = d.price + picked.reduce((s, p) => s + p.extra, 0);
      total += unit * qty;
      lines.push({ dish: d._id, name: d.name, price: unit, qty, options: picked, note: String(i.note || '').slice(0, 200), photo: d.photo, station: d.station });
    }
    const order = await Order.create({
      number: await nextOrderNumber(), table: tableNo, customerName: String(customerName).trim().slice(0, 60),
      phone: String(phone).trim().slice(0, 30), items: lines, note: String(note || '').slice(0, 300), total
    });
    emit('order:new', clean(order));
    res.status(201).json(clean(order));
  }));

  // plusieurs commandes d'un coup (« Mon espace » du client)
  app.post('/api/orders/batch', wrap(async (req, res) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).filter(validId).slice(0, 30);
    res.json((await Order.find({ _id: { $in: ids } }).sort({ createdAt: -1 })).map(clean));
  }));

  app.get('/api/orders/:id', wrap(async (req, res) => {
    if (!validId(req.params.id)) return bad(res, 'Commande introuvable', 404);
    const o = await Order.findById(req.params.id);
    if (!o) return bad(res, 'Commande introuvable', 404);
    res.json(clean(o));
  }));

  // commandes d'une table (pour l'addition du client): même nom + téléphone requis
  app.post('/api/orders/lookup', cancelLimit, wrap(async (req, res) => {
    const { table, phone } = req.body || {};
    const since = new Date(Date.now() - 6 * 3600 * 1000);
    const orders = await Order.find({ table: Number(table), phone: String(phone || '').trim(), createdAt: { $gte: since }, status: { $ne: 'cancelled' } }).sort({ createdAt: 1 });
    res.json(orders.map(clean));
  }));

  app.get('/api/orders', staff, wrap(async (req, res) => {
    const q = {};
    if (req.query.status) q.status = { $in: String(req.query.status).split(',') };
    const since = new Date(); since.setHours(0, 0, 0, 0);
    if (!req.query.status || req.query.status.includes('served')) q.createdAt = { $gte: since };
    res.json(await Order.find(q).sort({ createdAt: 1 }));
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
    o.set(`times.${status}`, new Date());
    await o.save();
    audit(req, 'commande ' + status, `n°${o.number} table ${o.table}`);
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
    const h = req.headers.authorization || '';
    let by = 'client';
    if (h.startsWith('Bearer ')) {
      const p = await verifyToken(h.slice(7));
      if (!p) return bad(res, 'Session expirée', 401);
      by = p.name || p.role;
    } else {
      if (String(req.body?.phone || '').trim() !== o.phone) return bad(res, 'Téléphone incorrect', 403);
      if (o.status !== 'new') return bad(res, 'La cuisine a déjà commencé : demandez à un serveur', 409);
    }
    o.status = 'cancelled';
    o.cancelledBy = by;
    o.cancelReason = String(req.body?.reason || (by === 'client' ? 'Annulée par le client' : '')).slice(0, 120);
    o.set('times.cancelled', new Date());
    await o.save();
    if (by !== 'client') audit({ ...req, user: { name: by, role: 'personnel' } }, 'commande annulée', `n°${o.number} table ${o.table} : ${o.cancelReason}`);
    emit('order:updated', o);
    emit('order:updated', clean(o), `order:${o.id}`);
    res.json(h.startsWith('Bearer ') ? o : clean(o));
  }));

  // ---------- Appels ----------
  app.post('/api/calls', callLimit, wrap(async (req, res) => {
    const { table, type, customerName } = req.body || {};
    const t = Number(table);
    if (!Number.isInteger(t) || t < 1 || t > TABLE_COUNT) return bad(res, 'Table invalide');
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
    const [orders, calls] = await Promise.all([Order.find({ status: { $in: ['new', 'preparing', 'ready'] } }), Call.find({ resolved: false })]);
    const eating = await Order.find({ status: 'served', paid: false, updatedAt: { $gte: new Date(Date.now() - 90 * 60000) } });
    const tables = [];
    for (let n = 1; n <= TABLE_COUNT; n++) {
      const o = orders.filter(x => x.table === n);
      const c = calls.filter(x => x.table === n);
      let state = 'libre';
      if (c.length) state = 'appel';
      else if (o.some(x => x.status === 'ready')) state = 'servir';
      else if (o.length) state = 'prep';
      else if (eating.some(x => x.table === n)) state = 'mange';
      tables.push({ number: n, state, orders: o.map(x => x.id), calls: c.map(x => ({ id: x.id, type: x.type })), customer: (o[0] || eating.find(x => x.table === n))?.customerName || null });
    }
    res.json(tables);
  }));

  // Codes de table pour l'impression des QR (gérant) ; « rotate » invalide tous les anciens codes.
  app.get('/api/tables/codes', manager, wrap(async (req, res) => {
    const e = await epoch();
    res.json({ required: requireTableCode(), codes: Array.from({ length: TABLE_COUNT }, (_, i) => ({ table: i + 1, code: tableCode(i + 1, e) })) });
  }));
  app.post('/api/tables/codes/rotate', manager, wrap(async (req, res) => {
    await Counter.findOneAndUpdate({ _id: 'codeEpoch' }, { $inc: { seq: 1 } }, { upsert: true });
    audit(req, 'codes de table renouvelés');
    const e = await epoch();
    res.json({ required: requireTableCode(), codes: Array.from({ length: TABLE_COUNT }, (_, i) => ({ table: i + 1, code: tableCode(i + 1, e) })) });
  }));

  // Encaissement à la table (espèces, Mobile Money, carte) : le personnel enregistre le règlement.
  const METHODS = ['cash', 'momo', 'card'];
  const unpaid = (n) => Order.find({ table: n, status: { $ne: 'cancelled' }, paid: false, createdAt: { $gte: new Date(Date.now() - 12 * 3600 * 1000) } }).sort({ createdAt: 1 });
  app.get('/api/tables/:n/bill', staff, wrap(async (req, res) => {
    const n = Number(req.params.n);
    if (!Number.isInteger(n) || n < 1 || n > TABLE_COUNT) return bad(res, 'Table invalide');
    const orders = await unpaid(n);
    res.json({ table: n, orders: orders.map(clean), total: orders.reduce((s, o) => s + o.total, 0) });
  }));
  app.post('/api/tables/:n/pay', staff, wrap(async (req, res) => {
    const n = Number(req.params.n);
    if (!Number.isInteger(n) || n < 1 || n > TABLE_COUNT) return bad(res, 'Table invalide');
    if (req.user.role === 'cuisine') return bad(res, 'Seuls la salle et le gérant encaissent', 403);
    const method = req.body?.method;
    if (!METHODS.includes(method)) return bad(res, 'Mode de paiement invalide');
    const orders = await unpaid(n);
    if (!orders.length) return bad(res, 'Rien à encaisser sur cette table', 409);
    if (orders.some(o => o.status !== 'served' && req.body?.force !== true)) return bad(res, 'Des plats ne sont pas encore servis. Confirmez pour encaisser quand même.', 409);
    const now = new Date();
    await Order.updateMany({ _id: { $in: orders.map(o => o._id) } }, { $set: { paid: true, payMethod: method, paidAt: now } });
    audit(req, 'encaissement', `table ${n} : ${orders.reduce((s, o) => s + o.total, 0)} FCFA (${method})`);
    emit('order:updated', { table: n, paid: true });
    res.json({ table: n, total: orders.reduce((s, o) => s + o.total, 0), method, orders: orders.length });
  }));

  app.get('/api/tables/:n/qr', manager, wrap(async (req, res) => {
    const n = Number(req.params.n);
    if (!Number.isInteger(n) || n < 1 || n > TABLE_COUNT) return bad(res, 'Table invalide');
    const url = `${publicUrl}/t/${n}?c=${tableCode(n, await epoch())}`;
    const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 360 });
    res.json({ table: n, url, dataUrl });
  }));

  app.get('/api/stats', manager, wrap(async (req, res) => {
    const since = new Date(); since.setHours(0, 0, 0, 0);
    const orders = await Order.find({ createdAt: { $gte: since }, status: { $ne: 'cancelled' } });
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
    const ok = all.filter(o => o.status !== 'cancelled');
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
    res.json({
      byMethod,
      from: ymd(from), to: ymd(new Date(to.getTime() - 86400000)),
      orders: ok.length, cancelled: all.length - ok.length, revenue, basket: ok.length ? Math.round(revenue / ok.length) : 0,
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

  // ---------- Erreurs ----------
  app.use('/api', (req, res) => bad(res, 'Route inconnue', 404));
  app.use((err, req, res, next) => {
    if (err.name === 'ValidationError' || err.name === 'CastError') return bad(res, err.message);
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  });
  return app;
}

function pickDish(b = {}, partial = false) {
  const out = {};
  const set = (k, v) => { if (!partial || b[k] !== undefined) out[k] = v; };
  set('name', typeof b.name === 'string' ? b.name.trim() : b.name);
  set('description', b.description);
  if (!partial || b.price !== undefined) out.price = Number(b.price);
  set('category', b.category);
  set('photo', b.photo);
  if (!partial || b.available !== undefined) out.available = b.available !== false;
  if (!partial || b.featured !== undefined) out.featured = !!b.featured;
  set('allergens', Array.isArray(b.allergens) ? b.allergens : []);
  set('station', b.station);
  if (!partial || b.options !== undefined) out.options = (Array.isArray(b.options) ? b.options : []).slice(0, 6).map(o => ({ name: String(o?.name || '').trim().slice(0, 40), required: !!o?.required, choices: (Array.isArray(o?.choices) ? o.choices : []).slice(0, 12).map(c => ({ label: String(c?.label || '').trim().slice(0, 40), extra: Math.max(0, Math.round(Number(c?.extra) || 0)) })).filter(c => c.label) })).filter(o => o.name && o.choices.length);
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}
