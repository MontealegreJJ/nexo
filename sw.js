// Cache para que la app abra sin internet. Subir la versión en cada publicación.
const VERSION = 'nx-v14';
const ARCHIVOS = ['./', './index.html', './css/app.css?v=3', './js/app.js?v=3', './js/store.js', './js/util.js', './js/finanzas.js', './js/parser.js', './js/icons.js', './js/voz.js', './js/nomina.js', './js/archivos.js', './js/nube.js', './icon.svg', './manifest.webmanifest'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Red primero (para ver cambios), caché si no hay señal
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
