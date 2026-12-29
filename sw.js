/* DramaLuxe v3 — service worker anti-mistura de versões.
   Causas da mistura antiga que este SW elimina:
   1) cache.addAll é atômico: um único 404 no precache (ex.: capa
      ainda não publicada) fazia a instalação inteira falhar e o
      SW velho continuava no comando para sempre. Agora cada item
      entra por si (allSettled) e o skipWaiting acontece sempre.
   2) fetch com cache:'no-cache' só revalida e pode receber 304 de
      CDN com arquivo velho. HTML/JS/CSS/JSON agora vão com
      cache:'no-store' (rede de verdade, sem cache HTTP).
   3) Resposta de erro (404) era gravada no cache e servida no
      fallback. Agora só resposta ok entra no cache.
   Caminhos relativos: funciona no GitHub Pages em subpasta.
   Vídeo nunca é cacheado. */
var VERSION = '20261229-18';
var CACHE = 'dramaluxe-v3-22';
var CORE = [
  './', './index.html', './version.json',
  './css/style.css?v=' + VERSION, './manifest.webmanifest',
  './js/catalog.js?v=' + VERSION, './js/firebase-config.js?v=' + VERSION,
  './js/store.js?v=' + VERSION, './js/auth-sync.js?v=' + VERSION,
  './js/player.js?v=' + VERSION, './js/app.js?v=' + VERSION,
  './icons/icon-192.png', './icons/icon-512.png', './icons/favicon.svg',
  './assets/capas/ate-o-fim-da-lua.webp?v=' + VERSION,
  './assets/capas/so-por-amor.webp?v=' + VERSION,
  './assets/capas/ascensao-imortal.webp?v=' + VERSION,
  './assets/capas/a-noiva-do-general.webp?v=' + VERSION,
  './assets/capas/amor-oculto.webp?v=' + VERSION,
  './assets/capas/tres-vidas-tres-mundos.webp?v=' + VERSION,
  './assets/capas/o-indomavel.webp?v=' + VERSION,
  './assets/capas/o-melhor-de-tudo.webp?v=' + VERSION,
  './assets/capas/cashero.webp?v=' + VERSION,
  './assets/capas/sakura-card-captors.webp?v=' + VERSION,
  './assets/capas/cavaleiros-do-zodiaco.webp?v=' + VERSION,
  './assets/capas/lupin-dragao-da-perdicao.webp?v=' + VERSION,
  './assets/capas/vinganca-da-herdeira.webp?v=' + VERSION,
  './assets/capas/donghua-sistema-invencivel.webp?v=' + VERSION,
  './assets/capas/donghua-imperador-nivel-ano.webp?v=' + VERSION
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.allSettled(CORE.map(function (u) {
        return fetch(u, { cache: 'no-store' }).then(function (res) {
          if (res && res.ok) return c.put(u, res);
        });
      }));
    }).then(function () { return self.skipWaiting(); })
      .catch(function () { return self.skipWaiting(); })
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

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  var isCode = e.request.mode === 'navigate' ||
    /\.(html|js|css|json|webmanifest)$/.test(url.pathname);
  e.respondWith(
    fetch(e.request.url, { cache: isCode ? 'no-store' : 'no-cache' })
      .then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      })
      .catch(function () {
        return caches.match(e.request, { ignoreSearch: true })
          .then(function (hit) { return hit || caches.match('./index.html'); });
      })
  );
});
