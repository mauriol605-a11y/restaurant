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

let mongo, server, base, io, staffToken, gerantToken, cuisineToken, dishes;
const api = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
};
const login = async (email) => (await api('POST', '/api/auth/login', { email, password: 'motdepasse' })).data.token;

before(async () => {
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
  staffToken = await login('salle@chezmarcel.fr');
  cuisineToken = await login('cuisine@chezmarcel.fr');
  gerantToken = await login('gerant@chezmarcel.fr');
  dishes = (await api('GET', '/api/menu')).data;
});
after(async () => { io.close(); server.close(); await mongoose.disconnect(); await mongo.stop(); });

test('connexion refuse un mauvais mot de passe', async () => {
  const r = await api('POST', '/api/auth/login', { email: 'salle@chezmarcel.fr', password: 'faux' });
  assert.equal(r.status, 401);
});

test('la carte est publique et contient les plats', async () => {
  assert.ok(dishes.length >= 9);
  assert.ok(dishes.every(d => d.name && d.price > 0));
});

test('commande refusée sans nom, téléphone ou table valide', async () => {
  const item = { dishId: dishes[0]._id, qty: 1 };
  assert.equal((await api('POST', '/api/orders', { customerName: '', phone: '0612345678', table: 3, items: [item] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { customerName: 'A', phone: '12', table: 3, items: [item] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { customerName: 'A', phone: '0612345678', table: 999, items: [item] })).status, 400);
  assert.equal((await api('POST', '/api/orders', { customerName: 'A', phone: '0612345678', table: 3, items: [] })).status, 400);
});

test('le prix est recalculé côté serveur et le personnel reçoit la commande en direct', async () => {
  const sock = ioc(base, { auth: { token: staffToken }, transports: ['websocket'] });
  await new Promise(r => sock.on('connect', r));
  const got = new Promise(r => sock.once('order:new', r));
  const r = await api('POST', '/api/orders', { customerName: 'Camille', phone: '06 12 34 56 78', table: 12, items: [{ dishId: dishes[3]._id, qty: 1, price: 1 }, { dishId: dishes[4]._id, qty: 2 }] });
  assert.equal(r.status, 201);
  assert.equal(r.data.total, dishes[3].price + 2 * dishes[4].price);
  assert.equal(r.data.status, 'new');
  const ev = await got;
  assert.equal(ev._id, r.data._id);
  sock.close();
});

test('cycle de vie : nouveau, en préparation, prêt, servi, avec les droits par rôle', async () => {
  const o = (await api('POST', '/api/orders', { customerName: 'Paul', phone: '0698765432', table: 9, items: [{ dishId: dishes[4]._id, qty: 1 }] })).data;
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
  assert.equal((await api('GET', `/api/orders/${o._id}`)).data.status, 'served');
});

test('un plat épuisé ne peut plus être commandé', async () => {
  const d = dishes[7];
  assert.equal((await api('PATCH', `/api/dishes/${d._id}/availability`, { available: false }, staffToken)).data.available, false);
  const r = await api('POST', '/api/orders', { customerName: 'Inès', phone: '0611223344', table: 4, items: [{ dishId: d._id, qty: 1 }] });
  assert.equal(r.status, 409);
  await api('PATCH', `/api/dishes/${d._id}/availability`, { available: true }, staffToken);
});

test('appels serveur et addition, sans doublon', async () => {
  const a = await api('POST', '/api/calls', { table: 5, type: 'bill', customerName: 'Léa' });
  const b = await api('POST', '/api/calls', { table: 5, type: 'bill' });
  assert.equal(a.data._id, b.data._id);
  const list = (await api('GET', '/api/calls', null, staffToken)).data;
  assert.ok(list.some(c => c._id === a.data._id));
  const floor = (await api('GET', '/api/floor', null, staffToken)).data;
  assert.equal(floor.find(t => t.number === 5).state, 'appel');
  await api('PATCH', `/api/calls/${a.data._id}/resolve`, null, staffToken);
  assert.equal((await api('GET', '/api/calls', null, staffToken)).data.some(c => c._id === a.data._id), false);
});

test('seul le gérant modifie la carte, génère les QR et voit les stats', async () => {
  const body = { name: 'Café', price: 250, category: 'Boissons', station: 'bar' };
  assert.equal((await api('POST', '/api/dishes', body, staffToken)).status, 403);
  const c = await api('POST', '/api/dishes', body, gerantToken);
  assert.equal(c.status, 201);
  assert.equal((await api('PUT', `/api/dishes/${c.data._id}`, { price: 300 }, gerantToken)).data.price, 300);
  assert.equal((await api('DELETE', `/api/dishes/${c.data._id}`, null, gerantToken)).status, 200);
  assert.equal(await Dish.findById(c.data._id), null);
  const qr = await api('GET', '/api/tables/7/qr', null, gerantToken);
  assert.match(qr.data.dataUrl, /^data:image\/png;base64,/);
  assert.match(qr.data.url, /\/t\/7$/);
  const st = (await api('GET', '/api/stats', null, gerantToken)).data;
  assert.ok(st.orders >= 2 && st.revenue > 0);
  assert.equal((await api('GET', '/api/stats', null, staffToken)).status, 403);
});
