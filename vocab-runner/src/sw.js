// Service Worker: hält die App für den Offline-Betrieb bereit (wird beim Bauen mit der Dateiliste befüllt).
// Seiten: erst Netz (damit Updates sofort ankommen), sonst gespeicherte Fassung. Dateien: erst Speicher.
// Die Texterkennung (ocr/…) verwaltet ihre Modelle selbst und wird hier nicht angefasst.
const VERSION = '__SW_VERSION__';
const FILES = __SW_FILES__;
const CACHE = `vocab-runner-${VERSION}`;
const SCOPE = new URL('./', self.location.href).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new URL(f, self.location.href).href)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vocab-runner-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (url.pathname.startsWith(`${SCOPE}ocr/`)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) void caches.open(CACHE).then((c) => c.put(new URL('./', self.location.href).href, copy));
          return res;
        })
        .catch(() => caches.match(new URL('./', self.location.href).href).then((r) => r || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
