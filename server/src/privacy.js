import { Order } from './models.js';

// Efface le téléphone des commandes plus anciennes que `days` jours (le nom reste pour l'historique).
export async function purgePersonalData(days = 30, now = Date.now()) {
  if (!(days > 0)) return 0;
  const before = new Date(now - days * 86400000);
  const r = await Order.updateMany({ createdAt: { $lt: before }, phone: { $ne: '—' } }, { $set: { phone: '—' } });
  return r.modifiedCount || 0;
}
