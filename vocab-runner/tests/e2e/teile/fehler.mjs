// Quiz mit Antwortserie und Bonuspunkten, Meilensteine, Erklärungen nach Fehlern, Fehlerliste mit Wiederholung an späteren Tagen.
import { PHONE, assert, check, fits, focus, shiftableClock, shotSettled, skip, stored, until, watch, watchHosts } from '../lib.mjs';

const DAY = 86400000;
const num = (s) => Number(String(s).replace(/\D/g, ''));

export default async function ({ browser, BASE }) {
  const context = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  await context.addInitScript(shiftableClock);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);

  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const sheet = page.locator('.sheet');
  const book = async () => (await stored(page, 'fehlerliste'))?.data.items ?? [];
  let words = null;

  /** Beantwortet die Frage auf dem Bildschirm richtig oder falsch. Die Lösungen stehen in der Beispielliste. */
  const answer = async (right) => {
    await page.locator('.option:not([disabled])').first().waitFor({ timeout: 5000 });
    words ??= (await stored(page, 'list:sample-en-de')).entries.flatMap((e) => [[e.term, e.translation], [e.translation, e.term]]);
    const prompt = (await page.locator('#frage').textContent()).trim();
    const options = await page.locator('.option').evaluateAll((l) => l.map((b) => b.lastElementChild.textContent.trim()));
    const good = options.findIndex((o) => words.some(([a, b]) => a === prompt && b === o));
    assert(good >= 0, `„${prompt}“ mit ${options.join(', ')} nicht in der Liste`);
    const pick = right ? good : (good + 1) % options.length;
    await page.locator('.option').nth(pick).click();
    const box = page.locator('.feedback');
    await box.waitFor({ timeout: 3000 });
    const points = (await page.locator('.feedback-points').count()) ? await page.locator('.feedback-points').evaluate((el) => el.firstChild.textContent + el.childNodes[1].textContent) : '0';
    return { prompt, good: options[good], picked: options[pick], points: num(points), text: (await box.textContent()).replace(/\s+/g, ' '), milestone: await page.locator('.milestone').count() };
  };
  const next = () => page.locator('.desk-bar .btn-primary').click();

  let missed = null;
  await check('Direkt ins Quiz: antwortet sofort, die Welt entsteht erst auf dem Weg zum Spiel', async () => {
    await page.goto(`${BASE}#/quiz`);
    await page.locator('.option').first().waitFor({ timeout: 30000 });
    await page.waitForFunction(() => window.__engine, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const built = () => page.evaluate(() => window.__engine.raf > 0);
    assert(!(await built()), 'die Welt wurde schon im Quiz gebaut');
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await page.waitForFunction(() => window.__engine.raf > 0, null, { timeout: 5000 });
    assert(await page.locator('.stage canvas').evaluate((c) => c.style.opacity !== '0'), 'Bühne bleibt leer');
  });

  await check('Quiz: Serie wächst, Meilenstein bei drei, Bonuspunkte offen vorgerechnet', async () => {
    await page.goto(`${BASE}#/quiz`);
    await page.locator('.option').first().waitFor({ timeout: 30000 }); // erster Aufruf: lädt die ganze App
    const got = [];
    for (let i = 0; i < 3; i++) {
      got.push(await answer(true));
      const bar = await page.locator('.streak').getAttribute('aria-label');
      assert(bar.startsWith(`Antwortserie ${i + 1}`), bar);
      if (i < 2) {
        assert(!got[i].milestone, `Meilenstein schon bei ${i + 1}`);
        await next();
      }
    }
    assert(got[2].milestone === 1 && /3 in Folge/.test(got[2].text) && /10.% Bonus/.test(got[2].text), got[2].text);
    assert(/100 und 10 Serienbonus/.test(got[2].text) && got[2].points === 110, `Punkte: ${got.map((g) => g.points)} – ${got[2].text}`);
    await shotSettled(page, '42-quiz-meilenstein');
    await fits(page, 'Quiz', '.desk');
    await next();
    return got.map((g) => g.points).join(' + ');
  });

  await check('Falsche Antwort: Serie endet verständlich, Lösung und Erklärung, Eintrag in der Fehlerliste', async () => {
    missed = await answer(false);
    assert(missed.text.includes(`Richtig ist ${missed.good}.`), missed.text);
    assert(/Die Serie von 3 ist zu Ende, eine neue beginnt sofort/.test(missed.text), missed.text);
    // Zu einem Wortpaar gibt es keine Begründung – das steht da, statt etwas zu erfinden
    await page.locator('.feedback .explain').getByText(/keine Erklärung/).waitFor({ timeout: 5000 });
    assert((await page.locator('.streak').getAttribute('aria-label')).startsWith('Antwortserie 0'), 'Serie nicht zurückgesetzt');
    const [m] = await until(async () => ((await book()).length ? book() : null), 3000, 'nicht in der Fehlerliste');
    assert(m.prompt === missed.prompt && m.answer === missed.good && m.chosen === missed.picked && m.from === 'quiz', JSON.stringify(m));
    // zurücknehmen und doch aufnehmen
    await button('Nicht aufnehmen').click();
    await until(async () => !(await book()).length, 3000, 'nicht entfernt');
    await button('Doch aufnehmen').click();
    await until(async () => (await book()).length === 1, 3000, 'nicht wieder da');
    await next();
  });

  await check('Ergebnis: Punkte und Serienbonus getrennt, beste Serie bleibt nach dem Neuladen', async () => {
    await answer(true);
    await button('Quiz beenden').click();
    await page.locator('.sums').waitFor({ timeout: 5000 });
    const [base, bonus, sum] = (await page.locator('.sums dd').allTextContents()).map(num);
    assert(base === 400 && bonus === 10 && sum === 410, `${base} + ${bonus} = ${sum}`);
    assert(/Deine neue beste Serie/.test(await page.locator('.best-streak').textContent()), 'neue beste Serie nicht genannt');
    await fits(page, 'Quiz-Ergebnis');
    await page.goto(`${BASE}#/statistik`);
    await page.reload();
    await page.locator('.best-line').getByText(/3\s+Antworten in Folge/).waitFor({ timeout: 15000 });
    return `${base} + ${bonus}`;
  });

  await check('Fehler gezielt üben: an drei verschiedenen Tagen richtig, dann gilt die Frage als gelernt', async () => {
    const steps = [];
    for (let day = 0; day < 3; day++) {
      await page.goto(`${BASE}#/fehler`);
      await page.reload();
      await button(/^1 Frage üben/).click({ timeout: 15000 });
      await page.locator('.option').first().waitFor({ timeout: 30000 });
      const lead = await page.locator('.desk-caption').innerText();
      assert(/^(Was bedeutet|Wie heißt)/.test(lead), `Einleitung: ${lead}`);
      const a = await answer(true);
      assert(a.prompt === missed.prompt, `gefragt: ${a.prompt}`);
      await next();
      await page.locator('.report-head').waitFor({ timeout: 5000 });
      const [m] = await book();
      steps.push(m.right);
      if (day < 2) {
        // am selben Tag ist sie nicht noch einmal dran
        await page.goto(`${BASE}#/fehler`);
        await page.getByText(/Gerade ist nichts dran/).waitFor({ timeout: 15000 });
        assert(!(await page.locator('.start-bar').count()), 'am selben Tag schon wieder dran');
        await skip(page, 4 * DAY);
      }
    }
    const [m] = await book();
    assert(m.done, `Stand: ${steps.join(', ')}`);
    await page.goto(`${BASE}#/fehler`);
    await page.getByRole('heading', { name: /^Gelernt/ }).waitFor({ timeout: 15000 });
    return `Stand ${steps.join(', ')}`;
  });

  await check('Feiern abschalten: kein Meilenstein mehr, der Bonus bleibt gleich', async () => {
    await page.goto(`${BASE}#/einstellungen`);
    await page.getByRole('group', { name: 'Serien feiern' }).getByRole('button', { name: 'Keine' }).click();
    await page.goto(`${BASE}#/quiz`);
    await page.locator('.option').first().waitFor({ timeout: 30000 });
    for (let i = 0; i < 2; i++) {
      await answer(true);
      await next();
    }
    const third = await answer(true);
    assert(!third.milestone && third.points === 110, `Meilenstein ${third.milestone}, ${third.points} Punkte`);
    await next();
    // für die nächste Prüfung: zwei verschiedene Fehler
    await answer(false);
    await next();
    await answer(false);
    await next();
  });

  await check('Fehlerliste verwalten: ansehen, entfernen, rückgängig, leeren', async () => {
    await until(async () => (await book()).length === 3, 3000, async () => `${(await book()).length} Einträge`);
    await page.goto(`${BASE}#/fehler`);
    const rows = page.locator('.answer');
    await rows.first().locator('.answer-head').click({ timeout: 5000 });
    await rows.first().getByText('Zuletzt deine Antwort').waitFor({ timeout: 3000 });
    await shotSettled(page, '43-fehlerliste');
    await fits(page, 'Fehlerliste');
    await rows.first().getByRole('button', { name: 'Entfernen' }).click();
    await until(async () => (await book()).length === 2, 3000, 'nicht entfernt');
    await button('Rückgängig').click();
    await until(async () => (await book()).length === 3, 3000, 'nicht zurückgeholt');
    await button('Fehlerliste leeren').click();
    await sheet.getByRole('button', { name: 'Abbrechen' }).click();
    await sheet.waitFor({ state: 'detached' });
    assert((await book()).length === 3, 'ohne Bestätigung geleert');
    await button('Fehlerliste leeren').click();
    await sheet.getByRole('button').filter({ hasText: /leeren|entfernen/i }).click();
    await page.getByText('Noch keine Fehler gesammelt').waitFor({ timeout: 5000 });
    assert(!(await book()).length, 'nicht geleert');
  });

  await check('Quiz und Fehlerliste: keine Fehler, keine Anfragen nach außen', async () => {
    assert(!problems.length, [...new Set(problems)].slice(0, 3).join(' | '));
  });
}
