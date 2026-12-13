// Guarda la app en el telefono para que abra rapido y sin senal.
// Los datos siempre se piden a Supabase (no se guardan aqui).
// Cuando cambies archivos de la app, sube el numero de VERSION.
const VERSION = 'finanzas-v11';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './prediccion.js',
  './graficas.js',
  './reportes.js',
  './config.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname.endsWith('supabase.co')) return;          // datos: siempre en vivo

  // Archivos de la app y la libreria: red primero, copia guardada si no hay senal
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok || res.type === 'opaque') {
          const copia = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copia));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
