// Génère un QR code PNG par table (avec le code de table) : node src/qr.js [adresse]
// Défaut : PUBLIC_URL ou http://localhost:5173. Lit le « epoch » des codes dans la base.
import 'dotenv/config';
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';
import { connectDb, disconnectDb } from './db.js';
import { Counter } from './models.js';
import { tableCode } from './config.js';
await connectDb();
const epoch = (await Counter.findById('codeEpoch'))?.seq || 0;
const base = (process.argv[2] || process.env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
const n = Number(process.env.TABLE_COUNT || 28);
const out = path.resolve(process.cwd(), '..', 'qrcodes');
fs.mkdirSync(out, { recursive: true });
for (let t = 1; t <= n; t++) await QRCode.toFile(path.join(out, `table-${String(t).padStart(2, '0')}.png`), `${base}/t/${t}?c=${tableCode(t, epoch)}`, { width: 600, margin: 2 });
console.log(`${n} QR codes dans ${out} (${base}/t/N?c=CODE)`);
await disconnectDb();
