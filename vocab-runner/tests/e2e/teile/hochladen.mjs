// Lernmaterial hochladen, der Weg von der Datei bis zum Speichern: Textdateien in alten und neuen Kodierungen, ungeeignete
// und doppelte Dateien, große PDF-Dateien, Seiten ohne Text, Vorschau. Gespeichert wird erst nach der Bestätigung.
import { PHONE, assert, check, focus, shotSettled, until, watch } from '../lib.mjs';

const AUGE = `Das Auge

Bau des Auges
Das Auge ist ein Sinnesorgan, mit dem wir Licht wahrnehmen. Die Hornhaut ist die durchsichtige vordere Schicht des Auges. Hinter der Hornhaut befindet sich die Iris. Der Glaskörper füllt das Innere des Auges aus. Er besteht zu 98 Prozent aus Wasser.

Die Netzhaut
Auf der Netzhaut liegen etwa 126 Millionen Sehzellen. Die Stäbchen sind für das Hell-Dunkel-Sehen zuständig. Die Zapfen ermöglichen das Farbensehen. Der gelbe Fleck ist die Stelle des schärfsten Sehens.

Sehfehler
Bei Kurzsichtigkeit ist der Augapfel zu lang. Kurzsichtigkeit wird mit einer Zerstreuungslinse korrigiert. Weitsichtigkeit wird mit einer Sammellinse korrigiert.`;
const BODEN = `Der Boden
Boden ist die oberste, belebte Schicht der Erdkruste. Humus ist die abgestorbene organische Substanz des Bodens. Regenwürmer lockern den Boden auf. Saurer Regen schädigt die Bäume, weil er wichtige Nährstoffe aus dem Boden löst. Süßwasser macht nur etwa 3 Prozent des Wassers auf der Erde aus.`;
const latin = (s) => Buffer.from(s, 'latin1');
const utf16 = (s) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')]);
const txt = (name, buffer) => ({ name, mimeType: 'text/plain', buffer: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer) });

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const upload = page.locator('input[type=file][multiple]');
  const next = page.locator('.start-bar .btn');
  const rows = page.locator('.page-row');
  const errors = async () => (await page.locator('.notice-error').allTextContents()).join(' ');
  /** gespeicherte Materialien, direkt aus der Datenbank */
  const saved = () =>
    page.evaluate(
      () =>
        new Promise((ok, no) => {
          const r = indexedDB.open('vocab-runner');
          r.onerror = () => no(r.error);
          r.onsuccess = () => {
            const all = r.result.transaction('kv').objectStore('kv').getAllKeys();
            all.onsuccess = () => (r.result.close(), ok(all.result.filter((k) => String(k).startsWith('material:')).length));
          };
        }),
    );
  const start = async (hash) => {
    await page.goto(`${BASE}?grafik=low#/`);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${BASE}?grafik=low${hash}`);
    await page.locator('.upload').waitFor({ timeout: 60000 });
  };
  const ready = (n) => until(async () => (await rows.count()) === n && (await next.isEnabled()) && /ansehen|Weiter/.test(await next.textContent()), 30000, async () => `nicht fertig: ${await rows.count()} Seiten, „${await next.textContent()}“, ${await errors()}`);
  const textOf = async (i) => {
    await rows.nth(i).click();
    const t = await page.locator('.sheet .page-text').inputValue();
    await page.locator('.sheet').getByRole('button', { name: 'Fertig' }).click();
    await page.locator('.sheet .page-text').waitFor({ state: 'detached', timeout: 3000 });
    return t;
  };

  await check('Textdateien: UTF-8, Windows und UTF-16 mit allen Umlauten, vollständig bis zum letzten Satz', async () => {
    await start('#/hochladen/bio');
    await upload.setInputFiles([txt('Auge.txt', AUGE), txt('Boden Windows.txt', latin(BODEN)), txt('Boden Editor.txt', utf16(BODEN.replace('Der Boden', 'Der Waldboden').replace(/Boden ist .*?\. /, '')))]);
    await ready(3);
    assert((await textOf(0)) === AUGE, 'UTF-8 verändert');
    assert((await textOf(1)) === BODEN, `Windows-Text: ${(await textOf(1)).slice(0, 120)}`);
    assert(/Nährstoffe.*Süßwasser.*Erde aus\.$/.test(await textOf(2)), 'UTF-16 unvollständig');
    return await next.textContent();
  });

  await check('Ungeeignete Dateien: jede wird genannt, mit einem Weg, der klappt – die guten bleiben', async () => {
    const before = await rows.count();
    await upload.setInputFiles([
      txt('Leer.txt', ''),
      { name: 'Referat.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK\u0003\u0004abc') },
      { name: 'Kaputt.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(900, 7) },
      { name: 'Halb.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<') },
      { name: 'Ton.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(500, 3) },
      txt('Programm.txt', Buffer.from(Array.from({ length: 600 }, (_, i) => i % 23))),
      txt('Auge Kopie.txt', AUGE),
    ]);
    await until(async () => (await page.locator('.problem').count()) === 7, 15000, async () => `Hinweise: ${await errors()}`);
    const t = await errors();
    for (const [name, hint] of [['Leer.txt', /leer/], ['Referat.docx', /als PDF/], ['Kaputt.pdf', /beschädigt/], ['Halb.pdf', /nicht öffnen/], ['Ton.mp3', /Bilder, PDF- und Textdateien/], ['Programm.txt', /keine Textdatei/], ['Auge Kopie.txt', /schon in der Liste/]]) assert(t.includes(name) && hint.test(t), `${name}: ${t}`);
    assert((await rows.count()) === before, 'gute Seiten verloren');
    await shotSettled(page, '45-hochladen-hinweise');
  });

  await check('Vorschau: ändern, löschen, ergänzen, benennen – gespeichert ist noch nichts, auch nicht nach dem Neuladen', async () => {
    const before = await saved();
    await next.click();
    await page.locator('.card-list').first().waitFor({ timeout: 8000 });
    assert(/Noch ist nichts gespeichert/.test(await page.locator('.subtitle').textContent()), 'Hinweis fehlt');
    const count = await page.locator('.card-row').count();
    assert(count >= 12, `nur ${count} Fragen`);
    await page.getByLabel('Name des Materials').fill('Auge und Boden');
    // erste löschen, zweite ändern, dritte abwählen, eine ergänzen
    const first = await page.locator('.card-q').first().textContent();
    await page.locator('.card-main').first().click();
    await page.locator('.sheet').getByRole('button', { name: 'Löschen' }).click();
    await until(async () => (await page.locator('.card-row').count()) === count - 1, 3000, 'nicht gelöscht');
    await page.locator('.card-main').nth(0).click();
    await page.getByLabel('Richtige Antwort').fill('Meine Antwort');
    await page.locator('.sheet').getByRole('button', { name: 'Sichern' }).click();
    await page.locator('.card-row .check').nth(1).click();
    await page.getByRole('button', { name: /Eigene Frage/ }).click();
    await page.getByLabel('Frage', { exact: true }).fill('Womit hört man?');
    await page.getByLabel('Richtige Antwort').fill('Mit dem Ohr');
    await page.getByLabel('Falsche Antwort 1').fill('Mit dem Auge');
    await page.getByLabel('Falsche Antwort 2').fill('Mit der Nase');
    await page.locator('.sheet').getByRole('button', { name: 'Sichern' }).click();
    await until(async () => (await page.locator('.card-row').count()) === count, 3000, 'eigene Frage fehlt');
    await shotSettled(page, '46-vorschau');
    await page.reload();
    await until(async () => (await page.locator('.card-row').count()) === count, 30000, async () => `nach dem Neuladen ${await page.locator('.card-row').count()} statt ${count}`);
    const t = await page.locator('.screen').last().textContent();
    assert(t.includes('Meine Antwort') && t.includes('Womit hört man?') && !(await page.locator('.card-q').allTextContents()).includes(first), 'Änderungen verloren');
    assert((await page.locator('.card-row.off').count()) === 1, 'Auswahl verloren');
    assert((await page.getByLabel('Name des Materials').inputValue()) === 'Auge und Boden', 'Name verloren');
    assert((await saved()) === before, 'schon vor der Bestätigung gespeichert');
    return `${count} Fragen`;
  });

  await check('Text in der Vorschau korrigieren: neue Fragen, eigene Änderungen bleiben, Browser-Zurück führt zu den Seiten', async () => {
    await page.goBack();
    await rows.first().waitFor({ timeout: 5000 });
    await rows.nth(0).click();
    const area = page.locator('.sheet .page-text');
    await area.fill((await area.inputValue()).replace('98 Prozent', '97 Prozent'));
    await page.locator('.sheet').getByRole('button', { name: 'Fertig' }).click();
    await ready(3);
    await next.click();
    await page.locator('.card-list').first().waitFor({ timeout: 8000 });
    const t = await page.locator('.screen').last().textContent();
    assert(t.includes('Meine Antwort') && t.includes('Womit hört man?'), 'eigene Änderungen verloren');
    assert(/97/.test(t) && !/\b98\b/.test(t.replace(/Meine Antwort/g, '')), 'Korrektur kommt in den Fragen nicht an');
  });

  await check('Speichern: genau ein Material, alles drin; dieselben Seiten noch einmal nur nach Rückfrage', async () => {
    const before = await saved();
    const label = await next.textContent();
    assert(/^\d+ Fragen speichern$/.test(label.trim()), label);
    await next.click();
    await page.waitForURL(/#\/material\//, { timeout: 8000 });
    await page.getByRole('heading', { name: 'Auge und Boden' }).waitFor({ timeout: 5000 });
    await until(async () => (await saved()) === before + 1, 5000, 'nicht gespeichert');
    await start('#/hochladen/bio');
    assert((await rows.count()) === 0, 'alter Entwurf noch da');
    await upload.setInputFiles([txt('Auge neu.txt', `${AUGE}\n`)]);
    await ready(1);
    assert(/schon als „Auge und Boden“ in Biologie/.test(await page.locator('.upload').textContent()), 'vorhandenes Material nicht erkannt');
    await next.click();
    await page.locator('.card-list').first().waitFor({ timeout: 8000 });
    await next.click();
    await page.locator('.sheet').getByText('Noch einmal speichern?').waitFor({ timeout: 3000 });
    await shotSettled(page, '47-schon-vorhanden');
    await page.locator('.sheet').getByRole('button', { name: 'Abbrechen' }).click();
    assert((await saved()) === before + 1, 'doppelt gespeichert');
  });

  const studio = await phone.newPage();
  await studio.setViewportSize({ width: 600, height: 800 });
  const pdf = async (name, body) => {
    await studio.setContent(`<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px/1.4 Arial}.p{height:800px;padding:40px;box-sizing:border-box;page-break-after:always}</style>${body}`);
    return { name, mimeType: 'application/pdf', buffer: await studio.pdf({ width: '600px', height: '800px', printBackground: true }) };
  };
  const town = (i) => `<div class="p"><h2>Kapitel ${i}</h2><p>Die Stadt Nummer ${i} ist ein Handelsplatz am Fluss. Im Jahr ${1200 + i} erhielt die Stadt Nummer ${i} das Marktrecht. Die Bürger bauten eine Mauer, weil sie Angriffe fürchteten.</p></div>`;

  await check('Große PDF-Dateien: Bereich wählen, zwei nacheinander, Rest mit derselben Datei nachholen', async () => {
    const big = await pdf('Stadtbuch.pdf', Array.from({ length: 16 }, (_, i) => town(i + 1)).join(''));
    const other = await pdf('Landbuch.pdf', Array.from({ length: 14 }, (_, i) => town(i + 101)).join(''));
    await start('#/hochladen/geschichte');
    await upload.setInputFiles([big, other]);
    for (const [name, to] of [['Stadtbuch', 3], ['Landbuch', 2]]) {
      const sheet = page.locator('.sheet').filter({ hasText: `„${name}“` });
      await sheet.waitFor({ timeout: 20000 });
      await sheet.getByLabel('bis').fill('60');
      assert(!(await sheet.getByRole('button', { name: /lesen/ }).isEnabled()), 'zu großer Bereich erlaubt');
      await sheet.getByLabel('bis').fill(String(to));
      await sheet.getByRole('button', { name: `${to} Seiten lesen` }).click();
      await sheet.waitFor({ state: 'detached', timeout: 5000 });
    }
    await ready(5);
    await upload.setInputFiles([big]);
    const sheet = page.locator('.sheet').filter({ hasText: '„Stadtbuch“' });
    await sheet.waitFor({ timeout: 20000 });
    assert((await sheet.getByLabel('von').inputValue()) === '4', 'macht nicht hinter der letzten Seite weiter');
    await sheet.getByLabel('bis').fill('5');
    await sheet.getByRole('button', { name: '2 Seiten lesen' }).click();
    await ready(7);
    const names = await page.locator('.page-row .row-title').allTextContents();
    assert(new Set(names).size === 7, names.join(', '));
  });

  await check('Langer Text: in Teile gegliedert, Anfang, Mitte und Ende sind dabei und haben Fragen', async () => {
    const long = Array.from({ length: 90 }, (_, i) => `Abschnitt ${i + 1}\n\nDie Burg Nummer ${i + 1} ist ein Bauwerk aus Stein auf einem Hügel am Fluss. Im Jahr ${1100 + i} zerstörte ein Feuer die Burg Nummer ${i + 1}. Danach errichteten die Handwerker dort eine Kirche für die Gemeinde.`).join('\n\n');
    await start('#/hochladen/geschichte');
    await upload.setInputFiles([txt('Burgen.txt', long)]);
    await until(async () => (await rows.count()) >= 3 && /ansehen/.test(await next.textContent()), 40000, 'nicht fertig');
    const n = await rows.count();
    let whole = '';
    for (let i = 0; i < n; i++) whole += await textOf(i);
    assert(whole.replace(/\s+/g, ' ') === long.replace(/\s+/g, ' '), 'beim Teilen ging Text verloren');
    await next.click();
    await page.locator('.card-list').first().waitFor({ timeout: 15000 });
    const more = page.getByRole('button', { name: /^Weitere/ });
    while (await more.count()) await more.click();
    const t = (await page.locator('.card-q, .card-a').allTextContents()).join(' ');
    const seen = [1, 45, 90].filter((i) => t.includes(`Nummer ${i} `) || t.includes(String(1099 + i)));
    assert(seen.length === 3, `Fragen nur zu Abschnitt ${seen}`);
    return `${n} Teile, ${await page.locator('.card-row').count()} Fragen`;
  });

  await check('Englischer Text: ehrlicher Hinweis statt erfundener Fragen, eigene Fragen möglich', async () => {
    await start('#/hochladen/geo');
    await upload.setInputFiles([txt('Water.txt', 'The water cycle describes how water moves between the oceans, the atmosphere and the land. The sun heats the water in the oceans and lakes. As a result, water evaporates and rises into the air as water vapour. When the air cools down, the vapour condenses and forms clouds.')]);
    await ready(1);
    assert(/Text auf Englisch/.test(await page.locator('.upload').textContent()), 'kein Hinweis auf die Sprache');
    await next.click();
    await page.getByText('Aus diesem Text ließen sich keine Fragen bilden').waitFor({ timeout: 5000 });
    assert(/Ohne Fragen speichern/.test(await next.textContent()), await next.textContent());
  });

  await check('Hochladen: nichts ragt über den Rand, keine Fehler in der Konsole', async () => {
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(over <= 0, `${w}×${h}: ${over} px zu breit`);
    }
    assert(!problems.length, problems.slice(0, 4).join(' | '));
  });
  await phone.close();
}
