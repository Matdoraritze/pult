// Lernkarten und Mindmaps über die Oberfläche: lernen, schreiben, sichern, zusammenspielen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHONE, ROOT, assert, check, fits, focus, shotSettled, sleep, until, watch, watchHosts } from '../lib.mjs';

const TEXT = readFileSync(join(ROOT, 'tests/unit/material/verdauung.txt'), 'utf8');

export default async function ({ browser, BASE }) {
  const context = await browser.newContext({ ...PHONE, acceptDownloads: true });
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);
  const button = (name) => page.getByRole('button', { name });
  const seen = () => page.locator('.karte-griff.neu .karte').getAttribute('data-seite');

  await check('Startseite → Lernkarten: Stapel öffnen, Karte dreht sich, Bewertung bringt die nächste', async () => {
    await page.goto(BASE);
    await page.locator('.home .area.tone-karten').click();
    await page.locator('.stapel').first().waitFor();
    await fits(page, 'Übersicht', '#app');
    await page.locator('.stapel').first().click();
    await page.locator('.stand-karte').waitFor();
    await page.locator('.btn-accent').first().click();
    await page.locator('.karte-griff.neu .karte').waitFor();
    assert((await seen()) === 'vorn', 'beginnt nicht mit der Vorderseite');
    const front = await page.locator('.karte-griff.neu .karte').getAttribute('aria-label');
    await page.locator('.karte-griff.neu .karte').click();
    await until(async () => (await seen()) === 'hinten', 2000, 'dreht sich nicht');
    // echte Drehung im Raum, Schrift nicht gespiegelt
    await sleep(700);
    const m = await page.evaluate(() => getComputedStyle(document.querySelector('.karte-griff.neu .karte')).transform);
    assert(m.startsWith('matrix3d') || m.startsWith('matrix(-1'), `keine Drehung: ${m}`);
    await shotSettled(page, 'karten-rueckseite');
    await page.locator('.urteil.sicher').click();
    await until(async () => (await page.locator('.karte-griff.neu .karte').getAttribute('aria-label')) !== front && (await seen()) === 'vorn', 2000, 'keine neue Karte');
  });

  await check('Schnelles Tippen: jede Karte zählt genau einmal', async () => {
    const total = async () => (await page.locator('.lern-stand').textContent()).trim();
    const before = await total();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Space');
      await page.keyboard.press(String((i % 3) + 1));
    }
    // dazu wildes Doppeltippen auf dieselbe Karte: dreht hin und zurück
    await page.locator('.karte-griff.neu .karte').dblclick();
    await sleep(600);
    assert((await page.locator('.karte-griff.neu').count()) === 1, 'mehrere Karten vorn');
    assert((await page.locator('.karte-griff.geht').count()) === 0, 'alte Karten bleiben liegen');
    assert((await seen()) === 'vorn', 'Doppeltippen lässt die Karte halb umgedreht');
    const after = await total();
    assert(before !== after, `Stand bleibt: ${after}`);
    return `${before} → ${after}`;
  });

  await check('Eigener Stapel: anlegen, Karte schreiben, ändern, löschen, nach Neuladen da', async () => {
    await page.goto(`${BASE}#/karten`);
    await button('Neuer Stapel').click();
    await page.fill('#df-name', 'Probe-Stapel');
    await page.selectOption('#df-subject', 'geschichte');
    await page.locator('.sheet button[type=submit]').click();
    await page.locator('.stand-karte, .karten-leer, .empty').first().waitFor();
    if (!(await page.locator('#kf-front').count())) await page.getByRole('button', { name: /Karte (schreiben|hinzufügen|anlegen)|Neue Karte|^Neu$|Hinzufügen/ }).first().click();
    for (const [f, b] of [['Weimarer Republik', '1918 bis 1933'], ['Reichspräsident 1919', 'Friedrich Ebert']]) {
      await page.fill('#kf-front', f);
      await page.fill('#kf-back', b);
      await page.locator('.karten-formular button[type=submit]').click();
      await until(async () => (await page.inputValue('#kf-front')) === '', 2000, 'Formular leert sich nicht');
    }
    await page.keyboard.press('Escape');
    await until(async () => (await page.locator('.sheet').count()) === 0, 2000, 'Blatt bleibt offen');
    await page.locator('.karten-zeile', { hasText: 'Reichspräsident' }).click();
    await page.fill('#kf-back', 'Friedrich Ebert (SPD)');
    await page.locator('.karten-formular button[type=submit]').click();
    await page.getByText('Friedrich Ebert (SPD)').first().waitFor();
    await sleep(500);
    await page.reload();
    await page.getByText('Friedrich Ebert (SPD)').first().waitFor();
    await fits(page, 'Stapel', '#app');
    await page.locator('.karten-zeile', { hasText: 'Weimarer' }).click();
    await page.locator('.karten-formular .btn-danger').click();
    await until(async () => (await page.locator('.karten-zeile').count()) === 1, 3000, 'nicht gelöscht');
    assert((await page.locator('.karten-zeile', { hasText: 'Weimarer' }).count()) === 0, 'falsche Karte gelöscht');
  });

  await check('Mindmap aus Text: Vorschau, Bearbeiten, Ziehen und Zoomen mit Fingern, nach Neuladen gleich', async () => {
    await page.goto(`${BASE}#/mindmaps/neu`);
    await button('Text einfügen').click();
    await page.fill('.mm-text', TEXT);
    await button('Mindmap erstellen').click();
    await page.locator('.mm-vorschau svg').waitFor();
    assert((await page.inputValue('#mm-fach')) === 'bio', 'Fach nicht erkannt');
    await button('Mindmap öffnen').click();
    await page.locator('.mm-knoten').first().waitFor();
    await sleep(700);
    const cdp = await context.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
    const plane = () => page.evaluate(() => {
      const m = new DOMMatrix(getComputedStyle(document.querySelector('.mm-ebene')).transform);
      return { k: m.a, x: m.e, y: m.f };
    });
    const a = await plane();
    await touch('touchStart', [{ x: 60, y: 620 }]);
    for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x: 60 + i * 6, y: 620 - i * 5 }]);
    await touch('touchEnd', []);
    await sleep(700);
    const b = await plane();
    assert(Math.abs(b.x - a.x) > 30, 'Fläche lässt sich nicht schieben');
    await touch('touchStart', [{ x: 150, y: 400 }, { x: 240, y: 400 }]);
    for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x: 150 - i * 6, y: 400 }, { x: 240 + i * 6, y: 400 }]);
    await touch('touchEnd', []);
    await sleep(400);
    const c = await plane();
    assert(c.k > b.k * 1.2, `Zwei Finger vergrößern nicht: ${b.k.toFixed(2)} → ${c.k.toFixed(2)}`);
    await button('Alles zeigen').click();
    await sleep(500);
    const n = await page.locator('.mm-knoten').count();
    assert(n >= 12, `nur ${n} Knoten`);
    await shotSettled(page, 'mindmap');
    await page.reload();
    await page.locator('.mm-knoten').first().waitFor();
    await sleep(400);
    assert((await page.locator('.mm-knoten').count()) === n, 'nach dem Neuladen fehlt etwas');
    return `${n} Knoten`;
  });

  await check('Aus der Mindmap werden Fragen für den Runner und Lernkarten, ohne doppelte beim zweiten Mal', async () => {
    const learn = page.getByRole('button', { name: 'Lernen', exact: true });
    await learn.click();
    await button(/Fragen für den Runner/).click();
    await page.locator('.card-row').first().waitFor();
    const questions = await page.locator('.card-row').count();
    assert(questions >= 3, `nur ${questions} Fragen`);
    await page.goBack();
    await page.locator('.mm-flaeche').waitFor();
    await sleep(500);
    await learn.click();
    assert((await button(/Fragen aktualisieren/).count()) === 1, 'Fragen nicht verknüpft');
    await button(/Lernkarten anlegen/).click();
    await page.locator('.karten-zeile').first().waitFor();
    const cards = await page.locator('.karten-zeile').count();
    assert(cards >= 3, `nur ${cards} Karten`);
    await page.goBack();
    await page.locator('.mm-flaeche').waitFor();
    await sleep(500);
    await learn.click();
    await button(/Lernkarten aktualisieren/).click();
    await page.locator('.karten-zeile').first().waitFor();
    await sleep(400);
    const again = await page.locator('.karten-zeile').count();
    assert(again === cards, `beim zweiten Mal ${again} statt ${cards} Karten`);
    return `${questions} Fragen, ${cards} Karten`;
  });

  await check('Mindmap als Bild und PDF sichern, Druckansicht auf einem Blatt', async () => {
    await page.goBack();
    await page.locator('.mm-flaeche').waitFor();
    await sleep(500);
    const files = [];
    for (const [name, head] of [['Als Bild sichern', [0x89, 0x50]], ['Als PDF sichern', [0x25, 0x50]]]) {
      await button(/^Sichern, Drucken/).click();
      const [d] = await Promise.all([page.waitForEvent('download'), button(name).click()]);
      const data = readFileSync(await d.path());
      assert(data.length > 20000, `${d.suggestedFilename()} hat nur ${data.length} Bytes`);
      assert(head.every((x, i) => data[i] === x) || (data[0] === 0xff && data[1] === 0xd8), `${d.suggestedFilename()} ist keine richtige Datei`);
      files.push(`${d.suggestedFilename()} (${Math.round(data.length / 1024)} kB)`);
      await page.keyboard.press('Escape');
      await sleep(400);
    }
    await page.evaluate(() => (window.print = () => (window.__printed = (window.__printed ?? 0) + 1)));
    await button(/^Sichern, Drucken/).click();
    await page.getByRole('button', { name: 'Drucken', exact: true }).click();
    await until(() => page.evaluate(() => window.__printed), 8000, 'Druckfenster öffnet sich nicht');
    const pdf = await page.pdf({ preferCSSPageSize: true });
    const pages = pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length;
    assert(pages === 1, `Druck braucht ${pages} Seiten`);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await until(async () => (await page.locator('.mm-druck').count()) === 0, 2000, 'Druckansicht bleibt liegen');
    await page.keyboard.press('Escape');
    return files.join(', ');
  });

  await check('Sicherung enthält Lernkarten und Mindmaps und bringt sie auf ein leeres Gerät', async () => {
    await page.goto(`${BASE}#/einstellungen`);
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByText('Sicherung exportieren').click()]);
    const text = readFileSync(await d.path(), 'utf8');
    const { extras } = JSON.parse(text);
    assert(extras.karten && extras.mindmaps, `dabei sind nur ${Object.keys(extras)}`);
    const other = await browser.newContext(PHONE);
    const p = await other.newPage();
    watch(p, problems);
    await p.goto(`${BASE}#/einstellungen`);
    await p.locator('input[type=file][accept*=json]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await sleep(800);
    await p.goto(`${BASE}#/mindmaps`);
    await p.locator('.mm-kachel').first().waitFor();
    await p.goto(`${BASE}#/karten`);
    await p.locator('.stapel', { hasText: 'Probe-Stapel' }).waitFor();
    await other.close();
  });

  await check('Mindmap aus PDF, Foto und abgelegter Datei: auf dem Gerät gelesen, Unlesbares wird gemeldet', async () => {
    const studio = await browser.newPage({ viewport: { width: 1000, height: 1414 } });
    const sheet = (title, parts) => `<body style="font:27px/1.7 Georgia,serif;margin:70px;color:#161616;background:#fff"><h1 style="font-size:44px">${title}</h1>${parts.map(([h, t]) => `<h2 style="font-size:33px;margin:34px 0 8px">${h}</h2><p style="margin:0">${t}</p>`).join('')}</body>`;
    await studio.setContent(sheet('Der Wasserkreislauf', [
      ['Verdunstung', 'Die Sonne erwärmt das Meer. Wasserdampf ist gasförmiges Wasser. Er steigt mit der warmen Luft nach oben.'],
      ['Kondensation', 'Als Kondensation bezeichnet man den Übergang vom Gas zur Flüssigkeit. In kalter Höhe entstehen Wolken aus kleinen Tropfen.'],
      ['Niederschlag', 'Niederschlag ist Wasser, das als Regen, Schnee oder Hagel zur Erde fällt.'],
    ]));
    const pdf = { name: 'Wasser.pdf', mimeType: 'application/pdf', buffer: await studio.pdf({ width: '1000px', height: '1414px', printBackground: true }) };
    await studio.setContent(sheet('Der Vulkan', [
      ['Aufbau', 'Die Magmakammer ist ein Hohlraum mit geschmolzenem Gestein. Der Schlot verbindet sie mit dem Krater.'],
      ['Ausbruch', 'Lava ist geschmolzenes Gestein an der Oberfläche. Sie kann über 1000 Grad heiß sein.'],
    ]));
    const foto = { name: 'Vulkan.jpg', mimeType: 'image/jpeg', buffer: await studio.screenshot({ type: 'jpeg', quality: 88 }) };
    await studio.close();
    const from = async (load, words) => {
      await page.goto(`${BASE}#/mindmaps`);
      await page.goto(`${BASE}#/mindmaps/neu`);
      await page.locator('#app .upload').waitFor();
      await load();
      await page.locator('.mm-text').waitFor({ timeout: 90000 });
      const text = await page.inputValue('.mm-text');
      for (const w of words) assert(text.includes(w), `„${w}“ fehlt in: ${text.slice(0, 200)}`);
      await button('Mindmap erstellen').click();
      await page.locator('.mm-vorschau svg').waitFor();
      return page.locator('.mm-vorschau rect').count();
    };
    const files = page.locator('.upload input[type=file]');
    const a = await from(() => files.setInputFiles([pdf]), ['Verdunstung', 'Kondensation', 'Niederschlag']);
    const b = await from(() => files.setInputFiles([foto]), ['Magmakammer', 'Lava']);
    // vom Schreibtisch gezogen: eine Textdatei, daneben etwas, das keine Seite ist
    const c = await from(
      () => page.evaluate((text) => {
        const data = new DataTransfer();
        data.items.add(new File([text], 'Verdauung.txt', { type: 'text/plain' }));
        data.items.add(new File([new Uint8Array(400)], 'Kaputt.pdf', { type: 'application/pdf' }));
        document.querySelector('#app .upload').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
      }, TEXT),
      ['Verdauung'],
    );
    assert(Math.min(a, b, c) >= 4, `zu wenige Knoten: ${a}, ${b}, ${c}`);
    await page.goBack();
    await page.goto(`${BASE}#/mindmaps/neu`);
    await files.setInputFiles([{ name: 'Kaputt.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(400) }]);
    await page.locator('.notice-error', { hasText: '„Kaputt.pdf“ ist beschädigt' }).waitFor({ timeout: 20000 });
    return `Knoten: PDF ${a}, Foto ${b}, Datei ${c}`;
  });

  await check('Keine Fehler, nichts verlässt das Gerät', async () => {
    assert(!problems.length, problems.slice(0, 5).join('\n      '));
  });
  await context.close();
}
