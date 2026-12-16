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
import { verifyToken, cookieToken } from './auth.js';
import { scheduleBackups } from './backup.js';
import { recordError, notify } from './alerts.js';
import { Order } from './models.js';
import { sameCode } from './config.js';
import mongoose from 'mongoose';
import { purgePersonalData, purgeFacePhotos } from './privacy.js';
import { startRelay } from './realtime.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
jwtSecret();

await connectDb();
await seed();

let app;
const httpServer = http.createServer((req, res) => app(req, res));
const origins = corsOrigins();
const io = new Server(httpServer, { cors: origins.length ? { origin: origins } : process.env.NODE_ENV === 'production' ? undefined : { origin: '*' } });
let relay = null;
if (process.env.REALTIME_SHARED === 'true') { relay = await startRelay(io, mongoose.connection.db); console.log('Temps réel partagé entre serveurs activé'); }
io.on('connection', async (socket) => {
  socket.join('all');
  const { token, orderKeys } = socket.handshake.auth || {};
  const staffToken = token || cookieToken(socket.handshake.headers.cookie);
  if (staffToken) { const u = await verifyToken(staffToken); if (u) { socket.data.userId = u.id; socket.join('staff'); } }
  // Un client ne rejoint le suivi d'une commande qu'avec sa clé secrète.
  if (Array.isArray(orderKeys) && orderKeys.length) {
    const found = await Order.find({ _id: { $in: orderKeys.map(x => x?.id).filter(id => mongoose.isValidObjectId(id)).slice(0, 30) } }).select('accessKey');
    for (const o of found) { const k = orderKeys.find(x => x?.id === o.id)?.k; if (typeof k === 'string' && sameCode(k, o.accessKey)) socket.join(`order:${o.id}`); }
  }
});

app = createApp({ io, relay, publicUrl: process.env.PUBLIC_URL || 'http://localhost:5173' });

// En production, le serveur sert aussi l'interface React compilée.
const dist = path.join(here, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|socket\.io).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Commandes « à confirmer » non confirmées à temps : annulées automatiquement.
setInterval(() => app.expirePending().catch(e => console.error('expiration', e.message)), 60000).unref();

// Conservation limitée des données personnelles : les téléphones sont effacés après RETENTION_DAYS jours.
const purge = () => purgeFacePhotos(Number(process.env.FACE_PHOTO_DAYS || 30)).catch(e => console.error('purge photos', e.message)) && purgePersonalData(retentionDays()).then(n => n && console.log(`${n} numéro(s) de téléphone effacé(s) (conservation ${retentionDays()} j)`)).catch(e => console.error('purge', e.message));
purge(); setInterval(purge, 6 * 3600 * 1000).unref();
app.autoHonor().catch(e => console.error('honneur', e.message)); setInterval(() => app.autoHonor().catch(() => {}), 12 * 3600 * 1000).unref();

// Sauvegarde quotidienne automatique (activée si BACKUP_DIR est défini ; en production avec Docker : /app/sauvegardes).
scheduleBackups.onError = (e) => notify('Échec de la sauvegarde : ' + e.message);
process.on('unhandledRejection', (e) => { console.error(e); recordError('serveur', e, 'unhandledRejection'); });
process.on('uncaughtException', async (e) => { console.error(e); await recordError('serveur', e, 'uncaughtException'); process.exit(1); });
if (process.env.BACKUP_DIR) scheduleBackups(path.resolve(process.env.BACKUP_DIR), { keep: Number(process.env.BACKUP_KEEP || 30) });

// Au redémarrage automatique (mode développement), l'ancien processus peut encore tenir le port quelques secondes : on réessaie.
let tries = 0;
httpServer.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && tries++ < 15) { console.log(`Port ${PORT} occupé, nouvel essai (${tries}/15)…`); setTimeout(() => httpServer.listen(PORT), 1000); return; }
  throw e;
});
httpServer.listen(PORT, () => console.log(`API prête sur http://localhost:${PORT}`));
