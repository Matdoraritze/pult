// Lernreise: Ziel suchen, Flugzeit, Etappen über mehrere Tage, Lernuhr, Ankunft, Globus mit Maus, Tastatur und Fingern.
import { PHONE, assert, check, endRun, fits, focus, info, offlineReady, playFast, shiftableClock, shot, shotSettled, skip, sleep, stored, until, watch, watchHosts } from '../lib.mjs';

const MIN = 60000;

export default async function ({ browser, BASE }) {
  const context = await browser.newContext(PHONE);
  await context.addInitScript(shiftableClock);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);
  const trip = async () => (await stored(page, 'reise'))?.data.trip;
  const open = async (hash) => {
    await page.goto(`${BASE}#/${hash}`);
    if (hash === 'reise') await page.locator('.world canvas').waitFor({ timeout: 30000 });
    else await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  };

  await check('Reise planen: Orte suchen, Entfernung und Flugzeit stimmen', async () => {
    await open('');
    await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: /^Sammlung/ }).click();
    await page.getByRole('button', { name: 'Lernreise', exact: true }).click();
    await page.locator('.world canvas').waitFor({ timeout: 30000 });
    const pick = async (row, text, name) => {
      await page.locator('.route-pick .row').filter({ hasText: row }).click();
      await page.getByLabel('Stadt oder Land').fill(text);
      await page.locator('.city-sheet').getByRole('button', { name }).first().click();
    };
    await pick('Start', 'berl', /^Berlin/);
    await pick('Ziel', 'new yor', /^New York/);
    const facts = await page.locator('.flight').innerText();
    // Luftlinie Berlin–New York: rund 6 390 km, dazu 30 Minuten bei 850 km/h: 8 Stunden
    const km = Number(facts.match(/([\d.]+) km/)[1].replace('.', ''));
    assert(Math.abs(km - 6390) < 30, `${km} km`);
    assert(/etwa 8 h/.test(facts), facts);
    await page.getByText(/kein Flugplan/).waitFor();
    await sleep(1600);
    await shotSettled(page, '44-reise-planen');
    await fits(page, 'Reise planen');
    await page.getByRole('button', { name: 'Reise nach New York beginnen' }).click();
    await page.getByRole('progressbar', { name: 'Fortschritt der Reise' }).waitFor();
    return facts.replace(/\s+/g, ' ');
  });

  await check('Eine Runde bringt die Reise weiter, auch nach dem Neuladen', async () => {
    await open('');
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Runde startet nicht');
    await playFast(page, 30);
    assert((await info(page)).correct > 0, 'keine Antwort in der Runde');
    await endRun(page);
    await page.locator('.trip-line').waitFor();
    await shot(page, '45-reise-nach-der-runde');
    const t = await trip();
    assert(t.done >= 25 && t.done < 120, `${t.done} s gebucht`);
    await page.reload();
    await open('reise');
    assert((await trip()).done === t.done, 'Fortschritt nach dem Neuladen anders');
    return `${Math.round(t.done)} s gutgeschrieben`;
  });

  await check('Am nächsten Tag geht es weiter: Lernuhr, Etappe mit Stempel, Pause', async () => {
    await skip(page, 24 * 60 * MIN);
    await page.reload();
    await open('reise');
    const before = (await trip()).done;
    await page.getByRole('button', { name: 'Lernuhr starten' }).click();
    // Seite zu, 40 Minuten vergehen
    await skip(page, 40 * MIN);
    await page.reload();
    await page.getByRole('region', { name: 'Lernuhr' }).getByRole('button', { name: 'Fertig' }).click();
    await page.getByRole('button', { name: '40 min eintragen' }).click();
    await until(async () => Math.abs((await trip()).done - before - 2400) < 2, 5000, async () => `gebucht ${(await trip()).done - before} s`);
    const t = await trip();
    assert(Object.keys(t.days).length === 2, `Lerntage ${JSON.stringify(t.days)}`);
    assert(t.stops.length === 1, `${t.stops.length} Zwischenstopps`);
    await sleep(2600);
    await shotSettled(page, '46-reise-etappe');
    await fits(page, 'Reise unterwegs');
    // Pause: Runden zählen nicht
    await page.getByRole('button', { name: 'Reise anpassen' }).click();
    await page.getByRole('button', { name: 'Reise pausieren' }).click();
    await page.getByText('Die Reise macht Pause.').waitFor();
    await page.getByRole('button', { name: 'Fortsetzen', exact: true }).click();
  });

  await check('Ankommen: Eintrag im Reisebuch, danach geht es von dort weiter', async () => {
    // Uhr abends anwerfen und den Rest an einem Stück lernen
    await page.getByRole('button', { name: 'Lernuhr starten' }).click();
    await skip(page, 9 * 60 * MIN);
    await page.reload();
    await page.getByRole('region', { name: 'Lernuhr' }).getByRole('button', { name: 'Fertig' }).click();
    await page.getByRole('button', { name: /eintragen$/ }).first().click();
    // Erst landet das Flugzeug, dann kommt die Karte mit dem Stempel
    const landing = page.getByText('Landeanflug auf New York');
    const title = page.getByRole('heading', { name: 'Angekommen in New York' });
    await landing.waitFor();
    assert((await title.count()) === 0, 'Karte schon vor der Landung');
    await title.waitFor();
    assert((await landing.count()) === 0, 'Landeanflug steht noch da');
    await until(async () => Math.abs((await trip()).shown - (await trip()).done) < 1, 4000, 'Landung nicht gemerkt');
    await sleep(2500);
    await shotSettled(page, '47-reise-angekommen');
    await fits(page, 'Reise angekommen');

    // Noch mal ansehen – und dabei an der Kugel drehen: Gelandet wird trotzdem
    await page.getByRole('button', { name: 'Landung noch mal ansehen' }).click();
    await landing.waitFor();
    await page.locator('.world canvas').hover();
    await page.mouse.wheel(0, 120);
    await title.waitFor({ timeout: 15000 });
    assert(await title.evaluate((el) => el === document.activeElement), 'Tastatur steht nach der Landung im Leeren');

    // Beim nächsten Öffnen ist die Reise schon angekommen, auch mit weniger Bewegung: kein Anflug, alles bedienbar
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await open('reise');
    await title.waitFor();
    assert((await landing.count()) === 0, 'landet nach dem Neuladen noch einmal');
    assert((await page.locator('.stamper').count()) === 0, 'Stempel bewegt sich trotz weniger Bewegung');
    assert((await page.locator('.arrival').evaluate((el) => getComputedStyle(el).position)) === 'static', 'Karte liegt über der Seite');
    await fits(page, 'Reise angekommen, ruhig');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: 'Weiterfliegen' }).click();
    await page.locator('.route-pick .row').filter({ hasText: 'New York' }).waitFor();
    const book = (await stored(page, 'reise')).data;
    assert(!book.trip && book.past.length === 1 && book.past[0].to === 'New York', JSON.stringify(book.past));
  });

  await check('Globus und Karte: Finger, Maus und Tastatur, Auskunft zum angetippten Ort', async () => {
    const canvas = page.locator('.world canvas');
    const picture = async (p = canvas) => (await p.screenshot()).toString('base64');
    const cdp = await context.newCDPSession(page);
    await sleep(900);
    let last = await picture();
    const changed = async (what, el = canvas) => {
      await sleep(700);
      const now = await picture(el);
      assert(now !== last, `${what} bewegt nichts`);
      last = now;
    };
    const b = await canvas.boundingBox();
    const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch('touchStart', [[cx, cy]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - i * 11, cy + i * 3]]);
    await touch('touchEnd', []);
    await sleep(1200);
    await changed('Wischen');
    await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - 30 - i * 8, cy], [cx + 30 + i * 8, cy]]);
    await touch('touchEnd', []);
    await changed('Aufziehen mit zwei Fingern');
    for (const button of ['Verkleinern', 'Vergrößern']) {
      await page.getByRole('button', { name: button }).click();
      await changed(button);
    }
    await canvas.focus();
    await page.keyboard.press('ArrowLeft');
    await changed('Pfeiltaste');
    // Wie weit das Wischen ausschwingt, hängt vom Tempo ab. Liegt gerade Meer in der Mitte, nach Westen weiter bis zum nächsten Land
    const place = page.locator('.place');
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press('Enter');
      if (await place.waitFor({ timeout: 1000 }).then(() => true, () => false)) break;
      await page.keyboard.press('ArrowLeft');
      await sleep(400);
    }
    await place.waitFor({ timeout: 1000 });
    await shotSettled(page, '48-reise-ort');

    const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE', colorScheme: 'dark' });
    const p = await desk.newPage();
    focus(p);
    watch(p, problems);
    watchHosts(p, problems);
    await p.goto(`${BASE}#/reise`);
    const wide = p.locator('.world canvas');
    await wide.waitFor({ timeout: 30000 });
    await sleep(1200);
    last = await picture(wide);
    const w = await wide.boundingBox();
    await p.mouse.move(w.x + w.width / 2, w.y + w.height / 2);
    await p.mouse.down();
    await p.mouse.move(w.x + w.width / 2 + 140, w.y + w.height / 2 + 20, { steps: 8 });
    await p.mouse.up();
    await sleep(1200);
    await changed('Ziehen mit der Maus', wide);
    await p.mouse.wheel(0, -400);
    await changed('Mausrad', wide);
    await p.getByRole('button', { name: 'Karte', exact: true }).click();
    await changed('Umschalten auf die Karte', wide);
    await shotSettled(p, '49-reise-karte-desktop');
    await desk.close();
    focus(page);
  });

  await check('Weltkarte ohne Netz: nach dem ersten Besuch da, sonst eine klare Meldung', async () => {
    await offlineReady(page);
    await until(() => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).some((r) => /Reise-.*\.js/.test(r.url))))).includes(true)), 60000, 'Weltkarte nicht im Offline-Speicher');
    await context.setOffline(true);
    await page.reload();
    await page.locator('.world canvas').waitFor({ timeout: 30000 });
    await context.setOffline(false);

    const bare = await browser.newContext({ ...PHONE, serviceWorkers: 'block' });
    const p = await bare.newPage();
    focus(p);
    await p.route(/Reise-.*\.js/, (r) => r.abort());
    await p.goto(`${BASE}#/reise`);
    await p.getByText('Die Weltkarte fehlt noch').waitFor({ timeout: 15000 });
    await p.unroute(/Reise-.*\.js/);
    await p.getByRole('button', { name: 'Noch einmal versuchen' }).click();
    await p.locator('.world canvas').waitFor({ timeout: 30000 });
    await bare.close();
    focus(page);
  });

  await check('Lernreise: keine Fehler in der Konsole, keine Kartendienste', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await context.close();
}
