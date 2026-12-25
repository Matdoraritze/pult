// Die Umgebung antwortet auf den Lauf: Stöße im Laub, wache Lichter, Vögel am Wegrand – nur als Bild, nie als Hindernis.
import { PHONE, assert, check, focus, sleep, until, watch } from '../lib.mjs';

/** Neuer Lauf mit festem Startwert, ohne Zeichnen im festen Takt */
async function start(page, BASE, { calm = false } = {}) {
  await page.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' });
  await page.goto(`${BASE}?seed=spielwelt&r=${calm}`);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  // Die Figur der Startseite läuft zufällig umher: Hier beginnt jeder Lauf in der Mitte, und ab dann taktet die Prüfung
  await page.evaluate(() => {
    const e = window.__engine;
    const begin = e.startRun.bind(e);
    e.startRun = (o) => {
      e.sim.runner.x = 0;
      e.echo.reset();
      // welche Spur richtig ist, würfelt sonst jeder Lauf neu
      const next = o.quiz.next.bind(o.quiz);
      let n = 0;
      o.quiz.next = () => {
        const q = next();
        return q && { ...q, correctIndex: n++ % 3 };
      };
      begin(o);
      e.setActive(false);
    };
  });
  await page.click('.play-btn');
  await until(async () => (await page.evaluate(() => window.__engine.mode)) === 'run', 20000, 'Spiel läuft nicht');
  await page.evaluate(() => {
    const e = window.__engine;
    window.__draw(false);
    window.__steps = (n, each) => {
      for (let i = 0; i < n; i++) {
        if (e.sim.hold) e.tap();
        e.frame(1 / 60);
        each?.(e, i);
      }
    };
  });
}

export default async function ({ browser, BASE }) {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  await check('Sprung, Landung, Münzen, Serie und Schub: Die Umgebung antwortet und beruhigt sich wieder', async () => {
    await start(page, BASE);
    const r = await page.evaluate(() => {
      const e = window.__engine;
      const echo = () => e.debugInfo().echo;
      const clear = (e) => {
        e.sim.spawner.obstacles.length = 0;
        e.sim.spawner.coins.length = 0;
        e.sim.spawner.powerups.length = 0;
      };
      clear(e);
      window.__steps(90, clear);
      const calm = echo();
      e.sim.input('jump');
      window.__steps(2, clear);
      const jump = echo();
      let land = 0;
      window.__steps(60, (e) => (clear(e), (land = Math.max(land, echo().waves))));
      e.sim.streak = 14;
      window.__steps(90, (e) => (clear(e), (e.sim.streak = 14)));
      const awake = echo();
      e.sim.streak = 0;
      const [x] = e.sim.spawner.powerups;
      if (x) throw new Error('Power-up übrig');
      e.sim.spawner.powerups.push({ id: 9999, s: e.sim.P + 2, lane: e.sim.runner.lane, y: 1, kind: 'boost', taken: false });
      window.__steps(40);
      const boost = echo();
      e.sim.power.boost = 0;
      window.__steps(60 * 9, (e) => {
        clear(e);
        e.sim.streak = 0;
        e.sim.power.boost = 0;
      });
      return { calm, jump, land, awake, boost, after: echo() };
    });
    assert(r.calm.waves === 0 && r.calm.flash === 0, `anfangs nicht ruhig: ${JSON.stringify(r.calm)}`);
    assert(r.jump.waves >= 1, 'kein Stoß beim Absprung');
    assert(r.land >= 2, 'kein Stoß bei der Landung');
    assert(r.awake.awake > 0.6, `Serie weckt nichts: ${r.awake.awake.toFixed(2)}`);
    assert(r.boost.wind > 0.5 && r.boost.waves >= 1, `Schub bringt keinen Wind: ${JSON.stringify(r.boost)}`);
    assert(r.after.waves === 0 && r.after.wind < 0.02 && r.after.awake < 0.05, `beruhigt sich nicht: ${JSON.stringify(r.after)}`);
    return `Serie 14: ${r.awake.awake.toFixed(2)}, Schub: Wind ${r.boost.wind.toFixed(2)}`;
  });

  await check('Vögel fliegen vor der Figur auf und bleiben immer neben der Strecke', async () => {
    const r = await page.evaluate(() => {
      const e = window.__engine;
      const out = { most: 0, flying: 0, inner: Infinity, early: 0 };
      window.__steps(60 * 45, (e) => {
        e.sim.spawner.obstacles.length = 0;
        const b = e.debugInfo().birds;
        out.most = Math.max(out.most, b.n);
        out.flying = Math.max(out.flying, b.flying);
        if (b.n) out.inner = Math.min(out.inner, b.inner);
        const at = e.offset + e.sim.P;
        // sitzt noch einer, wenn die Figur schon da ist?
        for (const t of e.ambient.birds.troops.values()) if (t && t.t < 0 && t.s < at + 6) out.early++;
      });
      return out;
    });
    assert(r.flying > 0, 'nie einer aufgeflogen');
    assert(r.most <= 24, `zu viele: ${r.most}`);
    assert(r.inner > 4.5, `zu nah an der Strecke: ${r.inner}`);
    assert(r.early === 0, `${r.early} Bilder lang sitzt einer direkt neben der Figur`);
    return `bis ${r.most} zugleich, innerster ${r.inner.toFixed(2)} m neben der Mitte (Spuren enden bei 3,75 m)`;
  });

  await check('Gleicher Lauf mit und ohne Reaktionen: gleiche Strecke, gleiche Punkte', async () => {
    const play = async (react) => {
      await start(page, BASE);
      return page.evaluate((react) => {
        const e = window.__engine;
        if (!react) {
          e.echo.amount = 0;
          e.ambient.birds.on = false;
        }
        e.autopilot = 'correct';
        const out = { waves: 0, track: [] };
        window.__steps(60 * 40, (e, i) => {
          const d = e.debugInfo();
          out.waves = Math.max(out.waves, d.echo.waves);
          if (i % 60 === 0) out.track.push([d.P.toFixed(3), d.x.toFixed(3), d.y.toFixed(3), Math.round(d.score), d.coins, d.lives, d.correct, d.streak, d.obstacles].join('/'));
        });
        return out;
      }, react);
    };
    const lively = await play(true);
    const still = await play(false);
    assert(lively.waves > 0 && still.waves === 0, `${lively.waves} und ${still.waves} Stöße`);
    const at = lively.track.findIndex((t, i) => t !== still.track[i]);
    assert(at < 0, `ab Sekunde ${at} verschieden: ${lively.track[at]} und ${still.track[at]}`);
    return `40 s, am Ende ${lively.track.at(-1)}`;
  });

  await check('Reduzierte Bewegung: keine Stöße, keine Vögel, kein Aufleuchten', async () => {
    await start(page, BASE, { calm: true });
    const r = await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = 'correct';
      const out = { waves: 0, birds: 0, flash: 0, wind: 0 };
      window.__steps(60 * 25, (e) => {
        const d = e.debugInfo();
        out.waves = Math.max(out.waves, d.echo.waves);
        out.birds = Math.max(out.birds, d.birds.n);
        out.flash = Math.max(out.flash, d.echo.flash);
        out.wind = Math.max(out.wind, d.echo.wind);
      });
      return out;
    });
    assert(!r.waves && !r.birds && !r.flash && !r.wind, JSON.stringify(r));
  });

  await check('Prüfung: Die Welt verrät nicht, ob Antworten stimmen', async () => {
    await start(page, BASE);
    const r = await page.evaluate(() => {
      const e = window.__engine;
      const was = e.sim.rules.secret;
      e.sim.rules.secret = true;
      e.sim.streak = 20;
      window.__steps(120, (e) => {
        e.sim.spawner.obstacles.length = 0;
        e.sim.streak = 20;
      });
      const { awake } = e.debugInfo().echo;
      e.sim.rules.secret = was;
      return awake;
    });
    assert(r < 0.05, `Welt wird wach: ${r.toFixed(2)}`);
  });

  await check('Lichter und Wind kosten keine neuen Objekte, auch nicht in der niedrigsten Grafikstufe', async () => {
    const measure = async (q) => {
      const own = await browser.newContext(PHONE);
      const page = await own.newPage();
      watch(page, problems);
      await page.goto(`${BASE}?seed=spielwelt&grafik=${q}`);
      await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      await page.click('.play-btn');
      await until(async () => (await page.evaluate(() => window.__engine.mode)) === 'run', 20000, 'Spiel läuft nicht');
      await sleep(300);
      const r = await page.evaluate(async () => {
        const e = window.__engine;
        e.setActive(false);
        e.renderer.setPixelRatio(0.25);
        e.resize();
        while (!e.world.factory.done) await new Promise((ok) => setTimeout(ok, 30));
        e.world.uploadAll(true);
        e.upload();
        const mem = () => e.renderer.info.memory.geometries + e.renderer.info.memory.textures;
        const run = (n) => {
          for (let i = 0; i < n; i++) {
            e.sim.spawner.obstacles.length = 0;
            if (e.sim.hold) e.tap();
            e.sim.streak = 12;
            if (i % 9 === 0) e.stir(1, 2);
            window.__draw(i % 30 === 0);
            e.frame(1 / 60);
          }
        };
        run(240);
        const a = mem();
        const programs = e.renderer.info.programs.length;
        run(900);
        return { a, b: mem(), programs, more: e.renderer.info.programs.length - programs, parts: e.fx.p.mesh.geometry.instanceCount, waves: e.debugInfo().echo.waves, gl: e.renderer.getContext().getError() };
      });
      assert(r.b <= r.a, `${q}: Speicher wächst ${r.a} → ${r.b}`);
      assert(r.more === 0, `${q}: ${r.more} neue Shader im Lauf`);
      assert(r.waves <= 3, `${q}: ${r.waves} Stöße zugleich`);
      assert(r.parts <= 1200, `${q}: ${r.parts} Teilchen`);
      assert(r.gl === 0, `${q}: WebGL-Fehler ${r.gl}`);
      await own.close();
      return `${q} ${r.b} Objekte`;
    };
    const out = await Promise.all(['low', 'medium'].map(measure));
    return out.join(', ');
  });

  await check('Keine Fehler im Browser', async () => {
    assert(!problems.length, problems.slice(0, 5).join('\n      '));
  });
  await context.close();
}
