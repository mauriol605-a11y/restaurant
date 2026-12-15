// Notifications « plat prêt » même quand la page du client est fermée (Web Push, clés VAPID créées automatiquement).
import * as webpush from 'web-push';
import { Setting, PushSub } from './models.js';

let keys = null;
let sender = (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 3600 });
export const setSender = (fn) => { sender = fn; };

export async function vapid() {
  if (keys) return keys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) keys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  else {
    let s = await Setting.findById('vapid');
    if (!s) s = await Setting.findOneAndUpdate({ _id: 'vapid' }, { $setOnInsert: { value: webpush.generateVAPIDKeys() } }, { upsert: true, returnDocument: 'after' });
    keys = s.value;
  }
  webpush.setVapidDetails(process.env.PUSH_CONTACT || 'mailto:contact@example.com', keys.publicKey, keys.privateKey);
  return keys;
}

export async function subscribe(orderId, subscription) {
  if (!subscription?.endpoint || !/^https:\/\//.test(subscription.endpoint) || !subscription.keys?.p256dh || !subscription.keys?.auth) throw new Error('Abonnement invalide');
  await PushSub.findOneAndUpdate({ endpoint: subscription.endpoint, order: orderId }, { sub: { endpoint: subscription.endpoint, keys: { p256dh: String(subscription.keys.p256dh), auth: String(subscription.keys.auth) } }, expireAt: new Date(Date.now() + 2 * 86400000) }, { upsert: true });
}

export async function notifyOrder(orderId, { title, body, url }) {
  await vapid();
  const subs = await PushSub.find({ order: orderId });
  let sent = 0;
  for (const s of subs) {
    try { await sender(s.sub, JSON.stringify({ title, body, url })); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await PushSub.deleteOne({ _id: s._id }); }
  }
  return sent;
}
