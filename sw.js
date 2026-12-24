/* Pide siempre la última versión y guarda copia por si no hay conexión. Los audios no pasan por aquí: ocupan demasiado. */
const COPIA = 'paquinglish';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/audio/') || u.pathname.endsWith('/version.json')) return;
  const key = u.origin + u.pathname;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(COPIA).then(k => k.put(key, c)).catch(() => {})); }
    return r;
  }).catch(async x => { const r = await caches.match(key); if (r) return r; throw x; }));
});
