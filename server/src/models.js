import mongoose from 'mongoose';
import crypto from 'node:crypto';
const { Schema, model } = mongoose;

const userSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['cuisine', 'salle', 'gerant', 'superadmin', 'borne'], required: true },
  active: { type: Boolean, default: true },
  avatar: { type: String, default: '' },
  mustChange: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0 },
  totpSecret: String,
  totpEnabled: { type: Boolean, default: false },
  totpLastStep: { type: Number, default: 0 },
  failedLogins: { type: Number, default: 0 },
  lockedUntil: Date,
  lastLoginAt: Date
}, { timestamps: true });

const dishSchema = new Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  nameEn: { type: String, default: '' },
  descriptionEn: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 }, // en centimes
  category: { type: String, trim: true, maxlength: 30, required: true },
  photo: { type: String, default: '' },
  available: { type: Boolean, default: true },
  // Stock : null = non suivi. Chaque commande le diminue ; à 0 le plat passe en « épuisé » tout seul.
  stock: { type: Number, default: null, min: 0 },
  soldOutAuto: { type: Boolean, default: false },
  featured: { type: Boolean, default: false },
  allergens: { type: [String], default: [] },
  station: { type: String, enum: ['chaud', 'froid', 'dessert', 'bar'], default: 'chaud' },
  // Options au choix : ex. « Taille » → Moyenne / Grande (+1500)
  options: [{ _id: false, name: { type: String, required: true, trim: true }, required: { type: Boolean, default: false }, choices: [{ _id: false, label: { type: String, required: true, trim: true }, extra: { type: Number, default: 0, min: 0 } }] }]
}, { timestamps: true });

const orderSchema = new Schema({
  // Numéro de la commande : repart à 1 chaque jour (unique avec le jour).
  day: { type: String },
  number: { type: Number, required: true },
  // Clé secrète remise au client à la commande : elle seule donne accès à la commande en ligne.
  accessKey: { type: String, default: () => crypto.randomBytes(16).toString('base64url') },
  table: { type: Number, required: true, min: 1 },
  customerName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  items: [{
    dish: { type: Schema.Types.ObjectId, ref: 'Dish' },
    name: String,
    nameEn: String,
    price: Number,
    qty: { type: Number, min: 1 },
    note: { type: String, default: '' },
    options: [{ _id: false, name: String, label: String, extra: Number }],
    photo: String,
    station: String
  }],
  note: { type: String, default: '' },
  total: { type: Number, required: true },
  status: { type: String, enum: ['pending', 'new', 'preparing', 'ready', 'served', 'cancelled'], default: 'new' },
  paid: { type: Boolean, default: false },
  payMethod: { type: String, enum: ['', 'cash', 'momo', 'card'], default: '' },
  paidAt: Date,
  confirmedBy: String, readyBy: String, servedBy: String, paidBy: String,
  cancelReason: { type: String, default: '' },
  cancelledBy: { type: String, default: '' },
  times: {
    preparing: Date,
    ready: Date,
    served: Date,
    cancelled: Date
  }
}, { timestamps: true });
orderSchema.index({ status: 1, createdAt: 1 });
orderSchema.index({ day: 1, number: 1 }, { unique: true, partialFilterExpression: { day: { $type: 'string' } } });

const callSchema = new Schema({
  table: { type: Number, required: true },
  type: { type: String, enum: ['waiter', 'bill'], required: true },
  customerName: String,
  resolved: { type: Boolean, default: false }
}, { timestamps: true });

// Journal des actions du personnel (conservé 180 jours).
const auditSchema = new Schema({
  at: { type: Date, default: Date.now, expires: 180 * 86400 },
  actor: String, role: String, action: { type: String, required: true }, detail: { type: String, default: '' }, ip: String
});

// Compteurs des limites de débit : partagés entre serveurs, effacés automatiquement.
const rateSchema = new Schema({ _id: String, n: { type: Number, default: 0 }, expireAt: { type: Date, expires: 0 } });

// Erreurs du serveur et des navigateurs (conservées 30 jours).
const errorSchema = new Schema({ at: { type: Date, default: Date.now, expires: 30 * 86400 }, where: String, message: String, stack: String, extra: String });

// Réglages : liste des tables, clés de notification…
const settingSchema = new Schema({ _id: String, value: Schema.Types.Mixed, list: [{ _id: false, number: Number, label: String, zone: String, seats: Number }] });

// Planning du personnel.
const shiftSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, userName: String, role: String, date: { type: String, required: true }, start: { type: String, required: true }, end: { type: String, required: true }, note: { type: String, default: '' } }, { timestamps: true });
shiftSchema.index({ date: 1, user: 1 });

// Présence du personnel : un enregistrement par période (arrivée -> départ). Sans départ = présent.
const attendanceSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, userName: String, role: String, day: { type: String, required: true }, start: { type: Date, required: true }, end: Date, method: { type: String, default: 'pointage' }, by: String, thumb: String, score: Number, place: String, verified: Boolean }, { timestamps: true });
attendanceSchema.index({ day: 1, user: 1 });
attendanceSchema.index({ user: 1, end: 1 });

// Gabarit facial : vecteurs de 128 nombres (jamais la photo). Enregistré par le gérant devant l'employé.
const faceSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true }, descriptors: [[Number]], enrolledBy: String }, { timestamps: true });

// Abonnements aux notifications (liés à une commande, effacés après 2 jours).
const pushSchema = new Schema({ order: { type: Schema.Types.ObjectId, index: true }, endpoint: String, sub: Schema.Types.Mixed, expireAt: { type: Date, expires: 0 } });

const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

// Images envoyées par le personnel (photos de plats, photos de profil), stockées en base : elles suivent les sauvegardes.
const imageSchema = new Schema({ data: { type: Buffer, required: true }, mime: { type: String, default: 'image/jpeg' }, kind: String, by: String }, { timestamps: true });
export const Image = model('Image', imageSchema);
export const User = model('User', userSchema);
export const Dish = model('Dish', dishSchema);
export const Order = model('Order', orderSchema);
export const Call = model('Call', callSchema);
export const Audit = model('Audit', auditSchema);
export const RateHit = model('RateHit', rateSchema);
export const ErrorLog = model('ErrorLog', errorSchema);
export const Setting = model('Setting', settingSchema);
export const Shift = model('Shift', shiftSchema);
export const Attendance = model('Attendance', attendanceSchema);
export const FaceTemplate = model('FaceTemplate', faceSchema);
export const PushSub = model('PushSub', pushSchema);
export const Counter = model('Counter', counterSchema);

export const localDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export async function nextOrderNumber() {
  const day = localDay();
  const c = await Counter.findOneAndUpdate({ _id: 'order:' + day }, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true });
  return { day, number: c.seq };
}

// Anciennes installations : l'unicité du numéro seul est remplacée par jour + numéro.
export async function ensureIndexes() {
  await Order.collection.dropIndex('number_1').catch(() => {});
  await Order.syncIndexes().catch(() => {});
}

export const TABLE_COUNT = Number(process.env.TABLE_COUNT || 28);
