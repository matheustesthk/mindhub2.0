const CACHE_NAME = 'mindhub-shell-v16';
const APP_SHELL = [
  './',
  './index.html',
  './garagem/index.html',
  './garagem/sw.js',
  './css/custom.css',
  './js/config.js',
  './js/state.js',
  './js/utils.js',
  './js/modules/navigation.js',
  './js/modules/dashboard.js',
  './js/modules/tasks.js',
  './js/modules/finance/finance-utils.js',
  './js/modules/finance/finance-storage.js',
  './js/modules/finance/accounts.js',
  './js/modules/finance/transactions.js',
  './js/modules/finance/reports.js',
  './js/modules/finance/budget.js',
  './js/modules/finance/index.js',
  './js/modules/finances.js',
  './js/modules/habits.js',
  './js/modules/notes.js',
  './js/modules/pomodoro.js',
  './js/modules/wishlist.js',
  './js/modules/modal.js',
  './js/app.js',
  './js/theme.js',
  './js/pwa.js',
  './manifest.webmanifest',
  './icons/icon-192.svg',
  './icons/icon-512.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('mindhub-') && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Cache-first for local app assets; runtime cache for CDN scripts, styles and fonts.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  if (['script', 'style', 'font'].includes(request.destination)) {
    event.respondWith(
      caches.match(request).then(cached => {
        const network = fetch(request).then(response => {
          if (response && (response.ok || response.type === 'opaque')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        });
        return cached || network;
      }).catch(() => caches.match(request))
    );
  }
});
