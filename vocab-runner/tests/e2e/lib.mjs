// Gemeinsame Hilfen der Browser-Tests: Server unter einem Unterpfad, Prüfungen, Eingaben, Testbild.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const DIST = join(ROOT, 'dist');
export const OUT = join(ROOT, 'test-results', 'e2e');
export const SUB = '/pult/vocab-runner/';
export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.gz': 'application/gzip',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// ---------------------------------------------------------------- Hilfen

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Ergebnisse dieses Teils (wertet run.mjs aus). */
export const results = [];
let current = null;
/** Seite, von der bei einem Fehler ein Bild gespeichert wird. */
export const focus = (page) => (current = page);

/** Handy im Hochformat mit Touch. */
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' };

/**
 * Läuft vor jeder Seite: __draw(false) lässt die Engine rechnen, ohne zu zeichnen. Prüfungen, die nur Positionen
 * brauchen, sind damit um ein Vielfaches schneller (gezeichnet wird in der Testumgebung in Software).
 */
export const pageHelpers = () => {
  window.__draw = (on) => {
    const r = window.__engine.renderer;
    r.__render ??= r.render;
    r.render = on ? r.__render : () => {};
  };
};

export async function check(name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}${note ? `  (${note})` : ''}  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.log(`  ✗ ${name}\n      ${String(err.message || err).split('\n')[0]}`);
    if (current) await current.screenshot({ path: join(OUT, `FEHLER-${name.replace(/[^a-z0-9äöüß]+/gi, '-')}.png`) }).catch(() => {});
  }
}

export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

export async function until(fn, ms, msg) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(80);
  }
  throw new Error(`${msg} (nach ${ms / 1000} s)`);
}

export const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });
/** Bildschirmfoto einer Seite, sobald sie fertig eingeblendet ist. */
export async function shotSettled(page, name) {
  const done = () => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity);
  await page.waitForFunction(done, null, { timeout: 5000 }).catch(() => {});
  await shot(page, name);
}
export const info = (page) => page.evaluate(() => window.__engine.debugInfo());
// Für die Steuerungsprüfungen: Hindernisse vor der Figur entfernen, damit kein Zug den Spurwechsel blockiert
// (Kollisionen werden weiter unten eigens geprüft).
export const clearTrack = (page) => page.evaluate(() => void (window.__engine.sim.spawner.obstacles.length = 0));

/** Power-up direkt vor die Figur legen (von selbst kommen sie nur alle 240–420 m). */
export const drop = (page, kind, ahead = 9) =>
  page.evaluate(
    ([k, d]) => {
      const { sim } = window.__engine;
      sim.spawner.powerups.push({ id: 1e6 + Math.floor(Math.random() * 1e6), kind: k, s: sim.P + d, lane: sim.runner.lane, y: 1.15, taken: false });
    },
    [kind, ahead],
  );

/** Liefert dist/ aus. In server.replace (Pfad → Inhalt) lassen sich einzelne Dateien austauschen. */
export function serve() {
  const replace = new Map();
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === SUB.slice(0, -1)) {
      res.writeHead(301, { Location: SUB });
      return res.end();
    }
    if (!path.startsWith(SUB)) {
      res.writeHead(404);
      return res.end('nicht gefunden');
    }
    const other = replace.get(path.slice(SUB.length));
    if (other !== undefined) {
      res.writeHead(200, { 'Content-Type': MIME[extname(path)] ?? 'application/octet-stream' });
      return res.end(other);
    }
    let file = normalize(join(DIST, path.slice(SUB.length)));
    if (!file.startsWith(DIST)) {
      res.writeHead(403);
      return res.end();
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404);
      return res.end('nicht gefunden');
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream', 'Content-Length': statSync(file).size });
    createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(Object.assign(server, { replace }))));
}

/** Fehler im Browser mitschreiben (Konsole, Ausnahmen, fehlende Dateien). */
export function watch(page, problems) {
  page.on('pageerror', (e) => problems.push(`Ausnahme: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`Konsole: ${m.text().slice(0, 200)}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`));
  page.on('requestfailed', (r) => !/ERR_ABORTED|ERR_INTERNET_DISCONNECTED/.test(r.failure()?.errorText ?? '') && problems.push(`Anfrage fehlgeschlagen: ${r.url()} ${r.failure()?.errorText}`));
}

/**
 * Wischen mit dem Finger (echte Touch-Ereignisse über das DevTools-Protokoll).
 * Gibt die Seitenzeit unmittelbar vor dem Loslassen zurück – daran lässt sich prüfen, ob die Aktion schon während
 * der Bewegung ausgelöst wurde (und nicht erst beim Loslassen).
 */
export async function swipe(cdp, dx, dy, x = 195, y = 560) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }] });
    await sleep(12);
  }
  const { result } = await cdp.send('Runtime.evaluate', { expression: 'performance.now()', returnByValue: true });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return result.value;
}

/**
 * Zustand der Figur in jedem Bild mitschreiben. Sprung und Rutschen dauern nur ~0,7 s; mit Software-Grafik
 * (Testumgebung, ~15 Bilder/s) dauert schon das simulierte Wischen fast so lange – nachträgliches Abfragen
 * könnte sie verpassen. Liefert außerdem, wann (Seitenzeit) der Sprung bzw. das Rutschen begann.
 */
export const record = (page) =>
  page.evaluate(() => {
    const rec = { airAt: -1, slideAt: -1, maxY: 0 };
    window.__rec = rec;
    const tick = () => {
      if (window.__rec !== rec) return;
      const r = window.__engine.sim.runner;
      if (r.airborne && rec.airAt < 0) rec.airAt = performance.now();
      if (r.sliding && rec.slideAt < 0) rec.slideAt = performance.now();
      rec.maxY = Math.max(rec.maxY, r.y);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
export const recorded = (page) => page.evaluate(() => window.__rec);

// Testbild: gedruckte Vokabelseite (wie im Schulbuch), wird im Browser gerendert und dann „fotografiert“
export const PAGE_PAIRS = [
  ['station', 'Bahnhof'],
  ['platform', 'Bahnsteig'],
  ['journey', 'Reise'],
  ['luggage', 'Gepäck'],
  ['timetable', 'Fahrplan'],
  ['passenger', 'Fahrgast'],
  ['delay', 'Verspätung'],
  ['to change trains', 'umsteigen'],
  ['crowded', 'überfüllt'],
  ['return ticket', 'Rückfahrkarte'],
];
export const PAGE_HTML = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;background:#6b4a2f}
  .p{width:1100px;padding:90px 100px;background:#fbfaf6;font:31px 'Liberation Serif','Times New Roman',serif;color:#1d1d1d;transform:rotate(-2deg);margin:60px}
  h1{font:700 44px 'Liberation Sans',Arial,sans-serif;color:#1f5fa8;margin:0 0 40px}
  table{width:100%;border-collapse:collapse} td{padding:14px 8px;border-bottom:1.5px solid #d8d4c8}
  td:first-child{font-weight:700;width:42%} td.i{color:#666;font:24px 'DejaVu Sans',sans-serif;width:22%}
</style><div class="p" id="p"><h1>Unit 4 · Vocabulary</h1><table>${PAGE_PAIRS.map(([a, b], i) => `<tr><td>${a}</td><td class="i">${i % 3 ? '' : '[ˈ' + a.slice(0, 4) + ']'}</td><td>${b}</td></tr>`).join('')}</table></div>`;
