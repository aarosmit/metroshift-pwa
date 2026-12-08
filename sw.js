const SHELL_CACHE = 'metroshift-shell-v2';
const TILE_CACHE = 'metroshift-tiles-v1';
const MAX_TILE_ENTRIES = 350;

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/leaflet.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/modes.js',
  './js/geo.js',
  './js/cities.js',
  './js/simulation.js',
  './js/storage.js',
  './js/mapView.js',
  './js/ui.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== TILE_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

function isTileRequest(url) {
  return (
    url.hostname.includes('basemaps.cartocdn.com') ||
    url.hostname.includes('tile.openstreetmap.org') ||
    url.hostname.includes('openstreetmap.org')
  );
}

async function trimTileCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_TILE_ENTRIES) {
    const excess = keys.length - MAX_TILE_ENTRIES;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  if (isTileRequest(url)) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) {
          // Background refresh
          fetch(event.request)
            .then((res) => {
              if (res && res.ok) {
                cache.put(event.request, res.clone());
                trimTileCache(cache);
              }
            })
            .catch(() => {});
          return cached;
        }
        try {
          const networkRes = await fetch(event.request);
          if (networkRes && networkRes.ok) {
            cache.put(event.request, networkRes.clone());
            trimTileCache(cache);
          }
          return networkRes;
        } catch (err) {
          return new Response('', { status: 503, statusText: 'Offline tile unavailable' });
        }
      })
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.ok) {
              caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, res.clone()));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
