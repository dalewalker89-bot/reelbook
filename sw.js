/* Offline shell: the app loads the latest files when online and falls back to the cache without signal.
   Bump VERSION when you change the file list below. */
const VERSION = 'reelbook-v3';
const SHELL = [
  './',
  'index.html',
  'config.js',
  'css/fonts.css',
  'css/app.css',
  'fonts/big-shoulders-display-latin-700-normal.woff2',
  'fonts/big-shoulders-display-latin-800-normal.woff2',
  'fonts/big-shoulders-display-latin-900-normal.woff2',
  'fonts/big-shoulders-stencil-display-latin-800-normal.woff2',
  'js/util.js',
  'js/demo-data.js',
  'js/store.js',
  'js/awards.js',
  'js/views.js',
  'js/flows.js',
  'js/importer.js',
  'js/ceremony.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/favicon.svg'
];
const POSTERS = 'reelbook-posters';
const FONTS = 'reelbook-fonts';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== POSTERS && k !== FONTS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return; // API calls are POSTs and always go to the network
  const url = new URL(req.url);

  // Posters: cache first, keep the most recent 400
  if (url.hostname === 'image.tmdb.org') {
    event.respondWith(caches.open(POSTERS).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { cache.put(req, res.clone()); trim(POSTERS, 400); }
      return res;
    }));
    return;
  }

  // Google Fonts: cache first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.open(FONTS).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    }));
    return;
  }

  // App shell: network first so updates land on the next open, cache when offline or slow
  if (url.origin === self.location.origin) {
    event.respondWith(caches.open(VERSION).then(async cache => {
      const fromNetwork = fetch(req).then(res => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      });
      fromNetwork.catch(() => { /* handled below */ });
      const timeout = new Promise(resolve => setTimeout(resolve, 3500));
      try {
        const res = await Promise.race([fromNetwork, timeout]);
        if (res) return res;
      } catch (e) { /* offline */ }
      const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      return hit || fromNetwork;
    }));
  }
});
