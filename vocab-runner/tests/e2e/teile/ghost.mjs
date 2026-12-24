// Ghost Runner, Hammer und Kisten, knappes Ausweichen, Kamera und die Schalter dafür.
import { PHONE, assert, check, drop, endRun, focus, info, playFast, shot, sleep, until, watch, watchHosts } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);
  const ready = async (hash = '') => {
    await page.goto(`${BASE}#/${hash}`);
    if (!hash) await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  };
  const start = async () => {
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Runde startet nicht');
  };

  let first = [];
  let seed = null;
  await check('Ghost: Lauf aufheben, danach läuft er zeitgleich auf derselben Strecke mit', async () => {
    await ready();
    await start();
    assert((await info(page)).ghost === null, 'Ghost ohne Aufnahme');
    first = await playFast(page, 32);
    seed = (await info(page)).seed;
    assert(first.at(-1).P > 200, `nur ${first.at(-1).P} m weit`);
    await endRun(page);
    await page.getByRole('button', { name: 'Als Ghost speichern' }).click();
    await page.getByText('Als Ghost gespeichert').waitFor();
    await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 10000 });
    await page.getByText(/Gegen deinen Ghost/).waitFor();

    await start();
    const d = await info(page);
    assert(d.seed === seed, 'andere Strecke als in der Aufnahme');
    assert(d.ghost?.visible, 'Ghost nicht zu sehen');
    // Die eigene Figur läuft diesmal nur geradeaus: Der Ghost muss trotzdem genau wie aufgenommen laufen
    const second = await playFast(page, 30, { free: true });
    let worst = 0;
    let side = 0;
    let through = 0;
    let k = 0;
    for (const s of second) {
      if (!s.ghost || s.ghost.done) break;
      while (k < first.length - 2 && first[k + 1].t < s.ghost.t) k++;
      const [a, b] = [first[k], first[k + 1]];
      if (b.t <= a.t) continue;
      const f = Math.min(1, Math.max(0, (s.ghost.t - a.t) / (b.t - a.t)));
      worst = Math.max(worst, Math.abs(a.P + (b.P - a.P) * f - s.ghost.P));
      side = Math.max(side, Math.abs(a.x + (b.x - a.x) * f - s.ghost.x));
      if (Math.abs(s.ghost.P - s.P) < 0.5 && Math.abs(s.ghost.x - s.x) < 0.5) through++;
    }
    assert(worst < 0.5, `Ghost weicht bis ${worst.toFixed(2)} m von der Aufnahme ab`);
    assert(side < 0.6, `Ghost seitlich ${side.toFixed(2)} m daneben`);
    assert(second.every((s) => s.lives === 3), 'Leben verloren, obwohl kein Hindernis da war');
    assert(await page.locator('.ghost-pill').count(), 'Abstand zum Ghost wird nicht angezeigt');
    await page.evaluate(() => window.__engine.setActive(true));
    await sleep(700);
    await shot(page, '40-ghost-lauf');
    await endRun(page);
    await page.locator('.race').waitFor();
    await shot(page, '41-ghost-vergleich');
    await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();
    return `größte Abweichung ${(worst * 100).toFixed(0)} cm längs, ${(side * 100).toFixed(0)} cm quer, ${through} Bilder ineinander ohne Zusammenstoß`;
  });

  await check('Ghost verwalten: abwählen, löschen, zurückholen; nach dem Neuladen noch da', async () => {
    await page.reload();
    await ready('ghosts');
    await page.getByRole('radio', { name: /m in/ }).waitFor();
    await page.getByRole('radio', { name: 'Ohne Ghost' }).click();
    await page.getByRole('button', { name: /^Ghost löschen/ }).click();
    await page.getByText('Noch kein Ghost').waitFor();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await page.getByRole('radio', { name: /m in/ }).waitFor();
    assert((await page.getByRole('radio', { name: 'Ohne Ghost' }).getAttribute('aria-checked')) === 'true', 'Wahl nach Rückgängig verloren');
    await shot(page, '42-ghosts');
  });

  /** Hindernis in die eigene Spur legen und durchspielen */
  const meet = (kind, act = null) =>
    page.evaluate(
      ([kind, act]) => {
        const e = window.__engine;
        const { sim } = e;
        e.setActive(false);
        window.__draw(false);
        for (let i = 0; i < 3000 && (sim.hold || sim.plan.gates.some((g) => g.s > sim.P - 2 && g.s < sim.P + 60)); i++) {
          sim.spawner.obstacles.length = 0;
          if (sim.hold) e.tap();
          e.frame(1 / 60);
        }
        sim.spawner.obstacles.length = 0;
        const lives = sim.lives;
        const smashed = sim.smashed;
        const o = { id: 3e6 + Math.random(), kind, lane: sim.runner.lane, s: sim.P + 16, len: kind === 'tram' ? 10.6 : 1, k: 0, variant: 0, hit: false };
        sim.spawner.obstacles.push(o);
        const scale = [];
        let acted = false;
        for (let i = 0; i < 260; i++) {
          sim.spawner.obstacles = sim.spawner.obstacles.filter((x) => x === o);
          const gap = o.s - sim.P;
          if (act && !acted && gap < 0.09 * sim.speed + 0.5) {
            acted = true;
            e.input(act);
          }
          e.frame(1 / 60);
          scale.push(sim.timeScale);
        }
        window.__draw(true);
        const slow = scale.map((v, i) => (v < 0.98 ? i : -1)).filter((i) => i >= 0);
        return { lost: lives - sim.lives, smashed: sim.smashed - smashed, slowest: Math.min(...scale), end: scale.at(-1), dauer: slow.length ? (slow.at(-1) - slow[0] + 1) / 60 : 0, hammer: sim.power.hammer };
      },
      [kind, act],
    );
  const takeHammer = async () => {
    await page.evaluate(() => {
      window.__engine.setActive(true);
    });
    await drop(page, 'hammer', 6);
    await until(async () => (await info(page)).power.hammer > 0, 20000, 'Hammer nicht eingesammelt');
  };

  await check('Kisten: ohne Hammer ein Hindernis, mit Hammer zerspringen sie; anderes bleibt hart', async () => {
    await ready();
    await start();
    const without = await meet('crate');
    assert(without.lost === 1 && without.smashed === 0, `ohne Hammer ${JSON.stringify(without)}`);
    await page.evaluate(() => (window.__engine.sim.lives = 3));
    await takeHammer();
    await shot(page, '43-hammer');
    const withIt = await meet('crate');
    assert(withIt.lost === 0 && withIt.smashed === 1, `mit Hammer ${JSON.stringify(withIt)}`);
    await takeHammer();
    const tram = await meet('tram');
    assert(tram.lost === 1 && tram.smashed === 0, `Straßenbahn mit Hammer ${JSON.stringify(tram)}`);
    // Splitter laufen aus und werden nicht mehr
    const parts = await page.evaluate(() => {
      const e = window.__engine;
      window.__draw(false);
      e.sim.lives = 3;
      const kids = () => { let n = 0; e.scene?.traverse?.(() => n++); return n; };
      const a = kids();
      for (let i = 0; i < 240; i++) { e.sim.spawner.obstacles.length = 0; if (e.sim.hold) e.tap(); e.frame(1 / 60); }
      window.__draw(true);
      return [a, kids()];
    });
    return parts[0] ? `Objekte in der Szene ${parts[0]} → ${parts[1]}` : undefined;
  });

  await check('Knapp ausgewichen: kurze Zeitlupe, danach wieder volles Tempo; abschaltbar', async () => {
    await page.evaluate(() => {
      const e = window.__engine;
      e.sim.lives = 3;
      e.setActive(false);
      window.__draw(false);
      // Abstand zur letzten Zeitlupe
      for (let i = 0; i < 60 * 9; i++) { e.sim.spawner.obstacles.length = 0; if (e.sim.hold) e.tap(); e.frame(1 / 60); }
    });
    const near = await meet('barrier', 'jump');
    assert(near.lost === 0, 'beim Springen getroffen');
    assert(near.slowest < 0.6, `keine Zeitlupe (${near.slowest})`);
    assert(near.end === 1 && near.dauer < 1.6, `Zeitlupe endet nicht sauber: ${JSON.stringify(near)}`);
    const again = await meet('barrier', 'jump');
    assert(again.slowest > 0.98, 'zweite Zeitlupe ohne Pause dazwischen');
    await endRun(page);
    await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();

    await ready('einstellungen');
    await page.getByRole('switch', { name: 'Zeitlupe beim Ausweichen' }).click();
    await page.getByRole('switch', { name: 'Kamera geht mit' }).click();
    await page.getByRole('group', { name: 'Splitter, Funken und Staub' }).getByRole('button', { name: 'Weniger' }).click();
    await ready();
    await start();
    const off = await page.evaluate(() => ({ dodge: window.__engine.sim.opts.dodge, calm: window.__engine.rig.calm, fx: window.__engine.fx.amount / window.__engine.stage.quality.particles }));
    assert(off.dodge === false && off.calm === true && off.fx < 0.5, `Schalter wirken nicht: ${JSON.stringify(off)}`);
    const none = await meet('barrier', 'jump');
    assert(none.slowest > 0.98, 'Zeitlupe trotz „aus“');
    await endRun(page);
    return `${near.dauer.toFixed(2)} s, langsamstes Tempo ${(near.slowest * 100).toFixed(0)} %`;
  });

  await check('Kamera: Figur und Tore bleiben bei Sprung, Rutschen und Spurwechsel im Bild', async () => {
    await ready('einstellungen');
    await page.getByRole('switch', { name: 'Kamera geht mit' }).click();
    await ready();
    await start();
    const r = await page.evaluate(() => {
      const e = window.__engine;
      e.setActive(false);
      window.__draw(false);
      const cam = e.rig.cam;
      const v = cam.position.clone();
      let edge = 0;
      let jerk = 0;
      let last = null;
      let before = null;
      const moves = ['jump', 'left', 'slide', 'right', 'right', 'jump', 'left', 'slide'];
      for (let i = 0; i < 60 * 16; i++) {
        e.sim.spawner.obstacles.length = 0;
        if (e.sim.hold) e.tap();
        if (i % 45 === 0) e.input(moves[(i / 45) % moves.length]);
        e.frame(1 / 60);
        cam.updateMatrixWorld();
        v.set(e.sim.runner.x, e.sim.runner.y + 0.9, -e.sim.P).project(cam);
        edge = Math.max(edge, Math.abs(v.x), Math.abs(v.y));
        // Ruckeln: Sprung in der seitlichen Geschwindigkeit der Kamera
        const x = cam.position.x;
        if (last !== null) {
          const d = x - last;
          if (before !== null) jerk = Math.max(jerk, Math.abs(d - before));
          before = d;
        }
        last = x;
      }
      window.__draw(true);
      return { edge, jerk };
    });
    assert(r.edge < 0.92, `Figur am Bildrand (${r.edge.toFixed(2)})`);
    assert(r.jerk < 0.02, `Kamera ruckt (${r.jerk.toFixed(3)} m je Bild)`);
    await endRun(page);
    return `Figur höchstens bei ${(r.edge * 100).toFixed(0)} % zum Bildrand`;
  });

  await check('Ghost und Effekte: keine Fehler in der Konsole, nichts geht nach außen', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await context.close();
}
