import { Order, Attendance } from './models.js';

// Efface le téléphone des commandes plus anciennes que `days` jours (le nom reste pour l'historique).
export async function purgePersonalData(days = 30, now = Date.now()) {
  if (!(days > 0)) return 0;
  const before = new Date(now - days * 86400000);
  const r = await Order.updateMany({ createdAt: { $lt: before }, phone: { $ne: '—' } }, { $set: { phone: '—' } });
  return r.modifiedCount || 0;
}

// Efface les petites photos de pointage plus anciennes que `days` jours (les heures sont conservées).
export async function purgeFacePhotos(days = 30, now = Date.now()) {
  if (!(days > 0)) return 0;
  const r = await Attendance.updateMany({ thumb: { $exists: true }, start: { $lt: new Date(now - days * 86400000) } }, { $unset: { thumb: 1 } });
  return r.modifiedCount || 0;
}
