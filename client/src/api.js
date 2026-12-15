import { io } from 'socket.io-client';
import { t } from './i18n.js';

export const fcfa = (n) => Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' FCFA';
export const getStaff = () => { try { return JSON.parse(localStorage.getItem('staff') || 'null'); } catch { return null; } };
export const setStaff = (s) => (s ? localStorage.setItem('staff', JSON.stringify(s)) : localStorage.removeItem('staff'));

export async function api(path, { method = 'GET', body, auth } = {}) {
  // La session du personnel est un cookie HttpOnly (invisible pour le JavaScript) ; cet en-tête bloque les requêtes venues d'un autre site.
  const headers = { 'Content-Type': 'application/json', 'X-Tablo': '1' };
  const r = await fetch('/api' + path, { method, headers, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  // Session expirée : retour direct à la connexion, sans afficher de message technique.
  if (r.status === 401 && auth) { setStaff(null); window.location.replace('/staff'); return new Promise(() => {}); }
  if (!r.ok) { const e = new Error(t(data.error || 'Erreur réseau')); e.needFace = data.needFace; e.needEnroll = data.needEnroll; e.status = r.status; throw e; }
  return data;
}

export function connect(authObj) { return io({ auth: authObj }); }
export const logout = () => api('/auth/logout', { method: 'POST' }).catch(() => {}).finally(() => setStaff(null));
