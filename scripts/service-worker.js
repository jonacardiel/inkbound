/* global self, caches, CACHE, URLS, INDEX */
// The web app's service worker: caches the whole app for offline use.
// prepare-web.ts writes dist/sw.js as this file with CACHE (name of this
// version's cache), URLS (every built file) and INDEX (the app page) on top.

// Files with a content hash in their name never change, so a new version can
// reuse them from the previous cache instead of downloading them again.
const HASHED = /[.-][0-9a-f]{20,}\.\w+$/;
// Code and the app shell must all arrive for offline use; art is best-effort
// and is cached the first time it's shown.
const isArt = (url) => url.includes('/assets/art/');

async function precache() {
  const cache = await caches.open(CACHE);
  const previous = (await caches.keys()).filter((k) => k.startsWith('inkbound-') && k !== CACHE);
  const results = await Promise.allSettled(
    URLS.map(async (url) => {
      if (await cache.match(url)) return;
      if (HASHED.test(url)) {
        for (const name of previous) {
          const hit = await (await caches.open(name)).match(url);
          if (hit) return cache.put(url, hit);
        }
      }
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) throw new Error(url);
      await cache.put(url, response);
    }),
  );
  const missing = URLS.filter((url, i) => results[i].status === 'rejected' && !isArt(url));
  if (missing.length) throw new Error('Offline copy incomplete: ' + missing.join(', '));
}

self.addEventListener('install', (event) => {
  // The first install takes over right away; a later version waits until the
  // player chooses "Reload now" (or next opens the app).
  event.waitUntil(precache().then(() => (self.registration.active ? undefined : self.skipWaiting())));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('inkbound-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  // App pages (e.g. /character/abc) all load the same single-page app. The
  // saved copy comes first: it always matches the saved code, even on a bad
  // connection. New versions arrive through the install step above.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match(INDEX))
        .then((hit) => hit || fetch(request)),
    );
    return;
  }
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          // Anything missed during install (e.g. art on a flaky connection) is kept once fetched.
          if (response.ok && new URL(request.url).origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
