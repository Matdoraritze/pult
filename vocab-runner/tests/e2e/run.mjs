// Ende-zu-Ende-Test im echten Browser (Chromium über Playwright).
//
//   npm run build && npm run test:e2e          (einmalig vorher: npx playwright install chromium)
//
// Liefert dist/ unter einem Unterpfad aus – wie GitHub Pages (/<repo>/vocab-runner/) – und spielt die App durch:
// Startseite, Spurwechsel/Springen/Rutschen per Tastatur und Wischen, Fragen im eingestellten Abstand, Tore richtig
// und falsch, Punkte und Münzen, Kollision, Pause, Auswertung, Vokabeln anlegen/ändern/löschen, Foto-Import mit
// echter Texterkennung, Speicherung nach dem Neuladen, Start ohne Netz, Desktop- und Dunkelansicht.
// Bildschirmfotos landen in test-results/e2e/.
import { createReadStream, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'test-results', 'e2e');
const SUB = '/pult/vocab-runner/';
const HEADED = process.argv.includes('--headed');
const MIME = {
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

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ fehlt – bitte zuerst „npm run build“ ausführen.');
  process.exit(1);
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- Hilfen

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let current = null; // Seite für Fehlerbilder

async function check(name, fn) {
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function until(fn, ms, msg) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(80);
  }
  throw new Error(`${msg} (nach ${ms / 1000} s)`);
}

const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });
const info = (page) => page.evaluate(() => window.__engine.debugInfo());
// Für die Steuerungsprüfungen: Hindernisse vor der Figur entfernen, damit kein Zug den Spurwechsel blockiert
// (Kollisionen werden weiter unten eigens geprüft).
const clearTrack = (page) => page.evaluate(() => void (window.__engine.sim.spawner.obstacles.length = 0));

function serve() {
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
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

/** Fehler im Browser mitschreiben (Konsole, Ausnahmen, fehlende Dateien). */
function watch(page, problems) {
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
async function swipe(cdp, dx, dy, x = 195, y = 560) {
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
const record = (page) =>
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
const recorded = (page) => page.evaluate(() => window.__rec);

// Testbild: gedruckte Vokabelseite (wie im Schulbuch), wird im Browser gerendert und dann „fotografiert“
const PAGE_PAIRS = [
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
const PAGE_HTML = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;background:#6b4a2f}
  .p{width:1100px;padding:90px 100px;background:#fbfaf6;font:31px 'Liberation Serif','Times New Roman',serif;color:#1d1d1d;transform:rotate(-2deg);margin:60px}
  h1{font:700 44px 'Liberation Sans',Arial,sans-serif;color:#1f5fa8;margin:0 0 40px}
  table{width:100%;border-collapse:collapse} td{padding:14px 8px;border-bottom:1.5px solid #d8d4c8}
  td:first-child{font-weight:700;width:42%} td.i{color:#666;font:24px 'DejaVu Sans',sans-serif;width:22%}
</style><div class="p" id="p"><h1>Unit 4 · Vocabulary</h1><table>${PAGE_PAIRS.map(([a, b], i) => `<tr><td>${a}</td><td class="i">${i % 3 ? '' : '[ˈ' + a.slice(0, 4) + ']'}</td><td>${b}</td></tr>`).join('')}</table></div>`;

// ---------------------------------------------------------------- Ablauf

const server = await serve();
const BASE = `http://127.0.0.1:${server.address().port}${SUB}`;
const browser = await chromium.launch({
  headless: !HEADED,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
console.log(`Vocab Runner E2E – ${BASE}\n`);

// ======================= Smartphone (Hochformat, Touch)
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' });
const page = await phone.newPage();
current = page;
const problems = [];
watch(page, problems);
const cdp = await phone.newCDPSession(page);

console.log('Smartphone');
await check('Startseite lädt unter Unterpfad', async () => {
  await page.goto(BASE);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  assert(/Vocab Runner/.test(await page.title()), 'Seitentitel fehlt');
  assert(await page.getByText('Englisch – Starter').count(), 'Beispielliste fehlt');
  await shot(page, '01-start');
});

await check('Runde startet', async () => {
  await page.click('.play-btn');
  await page.waitForSelector('.hud', { timeout: 10000 });
  await until(async () => (await info(page)).mode === 'run', 8000, 'Spiel läuft nicht');
  await sleep(600);
  await shot(page, '02-lauf');
});

await check('Eingaben wirken sofort (im selben Takt)', async () => {
  const r = await page.evaluate(() => {
    const e = window.__engine;
    const before = e.sim.runner.lane;
    const key = before > 0 ? 'ArrowLeft' : 'ArrowRight';
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    return { before, after: e.sim.runner.lane };
  });
  assert(r.after !== r.before, `Spur unverändert (${r.before})`);
});

await check('Spurwechsel mit Pfeiltasten', async () => {
  await sleep(350);
  const toLane = async (lane) => {
    for (let i = 0; i < 3 && (await info(page)).lane !== lane; i++) {
      await page.keyboard.press((await info(page)).lane > lane ? 'ArrowLeft' : 'ArrowRight');
      await sleep(260);
    }
    assert((await info(page)).lane === lane, `Spur ${lane} nicht erreicht`);
  };
  await clearTrack(page);
  await toLane(1);
  await toLane(0);
  await toLane(2);
  await toLane(1);
});

await check('Springen und Rutschen mit Pfeiltasten', async () => {
  await clearTrack(page);
  await record(page);
  await page.keyboard.press('ArrowUp');
  const top = await until(async () => {
    const r = await recorded(page);
    return r.airAt > 0 && r.maxY > 0.4 && r;
  }, 1200, 'kein Sprung');
  await until(async () => !(await info(page)).airborne, 2500, 'keine Landung');
  await record(page);
  await page.keyboard.press('ArrowDown');
  await until(async () => (await recorded(page)).slideAt > 0, 1200, 'kein Rutschen');
  return `Sprunghöhe ≥ ${top.maxY.toFixed(2)} m`;
});

await check('Wischen: links, rechts, hoch, runter', async () => {
  await sleep(700);
  await clearTrack(page);
  let lane = (await info(page)).lane;
  const dir = lane === 0 ? 1 : -1;
  await swipe(cdp, 110 * dir, 0);
  await until(async () => (await info(page)).lane === lane + dir, 1200, 'Wischen zur Seite wirkt nicht');
  lane += dir;
  await sleep(300);
  await swipe(cdp, -110 * dir, 0);
  await until(async () => (await info(page)).lane === lane - dir, 1200, 'Wischen zurück wirkt nicht');
  await sleep(300);
  await record(page);
  const upEnd = await swipe(cdp, 0, -120);
  const up = await until(async () => {
    const r = await recorded(page);
    return r.airAt > 0 && r;
  }, 1200, 'Wischen nach oben springt nicht');
  assert(up.airAt < upEnd, 'Sprung erst beim Loslassen statt während des Wischens');
  await until(async () => !(await info(page)).airborne, 2500, 'keine Landung');
  await record(page);
  const downEnd = await swipe(cdp, 0, 120);
  const down = await until(async () => {
    const r = await recorded(page);
    return r.slideAt > 0 && r;
  }, 1200, 'Wischen nach unten rutscht nicht');
  assert(down.slideAt < downEnd, 'Rutschen erst beim Loslassen statt während des Wischens');
  return 'Sprung und Rutschen schon während der Bewegung';
});

const askedAt = new Map(); // Tor (Position) → Spielzeit, zu der die Frage erschien
await check('Fragen mit drei Toren: richtig und falsch', async () => {
  // Testpilot: weicht Hindernissen aus, läuft abwechselnd durch das richtige und ein falsches Tor
  await page.evaluate(() => (window.__engine.autopilot = 'alternate'));
  const start = await info(page);
  const seen = new Set();
  let shots = 0;
  await until(async () => {
    const d = await info(page);
    for (const g of d.gates) if (g.state !== 'planned' && g.state !== 'armed' && !askedAt.has(g.s)) askedAt.set(g.s, d.clock);
    if (shots === 0 && askedAt.size >= 2 && (await page.locator('.q-prompt').count())) {
      await sleep(1500);
      await shot(page, '03-frage-und-tore');
      shots++;
    }
    const res = await page.locator('.q-result').first().textContent({ timeout: 50 }).catch(() => null);
    if (res && /Richtig/.test(res)) seen.add('richtig');
    if (res && /Nicht ganz/.test(res) && (await page.locator('.q-chosen').count()) && (await page.locator('.q-answer').count())) {
      if (!seen.has('falsch')) await shot(page, '04-falsch-lernmoment');
      seen.add('falsch');
    }
    return d.correct - start.correct >= 2 && d.wrong - start.wrong >= 2 && seen.size === 2;
  }, 150000, 'nicht genug beantwortete Tore');
  const d = await info(page);
  assert(d.score > start.score + 300, `zu wenig Punkte (${d.score})`);
  assert(d.coins > start.coins, `keine Münzen eingesammelt (${d.coins})`);
  return `${d.correct} richtig, ${d.wrong} falsch, ${Math.round(d.score)} Punkte, ${d.coins} Münzen`;
});

await check('Frage etwa alle 10 Sekunden (Standard)', async () => {
  const t = [...askedAt.values()].sort((a, b) => a - b);
  assert(t.length >= 3, `nur ${t.length} Fragen gesehen`);
  const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  const med = gaps[Math.floor(gaps.length / 2)];
  assert(med > 8.5 && med < 12.5, `Abstand ${med.toFixed(1)} s`);
  return `Median ${med.toFixed(1)} s aus ${gaps.length} Abständen`;
});

await check('Pause und weiter', async () => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Weiter' }).waitFor({ timeout: 3000 });
  const p0 = (await info(page)).P;
  await sleep(600);
  assert((await info(page)).P === p0, 'läuft in der Pause weiter');
  await shot(page, '05-pause');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await until(async () => (await info(page)).P > p0 + 1, 3000, 'läuft nach der Pause nicht weiter');
});

await check('Kollision kostet ein Leben', async () => {
  await page.evaluate(() => (window.__engine.autopilot = null));
  const lives = (await info(page)).lives;
  await until(async () => (await info(page)).lives < lives, 90000, 'keine Kollision');
});

let runScore = 0;
await check('Runde beenden und Auswertung', async () => {
  await page.evaluate(() => (window.__engine.autopilot = 'correct'));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Runde beenden' }).click();
  await page.waitForSelector('.summary-sheet', { timeout: 5000 });
  await sleep(500);
  await shot(page, '06-auswertung');
  runScore = Number((await page.locator('.summary-score').textContent()).replace(/\D/g, ''));
  assert(runScore > 0, 'keine Punkte in der Auswertung');
  assert((await page.locator('.answer-list li').count()) >= 4, 'Antwortliste unvollständig');
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.waitForSelector('.play-btn', { timeout: 5000 });
  const rec = await page.locator('.pill-stat').first().textContent();
  assert(rec.replace(/\D/g, '') === String(runScore), `Rekord ${rec} ≠ ${runScore}`);
  return `${runScore} Punkte`;
});

// ----- Vokabeln
const count = async () => Number((await page.locator('.subtitle').first().textContent()).match(/(\d+)\s+Vokabel/)?.[1] ?? NaN);

await check('Vokabel eintippen', async () => {
  await page.getByRole('button', { name: /Vokabeln/ }).first().click();
  await page.getByText('Englisch – Starter', { exact: true }).click();
  await page.waitForSelector('text=Eintippen');
  const n = await count();
  await page.getByRole('button', { name: 'Eintippen' }).click();
  await page.fill('#mn-term', 'lighthouse');
  await page.press('#mn-term', 'Enter');
  await page.keyboard.type('Leuchtturm');
  await page.keyboard.press('Enter');
  await page.getByText('„lighthouse“ hinzugefügt').waitFor({ timeout: 3000 });
  await page.getByRole('button', { name: 'Mehrere auf einmal' }).click();
  await page.fill('#mn-text', 'harbour – Hafen\nto sail = segeln\nwave: Welle');
  await page.getByRole('button', { name: '3 Vokabeln hinzufügen' }).click();
  await until(async () => (await count()) === n + 4, 3000, `Anzahl stimmt nicht (${await count()})`);
  return `${n} → ${n + 4}`;
});

await check('Vokabel bearbeiten, löschen, widerrufen', async () => {
  await page.fill('input[placeholder="Suchen"]', 'lighthouse');
  await page.getByText('lighthouse', { exact: true }).click();
  await page.fill('#ed-tr', 'der Leuchtturm');
  await page.getByRole('button', { name: 'Sichern' }).click();
  await page.getByText('der Leuchtturm', { exact: true }).waitFor({ timeout: 3000 });
  const n = await count();
  await page.getByText('lighthouse', { exact: true }).click();
  await page.getByRole('button', { name: 'Löschen' }).click();
  await until(async () => (await count()) === n - 1, 3000, 'nicht gelöscht');
  await page.getByRole('button', { name: 'Widerrufen' }).click();
  await until(async () => (await count()) === n, 3000, 'nicht wiederhergestellt');
  await page.fill('input[placeholder="Suchen"]', '');
});

await check('Foto-Import mit echter Texterkennung', async () => {
  const cam = await phone.newPage();
  await cam.setViewportSize({ width: 1300, height: 1100 });
  await cam.setContent(PAGE_HTML);
  const png = await cam.screenshot({ type: 'png' });
  await cam.close();
  const n = await count();
  await page.locator('input[type=file]:not([capture])').first().setInputFiles({ name: 'vokabelseite.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Text erkennen' }).waitFor({ timeout: 30000 });
  // Ecke mit dem Finger verschieben: oben links ein Stück nach außen (mehr Rand schadet der Erkennung nicht)
  const outline = () => page.getAttribute('.crop-stage svg > polygon', 'points');
  const before = await outline();
  const hb = await page.locator('.crop-stage circle.crop-handle').first().boundingBox();
  const [hx, hy] = [hb.x + hb.width / 2, hb.y + hb.height / 2];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: hx, y: hy }] });
  for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: hx - 2 * i, y: hy - 2 * i }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(async () => (await outline()) !== before, 2000, 'Ecke lässt sich nicht verschieben');
  await shot(page, '07-foto-zuschneiden');
  await page.getByRole('button', { name: 'Text erkennen' }).click();
  await page.waitForSelector('.review-list', { timeout: 180000 });
  await shot(page, '08-foto-pruefen');
  const rows = await page.$$eval('.review-row', (rs) => rs.map((r) => [...r.querySelectorAll('input')].map((i) => i.value)));
  const hits = PAGE_PAIRS.filter(([a, b]) => rows.some(([t, tr]) => t === a && tr === b)).length;
  assert(hits >= PAGE_PAIRS.length - 1, `nur ${hits}/${PAGE_PAIRS.length} richtig erkannt: ${JSON.stringify(rows)}`);
  await page.getByRole('button', { name: /übernehmen/ }).click();
  // station, platform, journey stehen schon in der Beispielliste und werden nicht doppelt angelegt
  await until(async () => (await count()) >= n + PAGE_PAIRS.length - 4, 5000, `nicht übernommen (${n} → ${await count()})`);
  return `Ecke verschoben, ${hits}/${PAGE_PAIRS.length} exakt, ${(await count()) - n} neu`;
});

await check('Einstellungen und Vokabeln bleiben nach Neuladen erhalten', async () => {
  const n = await count();
  await page.goto(`${BASE}#/einstellungen`);
  await page.getByRole('button', { name: 'Mehr' }).first().click();
  await page.getByRole('button', { name: 'Mehr' }).first().click();
  await page.getByText('12 s').waitFor({ timeout: 2000 });
  await sleep(500); // Speichern ist leicht verzögert
  await page.reload();
  await page.getByText('12 s').waitFor({ timeout: 10000 });
  await page.goto(`${BASE}#/listen/sample-en-de`);
  await until(async () => (await count()) === n, 10000, 'Vokabeln verloren');
  await shot(page, '09-liste');
});

await check('Start ohne Netz (Service Worker)', async () => {
  await page.goto(BASE);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await sleep(1500);
  await phone.setOffline(true);
  await page.reload();
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 30000 });
  await phone.setOffline(false);
});

const phoneProblems = problems.filter((p) => !/ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(p));
await check('Keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
  assert(!phoneProblems.length, phoneProblems.slice(0, 5).join(' | '));
});

// ======================= Desktop (Tastatur) + dunkle Darstellung
// Handy-Sitzung schließen: Ihre Seite würde sonst im Hintergrund weiter zeichnen und der Software-Grafik
// Rechenzeit nehmen (unter 20 Bildern/s läuft die Spielzeit langsamer als die Uhr).
await phone.close();
console.log('\nDesktop');
const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE', colorScheme: 'dark' });
const dpage = await desk.newPage();
current = dpage;
const dproblems = [];
watch(dpage, dproblems);

await check('Desktop: Startseite und Spiel mit Tastatur', async () => {
  await dpage.goto(BASE);
  await dpage.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  await shot(dpage, '10-desktop-start');
  await dpage.keyboard.press('Enter').catch(() => {});
  if (!(await dpage.locator('.hud').count())) await dpage.click('.play-btn');
  await dpage.waitForSelector('.hud', { timeout: 10000 });
  await until(async () => (await info(dpage)).mode === 'run', 8000, 'Spiel läuft nicht');
  const lane = (await info(dpage)).lane;
  await dpage.keyboard.press(lane > 0 ? 'a' : 'd');
  await until(async () => (await info(dpage)).lane !== lane, 1500, 'WASD wirkt nicht');
  await dpage.evaluate(() => (window.__engine.autopilot = 'correct'));
  // erste Frage nach ~7 s Spielzeit; großzügige Echtzeit-Grenze für langsame Software-Grafik
  await dpage.locator('.q-prompt').first().waitFor({ timeout: 45000 });
  await sleep(1200);
  await shot(dpage, '11-desktop-frage');
  const d = await info(dpage);
  return `${d.calls} Draw Calls, ${Math.round(d.triangles / 1000)}k Dreiecke`;
});

await check('Dunkle Darstellung: Listen und Einstellungen', async () => {
  await dpage.keyboard.press('Escape');
  await dpage.getByRole('button', { name: 'Runde beenden' }).click();
  await dpage.getByRole('button', { name: 'Fertig' }).click();
  await dpage.goto(`${BASE}#/listen`);
  await dpage.getByText('Englisch – Starter').waitFor();
  await shot(dpage, '12-dunkel-listen');
  await dpage.goto(`${BASE}#/einstellungen`);
  await dpage.getByText('Abfragerichtung').waitFor();
  await shot(dpage, '13-dunkel-einstellungen');
  assert(!dproblems.length, dproblems.slice(0, 5).join(' | '));
});

await browser.close();
server.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} bestanden · Bilder: ${OUT}`);
process.exit(failed.length ? 1 : 0);
