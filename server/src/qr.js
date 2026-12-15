// Génère un QR code PNG par table (avec le code de table) : node src/qr.js [adresse]
// Défaut : PUBLIC_URL ou http://localhost:5173. Lit le « epoch » des codes dans la base.
import 'dotenv/config';
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';
import { connectDb, disconnectDb } from './db.js';
import { Counter, Setting } from './models.js';
import { tableCode } from './config.js';
await connectDb();
const epoch = (await Counter.findById('codeEpoch'))?.seq || 0;
const base = (process.argv[2] || process.env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
const list = (await Setting.findById('tables'))?.list?.map(t => t.number) || Array.from({ length: Number(process.env.TABLE_COUNT || 28) }, (_, i) => i + 1);
const out = path.resolve(process.cwd(), '..', 'qrcodes');
fs.mkdirSync(out, { recursive: true });
for (const t of list) await QRCode.toFile(path.join(out, `table-${String(t).padStart(2, '0')}.png`), `${base}/t/${t}?c=${tableCode(t, epoch)}`, { width: 600, margin: 2 });
console.log(`${list.length} QR codes dans ${out} (${base}/t/N?c=CODE)`);
await disconnectDb();
