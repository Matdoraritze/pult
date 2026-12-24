// Handy: Power-ups, Schild, Combos, Kollision, Auswertung, Erfolge und Bestenliste.
import { PHONE, assert, check, drop, focus, hurry, info, shot, shotSettled, until, wall, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext(PHONE);
  const page = await phone.newPage();
  focus(page);
  /**
   * Wo nur Spielzeit vergehen soll, rechnet das Spiel, ohne zu zeichnen: In Software-Grafik dauert eine Spielsekunde
   * sonst je nach Auslastung bis zu fünf echte. Anzeigen gehören zur Oberfläche und laufen dabei normal weiter.
   */
  const quick = async (work) => {
    await page.evaluate(() => window.__draw(false));
    try {
      return await work();
    } finally {
      await page.evaluate(() => window.__draw(true));
    }
  };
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
    await hurry(page);
    await page.locator('.hint').waitFor({ timeout: 5000 }); // Steuerungshilfe des ersten Laufs
    const names = { double: 'Münzen ×2', boost: 'Turbo', shield: 'Schild', magnet: 'Magnet' };
    const before = (await info(page)).powerupsCollected;
    for (const [kind, name] of Object.entries(names)) {
      await quick(async () => {
        await drop(page, kind);
        await page.locator(`.power-chip[aria-label^="${name}"]`).waitFor({ timeout: 8000 });
      });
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
    await quick(async () => {
      await until(async () => (await left()) <= first - 2, 8000, 'Restzeit zählt nicht herunter');
      await magnet.waitFor({ state: 'detached', timeout: 40000 });
    });
    assert((await info(page)).power.magnet === 0, 'Magnet läuft nicht ab');
    return `Magnet: ${first} s angezeigt, danach weg`;
  });

  await check('Schild fängt einen Aufprall ab', async () => {
    const before = await quick(async () => {
      await drop(page, 'shield');
      await until(async () => (await info(page)).power.shield > 25, 8000, 'Schild nicht aktiv');
      const now = await info(page);
      await wall(page, 14);
      await page.getByText('Der Schild hat dich geschützt').waitFor({ timeout: 8000 });
      return now;
    });
    const after = await info(page);
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    assert(after.shieldSaves === before.shieldSaves + 1, 'Rettung nicht gezählt');
    assert(after.lives === before.lives, `Leben ${before.lives} → ${after.lives}`);
    assert(after.power.shield === 0, 'Schild nicht verbraucht');
  });

  await check('Combo: Bonus ab 3 richtigen, falsche Antwort setzt zurück', async () => {
    // Die ersten beiden Fragen ohne Zeichnen vorspulen: In Software-Grafik dauern drei Tore sonst bis zu zwei Minuten
    await page.evaluate(async () => {
      const e = window.__engine;
      e.autopilot = 'correct';
      window.__draw(false);
      for (let i = 0; e.sim.streak < 2 && i < 60 * 90; i++) {
        e.frame(1 / 60);
        if (i % 60 === 59) await new Promise((ok) => setTimeout(ok)); // Oberfläche mitlaufen lassen
      }
      window.__draw(true);
    });
    const banner = page.locator('.combo-banner');
    await banner.waitFor({ timeout: 90000 });
    const text = (await banner.textContent()).replace(/\s+/g, ' ').trim();
    await shot(page, '15-combo');
    assert(/Combo (3|5|10).*\+\d+.*Punkte.*\+\d+ Münzen/.test(text), `Combo-Anzeige: ${text}`);
    const d = await info(page);
    assert(d.streak >= 3 && d.combos >= 1, `Serie ${d.streak}, Combos ${d.combos}`);
    await page.evaluate(() => (window.__engine.autopilot = 'wrong'));
    await quick(() => page.locator('.hud-combo.lost').waitFor({ timeout: 40000 }));
    const e = await info(page);
    assert(e.streak === 0, `Serie nach falscher Antwort: ${e.streak}`);
    assert(e.bestStreak >= 3, 'beste Serie verloren');
    return text;
  });

  await check('Zeitlupe bei zehn richtigen: kurz, steuerbar, danach geht alles normal weiter', async () => {
    const r = await page.evaluate(async () => {
      const e = window.__engine;
      const { sim } = e;
      e.setActive(false); // Bild für Bild selbst takten
      window.__draw(false);
      const free = () => {
        sim.spawner.obstacles.length = 0;
        sim.spawner.powerups.length = 0;
      };
      const until = (fn, max) => {
        for (let i = 0; i < max * 60; i++) {
          if (fn()) return i / 60;
          free();
          e.frame(1 / 60);
        }
        return -1;
      };
      const out = {};
      e.autopilot = null;
      if (until(() => sim.state === 'running' && sim.timeScale === 1 && !sim.moment, 10) < 0) throw new Error('kein normales Tempo');
      // Spurwechsel zum Vergleich: Zeit, bis die Figur drüben ist
      const cross = () => {
        const dir = sim.runner.lane > 0 ? 'left' : 'right';
        const from = sim.runner.x;
        sim.input(dir);
        const t = until(() => Math.abs(sim.runner.x - from) > 2.2, 3);
        return t;
      };
      out.normal = cross();
      sim.streak = 9;
      e.autopilot = 'correct';
      const n = sim.correct;
      if (until(() => sim.correct > n, 40) < 0) throw new Error('kein Tor');
      out.streak = sim.streak;
      out.stage = sim.moment?.stage;
      e.autopilot = null;
      await new Promise((ok) => setTimeout(ok, 60)); // Oberfläche zieht nach
      out.line = document.querySelector('.moment-line')?.textContent ?? '';
      if (until(() => sim.timeScale < 0.35, 3) < 0) throw new Error('keine Zeitlupe');
      const p0 = sim.P;
      out.slowCross = cross();
      out.moving = sim.P > p0;
      sim.input('jump');
      e.frame(1 / 60);
      out.jumps = sim.runner.airborne;
      out.rest = until(() => sim.timeScale === 1 && !sim.moment, 6);
      out.speedBack = sim.speed;
      // nächste Frage ganz normal
      e.autopilot = 'correct';
      const m = sim.correct;
      out.next = until(() => sim.correct > m, 40);
      out.after = { streak: sim.streak, moment: !!sim.moment, lives: sim.lives, state: sim.state };
      window.__draw(true);
      e.setActive(true);
      return out;
    });
    assert(r.streak === 10 && r.stage === 1, `Serie ${r.streak}, Stufe ${r.stage}`);
    assert(/Zehn in Folge/.test(r.line), `Anzeige: „${r.line}“`);
    assert(r.slowCross > 0 && r.slowCross < r.normal * 2, `Spurwechsel dauert in der Zeitlupe ${r.slowCross.toFixed(2)} s statt ${r.normal.toFixed(2)} s`);
    assert(r.moving && r.jumps, 'Sprung wirkt in der Zeitlupe nicht');
    assert(r.rest >= 0 && r.rest < 2.5, `Zeitlupe endet nicht (${r.rest})`);
    assert(r.next > 0 && r.after.streak === 11 && !r.after.moment, `danach: ${JSON.stringify(r.after)}`);
    return `Spurwechsel ${r.slowCross.toFixed(2)} s (normal ${r.normal.toFixed(2)} s), nächste Antwort zählt als elfte`;
  });

  await check('Kollision kostet ein Leben', async () => {
    await page.evaluate(() => (window.__engine.autopilot = null));
    const lives = (await info(page)).lives;
    await quick(() => until(async () => (await info(page)).lives < lives, 90000, 'keine Kollision'));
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
    const rec = await page.getByRole('button', { name: /^Spielmodus: Freier Lauf/ }).locator('.row-sub').textContent();
    assert(/Rekord/.test(rec) && rec.replace(/\D/g, '') === String(runScore), `${rec} ≠ ${runScore}`);
    return `${runScore} Punkte`;
  });

  await check('Erfolge: freigeschaltet, sichtbar, nach Neuladen noch da', async () => {
    const label = await page.getByRole('button', { name: /^Erfolge/ }).getAttribute('aria-label');
    const n = Number(label.match(/(\d+) von/)?.[1]);
    assert(n >= 4, `nur ${n} Erfolge`);
    await page.getByRole('button', { name: /^Erfolge/ }).click();
    const done = page.locator('.trophy:not(.locked)');
    await until(async () => (await done.count()) === n, 4000, async () => `${await done.count()} statt ${n} Abzeichen`);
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
    await page.waitForSelector('.play-btn', { timeout: 60000 }); // Die Seite ist frisch geladen, die Bühne entsteht noch
  });

  await check('Belohnungen: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await phone.close();
}
