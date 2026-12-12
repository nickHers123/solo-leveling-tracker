var SHELL_CACHE = 'system-hud-shell-v2';
var SHELL_URLS = [
  './',
  './index.html',
  './sync-decision.js',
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
  var url;
  try {
    url = new URL(event.request.url);
  } catch (e) {
    return;
  }
  // Leave CDN, fonts, and other origins to the browser. A failed Supabase
  // script must not be turned into a service-worker Offline response.
  if (url.origin !== self.location.origin) return;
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
