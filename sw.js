/* DramaLuxe v3 — service worker (Pacote E)
   Caminhos relativos: funciona no GitHub Pages em subpasta.
   Estratégia: rede primeiro para HTML/JS/CSS (atualização chega),
   cache como reserva offline. Vídeo nunca é cacheado. */
var CACHE = 'dramaluxe-v3-12';
var CORE = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/catalog.js', './js/firebase-config.js', './js/store.js',
  './js/auth-sync.js', './js/player.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/favicon.svg',
  './assets/capas/ate-o-fim-da-lua.webp', './assets/capas/so-por-amor.webp',
  './assets/capas/ascensao-imortal.webp', './assets/capas/a-noiva-do-general.webp',
  './assets/capas/amor-oculto.webp', './assets/capas/tres-vidas-tres-mundos.webp',
  './assets/capas/o-indomavel.webp', './assets/capas/o-melhor-de-tudo.webp',
  './assets/capas/cashero.webp', './assets/capas/sakura-card-captors.webp',
  './assets/capas/cavaleiros-do-zodiaco.webp', './assets/capas/lupin-dragao-da-perdicao.webp',
  './assets/capas/vinganca-da-herdeira.webp', './assets/capas/donghua-sistema-invencivel.webp',
  './assets/capas/donghua-imperador-nivel-ano.webp'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(CORE.map(function (u) {
        return new Request(u, { cache: 'reload' });
      })); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Só o próprio app: YouTube/Firebase/thumbs vão direto à rede.
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      })
      .catch(function () {
        return caches.match(e.request, { ignoreSearch: true })
          .then(function (hit) { return hit || caches.match('./index.html'); });
      })
  );
});
