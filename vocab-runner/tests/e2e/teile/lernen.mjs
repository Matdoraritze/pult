// Eigenes Lernmaterial: Foto und PDF hochladen, echte Texterkennung, Fragen prüfen und ändern, spielen, Prüfung, ohne Netz.
import { PHONE, assert, check, focus, info, offlineReady, shotSettled, sleep, until, watch } from '../lib.mjs';

const CSS = `body{margin:0;font:21px/1.5 'Liberation Serif',Georgia,serif;color:#222;background:#fbf9f3} .p{width:1000px;padding:70px 80px;box-sizing:border-box;height:1414px}
  h1{font:700 38px/1.2 'Liberation Sans',Arial,sans-serif;margin:0 0 14px;color:#7a1f1f} h2{font:700 25px/1.2 'Liberation Sans',Arial;margin:20px 0 6px;color:#7a1f1f} p{margin:0 0 12px}`;
const FOTO = `<h1>Napoleon Bonaparte und Europa</h1><p>Napoleon Bonaparte wurde am 15. August 1769 in Ajaccio auf der Insel Korsika geboren. Im Jahr 1799 stürzte er die Regierung und machte sich zum Ersten Konsul.</p>
  <p>Am 2. Dezember 1804 krönte sich Napoleon in der Kathedrale Notre-Dame in Paris selbst zum Kaiser. Der Code civil war ein Gesetzbuch, das allen Bürgern gleiche Rechte vor dem Gesetz gab.</p>
  <h2>Das Ende</h2><p>Im Oktober 1813 wurde Napoleon in der Völkerschlacht bei Leipzig besiegt. Nach seiner Niederlage bei Waterloo im Jahr 1815 wurde Napoleon auf die Insel St. Helena verbannt.</p>
  <p>Die Kontinentalsperre war ein Handelsverbot gegen Großbritannien, das Napoleon 1806 verhängte.</p>`;
const KAPITEL = `<h1>Otto von Bismarck</h1><p>Otto von Bismarck wurde 1815 in Schönhausen geboren. 1862 ernannte ihn König Wilhelm I. zum preußischen Ministerpräsidenten.</p>
  <p>Das Deutsche Reich wurde am 18. Januar 1871 im Spiegelsaal von Versailles gegründet. Die Krankenversicherung wurde 1883 eingeführt, weil Bismarck die Arbeiter für den Staat gewinnen wollte.</p>
  <p>Die Industrialisierung ist der Übergang von der Handarbeit zur Arbeit mit Maschinen in Fabriken. Im Jahr 1890 entließ Kaiser Wilhelm II. den Reichskanzler Bismarck.</p>`;
const BILD = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#9cc"/><circle cx="200" cy="100" r="70" fill="#c66"/></svg>')}`;
const TABELLE = `<h1>Enzyme der Verdauung</h1><p>Enzyme sind Eiweiße, die Stoffwechselvorgänge beschleunigen. Die Bauchspeicheldrüse gibt mehrere Enzyme in den Dünndarm ab.</p>
  <h2>Übersicht</h2><table style="width:100%;border-collapse:collapse" cellpadding="8"><tr><th align="left">Enzym</th><th align="left">Bildungsort</th><th align="left">Wirkung</th></tr>
  <tr><td>Amylase</td><td>Speicheldrüsen</td><td>spaltet Stärke</td></tr><tr><td>Pepsin</td><td>Magen</td><td>spaltet Eiweiße</td></tr><tr><td>Lipase</td><td>Bauchspeicheldrüse</td><td>spaltet Fette</td></tr></table>
  <h2>Der Magen</h2><p>Der Magensaft enthält Salzsäure. Die Salzsäure tötet Krankheitserreger ab.</p><img width="400" height="200" src="${BILD}">`;
const html = (...pages) => `<!doctype html><html lang="de"><meta charset="utf-8"><style>${CSS}</style><body>${pages.map((x) => `<div class="p">${x}</div>`).join('')}`;
const squash = (t) => t.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ');

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const sent = [];
  phone.on('request', (r) => {
    const u = new URL(r.url());
    if (!/^https?:$/.test(u.protocol)) return;
    if (r.method() !== 'GET' || u.origin !== new URL(BASE).origin) sent.push(`${r.method()} ${r.url()}`);
  });

  const studio = await phone.newPage();
  await studio.setViewportSize({ width: 1000, height: 1414 });
  await studio.setContent(html(FOTO));
  const foto = { name: 'IMG_2041.png', mimeType: 'image/png', buffer: await studio.screenshot({ type: 'png' }) };
  await studio.setContent(html(KAPITEL, KAPITEL.replace(/<h1>.*?<\/h1>/, '<h1>Zusammenfassung</h1>')));
  const pdf = { name: 'Kapitel 7.pdf', mimeType: 'application/pdf', buffer: await studio.pdf({ width: '1000px', height: '1414px', printBackground: true }) };
  await studio.setContent(html(TABELLE).replace('</head>', ''));
  // Als Pixelbild einbetten: So steckt es auch in echten PDF-Dateien
  await studio.evaluate(async () => {
    const img = document.querySelector('img');
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 400, height: 200 });
    c.getContext('2d').drawImage(img, 0, 0);
    img.src = c.toDataURL('image/png');
    await img.decode();
  });
  const tabelle = { name: 'Arbeitsblatt Enzyme.pdf', mimeType: 'application/pdf', buffer: await studio.pdf({ width: '1000px', height: '1414px', printBackground: true }) };
  await studio.close();

  const upload = page.locator('input[type=file][multiple]');
  const next = page.locator('.start-bar .btn');
  const read = async (pages, ms) => {
    await until(async () => (await page.locator('.page-row.done').count()) === pages, ms, `nicht alle Seiten gelesen (${await page.locator('.page-row.done').count()} von ${pages})`);
  };
  /** Vorschau ansehen und bestätigen: Erst danach gibt es das Material */
  const save = async () => {
    await next.click();
    await page.locator('.card-list').first().waitFor({ timeout: 8000 });
    await next.click();
    await page.waitForURL(/#\/material\//, { timeout: 8000 });
    // Das Abbild der alten Seite liegt beim Wechsel noch kurz daneben, außerhalb von #app
    await page.locator('#app .test-options').waitFor({ timeout: 8000 });
    await page.locator('#app .card-list').waitFor({ timeout: 8000 });
  };
  const cards = () => page.$$eval('#app .card-row', (l) => l.map((r) => ({ q: r.querySelector('.card-q').textContent, a: r.querySelector('.card-a').textContent, w: r.querySelector('.card-w').textContent.split(' · ') })));
  let text = '';
  let count = 0;

  await check('Foto und PDF hochladen: echte Texterkennung, mehrere Seiten, nichts verlässt das Gerät', async () => {
    await page.goto(`${BASE}?grafik=low#/hochladen/geschichte`);
    await page.locator('.upload').waitFor({ timeout: 60000 });
    await upload.setInputFiles([foto, pdf]);
    await read(3, 170000);
    for (const i of [0, 1]) {
      await page.locator('.page-row').nth(i).click();
      const t = await page.locator('.sheet .page-text').inputValue();
      text += `${t}\n`;
      await page.locator('.sheet').getByRole('button', { name: 'Fertig' }).click();
      await page.locator('.sheet .page-text').waitFor({ state: 'detached', timeout: 3000 });
    }
    for (const w of ['Korsika', 'Waterloo', 'Kontinentalsperre', 'Versailles', 'Krankenversicherung', '1769', '1871']) assert(text.includes(w), `„${w}“ nicht erkannt: ${text.slice(0, 300)}`);
    await shotSettled(page, '40-hochgeladen');
    assert(!sent.length, `Übertragung: ${sent.slice(0, 3).join(', ')}`);
    return `${text.split(/\s+/).length} Wörter`;
  });

  await check('Fragen stammen aus dem Material und haben drei verschiedene Antworten', async () => {
    await save();
    const list = await cards();
    count = list.length;
    assert(count >= 10, `nur ${count} Fragen`);
    const known = squash(text);
    const strange = list.filter((c) => !squash(c.a).trim().split(' ').every((w) => known.includes(w)));
    assert(strange.length <= count * 0.1, `Antworten nicht aus dem Text: ${JSON.stringify(strange.slice(0, 3))}`);
    for (const c of list) assert(new Set([c.a, ...c.w]).size === c.w.length + 1 && c.w.length >= 2, JSON.stringify(c));
    const years = list.filter((c) => /^\d{3,4}$/.test(c.a)).length;
    assert(years < count * 0.7, `${years} von ${count} fragen nur nach Jahreszahlen`);
    await shotSettled(page, '41-fragen');
    return `${count} Fragen, davon ${years} Jahreszahlen`;
  });

  await check('Fragen ändern, abwählen, eigene ergänzen – bleibt nach dem Neuladen', async () => {
    await page.locator('.card-main').first().click();
    await page.getByLabel('Richtige Antwort').fill('Meine Antwort');
    await page.locator('.sheet').getByRole('button', { name: 'Sichern' }).click();
    await page.getByText('Meine Antwort', { exact: true }).waitFor({ timeout: 3000 });
    await page.locator('.card-row .check').nth(1).click();
    await page.getByRole('button', { name: /Eigene Frage/ }).click();
    await page.getByLabel('Frage', { exact: true }).fill('Wie hieß Napoleons erste Frau?');
    await page.getByLabel('Richtige Antwort').fill('Joséphine');
    await page.getByLabel('Falsche Antwort 1').fill('Marie-Antoinette');
    await page.getByLabel('Falsche Antwort 2').fill('Katharina');
    await page.locator('.sheet').getByRole('button', { name: 'Sichern' }).click();
    await until(async () => (await page.locator('.card-row').count()) === count + 1, 3000, 'eigene Frage fehlt');
    await sleep(600);
    await page.reload();
    await page.locator('.card-list').waitFor({ timeout: 20000 });
    const list = await cards();
    assert(list.length === count + 1, `${list.length} statt ${count + 1} Fragen`);
    assert(list.some((c) => c.a === 'Meine Antwort') && list.some((c) => c.a === 'Joséphine'), 'Änderung verloren');
    assert((await page.locator('.card-row.off').count()) === 1, 'abgewählte Frage wieder aktiv');
  });

  await check('Lauf mit dem eigenen Material', async () => {
    const own = await cards();
    const off = await page.locator('.card-row.off .card-q').textContent();
    await page.locator('.start-bar .play-btn:not([disabled])').click({ timeout: 60000 });
    await until(async () => (await page.evaluate(() => window.__engine?.debugInfo().mode)) === 'run', 60000, 'Spiel läuft nicht');
    const r = await page.evaluate(() => {
      const e = window.__engine;
      e.setActive(false);
      window.__draw(false);
      e.autopilot = 'correct';
      const asked = [];
      for (let i = 0; i < 60 * 200 && e.sim.correct < 4; i++) {
        e.frame(1 / 60);
        const g = e.sim.plan.gates.find((x) => x.state === 'asked');
        if (g && !asked.some((q) => q.prompt === g.question.prompt)) asked.push({ prompt: g.question.prompt, right: g.question.answers[g.question.correctIndex], caption: g.question.caption });
      }
      return { asked, correct: e.sim.correct };
    });
    assert(r.correct === 4 && r.asked.length >= 4, `${r.correct} richtig, ${r.asked.length} Fragen`);
    for (const q of r.asked) assert(own.some((c) => q.prompt === c.q || c.q.includes(q.prompt)), `fremde Frage: ${JSON.stringify(q)}`);
    assert(!r.asked.some((q) => q.prompt === off), 'abgewählte Frage kommt dran');
    await page.evaluate(() => {
      window.__draw(true);
      window.__engine.setActive(true);
      window.__engine.frame(0);
    });
    await sleep(700);
    await shotSettled(page, '42-lauf-material');
    await page.evaluate(() => window.__engine.pause());
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();
    return r.asked.map((q) => q.prompt.slice(0, 40)).join(' | ');
  });

  await check('Tabelle und Abbildung im PDF, Themenabdeckung, neue Frage zu einem Thema', async () => {
    await page.goto(`${BASE}#/hochladen/bio`);
    await upload.setInputFiles([tabelle]);
    await read(1, 60000);
    await page.locator('.cover .row').first().waitFor({ timeout: 8000 });
    assert(/Abbildungen/.test(await page.locator('.gaps').textContent()), 'kein Hinweis auf die Abbildung');
    await save();
    const list = await cards();
    const amylase = list.find((c) => /Amylase/.test(c.q) && /Bildungsort/.test(c.q));
    assert(amylase?.a === 'Speicheldrüsen' && amylase.w.every((w) => ['Magen', 'Bauchspeicheldrüse'].includes(w)), `Tabelle nicht verstanden: ${JSON.stringify(list.map((c) => c.q))}`);
    const topics = await page.$$eval('#app .cover .row-title', (l) => l.map((x) => x.textContent));
    assert(topics.length === 3 && topics.includes('Der Magen'), `Themen: ${topics.join(', ')}`);
    assert(/kann sie nicht garantieren/.test(await page.locator('.screen, main').first().textContent()), 'ehrlicher Hinweis fehlt');
    await shotSettled(page, '43-themen');
    // Fragen eines Themas ansehen, dann eine neue entstehen lassen oder selbst schreiben
    await page.locator('.cover .row').filter({ hasText: 'Der Magen' }).click();
    await page.locator('.sheet').getByRole('button', { name: 'Fragen ansehen' }).click();
    await until(async () => (await page.locator('.card-row').count()) < list.length, 3000, 'Thema filtert nicht');
    await page.locator('.cover .row').filter({ hasText: 'Der Magen' }).click();
    await page.locator('.sheet').getByRole('button', { name: 'Neue Frage erstellen lassen' }).click();
    await page.getByLabel('Frage', { exact: true }).fill('Welche Säure steckt im Magensaft?');
    await page.getByLabel('Richtige Antwort').fill('Salzsäure');
    await page.getByLabel('Falsche Antwort 1').fill('Salzsäure');
    await page.getByLabel('Falsche Antwort 2').fill('Zitronensäure');
    assert(!(await page.locator('.sheet').getByRole('button', { name: 'Sichern' }).isEnabled()) || (await page.locator('.card-hints').count()), 'doppelte Antwort nicht bemerkt');
    await page.getByLabel('Falsche Antwort 1').fill('Schwefelsäure');
    await page.locator('.sheet').getByRole('button', { name: 'Sichern' }).click();
    await until(async () => (await cards()).some((c) => c.q === 'Welche Säure steckt im Magensaft?'), 3000, 'neue Frage fehlt beim Thema');
    return `${list.length} Fragen zu ${topics.length} Themen`;
  });

  await check('Test aus dem Material: Länge und Stufe wählbar, Auswertung mit Themen und Fundstelle', async () => {
    await page.locator('.test-options').getByRole('button', { name: 'Simulation', exact: true }).click();
    const text = await page.locator('.test-info').textContent();
    const n = +/(\d+) Fragen/.exec(text)[1];
    await page.getByRole('button', { name: 'Test starten' }).first().click();
    await until(async () => (await page.evaluate(() => window.__engine?.debugInfo().mode)) === 'run', 60000, 'Test läuft nicht');
    await page.evaluate(async () => {
      const e = window.__engine;
      e.setActive(false);
      window.__draw(false);
      e.autopilot = 'wrong';
      for (let i = 0; i < 900 * 60 && e.mode === 'run'; i++) {
        e.frame(1 / 60);
        if (i % 60 === 0) await new Promise((ok) => setTimeout(ok));
      }
      window.__draw(true);
      e.autopilot = null;
      e.setActive(true);
    });
    const sheet = page.locator('.summary.exam');
    await sheet.waitFor({ timeout: 8000 });
    const report = (await sheet.textContent()).replace(/\s+/g, ' ');
    assert(/0 von \d+ Punkten/.test(report), report.slice(0, 160));
    assert(/Das solltest du wiederholen/.test(report) && /Steht in deinem Material: (Seite 1 ·|Arbeitsblatt Enzyme)/.test(report), `ohne Fundstelle: ${report.slice(0, 400)}`);
    assert((await page.locator('.summary.exam .answer-list li').count()) >= Math.floor(n * 0.8), 'Fehlerliste unvollständig');
    await shotSettled(page, '44-auswertung-material');
    await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();
    return `${n} Fragen, alle falsch, Fundstellen genannt`;
  });

  await check('Ohne Netz: Seite neu laden, Foto und PDF lesen', async () => {
    await offlineReady(page);
    await sleep(1500);
    await phone.setOffline(true);
    await page.goto(`${BASE}#/`);
    await page.reload();
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await page.goto(`${BASE}#/hochladen/bio`);
    await upload.setInputFiles([pdf, foto]);
    await read(3, 170000);
    await phone.setOffline(false);
    return 'PDF und Texterkennung aus dem Speicher';
  });

  await check('Material: keine Fehler in der Konsole, nichts übertragen', async () => {
    const real = problems.filter((p) => !/ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(p)); // absichtlich ohne Netz
    assert(!real.length, real.slice(0, 5).join(' | '));
    assert(!sent.length, sent.slice(0, 3).join(', '));
    assert((await info(page)).mode === 'attract', 'Bühne steht nicht bereit');
  });
  await phone.close();
}
