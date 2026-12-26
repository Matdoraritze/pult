// Sich zurechtfinden: Rückwege führen dorthin, woher man kam, und heißen auch so. Fachwahl beim Hochladen, lange
// Aufstellungen, alle Ergebnisse an einem Ort, Sprungmarken in den Einstellungen – auf dem schmalen Handy und am Computer.
import { PHONE, assert, check, focus, shotSettled, sleep, until, watch } from '../lib.mjs';

const TEXT = `Der Boden
Boden ist die oberste, belebte Schicht der Erdkruste. Humus ist die abgestorbene organische Substanz des Bodens. Regenwürmer lockern den Boden auf. Süßwasser macht nur etwa 3 Prozent des Wassers auf der Erde aus.`;

/** Sicherung mit vielen Listen, Materialien und Ergebnissen */
function plenty() {
  const now = Date.now();
  const entry = (i) => ({ id: `e${i}`, term: ['tree', 'house', 'river', 'cloud'][i], translation: ['Baum', 'Haus', 'Fluss', 'Wolke'][i], createdAt: now, updatedAt: now });
  const lists = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, name: `Unit ${i + 1}`, sourceLang: 'en', targetLang: 'de', createdAt: now, updatedAt: now + i, entries: [0, 1, 2, 3].map(entry) }));
  const card = (i, k) => ({ id: `c${i}-${k}`, kind: 'eigene', prompt: `Frage ${k} zu Thema ${i}?`, answer: `Antwort ${k}`, wrong: ['Nein', 'Vielleicht'], on: true, level: 1 });
  const subjects = ['geschichte', 'bio', 'chemie', 'geo'];
  const materials = Array.from({ length: 14 }, (_, i) => ({ id: `m${i}`, name: i === 0 ? 'Die Zelle' : `Kapitel ${i}`, subject: i < 9 ? 'bio' : subjects[i % 4], pages: [{ id: `p${i}`, name: 'Seite 1', text: 'Ein Text.', source: 'text' }], cards: [0, 1, 2, 3].map((k) => card(i, k)), topics: [], createdAt: now - i * 1000, updatedAt: now - i * 1000 }));
  const exam = (i, extra) => ({ at: now - i * 3600e3, subject: 'bio', title: `Kapitel ${i}`, total: 10, correct: 10 - i, grade: Math.min(6, i + 1), topics: [], ...extra });
  // vier Tests im Lauf, davon einer aus einer alten Fassung, und eine geschriebene Prüfung
  const exams = [exam(0, { length: 'kurz' }), exam(1, { length: 'simulation', points: 9, maxPoints: 12 }), exam(2, {}), exam(3, { points: 5, maxPoints: 9 }), exam(4, { length: 'lang' })];
  return { app: 'vocab-runner', version: 1, exportedAt: new Date(now).toISOString(), lists, materials, profile: { gamesPlayed: 3, exams, onboarded: true } };
}

export default async function ({ browser, BASE }) {
  const problems = [];
  const open = async (options) => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    // ohne Grafikkarte und mit mehreren Browsern zugleich dauert ein Klick während eines Seitenwechsels bis zu 12 s
    page.setDefaultTimeout(30000);
    watch(page, problems);
    focus(page);
    return { context, page };
  };
  const { context, page } = await open({ ...PHONE, deviceScaleFactor: 1 });
  const app = page.locator('#app');
  const at = (hash) => until(async () => (await page.evaluate(() => location.hash || '#/')) === hash, 5000, async () => `${await page.evaluate(() => location.hash)} statt ${hash}`);
  const goto = async (hash) => {
    await page.goto(`${BASE}?grafik=low${hash}`);
    await app.locator('.screen, .home').first().waitFor({ timeout: 60000 });
  };
  /** Zurück-Knopf: heißt wie das Ziel und führt dorthin. Mit `via` muss es ein echtes Zurück sein. */
  const back = async (name, hash) => {
    await app.getByRole('button', { name: `Zurück zu ${name}`, exact: true }).click();
    await at(hash);
    await sleep(700);
  };

  await check('Hochladen vom Start: Fach wählbar, der Text bleibt beim Wechsel, danach führt Zurück zum Start', async () => {
    await goto('#/');
    await app.getByRole('button', { name: /Neues Material hochladen/ }).click();
    await at('#/hochladen/geschichte');
    const chip = (n) => app.getByRole('group', { name: 'Fach' }).getByRole('button', { name: n });
    await app.getByRole('button', { name: 'Text einfügen' }).click();
    await page.locator('.sheet .page-text').fill(TEXT);
    await page.locator('.sheet').getByRole('button', { name: 'Übernehmen' }).click();
    await app.locator('.page-row').waitFor();
    await chip('Geografie').click();
    await at('#/hochladen/geo');
    assert((await chip('Geografie').getAttribute('aria-pressed')) === 'true', 'Fach nicht gewählt');
    assert((await app.locator('.page-row').count()) === 1, 'Seite beim Fachwechsel verloren');
    const next = app.locator('.start-bar .btn');
    await until(async () => /ansehen/.test(await next.textContent()), 15000, 'keine Fragen');
    await next.click();
    await app.getByRole('button', { name: /speichern$/ }).click();
    await until(() => page.evaluate(() => /^#\/material\//.test(location.hash)), 5000, 'nicht gespeichert');
    await sleep(700);
    // Der erledigte Ablauf liegt nicht mehr im Weg
    await back('Start', '#/');
    await until(async () => (await app.locator('.home-page .row', { hasText: 'Der Boden' }).textContent()).includes('Geografie'), 5000, 'falsches Fach');
  });

  await check('Rückwege: von Material, Karten, Mindmap und Sammlung zurück zur Ausgangsseite', async () => {
    await goto('#/');
    await app.locator('.home-page .row', { hasText: 'Der Boden' }).click();
    const material = await until(() => page.evaluate(() => /^#\/material\//.test(location.hash) && location.hash), 5000, 'kein Material');
    await sleep(700);
    const learn = app.getByRole('navigation', { name: 'Ohne Spiel lernen' });
    await learn.getByRole('button', { name: 'Lernkarten' }).click();
    await until(() => page.evaluate(() => /^#\/karten\//.test(location.hash)), 5000, 'keine Karten');
    await sleep(700);
    await back('Material', material);
    await learn.getByRole('button', { name: 'Prüfung' }).click();
    await at('#/pruefung');
    assert((await app.locator('.big-row').textContent()).includes('Der Boden'), 'Prüfung fragt etwas anderes');
    await sleep(700);
    await back('Material', material);
    await learn.getByRole('button', { name: 'Quiz' }).click();
    await at('#/quiz');
    await sleep(700);
    await app.getByRole('button', { name: 'Zurück', exact: true }).click();
    await at(material);
    await sleep(700);
    await back('Start', '#/');
    for (const [from, row, to] of [['#/sammlung', 'Abenteuer', '#/abenteuer'], ['#/sammlung', 'Ghosts', '#/ghost'], ['#/sammlung', 'Lernreise', '#/reise'], ['#/statistik', /Trophäen/, '#/erfolge']]) {
      await goto(from);
      await app.getByRole('button', { name: row }).first().click();
      await at(to);
      await sleep(700);
      await back(from === '#/sammlung' ? 'Sammlung' : 'Fortschritt', from);
    }
    // direkt aufgerufen: zur übergeordneten Seite
    await goto('#/abenteuer');
    await back('Start', '#/');
  });

  await check('Lernen: Das gewählte Fach bleibt, wenn man von einer tieferen Seite zurückkommt', async () => {
    await goto('#/lernen');
    await app.getByRole('group', { name: 'Fach' }).getByRole('button', { name: 'Chemie' }).click();
    await app.getByRole('button', { name: /Neues Material hochladen/ }).click();
    await at('#/hochladen/chemie');
    await sleep(700);
    await page.goBack();
    await at('#/lernen/chemie');
    await app.getByRole('heading', { name: 'Chemie-Runner' }).waitFor();
    // Der Timer steht hier mit Namen
    await app.getByRole('button', { name: /Eiswürfel-Timer/ }).click();
    await page.locator('.sheet').first().waitFor();
    await page.keyboard.press('Escape');
  });

  await check('Viele Listen, Materialien und Ergebnisse: gekürzt, filterbar, durchsuchbar, nichts fehlt', async () => {
    await goto('#/einstellungen');
    await page.locator('input[type=file][accept*=json]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plenty())) });
    await page.locator('.toast').first().waitFor();
    // Listen
    await goto('#/lernen/vokabeln');
    const lists = app.locator('.split-row');
    assert((await lists.count()) <= 7, `${await lists.count()} Listen auf einmal`);
    await app.getByRole('button', { name: /^Alle \d+ anzeigen$/ }).click();
    assert((await lists.count()) >= 12, 'Listen fehlen');
    await app.getByRole('button', { name: 'Unit 12: Vokabeln ansehen und bearbeiten' }).click();
    await at('#/listen/l11');
    await sleep(700);
    await back('Lernen', '#/lernen/vokabeln');
    // Material eines Fachs: Das gewählte bleibt sichtbar, auch wenn es weiter hinten steht
    await goto('#/lernen/bio');
    await app.getByRole('button', { name: /^Alle \d+ anzeigen$/ }).click();
    await app.locator('.split-main', { hasText: 'Kapitel 8' }).click();
    await app.getByRole('button', { name: 'Weniger anzeigen' }).click();
    assert(await app.locator('.split-main[aria-pressed=true]', { hasText: 'Kapitel 8' }).isVisible(), 'gewähltes Material ist verschwunden');
    // alle Fächer zusammen
    await goto('#/');
    await app.locator('.home-page').getByRole('button', { name: 'Alle 15 anzeigen' }).click();
    const sheet = page.locator('.sheet');
    await sheet.locator('.row').first().waitFor();
    assert((await sheet.locator('.group .row').count()) === 15, 'Material fehlt');
    await sheet.getByRole('searchbox', { name: 'Material suchen' }).fill('zelle');
    assert((await sheet.locator('.group .row').count()) === 1, 'Suche findet nicht genau eins');
    await shotSettled(page, 'wege-material');
    await sheet.getByRole('searchbox', { name: 'Material suchen' }).fill('');
    await sheet.getByRole('group', { name: 'Fach' }).getByRole('button', { name: 'Biologie' }).click();
    const bio = await sheet.locator('.group .row').allTextContents();
    assert(bio.length === 11 && bio.every((r) => r.includes('Biologie')), `Filter: ${bio.length} Einträge`);
    await sheet.locator('.row', { hasText: 'Die Zelle' }).click();
    await at('#/material/m0');
  });

  await check('Ergebnisse: Prüfungen und Tests im Lauf stehen zusammen und heißen verschieden', async () => {
    await goto('#/pruefen');
    const group = app.locator('.group').last();
    const rows = await group.locator('.row').allTextContents();
    assert(rows.length === 4 && rows.every((r) => r.includes('Test im Lauf')), `Tests im Lauf: ${rows.join(' | ')}`);
    await goto('#/statistik');
    const all = app.locator('.group', { hasText: 'Test im Lauf' });
    await all.getByRole('button', { name: 'Alle 5 anzeigen' }).click();
    const texts = await all.locator('.row-sub').allTextContents();
    assert(texts.filter((t) => t.startsWith('Prüfung')).length === 1 && texts.filter((t) => t.startsWith('Test im Lauf')).length === 4, texts.join(' | '));
    await shotSettled(page, 'wege-ergebnisse');
  });

  await check('Einstellungen: Sprungmarken führen zu jedem Abschnitt', async () => {
    await goto('#/einstellungen');
    const jump = app.getByRole('navigation', { name: 'Zum Abschnitt' });
    const names = await jump.getByRole('button').allTextContents();
    const headings = await app.locator('h2.section-title').allTextContents();
    assert(names.length === headings.length, `${names.length} Marken für ${headings.length} Abschnitte: ${headings.join(', ')}`);
    for (const [name, title] of [['Daten', 'Daten'], ['Noten', 'Serie und Noten'], ['Über', 'Über']]) {
      await app.locator('.screen').evaluate((s) => (s.scrollTop = 0));
      await jump.getByRole('button', { name, exact: true }).click();
      await until(
        () =>
          app.locator('h2.section-title', { hasText: new RegExp(`^${title}$`) }).evaluate((h) => {
            const [r, nav, s] = [h.getBoundingClientRect(), document.querySelector('#app .nav').getBoundingClientRect(), document.querySelector('#app .screen')];
            const end = s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
            return r.top >= nav.bottom - 2 && (r.top < innerHeight * 0.4 || end);
          }),
        4000,
        `${title} ist nicht zu sehen oder liegt unter der Leiste`,
      );
    }
  });
  await context.close();

  for (const [name, options] of [
    ['schmales Handy', { ...PHONE, viewport: { width: 320, height: 640 }, deviceScaleFactor: 1 }],
    ['Computer', { viewport: { width: 1280, height: 800 }, locale: 'de-DE' }],
  ])
    await check(`Mit viel Inhalt ragt nichts heraus: ${name}`, async () => {
      const { context, page } = await open(options);
      await page.goto(`${BASE}?grafik=low#/einstellungen`);
      await page.locator('input[type=file][accept*=json]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plenty())) });
      await page.locator('.toast').first().waitFor();
      for (const h of ['#/', '#/lernen/vokabeln', '#/lernen/bio', '#/pruefen', '#/statistik', '#/material/m0', '#/hochladen/bio', '#/einstellungen', '#/karten', '#/listen']) {
        await page.goto(`${BASE}?grafik=low${h}`);
        await page.locator('#app .screen, #app .home').first().waitFor({ timeout: 60000 });
        await sleep(350);
        const wide = await page.evaluate(() => {
          const s = document.querySelector('#app .screen, #app .home');
          const over = [...s.querySelectorAll('.row, .btn, .area, .kachel, .own, .section-title, .segmented')].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width && (r.right > innerWidth + 1 || r.left < -1);
          });
          return { x: s.scrollWidth - s.clientWidth, over: over.map((e) => e.className) };
        });
        assert(wide.x <= 1 && !wide.over.length, `${h}: ${wide.x} px zu breit, ${wide.over.join(', ')}`);
      }
      await context.close();
    });
  await check('Keine Fehler in der Konsole (Wege)', () => assert(!problems.length, problems.slice(0, 3).join(' · ')));
}
