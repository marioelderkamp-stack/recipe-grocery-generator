// Keeps a copy of the app on the phone, so that it also opens in a shop without reception. What's in it is
// up to state/cache.js; this is only about the app itself.
//
// vite.config.js puts two constants in front of this file: PAGE, the contents of index.html, and FILES, the
// scripts, styles and fonts that page needs. Their names change along with their contents.

/* global PAGE, FILES */

const CACHE = "kookplan";
const NEWEST_WITHIN_MS = 2_000;

self.addEventListener("install", (event) => {
  event.waitUntil(keepFiles().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(removeOldFiles().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.mode === "navigate") event.respondWith(openPage(request));
  else if (origin === self.location.origin && FILES.includes(pathname)) event.respondWith(openFile(request, pathname));
  // Anything else, such as the database, isn't ours to deal with.
});

async function keepFiles() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES);
}

async function removeOldFiles() {
  const cache = await caches.open(CACHE);
  const kept = await cache.keys();
  await Promise.all(kept.filter(({ url }) => !FILES.includes(new URL(url).pathname)).map((file) => cache.delete(file)));
}

// The newest version of the app, unless that takes too long; then the one on the phone.
async function openPage(request) {
  const tooLate = new Promise((_, reject) => { setTimeout(reject, NEWEST_WITHIN_MS); });
  try {
    const response = await Promise.race([fetch(request), tooLate]);
    if (response.status < 500) return response;
  } catch {
    // No connection, or a bad one.
  }
  return new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function openFile(request, pathname) {
  const kept = await caches.match(pathname, { cacheName: CACHE, ignoreVary: true });
  return kept ?? fetch(request);
}
