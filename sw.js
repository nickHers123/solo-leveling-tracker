var SHELL_CACHE = 'system-hud-shell-v5';
var SHELL_URLS = [
  './',
  './index.html',
  './catalog.js',
  './schedule-shift.js',
  './ai-fallback.js',
  './photo-food.js',
  './garmin-map.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.addAll(SHELL_URLS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== SHELL_CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  // Never intercept or cache API proxy calls, Supabase traffic, or cross-origin CDN/model fetches
  if (
    url.pathname.indexOf('/api/') === 0 ||
    url.hostname.indexOf('supabase.co') !== -1 ||
    url.origin !== self.location.origin
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(function () {
      return caches.match(event.request).then(function (cached) {
        if (cached) return cached;
        var accept = event.request.headers.get('accept') || '';
        if (event.request.mode === 'navigate' || accept.indexOf('text/html') !== -1) {
          return caches.match('./index.html').then(function (page) {
            return page || new Response('Offline', { status: 503, statusText: 'Offline' });
          });
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});