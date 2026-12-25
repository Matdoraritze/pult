// Prüfungsmodus: einrichten, Aufgaben ansehen und ändern, schreiben, unterbrechen, neu laden, abgeben, Note, Zeitlimit.
import { PHONE, assert, check, fits, focus, putStored, shotSettled, sleep, stored, until, watch, watchHosts } from '../lib.mjs';

const EXAMPLE_A = [92, 81, 67, 50, 30];
const EXAMPLE_B = 'Beispiel B';

export default async function ({ browser, BASE }) {
  const context = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);

  const book = async () => (await stored(page, 'pruefungen'))?.data;
  const sheet = page.locator('.sheet');
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const number = (s) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
  const next = () => page.locator('.desk-bar .btn-primary').click();

  /** Eine Aufgabe über die Oberfläche beantworten, ganz richtig oder ganz falsch. */
  const solve = async (it, right) => {
    if (it.kind === 'einfach') return page.getByRole('radio').nth(right ? it.correct : (it.correct + 1) % it.answers.length).click();
    if (it.kind === 'mehrfach') {
      for (const [i, s] of it.statements.entries()) if (s.right === right) await page.getByRole('checkbox').nth(i).click();
      return;
    }
    if (it.kind === 'zuordnen' || it.kind === 'luecke') {
      const goal = it.kind === 'zuordnen' ? it.pairs : it.sentences.map((s) => s.solution);
      const words = (it.kind === 'zuordnen' ? it.right : it.bank).length;
      // falsch: jeder Platz bekommt das Wort seines Nachbarn, bei nur einem Platz irgendein anderes
      const pick = right ? goal : goal.length > 1 ? goal.map((_, i) => goal[(i + 1) % goal.length]) : [(goal[0] + 1) % words];
      for (const w of pick) await page.locator('.bank button').nth(w).click();
      return;
    }
    await page.locator('.desk-field').fill(it.kind === 'offen' ? `Meine Antwort: ${it.model}` : right ? it.solutions[0] : 'Quatsch');
  };

  await check('Prüfung einrichten: Stoff, Umfang, Zeitlimit und Notenschlüssel', async () => {
    await page.goto(`${BASE}#/pruefen`);
    await button(/^Prüfung/).first().click();
    await button(/^Stoff:/).click();
    await sheet.getByRole('button', { name: 'Biologie' }).click();
    await sheet.getByRole('button', { name: 'Übernehmen' }).click();
    await sheet.waitFor({ state: 'detached' });
    await page.locator('.bar-note').filter({ hasText: '10 Aufgaben · Gemischt · ohne Zeitlimit' }).waitFor({ timeout: 5000 });
    await page.locator('#limit').click();
    await page.locator('.bar-note').filter({ hasText: /\d+ Minuten/ }).waitFor({ timeout: 3000 });
    // Beispiel wählen, Grenze ändern: Es wird ein eigener Schlüssel, die Nachbargrenzen bleiben geordnet
    await button(/^Notenschlüssel/).click();
    assert(/Einen Notenschlüssel, der überall gilt, gibt es nicht/.test(await sheet.textContent()), 'Hinweis auf Beispiele fehlt');
    await sheet.getByRole('radio', { name: new RegExp(EXAMPLE_B) }).click();
    const four = sheet.getByRole('group', { name: /^Note 4 ab/ });
    const before = number(await four.textContent());
    await four.getByRole('button').last().click();
    assert(number(await four.textContent()) === before + 1, `Grenze: ${await four.textContent()}`);
    await sheet.getByRole('radio', { name: /Eigener/, checked: true }).waitFor({ timeout: 2000 });
    const own = (await stored(page, 'notenschluessel')).data;
    assert(own.from[3] === before + 1 && own.from.every((x, i) => !i || x < own.from[i - 1]), `gespeichert: ${JSON.stringify(own)}`);
    await sheet.getByRole('radio', { name: /Beispiel A/ }).click();
    await sheet.getByRole('button', { name: 'Fertig' }).click();
    await sheet.waitFor({ state: 'detached' });
    await fits(page, 'Prüfung einrichten');
    return `eigener Schlüssel: 4 ab ${before + 1} %`;
  });

  await check('Aufgaben vorher ansehen, ändern, tauschen und streichen', async () => {
    await button('Aufgaben vorher ansehen').click();
    const items = page.locator('.draft-item');
    await items.first().waitFor({ timeout: 5000 });
    assert((await items.count()) === 10, `${await items.count()} Aufgaben`);
    await fits(page, 'Aufgaben ansehen');
    const second = await items.nth(1).textContent();
    await button('Aufgabe 2 tauschen').click();
    await until(async () => (await items.nth(1).textContent()) !== second, 3000, 'Aufgabe nicht getauscht');
    await button('Aufgabe 1 ändern').click();
    await sheet.getByLabel('Frage', { exact: true }).fill('Meine eigene Frage?');
    await fits(page, 'Aufgabe ändern', '.sheet');
    // Eine leere richtige Antwort wird nicht übernommen
    const good = sheet.getByLabel('Richtige Antwort');
    const was = await good.inputValue();
    await good.fill('');
    await sheet.getByRole('button', { name: 'Übernehmen' }).click();
    await sheet.getByRole('alert').waitFor({ timeout: 2000 });
    await good.fill(was);
    await sheet.getByRole('button', { name: 'Übernehmen' }).click();
    await items.first().getByText('Meine eigene Frage?').waitFor({ timeout: 3000 });
    await button('Aufgabe 10 streichen').click();
    await until(async () => (await items.count()) === 9, 3000, 'nicht gestrichen');
    await button('Prüfung starten').click();
    await page.getByRole('heading', { name: 'Meine eigene Frage?' }).waitFor({ timeout: 5000 });
  });

  let items = [];
  const OPEN = 2; // so viele Aufgaben bleiben am Ende leer
  await check('Schreiben: vor und zurück, merken, Übersicht, keine Lösung vor der Abgabe', async () => {
    items = (await until(async () => (await book())?.running, 5000, 'nicht gespeichert')).items;
    assert(items.length === 9, `${items.length} Aufgaben gespeichert`);
    for (const [i, it] of items.slice(0, -OPEN).entries()) {
      await solve(it, i % 2 === 0);
      assert(!/Musterantwort|Richtig ist|Warum/.test(await page.locator('.desk').textContent()), `Aufgabe ${i + 1} verrät die Lösung`);
      if (i === 1) await button('Merken').click();
      if (i < 4) await fits(page, `Aufgabe ${i + 1}`, '.desk');
      await next();
    }
    await button('Vorige Aufgabe').click();
    await button(/Übersicht öffnen/).click();
    const list = sheet.locator('.over button');
    const labels = await list.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));
    assert(labels.filter((l) => /beantwortet/.test(l)).length === items.length - OPEN && /gemerkt/.test(labels[1]) && /offen/.test(labels.at(-1)), labels.join(' | '));
    await list.first().click();
    await page.getByRole('heading', { name: 'Meine eigene Frage?' }).waitFor({ timeout: 3000 });
    assert((await page.getByRole('radio', { checked: true }).count()) === 1, 'Antwort auf Aufgabe 1 weg');
    return `${new Set(items.map((i) => i.kind)).size} Aufgabenarten`;
  });

  await check('Neu laden und unterbrechen: Antworten bleiben, die Zeit läuft nur in der offenen Prüfung', async () => {
    await sleep(400);
    const was = (await book()).running;
    await page.reload();
    await page.getByRole('heading', { name: 'Meine eigene Frage?' }).waitFor({ timeout: 15000 });
    const now = (await book()).running;
    assert(JSON.stringify(now.replies) === JSON.stringify(was.replies) && now.marked.length === 1, 'Antworten nach dem Neuladen anders');
    await until(async () => (await book()).running.used > was.used + 1, 8000, 'Zeit läuft nicht weiter');
    await button('Prüfung unterbrechen').click();
    await sheet.getByRole('button', { name: 'Später fortsetzen' }).click();
    await page.getByRole('heading', { name: 'Prüfen' }).waitFor({ timeout: 5000 });
    await sleep(300);
    const paused = (await book()).running.used;
    await sleep(2200);
    assert((await book()).running.used === paused, 'Zeit läuft in der Pause weiter');
    await page.goto(`${BASE}#/pruefung`);
    await button('Fortsetzen').click();
    await page.locator('.desk').waitFor({ timeout: 5000 });
    return `nach dem Neuladen ${now.used} s, in der Pause ${paused} s`;
  });

  let first = null;
  await check('Abgabe nennt offene Aufgaben, Punkte und Note sind richtig gerechnet', async () => {
    await button(/Übersicht öffnen/).click();
    await sheet.getByRole('button', { name: 'Zur Abgabe' }).click();
    const hand = page.getByRole('dialog', { name: 'Prüfung abgeben?' });
    await hand.waitFor({ timeout: 3000 });
    assert(new RegExp(`${items.length - OPEN} von ${items.length} Aufgaben`).test(await hand.textContent()), await hand.textContent());
    await hand.getByRole('button', { name: 'Weiterschreiben' }).click();
    await hand.waitFor({ state: 'detached' });
    assert((await book()).running, 'ohne Bestätigung abgegeben');
    await button(/Übersicht öffnen/).click();
    await sheet.getByRole('button', { name: 'Zur Abgabe' }).click();
    await hand.getByRole('button', { name: 'Jetzt abgeben' }).click();
    await page.locator('.report-head').waitFor({ timeout: 5000 });
    // Offene Fragen bewertet man selbst, bis dahin steht keine Note da
    const said = items.slice(0, -OPEN);
    let points = said.reduce((n, it, i) => n + (it.kind !== 'offen' && i % 2 === 0 ? it.points : 0), 0);
    for (const it of said.filter((x) => x.kind === 'offen')) {
      assert(/vorläufig/.test(await page.locator('.report-gate').textContent()), 'Note vor der eigenen Bewertung');
      await page.locator('.judge .self-teilweise').first().click();
      points += it.points / 2;
    }
    const max = items.reduce((n, it) => n + it.points, 0);
    const percent = Math.round((points / max) * 1000) / 10;
    const grade = EXAMPLE_A.findIndex((from) => percent >= from) + 1 || 6;
    const head = (await page.locator('.report-points').textContent()).replace(/\s+/g, ' ').trim();
    assert(head.startsWith(`${String(points).replace('.', ',')} von ${max} Punkten`), `${head} statt ${points} von ${max}`);
    assert(number(head.split('Punkten')[1]) === percent, `${head} statt ${percent} %`);
    const gate = await page.locator('.report-gate').getAttribute('aria-label');
    assert(gate.startsWith(`Note ${grade},`), `${gate} statt Note ${grade}`);
    await shotSettled(page, '40-pruefung-ergebnis');
    await fits(page, 'Ergebnis');
    first = { points, percent, grade };
    return `${points} von ${max} Punkten, ${percent} %, Note ${grade}`;
  });

  await check('Auswertung: Lösungen mit Erklärung, Fehler stehen in der Fehlerliste, Schlüssel nachlesbar', async () => {
    const wrong = page.locator('.answer.bad');
    assert((await wrong.count()) >= 3, `nur ${await wrong.count()} Fehler`);
    await wrong.first().locator('.answer-head').click();
    await wrong.first().locator('.answer-body').getByText(/Richtig|Musterantwort|Stimmt/).first().waitFor({ timeout: 3000 });
    await wrong.first().locator('.explain').first().waitFor({ timeout: 5000 });
    const list = (await stored(page, 'fehlerliste')).data.items;
    assert(list.length >= 3 && list.every((m) => m.from === 'pruefung' && m.subject === 'bio'), `Fehlerliste: ${list.length}`);
    await button('Notenschlüssel ansehen').click();
    const rows = await sheet.locator('.grade-table tbody tr').allTextContents();
    assert(rows.length === 6 && rows[0].includes('92') && rows[3].includes('50'), rows.join(' | '));
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
    return `${list.length} Einträge`;
  });

  await check('Neuer Versuch und neuer Schlüssel lassen das erste Ergebnis unverändert', async () => {
    await button('Noch einmal schreiben').click();
    await page.locator('.desk').waitFor({ timeout: 5000 });
    assert(!Object.keys((await book()).running.replies).length, 'neuer Versuch ist nicht leer');
    await button(/Übersicht öffnen/).click();
    await sheet.getByRole('button', { name: 'Zur Abgabe' }).click();
    await sheet.getByRole('button', { name: 'Jetzt abgeben' }).click();
    await page.locator('.report-head').waitFor({ timeout: 5000 });
    assert(/^Note 6/.test(await page.locator('.report-gate').getAttribute('aria-label')), 'leere Prüfung ist keine 6');
    await page.getByRole('heading', { name: 'Deine Versuche' }).waitFor({ timeout: 3000 });
    // anderer Schlüssel für künftige Prüfungen
    await page.goto(`${BASE}#/einstellungen`);
    await button(/^Notenschlüssel/).click();
    await sheet.getByRole('radio', { name: new RegExp(EXAMPLE_B) }).click();
    await sheet.getByRole('button', { name: 'Fertig' }).click();
    await page.goto(`${BASE}#/pruefen`);
    const rows = page.getByRole('button', { name: /^Prüfung .*Note \d/ });
    await rows.nth(1).waitFor({ timeout: 5000 });
    assert((await rows.count()) === 2, `${await rows.count()} Ergebnisse`);
    await rows.nth(1).click();
    const gate = await page.locator('.report-gate').getAttribute('aria-label');
    assert(gate.startsWith(`Note ${first.grade},`), `erstes Ergebnis jetzt ${gate}`);
    const { done } = await book();
    assert(done.length === 2 && done[0].series === done[1].series && done.map((d) => d.no).sort().join() === '1,2', 'Versuche gehören nicht zusammen');
  });

  await check('Zeit abgelaufen: Die Prüfung gibt von selbst ab, das Geschriebene zählt', async () => {
    await page.goto(`${BASE}#/pruefung`);
    await button('Prüfung starten').click();
    await page.locator('.desk').waitFor({ timeout: 5000 });
    const run = await until(async () => (await book()).running, 3000, 'nicht gespeichert');
    assert(run.limit >= 300, `Zeitlimit ${run.limit}`);
    await solve(run.items[0], true);
    await sleep(500);
    // Uhr fast ans Ende stellen
    const all = await stored(page, 'pruefungen');
    all.data.running.used = all.data.running.limit - 3;
    await page.goto('about:blank');
    await page.goto(`${BASE}ocr/LIZENZEN.txt`);
    await putStored(page, 'pruefungen', all);
    await page.goto(`${BASE}#/pruefung/laufend`);
    await page.locator('.report-head').waitFor({ timeout: 20000 });
    assert(/Zeit abgelaufen/.test(await page.locator('.report-sub').textContent()), 'kein Hinweis auf das Ende der Zeit');
    const last = (await book()).done.find((d) => d.timeUp);
    assert(last && last.replies[run.items[0].id] && !(await book()).running, 'Antworten fehlen');
  });

  await check('Prüfungsmodus: keine Fehler, keine Anfragen nach außen', async () => {
    assert(!problems.length, [...new Set(problems)].slice(0, 3).join(' | '));
  });
}
