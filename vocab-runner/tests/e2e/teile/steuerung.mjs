// Handy: Start, Steuerung mit Tasten und Wischen, Fragen und Tore, Pause.
import { MOVE, PHONE, assert, check, clearTrack, focus, info, record, recorded, shot, sleep, swipe, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext(PHONE);
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const cdp = await phone.newCDPSession(page);

  await check('Startseite lädt unter Unterpfad', async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    assert(/Vocab Runner/.test(await page.title()), 'Seitentitel fehlt');
    assert(await page.getByText('Englisch – Starter').count(), 'Beispielliste fehlt');
    await shot(page, '01-start');
  });

  await check('Runde startet', async () => {
    await page.click('.play-btn');
    await page.waitForSelector('.hud', { timeout: 10000 });
    await until(async () => (await info(page)).mode === 'run', 8000, 'Spiel läuft nicht');
    await sleep(600);
    await shot(page, '02-lauf');
  });

  await check('Eingaben wirken sofort (im selben Takt)', async () => {
    const r = await page.evaluate(() => {
      const e = window.__engine;
      const before = e.sim.runner.lane;
      const key = before > 0 ? 'ArrowLeft' : 'ArrowRight';
      window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      return { before, after: e.sim.runner.lane };
    });
    assert(r.after !== r.before, `Spur unverändert (${r.before})`);
  });

  await check('Spurwechsel mit Pfeiltasten', async () => {
    await sleep(350);
    const toLane = async (lane) => {
      for (let i = 0; i < 3 && (await info(page)).lane !== lane; i++) {
        await page.keyboard.press((await info(page)).lane > lane ? 'ArrowLeft' : 'ArrowRight');
        await sleep(260);
      }
      assert((await info(page)).lane === lane, `Spur ${lane} nicht erreicht`);
    };
    await clearTrack(page);
    await toLane(1);
    await toLane(0);
    await toLane(2);
    await toLane(1);
  });

  await check('Springen und Rutschen mit Pfeiltasten', async () => {
    await clearTrack(page);
    await record(page);
    await page.keyboard.press('ArrowUp');
    const top = await until(async () => {
      const r = await recorded(page);
      return r.airAt > 0 && r.maxY > 0.4 && r;
    }, 1200, 'kein Sprung');
    await until(async () => !(await info(page)).airborne, MOVE, 'keine Landung');
    await record(page);
    await page.keyboard.press('ArrowDown');
    await until(async () => (await recorded(page)).slideAt > 0, 1200, 'kein Rutschen');
    return `Sprunghöhe ≥ ${top.maxY.toFixed(2)} m`;
  });

  const askedAt = new Map(); // Tor (Position) → Spielzeit, zu der die Frage erschien
  await check('Fragen mit drei Toren: richtig und falsch', async () => {
    // Testpilot: weicht Hindernissen aus, läuft abwechselnd durch das richtige und ein falsches Tor
    await page.evaluate(() => (window.__engine.autopilot = 'alternate'));
    const start = await info(page);
    const seen = new Set();
    let shots = 0;
    await until(async () => {
      const d = await info(page);
      for (const g of d.gates) if (g.state !== 'planned' && g.state !== 'armed' && !askedAt.has(g.s)) askedAt.set(g.s, d.clock);
      if (shots === 0 && askedAt.size >= 2 && (await page.locator('.q-prompt').count())) {
        await sleep(1500);
        await shot(page, '03-frage-und-tore');
        shots++;
      }
      const res = await page.locator('.q-result').first().textContent({ timeout: 50 }).catch(() => null);
      if (res && /Richtig/.test(res)) seen.add('richtig');
      if (res && /Nicht ganz/.test(res) && (await page.locator('.q-chosen').count()) && (await page.locator('.q-answer').count())) {
        if (!seen.has('falsch')) await shot(page, '04-falsch-lernmoment');
        seen.add('falsch');
      }
      return d.correct - start.correct >= 2 && d.wrong - start.wrong >= 2 && seen.size === 2;
    }, 240000, 'nicht genug beantwortete Tore'); // im vollen Durchlauf rechnet die Software-Grafik nur ein Bruchteil so schnell
    const d = await info(page);
    assert(d.score > start.score + 300, `zu wenig Punkte (${d.score})`);
    assert(d.coins > start.coins, `keine Münzen eingesammelt (${d.coins})`);
    return `${d.correct} richtig, ${d.wrong} falsch, ${Math.round(d.score)} Punkte, ${d.coins} Münzen`;
  });

  await check('Frage etwa alle 10 Sekunden (Standard)', async () => {
    const t = [...askedAt.values()].sort((a, b) => a - b);
    assert(t.length >= 3, `nur ${t.length} Fragen gesehen`);
    const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
    const med = gaps[Math.floor(gaps.length / 2)];
    assert(med > 8.5 && med < 12.5, `Abstand ${med.toFixed(1)} s`);
    return `Median ${med.toFixed(1)} s aus ${gaps.length} Abständen`;
  });

  await check('Pause und weiter', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Weiter' }).waitFor({ timeout: 3000 });
    const p0 = (await info(page)).P;
    await sleep(600);
    assert((await info(page)).P === p0, 'läuft in der Pause weiter');
    await shot(page, '05-pause');
    await page.getByRole('button', { name: 'Weiter' }).click();
    await until(async () => (await info(page)).P > p0 + 1, MOVE, 'läuft nach der Pause nicht weiter');
  });

  await check('Wischen: links, rechts, hoch, runter', async () => {
    // Freie Bahn: In der Überlegungszeit steht die Figur, und Rutschen wirkt absichtlich nicht. Deshalb ohne
    // Testpilot, gleich weitertippen und ohne Halt. Nach den Torprüfungen, damit deren Zeitmessung unberührt bleibt.
    await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = null;
      e.sim.think = 0;
      if (e.sim.hold) e.tap();
    });
    await sleep(700);
    await clearTrack(page);
    let lane = (await info(page)).lane;
    const dir = lane === 0 ? 1 : -1;
    await swipe(cdp, 110 * dir, 0);
    await until(async () => (await info(page)).lane === lane + dir, 1200, 'Wischen zur Seite wirkt nicht');
    lane += dir;
    await sleep(300);
    await swipe(cdp, -110 * dir, 0);
    await until(async () => (await info(page)).lane === lane - dir, 1200, 'Wischen zurück wirkt nicht');
    await sleep(300);
    await record(page);
    const upEnd = await swipe(cdp, 0, -120);
    const up = await until(async () => {
      const r = await recorded(page);
      return r.airAt > 0 && r;
    }, 1200, 'Wischen nach oben springt nicht');
    assert(up.airAt < upEnd, 'Sprung erst beim Loslassen statt während des Wischens');
    await until(async () => !(await info(page)).airborne, MOVE, 'keine Landung');
    await record(page);
    const downEnd = await swipe(cdp, 0, 120);
    const down = await until(async () => {
      const r = await recorded(page);
      return r.slideAt > 0 && r;
    }, 1200, 'Wischen nach unten rutscht nicht');
    assert(down.slideAt < downEnd, 'Rutschen erst beim Loslassen statt während des Wischens');
    return 'Sprung und Rutschen schon während der Bewegung';
  });

  await check('Steuerung: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await phone.close();
}
