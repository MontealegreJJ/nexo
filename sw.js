// Cache para que la app abra sin internet. Subir la versión en cada publicación.
const VERSION = 'nx-v105';
const ARCHIVOS = ['./', './index.html', './css/app.css?v=3', './js/app.js?v=3', './js/store.js', './js/util.js', './js/finanzas.js', './js/parser.js', './js/icons.js', './js/voz.js', './js/nomina.js', './js/horas.js', './js/quien.js', './js/camara.js', './js/camara-vista.js', './js/pasos.js', './js/modo.js', './js/saludo.js', './js/habla.js', './js/aparatos.js', './js/archivos.js', './js/nube.js', './js/tiempo.js', './js/aria.js', './js/charla.js', './js/aria-local.js', './js/cosmos.js', './js/domicilios.js', './js/salud.js', './js/resumen.js', './js/ubicacion.js', './js/reportes.js', './js/memoria.js', './js/gastos.js', './js/menu.js', './js/agenda.js', './js/tablero.js', './js/temas.js', './js/pc.js', './js/moto.js', './js/extractos.js', './js/extractos-vista.js', './js/cobros.js', './js/bancos.js', './js/bancos-vista.js', './js/mando.js', './js/uso.js', './js/saber.js', './icon.svg', './icon-192.png', './badge-96.png', './manifest.webmanifest'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== 'aria-voz').map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Avisos al celular
self.addEventListener('push', (e) => {
  let a = {};
  try { a = e.data ? e.data.json() : {}; } catch { a = { texto: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(a.titulo || 'Aria', { body: a.texto || '', icon: './icon-192.png', badge: './badge-96.png', tag: a.id || undefined, data: { url: a.url || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data?.url || '#inicio'), self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if (!w.url.includes('#tablero') && w.url.startsWith(self.registration.scope) && 'focus' in w) { w.navigate?.(url); return w.focus(); }
    return clients.openWindow(url);
  }));
});
// Red primero (para ver cambios), caché si no hay señal
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
