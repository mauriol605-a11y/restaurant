// Service worker minimal : l'application s'ouvre même avec un réseau instable.
// Les appels /api et le temps réel ne sont JAMAIS mis en cache (commandes toujours à jour).
const CACHE = 'cigusta-v2';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', '/brand/favicon.png', '/brand/ci-gusta.webp']))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api') || u.pathname.startsWith('/socket.io')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && (e.request.mode === 'navigate' || /\.(js|css|jpg|png|webp|svg|woff2?)$/.test(u.pathname))) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then(m => m || caches.match('/'))));
});

// Notification « plat prêt » reçue même quand la page est fermée.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* ignoré */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Ci Gusta', { body: d.body || '', icon: '/brand/favicon.png', badge: '/brand/favicon.png', vibrate: [200, 100, 200, 100, 400], data: { url: d.url || '/espace' }, tag: d.url }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/espace';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { for (const c of list) if ('focus' in c) { c.navigate(url); return c.focus(); } return self.clients.openWindow(url); }));
});
