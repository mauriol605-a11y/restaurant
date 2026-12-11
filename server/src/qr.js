// Génère un QR code PNG par table : node src/qr.js [adresse] (défaut : PUBLIC_URL ou http://localhost:5173)
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';
const base = (process.argv[2] || process.env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
const n = Number(process.env.TABLE_COUNT || 28);
const out = path.resolve(process.cwd(), '..', 'qrcodes');
fs.mkdirSync(out, { recursive: true });
for (let t = 1; t <= n; t++) await QRCode.toFile(path.join(out, `table-${String(t).padStart(2, '0')}.png`), `${base}/t/${t}`, { width: 600, margin: 2 });
console.log(`${n} QR codes dans ${out} (${base}/t/N)`);
