// Handy: Power-ups, Schild, Combos, Kollision, Auswertung, Erfolge und Bestenliste.
import { PHONE, assert, check, drop, focus, info, shot, shotSettled, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext(PHONE);
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  await page.goto(BASE);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  await page.click('.play-btn');
  await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');

  await check('Power-ups: einsammeln, Anzeige mit Restzeit, Ablauf', async () => {
    // Figur bleibt in ihrer Spur, die Strecke wird frei gehalten
    await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = null;
      window.__free = setInterval(() => (e.sim.spawner.obstacles.length = 0), 20);
    });
    await page.locator('.hint').waitFor({ timeout: 5000 }); // Steuerungshilfe des ersten Laufs
    const names = { double: 'Münzen ×2', boost: 'Punkte ×2', shield: 'Schild', magnet: 'Magnet' };
    const before = (await info(page)).powerupsCollected;
    for (const [kind, name] of Object.entries(names)) {
      await drop(page, kind);
      await page.locator(`.power-chip[aria-label^="${name}"]`).waitFor({ timeout: 8000 });
      assert((await info(page)).power[kind] > 0, `${name} wirkt nicht`);
      assert(!(await page.locator('.hint').count()), 'Steuerungshilfe liegt über den Power-ups');
    }
    await shot(page, '14-power-ups');
    // mindestens vier – unterwegs kann noch eins von selbst dazukommen
    assert((await info(page)).powerupsCollected >= before + 4, 'nicht alle gezählt');
    const magnet = page.locator('.power-chip[aria-label^="Magnet"]');
    const left = async () => Number((await magnet.getAttribute('aria-label')).match(/(\d+) Sekunden/)[1]);
    const first = await left();
    assert(first >= 8 && first <= 10, `Restzeit ${first} s`);
    await until(async () => (await left()) <= first - 2, 8000, 'Restzeit zählt nicht herunter');
    await magnet.waitFor({ state: 'detached', timeout: 40000 });
    assert((await info(page)).power.magnet === 0, 'Magnet läuft nicht ab');
    return `Magnet: ${first} s angezeigt, danach weg`;
  });

  await check('Schild fängt einen Aufprall ab', async () => {
    await drop(page, 'shield');
    await until(async () => (await info(page)).power.shield > 25, 8000, 'Schild nicht aktiv');
    const before = await info(page);
    await page.evaluate(() => {
      clearInterval(window.__free);
      const { sim } = window.__engine;
      sim.spawner.obstacles.push({ id: 2e6, kind: 'tram', lane: sim.runner.lane, s: sim.P + 14, len: 10.6, k: 0, variant: 0, hit: false });
    });
    await page.getByText('Der Schild hat dich geschützt').waitFor({ timeout: 8000 });
    const after = await info(page);
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    assert(after.shieldSaves === before.shieldSaves + 1, 'Rettung nicht gezählt');
    assert(after.lives === before.lives, `Leben ${before.lives} → ${after.lives}`);
    assert(after.power.shield === 0, 'Schild nicht verbraucht');
  });

  await check('Combo: Bonus ab 3 richtigen, falsche Antwort setzt zurück', async () => {
    const banner = page.locator('.combo-banner');
    await banner.waitFor({ timeout: 90000 });
    const text = (await banner.textContent()).replace(/\s+/g, ' ').trim();
    await shot(page, '15-combo');
    assert(/Combo (3|5|10).*\+\d+.*Punkte.*\+\d+ Münzen/.test(text), `Combo-Anzeige: ${text}`);
    const d = await info(page);
    assert(d.streak >= 3 && d.combos >= 1, `Serie ${d.streak}, Combos ${d.combos}`);
    await page.evaluate(() => (window.__engine.autopilot = 'wrong'));
    await page.locator('.hud-combo.lost').waitFor({ timeout: 40000 });
    const e = await info(page);
    assert(e.streak === 0, `Serie nach falscher Antwort: ${e.streak}`);
    assert(e.bestStreak >= 3, 'beste Serie verloren');
    return text;
  });

  await check('Kollision kostet ein Leben', async () => {
    await page.evaluate(() => (window.__engine.autopilot = null));
    const lives = (await info(page)).lives;
    await until(async () => (await info(page)).lives < lives, 90000, 'keine Kollision');
  });

  let runScore = 0;
  await check('Runde beenden und Auswertung', async () => {
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.waitForSelector('.summary-sheet', { timeout: 5000 });
    await shotSettled(page, '06-auswertung');
    runScore = Number((await page.locator('.summary-score').textContent()).replace(/\D/g, ''));
    assert(runScore > 0, 'keine Punkte in der Auswertung');
    assert((await page.locator('.answer-list li').count()) >= 4, 'Antwortliste unvollständig');
    const rewards = await page.locator('.reward-list').textContent();
    for (const name of ['Combo-Bonus', 'Erste Combo', 'Aufgeladen', 'Werkzeugkasten', 'Gerade noch']) assert(rewards.includes(name), `Belohnung „${name}“ fehlt`);
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.waitForSelector('.play-btn', { timeout: 5000 });
    const rec = await page.locator('.pill-stat').first().textContent();
    assert(rec.replace(/\D/g, '') === String(runScore), `Rekord ${rec} ≠ ${runScore}`);
    return `${runScore} Punkte`;
  });

  await check('Erfolge: freigeschaltet, sichtbar, nach Neuladen noch da', async () => {
    const label = await page.getByRole('button', { name: /^Erfolge/ }).getAttribute('aria-label');
    const n = Number(label.match(/(\d+) von/)?.[1]);
    assert(n >= 4, `nur ${n} Erfolge`);
    await page.getByRole('button', { name: /^Erfolge/ }).click();
    const done = page.locator('.trophy:not(.locked)');
    await until(async () => (await done.count()) === n, 4000, `${await done.count()} statt ${n} Abzeichen`);
    await shotSettled(page, '16-erfolge');
    await page.getByRole('button', { name: /^Erste Combo/ }).click();
    await page.getByText(/^Freigeschaltet am/).waitFor({ timeout: 3000 });
    await page.reload();
    await until(async () => (await done.count()) === n, 15000, 'Erfolge nach dem Neuladen verloren');
    return `${n} freigeschaltet`;
  });

  await check('Bestenliste zeigt die Runde', async () => {
    await page.goto(`${BASE}#/statistik`);
    const row = page.locator('.board li').first();
    await row.waitFor({ timeout: 5000 });
    const score = (await row.locator('.row-title').textContent()).replace(/\D/g, '');
    assert(score === String(runScore), `${score} ≠ ${runScore}`);
    await shotSettled(page, '17-statistik');
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn', { timeout: 5000 });
  });

  await check('Belohnungen: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await phone.close();
}
