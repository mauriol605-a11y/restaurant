import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { seed } from '../src/seed.js';
import { Dish } from '../src/models.js';

let mongo, server, base, io, rootToken, staffToken, gerantToken, cuisineToken, dishes;
const PW = 'phrase-secrete-test';
let codes = {};
const api = async (method, path, body, token) => {
  if (method === 'POST' && (path === '/api/orders' || path === '/api/calls') && body && !('code' in body)) body = { ...body, code: codes[Number(body.table)] };
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
};
const login = async (email, password = PW) => (await api('POST', '/api/auth/login', { email, password, returnToken: true })).data?.token;

before(async () => {
  process.env.RATE_LIMIT_OFF = 'true';
  process.env.REQUIRE_CONFIRMATION = 'false';
  process.env.SUPERADMIN_EMAIL = 'root@test.bj';
  process.env.SUPERADMIN_PASSWORD = PW;
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 90000 } });
  await mongoose.connect(mongo.getUri('test'));
  await seed({ log: () => {} });
  let app;
  server = http.createServer((req, res) => app(req, res));
  io = new Server(server, { cors: { origin: '*' } });
  io.on('connection', (s) => { s.join('all'); if (s.handshake.auth?.token) s.join('staff'); if (s.handshake.auth?.orderId) s.join('order:' + s.handshake.auth.orderId); });
  app = createApp({ io });
  globalThis.__app = app;
  await new Promise(r => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
  rootToken = await login('root@test.bj');
  for (const [name, email, role] of [['Chef', 'cuisine@test.bj', 'cuisine'], ['Serveur', 'salle@test.bj', 'salle'], ['Gérant', 'gerant@test.bj', 'gerant']]) {
    const r = await api('POST', '/api/users', { name, email, role, password: PW }, rootToken);
    assert.equal(r.status, 201);
  }
  cuisineToken = await login('cuisine@test.bj'); staffToken = await login('salle@test.bj'); gerantToken = await login('gerant@test.bj');
  dishes = (await api('GET', '/api/menu')).data;
  for (const c of (await api('GET', '/api/tables/codes', null, gerantToken)).data.codes) codes[c.table] = c.code;
});
after(async () => { io.close(); server.close(); await mongoose.disconnect(); await mongo.stop(); });

const byName = (n) => dishes.find(d => d.name.startsWith(n));

test('connexion refuse un mauvais mot de passe', async () => {
  assert.equal((await api('POST', '/api/auth/login', { email: 'salle@test.bj', password: 'faux' })).status, 401);
});

test('le super admin gère les comptes ; les autres postes n\'y ont pas accès', async () => {
  assert.equal((await api('GET', '/api/users', null, gerantToken)).status, 403);
  assert.equal((await api('GET', '/api/users', null, staffToken)).status, 403);
  assert.equal((await api('GET', '/api/users')).status, 401);
  const list = (await api('GET', '/api/users', null, rootToken)).data;
  assert.ok(list.some(u => u.role === 'superadmin') && list.length === 4);
  assert.ok(list.every(u => !('passwordHash' in u)));
  assert.equal((await api('POST', '/api/users', { name: 'X', email: 'cuisine@test.bj', role: 'cuisine', password: PW }, rootToken)).status, 409);
  assert.equal((await api('POST', '/api/users', { name: 'X', email: 'x@test.bj', role: 'cuisine', password: 'court' }, rootToken)).status, 400);
  assert.equal((await api('POST', '/api/users', { name: 'X', email: 'x@test.bj', role: 'superadmin', password: PW }, rootToken)).status, 400);
});

test('désactiver un compte bloque la connexion, le réactiver la rétablit, changer le mot de passe fonctionne', async () => {
  const u = (await api('POST', '/api/users', { name: 'Temp', email: 'temp@test.bj', role: 'salle', password: PW }, rootToken)).data;
  assert.ok(await login('temp@test.bj'));
  await api('PATCH', `/api/users/${u.id}`, { active: false }, rootToken);
  assert.equal((await api('POST', '/api/auth/login', { email: 'temp@test.bj', password: PW })).status, 403);
  await api('PATCH', `/api/users/${u.id}`, { active: true, password: 'nouveau-mdp-1234' }, rootToken);
  assert.equal(await login('temp@test.bj'), undefined);
  assert.ok(await login('temp@test.bj', 'nouveau-mdp-1234'));
  assert.equal((await api('DELETE', `/api/users/${u.id}`, null, rootToken)).status, 200);
  const root = (await api('GET', '/api/users', null, rootToken)).data.find(x => x.role === 'superadmin');
  assert.equal((await api('DELETE', `/api/users/${root.id}`, null, rootToken)).status, 409);
});

test('la carte est publique, en FCFA', async () => {
  assert.ok(dishes.length >= 12);
  assert.ok(byName('Pizza Margherita').price === 5000);
});

test('commande refusée sans nom, téléphone ou table valide', async () => {
  const item = { dishId: dishes[0]._id, qty: 1 };
  assert.equal((await api('POST', '/api/orders', { customerName: '', phone: '0197000000', table: 3, items: [item] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { customerName: 'A', phone: '12', table: 3, items: [item] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { customerName: 'A', phone: '0197000000', table: 999, items: [item] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { customerName: 'A', phone: '0197000000', table: 3, items: [] })).status, 400);
});

test('le prix est recalculé côté serveur et le personnel reçoit la commande en direct', async () => {
  const sock = ioc(base, { auth: { token: staffToken }, transports: ['websocket'] });
  await new Promise(r => sock.on('connect', r));
  const got = new Promise(r => sock.once('order:new', r));
  const a = byName('Pizza Margherita'), b = byName('Café espresso');
  const r = await api('POST', '/api/orders', { customerName: 'Afi', phone: '+229 01 97 00 00 00', table: 12, items: [{ dishId: a._id, qty: 1, price: 1, options: [{ name: 'Taille', label: 'Moyenne' }] }, { dishId: b._id, qty: 2 }] });
  assert.equal(r.status, 201);
  assert.equal(r.data.total, a.price + 2 * b.price);
  assert.equal(r.data.status, 'new');
  assert.equal((await got)._id, r.data._id);
  sock.close();
  const batch = await api('POST', '/api/orders/batch', { items: [{ id: r.data._id, k: r.data.accessKey }, { id: 'pas-un-id', k: 'x' }, { id: r.data._id, k: 'mauvaise-cle' }] });
  assert.equal(batch.data.length, 1);
});

test('cycle de vie : nouveau, en préparation, prêt, servi, avec les droits par rôle', async () => {
  const o = (await api('POST', '/api/orders', { customerName: 'Koffi', phone: '0198765432', table: 9, items: [{ dishId: byName('Spaghetti')._id, qty: 1 }] })).data;
  assert.equal((await api('PATCH', `/api/orders/${o._id}/status`, { status: 'ready' }, cuisineToken)).status, 409);
  assert.equal((await api('PATCH', `/api/orders/${o._id}/status`, { status: 'preparing' })).status, 401);
  const track = ioc(base, { auth: { orderId: o._id }, transports: ['websocket'] });
  await new Promise(r => track.on('connect', r));
  const upd = new Promise(r => track.once('order:updated', r));
  assert.equal((await api('PATCH', `/api/orders/${o._id}/status`, { status: 'preparing' }, cuisineToken)).data.status, 'preparing');
  assert.equal((await upd).status, 'preparing');
  track.close();
  assert.equal((await api('PATCH', `/api/orders/${o._id}/status`, { status: 'ready' }, cuisineToken)).data.status, 'ready');
  assert.equal((await api('PATCH', `/api/orders/${o._id}/status`, { status: 'served' }, cuisineToken)).status, 403);
  assert.equal((await api('PATCH', `/api/orders/${o._id}/status`, { status: 'served' }, staffToken)).data.status, 'served');
});

test('un plat épuisé ne peut plus être commandé', async () => {
  const d = byName('Café glacé');
  assert.equal((await api('PATCH', `/api/dishes/${d._id}/availability`, { available: false }, staffToken)).data.available, false);
  assert.equal((await api('POST', '/api/orders', { customerName: 'Inès', phone: '0197112233', table: 4, items: [{ dishId: d._id, qty: 1 }] })).status, 409);
  await api('PATCH', `/api/dishes/${d._id}/availability`, { available: true }, staffToken);
});

test('appels serveur et addition, sans doublon', async () => {
  const a = await api('POST', '/api/calls', { table: 5, type: 'bill', customerName: 'Léa' });
  const b = await api('POST', '/api/calls', { table: 5, type: 'bill' });
  assert.equal(a.data._id, b.data._id);
  assert.equal((await api('GET', '/api/floor', null, staffToken)).data.find(t => t.number === 5).state, 'appel');
  await api('PATCH', `/api/calls/${a.data._id}/resolve`, null, staffToken);
  assert.equal((await api('GET', '/api/calls', null, staffToken)).data.some(c => c._id === a.data._id), false);
});

test('seul le gérant modifie la carte, génère les QR et voit les stats', async () => {
  const body = { name: 'Café', price: 500, category: 'Boissons', station: 'bar' };
  assert.equal((await api('POST', '/api/dishes', body, staffToken)).status, 403);
  const c = await api('POST', '/api/dishes', body, gerantToken);
  assert.equal(c.status, 201);
  assert.equal((await api('PUT', `/api/dishes/${c.data._id}`, { price: 600 }, gerantToken)).data.price, 600);
  assert.equal((await api('DELETE', `/api/dishes/${c.data._id}`, null, gerantToken)).status, 200);
  assert.equal(await Dish.findById(c.data._id), null);
  const qr = await api('GET', '/api/tables/7/qr', null, gerantToken);
  assert.match(qr.data.dataUrl, /^data:image\/png;base64,/);
  assert.match(qr.data.url, /\/t\/7\?c=\d{4}$/);
  const st = (await api('GET', '/api/stats', null, gerantToken)).data;
  assert.ok(st.orders >= 2 && st.revenue > 0);
  assert.equal((await api('GET', '/api/stats', null, staffToken)).status, 403);
});

test('options de plat : choix obligatoire, supplément ajouté au prix', async () => {
  const pizza = byName('Pizza Margherita');
  assert.ok(pizza.options.some(o => o.name === 'Taille' && o.required));
  const base = { customerName: 'Opt', phone: '97000000', table: 5 };
  assert.equal((await api('POST', '/api/orders', { ...base, items: [{ dishId: pizza._id, qty: 1 }] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { ...base, items: [{ dishId: pizza._id, qty: 1, options: [{ name: 'Taille', label: 'Énorme' }] }] })).status, 400);
  const r = await api('POST', '/api/orders', { ...base, items: [{ dishId: pizza._id, qty: 2, options: [{ name: 'Taille', label: 'Grande' }, { name: 'Suppléments', label: 'Olives' }] }] });
  assert.equal(r.status, 201);
  assert.equal(r.data.total, (5000 + 1500 + 300) * 2);
  assert.equal(r.data.items[0].options.length, 2);
});

test('annulation : le client avant la cuisine avec sa clé, le personnel ensuite', async () => {
  const d = byName('Spaghetti');
  const mk = async () => (await api('POST', '/api/orders', { customerName: 'Ann', phone: '96111111', table: 6, items: [{ dishId: d._id, qty: 1 }] })).data;
  const a = await mk();
  assert.equal((await api('PATCH', `/api/orders/${a._id}/cancel`, { key: 'mauvaise-cle' })).status, 404);
  assert.equal((await api('PATCH', `/api/orders/${a._id}/cancel`, { phone: '96111111' })).status, 404, 'le téléphone seul ne suffit plus');
  const ok = await api('PATCH', `/api/orders/${a._id}/cancel`, { key: a.accessKey });
  assert.equal(ok.status, 200); assert.equal(ok.data.status, 'cancelled');
  assert.equal((await api('PATCH', `/api/orders/${a._id}/cancel`, { key: a.accessKey })).status, 409);
  const b = await mk();
  await api('PATCH', `/api/orders/${b._id}/status`, { status: 'preparing' }, cuisineToken);
  assert.equal((await api('PATCH', `/api/orders/${b._id}/cancel`, { key: b.accessKey })).status, 409);
  const st = await api('PATCH', `/api/orders/${b._id}/cancel`, { reason: 'Plat épuisé' }, staffToken);
  assert.equal(st.status, 200); assert.equal(st.data.cancelReason, 'Plat épuisé');
  const lookup = (await api('POST', '/api/orders/lookup', { table: 6, phone: '96111111' })).data;
  assert.equal(lookup.length, 0);
});

test('rapports et export CSV réservés au gérant, annulées exclues du chiffre', async () => {
  assert.equal((await api('GET', '/api/reports', null, staffToken)).status, 403);
  const r = (await api('GET', '/api/reports', null, gerantToken)).data;
  assert.ok(r.orders >= 1 && r.cancelled >= 2 && r.days.length === 7 && r.dishes.length >= 1);
  const csv = await fetch(base + '/api/reports/export.csv', { headers: { authorization: 'Bearer ' + gerantToken } });
  assert.equal(csv.status, 200);
  assert.match(await csv.text(), /"Numéro";"Date"/);
  assert.equal((await fetch(base + '/api/reports/export.csv')).status, 401);
});

test('code de table : sans le bon code, ni commande ni appel (anti-fausses commandes)', async () => {
  const d = byName('Spaghetti');
  const body = { customerName: 'Intrus', phone: '95000000', table: 8, items: [{ dishId: d._id, qty: 1 }] };
  assert.equal((await api('POST', '/api/orders', { ...body, code: '' })).status, 403);
  assert.equal((await api('POST', '/api/orders', { ...body, code: codes[9] })).status, 403, 'le code d\'une autre table ne marche pas');
  assert.equal((await api('POST', '/api/calls', { table: 8, type: 'waiter', code: '0000x' })).status, 403);
  assert.equal((await api('POST', '/api/orders', body)).status, 201);
  assert.equal((await api('GET', '/api/tables/codes', null, staffToken)).status, 403);
  const before = codes[8];
  const rot = (await api('POST', '/api/tables/codes/rotate', null, gerantToken)).data.codes.find(c => c.table === 8).code;
  assert.notEqual(rot, before);
  assert.equal((await api('POST', '/api/orders', { ...body, code: before })).status, 403, 'ancien code invalidé');
  codes[8] = rot;
  for (const c of (await api('GET', '/api/tables/codes', null, gerantToken)).data.codes) codes[c.table] = c.code;
});

test('le téléphone des clients n\'est jamais renvoyé au public', async () => {
  const d = byName('Spaghetti');
  const o = (await api('POST', '/api/orders', { customerName: 'Priv', phone: '96222222', table: 10, items: [{ dishId: d._id, qty: 1 }] })).data;
  assert.equal(o.phone, undefined);
  assert.equal((await api('GET', `/api/orders/${o._id}`)).status, 404, 'sans clé : introuvable');
  assert.equal((await api('GET', `/api/orders/${o._id}?k=${o.accessKey}`)).data.phone, undefined);
  assert.equal((await api('GET', `/api/orders/${o._id}?k=${o.accessKey}`)).data.accessKey, undefined, 'la clé ne ressort jamais');
  assert.equal((await api('POST', '/api/orders/batch', { items: [{ id: o._id, k: o.accessKey }] })).data[0].phone, undefined);
  assert.equal((await api('PATCH', `/api/orders/${o._id}/cancel`, { key: o.accessKey })).data.phone, undefined);
});

test('encaissement : la salle enregistre le paiement, pas la cuisine', async () => {
  const d = byName('Spaghetti');
  const mk = async () => (await api('POST', '/api/orders', { customerName: 'Pay', phone: '96333333', table: 11, items: [{ dishId: d._id, qty: 1 }] })).data;
  const a = await mk();
  assert.equal((await api('POST', '/api/tables/11/pay', { method: 'cash' }, cuisineToken)).status, 403);
  assert.equal((await api('POST', '/api/tables/11/pay', { method: 'bitcoin' }, staffToken)).status, 400);
  assert.equal((await api('POST', '/api/tables/11/pay', { method: 'momo' }, staffToken)).status, 409, 'plat pas encore servi');
  for (const s of ['preparing', 'ready']) await api('PATCH', `/api/orders/${a._id}/status`, { status: s }, cuisineToken);
  await api('PATCH', `/api/orders/${a._id}/status`, { status: 'served' }, staffToken);
  const bill = (await api('GET', '/api/tables/11/bill', null, staffToken)).data;
  assert.equal(bill.total, 4000);
  const r = await api('POST', '/api/tables/11/pay', { method: 'momo' }, staffToken);
  assert.equal(r.status, 200); assert.equal(r.data.total, 4000);
  assert.equal((await api('POST', '/api/tables/11/pay', { method: 'cash' }, staffToken)).status, 409, 'déjà encaissé');
  const rep = (await api('GET', '/api/reports', null, gerantToken)).data;
  assert.ok(rep.byMethod.momo >= 4000);
});

test('limiteur de débit, purge des téléphones et secret de production', async () => {
  const { limiter } = await import('../src/config.js');
  process.env.RATE_LIMIT_OFF = 'false';
  const lim = limiter({ name: 'unit' + Date.now(), windowMs: 60000, max: 2 });
  const codesSeen = [];
  for (let i = 0; i < 4; i++) await lim({ ip: '1.2.3.4' }, { setHeader() {}, status(c) { codesSeen.push(c); return { json() {} }; } }, () => codesSeen.push(200));
  process.env.RATE_LIMIT_OFF = 'true';
  assert.deepEqual(codesSeen, [200, 200, 429, 429]);
  const { purgePersonalData } = await import('../src/privacy.js');
  const { Order } = await import('../src/models.js');
  const n = await purgePersonalData(30, Date.now() + 40 * 86400000);
  assert.ok(n >= 1);
  assert.equal(await Order.countDocuments({ phone: { $ne: '—' } }), 0);
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['-e', "import('./src/config.js').then(m=>m.jwtSecret())"], { env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: '' }, cwd: new URL('..', import.meta.url) });
  assert.notEqual(r.status, 0);
  assert.match(String(r.stderr), /JWT_SECRET/);
});

test('verrouillage après 5 échecs, déblocage par le super admin', async () => {
  const u = (await api('POST', '/api/users', { name: 'Lock', email: 'lock@test.bj', role: 'salle', password: PW }, rootToken)).data;
  for (let i = 0; i < 5; i++) assert.equal((await api('POST', '/api/auth/login', { email: 'lock@test.bj', password: 'faux-mot-de-passe' })).status, 401);
  assert.equal((await api('POST', '/api/auth/login', { email: 'lock@test.bj', password: PW })).status, 423, 'même le bon mot de passe est refusé');
  assert.equal((await api('GET', '/api/users', null, rootToken)).data.find(x => x.id === u.id).locked, true);
  await api('PATCH', `/api/users/${u.id}`, { unlock: true }, rootToken);
  assert.ok(await login('lock@test.bj'));
  await api('DELETE', `/api/users/${u.id}`, null, rootToken);
});

test('un compte désactivé ou dont le mot de passe change perd sa session immédiatement', async () => {
  const u = (await api('POST', '/api/users', { name: 'Rev', email: 'rev@test.bj', role: 'cuisine', password: PW }, rootToken)).data;
  const t1 = await login('rev@test.bj'), t2 = await login('rev@test.bj');
  assert.equal((await api('GET', '/api/orders', null, t1)).status, 200);
  await api('PATCH', `/api/users/${u.id}`, { active: false }, rootToken);
  assert.equal((await api('GET', '/api/orders', null, t1)).status, 401);
  await api('PATCH', `/api/users/${u.id}`, { active: true }, rootToken);
  assert.equal((await api('GET', '/api/orders', null, t2)).status, 401, 'le jeton d\'avant la révocation reste invalide');
  const t3 = await login('rev@test.bj');
  const ch = await api('PATCH', '/api/auth/password', { current: PW, password: 'tout-nouveau-secret-9', returnToken: true }, t3);
  assert.equal(ch.status, 200);
  assert.equal((await api('GET', '/api/orders', null, t3)).status, 401, 'ancien jeton révoqué');
  assert.equal((await api('GET', '/api/orders', null, ch.data.token)).status, 200, 'le nouveau jeton fonctionne');
  assert.equal((await api('PATCH', '/api/auth/password', { current: 'faux', password: 'encore-un-secret-10' }, ch.data.token)).status, 403);
  await api('DELETE', `/api/users/${u.id}`, null, rootToken);
});

test('politique de mot de passe', async () => {
  for (const pw of ['court', 'motdepasse', 'aaaaaaaaaaaa', '1234567890']) {
    assert.equal((await api('POST', '/api/users', { name: 'X', email: 'weak@test.bj', role: 'salle', password: pw }, rootToken)).status, 400, pw);
  }
});

test('journal des actions : réservé au gérant, il garde les connexions et les changements', async () => {
  assert.equal((await api('GET', '/api/audit', null, staffToken)).status, 403);
  const log = (await api('GET', '/api/audit', null, gerantToken)).data;
  const actions = log.map(l => l.action);
  assert.ok(actions.includes('connexion') && actions.includes('connexion.échec') && actions.includes('compte créé'));
  assert.ok(log.every(l => !JSON.stringify(l).includes(PW)), 'jamais de mot de passe dans le journal');
});

test('confirmation serveur : un client inconnu à la table attend, un client déjà vu passe direct', async () => {
  process.env.REQUIRE_CONFIRMATION = 'true';
  try {
    const d = byName('Spaghetti');
    const mk = async (phone) => (await api('POST', '/api/orders', { customerName: 'Conf', phone, table: 14, items: [{ dishId: d._id, qty: 1 }] })).data;
    const a = await mk('97555555');
    assert.equal(a.status, 'pending');
    assert.equal((await api('GET', '/api/orders?status=new,preparing,ready', null, cuisineToken)).data.some(o => o._id === a._id), false, 'la cuisine ne voit pas une commande à confirmer');
    assert.equal((await api('PATCH', `/api/orders/${a._id}/status`, { status: 'preparing' }, cuisineToken)).status, 409);
    assert.equal((await api('PATCH', `/api/orders/${a._id}/confirm`, null, cuisineToken)).status, 403);
    const c = await api('PATCH', `/api/orders/${a._id}/confirm`, null, staffToken);
    assert.equal(c.status, 200); assert.equal(c.data.status, 'new');
    assert.equal((await mk('97555555')).status, 'new', 'même client, même table : direct');
    const other = await mk('97666666');
    assert.equal(other.status, 'pending', 'autre téléphone sur la même table : à confirmer');
    const refused = await api('PATCH', `/api/orders/${other._id}/cancel`, { reason: 'Personne à la table' }, staffToken);
    assert.equal(refused.data.status, 'cancelled');
    const stats = (await api('GET', '/api/stats', null, gerantToken)).data;
    assert.ok(stats.orders >= 1);
  } finally { process.env.REQUIRE_CONFIRMATION = 'false'; }
});

test('session par cookie HttpOnly : protégée contre les requêtes venues d\'un autre site', async () => {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'gerant@test.bj', password: PW }) });
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/);
  assert.equal((await r.json()).token, undefined, 'le jeton n\'est pas lisible par la page');
  const c = cookie.split(';')[0];
  assert.equal((await fetch(base + '/api/orders', { headers: { cookie: c } })).status, 200);
  const write = (extra) => fetch(base + '/api/tables/codes/rotate', { method: 'POST', headers: { cookie: c, ...extra } });
  assert.equal((await write({})).status, 403, 'écriture sans l\'en-tête anti-CSRF refusée');
  assert.equal((await write({ 'x-tablo': '1' })).status, 200);
  for (const cd of (await api('GET', '/api/tables/codes', null, gerantToken)).data.codes) codes[cd.table] = cd.code;
  const out = await fetch(base + '/api/auth/logout', { method: 'POST' });
  assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
});

test('double authentification TOTP : exigée à la connexion, code non rejouable', async () => {
  const { checkTotp, totpAt, currentStep } = await import('../src/auth.js');
  const u = (await api('POST', '/api/users', { name: 'Deux', email: 'deux@test.bj', role: 'gerant', password: PW }, rootToken)).data;
  const t = await login('deux@test.bj');
  const setup = (await api('POST', '/api/auth/2fa/setup', null, t)).data;
  assert.match(setup.otpauth, /^otpauth:\/\/totp\//);
  assert.equal((await api('POST', '/api/auth/2fa/enable', { code: '000000' }, t)).status, 400);
  const step = currentStep();
  assert.equal((await api('POST', '/api/auth/2fa/enable', { code: totpAt(setup.secret, step) }, t)).status, 200);
  const attempt = (otp) => api('POST', '/api/auth/login', { email: 'deux@test.bj', password: PW, otp, returnToken: true });
  const noOtp = await attempt(undefined);
  assert.equal(noOtp.status, 401); assert.equal(noOtp.data.otpRequired, true);
  assert.equal((await attempt('123456')).status, 401);
  assert.equal((await attempt(totpAt(setup.secret, step))).status, 401, 'le code déjà utilisé pour activer ne sert pas deux fois');
  const good = await attempt(totpAt(setup.secret, step + 1));
  assert.equal(good.status, 200); assert.ok(good.data.token);
  assert.equal((await attempt(totpAt(setup.secret, step + 1))).status, 401, 'pas de rejeu');
  assert.equal(checkTotp(setup.secret, '12345'), null);
  await api('PATCH', `/api/users/${u.id}`, { reset2fa: true, unlock: true }, rootToken);
  assert.ok(await login('deux@test.bj'), 'le super admin peut réinitialiser la 2FA d\'un compte');
  await api('DELETE', `/api/users/${u.id}`, null, rootToken);
});

test('sauvegarde : créée, chiffrée, restaurée dans une base temporaire et vérifiée', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { backupToFile, verifyBackup, pruneBackups } = await import('../src/backup.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-backup-'));
  const plain = await backupToFile(dir, new Date('2026-01-01T12:00:00'));
  assert.ok(plain.counts.orders >= 1 && plain.counts.users >= 1 && plain.counts.dishes >= 12);
  assert.equal(plain.counts.ratehits, undefined, 'les compteurs temporaires ne sont pas sauvegardés');
  const v = await verifyBackup(plain.file);
  assert.equal(v.ok, true, JSON.stringify(v.problems));
  process.env.BACKUP_PASSPHRASE = 'phrase de test pour chiffrer';
  const enc = await backupToFile(dir, new Date('2026-01-02T12:00:00'));
  assert.match(enc.file, /\.enc$/);
  assert.ok(!fs.readFileSync(enc.file).includes('Spaghetti'), 'rien de lisible dans le fichier chiffré');
  assert.equal((await verifyBackup(enc.file)).ok, true);
  delete process.env.BACKUP_PASSPHRASE;
  await assert.rejects(() => verifyBackup(enc.file), /BACKUP_PASSPHRASE/);
  pruneBackups(dir, 1);
  assert.equal(fs.readdirSync(dir).length, 1);
  fs.rmSync(dir, { recursive: true });
});

test('supervision : santé, erreurs des navigateurs, alerte webhook limitée', async () => {
  assert.equal((await api('GET', '/api/health')).data.ok, true);
  assert.equal((await fetch(base + '/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'boom', url: '/carte' }) })).status, 204);
  assert.equal((await api('GET', '/api/errors', null, gerantToken)).status, 403);
  assert.ok((await api('GET', '/api/errors', null, rootToken)).data.some(e => e.message === 'boom' && e.where === 'client'));
  const calls = [];
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d).on('end', () => { calls.push(JSON.parse(b)); res.end('ok'); }); });
  await new Promise(r => srv.listen(0, r));
  process.env.ALERT_WEBHOOK_URL = `http://localhost:${srv.address().port}/hook`;
  const { notify } = await import('../src/alerts.js');
  assert.equal(await notify('panne ' + Date.now()), true);
  const same = 'même message';
  assert.equal(await notify(same), true); assert.equal(await notify(same), false, 'pas de rafale d\'alertes identiques');
  assert.match(calls[0].text, /^\[Casa Demo\]/);
  delete process.env.ALERT_WEBHOOK_URL; srv.close();
});

test('stock : décompté à la commande, rendu à l\'annulation, plat épuisé tout seul à zéro', async () => {
  const d = byName('Spaghetti');
  assert.equal((await api('PUT', `/api/dishes/${d._id}`, { stock: 3 }, gerantToken)).data.stock, 3);
  const mk = (qty, table = 12) => api('POST', '/api/orders', { customerName: 'Stock', phone: '95000001', table, items: [{ dishId: d._id, qty }] });
  const a = await mk(2);
  assert.equal(a.status, 201);
  const tooMany = await mk(2);
  assert.equal(tooMany.status, 409); assert.match(tooMany.data.error, /il n'en reste que 1/);
  assert.equal((await mk(1)).status, 201);
  const menu = (await api('GET', '/api/menu', null, gerantToken)).data.find(x => x._id === d._id);
  assert.equal(menu.stock, 0); assert.equal(menu.available, false, 'épuisé tout seul');
  assert.equal((await mk(1)).status, 409);
  await api('PATCH', `/api/orders/${a.data._id}/cancel`, { key: a.data.accessKey });
  const back = (await api('GET', '/api/menu', null, gerantToken)).data.find(x => x._id === d._id);
  assert.equal(back.stock, 2); assert.equal(back.available, true, 'remis en vente après annulation');
  await api('PUT', `/api/dishes/${d._id}`, { stock: '' }, gerantToken);
  assert.equal((await api('GET', '/api/menu', null, gerantToken)).data.find(x => x._id === d._id).stock, null);
});

test('modification d\'une commande avant la cuisine, avec stock et total recalculés', async () => {
  const sp = byName('Spaghetti'), pz = dishes.find(x => x.category === 'Boissons');
  const o = (await api('POST', '/api/orders', { customerName: 'Modif', phone: '95000002', table: 13, items: [{ dishId: sp._id, qty: 2 }] })).data;
  const upd = await api('PUT', `/api/orders/${o._id}/items`, { key: o.accessKey, items: [{ dishId: sp._id, qty: 1 }, { dishId: pz._id, qty: 2 }] });
  assert.equal(upd.status, 200); assert.equal(upd.data.total, sp.price + 2 * pz.price); assert.equal(upd.data.items.length, 2);
  assert.equal((await api('PUT', `/api/orders/${o._id}/items`, { key: 'mauvaise', items: [{ dishId: sp._id, qty: 1 }] })).status, 404);
  assert.equal((await api('PUT', `/api/orders/${o._id}/items`, { key: o.accessKey, items: [] })).status, 400);
  await api('PATCH', `/api/orders/${o._id}/status`, { status: 'preparing' }, cuisineToken);
  assert.equal((await api('PUT', `/api/orders/${o._id}/items`, { key: o.accessKey, items: [{ dishId: sp._id, qty: 1 }] })).status, 409, 'trop tard : la cuisine a commencé');
});

test('plan de salle : tables, zones et libellés modifiables', async () => {
  const cur = (await api('GET', '/api/tables/config', null, staffToken)).data;
  assert.equal(cur.length, 28);
  assert.equal((await api('PUT', '/api/tables/config', { tables: [{ number: 1 }, { number: 1 }] }, gerantToken)).status, 400);
  assert.equal((await api('PUT', '/api/tables/config', { tables: cur }, staffToken)).status, 403);
  const next = [...cur, { number: 40, label: 'Terrasse 1', zone: 'Terrasse', seats: 6 }];
  assert.equal((await api('PUT', '/api/tables/config', { tables: next }, gerantToken)).status, 200);
  const floor = (await api('GET', '/api/floor', null, staffToken)).data;
  assert.equal(floor.length, 29); assert.equal(floor.at(-1).zone, 'Terrasse');
  const codes40 = (await api('GET', '/api/tables/codes', null, gerantToken)).data.codes.find(c => c.table === 40);
  assert.ok(codes40.code);
  const o = await api('POST', '/api/orders', { customerName: 'Terrasse', phone: '95000003', table: 40, code: codes40.code, items: [{ dishId: byName('Spaghetti')._id, qty: 1 }] });
  assert.equal(o.status, 201);
  assert.equal((await api('PUT', '/api/tables/config', { tables: cur }, gerantToken)).status, 409, 'on ne retire pas une table qui a des commandes');
  await api('PATCH', `/api/orders/${o.data._id}/cancel`, { key: o.data.accessKey });
  assert.equal((await api('PUT', '/api/tables/config', { tables: cur }, gerantToken)).status, 200);
  assert.equal((await api('POST', '/api/orders', { customerName: 'X', phone: '95000004', table: 40, code: '0000', items: [{ dishId: byName('Spaghetti')._id, qty: 1 }] })).status, 400);
});

test('horaires : le gérant planifie, chacun ne voit que le sien, pas de chevauchement', async () => {
  const users = (await api('GET', '/api/users', null, rootToken)).data;
  const serveur = users.find(u => u.email === 'salle@test.bj'), chef = users.find(u => u.email === 'cuisine@test.bj');
  const mk = (u, extra = {}) => api('POST', '/api/shifts', { userId: u.id, date: '2026-03-02', start: '10:00', end: '16:00', ...extra }, gerantToken);
  const s1 = await mk(serveur); assert.equal(s1.status, 201);
  assert.equal((await mk(serveur, { start: '15:00', end: '18:00' })).status, 409);
  assert.equal((await mk(serveur, { start: '16:00', end: '20:00' })).status, 201);
  assert.equal((await mk(chef)).status, 201);
  assert.equal((await mk(serveur, { end: '09:00' })).status, 400);
  assert.equal((await api('POST', '/api/shifts', { userId: serveur.id, date: '2026-03-02', start: '10:00', end: '16:00' }, staffToken)).status, 403);
  assert.equal((await api('GET', '/api/shifts?from=2026-03-01&to=2026-03-31', null, gerantToken)).data.length, 3);
  const mine = (await api('GET', '/api/shifts?from=2026-03-01&to=2026-03-31', null, staffToken)).data;
  assert.equal(mine.length, 2); assert.ok(mine.every(s => s.userName === 'Serveur'));
  assert.equal((await api('DELETE', `/api/shifts/${s1.data._id}`, null, gerantToken)).status, 200);
});

test('rapports : par personne, comparaison avec la période précédente, écritures comptables', async () => {
  const d = byName('Spaghetti');
  const o = (await api('POST', '/api/orders', { customerName: 'Compta', phone: '95000005', table: 15, items: [{ dishId: d._id, qty: 3 }] })).data;
  for (const [s, t] of [['preparing', cuisineToken], ['ready', cuisineToken], ['served', staffToken]]) await api('PATCH', `/api/orders/${o._id}/status`, { status: s }, t);
  await api('POST', '/api/tables/15/pay', { method: 'momo' }, staffToken);
  const rep = (await api('GET', '/api/reports', null, gerantToken)).data;
  const serveur = rep.staff.find(p => p.name === 'Serveur'), chef = rep.staff.find(p => p.name === 'Chef');
  assert.ok(serveur.served >= 1 && serveur.collected >= 1 && serveur.servedRevenue >= o.total);
  assert.ok(chef.prepared >= 1);
  assert.ok(rep.previous.from && 'revenueChange' in rep.previous);
  const day = new Date().toLocaleDateString('sv-SE'); // date locale (et non UTC)
  const r = await fetch(`${base}/api/reports/export-compta.csv?from=${day}&to=${day}`, { headers: { authorization: 'Bearer ' + gerantToken } });
  const csv = await r.text();
  assert.match(csv, /"Journal";"Date";"Pièce";"Compte"/);
  const lines = csv.split('\r\n').filter(l => l.includes(`CMD${o.day.replace(/-/g, '')}-${o.number}`));
  assert.equal(lines.length, 3);
  const num = (l, i) => Number(l.split(';')[i].replace(/"/g, ''));
  assert.equal(num(lines[0], 5), num(lines[1], 6) + num(lines[2], 6), 'écriture équilibrée : débit = crédits');
  assert.match(lines[0], /585000/, 'compte Mobile Money');
  assert.equal((await fetch(`${base}/api/reports/export-compta.csv`, { headers: { authorization: 'Bearer ' + staffToken } })).status, 403);
});

test('notification même page fermée : abonnement lié à la commande, envoi quand le plat est prêt', async () => {
  const push = await import('../src/push.js');
  const sent = [];
  push.setSender(async (sub, payload) => { sent.push({ sub, payload: JSON.parse(payload) }); });
  const o = (await api('POST', '/api/orders', { customerName: 'Push', phone: '95000006', table: 16, items: [{ dishId: byName('Spaghetti')._id, qty: 1 }] })).data;
  assert.ok((await api('GET', '/api/push/key')).data.key.length > 20);
  const sub = { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'BPx', auth: 'au' } };
  assert.equal((await api('POST', '/api/push/subscribe', { orderId: o._id, k: 'mauvaise', subscription: sub })).status, 404);
  assert.equal((await api('POST', '/api/push/subscribe', { orderId: o._id, k: o.accessKey, subscription: { endpoint: 'http://non-https' } })).status, 400);
  assert.equal((await api('POST', '/api/push/subscribe', { orderId: o._id, k: o.accessKey, subscription: sub })).status, 201);
  await api('PATCH', `/api/orders/${o._id}/status`, { status: 'preparing' }, cuisineToken);
  assert.equal(sent.length, 0);
  await api('PATCH', `/api/orders/${o._id}/status`, { status: 'ready' }, cuisineToken);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(sent.length, 1); assert.match(sent[0].payload.title, /prête/); assert.match(sent[0].payload.url, new RegExp(`k=${o.accessKey}`));
});


test('stock : le public ne voit jamais le nombre exact, seulement « bientôt épuisé »', async () => {
  const d = byName('Café espresso');
  await api('PUT', `/api/dishes/${d._id}`, { stock: 4 }, gerantToken);
  const pub = (await api('GET', '/api/menu')).data.find(x => x._id === d._id);
  assert.equal(pub.stock, undefined); assert.equal(pub.low, true); assert.equal(pub.soldOutAuto, undefined);
  assert.equal((await api('GET', '/api/menu', null, gerantToken)).data.find(x => x._id === d._id).stock, 4);
  await api('PUT', `/api/dishes/${d._id}`, { stock: 50 }, gerantToken);
  assert.equal((await api('GET', '/api/menu')).data.find(x => x._id === d._id).low, false);
  await api('PUT', `/api/dishes/${d._id}`, { stock: '' }, gerantToken);
});

test('plats en anglais : nom et description modifiables par le gérant', async () => {
  const d = byName('Café glacé');
  assert.equal(d.nameEn, 'Iced coffee');
  await api('PUT', `/api/dishes/${d._id}`, { nameEn: 'Iced latte' }, gerantToken);
  const o = (await api('POST', '/api/orders', { customerName: 'En', phone: '95000010', table: 17, items: [{ dishId: d._id, qty: 1 }] })).data;
  assert.equal(o.items[0].nameEn, 'Iced latte');
  await api('PATCH', `/api/orders/${o._id}/cancel`, { key: o.accessKey });
});

test('numéro de commande : repart à 1 chaque jour, unique par jour', async () => {
  const { nextOrderNumber, localDay } = await import('../src/models.js');
  const a = await nextOrderNumber(), b = await nextOrderNumber();
  assert.equal(a.day, localDay()); assert.equal(b.number, a.number + 1);
  const o = (await api('POST', '/api/orders', { customerName: 'Num', phone: '95000011', table: 18, items: [{ dishId: byName('Spaghetti')._id, qty: 1 }] })).data;
  assert.equal(o.day, localDay()); assert.equal(o.number, b.number + 1);
  // un nouveau jour repart à 1
  const { Counter } = await import('../src/models.js');
  const c = await Counter.findOneAndUpdate({ _id: 'order:2099-01-01' }, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true });
  assert.equal(c.seq, 1);
  await api('PATCH', `/api/orders/${o._id}/cancel`, { key: o.accessKey });
});

test('commande à confirmer : annulée automatiquement après le délai, stock rendu', async () => {
  process.env.REQUIRE_CONFIRMATION = 'true'; process.env.PENDING_MINUTES = '10';
  try {
    const d = byName('Café espresso');
    await api('PUT', `/api/dishes/${d._id}`, { stock: 5 }, gerantToken);
    const o = (await api('POST', '/api/orders', { customerName: 'Attente', phone: '95000012', table: 19, items: [{ dishId: d._id, qty: 2 }] })).data;
    assert.equal(o.status, 'pending'); assert.equal(o.pendingMinutes, 10);
    assert.equal(await globalThis.__app.expirePending(), 0, 'pas encore expirée');
    const { Order } = await import('../src/models.js');
    await Order.collection.updateOne({ _id: new mongoose.Types.ObjectId(o._id) }, { $set: { createdAt: new Date(Date.now() - 11 * 60000) } });
    assert.equal(await globalThis.__app.expirePending(), 1);
    const after = (await api('GET', `/api/orders/${o._id}?k=${o.accessKey}`)).data;
    assert.equal(after.status, 'cancelled'); assert.equal(after.cancelledBy, 'système'); assert.match(after.cancelReason, /serveur/);
    assert.equal((await api('GET', '/api/menu', null, gerantToken)).data.find(x => x._id === d._id).stock, 5, 'stock rendu');
    await api('PUT', `/api/dishes/${d._id}`, { stock: '' }, gerantToken);
  } finally { process.env.REQUIRE_CONFIRMATION = 'false'; }
});

test('retrouver ses commandes après avoir vidé le navigateur : table + téléphone + code de table', async () => {
  const o = (await api('POST', '/api/orders', { customerName: 'Perdu', phone: '95000013', table: 20, items: [{ dishId: byName('Spaghetti')._id, qty: 1 }] })).data;
  const ok = await api('POST', '/api/orders/recover', { table: 20, phone: '95000013', code: codes[20] });
  assert.equal(ok.status, 200); assert.equal(ok.data.find(x => x._id === o._id).accessKey, o.accessKey);
  assert.equal((await api('POST', '/api/orders/recover', { table: 20, phone: '95000013', code: '0000' })).status, 403, 'sans le bon code : refusé');
  assert.equal((await api('POST', '/api/orders/recover', { table: 20, phone: '95999999', code: codes[20] })).data.length, 0, 'autre téléphone : rien');
  await api('PATCH', `/api/orders/${o._id}/cancel`, { key: o.accessKey });
});

test('double authentification obligatoire (REQUIRE_2FA) pour gérant et super admin, pas pour les autres', async () => {
  process.env.REQUIRE_2FA = 'true';
  try {
    const r = await api('GET', '/api/reports', null, gerantToken);
    assert.equal(r.status, 403); assert.equal(r.data.need2fa, true);
    assert.equal((await api('GET', '/api/users', null, rootToken)).data.need2fa, true);
    assert.equal((await api('GET', '/api/auth/me', null, gerantToken)).data.need2fa, true, 'on peut encore activer la 2FA');
    assert.equal((await api('POST', '/api/auth/2fa/setup', null, gerantToken)).status, 200);
    assert.equal((await api('GET', '/api/floor', null, staffToken)).status, 200, 'la salle n\'est pas concernée');
  } finally { process.env.REQUIRE_2FA = 'false'; }
});

test('copie hors serveur : chaque sauvegarde vérifiée est copiée dans BACKUP_COPY_DIR', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { scheduleBackups } = await import('../src/backup.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-b1-')), copy = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-b2-'));
  process.env.BACKUP_COPY_DIR = copy;
  const logs = [];
  const timer = scheduleBackups(dir, { log: (m) => logs.push(m) });
  for (let i = 0; i < 50 && !logs.some(l => /Copie/.test(l)); i++) await new Promise(r => setTimeout(r, 200));
  clearInterval(timer); delete process.env.BACKUP_COPY_DIR;
  assert.equal(fs.readdirSync(copy).length, 1); assert.match(fs.readdirSync(copy)[0], /^sauvegarde-/);
  fs.rmSync(dir, { recursive: true }); fs.rmSync(copy, { recursive: true });
});

test('temps réel partagé : un événement émis par un serveur atteint les écrans connectés à l\'autre', async () => {
  const { startRelay } = await import('../src/realtime.js');
  const mk = async () => { const srv = http.createServer(); const s = new Server(srv, { cors: { origin: '*' } }); s.on('connection', (c) => c.join('staff')); await new Promise(r => srv.listen(0, r)); const relay = await startRelay(s, mongoose.connection.db, { name: 'test_events' }); return { srv, s, relay }; };
  const A = await mk(), B = await mk();
  const onB = ioc('http://localhost:' + B.srv.address().port, { transports: ['websocket'] });
  const onA = ioc('http://localhost:' + A.srv.address().port, { transports: ['websocket'] });
  const got = new Promise((res) => onB.on('order:new', res));
  const echo = []; onA.on('order:new', (m) => echo.push(m));
  await Promise.all([new Promise(r => onB.on('connect', r)), new Promise(r => onA.on('connect', r))]);
  await new Promise(r => setTimeout(r, 500));
  A.s.to('staff').emit('order:new', { number: 77 }); A.relay.publish('staff', 'order:new', { number: 77 });
  const msg = await Promise.race([got, new Promise(r => setTimeout(() => r(null), 6000))]);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(msg?.number, 77, 'reçu sur l\'autre serveur');
  assert.equal(echo.length, 1, 'pas de doublon sur le serveur d\'origine');
  onA.close(); onB.close(); A.relay.close(); B.relay.close(); A.s.close(); B.s.close();
});


test('présence : pointage arrivée/départ, vue du gérant, correction manuelle, semaine', async () => {
  const me0 = (await api('GET', '/api/attendance/me', null, staffToken)).data;
  assert.equal(me0.present, false);
  const a = await api('POST', '/api/attendance/punch', null, staffToken);
  assert.equal(a.data.kind, 'arrivée'); assert.equal(a.data.present, true);
  const list = (await api('GET', '/api/attendance', null, gerantToken)).data;
  const p = list.people.find(x => x.role === 'salle');
  assert.equal(p.status, 'present'); assert.ok(list.present >= 1);
  assert.equal((await api('GET', '/api/attendance', null, staffToken)).status, 403, 'réservé au gérant');
  const b = await api('POST', '/api/attendance/punch', null, staffToken);
  assert.equal(b.data.kind, 'départ'); assert.equal(b.data.present, false);
  // le gérant pointe quelqu'un qui a oublié
  const m = await api('POST', `/api/attendance/${p.id}/punch`, null, gerantToken);
  assert.equal(m.data.kind, 'arrivée');
  assert.equal((await api('POST', `/api/attendance/${p.id}/punch`, null, staffToken)).status, 403);
  const after = (await api('GET', '/api/attendance', null, rootToken)).data.people.find(x => x.id === p.id);
  assert.equal(after.status, 'present'); assert.equal(after.manual, true);
  await api('POST', `/api/attendance/${p.id}/punch`, null, gerantToken); // départ
  const week = (await api('GET', '/api/attendance/week', null, gerantToken)).data;
  assert.equal(week.days.length, 7); assert.ok(week.people.find(x => x.id === p.id).minutes.length === 7);
  const log = (await api('GET', '/api/audit?limit=50', null, gerantToken)).data;
  assert.ok(log.some(l => /^pointage arrivée/.test(l.action)));
});

test('présence : un retard est signalé quand l\'horaire prévu est dépassé', async (t) => {
  if (new Date().getHours() === 0 && new Date().getMinutes() < 15) return t.skip('trop près de minuit : le délai de tolérance n\'est pas écoulé');
  const { Attendance, Shift, User, localDay } = await import('../src/models.js');
  const u = await User.findOne({ role: 'cuisine' });
  await Attendance.deleteMany({ user: u._id });
  await Shift.deleteMany({ user: u._id, date: localDay() });
  await Shift.create({ user: u._id, userName: u.name, role: 'cuisine', date: localDay(), start: '00:00', end: '23:59' });
  const p = (await api('GET', '/api/attendance', null, gerantToken)).data.people.find(x => x.id === u.id);
  assert.equal(p.status, 'absent'); assert.equal(p.late, true, 'prévu depuis minuit, jamais pointé');
  await Shift.deleteMany({ user: u._id, date: localDay() });
});

// ---------- Reconnaissance faciale ----------
const vec = (seed, noise = 0) => Array.from({ length: 128 }, (_, i) => Math.sin(seed * 7.13 + i * 1.7) * 0.3 + (noise ? Math.sin(i * 12.9 + noise * 31.7) * noise : 0));

test('visage : enrôlement par le gérant (consentement, cohérence, doublon refusé), effacement', async () => {
  const staffList = (await api('GET', '/api/face/status', null, gerantToken)).data;
  const serveur = staffList.find(x => x.role === 'salle'), chef = staffList.find(x => x.role === 'cuisine');
  assert.equal(serveur.enrolled, false);
  const ds = [vec(1, .01), vec(1, .02), vec(1, .03)];
  assert.equal((await api('POST', `/api/face/enroll/${serveur.id}`, { descriptors: ds }, gerantToken)).status, 400, 'sans consentement');
  assert.equal((await api('POST', `/api/face/enroll/${serveur.id}`, { descriptors: ds, consent: true }, staffToken)).status, 403, 'réservé au gérant');
  assert.equal((await api('POST', `/api/face/enroll/${serveur.id}`, { descriptors: [vec(1), vec(9), vec(20)], consent: true }, gerantToken)).status, 400, 'captures de personnes différentes');
  assert.equal((await api('POST', `/api/face/enroll/${serveur.id}`, { descriptors: [[1, 2]], consent: true }, gerantToken)).status, 400);
  assert.equal((await api('POST', `/api/face/enroll/${serveur.id}`, { descriptors: ds, consent: true }, gerantToken)).status, 201);
  const dup = await api('POST', `/api/face/enroll/${chef.id}`, { descriptors: [vec(1, .015), vec(1, .025), vec(1, .035)], consent: true }, gerantToken);
  assert.equal(dup.status, 409, 'même visage sous un autre compte');
  assert.equal((await api('POST', `/api/face/enroll/${chef.id}`, { descriptors: [vec(5, .01), vec(5, .02), vec(5, .03)], consent: true }, gerantToken)).status, 201);
  assert.equal((await api('GET', '/api/face/status', null, gerantToken)).data.filter(x => x.enrolled).length >= 2, true);
});

test('visage : la borne reconnaît la bonne personne, refuse l\'inconnu, exige la présence réelle', async () => {
  const mk = async (email, role) => { await api('POST', '/api/users', { name: 'Borne', email, role, password: PW }, rootToken); return login(email); };
  const borne = await mk('borne@test.bj', 'borne');
  const staffList = (await api('GET', '/api/face/status', null, gerantToken)).data;
  const serveur = staffList.find(x => x.role === 'salle');
  const thumb = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const { Attendance: Att } = await import('../src/models.js');
  await Att.deleteMany({ user: serveur.id });
  const noLive = await api('POST', '/api/attendance/face', { descriptors: [vec(1, .02)], thumb }, borne);
  assert.equal(noLive.status, 400, 'sans contrôle de présence réelle');
  const stranger = await api('POST', '/api/attendance/face', { descriptors: [vec(77, .02)], liveness: true }, borne);
  assert.equal(stranger.status, 403); assert.match(stranger.data.error, /non reconnu/);
  const ok = await api('POST', '/api/attendance/face', { descriptors: [vec(1, .04), vec(1, .045)], liveness: true, thumb }, borne);
  assert.equal(ok.status, 200); assert.equal(ok.data.name, serveur.name); assert.equal(ok.data.kind, 'arrivée');
  const again = await api('POST', '/api/attendance/face', { descriptors: [vec(1, .04)], liveness: true }, borne);
  assert.equal(again.data.kind, 'déjà', 'double passage immédiat ignoré');
  const photos = (await api('GET', `/api/attendance/photos?userId=${serveur.id}`, null, gerantToken)).data;
  assert.equal(photos.length, 1); assert.equal(photos[0].method, 'visage'); assert.ok(photos[0].thumb);
  const list = (await api('GET', '/api/attendance', null, gerantToken)).data.people.find(x => x.id === serveur.id);
  assert.equal(list.status, 'present'); assert.equal(list.viaFace, true); assert.equal(list.face, true);
  // la borne ne donne accès à rien d'autre
  assert.equal((await api('GET', '/api/orders', null, borne)).status, 403);
  assert.equal((await api('GET', '/api/reports', null, borne)).status, 403);
  // une borne ne peut pas pointer sans visage enregistré pour tous : ici le chef n'a pas posé son visage
  assert.equal((await api('POST', '/api/attendance/face/self', { descriptors: [vec(1, .02)], liveness: true }, staffToken)).status, 200, 'le serveur peut pointer lui-même avec son visage');
});

test('visage : pointage simple refusé si le visage est enregistré ; usurpation refusée', async () => {
  const strict = await api('POST', '/api/attendance/punch', null, staffToken);
  assert.equal(strict.status, 403); assert.equal(strict.data.needFace, true);
  // le chef (cuisine) présente le visage du serveur sur son propre compte : refusé
  const spoof = await api('POST', '/api/attendance/face/self', { descriptors: [vec(1, .02)], liveness: true }, cuisineToken);
  assert.equal(spoof.status, 403);
  // pas de visage enregistré + FACE_REQUIRED
  const { FaceTemplate, User } = await import('../src/models.js');
  const u = await User.findOne({ role: 'cuisine' }); await FaceTemplate.deleteOne({ user: u._id });
  process.env.FACE_REQUIRED = 'true';
  try { assert.equal((await api('POST', '/api/attendance/punch', null, cuisineToken)).data.needEnroll, true); } finally { process.env.FACE_REQUIRED = 'false'; }
  assert.equal((await api('POST', '/api/attendance/punch', null, cuisineToken)).status, 200, 'sans visage ni exigence : pointage simple possible');
  const log = (await api('GET', '/api/audit?limit=100', null, gerantToken)).data;
  assert.ok(log.some(l => l.action === 'pointage visage refusé'));
});

test('visage : les petites photos de preuve sont effacées après FACE_PHOTO_DAYS, les heures restent', async () => {
  const { purgeFacePhotos } = await import('../src/privacy.js');
  const { Attendance } = await import('../src/models.js');
  assert.equal(await purgeFacePhotos(30), 0, 'rien de récent n\'est effacé');
  const n = await purgeFacePhotos(30, Date.now() + 40 * 86400000);
  assert.ok(n >= 1);
  assert.equal(await Attendance.countDocuments({ thumb: { $exists: true } }), 0);
  assert.ok(await Attendance.countDocuments() >= 1);
});

// ---------- Photos, profil, tableaux de bord ----------
const JPEG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');

test('photos : le gérant envoie la photo d\'un plat, tout le monde peut la lire, un plat ne prend que nos images', async () => {
  assert.equal((await api('POST', '/api/upload', { kind: 'dish', data: JPEG }, staffToken)).status, 403, 'photo de plat réservée au gérant');
  assert.equal((await api('POST', '/api/upload', { kind: 'dish', data: 'data:image/png;base64,AAAA' }, gerantToken)).status, 400);
  assert.equal((await api('POST', '/api/upload', { kind: 'dish', data: 'data:image/jpeg;base64,' + Buffer.alloc(600, 1).toString('base64') }, gerantToken)).status, 400, 'pas une vraie image JPEG');
  const up = await api('POST', '/api/upload', { kind: 'dish', data: JPEG }, gerantToken);
  assert.equal(up.status, 201); assert.match(up.data.url, /^\/api\/img\/[0-9a-f]{24}$/);
  const r = await fetch(base + up.data.url); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  const d = await api('POST', '/api/dishes', { name: 'Plat photo', price: 1500, category: 'Pizzas', photo: up.data.url }, gerantToken);
  assert.equal(d.status, 201); assert.equal(d.data.photo, up.data.url);
  const bad = await api('POST', '/api/dishes', { name: 'Plat piège', price: 1500, category: 'Pizzas', photo: 'https://evil.example/x.jpg' }, gerantToken);
  assert.equal(bad.data.photo, '/img/pizza3.jpg', 'une adresse externe est refusée');
});

test('profil : chacun change sa photo et son nom, pas ceux des autres', async () => {
  const up = await api('POST', '/api/upload', { kind: 'avatar', data: JPEG }, staffToken);
  assert.equal(up.status, 201);
  const p = await api('PATCH', '/api/auth/profile', { name: 'Awa Test', avatar: up.data.url }, staffToken);
  assert.equal(p.status, 200); assert.equal(p.data.avatar, up.data.url); assert.equal(p.data.name, 'Awa Test');
  assert.equal((await api('PATCH', '/api/auth/profile', { avatar: 'https://evil.example/x.jpg' }, staffToken)).status, 400);
  assert.equal((await api('PATCH', '/api/auth/profile', { name: 'A' }, staffToken)).status, 400);
  assert.equal((await api('GET', '/api/auth/me', null, staffToken)).data.avatar, up.data.url);
});

test('tableaux de bord : chaque poste voit le sien, le gérant la cuisine et la salle, seul le super admin le système', async () => {
  const k = await api('GET', '/api/dashboard/cuisine', null, cuisineToken);
  assert.equal(k.status, 200); assert.equal(typeof k.data.toStart, 'number'); assert.equal(k.data.hours.length, 24);
  assert.equal((await api('GET', '/api/dashboard/salle', null, cuisineToken)).status, 403, 'la cuisine ne voit pas le tableau de la salle');
  const s = await api('GET', '/api/dashboard/salle', null, staffToken);
  assert.equal(s.status, 200); assert.equal(s.data.revenue, null, 'le chiffre d\'affaires reste réservé au gérant');
  assert.equal((await api('GET', '/api/dashboard/salle', null, gerantToken)).status, 200);
  assert.equal((await api('GET', '/api/dashboard/systeme', null, gerantToken)).status, 403);
  const sys = await api('GET', '/api/dashboard/systeme', null, rootToken);
  assert.equal(sys.status, 200); assert.ok(sys.data.accounts.total >= 3); assert.ok(Array.isArray(sys.data.logs));
  assert.equal((await api('GET', '/api/dashboard/autre', null, rootToken)).status, 404);
});

test('carte : une nouvelle catégorie libre est acceptée et le personnel est prévenu', async () => {
  const d = await api('POST', '/api/dishes', { name: 'Salade test', price: 2500, category: ' Salades ' }, gerantToken);
  assert.equal(d.status, 201); assert.equal(d.data.category, 'Salades');
  assert.ok((await api('GET', '/api/menu')).data.some(x => x.category === 'Salades'));
});

// ---------- Identifiants à changer, lieu de travail, classement et tableau d'honneur ----------
test('comptes : un nouveau compte doit changer son mot de passe, puis le drapeau disparaît', async () => {
  const c = await api('POST', '/api/users', { name: 'Nouvelle Recrue', email: 'recrue@test.bj', role: 'salle', password: PW }, rootToken);
  assert.equal(c.status, 201); assert.equal(c.data.mustChange, true);
  const t = await login('recrue@test.bj');
  assert.equal((await api('GET', '/api/auth/me', null, t)).data.mustChange, true);
  const ch = await api('PATCH', '/api/auth/password', { current: PW, password: 'Nouveau-Mot-Passe-2026' }, t);
  assert.equal(ch.status, 200);
  const t2 = await (async () => { const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tablo': '1' }, body: JSON.stringify({ email: 'recrue@test.bj', password: 'Nouveau-Mot-Passe-2026', returnToken: true }) }); return (await r.json()).token; })();
  assert.equal((await api('GET', '/api/auth/me', null, t2)).data.mustChange, false);
});

test('présence : depuis un téléphone, le pointage par le visage exige d\'être sur le lieu de travail', async () => {
  const { Attendance, User } = await import('../src/models.js');
  const serveur = await User.findOne({ email: 'salle@test.bj' });
  await Attendance.deleteMany({ user: serveur._id });
  assert.equal((await api('PUT', '/api/attendance/site', { lat: 6.3703, lng: 2.3912, radius: 100 }, staffToken)).status, 403, 'réservé au gérant');
  assert.equal((await api('PUT', '/api/attendance/site', { lat: 'x', lng: 2 }, gerantToken)).status, 400);
  assert.equal((await api('PUT', '/api/attendance/site', { lat: 6.3703, lng: 2.3912, radius: 100 }, gerantToken)).status, 200);
  try {
    const probe = { descriptors: [vec(1, .02)], liveness: true };
    const none = await api('POST', '/api/attendance/face/self', probe, staffToken);
    assert.equal(none.status, 403); assert.match(none.data.error, /localisation/);
    const far = await api('POST', '/api/attendance/face/self', { ...probe, geo: { lat: 6.45, lng: 2.5, acc: 20 } }, staffToken);
    assert.equal(far.status, 403); assert.match(far.data.error, /pas sur le lieu de travail/);
    const near = await api('POST', '/api/attendance/face/self', { ...probe, geo: { lat: 6.3704, lng: 2.3913, acc: 15 } }, staffToken);
    assert.equal(near.status, 200); assert.equal(near.data.kind, 'arrivée');
    const p = (await api('GET', '/api/attendance', null, gerantToken)).data.people.find(x => x.id === String(serveur._id));
    assert.equal(p.verified, true); assert.equal(p.place, 'sur site');
  } finally { await api('PUT', '/api/attendance/site', { lat: null }, gerantToken); }
  assert.equal((await api('GET', '/api/attendance/site', null, gerantToken)).data, null);
});

test('performance : classement de l\'année et tableau d\'honneur enregistré', async () => {
  const { Shift, User, localDay } = await import('../src/models.js');
  const serveur = await User.findOne({ email: 'salle@test.bj' });
  await Shift.deleteMany({ user: serveur._id, date: localDay() });
  await Shift.create({ user: serveur._id, userName: serveur.name, role: 'salle', date: localDay(), start: new Date().toTimeString().slice(0, 5), end: '23:59' });
  const year = new Date().getFullYear();
  assert.equal((await api('GET', '/api/performance', null, staffToken)).status, 403);
  const perf = (await api('GET', `/api/performance?year=${year}`, null, gerantToken)).data;
  const me = perf.rows.find(r => r.id === String(serveur._id));
  assert.equal(me.punctuality, 100); assert.ok(me.attendance > 0); assert.ok(me.score >= 50); assert.ok(me.rank >= 1); assert.ok(me.verified >= 1);
  assert.ok(perf.top.length >= 1 && perf.best.salle);
  assert.equal((await api('POST', `/api/honor/${year}`, null, staffToken)).status, 403);
  assert.equal((await api('POST', `/api/honor/${year}`, null, gerantToken)).status, 201);
  const honor = (await api('GET', '/api/honor', null, staffToken)).data;
  assert.equal(honor[0].year, year); assert.ok(honor[0].top.length >= 1);
  assert.equal((await api('GET', '/api/performance?year=1999', null, gerantToken)).status, 400);
  await Shift.deleteMany({ user: serveur._id, date: localDay() });
});

test('anti-fraude : contrôle de position des clients (sur place = direct, inconnu ou proche = confirmé par un serveur, loin = refusé)', async () => {
  assert.equal((await api('GET', '/api/site/policy')).data.geo, false);
  await api('PUT', '/api/attendance/site', { lat: 6.3703, lng: 2.3912, radius: 100, customerCheck: true }, gerantToken);
  try {
    assert.equal((await api('GET', '/api/site/policy')).data.geo, true);
    const d = byName('Spaghetti');
    const mk = (geo) => api('POST', '/api/orders', { customerName: 'Fraude Test', phone: '97111111', table: 9, items: [{ dishId: d._id, qty: 1 }], ...(geo ? { geo } : {}) });
    const inconnu = await mk(null);
    assert.equal(inconnu.status, 201); assert.equal(inconnu.data.status, 'pending', 'position inconnue : un serveur confirme');
    const proche = await mk({ lat: 6.3704, lng: 2.3913, acc: 12 });
    assert.equal(proche.status, 201); assert.equal(proche.data.status, 'new', 'sur place : direct en cuisine');
    const ouRien = await mk({ lat: 6.3790, lng: 2.3912, acc: 10 }); // ≈ 960 m
    assert.equal(ouRien.status, 201); assert.equal(ouRien.data.status, 'pending');
    const loin = await mk({ lat: 6.45, lng: 2.5, acc: 10 });
    assert.equal(loin.status, 403); assert.match(loin.data.error, /loin du restaurant/);
  } finally { await api('PUT', '/api/attendance/site', { lat: null }, gerantToken); }
  assert.equal((await api('GET', '/api/site/policy')).data.geo, false);
});
