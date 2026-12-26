// Wissensstadt: Jedes geübte Thema ist ein Haus – auf der Seite und an der Laufstrecke. Ohne Themen bleibt alles, wie es war.
import { PHONE, assert, changeStored, check, fits, focus, info, playFast, shotSettled, sleep, stored, until, watch, watchHosts } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);
  const app = page.locator('#app');
  let n = 0;
  const open = async (hash = '') => {
    await page.goto(`${BASE}?grafik=low&seed=stadt&n=${n++}#/${hash}`);
    if (hash) await app.locator('.screen').first().waitFor({ timeout: 60000 });
    else await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  };
  const topic = (skill, seen, ago = 0) => ({ seen, correct: Math.round(seen * skill), skill, recent: '1101', last: Date.now() - ago, days: 2 });
  const learned = {
    'mathe.brueche': topic(0.93, 60, 9e7),
    'bio.zelle': topic(0.55, 14, 3e7),
    'liste.sample-en-de': topic(0.72, 40, 5e7),
    'geo.hauptstaedte': topic(0.2, 3, 7e7),
    'chemie.periodensystem': topic(0.65, 30, 8e7),
    // Thema einer gelöschten Liste: hat keinen Namen mehr und damit kein Haus
    'liste.gibt-es-nicht': topic(0.9, 50),
  };
  const seed = (topics) => changeStored(page, BASE, 'profile', (p) => ({ ...p, topics }));
  /** Häuserabschnitte, die gerade an der Strecke stehen */
  const blocks = () => page.evaluate(() => window.__engine.world.chunks.filter((c) => c.block).map((c) => ({ s0: c.s0, kind: c.kind, plan: c.block.plan, names: c.block.plates.map((p) => p?.title ?? null) })));
  const run = async () => {
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Runde startet nicht');
  };

  await check('Wissensstadt ohne Themen: Seite erklärt sich, die Strecke bleibt wie bisher', async () => {
    await open('stadt');
    await app.getByText('Jedes Thema, das du lernst, wird ein Haus.').waitFor({ timeout: 30000 });
    await page.getByRole('button', { name: /^Freier Bauplatz/ }).waitFor();
    await fits(page, 'Wissensstadt leer');
    await open();
    await run();
    await playFast(page, 12);
    assert((await blocks()).length === 0, 'Häuser ohne gelerntes Thema');
  });

  await check('Wissensstadt: ein Haus je Thema, je sicherer, desto höher; gelöschte Listen haben keins', async () => {
    await seed(learned);
    await open('sammlung');
    await app.getByRole('button', { name: /^Wissensstadt/ }).click();
    const houses = app.locator('.town-house:not([aria-label^="Freier"])');
    await houses.first().waitFor({ timeout: 30000 });
    const labels = await houses.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));
    assert(labels.length === 5, labels.join(' | '));
    const floors = Object.fromEntries(labels.map((l) => [l.split(',')[0], Number(l.match(/(\d) von 7/)[1])]));
    assert(floors['Brüche'] === 7 && floors['Englisch – Starter'] === 7 && floors['Zellen'] < 7 && floors['Zellen'] > 1 && floors['Länder und Hauptstädte'] === 1, JSON.stringify(floors));
    // vorgewählt: das zuletzt geübte Thema
    assert(/^Zellen/.test(await app.locator('.town-house[aria-pressed="true"]').getAttribute('aria-label')), 'falsches Haus gewählt');
    await app.getByText(/Noch etwa \d+ richtige Antwort(en)? bis zum nächsten Stockwerk/).waitFor();
    await app.getByRole('button', { name: /^Brüche/ }).first().click();
    await app.getByText('Höher geht es nicht: Das sitzt.').waitFor({ timeout: 3000 });
    await sleep(900);
    await shotSettled(page, '60-wissensstadt');
    await fits(page, 'Wissensstadt');
    await app.getByRole('button', { name: 'Zurück zu Sammlung' }).click();
    await until(() => page.evaluate(() => location.hash === '#/sammlung'), 5000, 'Zurück führt nicht zur Sammlung');
    return JSON.stringify(floors);
  });

  await check('Wissensstadt: „Üben“ startet genau dieses Thema', async () => {
    await open('stadt');
    await app.getByRole('button', { name: /^Zellen, / }).click();
    await app.getByRole('button', { name: 'Zellen üben' }).click();
    await until(() => page.evaluate(() => location.hash === '#/spielen'), 8000, async () => page.evaluate(() => location.hash));
    const c = (await until(async () => ((await stored(page, 'profile')).choice.subject === 'bio' ? stored(page, 'profile') : null), 5000, 'Fach nicht gewählt')).choice;
    assert(JSON.stringify(c).includes('bio.zelle'), JSON.stringify(c));
  });

  await check('Häuser an der Laufstrecke: richtiger Bauplan, Namen auf den Schildern, dieselbe Strecke wie ohne', async () => {
    const route = async (topics) => {
      await seed(topics);
      await open();
      await page.evaluate(() => {
        const e = window.__engine;
        const begin = e.startRun.bind(e);
        e.startRun = (o) => {
          e.sim.runner.x = 0;
          // Welche Spur richtig ist und was gefragt wird, hängt sonst vom Lernstand ab
          const next = o.quiz.next.bind(o.quiz);
          let k = 0;
          o.quiz.next = () => {
            const q = next();
            return q && { ...q, correctIndex: k++ % 3 };
          };
          begin({ ...o, seed: 4711 });
          e.setActive(false);
        };
      });
      await run();
      const seen = new Map();
      const track = [];
      for (let i = 0; i < 6; i++) {
        track.push(...(await playFast(page, 5, { free: true })).map((t) => Math.round(t.P * 10)));
        for (const b of await blocks()) seen.set(b.s0, b);
      }
      return { track: track.join(), blocks: [...seen.values()] };
    };
    const without = await route({});
    const { track, blocks: b } = await route(learned);
    assert(!without.blocks.length && b.length >= 2, `${without.blocks.length} / ${b.length} Häuserabschnitte`);
    assert(track === without.track, 'Der Lauf ist mit Häusern ein anderer');
    const names = new Set(b.flatMap((x) => x.names).filter(Boolean));
    assert(names.size === 5 && names.has('Brüche') && names.has('Zellen'), [...names].join(' | '));
    assert(b.some((x) => /27\d/.test(x.plan)), b.map((x) => x.plan).join(' | '));
    return b.map((x) => `${x.plan} bei ${x.s0} m`).join(', ');
  });

  await check('Prüfung im Lauf: Die Schilder verraten keine Themen, danach stehen sie wieder da', async () => {
    const plates = () => page.evaluate(async () => {
      const w = window.__engine.world;
      const until = performance.now() + 15000;
      while (performance.now() < until && !w.live.some((v) => v.info.block && v.far !== null)) (window.__engine.frame(1 / 60), await new Promise((ok) => setTimeout(ok, 20)));
      return w.live.filter((v) => v.info.block && v.far !== null).map((v) => v.plates.visible);
    });
    await open();
    await page.evaluate(() => {
      const e = window.__engine;
      const begin = e.startRun.bind(e);
      e.startRun = (o) => (begin(window.__plain ? o : { ...o, rules: { ...o.rules, secret: true } }), e.setActive(false));
    });
    await run();
    await playFast(page, 4, { free: true });
    const hidden = await plates();
    assert(hidden.length && hidden.every((v) => !v), `Schilder in der Prüfung zu sehen: ${hidden}`);
    await open();
    await run();
    await playFast(page, 4, { free: true });
    const shown = await plates();
    assert(shown.length && shown.every((v) => v), `Schilder fehlen: ${shown}`);
  });

  await check('Lange Runde: Häuser kosten keinen wachsenden Speicher', async () => {
    const r = await page.evaluate(async () => {
      const e = window.__engine;
      e.setActive(false);
      e.renderer.setPixelRatio(0.25);
      e.resize();
      const { memory } = e.renderer.info;
      const out = [];
      for (let k = 0; k < 4; k++) {
        for (let i = 0; i < 60 * 14; i++) {
          e.sim.spawner.obstacles.length = 0;
          if (e.sim.hold) e.tap();
          window.__draw(i % 60 === 0);
          e.frame(1 / 60);
          if (i % 60 === 0) await new Promise((ok) => setTimeout(ok, 8));
        }
        out.push([memory.geometries, memory.textures, Math.round(e.sim.P)]);
      }
      window.__draw(true);
      return out;
    });
    assert(r.at(-1)[2] > 700, `nur ${r.at(-1)[2]} m weit`);
    assert(r.at(-1)[0] <= r[1][0] + 40 && r.at(-1)[1] <= r[1][1] + 2, JSON.stringify(r));
    return r.map((x) => `${x[0]}/${x[1]} bei ${x[2]} m`).join(' → ');
  });

  await check('Wissensstadt: keine Fehler, keine Anfragen nach außen', async () => {
    assert(!problems.length, problems.slice(0, 3).join(' | '));
  });
  await context.close();
}
