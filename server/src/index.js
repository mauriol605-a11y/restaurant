import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { connectDb } from './db.js';
import { seed } from './seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

await connectDb();
await seed();

let app;
const httpServer = http.createServer((req, res) => app(req, res));
const io = new Server(httpServer, { cors: { origin: '*' } });
io.on('connection', (socket) => {
  socket.join('all');
  const { token, orderId, orderIds } = socket.handshake.auth || {};
  if (token) { try { jwt.verify(token, SECRET); socket.join('staff'); } catch { /* ignoré */ } }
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

httpServer.listen(PORT, () => console.log(`API prête sur http://localhost:${PORT}`));
