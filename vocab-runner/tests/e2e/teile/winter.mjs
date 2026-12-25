// Licht nach Tageszeit, Schnee und Regen.
import { PHONE, assert, check, focus, shot, sleep, throughTunnels, until, watch } from '../lib.mjs';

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
    const choose = (p, label) => p.getByRole('group', { name: 'Wetter' }).getByRole('button', { name: label, exact: true }).click();
    await choose(summer.p, 'Schnee');
    await summer.p.goto(`${BASE}#/`);
    await until(async () => (await snow(summer.p)).menge === 1, 5000, 'im Juli auf „Schnee“ kein Schnee');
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
    await choose(p, 'Klar');
    await p.goto(`${BASE}#/`);
    await until(async () => (await snow(p)).menge === 0, 5000, '„Klar“ wirkt nicht');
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

  await check('Regen: auf Wunsch sofort und in beiden Welten, unter Dächern trocken, bleibt nach dem Neuladen', async () => {
    const context = await browser.newContext(PHONE);
    // auch im Fehlerfall schließen: Eine offene Seite bremst sonst alles danach
    try {
      const p = await context.newPage();
      focus(p);
      watch(p, problems);
      const start = async () => {
        await p.goto(BASE);
        await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      };
      // Der Übergang dauert gut eine Spielsekunde, in Software-Grafik entsprechend länger
      const rain = () =>
        p.evaluate(() => {
          const e = window.__engine;
          const [drops, splashes] = e.ambient.rain.meshes;
          return { menge: e.stage.rain, tropfen: drops.visible && splashes.visible, anzahl: drops.geometry.instanceCount, licht: e.stage.moodIndex, schnee: e.stage.snowing };
        });
      await start();
      let r = await rain();
      assert(r.menge === 0 && !r.tropfen, `am Anfang: ${JSON.stringify(r)}`);
      const choose = async (label) => {
        await p.evaluate(() => (location.hash = '#/einstellungen'));
        await p.getByRole('group', { name: 'Wetter' }).getByRole('button', { name: label, exact: true }).click();
        await p.evaluate(() => (location.hash = '#/'));
      };
      await choose('Regen');
      await until(async () => (await rain()).menge === 1, 25000, 'es regnet nicht');
      r = await rain();
      assert(r.tropfen && r.licht === 0 && !r.schnee, JSON.stringify(r));
      await sleep(500);
      await shot(p, '39-regen-start');
      await p.evaluate(() => window.__engine.travel('tempel'));
      r = await rain();
      assert(r.menge === 1 && r.tropfen, `Tempelstadt: ${JSON.stringify(r)}`);
      await shot(p, '39-regen-tempel');
      // weniger Bewegung: deutlich weniger Tropfen
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await until(async () => (await rain()).anzahl < r.anzahl * 0.5, 4000, 'mit weniger Bewegung gleich viele Tropfen');
      await p.emulateMedia({ reducedMotion: 'no-preference' });
      await start();
      await until(async () => (await rain()).menge === 1, 25000, 'Wahl nach Neuladen verloren');
      await choose('Klar');
      await until(async () => (await rain()).menge === 0, 25000, '„Klar“ wirkt nicht');
      assert(!(await rain()).tropfen, 'Tropfen bei klarem Wetter');
      return `${r.anzahl} Tropfen`;
    } finally {
      await context.close();
    }
  });

  await check('Regen bei „Auto“: beginnt und endet im Tunnel, ohne dass das Bild springt', async () => {
    const context = await browser.newContext(PHONE);
    // auch im Fehlerfall schließen: Eine offene Seite bremst sonst alles danach
    try {
      const p = await context.newPage();
      focus(p);
      watch(p, problems);
      await p.goto(`${BASE}?grafik=low&seed=3`);
      await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      await p.click('.play-btn');
      await p.waitForFunction(() => window.__engine.mode === 'run', null, { timeout: 20000 });
      // Wetter aussuchen, bei dem es hinter dem ersten Tunnel regnet und hinter dem zweiten nicht
      const seed = await p.evaluate(() => {
        const s = window.__engine.stage;
        const wet = (n) => s.moodAt(0, n) > 3;
        for (let k = 0; k < 1; k += 0.013) {
          s.weatherSeed = k;
          if (wet(1) && !wet(2)) break;
        }
        window.__wet = [];
        const update = s.update.bind(s);
        s.update = (f) => {
          update(f);
          const at = -f.cam.position.z;
          const inside = f.tunnels.some((t) => at > t.entry && at < t.exit);
          const last = window.__wet[window.__wet.length - 1];
          if (!last || Math.abs(last.rain - s.rain) > 1e-6 || last.inside !== inside) window.__wet.push({ rain: s.rain, inside, licht: s.moodIndex });
        };
        return s.weatherSeed;
      });
      const r = await throughTunnels(p, 2, 0.3);
      assert(r.exits === 2, `nur ${r.exits} Ausfahrten`);
      assert(r.step < 0.05, `Helligkeit springt um ${Math.round(r.step * 100)} % (${r.at})`);
      const log = await p.evaluate(() => window.__wet);
      // Draußen ändert sich nichts: Jeder Wechsel liegt im Tunnel
      const outside = [];
      for (const x of log) if (!x.inside && outside[outside.length - 1] !== x.rain) outside.push(x.rain);
      assert(outside.join() === '0,1,0', `Regen draußen: ${outside} (Start ${seed})`);
      assert(log.every((x) => x.licht >= 0 && x.licht < 4), 'Tageszeit außerhalb 0–3');
      return `trocken → Regen → trocken, größter Helligkeitsschritt ${(r.step * 100).toFixed(1)} %`;
    } finally {
      await context.close();
    }
  });

  await check('Licht und Wetter: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
}
