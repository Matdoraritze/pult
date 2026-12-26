// Textstelle nach einem Fehler, verblassende Wörter, Reisepass und Wochenrückblick als Bild.
import { readFileSync } from 'node:fs';
import { PHONE, assert, changeStored, check, fits, focus, playFast, shiftableClock, shotSettled, skip, sleep, stored, until, watch, watchHosts } from '../lib.mjs';

const DAY = 86400000;
const TEXT = `Der Boden
Boden ist die oberste, belebte Schicht der Erdkruste. Humus ist die abgestorbene organische Substanz des Bodens. Regenwürmer lockern den Boden auf und durchmischen ihn. Süßwasser macht nur etwa 3 Prozent des Wassers auf der Erde aus. Verwitterung ist die Zerkleinerung von Gestein durch Wasser, Wind und Frost. Grundwasser ist Wasser, das sich unter der Erdoberfläche sammelt.`;

export default async function ({ browser, BASE }) {
  const context = await browser.newContext({ ...PHONE, acceptDownloads: true });
  await context.addInitScript(shiftableClock);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);
  const app = page.locator('#app');
  const sheet = page.locator('.sheet');
  let n = 0;
  const open = async (hash) => {
    await page.goto(`${BASE}?grafik=low&n=${n++}#/${hash}`);
    await app.locator('.screen, .desk, .home').first().waitFor({ timeout: 60000 });
  };

  await check('Textstelle: Nach einem Fehler springt die App zum Satz im eigenen Material', async () => {
    await open('hochladen/geo');
    await app.getByRole('button', { name: 'Text einfügen' }).click();
    await page.locator('.sheet .page-text').fill(TEXT);
    await sheet.getByRole('button', { name: 'Übernehmen' }).click();
    const next = app.locator('.start-bar .btn');
    await until(async () => /ansehen/.test(await next.textContent()), 20000, 'keine Fragen');
    await next.click();
    await app.getByRole('button', { name: /speichern$/ }).click();
    await until(() => page.evaluate(() => /^#\/material\//.test(location.hash)), 5000, 'nicht gespeichert');
    await sleep(700);
    await app.getByRole('navigation', { name: 'Ohne Spiel lernen' }).getByRole('button', { name: 'Quiz' }).click();
    // So lange die erste Antwort nehmen, bis eine falsch war
    const place = page.getByRole('button', { name: 'Textstelle zeigen' });
    let tries = 0;
    for (; tries < 12; tries++) {
      await page.locator('.option:not([disabled])').first().waitFor({ timeout: 10000 });
      await page.locator('.option').nth(tries % 2).click();
      await page.locator('.feedback').waitFor({ timeout: 3000 });
      if (/Richtig ist/.test(await page.locator('.feedback').textContent())) break;
      await page.locator('.desk-bar .btn-primary').click();
    }
    await place.click({ timeout: 5000 });
    const mark = sheet.locator('mark');
    await mark.waitFor({ timeout: 5000 });
    const said = (await mark.textContent()).trim();
    assert(TEXT.includes(said) && said.length > 15, `markiert: „${said}“`);
    assert((await sheet.locator('.passage').textContent()) === TEXT, 'Der Text der Seite ist nicht vollständig');
    await sleep(700);
    const inside = await mark.evaluate((m) => {
      const [a, b] = [m.getBoundingClientRect(), m.closest('.passage').getBoundingClientRect()];
      return a.top >= b.top - 2 && a.top < b.bottom && a.top < innerHeight;
    });
    assert(inside, 'Stelle nicht im Blick');
    await fits(page, 'Textstelle', '.sheet');
    await shotSettled(page, '62-textstelle');
    await sheet.getByRole('button', { name: /Schließen|Fertig/ }).first().click();
    await sheet.waitFor({ state: 'detached', timeout: 3000 });
    assert(await page.locator('.feedback').isVisible(), 'Quiz steht nicht mehr da');
    return `„${said}“ nach ${tries + 1} Fragen`;
  });

  await check('Verblassende Wörter: nach Wochen vergilbt, der Lernstand bleibt, Auffrischen fragt genau sie und macht sie wieder frisch', async () => {
    await open('listen/sample-en-de');
    await app.locator('.entry-row').first().waitFor({ timeout: 30000 });
    assert((await app.locator('.entry-row.pale').count()) === 0, 'neue Wörter sind schon verblasst');
    const now = Date.now();
    await changeStored(page, BASE, 'list:sample-en-de', (l) => ({ ...l, entries: l.entries.map((e, i) => (i < 4 ? { ...e, stats: { box: 1, seen: 3, correct: 2, wrong: 1, streak: 1, lastSeen: now - DAY } } : e)) }));
    const list = await stored(page, 'list:sample-en-de');
    await open('listen/sample-en-de');
    await app.locator('.entry-row').first().waitFor();
    assert((await app.locator('.entry-row.pale').count()) === 0, 'nach einem Tag schon verblasst');
    await skip(page, 12 * DAY);
    await open('listen/sample-en-de');
    await app.locator('.pale-note').waitFor({ timeout: 10000 });
    assert((await app.locator('.entry-row.pale').count()) === 4, `${await app.locator('.entry-row.pale').count()} verblasst`);
    assert(/^4 Wörter verblassen/.test((await app.locator('.pale-note').innerText()).trim()), await app.locator('.pale-note').innerText());
    await fits(page, 'Verblasste Wörter');
    await shotSettled(page, '63-verblasst');
    const after = await stored(page, 'list:sample-en-de');
    assert(JSON.stringify(after.entries.map((e) => e.stats)) === JSON.stringify(list.entries.map((e) => e.stats)), 'Lernstand durch die Zeit verändert');
    await app.getByRole('button', { name: 'Auffrischen' }).click();
    await until(() => page.evaluate(() => location.hash.startsWith('#/spielen') && window.__engine?.mode === 'run'), 20000, async () => page.evaluate(() => location.hash));
    await playFast(page, 100);
    const state = await page.evaluate(() => window.__engine.sim.state);
    await open('listen/sample-en-de');
    await app.locator('.entry-row').first().waitFor();
    const { entries } = await stored(page, 'list:sample-en-de');
    const asked = entries.filter((e, i) => (e.stats?.lastSeen ?? 0) !== (list.entries[i].stats?.lastSeen ?? 0)).map((e) => e.term);
    const pale = list.entries.slice(0, 4).map((e) => e.term);
    assert(JSON.stringify(asked) === JSON.stringify(pale), `gefragt: ${asked.join(', ')} (${state})`);
    await sleep(2500);
    assert((await app.locator('.pale-note').count()) === 0 && (await app.locator('.entry-row.pale:not(.refreshed)').count()) === 0, 'Wörter nach dem Üben noch verblasst');
    return asked.join(', ');
  });

  await check('Reisepass: Stempel mit Datum und Thema, alte Reisen ohne Thema behalten ihren Stempel', async () => {
    const now = await page.evaluate(() => Date.now());
    await open('reisepass');
    await app.locator('.pass-cover').waitFor({ timeout: 30000 });
    assert((await app.locator('.pass-stamp').count()) === 0, 'Stempel ohne Reise');
    const past = [
      { id: 'r1', from: 'Berlin', to: 'New York', km: 6385, total: 28800, done: 28800, days: 6, startedAt: 1, endedAt: now - 30 * DAY },
      { id: 'r2', from: 'Berlin', to: 'Kairo', km: 2890, total: 14400, done: 14400, days: 4, startedAt: 1, endedAt: now - 9 * DAY, country: 'EG', city: 'eg-kairo', topic: 'Weimarer Republik', arrivedAt: now - 10 * DAY },
    ];
    await changeStored(page, BASE, 'reise', () => ({ v: 1, data: { trip: null, past, clock: null, draft: {}, view: null } }));
    await open('sammlung');
    await app.getByRole('button', { name: /^Reisepass/ }).click();
    await app.locator('.pass-stamp').nth(1).waitFor({ timeout: 10000 });
    const stamps = await app.locator('.pass-stamp').allInnerTexts();
    const date = new Date(now - 10 * DAY).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    assert(stamps.length === 2 && stamps.some((s) => s.includes('Kairo') && s.includes(date) && s.includes('Weimarer Republik') && s.includes('Ägypten')), stamps.join(' | '));
    assert(stamps.some((s) => s.includes('New York') && /8 h gelernt/.test(s)), stamps.join(' | '));
    await sleep(900);
    await fits(page, 'Reisepass');
    await shotSettled(page, '64-reisepass');
    return stamps.map((s) => s.replace(/\s+/g, ' ')).join(' | ');
  });

  await check('Wochenrückblick: Bild mit den Zahlen der Woche, lässt sich sichern', async () => {
    await open('statistik');
    const now = await page.evaluate(() => Date.now());
    // In der Seite gerechnet: Dort stellt das Testgerüst den Monat fest ein
    const today = await page.evaluate(() => {
      const d = new Date(Date.now());
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    await changeStored(page, BASE, 'profile', (p) => ({ ...p, days: [{ day: today, correct: 1234, wrong: 66, xp: 900, runs: 3 }], exams: [{ at: now - 1000, subject: 'bio', title: 'Zellen', total: 20, correct: 17, grade: 2, topics: [] }] }));
    await open('statistik');
    await app.getByRole('button', { name: /^Wochenrückblick/ }).click();
    const img = page.locator('.week-picture img');
    await img.waitFor({ timeout: 15000 });
    const alt = await img.getAttribute('alt');
    assert(/1\.234 richtige Antworten/.test(alt) && /1 Lerntag\b/.test(alt) && /Note 2/.test(alt), alt);
    await fits(page, 'Wochenrückblick', '.sheet');
    await shotSettled(page, '65-wochenrueckblick');
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.getByRole('button', { name: 'Bild sichern' }).click()]);
    const png = readFileSync(await file.path());
    assert(png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350, `${png.readUInt32BE(16)} × ${png.readUInt32BE(20)}`);
    // Das Bild ist gezeichnet, nicht leer
    assert(png.length > 60000, `${png.length} Bytes`);
    return `${file.suggestedFilename()}, ${Math.round(png.length / 1024)} kB`;
  });

  await check('Ohne Lerntage gibt es keinen Wochenrückblick', async () => {
    await changeStored(page, BASE, 'profile', (p) => ({ ...p, days: [], exams: [] }));
    await open('statistik');
    await app.getByRole('heading', { name: 'Entwicklung' }).waitFor({ timeout: 10000 });
    assert((await app.getByRole('button', { name: /^Wochenrückblick/ }).count()) === 0, 'leerer Rückblick angeboten');
  });

  await check('Textstelle, Verblassen, Reisepass, Rückblick: keine Fehler, keine Anfragen nach außen', async () => {
    assert(!problems.length, problems.slice(0, 3).join(' | '));
  });
  await context.close();
}
