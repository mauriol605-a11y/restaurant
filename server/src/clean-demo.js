// Efface les données de démonstration/test (commandes, appels, journal, erreurs, horaires, compteurs) : node src/clean-demo.js --yes [--users]
// --users supprime aussi tous les comptes sauf le super admin. Ne touche ni à la carte ni au plan de salle.
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from './db.js';
import { Order, Call, Audit, ErrorLog, Shift, PushSub, RateHit, Counter, User } from './models.js';
if (!process.argv.includes('--yes')) { console.log('Ajoutez --yes pour confirmer : toutes les commandes, appels et journaux seront effacés.'); process.exit(1); }
await connectDb();
const out = {};
for (const [n, M] of Object.entries({ commandes: Order, appels: Call, journal: Audit, erreurs: ErrorLog, horaires: Shift, notifications: PushSub, compteurs: RateHit })) out[n] = (await M.deleteMany({})).deletedCount;
await Counter.deleteMany({ _id: { $regex: '^order' } });
if (process.argv.includes('--users')) out.comptes = (await User.deleteMany({ role: { $ne: 'superadmin' } })).deletedCount;
console.log('Effacé :', out, '(base ' + mongoose.connection.name + ')');
await disconnectDb();
