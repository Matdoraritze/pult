// Ende-zu-Ende-Test im echten Browser (Chromium über Playwright).
//
//   npm run build && npm run test:e2e          (einmalig vorher: npx playwright install chromium)
//
// Liefert dist/ unter einem Unterpfad aus – wie GitHub Pages (/<repo>/vocab-runner/) – und spielt die App durch:
// Startseite, Spurwechsel/Springen/Rutschen per Tastatur und Wischen, Fragen im eingestellten Abstand, Tore richtig
// und falsch, Punkte und Münzen, Power-ups, Schild, Combos, Kollision, Pause, Auswertung, Erfolge, Bestenliste,
// Vokabeln anlegen/ändern/löschen, Foto-Import mit echter Texterkennung, Speicherung nach dem Neuladen, Figuren
// freischalten und wechseln, Start ohne Netz, Wechsel auf https://, Tunnel ohne einfarbige Bilder, Lesbarkeit der
// Tore, gleichbleibender Speicher, Verlust der 3D-Grafik, Bildschirmgrößen vom kleinen Handy bis zum Computer (hoch und
// quer), Desktop- und Dunkelansicht.
// Bildschirmfotos landen in test-results/e2e/.
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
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
/** Bildschirmfoto einer Seite, sobald sie fertig eingeblendet ist. */
async function shotSettled(page, name) {
  const done = () => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity);
  await page.waitForFunction(done, null, { timeout: 5000 }).catch(() => {});
  await shot(page, name);
}
const info = (page) => page.evaluate(() => window.__engine.debugInfo());
// Für die Steuerungsprüfungen: Hindernisse vor der Figur entfernen, damit kein Zug den Spurwechsel blockiert
// (Kollisionen werden weiter unten eigens geprüft).
const clearTrack = (page) => page.evaluate(() => void (window.__engine.sim.spawner.obstacles.length = 0));

/** Power-up direkt vor die Figur legen (von selbst kommen sie nur alle 240–420 m). */
const drop = (page, kind, ahead = 9) =>
  page.evaluate(
    ([k, d]) => {
      const { sim } = window.__engine;
      sim.spawner.powerups.push({ id: 1e6 + Math.floor(Math.random() * 1e6), kind: k, s: sim.P + d, lane: sim.runner.lane, y: 1.15, taken: false });
    },
    [kind, ahead],
  );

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

await check('Power-ups: einsammeln, Anzeige mit Restzeit, Ablauf', async () => {
  // Figur bleibt in ihrer Spur, die Strecke wird frei gehalten
  await page.evaluate(() => {
    const e = window.__engine;
    e.autopilot = null;
    window.__free = setInterval(() => (e.sim.spawner.obstacles.length = 0), 20);
  });
  const names = { double: 'Münzen ×2', boost: 'Punkte ×2', shield: 'Schild', magnet: 'Magnet' };
  const before = (await info(page)).powerupsCollected;
  for (const [kind, name] of Object.entries(names)) {
    await drop(page, kind);
    await page.locator(`.power-chip[aria-label^="${name}"]`).waitFor({ timeout: 8000 });
    assert((await info(page)).power[kind] > 0, `${name} wirkt nicht`);
  }
  await shot(page, '14-power-ups');
  // mindestens vier – unterwegs kann noch eins von selbst dazukommen
  assert((await info(page)).powerupsCollected >= before + 4, 'nicht alle gezählt');
  const magnet = page.locator('.power-chip[aria-label^="Magnet"]');
  const left = async () => Number((await magnet.getAttribute('aria-label')).match(/(\d+) Sekunden/)[1]);
  const first = await left();
  assert(first >= 8 && first <= 10, `Restzeit ${first} s`);
  await until(async () => (await left()) <= first - 2, 8000, 'Restzeit zählt nicht herunter');
  await magnet.waitFor({ state: 'detached', timeout: 40000 });
  assert((await info(page)).power.magnet === 0, 'Magnet läuft nicht ab');
  return `Magnet: ${first} s angezeigt, danach weg`;
});

await check('Schild fängt einen Aufprall ab', async () => {
  await drop(page, 'shield');
  await until(async () => (await info(page)).power.shield > 25, 8000, 'Schild nicht aktiv');
  const before = await info(page);
  await page.evaluate(() => {
    clearInterval(window.__free);
    const { sim } = window.__engine;
    sim.spawner.obstacles.push({ id: 2e6, kind: 'tram', lane: sim.runner.lane, s: sim.P + 14, len: 10.6, k: 0, variant: 0, hit: false });
  });
  await page.getByText('Der Schild hat dich geschützt').waitFor({ timeout: 8000 });
  const after = await info(page);
  await page.evaluate(() => (window.__engine.autopilot = 'correct'));
  assert(after.shieldSaves === before.shieldSaves + 1, 'Rettung nicht gezählt');
  assert(after.lives === before.lives, `Leben ${before.lives} → ${after.lives}`);
  assert(after.power.shield === 0, 'Schild nicht verbraucht');
});

await check('Combo: Bonus ab 3 richtigen, falsche Antwort setzt zurück', async () => {
  const banner = page.locator('.combo-banner');
  await banner.waitFor({ timeout: 90000 });
  const text = (await banner.textContent()).replace(/\s+/g, ' ').trim();
  await shot(page, '15-combo');
  assert(/Combo (3|5|10).*\+\d+.*Punkte.*\+\d+ Münzen/.test(text), `Combo-Anzeige: ${text}`);
  const d = await info(page);
  assert(d.streak >= 3 && d.combos >= 1, `Serie ${d.streak}, Combos ${d.combos}`);
  await page.evaluate(() => (window.__engine.autopilot = 'wrong'));
  await page.locator('.hud-combo.lost').waitFor({ timeout: 40000 });
  const e = await info(page);
  assert(e.streak === 0, `Serie nach falscher Antwort: ${e.streak}`);
  assert(e.bestStreak >= 3, 'beste Serie verloren');
  return text;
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
  await shotSettled(page, '06-auswertung');
  runScore = Number((await page.locator('.summary-score').textContent()).replace(/\D/g, ''));
  assert(runScore > 0, 'keine Punkte in der Auswertung');
  assert((await page.locator('.answer-list li').count()) >= 4, 'Antwortliste unvollständig');
  const rewards = await page.locator('.reward-list').textContent();
  for (const name of ['Combo-Bonus', 'Erste Combo', 'Aufgeladen', 'Werkzeugkasten', 'Gerade noch']) assert(rewards.includes(name), `Belohnung „${name}“ fehlt`);
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.waitForSelector('.play-btn', { timeout: 5000 });
  const rec = await page.locator('.pill-stat').first().textContent();
  assert(rec.replace(/\D/g, '') === String(runScore), `Rekord ${rec} ≠ ${runScore}`);
  return `${runScore} Punkte`;
});

await check('Erfolge: freigeschaltet, sichtbar, nach Neuladen noch da', async () => {
  const label = await page.getByRole('button', { name: /^Erfolge/ }).getAttribute('aria-label');
  const n = Number(label.match(/(\d+) von/)?.[1]);
  assert(n >= 4, `nur ${n} Erfolge`);
  await page.getByRole('button', { name: /^Erfolge/ }).click();
  const done = page.locator('.trophy:not(.locked)');
  await until(async () => (await done.count()) === n, 4000, `${await done.count()} statt ${n} Abzeichen`);
  await shotSettled(page, '16-erfolge');
  await page.getByRole('button', { name: /^Erste Combo/ }).click();
  await page.getByText(/^Freigeschaltet am/).waitFor({ timeout: 3000 });
  await page.reload();
  await until(async () => (await done.count()) === n, 15000, 'Erfolge nach dem Neuladen verloren');
  return `${n} freigeschaltet`;
});

await check('Bestenliste zeigt die Runde', async () => {
  await page.goto(`${BASE}#/statistik`);
  const row = page.locator('.board li').first();
  await row.waitFor({ timeout: 5000 });
  const score = (await row.locator('.row-title').textContent()).replace(/\D/g, '');
  assert(score === String(runScore), `${score} ≠ ${runScore}`);
  await shotSettled(page, '17-statistik');
  await page.goto(`${BASE}#/`);
  await page.waitForSelector('.play-btn', { timeout: 5000 });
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
  await shotSettled(page, '09-liste');
});

await check('Figuren: freischalten, wechseln, nach Neuladen noch gewählt', async () => {
  // Münzen über den echten Weg „Sicherung“ gutschreiben: exportieren, ergänzen, importieren
  await page.goto(`${BASE}#/einstellungen`);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByRole('button', { name: 'Sicherung exportieren' }).click()]);
  const backup = JSON.parse(readFileSync(await file.path(), 'utf8'));
  backup.profile.coins = 1000;
  backup.profile.gamesPlayed += 1;
  await page.locator('input[type=file][accept*="json"]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByText(/übernommen|schon aktuell/).waitFor({ timeout: 5000 });
  await page.goto(`${BASE}#/figuren`);
  const wallet = async () => Number((await page.locator('.chars-top .pill-stat').textContent()).replace(/\D/g, ''));
  assert((await wallet()) === 1000, `Geldbeutel ${await wallet()}`);
  // zu teuer: gesperrt
  await page.getByRole('option', { name: /Nova/ }).click();
  assert(await page.getByRole('button', { name: 'Noch 4.000 Münzen' }).isDisabled(), 'Nova wäre ohne genug Münzen kaufbar');
  await page.getByRole('option', { name: /Ben/ }).click();
  await until(async () => (await info(page)).character === 'ben', 3000, 'Bühne zeigt die Figur nicht');
  await page.getByRole('button', { name: /Freischalten/ }).click();
  await page.getByRole('button', { name: 'Ausgewählt' }).waitFor({ timeout: 3000 });
  await page.getByText(/Ben ist freigeschaltet/).waitFor({ timeout: 3000 });
  assert((await wallet()) === 1000 - 250 + 25, `nach dem Kauf ${await wallet()} Münzen`); // Preis, Erfolg „Neuer Look“
  await sleep(600);
  await shot(page, '18-figuren');
  await page.reload();
  await page.getByRole('button', { name: 'Ausgewählt' }).waitFor({ timeout: 30000 });
  await until(() => page.evaluate(() => window.__engine?.debugInfo().character === 'ben'), 30000, 'Figur nach dem Neuladen verloren');
  // zurück zu Juna und wieder zu Ben
  await page.getByRole('option', { name: /Juna/ }).click();
  await page.getByRole('button', { name: 'Auswählen' }).click();
  await page.getByRole('button', { name: 'Zurück zum Start' }).click();
  await until(async () => (await info(page)).character === 'juna', 3000, 'Wechsel wirkt nicht');
  await page.goto(`${BASE}#/figuren`);
  await page.getByRole('option', { name: /Ben/ }).click();
  await page.getByRole('button', { name: 'Auswählen' }).click();
  await page.getByRole('button', { name: 'Zurück zum Start' }).click();
  await page.click('.play-btn:not([disabled])');
  await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel startet nicht');
  assert((await info(page)).character === 'ben', 'im Lauf eine andere Figur');
  // Laufen, Springen, Rutschen mit der neuen Figur
  await clearTrack(page);
  await record(page);
  await page.keyboard.press('ArrowUp');
  await until(async () => (await recorded(page)).airAt > 0, 1500, 'springt nicht');
  await until(async () => !(await info(page)).airborne, 2500, 'landet nicht');
  await page.keyboard.press('ArrowDown');
  await until(async () => (await recorded(page)).slideAt > 0, 1500, 'rutscht nicht');
  await shot(page, '19-lauf-mit-ben');
  await page.goto(`${BASE}#/`);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 10000 });
  return 'Ben für 250 Münzen, Nova gesperrt';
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

// Handy-Sitzung schließen: Ihre Seite würde sonst im Hintergrund weiter zeichnen und der Software-Grafik
// Rechenzeit nehmen (unter 20 Bildern/s läuft die Spielzeit langsamer als die Uhr).
await phone.close();

// ======================= Adresse ohne Verschlüsselung (dorthin leitet GitHub, solange „Enforce HTTPS“ aus ist)
await check('Über http:// geöffnet: wechselt nur beim ersten Besuch auf https://', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' });
  let secure = false;
  await ctx.route(/^https?:\/\/vocab\.example\//, (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === 'https:' && !secure) return route.abort('connectionrefused');
    const file = join(DIST, u.pathname.slice(SUB.length) || 'index.html');
    if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ path: file, contentType: MIME[extname(file)] ?? 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
  });
  const p = await ctx.newPage();
  current = p;
  const HTTP = `http://vocab.example${SUB}`;
  const open = async (hash) => {
    await p.goto('about:blank');
    await p.goto(HTTP + hash);
    await p.waitForSelector(hash === '#/' ? '.play-btn' : 'text=Abfragerichtung', { timeout: 60000 });
  };
  // https:// nicht erreichbar: bleibt und läuft
  await open('#/');
  await sleep(1500);
  assert(p.url().startsWith('http://'), `ohne Ziel gewechselt: ${p.url()}`);
  await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  // erreichbar, noch nichts gespeichert: wechselt
  secure = true;
  await open('#/');
  await p.waitForURL(`https://vocab.example${SUB}**`, { timeout: 10000 });
  await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  assert(await p.evaluate(() => isSecureContext), 'keine verschlüsselte Seite');
  // unter http:// etwas geändert: bleibt dort, damit nichts verloren geht
  secure = false;
  await open('#/einstellungen');
  await p.getByRole('button', { name: 'Mehr' }).first().click();
  await sleep(500);
  secure = true;
  await open('#/');
  await sleep(1500);
  assert(p.url().startsWith('http://'), 'wechselt trotz gespeicherter Daten');
  await ctx.close();
});

// ======================= Spielwelt, Bild für Bild (die Prüfung taktet die Bilder selbst – unabhängig von der Rechenleistung)
console.log('\nSpielwelt (Smartphone, Bild für Bild)');
const world = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' });
const wpage = await world.newPage();
current = wpage;
const wproblems = [];
watch(wpage, wproblems);

await check('Tunnelausfahrt: nie ein einfarbiges Bild', async () => {
  await wpage.goto(BASE);
  await wpage.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  await wpage.click('.play-btn');
  await until(async () => (await info(wpage)).mode === 'run', 10000, 'Spiel läuft nicht');
  const r = await wpage.evaluate(() => {
    const e = window.__engine;
    e.setActive(false);
    e.autopilot = 'correct';
    e.renderer.setPixelRatio(0.5);
    e.resize();
    // drei Tunnel gleich hinter die schon gebaute Strecke
    const q = e.world.seq.queue;
    q.length = 0;
    for (let k = 0; k < 3; k++) {
      q.push({ kind: 'tunnelIn', zone: 'tunnel' });
      for (let i = 0; i < 3 + k * 2; i++) q.push({ kind: 'tunnel', zone: 'tunnel' });
      q.push({ kind: 'tunnelOut', zone: 'tunnel' });
      for (let i = 0; i < 3; i++) q.push({ kind: k === 1 ? 'park' : 'city', zone: k === 1 ? 'park' : 'city' });
    }
    const gl = e.renderer.getContext();
    const out = { frames: 0, exits: 0, max: 0, dark: 0 };
    let inside = false;
    let after = 0;
    for (let i = 0; i < 9000 && (out.exits < 3 || after > 0); i++) {
      e.sim.spawner.obstacles.length = 0;
      e.frame(1 / 60);
      const camS = -e.rig.cam.position.z;
      if (!Number.isFinite(e.world.tunnelFactor(camS))) throw new Error('Helligkeit im Tunnel ist keine Zahl');
      const now = e.world.isTunnel(camS);
      if (inside && !now) {
        out.exits++;
        after = 60;
      }
      inside = now;
      if (!now && after-- <= 0) continue;
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const bins = new Map();
      let n = 0;
      for (let k = 0; k < px.length; k += 16) {
        const c = ((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4);
        bins.set(c, (bins.get(c) ?? 0) + 1);
        n++;
      }
      out.frames++;
      out.max = Math.max(out.max, Math.max(...bins.values()) / n);
    }
    return out;
  });
  assert(r.exits === 3, `nur ${r.exits} Ausfahrten`);
  assert(r.max < 0.5, `ein Bild besteht zu ${Math.round(r.max * 100)} % aus einer Farbe`);
  return `${r.exits} Ausfahrten, ${r.frames} Bilder, höchster Anteil einer Farbe ${Math.round(r.max * 100)} %`;
});

await check('Antworten auf den Toren früh lesbar, Grafikspeicher bleibt gleich', async () => {
  const r = await wpage.evaluate(() => {
    const e = window.__engine;
    e.renderer.setPixelRatio(0.25);
    e.resize();
    const H = e.container.clientHeight;
    const mem = () => ({ geo: e.renderer.info.memory.geometries, tex: e.renderer.info.memory.textures });
    const out = { start: mem(), calls: 0, tris: 0, phases: [] };
    // einmal mit dem Tempo vom Rundenanfang, einmal wie nach zwei Minuten
    for (const t0 of [0, 120]) {
      e.sim.t = t0;
      const seen = new Map();
      const skip = new Set(e.sim.plan.gates.filter((g) => g.state !== 'planned').map((g) => g.id));
      let speed = 0;
      for (let i = 0; i < 60 * 65; i++) {
        e.sim.spawner.obstacles.length = 0;
        e.frame(1 / 60);
        out.calls = Math.max(out.calls, e.renderer.info.render.calls);
        out.tris = Math.max(out.tris, e.renderer.info.render.triangles);
        for (const g of e.sim.plan.gates) {
          if (g.state !== 'asked' || skip.has(g.id)) continue;
          const t = (g.s - e.sim.P) / Math.max(1, e.sim.speed);
          // Höhe der Großbuchstaben der kleinsten Schrift in CSS-Pixeln
          const px = e.gates.screenTextPx(g, g.s - e.sim.P + e.rig.followDistance, e.rig.cam.fov, H);
          const o = seen.get(g.id) ?? { t8: 0, t11: 0, done: false };
          if (!o.t8 && px >= 8) o.t8 = t;
          if (!o.t11 && px >= 11) o.t11 = t;
          if (t < 0.3) o.done = true;
          seen.set(g.id, o);
          speed = e.sim.speed;
        }
      }
      out.phases.push({ speed, gates: [...seen.values()].filter((o) => o.done) });
    }
    out.end = mem();
    return out;
  });
  const med = (gates, k) => gates.map((g) => g[k]).sort((a, b) => a - b)[Math.floor(gates.length / 2)];
  const notes = [];
  for (const [i, p] of r.phases.entries()) {
    assert(p.gates.length >= 4, `nur ${p.gates.length} Tore`);
    const t8 = med(p.gates, 't8');
    const t11 = med(p.gates, 't11');
    notes.push(`${p.speed.toFixed(0)} m/s: ab ${t8.toFixed(1)} s lesbar, ab ${t11.toFixed(1)} s groß`);
    assert(t8 >= (i ? 2.6 : 3) && t11 >= (i ? 1.8 : 2.2), `zu spät lesbar – ${notes.at(-1)}`);
  }
  assert(r.end.geo === r.start.geo && r.end.tex <= r.start.tex + 1, `Grafikspeicher wächst: ${JSON.stringify([r.start, r.end])}`);
  assert(r.calls < 90 && r.tris < 90000, `${r.calls} Draw Calls, ${r.tris} Dreiecke`);
  return `${notes.join(' · ')} · höchstens ${r.calls} Draw Calls, ${Math.round(r.tris / 1000)}k Dreiecke`;
});

await check('Figur bleibt auch bei schnellen doppelten Spurwechseln im Bild', async () => {
  const max = await wpage.evaluate(() => {
    const e = window.__engine;
    e.autopilot = null;
    const V = e.character.mesh.position.constructor;
    let worst = 0;
    let dir = 'left';
    for (let i = 0; i < 60 * 25; i++) {
      e.sim.spawner.obstacles.length = 0;
      const k = i % 47;
      if (k === 0) dir = dir === 'left' ? 'right' : 'left';
      if (k === 0 || k === 3) e.sim.input(dir);
      e.frame(1 / 60);
      const p = e.character.mesh.getWorldPosition(new V());
      for (const dx of [-0.42, 0.42]) worst = Math.max(worst, Math.abs(new V(p.x + dx, p.y + 1.1, p.z).project(e.rig.cam).x));
    }
    return worst;
  });
  assert(max < 0.95, `Körperkante bei ${Math.round(max * 100)} % der halben Bildbreite`);
  return `höchstens ${Math.round(max * 100)} % der halben Bildbreite`;
});

await check('Alter Zeitstempel nach einer Blockade wirft die Kamera nicht aus der Bahn', async () => {
  const [before, after] = await wpage.evaluate(() => {
    const e = window.__engine;
    const view = () => [e.rig.cam.position.y, e.rig.cam.fov];
    e.frame(0);
    const a = view();
    // so meldet der Browser das erste Bild, wenn der Hauptthread kurz zuvor blockiert war
    e.active = true;
    e.loop(e.last - 2000);
    cancelAnimationFrame(e.raf);
    e.active = false;
    return [a, view()];
  });
  for (const i of [0, 1]) assert(Math.abs(before[i] - after[i]) < 0.01, `Kamera springt: ${JSON.stringify([before, after])}`);
});

await check('Rundenende im Tunnel: Startbildschirm im Freien', async () => {
  await wpage.evaluate(() => {
    const e = window.__engine;
    const q = e.world.seq.queue;
    q.length = 0;
    q.push({ kind: 'tunnelIn', zone: 'tunnel' });
    for (let i = 0; i < 8; i++) q.push({ kind: 'tunnel', zone: 'tunnel' });
    q.push({ kind: 'tunnelOut', zone: 'tunnel' });
    for (let i = 0; i < 4000 && !(e.world.isTunnel(e.offset + e.sim.P - 30) && e.world.isTunnel(e.offset + e.sim.P)); i++) {
      e.sim.spawner.obstacles.length = 0;
      e.frame(1 / 60);
    }
    if (!e.world.isTunnel(e.offset + e.sim.P)) throw new Error('Tunnel nicht erreicht');
    e.renderer.setPixelRatio(1);
    e.resize();
    e.setActive(true);
    e.pause();
  });
  await wpage.getByRole('button', { name: 'Runde beenden' }).click();
  await wpage.getByRole('button', { name: 'Fertig' }).click();
  await wpage.waitForSelector('.play-btn', { timeout: 8000 });
  await sleep(1500);
  await shot(wpage, '20-start-nach-tunnel');
  const near = await wpage.evaluate(() => {
    const e = window.__engine;
    const s = e.offset + e.sim.P;
    return e.world.chunks.filter((c) => c.zone === 'tunnel' && c.s0 + 24 > s - 25).length;
  });
  assert(near === 0, `${near} Tunnelabschnitte vor der Figur`);
});

await check('Handy entzieht die 3D-Grafik: Lauf pausiert, Bild kommt zurück, nichts geht verloren', async () => {
  // Anteil der häufigsten Farbe im gerade gezeichneten Bild
  const plain = () =>
    wpage.evaluate(() => {
      const e = window.__engine;
      e.renderer.render(e.scene, e.rig.cam);
      const gl = e.renderer.getContext();
      const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const bins = new Map();
      for (let k = 0; k < px.length; k += 16) {
        const c = ((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4);
        bins.set(c, (bins.get(c) ?? 0) + 1);
      }
      return Math.max(...bins.values()) / (px.length / 16);
    });
  const lose = () => wpage.evaluate(() => (window.__lose ??= window.__engine.renderer.getContext().getExtension('WEBGL_lose_context')).loseContext());
  const saved = () =>
    wpage.evaluate(() => new Promise((ok) => {
      const r = indexedDB.open('vocab-runner');
      r.onsuccess = () => (r.result.transaction('kv').objectStore('kv').get('profile').onsuccess = (ev) => ok(ev.target.result.gamesPlayed));
    }));
  const before = await saved();
  await wpage.click('.play-btn:not([disabled])');
  await until(async () => (await info(wpage)).mode === 'run', 10000, 'Spiel läuft nicht');
  await wpage.evaluate(() => (window.__engine.autopilot = 'correct'));
  await until(async () => (await info(wpage)).P > 30, 20000, 'läuft nicht los');
  await lose();
  const notice = wpage.locator('.pause-notice');
  await notice.waitFor({ timeout: 3000 });
  const p0 = (await info(wpage)).P;
  assert((await info(wpage)).mode === 'paused', 'läuft ohne Bild weiter');
  assert(await wpage.getByRole('button', { name: 'Weiter' }).isDisabled(), '„Weiter“ ohne Grafik möglich');
  await wpage.keyboard.press('Escape');
  await sleep(500);
  assert((await info(wpage)).P === p0, 'Strecke geht ohne Bild weiter');
  await shotSettled(wpage, '24-grafik-unterbrochen');
  await wpage.evaluate(() => window.__lose.restoreContext());
  await notice.waitFor({ state: 'detached', timeout: 20000 });
  const share = await plain();
  assert(share < 0.5, `Bild besteht nach der Rückkehr zu ${Math.round(share * 100)} % aus einer Farbe`);
  await wpage.getByRole('button', { name: 'Weiter' }).click();
  await until(async () => (await info(wpage)).P > p0 + 5, 8000, 'läuft danach nicht weiter');
  // kommt sie nicht zurück: Runde sichern, neu laden
  await lose();
  await notice.waitFor({ timeout: 3000 });
  await wpage.getByRole('button', { name: 'Runde beenden' }).click();
  await wpage.getByRole('button', { name: 'Fertig' }).click();
  await wpage.getByText('3D-Grafik unterbrochen.').waitFor({ timeout: 5000 });
  await shotSettled(wpage, '25-start-ohne-grafik');
  await wpage.getByRole('button', { name: 'Neu laden' }).click();
  await wpage.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  const after = await saved();
  assert(after === before + 1, `gespeicherte Runden: ${before} → ${after}`);
  assert((await plain()) < 0.5, 'nach dem Neuladen kein Bild');
  assert(!wproblems.length, wproblems.slice(0, 5).join(' | '));
  return `nach der Rückkehr höchstens ${Math.round(share * 100)} % eine Farbe`;
});

await world.close();

// ======================= Bildschirmgrößen: kleines Handy bis Computer, hoch und quer
console.log('\nBildschirmgrößen');
const sizes = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'de-DE' });
const spage = await sizes.newPage();
current = spage;
const sproblems = [];
watch(spage, sproblems);

/** Größe ändern wie beim Drehen des Handys und warten, bis Oberfläche und Bühne sie übernommen haben. */
async function resizeTo(w, h) {
  await spage.setViewportSize({ width: w, height: h });
  await until(() => spage.evaluate(([w, h]) => innerWidth === w && innerHeight === h && window.__engine.container.clientWidth === w, [w, h]), 5000, `Größe ${w}×${h} nicht übernommen`);
  await sleep(150);
}

await check('Start und Figurenauswahl: Figur ganz im freien Teil, alles bedienbar', async () => {
  await spage.goto(BASE);
  await spage.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  const tested = [];
  for (const [route, panel, buttons] of [
    ['#/', '.home-card', '.home button'],
    ['#/figuren', '.chars-panel', '.chars-top button, .chars-preview button, .chars-panel > .btn'],
  ]) {
    await spage.goto(BASE + route);
    await spage.waitForSelector(panel, { timeout: 10000 });
    await until(() => spage.evaluate(() => !!window.__engine && window.__engine.mode === 'attract'), 30000, 'Bühne nicht bereit');
    for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 720]]) {
      await resizeTo(w, h);
      const r = await spage.evaluate(
        ([panel, buttons]) => {
          const e = window.__engine;
          e.setActive(false);
          e.renderer.setPixelRatio(0.25);
          e.resize();
          const V = e.rig.cam.position.constructor;
          const at = (y) => {
            const c = e.rig.cam;
            c.updateMatrixWorld(true);
            const v = new V(e.sim.runner.x, y, -(e.offset + e.sim.P)).project(c);
            return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
          };
          const p = document.querySelector(panel).getBoundingClientRect();
          const wide = innerWidth / innerHeight >= 1.25;
          const free = wide ? { l: p.right, r: innerWidth, t: 0, b: innerHeight } : { l: 0, r: innerWidth, t: 0, b: p.top };
          const out = { head: 1e9, foot: -1e9, jumpHead: 1e9, left: 1e9, right: -1e9, small: 1e9 };
          for (let i = 0; i < 60 * 20; i++) {
            if (i % 300 === 200) e.preview('jump');
            e.frame(1 / 60);
            if (i < 150) continue; // Kamera kommt an
            const { y, airborne } = e.sim.runner;
            const [x, head] = at(y + 1.78);
            const [, foot] = at(y);
            out.jumpHead = Math.min(out.jumpHead, head);
            out.left = Math.min(out.left, x);
            out.right = Math.max(out.right, x);
            // im Sprung und kurz danach holt die Kamera erst auf
            if (airborne || e.sim.runner.groundTime < 0.3) continue;
            out.head = Math.min(out.head, head);
            out.foot = Math.max(out.foot, foot);
            out.small = Math.min(out.small, foot - head);
          }
          e.renderer.setPixelRatio(1);
          e.resize();
          e.setActive(true);
          const outside = [...document.querySelectorAll(buttons)].filter((b) => {
            const q = b.getBoundingClientRect();
            return q.width > 0 && (q.left < 0 || q.right > innerWidth + 0.5 || q.top < 0 || q.bottom > innerHeight + 0.5);
          });
          return { ...out, free, outside: outside.map((b) => b.textContent.trim() || b.getAttribute('aria-label')) };
        },
        [panel, buttons],
      );
      const at = `${route} bei ${w}×${h}`;
      assert(r.head >= r.free.t && r.foot <= r.free.b, `${at}: Figur ${Math.round(r.head)}–${Math.round(r.foot)}, frei bis ${Math.round(r.free.b)}`);
      assert(r.left > r.free.l + 30 && r.right < r.free.r - 30, `${at}: Figur bei x ${Math.round(r.left)}–${Math.round(r.right)}`);
      assert(r.jumpHead >= 0, `${at}: Kopf beim Sprung ${Math.round(-r.jumpHead)} px über dem Bildrand`);
      assert(r.small > h * 0.2, `${at}: Figur nur ${Math.round(r.small)} px hoch`);
      assert(!r.outside.length, `${at}: nicht ganz im Bild: ${r.outside.join(', ')}`);
      if (w === 844) await shotSettled(spage, route === '#/' ? '21-start-quer' : '22-figuren-quer');
      if (route === '#/') tested.push(`${w}×${h}`);
    }
  }
  return tested.join(', ');
});

await check('Handy im Querformat: Antworttafeln frei und früh lesbar', async () => {
  await resizeTo(844, 390);
  await spage.goto(`${BASE}#/`);
  await spage.click('.play-btn:not([disabled])');
  await until(async () => (await info(spage)).mode === 'run', 10000, 'Spiel läuft nicht');
  const r = await spage.evaluate(async () => {
    const e = window.__engine;
    e.setActive(false);
    e.autopilot = 'correct';
    e.cb.onFirstAction?.();
    e.renderer.setPixelRatio(0.25);
    e.resize();
    const cam = e.rig.cam;
    const V = cam.position.constructor;
    const seen = new Map();
    let worst = 0;
    let frames = 0;
    for (let i = 0; i < 60 * 80; i++) {
      e.sim.spawner.obstacles.length = 0;
      e.frame(1 / 60);
      const g = e.sim.plan.gates.find((x) => x.state === 'asked');
      if (!g) continue;
      const t = (g.s - e.sim.P) / Math.max(1, e.sim.speed);
      const px = e.gates.screenTextPx(g, g.s - e.sim.P + e.rig.followDistance, cam.fov, innerHeight);
      const o = seen.get(g.id) ?? { t8: 0, t11: 0, done: false };
      if (!o.t8 && px >= 8) o.t8 = t;
      if (!o.t11 && px >= 11) o.t11 = t;
      if (t < 0.3) o.done = true;
      seen.set(g.id, o);
      if (i % 6 || t > 3.5 || t < 0.9) continue;
      await new Promise((ok) => setTimeout(ok)); // Oberfläche nachziehen lassen
      const card = document.querySelector('.qcard')?.getBoundingClientRect();
      const inst = e.gates.pool.find((x) => x.gate === g);
      if (!card || !inst) continue;
      inst.boardGroup.updateWorldMatrix(true, true);
      cam.updateMatrixWorld(true);
      for (const b of inst.boards) {
        const pts = [[-1.21, -0.71], [1.21, 0.71]].map(([x, y]) => new V(x, y, 0).applyMatrix4(b.mesh.matrixWorld).project(cam));
        const [x0, x1] = pts.map((v) => ((v.x + 1) / 2) * innerWidth);
        const [y1, y0] = pts.map((v) => ((1 - v.y) / 2) * innerHeight);
        const hit = Math.max(0, Math.min(x1, card.right) - Math.max(x0, card.left)) * Math.max(0, Math.min(y1, card.bottom) - Math.max(y0, card.top));
        worst = Math.max(worst, hit / ((x1 - x0) * (y1 - y0)));
        frames++;
      }
    }
    return { worst, frames, gates: [...seen.values()].filter((o) => o.done) };
  });
  const med = (k) => r.gates.map((g) => g[k]).sort((a, b) => a - b)[Math.floor(r.gates.length / 2)];
  assert(r.gates.length >= 5 && r.frames > 100, `nur ${r.gates.length} Tore, ${r.frames} Messungen`);
  assert(r.worst < 0.1, `Fragekarte verdeckt ${Math.round(r.worst * 100)} % einer Tafel`);
  assert(med('t8') >= 2.6 && med('t11') >= 1.7, `zu spät lesbar: ab ${med('t8').toFixed(1)} s, groß ab ${med('t11').toFixed(1)} s`);
  return `ab ${med('t8').toFixed(1)} s lesbar, ab ${med('t11').toFixed(1)} s groß, höchstens ${Math.round(r.worst * 100)} % einer Tafel verdeckt`;
});

/** Überschneidungen aller sichtbaren Anzeigen miteinander und mit der Figur (alle Spuren, langsam und schnell). */
const overlaps = () =>
  spage.evaluate(() => {
    const e = window.__engine;
    const { rig } = e;
    const cam = rig.cam;
    const V = cam.position.constructor;
    const s = e.offset + e.sim.P;
    const boxes = {};
    for (const [lane, x] of [['links', -2.5], ['in der Mitte', 0], ['rechts', 2.5]]) {
      for (const speed of [0, 1]) {
        for (rig.focusTarget of [0, 1]) {
          for (let i = 0; i < 150; i++) rig.update(1 / 60, x, 0, s, speed, false);
          cam.updateMatrixWorld(true);
          const xs = [];
          const ys = [];
          for (const dx of [-0.35, 0.35]) {
            for (const y of [0, 1.8]) {
              const v = new V(x + dx, y, -s).project(cam);
              xs.push(((v.x + 1) / 2) * innerWidth);
              ys.push(((1 - v.y) / 2) * innerHeight);
            }
          }
          boxes[`Figur ${lane}${speed ? ', schnell' : ''}${rig.focusTarget ? ', vor dem Tor' : ''}`] = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
        }
      }
    }
    let shown = 0;
    for (const sel of ['.hud-score', '.hud-right', '.qcard', '.combo-banner', '.toast-life', '.ach-toast', '.hud-combo', ...[1, 2, 3, 4].map((i) => `.power-chip:nth-child(${i})`)]) {
      const el = document.querySelector(sel);
      if (!el || getComputedStyle(el).visibility === 'hidden') continue;
      boxes[sel] = el.getBoundingClientRect();
      shown++;
    }
    const out = [];
    const names = Object.keys(boxes);
    const figure = (n) => n.startsWith('Figur');
    names.forEach((a, i) => {
      const p = boxes[a];
      if (!figure(a) && (p.left < 0 || p.right > innerWidth + 0.5 || p.top < 0 || p.bottom > innerHeight + 0.5)) out.push(`${a} ragt hinaus`);
      for (const b of names.slice(i + 1)) {
        const q = boxes[b];
        if (figure(a) && figure(b)) continue;
        if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`${a} über ${b}`);
      }
    });
    return { out, shown };
  });

await check('Meldungen im Spiel verdecken weder einander noch die Figur', async () => {
  const nothing = { coins: 0, distance: 0, score: 0, bestStreak: 0, powerups: 0, powerKinds: [], shieldSaves: 0, combos: 0 };
  // Erfolge erscheinen nacheinander – erst nach einer Pause ohne Meldung ist wirklich Ruhe
  const quiet = () =>
    until(async () => {
      for (let i = 0; i < 8; i++) {
        if (await spage.locator('.combo-banner, .toast-life, .ach-toast, .power-chip.fresh').count()) return false;
        await sleep(100);
      }
      return true;
    }, 15000, 'Meldungen bleiben stehen');
  // alles auf einmal: vier Power-ups, lange Serie, Combo, letztes Leben – und wahlweise ein Erfolg
  const showAll = (progress) =>
    spage.evaluate((progress) => {
      const e = window.__engine;
      e.runProgress = () => progress;
      e.cb.onHud({
        score: 128450, coins: 1319, multiplier: 4, streak: 12, lives: 1, distance: 9000 + Math.random(), comboPrev: 10, comboNext: 15,
        powers: [['magnet', 8, 10], ['shield', 25, 30], ['double', 9, 12], ['boost', 9, 12]].map(([kind, left, total]) => ({ kind, left, total })),
      });
      for (const k of ['magnet', 'shield', 'double', 'boost']) e.cb.onPower(k);
      e.cb.onCombo({ streak: 10, level: 3, points: 1500, coins: 25 });
      e.cb.onCrash(1);
    }, progress);
  // je Größe ein anderer Erfolg, denn jeder wird nur einmal gemeldet
  for (const [w, h, news] of [
    [844, 390, { powerKinds: ['magnet', 'shield', 'double', 'boost'] }],
    [360, 640, { shieldSaves: 1 }],
    [390, 664, { coins: 1000 }], // iPhone mit eingeblendeten Browserleisten
    [390, 844, { bestStreak: 20 }],
    [1280, 720, { distance: 42195 }],
  ]) {
    await resizeTo(w, h);
    await spage.evaluate(() => {
      window.__engine.renderer.setPixelRatio(1);
      window.__engine.resize();
    });
    for (const [progress, name] of [[nothing, 'ohne Erfolg'], [{ ...nothing, ...news }, 'mit Erfolg']]) {
      await quiet();
      await showAll(progress);
      await sleep(700);
      const toast = await spage.locator('.ach-toast').count();
      if (h === 844 && toast) await shot(spage, '23-alle-meldungen');
      const { out, shown } = await overlaps();
      assert(toast === (progress === nothing ? 0 : 1), `${w}×${h} ${name}: ${toast} Erfolgsmeldungen`);
      // im Hochformat macht die Combo-Anzeige der Erfolgsmeldung so lange Platz
      assert(shown === (toast && w > h ? 11 : 10), `${w}×${h} ${name}: ${shown} Anzeigen sichtbar`);
      assert(!out.length, `${w}×${h} ${name}: ${out.join(', ')}`);
    }
  }
  assert(!sproblems.length, sproblems.slice(0, 5).join(' | '));
});

await sizes.close();

// ======================= Desktop (Tastatur) + dunkle Darstellung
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
  await shotSettled(dpage, '12-dunkel-listen');
  await dpage.goto(`${BASE}#/einstellungen`);
  await dpage.getByText('Abfragerichtung').waitFor();
  await shotSettled(dpage, '13-dunkel-einstellungen');
  assert(!dproblems.length, dproblems.slice(0, 5).join(' | '));
});

await browser.close();
server.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} bestanden · Bilder: ${OUT}`);
process.exit(failed.length ? 1 : 0);
