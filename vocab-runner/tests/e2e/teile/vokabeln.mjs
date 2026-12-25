// Handy: Vokabeln verwalten, Foto-Import, Einstellungen, Figuren, Start ohne Netz, neue Version, Wechsel auf https://.
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { DIST, MIME, MOVE, PAGE_HTML, PAGE_PAIRS, PHONE, SUB, assert, check, clearTrack, focus, info, offlineReady, record, recorded, shot, shotSettled, sleep, stored, until, watch } from '../lib.mjs';

export default async function ({ browser, server, BASE }) {
  const phone = await browser.newContext(PHONE);
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const cdp = await phone.newCDPSession(page);
  await page.goto(BASE);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });

  const count = async () => Number((await page.locator('.subtitle').first().textContent()).match(/(\d+)\s+Vokabel/)?.[1] ?? NaN);

  await check('Vokabel eintippen', async () => {
    await page.getByRole('button', { name: /^Fach: Vokabeln, Englisch – Starter/ }).click();
    await page.getByRole('button', { name: 'Listen verwalten' }).click();
    await page.locator('#app').getByText('Englisch – Starter', { exact: true }).click();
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
    await until(async () => (await count()) === n + 4, 3000, async () => `Anzahl stimmt nicht (${await count()})`);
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
    const rows = await page.$$eval('#app .review-row', (rs) => rs.map((r) => [...r.querySelectorAll('input')].map((i) => i.value)));
    const hits = PAGE_PAIRS.filter(([a, b]) => rows.some(([t, tr]) => t === a && tr === b)).length;
    assert(hits >= PAGE_PAIRS.length - 1, `nur ${hits}/${PAGE_PAIRS.length} richtig erkannt: ${JSON.stringify(rows)}`);
    await page.getByRole('button', { name: /übernehmen/ }).click();
    // station, platform, journey stehen schon in der Beispielliste und werden nicht doppelt angelegt
    await until(async () => (await count()) >= n + PAGE_PAIRS.length - 4, 5000, async () => `nicht übernommen (${n} → ${await count()})`);
    return `Ecke verschoben, ${hits}/${PAGE_PAIRS.length} exakt, ${(await count()) - n} neu`;
  });

  await check('Einstellungen und Vokabeln bleiben nach Neuladen erhalten', async () => {
    const n = await count();
    await page.goto(`${BASE}#/einstellungen`);
    await page.getByRole('button', { name: 'Mehr' }).first().click();
    await page.getByRole('button', { name: 'Mehr' }).first().click();
    await page.getByText('12 s', { exact: true }).waitFor({ timeout: 2000 });
    await sleep(500); // Speichern ist leicht verzögert
    await page.reload();
    await page.getByText('12 s', { exact: true }).waitFor({ timeout: 10000 });
    await page.goto(`${BASE}#/listen/sample-en-de`);
    await until(async () => (await count()) === n, 10000, 'Vokabeln verloren');
    await shotSettled(page, '09-liste');
  });

  await check('„Mit dieser Liste spielen“ fragt aus der Liste, auch wenn ein anderes Fach gewählt war', async () => {
    await page.goto(`${BASE}#/lernen`);
    await page.locator('#app').getByRole('button', { name: /^Geografie/ }).first().click();
    await page.goto(`${BASE}#/listen/sample-en-de`);
    await page.locator('#app').getByRole('button', { name: 'Mit dieser Liste spielen' }).click();
    const asked = () => page.evaluate(() => window.__engine.sim?.plan?.gates.find((g) => g.question)?.question.prompt);
    await until(asked, 30000, 'keine Frage');
    const { entries } = await stored(page, 'list:sample-en-de');
    const word = await asked();
    assert(entries.some((e) => e.term === word || e.translation === word), `Frage aus einem anderen Fach: „${word}“`);
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 30000 });
    return word;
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
    await until(async () => (await info(page)).character === 'ben', MOVE, 'Bühne zeigt die Figur nicht');
    await page.getByRole('button', { name: /Freischalten/ }).click();
    await page.getByRole('button', { name: 'Ausgewählt' }).waitFor({ timeout: 3000 });
    await page.getByText(/Ben ist freigeschaltet/).waitFor({ timeout: 3000 });
    assert((await wallet()) === 1000 - 250 + 25 + 10, `nach dem Kauf ${await wallet()} Münzen`); // Preis, Trophäen „Neuer Look“ und „Erster Lauf“ (oben gutgeschrieben)
    await sleep(600);
    await shot(page, '18-figuren');
    await page.reload();
    await page.getByRole('button', { name: 'Ausgewählt' }).waitFor({ timeout: 30000 });
    await until(() => page.evaluate(() => window.__engine?.debugInfo().character === 'ben'), 30000, 'Figur nach dem Neuladen verloren');
    // zurück zu Juna und wieder zu Ben
    await page.getByRole('option', { name: /Juna/ }).click();
    await page.getByRole('button', { name: 'Auswählen' }).click();
    await page.goto(`${BASE}#/`);
    await until(async () => (await info(page)).character === 'juna', MOVE, 'Wechsel wirkt nicht');
    await page.goto(`${BASE}#/figuren`);
    await page.getByRole('option', { name: /Ben/ }).click();
    await page.getByRole('button', { name: 'Auswählen' }).click();
    await page.getByRole('button', { name: 'Zurück', exact: true }).click();
    await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Start' }).click();
    await page.click('.play-btn:not([disabled])');
    await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel startet nicht');
    assert((await info(page)).character === 'ben', 'im Lauf eine andere Figur');
    // Laufen, Springen, Rutschen mit der neuen Figur
    await clearTrack(page);
    await record(page);
    await page.keyboard.press('ArrowUp');
    await until(async () => (await recorded(page)).airAt > 0, MOVE, 'springt nicht');
    await until(async () => !(await info(page)).airborne, MOVE, 'landet nicht');
    await page.keyboard.press('ArrowDown');
    await until(async () => (await recorded(page)).slideAt > 0, MOVE, 'rutscht nicht');
    await shot(page, '19-lauf-mit-ben');
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 10000 });
    return 'Ben für 250 Münzen, Nova gesperrt';
  });

  await check('Start ohne Netz (Service Worker)', async () => {
    await page.goto(BASE);
    await offlineReady(page);
    await sleep(1500);
    await phone.setOffline(true);
    await page.reload();
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 30000 });
    // Bereiche, die erst beim Öffnen laden, liegen ebenfalls schon auf dem Gerät – samt Fragen aus einem anderen Fach
    for (const [route, there] of [
      ['#/quiz', '.option'],
      ['#/pruefung', '.start-bar .btn-primary'],
      ['#/fehler', '.tone-fehler .empty, .tone-fehler .answer'],
    ]) {
      await page.goto(`${BASE}${route}`);
      await page.locator(there).first().waitFor({ timeout: 10000 });
    }
    // Zu Vokabeln gibt es nichts frei zu erklären: ein Fach mit eigenen Fragen wählen
    await page.goto(`${BASE}#/muendlich`);
    await page.getByRole('button', { name: 'Biologie' }).click();
    await page.locator('.start-bar .btn-primary').click();
    await page.locator('textarea.desk-field').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Mündliche Prüfung unterbrechen' }).click();
    await page.locator('.sheet').getByRole('button', { name: 'Später fortsetzen' }).click();
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 30000 });
    await phone.setOffline(false);
  });

  await check('Neue Version wird gleich beim Start übernommen (Service Worker)', async () => {
    const names = () => page.evaluate(async () => (await caches.keys()).filter((k) => /^vocab-runner-\d/.test(k)));
    const old = await names();
    server.replace.set('sw.js', readFileSync(join(DIST, 'sw.js'), 'utf8').replace(/const VERSION = '[^']+'/, "const VERSION = '99.0.0-test'"));
    await page.reload();
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    // Die 3D-Bühne läuft weiter: Ohne ausdrückliche Nachfrage der App verschiebt der Browser die Suche minutenlang.
    const t0 = Date.now();
    await until(async () => (await names()).join() === 'vocab-runner-99.0.0-test', 15000, `alte Fassung bleibt aktiv: ${old}`);
    server.replace.delete('sw.js');
    return `nach ${((Date.now() - t0) / 1000).toFixed(1)} s`;
  });

  await check('Vokabeln: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    const real = problems.filter((p) => !/ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(p)); // absichtlich ohne Netz
    assert(!real.length, real.slice(0, 5).join(' | '));
  });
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
    focus(p);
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
}
