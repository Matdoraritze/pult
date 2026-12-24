// Licht nach Tageszeit und Winter in der Wortstadt.
import { PHONE, assert, check, focus, shot, sleep, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const problems = [];

  await check('Licht folgt der Uhr und lässt sich fest einstellen', async () => {
    const context = await browser.newContext(PHONE);
    await context.addInitScript(() => (window.__hour = 23));
    const p = await context.newPage();
    focus(p);
    watch(p, problems);
    const mood = () => p.evaluate(() => window.__engine.stage.moodIndex);
    const open = async () => {
      await p.goto(BASE);
      await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      await sleep(600);
    };
    await open();
    assert((await mood()) === 2, `nachts ${await mood()}`);
    await shot(p, '35-start-nacht');
    for (const [label, index, name] of [['Morgen', 3, 'morgen'], ['Abend', 1, 'abend'], ['Tag', 0, 'tag']]) {
      await p.goto(`${BASE}#/einstellungen`);
      await p.getByRole('group', { name: 'Tageszeit' }).getByRole('button', { name: label, exact: true }).click();
      await p.goto(`${BASE}#/`);
      await until(async () => (await mood()) === index, 5000, `${label}: ${await mood()}`);
      await sleep(1600);
      await shot(p, `36-start-${name}`);
    }
    await open();
    assert((await mood()) === 0, 'Wahl nach Neuladen verloren');
    await context.close();
  });

  await check('Schnee: im Winter von selbst, im Sommer nicht, auf Wunsch immer oder nie; im Dschungel nie', async () => {
    const snow = (p) => p.evaluate(() => ({ menge: window.__snow(), flocken: window.__engine.ambient.flakes.visible }));
    const open = async (month) => {
      const context = await browser.newContext(PHONE);
      await context.addInitScript((m) => {
        window.__month = m;
        window.__snow = () => window.__engine.ambient.flakes.material.uniforms.uSnow.value.x;
      }, month);
      const p = await context.newPage();
      focus(p);
      watch(p, problems);
      await p.goto(BASE);
      await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      return { context, p };
    };
    const summer = await open(6);
    let s = await snow(summer.p);
    assert(s.menge === 0 && !s.flocken, `Juli: ${JSON.stringify(s)}`);
    await summer.p.goto(`${BASE}#/einstellungen`);
    const choose = (p, label) => p.getByRole('group', { name: 'Winter in der Wortstadt' }).getByRole('button', { name: label, exact: true }).click();
    await choose(summer.p, 'Immer');
    await summer.p.goto(`${BASE}#/`);
    await until(async () => (await snow(summer.p)).menge === 1, 5000, 'im Juli auf „Immer“ kein Schnee');
    await summer.context.close();

    const { context, p } = await open(0);
    s = await snow(p);
    assert(s.menge === 1 && s.flocken, `Januar: ${JSON.stringify(s)}`);
    await sleep(800);
    await shot(p, '38-winter-start');
    await p.evaluate(() => window.__engine.travel('tempel'));
    s = await snow(p);
    assert(s.menge === 0 && !s.flocken, `Tempelstadt: ${JSON.stringify(s)}`);
    await p.evaluate(() => window.__engine.travel('stadt'));
    assert((await snow(p)).menge === 1, 'nach der Rückkehr kein Schnee');
    await p.goto(`${BASE}#/einstellungen`);
    await choose(p, 'Aus');
    await p.goto(`${BASE}#/`);
    await until(async () => (await snow(p)).menge === 0, 5000, '„Aus“ wirkt nicht');
    await p.reload();
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    assert((await snow(p)).menge === 0, 'Wahl nach Neuladen verloren');
    await context.close();
  });

  await check('Bahnhofshalle: Das Dach steht dort, wo die Halle ist', async () => {
    const context = await browser.newContext(PHONE);
    await context.addInitScript(() => (window.__month = 0));
    const p = await context.newPage();
    focus(p);
    watch(p, problems);
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await p.click('.play-btn');
    await p.waitForFunction(() => window.__engine.mode === 'run', null, { timeout: 20000 });
    const r = await p.evaluate(async () => {
      const e = window.__engine;
      e.setActive(false);
      e.stage.draw = false;
      e.autopilot = 'correct';
      e.sim.think = 0;
      const U = e.ambient.flakes.material.uniforms.uRoof.value;
      const at = () => e.offset + e.sim.P;
      const zone = () => e.world.chunks.find((c) => at() >= c.s0 && at() < c.s0 + 24);
      for (let i = 0; i < 30000; i++) {
        e.frame(1 / 30);
        if (e.sim.state !== 'running') return `Lauf endet bei ${Math.round(e.sim.P)} m`;
        const c = zone();
        if (c?.kind === 'station') return { from: -U.x - c.s0, to: -U.y - c.s0, s: at() - c.s0, inside: at() > -U.x && at() < -U.y };
        if (i % 60 === 0) await new Promise((ok) => setTimeout(ok));
      }
      return 'keinen Bahnhof gefunden';
    });
    assert(typeof r === 'object', String(r));
    assert(r.inside && r.to > 0 && r.from <= 0, JSON.stringify(r));
    await context.close();
  });

  await check('Licht und Winter: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
}
