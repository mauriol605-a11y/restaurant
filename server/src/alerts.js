import mongoose from 'mongoose';
import { BRAND_NAME } from './config.js';
import { ErrorLog } from './models.js';

// Alerte envoyée à un webhook (Slack, Discord, Mattermost… : le message est fourni sous « text » et « content »).
// ALERT_WEBHOOK_URL=https://…   Un même message n'est envoyé qu'une fois toutes les 10 minutes.
const last = new Map();
export async function notify(text) {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return false;
  const now = Date.now();
  if ((last.get(text) || 0) > now - 10 * 60000) return false;
  last.set(text, now);
  if (last.size > 200) last.clear();
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `[${BRAND_NAME}] ${text}`, content: `[${BRAND_NAME}] ${text}` }), signal: AbortSignal.timeout(5000) });
    return r.ok;
  } catch { return false; }
}

// Garde une trace des erreurs (30 jours) et prévient si un webhook est configuré. Ne lève jamais d'exception.
export async function recordError(where, err, extra = '') {
  const message = String(err?.message || err).slice(0, 300);
  try { if (mongoose.connection.readyState === 1) await ErrorLog.create({ where, message, stack: String(err?.stack || '').split('\n').slice(0, 6).join('\n'), extra: String(extra).slice(0, 200) }); } catch { /* ignoré */ }
  if (where !== 'client') notify(`Erreur ${where} : ${message}`);
}
