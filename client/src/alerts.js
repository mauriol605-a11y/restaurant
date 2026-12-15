import { useSyncExternalStore } from 'react';
import { BRAND } from './brand.js';
// Signal sonore (sans fichier audio) et impression de ticket pour la cuisine.
let ctx;
export function beep(times = 2) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = i % 2 ? 660 : 880;
      const t = ctx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.25);
    }
  } catch { /* son indisponible */ }
}

// ---- Alarme : sirène forte et répétée, pour réveiller la cuisine ou la salle ----
// Le navigateur n'autorise le son qu'après un premier toucher de l'écran : activer « Son » une fois par appareil.
const audio = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
export function unlockAudio() { try { audio(); } catch { /* son indisponible */ } }
if (typeof window !== 'undefined') ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlockAudio, { once: true, passive: true }));

// Une sirène : 6 alternances rapides de deux notes aiguës en onde carrée, au volume maximal (via un compresseur pour rester propre).
function siren(seconds = 2.4) {
  const c = audio();
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6;
  const master = c.createGain(); master.gain.value = 1;
  comp.connect(master); master.connect(c.destination);
  const step = 0.2, n = Math.floor(seconds / step);
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + i * step;
    for (const [type, f, vol] of [['square', i % 2 ? 1180 : 880, 0.55], ['sawtooth', i % 2 ? 1770 : 1320, 0.3]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.setValueAtTime(vol, t + step - 0.03); g.gain.linearRampToValueAtTime(0.0001, t + step - 0.005);
      o.connect(g); g.connect(comp); o.start(t); o.stop(t + step);
    }
  }
}
export function testAlarm() { try { siren(1.2); navigator.vibrate?.([300, 120, 300]); } catch { /* son indisponible */ } }

let alarm = null; // { key, message, timer, stopAt }
const subs = new Set();
const emitAlarm = () => subs.forEach(f => f());
let savedTitle = '';
export function startAlarm(key, message, { maxSeconds = 120 } = {}) {
  if (alarm) { if (alarm.key === key) return; stopAlarm(); }
  const run = () => { try { siren(); navigator.vibrate?.([500, 200, 500, 200, 500]); } catch { /* ignoré */ } };
  run();
  savedTitle = savedTitle || document.title;
  const flash = setInterval(() => { document.title = document.title.startsWith('🔔') ? savedTitle : '🔔 ' + message; }, 800);
  const timer = setInterval(() => { if (Date.now() > alarm.stopAt) stopAlarm(); else run(); }, 2800);
  alarm = { key, message, timer, flash, stopAt: Date.now() + maxSeconds * 1000 };
  emitAlarm();
}
export function stopAlarm(key) {
  if (!alarm || (key && alarm.key !== key)) return;
  clearInterval(alarm.timer); clearInterval(alarm.flash); alarm = null;
  if (savedTitle) { document.title = savedTitle; savedTitle = ''; }
  try { navigator.vibrate?.(0); } catch { /* ignoré */ }
  emitAlarm();
}
export const useAlarm = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => alarm?.message || '');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function printTicket(o) {
  const w = window.open('', '_blank', 'width=380,height=600');
  if (!w) return false;
  const time = new Date(o.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const lines = o.items.map(i => `<div class="l"><b>${esc(i.qty)}×</b> ${esc(i.name)}${(i.options || []).length ? `<div class="s">${esc(i.options.map(p => p.label).join(', '))}</div>` : ''}${i.note ? `<div class="s">» ${esc(i.note)}</div>` : ''}</div>`).join('');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Ticket ${esc(o.number)}</title><style>
    @page{size:80mm auto;margin:4mm}body{font:15px/1.35 monospace;margin:0;color:#000}
    h1{font-size:34px;margin:0;text-align:center}.c{text-align:center}.l{padding:6px 0;border-bottom:1px dashed #000;font-size:17px}.s{font-size:13px;padding-left:22px}
    .n{border:2px solid #000;padding:6px;margin-top:8px;font-weight:bold}</style>
    <div class="c">${esc(BRAND.name)} · CUISINE</div><h1>TABLE ${esc(o.table)}</h1>
    <div class="c">${esc(o.customerName)} · n° ${esc(o.number)} · ${esc(time)}</div><hr>${lines}
    ${o.note ? `<div class="n">REMARQUE : ${esc(o.note)}</div>` : ''}`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); w.close(); }, 250);
  return true;
}

// Prévient le client que son plat est prêt : vibration, bip et notification système si autorisée.
export function notifyReady(o) {
  try { navigator.vibrate?.([200, 100, 200, 100, 400]); } catch { /* ignoré */ }
  beep(3);
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Votre plat est prêt !', { body: `Commande n° ${o.number} · un serveur arrive à la table ${o.table}.`, icon: '/brand/icon-192.png' });
  } catch { /* ignoré */ }
}
export const canNotify = () => 'Notification' in window && Notification.permission === 'default';
export const askNotify = () => ('Notification' in window ? Notification.requestPermission() : Promise.resolve('denied'));

// Notification même page fermée : abonne cet appareil à la commande (nécessite le site publié en HTTPS).
const b64 = (s) => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function enablePush(api, orderId, k) {
  if (!pushSupported()) throw new Error('Ce navigateur ne gère pas les notifications.');
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw new Error('Disponible sur le site publié (HTTPS).');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications refusées : activez-les dans les réglages du navigateur.');
  const { key } = await api('/push/key');
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  await api('/push/subscribe', { method: 'POST', body: { orderId, k, subscription: sub.toJSON() } });
}
