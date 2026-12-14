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
const PW = 'motdepasse-test';
const api = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
};
const login = async (email, password = PW) => (await api('POST', '/api/auth/login', { email, password })).data?.token;

before(async () => {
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
  await new Promise(r => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
  rootToken = await login('root@test.bj');
  for (const [name, email, role] of [['Chef', 'cuisine@test.bj', 'cuisine'], ['Serveur', 'salle@test.bj', 'salle'], ['Gérant', 'gerant@test.bj', 'gerant']]) {
    const r = await api('POST', '/api/users', { name, email, role, password: PW }, rootToken);
    assert.equal(r.status, 201);
  }
  cuisineToken = await login('cuisine@test.bj'); staffToken = await login('salle@test.bj'); gerantToken = await login('gerant@test.bj');
  dishes = (await api('GET', '/api/menu')).data;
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
  await api('PATCH', `/api/users/${u.id}`, { active: true, password: 'nouveau-mdp-123' }, rootToken);
  assert.equal(await login('temp@test.bj'), undefined);
  assert.ok(await login('temp@test.bj', 'nouveau-mdp-123'));
  assert.equal((await api('DELETE', `/api/users/${u.id}`, null, rootToken)).status, 200);
  const root = (await api('GET', '/api/users', null, rootToken)).data.find(x => x.role === 'superadmin');
  assert.equal((await api('DELETE', `/api/users/${root.id}`, null, rootToken)).status, 409);
});

test('la carte Ci Gusta est publique, en FCFA', async () => {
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
  const batch = await api('POST', '/api/orders/batch', { ids: [r.data._id, 'pas-un-id'] });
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
  assert.match(qr.data.url, /\/t\/7$/);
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

test('annulation : le client avant la cuisine avec son téléphone, le personnel ensuite', async () => {
  const d = byName('Spaghetti');
  const mk = async () => (await api('POST', '/api/orders', { customerName: 'Ann', phone: '96111111', table: 6, items: [{ dishId: d._id, qty: 1 }] })).data;
  const a = await mk();
  assert.equal((await api('PATCH', `/api/orders/${a._id}/cancel`, { phone: '00000000' })).status, 403);
  const ok = await api('PATCH', `/api/orders/${a._id}/cancel`, { phone: '96111111' });
  assert.equal(ok.status, 200); assert.equal(ok.data.status, 'cancelled');
  assert.equal((await api('PATCH', `/api/orders/${a._id}/cancel`, { phone: '96111111' })).status, 409);
  const b = await mk();
  await api('PATCH', `/api/orders/${b._id}/status`, { status: 'preparing' }, cuisineToken);
  assert.equal((await api('PATCH', `/api/orders/${b._id}/cancel`, { phone: '96111111' })).status, 409);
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
