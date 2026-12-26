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

/** Läuft vor jeder Seite. */
export const pageHelpers = () => {
  // Das Licht folgt der Uhr. Damit jede Prüfung dasselbe sieht, ist es hier immer Nachmittag (außer window.__hour sagt anderes).
  Date.prototype.getHours = () => window.__hour ?? 14;
  // Ebenso der Winter: hier immer Juni (außer window.__month sagt anderes)
  Date.prototype.getMonth = () => window.__month ?? 5;
  /**
   * __draw(false) lässt die Engine rechnen, ohne zu zeichnen. Prüfungen, die nur Positionen brauchen, sind damit um
   * ein Vielfaches schneller (gezeichnet wird in der Testumgebung in Software).
   */
  window.__draw = (on) => (window.__engine.stage.draw = on);
  /**
   * Das gerade gezeichnete Bild auswerten (im selben Takt aufrufen): plain = Anteil der häufigsten Farbe
   * (1 = einfarbig), light = mittlere Helligkeit 0–1.
   */
  window.__look = () => {
    const gl = window.__engine.renderer.getContext();
    const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const bins = new Uint32Array(4096);
    let n = 0;
    let light = 0;
    for (let k = 0; k < px.length; k += 16) {
      bins[((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4)]++;
      light += 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2];
      n++;
    }
    return { plain: Math.max(...bins) / n, light: light / n / 255 };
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
    // Dazu, worauf gewartet wurde und wo im Test
    const text = String(err.stack || err);
    const more = [text.match(/waiting for [^\n]+|[^\n]*intercepts pointer events/)?.[0], text.match(/teile\/\w+\.mjs:\d+/)?.[0]].filter(Boolean).join(' · ');
    console.log(`  ✗ ${name}\n      ${String(err.message || err).split('\n')[0]}${more ? `\n      ${more}` : ''}`);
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
  throw new Error(`${typeof msg === 'function' ? await msg() : msg} (nach ${ms / 1000} s)`);
}
/**
 * So lange darf eine Bewegung der Figur höchstens brauchen (ms). Unter Last vergeht hier nur ein Viertel der Spielzeit,
 * ein Sprung dauert dann drei Sekunden. Wie schnell Eingaben wirken, prüft der Teil „steuerung“ im Takt des Spiels.
 */
export const MOVE = 12000;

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

/**
 * Antworten der Reihe nach quer durch die Beispielliste statt zufällig: Wie früh ein Wort lesbar ist, hängt von seiner
 * Länge ab. Mit zufälligen Wörtern fiele die Messung bei einer Handvoll Tore jedes Mal anders aus.
 */
export const steadyWords = (page) =>
  page.evaluate(async () => {
    const list = await new Promise((ok, no) => {
      const r = indexedDB.open('vocab-runner');
      r.onerror = () => no(r.error);
      r.onsuccess = () => (r.result.transaction('kv').objectStore('kv').get('list:sample-en-de').onsuccess = (ev) => ok(ev.target.result));
    });
    const words = list.entries.map((e) => e.translation);
    const { quiz } = window.__engine.sim.opts;
    const next = quiz.next.bind(quiz);
    let n = 0;
    window.__fromStart = () => (n = 0);
    quiz.next = () => {
      const q = next();
      if (!q) return q;
      const answers = [0, 16, 32].map((k) => words[(7 * n + k) % words.length]);
      return { ...q, answers, correctIndex: n++ % 3 };
    };
  });

/**
 * Prüft, wie früh jedes Tor lesbar ist (t8) und groß dasteht (t11), in Sekunden vorher. Das hängt vom Platz ab: In Tunnel
 * und Bahnhof dürfen die Tafeln in der Ferne kaum wachsen, auf der Brücke etwas, im Freien am meisten (World.signRoom).
 * Darum gilt für jedes Tor die Grenze seiner Stelle. Die Grenzen liegen knapp unter dem kleinsten Wert aus je zwölf
 * Strecken. limits: [im Freien, Brücke, Tunnel und Bahnhof], je [t8, t11].
 */
export function readable(gates, limits) {
  const places = [['im Freien', 1.6, 9], ['Brücke', 1.4, 1.6], ['Tunnel und Bahnhof', 1.1, 1.4]];
  assert(gates.every((g) => g.room >= 1.1), 'Tor ohne Platzangabe');
  const parts = [];
  for (const [i, [place, from, to]] of places.entries()) {
    const here = gates.filter((g) => g.room >= from && g.room < to);
    if (!here.length) continue;
    const [t8, t11] = ['t8', 't11'].map((k) => Math.min(...here.map((g) => g[k])));
    parts.push(`${place} ${t8.toFixed(2)} s (groß ${t11.toFixed(2)} s)`);
    assert(t8 >= limits[i][0] && t11 >= limits[i][1], `zu spät lesbar – ${parts.at(-1)}`);
  }
  return parts.join(', ');
}

/** Überlegungszeit in den Einstellungen wählen („7 Sekunden“, „12 Sekunden“, „Aus“), danach steht der Startbildschirm bereit. */
export async function thinkTime(page, base, label) {
  await page.goto(`${base}#/einstellungen`);
  const b = page.getByRole('group', { name: 'Überlegungszeit' }).getByRole('button', { name: label, exact: true });
  await b.click();
  assert((await b.getAttribute('aria-pressed')) === 'true', `Überlegungszeit „${label}“ nicht gewählt`);
  await page.goto(`${base}#/`);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
}

/** Laufende Runde über das Pausenmenü beenden und zurück zum Start. */
export async function leave(page) {
  await page.evaluate(() => {
    window.__draw(true);
    window.__engine.autopilot = null;
    window.__engine.setActive(true);
    window.__engine.pause();
  });
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 10000 });
}

/** Wie eine ungeduldige Person: tippt weiter, sobald die Figur vor den Toren stehen bleibt. */
export const hurry = (page) => page.evaluate(() => void (window.__hurry ??= setInterval(() => window.__engine.sim.hold && window.__engine.tap(), 60)));

/** Straßenbahn in die eigene Spur stellen – erst auf freier Strecke, denn vor den Toren steht im Spiel nie ein Hindernis. */
export const wall = (page, ahead = 16) =>
  page.evaluate(async (ahead) => {
    clearInterval(window.__free);
    const { sim } = window.__engine;
    const clear = () => sim.state === 'running' && !sim.hold && !sim.plan.gates.some((g) => g.s > sim.P - 2 && g.s < sim.P + ahead + 30);
    for (const end = performance.now() + 40000; !clear(); ) {
      if (performance.now() > end) throw new Error('keine freie Strecke');
      await new Promise((ok) => setTimeout(ok, 30));
    }
    sim.spawner.obstacles.push({ id: 2e6 + Math.random(), kind: 'tram', lane: sim.runner.lane, s: sim.P + ahead, len: 10.6, k: 0, variant: 0, hit: false });
  }, ahead);

/** Power-up direkt vor die Figur legen (von selbst kommen sie nur alle 240–420 m). */
export const drop = (page, kind, ahead = 9) =>
  page.evaluate(
    ([k, d]) => {
      const { sim } = window.__engine;
      sim.spawner.powerups.push({ id: 1e6 + Math.floor(Math.random() * 1e6), kind: k, s: sim.P + d, lane: sim.runner.lane, y: 1.15, taken: false });
    },
    [kind, ahead],
  );

/**
 * Durch n Tunnel laufen und rund um die Öffnungen jedes Bild ansehen: höchster Anteil einer einzelnen Farbe und größter
 * Helligkeitssprung von Bild zu Bild (Hinein und Hinaus sollen weich sein, nie blinken).
 */
export const throughTunnels = (page, n, ratio) =>
  page.evaluate(
    ([n, ratio]) => {
      const e = window.__engine;
      e.setActive(false);
      e.autopilot = 'correct';
      e.renderer.setPixelRatio(ratio);
      e.resize();
      // gleich hinter die schon gebaute Strecke; dahinter Stadt oder Park
      const q = e.world.seq.queue;
      q.length = 0;
      for (let k = 0; k < n; k++) {
        q.push({ kind: 'tunnelIn', zone: 'tunnel' });
        for (let i = 0; i < 3 + k * 2; i++) q.push({ kind: 'tunnel', zone: 'tunnel' });
        q.push({ kind: 'tunnelOut', zone: 'tunnel' });
        for (let i = 0; i < 3; i++) q.push({ kind: k === 1 ? 'park' : 'city', zone: k === 1 ? 'park' : 'city' });
      }
      const out = { frames: 0, exits: 0, plain: 0, step: 0, at: '', moods: [] };
      let inside = false;
      let after = 0;
      let last = null;
      let wave = -1;
      for (let i = 0; i < 9000 && (out.exits < n || after > 0); i++) {
        e.sim.spawner.obstacles.length = 0;
        // mitten im Tunnel jedes fünfte Bild ansehen, draußen nur rechnen
        const s0 = -e.rig.cam.position.z;
        const here = e.world.isTunnel(s0);
        const edge = after > 0 || e.world.isTunnel(s0 + (here ? 40 : 15)) !== here || e.world.isTunnel(s0 - 15) !== here;
        const look = edge || (here && i % 5 === 0);
        // kurz vor jeder Ausfahrt die stärkste Lichtwelle (große Combo): Auch sie darf nicht aufblitzen
        if (here && edge && wave < out.exits && !e.world.isTunnel(s0 + 40) && last !== null) {
          wave = out.exits;
          e.sendPulse(1, 0.62, 0.2, 2.6);
          out.waves = (out.waves ?? 0) + 1;
        }
        window.__draw(look);
        e.frame(1 / 60);
        const camS = -e.rig.cam.position.z;
        if (!Number.isFinite(e.world.tunnelFactor(camS))) throw new Error('Helligkeit im Tunnel ist keine Zahl');
        const now = e.world.isTunnel(camS);
        if (inside && !now) {
          out.exits++;
          out.moods.push(e.stage.moodIndex);
          after = 60;
        }
        inside = now;
        if (!now && after > 0) after--;
        if (!look) {
          last = null;
          continue;
        }
        out.frames++;
        const { plain, light } = window.__look();
        out.plain = Math.max(out.plain, plain);
        if (edge && last !== null && Math.abs(light - last) > out.step) {
          out.step = Math.abs(light - last);
          out.at = `${Math.round(camS)} m, ${light > last ? 'heller' : 'dunkler'}, Ausfahrten bis dahin: ${out.exits}`;
        }
        last = edge ? light : null;
      }
      window.__draw(true);
      return out;
    },
    [n, ratio],
  );

/** Wartet, bis die App ohne Netz starten kann. Scheitert die Einrichtung, sagt der Test das, statt endlos zu warten. */
export async function offlineReady(page) {
  const ok = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((done) => setTimeout(done, 60000, false))]));
  assert(ok, 'Der Service Worker wird nicht fertig – fehlt eine Datei aus seiner Liste?');
}

/** Liefert dist/ aus. In server.replace (Pfad → Inhalt) lassen sich einzelne Dateien austauschen, server.hang und server.fail stören die Seite selbst. */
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
    // Störungen nachstellen: Der Server antwortet auf die Seite gar nicht oder mit einem Fehler
    if (server.hang && path === SUB) return;
    if (server.fail && path === SUB) {
      res.writeHead(503);
      return res.end('gerade nicht');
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

/** Uhr der Seite vorstellen: laufen(ms) wirkt auf Date.now() und bleibt über Neuladen erhalten. */
export const shiftableClock = () => {
  const real = Date.now.bind(Date);
  Date.now = () => real() + Number(localStorage.getItem('__skip') ?? 0);
};
export const skip = (page, ms) => page.evaluate((ms) => localStorage.setItem('__skip', String(Number(localStorage.getItem('__skip') ?? 0) + ms)), ms);

/** Eintrag im Speicher der App lesen oder schreiben (undefined: löschen). */
export const stored = (page, key) =>
  page.evaluate(
    (key) =>
      new Promise((ok, no) => {
        const r = indexedDB.open('vocab-runner');
        r.onerror = () => no(r.error);
        r.onsuccess = () => (r.result.transaction('kv').objectStore('kv').get(key).onsuccess = (ev) => (r.result.close(), ok(ev.target.result)));
      }),
    key,
  );
export const putStored = (page, key, value) =>
  page.evaluate(
    ([key, value]) =>
      new Promise((ok, no) => {
        const r = indexedDB.open('vocab-runner');
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
          const t = r.result.transaction('kv', 'readwrite');
          if (value === undefined) t.objectStore('kv').delete(key);
          else t.objectStore('kv').put(value, key);
          t.oncomplete = () => (r.result.close(), ok());
        };
      }),
    [key, value],
  );

/** Eintrag ändern, während die App nicht läuft: Sonst schreibt sie beim Verlassen vielleicht ihren eigenen Stand darüber. */
export async function changeStored(page, base, key, change) {
  await page.goto(`${base}manifest.webmanifest`);
  await putStored(page, key, change(await stored(page, key)));
}

/** Anfragen an fremde Adressen sammeln: Die App soll ohne sie auskommen. */
export function watchHosts(page, problems) {
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1') problems.push(`Anfrage nach außen: ${r.url()}`);
  });
}

/** Runde ohne Zeichnen im festen Takt spielen (sekunden Spielzeit). free: ohne Hindernisse geradeaus statt mit Autopilot. */
export const playFast = (page, seconds, { free = false } = {}) =>
  page.evaluate(
    ([seconds, free]) => {
      const e = window.__engine;
      e.setActive(false);
      window.__draw(false);
      e.autopilot = free ? null : 'correct';
      const track = [];
      for (let i = 0; i < seconds * 60 && e.sim.state === 'running'; i++) {
        if (free) e.sim.spawner.obstacles.length = 0;
        if (e.sim.hold) e.tap();
        e.frame(1 / 60);
        const d = e.debugInfo();
        track.push({ t: e.sim.raceT, P: d.P, x: d.x, lane: d.lane, lives: d.lives, ghost: d.ghost });
      }
      window.__draw(true);
      e.autopilot = null;
      return track;
    },
    [seconds, free],
  );

/** Laufende Runde über das Pausenmenü beenden, die Auswertung bleibt offen. */
export async function endRun(page) {
  await page.evaluate(() => {
    window.__engine.setActive(true);
    window.__engine.pause();
  });
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await page.locator('.summary-sheet').waitFor();
}

/** Abgeschnittener Text (innerhalb von within) und zu breite Seiten im aktuellen Bild */
export const cutText = (page, within = 'body') =>
  page.evaluate((within) => {
    const text = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const cut = (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 3;
    const list = [...document.querySelectorAll(`${within} *`)].filter((el) => el.offsetParent && !el.closest('.sr-only') && text(el) && getComputedStyle(el).display !== 'inline' && getComputedStyle(el).overflow !== 'visible' && cut(el));
    return { cut: list.map((el) => el.textContent.trim().slice(0, 50)), wide: Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.screen, .sheet')].map((el) => el.scrollWidth - el.clientWidth)) };
  }, within);
/** Aktuelle Ansicht auf dem kleinsten Handy, einem üblichen und quer: Steht alles vollständig da? */
export async function fits(page, name, within) {
  const was = page.viewportSize();
  for (const [width, height] of [[320, 568], [375, 667], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await sleep(250);
    const r = await cutText(page, within);
    assert(!r.cut.length && r.wide <= 0, `${name} bei ${width}×${height}: ${r.cut.join(', ') || `${r.wide} px zu breit`}`);
  }
  await page.setViewportSize(was);
  await sleep(250);
}
