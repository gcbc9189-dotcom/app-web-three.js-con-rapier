// Generado al compilar: la lista y la versión salen del contenido de dist/.
const PREFIX = 'bandeja-'; // nombre original; cambiarlo dejaría cachés viejas sin borrar
const CACHE = PREFIX + '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // El prefijo importa: en github.io todos los proyectos comparten caché.
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: true });
    return hit ?? fetch(request);
  })());
});
