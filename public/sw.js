/* Texas Barbearia — service worker (cache do shell + offline)
   Todos os caminhos são RELATIVOS ao próprio sw.js, então funciona tanto em
   github.io/texasbarbearia/ quanto na raiz de texasbarbearia.com.
   shortcut: assets SEM hash (boot.js, sw.js) ficam presos no cache-first;
   a cada alteração neles, bump o CACHE acima pra revalidar. */
const CACHE = 'texas-v5';
const BASE = new URL('./', self.location).href; // ex.: .../texasbarbearia/
const SHELL = [
  './',
  './manifest.webmanifest',
  './logo.jpg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;

  // Navegações: rede primeiro, cai pro shell do app (offline)
  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
          return res;
        })
        .catch(() => caches.match(BASE))
    );
    return;
  }

  // Assets: cache primeiro, preenche da rede
  e.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((res) => {
          if (res.ok && new URL(request.url).origin === location.origin) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
    )
  );
});
