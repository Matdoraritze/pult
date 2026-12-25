// Eiswürfel-Timer: würfeln, schmelzen, Pause, Neuladen, im Spiel, Signal am Ende. Dazu alte und beschädigte Spielstände.
import { readFileSync } from 'node:fs';
import { PHONE, assert, check, endRun, fits, focus, info, putStored, shiftableClock, shot, shotSettled, skip, sleep, stored, swipe, until, watch, watchHosts } from '../lib.mjs';

const MIN = 60000;

export default async function ({ browser, BASE }) {
  const context = await browser.newContext(PHONE);
  await context.addInitScript(shiftableClock);
  // Wie oft wird der Eiswürfel gezeichnet?
  await context.addInitScript(() => {
    window.__ice = 0;
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...a) {
      if (this.canvas.className === 'ice') window.__ice++;
      return draw.apply(this, a);
    };
  });
  const page = await context.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  watchHosts(page, problems);
  const home = async () => {
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  };
  const timer = async () => (await stored(page, 'wuerfel'))?.data.timer;
  const view = page.getByRole('dialog', { name: 'Eiswürfel-Timer' });
  const left = async () => (await view.locator('.cube-time').innerText()).split(':').reduce((s, v) => s * 60 + Number(v), 0);
  /** Zeit vergeht, und die Seite kommt wieder nach vorn */
  const pass = async (ms) => {
    await skip(page, ms);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  };
  /** Oberkante des Eises im großen Bild, 0 = ganz oben, 1 = Boden */
  const iceTop = async () => {
    const png = (await page.locator('.cube-stage').screenshot()).toString('base64');
    return page.evaluate(async (png) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
      c.drawImage(img, 0, 0);
      const { data } = c.getImageData(0, 0, img.width, img.height);
      for (let y = 0; y < img.height; y++) {
        let n = 0;
        for (let x = 0; x < img.width; x++) {
          const i = (y * img.width + x) * 4;
          if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 45) n++;
        }
        if (n > img.width * 0.03) return y / img.height;
      }
      return 1;
    }, png);
  };

  await check('Würfeln: einmal beim Start, die Dauer bleibt auch nach dem Neuladen', async () => {
    await home();
    await page.getByRole('button', { name: 'Eiswürfel-Timer' }).click();
    await page.getByText(/zufällige Dauer zwischen 1 h und 4 h/).waitFor();
    // Bereich von Hand: Mindestdauer über die Höchstdauer hinaus schiebt diese mit
    const min = page.getByRole('group', { name: 'Mindestens' });
    await page.getByRole('button', { name: '10–30 min' }).click();
    for (let i = 0; i < 5; i++) await min.getByRole('button', { name: /mehr$/ }).click();
    let b = (await stored(page, 'wuerfel')).data;
    assert(b.min === 35 && b.max === 36, `Bereich ${b.min}–${b.max}`);
    await page.getByRole('button', { name: '1–4 h' }).click();
    await shotSettled(page, '50-timer-einstellen');
    await fits(page, 'Timer einstellen');
    await page.evaluate(() => {
      window.__random = Math.random;
      Math.random = () => 0.5;
    });
    await page.getByRole('button', { name: 'Würfeln und starten' }).click();
    await view.getByText('2 h 30 min', { exact: true }).waitFor({ timeout: 8000 });
    await page.evaluate(() => (Math.random = window.__random));
    assert((await timer()).total === 9000, `Dauer ${(await timer()).total}`);
    assert(Math.abs((await left()) - 9000) < 20, `Anzeige ${await left()} s`);
    await skip(page, 10 * MIN);
    await page.reload();
    await page.getByRole('button', { name: /Eiswürfel-Timer.*Vergrößern/ }).click();
    assert((await timer()).total === 9000, 'neu gewürfelt');
    assert(Math.abs((await left()) - 8400) < 40, `nach zehn Minuten ${await left()} s`);
    return 'gewürfelt: 2 h 30 min aus 1 bis 4 h';
  });

  await check('Pause, Neuladen in der Pause, Fortsetzen', async () => {
    await view.getByRole('button', { name: 'Pause' }).click();
    const at = await left();
    await skip(page, 300 * MIN);
    await page.reload();
    await page.getByRole('button', { name: /angehalten/ }).click();
    assert(Math.abs((await left()) - at) < 2, `Pause zählt mit: ${at} → ${await left()}`);
    await view.getByRole('button', { name: 'Weiter', exact: true }).click();
    await until(async () => (await left()) < at - 1, 6000, 'läuft nicht weiter');
  });

  await check('Das Eis schmilzt mit der Zeit', async () => {
    const tops = [];
    for (const share of [0, 0.35, 0.7, 0.93]) {
      const t = await timer();
      const want = t.total * (1 - Math.max(share, 0.08));
      await pass(((await left()) - want) * 1000);
      await sleep(1100);
      tops.push(await iceTop());
      if (share === 0.35) {
        await shot(page, '51-timer-gross');
        await fits(page, 'Timer groß');
      }
    }
    for (let i = 1; i < tops.length; i++) assert(tops[i] > tops[i - 1] + 0.02, `wird nicht kleiner: ${tops.map((v) => v.toFixed(2)).join(' ')}`);
    return `Oberkante ${tops.map((v) => `${(v * 100).toFixed(0)} %`).join(' → ')}`;
  });

  await check('Im Spiel: kleiner Würfel stört nicht, die große Ansicht reicht nichts durch', async () => {
    await view.getByRole('button', { name: /Schließen/ }).click();
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Runde startet nicht');
    await page.evaluate(() => {
      window.__free = setInterval(() => (window.__engine.sim.spawner.obstacles.length = 0), 50);
    });
    const cube = page.locator('.cube');
    const box = await cube.boundingBox();
    assert(box.width >= 44 && box.height >= 44, 'Würfel zu klein zum Tippen');
    for (const sel of ['.hud-top', '.hud-mid > *', '.hints', '.play .hud-bottom']) {
      for (const el of await page.locator(sel).all()) {
        const o = await el.boundingBox();
        if (!o || !o.width || !o.height) continue;
        const hit = Math.min(o.x + o.width, box.x + box.width) - Math.max(o.x, box.x) > 4 && Math.min(o.y + o.height, box.y + box.height) - Math.max(o.y, box.y) > 4;
        assert(!hit, `Würfel liegt über ${sel}`);
      }
    }
    await shot(page, '52-timer-im-spiel');
    // Wischen, das auf dem Würfel beginnt, steuert trotzdem die Figur
    const cdp = await context.newCDPSession(page);
    const lane = (await info(page)).lane;
    const dir = lane > 0 ? -1 : 1;
    await swipe(cdp, dir * 60, 0, box.x + box.width / 2 - (dir > 0 ? 60 : 0), box.y + box.height / 2);
    await until(async () => (await info(page)).lane !== lane, 12000, 'Wischen über dem Würfel geht verloren');
    assert((await view.count()) === 0, 'Wischen öffnet die große Ansicht');

    await cube.click();
    await view.waitFor();
    const before = await info(page);
    assert(before.mode === 'paused', `Spiel läuft unter der großen Ansicht weiter (${before.mode})`);
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'p']) await page.keyboard.press(key);
    await swipe(cdp, -120, 0, 195, 700);
    await page.touchscreen.tap(195, 780);
    await sleep(500);
    const after = await info(page);
    assert(after.mode === 'paused' && after.lane === before.lane && after.P === before.P, 'Eingaben landen im Spiel');
    assert((await view.count()) === 1, 'große Ansicht von selbst zugegangen');
    await page.keyboard.press('Escape');
    await until(async () => (await view.count()) === 0, 3000, 'Escape schließt nicht');
    await page.getByRole('button', { name: 'Runde beenden' }).waitFor();
    assert((await info(page)).mode === 'paused', 'Spiel ist ungefragt weitergelaufen');
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await until(async () => (await info(page)).mode === 'run', 5000, 'Spiel geht nicht weiter');
  });

  await check('Zeit ist um: Hinweis am Rand, Ton nur mit eingeschaltetem Ton, das Spiel läuft weiter', async () => {
    await page.evaluate(() => {
      const { sfx } = window.__engine;
      window.__bells = 0;
      const open = setInterval(() => {
        if (!sfx.desk || sfx.desk.__spy) return;
        sfx.desk.__spy = true;
        const note = sfx.desk.note.bind(sfx.desk);
        sfx.desk.note = (kind, n, o) => {
          if (kind === 'bell' && o?.bus === 'ui') window.__bells++;
          return note(kind, n, o);
        };
        clearInterval(open);
      }, 20);
    });
    await sleep(200);
    const t = await timer();
    const now = await page.evaluate(() => Date.now());
    await pass(t.endsAt - now + 300);
    await page.locator('.cube-call').waitFor({ timeout: 5000 });
    // Ein letztes Glitzern: Es wird laufend gezeichnet und hört von selbst wieder auf
    const painted = async (ms) => {
      const before = await page.evaluate(() => window.__ice);
      await sleep(ms);
      return (await page.evaluate(() => window.__ice)) - before;
    };
    const glitter = await painted(1200);
    assert(glitter >= 3, `beim Ablauf nur ${glitter} Bilder`);
    await sleep(3000);
    assert((await painted(1200)) <= 1, 'Würfel wird nach dem Glitzern weiter gezeichnet');
    assert(/^Zeit ist um/.test(await page.title()), await page.title());
    await shot(page, '53-timer-um');
    assert((await info(page)).mode === 'run', 'Signal hält das Spiel an');
    await until(() => page.evaluate(() => window.__bells >= 3), 5000, 'kein Klang am Ende');
    await until(async () => (await page.locator('.cube-call').count()) === 0, 14000, 'Hinweis bleibt stehen');
    assert((await page.title()) === 'Vocab Runner' || !/Zeit ist um/.test(await page.title()), 'Titel bleibt stehen');
    await page.locator('.cube.over').click();
    await view.getByText('Zeit ist um').waitFor();
    await shotSettled(page, '54-timer-fertig');
    await view.getByRole('button', { name: 'Fertig' }).click();
    assert((await page.locator('.cube').count()) === 0, 'Würfel bleibt nach „Fertig“');
    await endRun(page);
    await page.locator('.summary-sheet').getByRole('button', { name: 'Fertig' }).click();

    // Dasselbe ohne Ton, diesmal mit fester Zeit
    await page.goto(`${BASE}#/einstellungen`);
    await page.getByRole('switch', { name: 'Ton', exact: true }).click();
    await home();
    await page.getByRole('button', { name: 'Eiswürfel-Timer' }).click();
    await page.getByRole('button', { name: 'Feste Zeit' }).click();
    await page.getByRole('button', { name: '15 min', exact: true }).click();
    await page.getByRole('button', { name: '15 min starten' }).click();
    assert((await timer()).total === 900 && (await timer()).range === null, JSON.stringify(await timer()));
    await view.getByRole('button', { name: /Schließen/ }).click();
    await page.evaluate(() => (window.__bells = 0));
    await pass(15 * MIN + 200);
    await page.locator('.cube-call').waitFor({ timeout: 5000 });
    await sleep(1200);
    assert((await page.evaluate(() => window.__bells)) === 0, 'Klang trotz ausgeschaltetem Ton');
  });

  await check('Beenden mit Rückgängig', async () => {
    await page.locator('.cube').click();
    await view.getByRole('button', { name: 'Noch einer' }).click();
    await page.getByRole('button', { name: '15 min starten' }).click();
    await view.getByRole('button', { name: 'Beenden' }).click();
    assert((await page.locator('.cube').count()) === 0, 'Würfel noch da');
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await page.locator('.cube').waitFor();
    assert((await timer()).total === 900, 'Timer nicht zurück');
  });

  await check('Spielstand aus Version 4.2 bleibt erhalten, samt aufgehobener Kopie', async () => {
    const old = await stored(page, 'profile');
    for (const k of ['motion', 'camera', 'dodge', 'effects']) delete old.settings[k];
    Object.assign(old, { coins: 777, highscore: 4321, xp: 900 });
    old.settings.tempo = 'fast';
    await page.goto('about:blank');
    const p = await context.newPage();
    focus(p);
    watch(p, problems);
    await p.goto(`${BASE}ocr/LIZENZEN.txt`); // gleiche Adresse, ohne dass die App läuft
    for (const k of ['fassung', 'sicherung:4', 'wuerfel', 'reise', 'ghosts']) await putStored(p, k, undefined);
    await putStored(p, 'profile', old);
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await p.goto(`${BASE}#/sammlung`);
    assert((await p.locator('.pill-stat').first().innerText()).trim() === '777', 'Münzen weg');
    const now = await stored(p, 'profile');
    assert(now.highscore === 4321 && now.settings.tempo === 'fast', 'Rekord oder Einstellung weg');
    await p.goto(`${BASE}#/einstellungen`);
    const file = p.waitForEvent('download');
    await p.getByRole('button', { name: /Stand vor dem Update/ }).click();
    const saved = JSON.parse(readFileSync(await (await file).path(), 'utf8'));
    assert(saved.profile.coins === 777 && saved.lists.length > 0, 'Kopie unvollständig');

    // Und jetzt ein Schaden: Der Rest lädt, das Unlesbare ist aufgehoben
    await p.goto(`${BASE}ocr/LIZENZEN.txt`);
    await putStored(p, 'reise', 'zerstört');
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await p.getByRole('button', { name: /Ein Teil deiner Daten war nicht lesbar/ }).waitFor();
    await shot(p, '55-start-beschaedigt');
    await p.getByRole('button', { name: /Ein Teil deiner Daten war nicht lesbar/ }).click();
    const broken = p.waitForEvent('download');
    await p.getByRole('button', { name: /Unlesbare Daten/ }).click();
    assert(readFileSync(await (await broken).path(), 'utf8').includes('zerstört'), 'Unlesbares fehlt in der Datei');
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    assert((await p.locator('.damage-notice').count()) === 0, 'Hinweis kommt immer wieder');
    await p.close();
  });

  await check('Timer und Speicher: keine Fehler in der Konsole, nichts geht nach außen', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await context.close();
}
