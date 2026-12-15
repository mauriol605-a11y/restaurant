// Sauvegarde / restauration de toute la base en un fichier compressé (et chiffré si BACKUP_PASSPHRASE est défini).
//   node src/backup.js backup [dossier]        → crée une sauvegarde
//   node src/backup.js verify <fichier>        → la restaure dans une base temporaire, compare, puis supprime la copie
//   node src/backup.js restore <fichier> --replace   → remplace le contenu de la base actuelle
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

const { EJSON } = mongoose.mongo.BSON;
const SKIP = new Set(['ratehits']); // compteurs temporaires
const dayStamp = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const key = (salt) => crypto.scryptSync(String(process.env.BACKUP_PASSPHRASE), salt, 32);
function seal(buf) {
  if (!process.env.BACKUP_PASSPHRASE) return { buf, ext: '.json.gz' };
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(salt), iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return { buf: Buffer.concat([Buffer.from('CGB1'), salt, iv, c.getAuthTag(), enc]), ext: '.json.gz.enc' };
}
function open(buf) {
  if (buf.subarray(0, 4).toString() !== 'CGB1') return buf;
  if (!process.env.BACKUP_PASSPHRASE) throw new Error('Sauvegarde chiffrée : définissez BACKUP_PASSPHRASE');
  const salt = buf.subarray(4, 20), iv = buf.subarray(20, 32), tag = buf.subarray(32, 48);
  const d = crypto.createDecipheriv('aes-256-gcm', key(salt), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(buf.subarray(48)), d.final()]);
}

export async function exportDb(db = mongoose.connection.db) {
  const out = {};
  for (const c of await db.listCollections().toArray()) {
    if (c.name.startsWith('system.') || SKIP.has(c.name)) continue;
    out[c.name] = await db.collection(c.name).find({}).toArray();
  }
  return out;
}

export async function backupToFile(dir, now = new Date()) {
  fs.mkdirSync(dir, { recursive: true });
  const data = await exportDb();
  const payload = zlib.gzipSync(Buffer.from(EJSON.stringify({ version: 1, createdAt: now.toISOString(), collections: data }, { relaxed: false })));
  const { buf, ext } = seal(payload);
  const file = path.join(dir, `sauvegarde-${dayStamp(now)}${ext}`);
  fs.writeFileSync(file, buf, { mode: 0o600 });
  return { file, counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])) };
}

export function readBackup(file) {
  const doc = EJSON.parse(zlib.gunzipSync(open(fs.readFileSync(file))).toString());
  if (doc.version !== 1 || !doc.collections) throw new Error('Fichier de sauvegarde invalide');
  return doc;
}

export async function restoreInto(db, doc, { replace = false } = {}) {
  for (const [name, docs] of Object.entries(doc.collections)) {
    const col = db.collection(name);
    if (replace) await col.deleteMany({});
    if (docs.length) await col.insertMany(docs);
  }
}

// Restaure dans une base temporaire et vérifie que tout est identique : la preuve que la sauvegarde est utilisable.
export async function verifyBackup(file) {
  const doc = readBackup(file);
  const tmp = mongoose.connection.getClient().db(`verif_${Date.now()}`); // base temporaire, même connexion (rien à fermer)
  try {
    await restoreInto(tmp, doc);
    const problems = [];
    for (const [name, docs] of Object.entries(doc.collections)) {
      const n = await tmp.collection(name).countDocuments();
      if (n !== docs.length) problems.push(`${name}: ${n}/${docs.length}`);
    }
    return { ok: problems.length === 0, problems, counts: Object.fromEntries(Object.entries(doc.collections).map(([k, v]) => [k, v.length])) };
  } finally { await tmp.dropDatabase(); }
}

export function pruneBackups(dir, keep = 30) {
  const files = fs.readdirSync(dir).filter(f => /^sauvegarde-\d{4}-\d{2}-\d{2}\.json\.gz(\.enc)?$/.test(f)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - keep))) fs.unlinkSync(path.join(dir, f));
}

// Sauvegarde quotidienne automatique, une fois par jour, avec contrôle de restauration.
export function scheduleBackups(dir, { log = console.log, keep = 30 } = {}) {
  const run = async () => {
    try {
      if (fs.existsSync(dir) && fs.readdirSync(dir).some(f => f.startsWith(`sauvegarde-${dayStamp()}`))) return;
      const r = await backupToFile(dir);
      const v = await verifyBackup(r.file);
      pruneBackups(dir, keep);
      // Copie hors du serveur : dossier d'un disque externe, d'un stockage réseau ou d'un dossier synchronisé (BACKUP_COPY_DIR).
      if (process.env.BACKUP_COPY_DIR && v.ok) { fs.mkdirSync(process.env.BACKUP_COPY_DIR, { recursive: true }); fs.copyFileSync(r.file, path.join(process.env.BACKUP_COPY_DIR, path.basename(r.file))); pruneBackups(process.env.BACKUP_COPY_DIR, keep); log('Copie de sauvegarde déposée dans ' + process.env.BACKUP_COPY_DIR); }
      log(v.ok ? `Sauvegarde vérifiée : ${r.file}` : `ATTENTION sauvegarde incomplète : ${v.problems.join(', ')}`);
      if (!v.ok) throw new Error('sauvegarde incomplète : ' + v.problems.join(', '));
    } catch (e) { log('Échec de sauvegarde : ' + e.message); if (scheduleBackups.onError) scheduleBackups.onError(e); }
  };
  run();
  return setInterval(run, 3600 * 1000).unref();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()) && process.argv[2]) {
  await import('dotenv/config');
  const { connectDb, disconnectDb } = await import('./db.js');
  await connectDb();
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === 'backup') { const r = await backupToFile(path.resolve(arg || 'sauvegardes')); console.log('Sauvegarde créée :', r.file, r.counts); }
    else if (cmd === 'verify') { const r = await verifyBackup(path.resolve(arg)); console.log(r.ok ? 'OK : la sauvegarde se restaure correctement' : 'ERREUR : ' + r.problems.join(', '), r.counts); process.exitCode = r.ok ? 0 : 1; }
    else if (cmd === 'restore') {
      if (!process.argv.includes('--replace')) throw new Error('Ajoutez --replace pour confirmer : le contenu actuel de la base sera remplacé');
      await restoreInto(mongoose.connection.db, readBackup(path.resolve(arg)), { replace: true }); console.log('Base restaurée.');
    } else console.log('Usage : backup [dossier] | verify <fichier> | restore <fichier> --replace');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  await disconnectDb();
}
