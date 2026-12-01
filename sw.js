// Scoot Range service worker: app shell cached, map tiles cached as you browse.
const SHELL = 'scoot-shell-v4';
const TILES = 'scoot-tiles-v2';
const MAX_TILES = 600;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== TILES).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Map tiles: network first, fall back to cache (works offline in areas already viewed)
  if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(TILES).then(c => c.put(e.request, copy)).then(trimTiles);
        return res;
      }).catch(() => caches.match(e.request))
    );
    return;
  }

  // App page: network first so updates show up, cache fallback offline
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(SHELL).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Other sites (place search etc.): let the browser handle them directly
  if (url.origin !== self.location.origin && url.hostname !== 'cdnjs.cloudflare.com') return;

  // Own files + Leaflet: cache first
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
