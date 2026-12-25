// Mündliche Prüfung: offene Fragen schriftlich und gesprochen, Musterantwort, Schlüsselbegriffe, eigene Einschätzung, Fortsetzen.
import { PHONE, assert, check, fits, focus, shotSettled, sleep, stored, until, watch, watchHosts } from '../lib.mjs';

/** Spracherkennung zum Testen: hört nie wirklich zu, meldet aber dasselbe wie die echte. */
const fakeSpeech = () => {
  window.webkitSpeechRecognition = undefined;
  window.SpeechRecognition = class {
    start() {
      window.__mic = this;
      (window.__starts ??= []).push(this.lang);
    }
    stop() {
      setTimeout(() => this.onend?.(), 20);
    }
    abort() {
      this.stop();
    }
  };
  window.__hear = (text, isFinal) => window.__mic.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
  window.__fail = (error) => (window.__mic.onerror({ error }), window.__mic.onend());
};
const noSpeech = () => {
  window.SpeechRecognition = undefined;
  window.webkitSpeechRecognition = undefined;
};

export default async function ({ browser, BASE }) {
  const context = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  await context.addInitScript(fakeSpeech);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);

  const talk = async () => (await stored(page, 'muendlich'))?.data;
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const field = page.locator('textarea.desk-field');
  const sheet = page.locator('.sheet');
  const choose = async (p) => {
    await p.goto(`${BASE}#/muendlich`);
    await p.getByRole('button', { name: /^Stoff:/ }).click();
    await p.locator('.sheet').getByRole('button', { name: 'Biologie' }).click();
    await p.locator('.sheet').getByRole('button', { name: 'Übernehmen' }).click();
    await p.locator('.sheet').waitFor({ state: 'detached' });
  };

  await check('Mündlich starten: Stoff und Zahl der Fragen wählen, offene Frage ohne Ja oder Nein', async () => {
    await choose(page);
    await page.getByRole('group', { name: 'Fragen' }).getByRole('button', { name: '3' }).click();
    assert(/keine KI/.test(await page.locator('.screen').textContent()), 'Hinweis auf das Verfahren fehlt');
    await fits(page, 'Mündlich einrichten');
    await button('Mit 3 Fragen starten').click();
    await field.waitFor({ timeout: 5000 });
    const { running } = await until(async () => ((await talk())?.running ? talk() : null), 3000, 'nicht gespeichert');
    assert(running.turns.length === 3, `${running.turns.length} Fragen`);
    for (const { q } of running.turns) assert(/^(Erklär|Beschreib|Nenn|Worin|Warum|Wer|Was|Wie|Wozu|Welche|Definier|Begründ|Vergleich|Wofür|Wodurch)/.test(q.prompt) && q.model.length > 10 && q.terms.length >= 2, `Frage: ${JSON.stringify(q)}`);
    assert(!(await page.locator('.desk').textContent()).includes(running.turns[0].q.model), 'Musterantwort steht schon da');
    await fits(page, 'Offene Frage', '.desk');
    return running.turns.map((t) => t.q.prompt).join(' / ');
  });

  await check('Schriftliche Antwort: Musterantwort, gefundene und fehlende Begriffe, keine Bewertung durch das Programm', async () => {
    const { q } = (await talk()).running.turns[0];
    assert(await button('Vergleichen').isDisabled(), 'Vergleichen ohne Antwort möglich');
    await field.fill(`Damit ist gemeint: ${q.terms[0]}`);
    await button('Vergleichen').click();
    const text = page.locator('.desk');
    await text.getByText(q.model.slice(0, 20)).first().waitFor({ timeout: 3000 }).catch(() => {}); // Begriffe darin sind einzeln hervorgehoben
    const all = (await text.textContent()).replace(/\s+/g, ' ');
    assert(all.includes(q.model.replace(/\s+/g, ' ')), 'Musterantwort fehlt');
    const t = (await talk()).running.turns[0];
    assert(t.found.length >= 1 && t.found.length + t.missing.length === q.terms.length, `gefunden: ${t.found}, offen: ${t.missing}`);
    assert(all.includes(`${t.found.length} von ${q.terms.length} Schlüsselbegriffen gefunden`), 'Zahl der Begriffe fehlt');
    assert(!/\b(korrekt|falsch|Note)\b/i.test(all.replace(q.model, '').replace(q.prompt, '')), 'Das Programm bewertet die Antwort');
    assert(await button('Erst einschätzen').isDisabled(), 'weiter ohne eigene Einschätzung');
    await fits(page, 'Vergleich', '.desk');
    await shotSettled(page, '41-muendlich-vergleich');
    await page.locator('.self-sicher').click();
    await page.locator('.desk-bar .btn-primary').click();
    await field.waitFor({ timeout: 3000 });
    return `${t.found.length} von ${q.terms.length} Begriffen`;
  });

  await check('Sprechen: erst nach Zustimmung, Text landet im Feld, Fehler werden erklärt', async () => {
    assert(!(await page.evaluate(() => window.__starts)), 'Aufnahme vor der Zustimmung');
    await button('Sprechen statt schreiben').click();
    assert(/über das Internet an ihren Hersteller/.test(await sheet.textContent()), 'Hinweis auf fremde Dienste fehlt');
    await sheet.getByRole('button', { name: 'Lieber schreiben' }).click();
    await sheet.waitFor({ state: 'detached' });
    assert(!(await page.evaluate(() => window.__starts)), 'Aufnahme trotz Ablehnung');
    await field.fill('Ich glaube.');
    await button('Sprechen statt schreiben').click();
    await sheet.getByRole('button', { name: 'Verstanden, Mikrofon benutzen' }).click();
    await button('Aufnahme beenden').waitFor({ timeout: 3000 });
    assert((await page.evaluate(() => window.__starts)).join() === 'de-DE', 'nicht auf Deutsch');
    await page.evaluate(() => window.__hear('das hat mit', false));
    await page.locator('.mic-maybe').getByText('das hat mit').waitFor({ timeout: 2000 });
    await page.evaluate(() => window.__hear('das hat mit Energie zu tun', true));
    await until(async () => (await field.inputValue()) === 'Ich glaube. Das hat mit Energie zu tun', 2000, async () => `Feld: ${await field.inputValue()}`);
    await button('Aufnahme beenden').click();
    // zweites Mal ohne Nachfrage; das Mikrofon ist gesperrt
    await button('Sprechen statt schreiben').click();
    await button('Aufnahme beenden').waitFor({ timeout: 2000 });
    await page.evaluate(() => window.__fail('not-allowed'));
    await page.getByRole('alert').getByText(/Mikrofon nicht benutzen/).waitFor({ timeout: 2000 });
    assert((await field.inputValue()) === 'Ich glaube. Das hat mit Energie zu tun', 'Text nach dem Fehler weg');
  });

  await check('Neu laden und später fortsetzen: Frage und Antwort sind noch da', async () => {
    await sleep(500);
    await page.reload();
    await until(async () => (await field.count()) && (await field.inputValue()) === 'Ich glaube. Das hat mit Energie zu tun', 15000, 'Antwort nach dem Neuladen weg');
    await button('Mündliche Prüfung unterbrechen').click();
    await sheet.getByRole('button', { name: 'Später fortsetzen' }).click();
    await page.getByRole('heading', { name: 'Prüfen' }).waitFor({ timeout: 5000 });
    await page.goto(`${BASE}#/muendlich`);
    await button('Fortsetzen').click();
    await page.locator('.desk-count').getByText(/2/).waitFor({ timeout: 5000 });
  });

  await check('Ergebnis: Fragen, eigene Antworten, Einschätzung, Themen zum Nachlernen und Fehlerliste', async () => {
    await button('Vergleichen').click();
    await page.locator('.self-teilweise').click();
    await page.locator('.desk-bar .btn-primary').click();
    await button('Weiß ich nicht').click();
    await page.locator('.self-unsicher').click();
    await page.locator('.desk-bar .btn-primary').click();
    await page.locator('.report-head').waitFor({ timeout: 5000 });
    assert(/1 von 3 Fragen sicher/.test(await page.locator('.report-points').textContent()), await page.locator('.report-points').textContent());
    assert((await page.locator('.self-sum').getAttribute('aria-label')) === '1 sicher, 1 teilweise sicher, 1 noch unsicher', 'Zusammenfassung falsch');
    const list = page.locator('.answer');
    assert((await list.count()) === 3, `${await list.count()} Antworten`);
    await list.nth(1).locator('.answer-head').click();
    await list.nth(1).getByText('Ich glaube. Das hat mit Energie zu tun').waitFor({ timeout: 2000 });
    await page.getByRole('heading', { name: 'Noch einmal lernen' }).waitFor({ timeout: 2000 });
    const open = (await stored(page, 'fehlerliste')).data.items;
    assert(open.length === 2 && open.every((m) => m.from === 'muendlich' && m.open?.length), `Fehlerliste: ${JSON.stringify(open.map((m) => m.from))}`);
    await fits(page, 'Ergebnis mündlich');
    const { done, running } = await talk();
    assert(done.length === 1 && !running, 'Ergebnis nicht gespeichert');
  });

  await check('Ohne Spracherkennung im Browser: klar gesagt, Schreiben geht', async () => {
    const other = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
    await other.addInitScript(noSpeech);
    const p = await other.newPage();
    focus(p);
    watch(p, problems);
    await choose(p);
    await p.locator('.start-bar .btn-primary').click();
    await p.getByText('Dieser Browser bietet keine Spracheingabe. Schreiben geht immer.').waitFor({ timeout: 5000 });
    assert(!(await p.locator('.mic').count()), 'Mikrofonknopf ohne Funktion');
    await p.locator('textarea.desk-field').fill('Eine Antwort');
    await p.getByRole('button', { name: 'Vergleichen', exact: true }).click();
    await p.locator('.self-sicher').waitFor({ timeout: 3000 });
    focus(page);
    await other.close();
  });

  await check('Mündliche Prüfung: keine Fehler, keine Anfragen nach außen', async () => {
    assert(!problems.length, [...new Set(problems)].slice(0, 3).join(' | '));
  });
}
