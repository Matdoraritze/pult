// Dieselben Übergänge in der höchsten Grafikstufe: Schatten, Überstrahlen und Lichtstrahlen dürfen dort nicht blinken.
import { PHONE, assert, check, focus, info, throughTunnels, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext(PHONE);
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  await check('Tunnel in hoher Grafikstufe: nie ein einfarbiges Bild, kein Helligkeitssprung', async () => {
    await page.goto(`${BASE}?grafik=high&seed=7`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 90000 });
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Spiel läuft nicht');
    assert((await info(page)).quality === 'high', 'nicht in hoher Stufe');
    const r = await throughTunnels(page, 3, 0.3);
    assert(r.exits === 3, `nur ${r.exits} Ausfahrten`);
    assert(r.plain < 0.5, `ein Bild besteht zu ${Math.round(r.plain * 100)} % aus einer Farbe`);
    assert(r.step < 0.05, `Helligkeit springt um ${Math.round(r.step * 100)} % (${r.at})`);
    assert(!problems.length, problems.slice(0, 5).join(' | '));
    return `${r.exits} Ausfahrten, ${r.frames} Bilder, höchster Anteil einer Farbe ${Math.round(r.plain * 100)} %, größter Helligkeitsschritt ${(r.step * 100).toFixed(1)} % (${r.at})`;
  });
  await phone.close();
}
