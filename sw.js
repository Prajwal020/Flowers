/**
 * @fileoverview Versioned network-first PWA service worker avoiding stale ES modules and keeping URL fragments intact.
 */

const CACHE_PREFIX = 'nocturne-herbarium-';
const CACHE_NAME = 'nocturne-herbarium-v3.0.0';

const CORE_SHELL = [
     './',
     './index.html',
     './flower.css',
     './favicon.svg',
     './manifest.webmanifest',
     './assets/icon-192.png'
];

self.addEventListener('install', event => {
     event.waitUntil(
          caches.open(CACHE_NAME)
               .then(cache => cache.addAll(CORE_SHELL).catch(() => {}))
               .then(() => self.skipWaiting())
     );
});

self.addEventListener('activate', event => {
     event.waitUntil(
          caches.keys()
               .then(keys => Promise.all(
                    keys
                         .filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
                         .map(k => caches.delete(k))
               ))
               .then(() => self.clients.claim())
     );
});

function cleanCacheKey(request) {
     const url = new URL(request.url);
     return url.origin + url.pathname;
}

self.addEventListener('fetch', event => {
     const req = event.request;
     if (req.method !== 'GET') return;
     const url = new URL(req.url);
     if (url.origin !== self.location.origin) return;

     const isCodeOrDoc = req.mode === 'navigate'
          || url.pathname.endsWith('.html')
          || url.pathname.endsWith('.js')
          || url.pathname.endsWith('.mjs')
          || url.pathname.endsWith('.css');

     if (isCodeOrDoc) {
          // Network-first guarantees fresh ES modules online and clean offline fallback for visited scenes
          event.respondWith(
               fetch(req)
                    .then(res => {
                         if (res && res.ok) {
                              const copy = res.clone();
                              const key = cleanCacheKey(req);
                              caches.open(CACHE_NAME).then(c => c.put(key, copy)).catch(() => {});
                         }
                         return res;
                    })
                    .catch(async () => {
                         const cached = await caches.match(cleanCacheKey(req));
                         if (cached) return cached;
                         if (req.mode === 'navigate') {
                              const home = await caches.match('./index.html');
                              if (home) return home;
                              return new Response(
                                   '<!doctype html><meta charset="utf-8"><title>Offline — Nocturne Herbarium</title><body style="background:#06060b;color:#eee;font-family:system-ui;display:grid;place-items:center;height:100vh;text-align:center"><div><h1>Offline</h1><p>Open any previously visited botanical scene, or reconnect to load new species.</p></div></body>',
                                   { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                              );
                         }
                         return new Response('Offline', { status: 503 });
                    })
          );
          return;
     }

     // Stale-while-revalidate for static images, icons, and webmanifest
     event.respondWith(
          caches.match(cleanCacheKey(req)).then(cached => {
               const fetched = fetch(req).then(res => {
                    if (res && res.ok) {
                         const copy = res.clone();
                         caches.open(CACHE_NAME).then(c => c.put(cleanCacheKey(req), copy)).catch(() => {});
                    }
                    return res;
               }).catch(() => cached);
               return cached || fetched;
          })
     );
});
