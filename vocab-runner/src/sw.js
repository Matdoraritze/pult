// Service Worker: hält die App für den Offline-Betrieb bereit (wird beim Bauen mit der Dateiliste befüllt).
// Seiten: erst Netz (damit Updates sofort ankommen), sonst gespeicherte Fassung. Dateien: erst Speicher.
// Spielfiguren (bis auf die erste) kommen erst dazu, wenn sie zu sehen waren – sonst lüde jeder erste Besuch drei
// Megabyte, die vielleicht nie gebraucht werden. Ebenso PDF.js und die Aufnahmen der eingebauten Stimme.
// Die Texterkennung (ocr/…) verwaltet ihre Modelle selbst und wird hier nicht angefasst.
const VERSION = '__SW_VERSION__';
const FILES = __SW_FILES__;
const LATER = __SW_LATER__;
const CACHE = `vocab-runner-${VERSION}`;
const SCOPE = new URL('./', self.location.href).pathname;
const full = (f) => new URL(f, self.location.href).href;
// Die Dateinamen enthalten Prüfsummen: Gleiche Adresse heißt gleicher Inhalt, egal welche Kopfzeilen der Server schickt
const ANY = { ignoreVary: true };
/** So lange (ms) darf die Seite aus dem Netz auf sich warten lassen, bevor die gespeicherte Fassung öffnet */
const PATIENCE = 4000;

/** Figuren und Aufnahmen aus dem Vorrat der vorigen Fassung übernehmen (nur unveränderte Dateien, der Name enthält ihre Prüfsumme). */
async function carryOver(to) {
  const wanted = new Set(LATER.map(full));
  for (const name of await caches.keys()) {
    if (!name.startsWith('vocab-runner-') || name === CACHE) continue;
    const from = await caches.open(name);
    for (const req of await from.keys()) if (wanted.has(req.url)) await to.put(req, await from.match(req, ANY));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES.map(full));
      await carryOver(cache).catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

// Die Seite meldet, welche Figuren zu sehen waren
self.addEventListener('message', (event) => {
  const keep = event.data?.keep;
  if (!Array.isArray(keep)) return;
  const known = new Set([...FILES, ...LATER].map(full));
  const start = full('start/'); // Bilder der Startwelt: nur Ort und Figur, die gerade gewählt sind
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(keep.filter((u) => known.has(u) || String(u).startsWith(start)).map(async (u) => (await c.match(u, ANY)) || c.add(u).catch(() => {})))),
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
    const page = new URL('./', self.location.href).href;
    const saved = () => caches.match(page, ANY);
    const net = fetch(req).then(async (res) => {
      if (res.ok) {
        const copy = res.clone();
        void caches.open(CACHE).then((c) => c.put(page, copy));
      }
      // Störung beim Anbieter: lieber die gespeicherte Fassung als eine Fehlerseite
      return res.status >= 500 ? (await saved()) || res : res;
    });
    // Zähes Netz (volles WLAN, Funkloch): nicht bis zum Zeitlimit des Browsers warten. Kommt die neue Fassung doch noch,
    // liegt sie für das nächste Mal bereit.
    const slow = new Promise((ok) => setTimeout(ok, PATIENCE)).then(saved).then((r) => r || net);
    event.waitUntil(net.catch(() => {}));
    event.respondWith(Promise.race([net, slow]).catch(() => saved().then((r) => r || Response.error())));
    return;
  }

  event.respondWith(
    caches.match(req, ANY).then(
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
