import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { connectDb } from './db.js';
import { seed } from './seed.js';
import { corsOrigins, retentionDays, jwtSecret } from './config.js';
import { verifyToken } from './auth.js';
import { purgePersonalData } from './privacy.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
jwtSecret();

await connectDb();
await seed();

let app;
const httpServer = http.createServer((req, res) => app(req, res));
const origins = corsOrigins();
const io = new Server(httpServer, { cors: origins.length ? { origin: origins } : process.env.NODE_ENV === 'production' ? undefined : { origin: '*' } });
io.on('connection', async (socket) => {
  socket.join('all');
  const { token, orderId, orderIds } = socket.handshake.auth || {};
  if (token) { const u = await verifyToken(token); if (u) { socket.data.userId = u.id; socket.join('staff'); } }
  if (orderId) socket.join(`order:${orderId}`);
  if (Array.isArray(orderIds)) orderIds.slice(0, 30).forEach((id) => socket.join(`order:${id}`));
});

app = createApp({ io, publicUrl: process.env.PUBLIC_URL || 'http://localhost:5173' });

// En production, le serveur sert aussi l'interface React compilée.
const dist = path.join(here, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|socket\.io).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Conservation limitée des données personnelles : les téléphones sont effacés après RETENTION_DAYS jours.
const purge = () => purgePersonalData(retentionDays()).then(n => n && console.log(`${n} numéro(s) de téléphone effacé(s) (conservation ${retentionDays()} j)`)).catch(e => console.error('purge', e.message));
purge(); setInterval(purge, 6 * 3600 * 1000).unref();

httpServer.listen(PORT, () => console.log(`API prête sur http://localhost:${PORT}`));
