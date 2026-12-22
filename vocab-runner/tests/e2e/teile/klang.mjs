// Ton: erst nach einer Berührung, jede Aktion klingt, Lautstärke und Schalter wirken sofort. Gemessen wird, was
// wirklich aus dem Mischpult kommt – der Browser läuft hier mit seiner normalen Sperre gegen Ton ohne Berührung.
import { PHONE, assert, check, drop, focus, info, sleep, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext(PHONE);
  await phone.addInitScript(() => {
    const AC = window.AudioContext;
    window.__audio = 0;
    window.AudioContext = class extends AC {
      constructor(...a) {
        super(...a);
        window.__audio++;
      }
    };
  });
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const sfx = () => page.evaluate(() => window.__engine.sfx.info());

  /** Ab jetzt mitschreiben, was gespielt wird und wie laut es am Ausgang ankommt. */
  const listen = () =>
    page.evaluate(() => {
      const { desk } = window.__engine.sfx;
      if (window.__ear) return;
      const ear = desk.ctx.createAnalyser();
      ear.fftSize = 8192;
      desk.tap(ear);
      const buf = new Float32Array(ear.fftSize);
      window.__ear = () => {
        ear.getFloatTimeDomainData(buf);
        return Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
      };
      window.__played = [];
      const play = desk.play.bind(desk);
      desk.play = (key, o) => {
        const v = play(key, o);
        if (v && o?.bus !== 'music') window.__played.push(key);
        return v;
      };
    });
  const played = () => page.evaluate(() => window.__played.splice(0));
  /** Lautester Pegel in der nächsten Zeit */
  const level = async (ms) => {
    let top = 0;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) top = Math.max(top, await page.evaluate(() => window.__ear()));
    return top;
  };

  await check('Kein Ton vor der ersten Berührung, danach Musik', async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await until(async () => (await sfx()).complete, 40000, 'Klänge werden nicht fertig berechnet');
    assert((await page.evaluate(() => window.__audio)) === 0, 'Ton ohne Berührung eingerichtet');
    assert((await sfx()).state === 'none', 'Ton läuft schon');
    await page.click('.play-btn');
    await until(async () => (await sfx()).state === 'running', 5000, 'Ton startet nach der Berührung nicht');
    assert((await page.evaluate(() => window.__audio)) === 1, 'Ton mehrfach eingerichtet');
    await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');
    await listen();
    const s = await sfx();
    assert(s.playing && s.scene === 'run', 'keine Musik im Lauf');
    const v = await level(2500);
    assert(v > 0.003, `am Ausgang ist es still (${v.toFixed(4)})`);
    return `${s.sounds} Klänge berechnet, Pegel ${v.toFixed(3)}`;
  });

  await check('Jede Aktion klingt: Münze, Sprung, Landung, Rutschen, Spurwechsel, Power-ups, Schild, Sturz', async () => {
    const all = [];
    // eine Aktion auslösen und warten, bis ihr Klang gespielt wurde
    const heard = async (name, keys, act) => {
      await played();
      await act();
      const got = [];
      await until(async () => {
        got.push(...(await played()));
        return keys.every((k) => got.some((x) => k.test(x)));
      }, 9000, `${name} klingt nicht (gehört: ${[...new Set(got)].join(', ') || 'nichts'})`);
      all.push(name);
    };
    const e = (fn, arg) => page.evaluate(fn, arg);
    await e(() => {
      window.__engine.autopilot = null;
      window.__free = setInterval(() => (window.__engine.sim.spawner.obstacles.length = 0), 20);
    });
    await heard('Spurwechsel', [/^lane/], () => page.keyboard.press('ArrowRight'));
    await heard('Sprung und Landung', [/^jump/, /^land/], () => page.keyboard.press('ArrowUp'));
    await heard('Rutschen', [/^slide/], () => page.keyboard.press('ArrowDown'));
    await heard('Schritte', [/^step/], () => sleep(1));
    await heard('Münze', [/^coin/], () =>
      e(() => {
        const { sim } = window.__engine;
        const { x } = sim.runner;
        for (let i = 0; i < 4; i++) sim.spawner.coins.push({ id: 5e6 + i, s: sim.P + 6 + i * 1.4, x, y: 0.75, lane: sim.runner.lane, taken: false, pull: 0 });
      }),
    );
    for (const kind of ['magnet', 'double', 'boost', 'shield']) await heard(kind, [new RegExp(`^${kind}$`)], () => drop(page, kind));
    const wall = () =>
      e(() => {
        clearInterval(window.__free);
        const { sim } = window.__engine;
        sim.spawner.obstacles.push({ id: 3e6 + Math.random(), kind: 'tram', lane: sim.runner.lane, s: sim.P + 16, len: 10.6, k: 0, variant: 0, hit: false });
      });
    await heard('Schild fängt ab', [/^glass$/], wall);
    await sleep(2500); // kurz unverwundbar
    await heard('Sturz', [/^crash$/], wall);
    return all.join(', ');
  });

  await check('Antworten, Combo und Serie klingen, falsch klingt anders als richtig', async () => {
    await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = 'correct';
      e.sim.lives = 3;
      e.sim.streak = 2; // die nächste richtige ist eine Dreier-Serie
    });
    await until(async () => (await info(page)).state === 'running', 8000, 'Figur steht nicht auf');
    await played();
    const n = (await info(page)).correct;
    await until(async () => (await info(page)).correct > n, 40000, 'keine richtige Antwort');
    await sleep(700);
    const right = await played();
    assert(right.some((k) => k.startsWith('marimba')) && right.some((k) => k.startsWith('bell')), `richtig: ${right.join(', ')}`);
    assert(right.includes('shimmer'), 'Combo ohne Klang');
    assert(!right.includes('dull'), 'richtig klingt wie falsch');
    await page.evaluate(() => (window.__engine.autopilot = 'wrong'));
    const w = (await info(page)).wrong;
    await played();
    await until(async () => (await info(page)).wrong > w, 40000, 'keine falsche Antwort');
    await sleep(500);
    const wrong = await played();
    assert(wrong.includes('dull'), `falsch: ${wrong.join(', ')}`);
    await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = 'correct';
      e.sim.lives = 3;
      e.sim.streak = 9;
    });
    await until(async () => (await info(page)).streak >= 10, 40000, 'keine Zehner-Serie');
    await sleep(900);
    const big = await played();
    for (const k of ['rise', 'boom']) assert(big.includes(k), `Zehner-Serie ohne „${k}“: ${big.join(', ')}`);
  });

  await check('Pause ist still, Lautstärke, Ton und Musik lassen sich einstellen und bleiben gespeichert', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Weiter' }).waitFor({ timeout: 3000 });
    await until(async () => (await sfx()).state === 'suspended', 4000, 'Ton läuft in der Pause weiter');
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await until(async () => (await sfx()).state === 'running', 4000, 'Ergebnis bleibt stumm');
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.waitForSelector('.play-btn', { timeout: 8000 });
    await page.goto(`${BASE}#/einstellungen`);
    const slider = page.locator('#set-volume');
    await slider.waitFor({ timeout: 5000 });
    // Hörprobe bei voller und bei kleiner Lautstärke
    const sample = async (v) => {
      await sleep(1500);
      await slider.evaluate((el, v) => {
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, v);
      return level(900);
    };
    const loud = await sample(100);
    const soft = await sample(30);
    assert(loud > 0.004 && soft < loud * 0.45, `Lautstärke wirkt nicht: ${loud.toFixed(4)} und ${soft.toFixed(4)}`);
    await page.locator('label[for="set-music"]').click();
    await until(async () => !(await sfx()).settings.music, 2000, 'Musik lässt sich nicht ausschalten');
    await page.locator('label[for="set-sound"]').click();
    await until(async () => !(await sfx()).settings.sound, 2000, 'Ton lässt sich nicht ausschalten');
    await until(async () => (await sfx()).state === 'suspended', 4000, 'Ton läuft ausgeschaltet weiter');
    await sleep(500);
    await page.reload();
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    const s = (await sfx()).settings;
    assert(!s.sound && !s.music && Math.abs(s.volume - 0.3) < 0.001, `nach dem Neuladen: ${JSON.stringify(s)}`);
    // ausgeschaltet bleibt es auch nach einer Berührung still
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');
    await sleep(800);
    assert((await sfx()).state === 'none', 'ausgeschalteter Ton wird eingerichtet');
    return `Hörprobe laut ${loud.toFixed(3)}, leise ${soft.toFixed(3)}`;
  });

  await check('Ton: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await phone.close();
}
