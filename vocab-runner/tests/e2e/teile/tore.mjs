// Wort-Tore und Rückspulen: Beides ist nur Bild. Der Lauf, die Münzen und die Wertung bleiben dieselben.
import { PHONE, assert, changeStored, check, fits, focus, shot, sleep, stored, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  let n = 0;

  /** Neuer Lauf mit festem Startwert, die Prüfung taktet. secret: wie eine Prüfung im Lauf */
  const start = async ({ calm = false, secret = false } = {}) => {
    await page.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' });
    await page.goto(`${BASE}?grafik=low&seed=tore&n=${n++}`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await page.evaluate((secret) => {
      const e = window.__engine;
      const begin = e.startRun.bind(e);
      e.startRun = (o) => {
        e.sim.runner.x = 0;
        const next = o.quiz.next.bind(o.quiz);
        let n = 0;
        o.quiz.next = () => {
          const q = next();
          return q && { ...q, correctIndex: n++ % 3 };
        };
        begin(secret ? { ...o, rules: { ...o.rules, secret: true } } : o);
        e.setActive(false);
      };
    }, secret);
    await page.click('.play-btn');
    await until(async () => (await page.evaluate(() => window.__engine.mode)) === 'run', 20000, 'Spiel läuft nicht');
  };
  /** Bis zur nächsten Antwort laufen und danach `after` Bilder weiter; liefert, was dabei zu sehen war */
  const gate = (how, after = 260) =>
    page.evaluate(
      ([how, after]) => {
        const e = window.__engine;
        window.__draw(false);
        e.autopilot = how;
        const done = () => e.sim.correct + e.sim.wrong;
        const step = () => {
          e.sim.spawner.obstacles.length = 0;
          if (e.sim.hold) e.tap();
          e.frame(1 / 60);
          return e.debugInfo();
        };
        const was = done();
        let guard = 0;
        while (done() === was && guard++ < 6000) step();
        const out = { letters: 0, phases: [], back: 0, P: [], coins: e.sim.coins, correct: e.sim.correct, wrong: e.sim.wrong };
        const at = e.sim.P;
        for (let i = 0; i < after; i++) {
          const d = step();
          out.letters = Math.max(out.letters, d.letters);
          if (d.rewind) {
            if (out.phases.at(-1) !== d.rewind.phase) out.phases.push(d.rewind.phase);
            out.back = Math.max(out.back, at - d.rewind.P);
          }
          out.P.push(Math.round(d.P * 100));
        }
        out.left = e.debugInfo().letters;
        out.now = e.debugInfo().rewind;
        window.__draw(true);
        return out;
      },
      [how, after],
    );
  const setting = (patch) => changeStored(page, BASE, 'profile', (p) => ({ ...p, settings: { ...p.settings, ...patch } }));

  let right = null;
  let wrong = null;
  await check('Richtige Antwort: Das Tor zerfällt in seine Buchstaben, danach ist die Bahn wieder leer', async () => {
    await start();
    right = await gate('correct');
    assert(right.correct === 1 && right.letters >= 3, `${right.letters} Buchstaben`);
    assert(right.left === 0, `${right.left} Münzen hängen noch`);
    assert(!right.phases.length, 'nach einer richtigen Antwort zurückgespult');
    return `${right.letters} Buchstaben`;
  });

  await check('Falsche Antwort: Die Szene läuft zurück, zeigt die Lösung und macht nahtlos weiter', async () => {
    await start();
    wrong = await gate('wrong');
    assert(wrong.wrong === 1 && wrong.letters === 0, JSON.stringify(wrong.letters));
    assert(wrong.phases[0] === 'back' && wrong.phases.length >= 2, `Ablauf: ${wrong.phases}`);
    assert(wrong.back > 4, `nur ${wrong.back.toFixed(1)} m zurück`);
    assert(wrong.now === null, 'Rückspulen endet nicht');
    assert(wrong.P.every((p, i) => !i || p >= wrong.P[i - 1]), 'Der Lauf selbst geht rückwärts');
    return `${wrong.back.toFixed(1)} m zurück, ${wrong.phases.join(' → ')}`;
  });

  await check('Rückspulen im Bild: Schild „Zurück“ und Lösung, nichts ragt über den Rand', async () => {
    await start();
    await gate('wrong', 26);
    await page.evaluate(() => window.__engine.stage.render(window.__engine.rig.cam));
    await page.locator('.tape').waitFor({ state: 'visible', timeout: 3000 });
    await sleep(250);
    await shot(page, '61-rueckspulen');
    await fits(page, 'Rückspulen');
  });

  await check('Schnelle Spurwechsel vor und beim Rückspulen: Die Figur bleibt ganz im Bild', async () => {
    const notes = [];
    for (const [width, height] of [[390, 844], [320, 568], [360, 900]]) {
      await page.setViewportSize({ width, height });
      await start();
      const r = await page.evaluate(() => {
        const e = window.__engine;
        const V = e.character.mesh.position.constructor;
        window.__draw(false);
        e.sim.think = 0;
        const out = { frames: 0, worst: 0 };
        let dir = 'left';
        for (let i = 0; i < 60 * 45; i++) {
          e.sim.lives = 3;
          e.sim.spawner.obstacles.length = 0;
          if (e.sim.hold) e.tap();
          const k = i % 47;
          if (k === 0) dir = dir === 'left' ? 'right' : 'left';
          if (k === 0 || k === 3) e.sim.input(dir);
          e.frame(1 / 60);
          if (!e.debugInfo().rewind) continue;
          out.frames++;
          e.rig.cam.updateMatrixWorld(true);
          const p = e.character.mesh.getWorldPosition(new V());
          for (const dx of [-0.42, 0.42]) out.worst = Math.max(out.worst, Math.abs(new V(p.x + dx, p.y + 1.1, p.z).project(e.rig.cam).x));
        }
        window.__draw(true);
        return out;
      });
      assert(r.frames > 150, `${width}×${height}: nur ${r.frames} Bilder beim Rückspulen`);
      assert(r.worst < 0.95, `${width}×${height}: Körperkante bei ${Math.round(r.worst * 100)} % der halben Bildbreite`);
      notes.push(`${width}×${height}: ${Math.round(r.worst * 100)} %`);
    }
    await page.setViewportSize(PHONE.viewport);
    return notes.join(', ');
  });

  await check('Pause mitten im Rückspulen: danach geht es weiter, das Schild bleibt nicht hängen', async () => {
    await start();
    await gate('wrong', 20);
    await page.evaluate(() => (window.__engine.setActive(true), window.__engine.pause()));
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await until(async () => (await page.evaluate(() => window.__engine.debugInfo().rewind)) === null, 12000, 'hängt im Rückspulen');
    await page.locator('.tape').waitFor({ state: 'detached', timeout: 3000 });
  });

  await check('Ohne Effekt ist der Lauf derselbe: Schalter aus, ruhige Bewegung und Prüfung zeigen nichts davon', async () => {
    await setting({ rewind: false });
    await start();
    const off = await gate('wrong');
    assert(!off.phases.length, `trotz Schalter: ${off.phases}`);
    assert(off.P.join() === wrong.P.join() && off.coins === wrong.coins, 'Der Lauf ist ohne Rückspulen ein anderer');
    await setting({ rewind: true });
    await start({ calm: true });
    const calm = await gate('wrong');
    assert(!calm.phases.length, `trotz ruhiger Bewegung: ${calm.phases}`);
    await start({ calm: true });
    const still = await gate('correct');
    assert(!still.letters && still.coins === right.coins, `ruhig: ${still.letters} Buchstaben, ${still.coins} statt ${right.coins} Münzen`);
    for (const how of ['correct', 'wrong']) {
      await start({ secret: true });
      const s = await gate(how);
      assert(!s.letters && !s.phases.length, `Prüfung verrät die Antwort (${how}): ${s.letters} Buchstaben, ${s.phases}`);
    }
  });

  await check('Einstellungen: „Zurückspulen nach Fehlern“ lässt sich ausschalten und bleibt aus', async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`${BASE}?grafik=low&n=${n++}#/einstellungen`);
    const box = page.locator('#app #set-rewind');
    await box.waitFor({ state: 'attached', timeout: 60000 });
    assert(await box.isChecked(), 'nicht von Anfang an eingeschaltet');
    await page.locator('#app label[for="set-rewind"]').click();
    await until(async () => (await stored(page, 'profile')).settings.rewind === false, 4000, 'nicht gespeichert');
    await page.reload();
    await box.waitFor({ state: 'attached', timeout: 60000 });
    assert(!(await box.isChecked()), 'nach dem Neuladen wieder an');
  });

  await check('Wort-Tore und Rückspulen: keine Fehler', async () => {
    assert(!problems.length, problems.slice(0, 3).join(' | '));
  });
  await context.close();
}
