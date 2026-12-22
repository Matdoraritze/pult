// Bild: Grafikstufen umschalten, alle Figuren, ältere Browser.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, PHONE, assert, check, focus, info, shot, sleep, until, watch } from '../lib.mjs';

const FIGURES = ['juna', 'ben', 'lia', 'kenji', 'zoe', 'flinn', 'robo', 'nova'];

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  /** Ein Bild zeichnen und auswerten; dabei dürfen keine Grafikfehler auftreten. */
  const picture = () =>
    page.evaluate(() => {
      const e = window.__engine;
      const gl = e.renderer.getContext();
      while (gl.getError());
      e.frame(1 / 60);
      const look = window.__look();
      return { ...look, error: gl.getError(), calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles, textures: e.renderer.info.memory.textures };
    });

  await check('Grafikstufen: umschalten wirkt sofort, Bild bleibt vollständig, Wahl bleibt gespeichert', async () => {
    // in den Einstellungen ruht die Bühne – also erst auf dem Startbildschirm warten, bis sie steht
    const open = async () => {
      await page.goto(`${BASE}#/`);
      await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      await page.goto(`${BASE}#/einstellungen`);
    };
    await open();
    const pick = (name) => page.getByRole('radio', { name }).or(page.getByRole('button', { name, exact: true })).first().click();
    const seen = [];
    for (const [name, level] of [['Hoch', 'high'], ['Mittel', 'medium'], ['Niedrig', 'low'], ['Hoch', 'high']]) {
      await pick(name);
      await until(async () => (await info(page)).quality === level, 40000, `„${name}“ wirkt nicht`);
      const p = await picture();
      assert(p.error === 0, `„${name}“: Grafikfehler ${p.error}`);
      assert(p.plain < 0.5 && p.light > 0.1, `„${name}“: Bild zu ${Math.round(p.plain * 100)} % einfarbig, Helligkeit ${p.light.toFixed(2)}`);
      seen.push({ name, ...p });
    }
    // höhere Stufe = Schattenkarte und Nachbearbeitung: mehr Zeichenschritte
    assert(seen[0].calls > seen[2].calls, 'Hoch zeichnet nicht mehr als Niedrig');
    // hin und zurück darf nichts liegen bleiben
    assert(seen[3].textures <= seen[0].textures + 1, `Texturen: ${seen[0].textures} → ${seen[3].textures}`);
    await pick('Mittel');
    await until(async () => (await info(page)).quality === 'medium', 40000, '„Mittel“ wirkt nicht');
    await page.waitForTimeout(500);
    await page.reload();
    await open();
    assert((await info(page)).quality === 'medium', 'Wahl nach dem Neuladen verloren');
    await pick('Niedrig');
    await until(async () => (await info(page)).quality === 'low', 40000, '„Niedrig“ wirkt nicht');
    return seen.slice(0, 3).map((s) => `${s.name}: ${s.calls} Draw Calls, ${Math.round(s.tris / 1000)}k Dreiecke`).join(' · ');
  });

  await check('Grafikstufen: schnelles Hin und Her, Umschalten beim Laden, Bilder nicht erreichbar', async () => {
    const quick = await browser.newContext({ ...PHONE, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const p = await quick.newPage();
    focus(p);
    const bad = [];
    p.on('pageerror', (e) => bad.push(e.message));
    const heights = /\.h-[\w-]+\.webp/; // Höhenbilder: nur Mittel und Hoch brauchen sie
    const pick = (name) => p.getByRole('radio', { name, exact: true }).or(p.getByRole('button', { name, exact: true })).first().click();
    const level = async () => (await info(p)).quality;
    /** Standbild der ruhenden Bühne als Fingerabdruck, dazu die geladene Fassung der Oberflächen */
    const still = () =>
      p.evaluate(() => {
        const e = window.__engine;
        e.stage.frugal = false; // auf dem langsamen Testrechner lässt die Automatik sonst den Lichtschein weg
        e.stage.render(e.rig.cam);
        const gl = e.renderer.getContext();
        const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
        window.__stills ??= [];
        const i = window.__stills.push(px) - 1;
        const s = e.stage.surfaces;
        return { i, relief: !!s.relief, size: s.size, figure: e.character.data.color.image.width };
      });
    const differ = (a, b) =>
      p.evaluate(([a, b]) => {
        const [x, y] = [window.__stills[a.i], window.__stills[b.i]];
        if (x.length !== y.length) return 1;
        let n = 0;
        for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]) > 12) n++;
        return n / (x.length / 4);
      }, [a, b]);
    /** Warten, bis Oberflächen und Häuser fertig sind; danach steht die Bühne in ihrer endgültigen Fassung. */
    const calm = async () => {
      await until(() => p.evaluate(() => !window.__engine.stage.fitting), 30000, 'Oberflächen laden endlos');
      await until(() => p.evaluate(() => window.__engine.world.factory.done), 30000, 'Welt wird nicht fertig gebaut');
      await p.evaluate(() => window.__engine.frame(0));
    };

    // schon während des Ladens umstellen
    await p.goto(`${BASE}#/einstellungen`);
    await pick('Hoch');
    await until(async () => await p.evaluate(() => !!window.__engine?.raf || !!window.__engine?.character?.data), 60000, 'Bühne nicht bereit');
    await p.goto(`${BASE}#/`);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await p.goto(`${BASE}#/einstellungen`);
    await until(async () => (await level()) === 'high', 30000, 'Wahl während des Ladens verloren');
    await calm();
    const before = await still();
    assert(before.relief && before.size === 512 && before.figure === 1024, `nach dem Laden: ${JSON.stringify(before)}`);

    // schnell hin und her: Es zählt die letzte Wahl, das Bild ist dasselbe wie vorher
    for (const name of ['Niedrig', 'Hoch', 'Niedrig', 'Mittel', 'Niedrig', 'Hoch']) await pick(name);
    await p.waitForTimeout(300);
    await calm();
    assert((await level()) === 'high', `gewählt ist Hoch, gezeichnet wird ${await level()}`);
    const after = await still();
    assert(after.relief && after.size === 512, `nach dem Hin und Her: ${JSON.stringify(after)}`);
    const d = await differ(before, after);
    // Kamera, Relief und Schatten müssen stimmen; nur Haare und Arme der Figur schwingen vielleicht noch anders
    assert(d < 0.03, `Bild nach dem Hin und Her anders: ${(d * 100).toFixed(1)} % der Pixel`);

    // „Auto“ nennt die Stufe, die wirklich gilt (die Software-Grafik der Testumgebung zählt als schwaches Gerät).
    // Langsames Netz: Die Bilder für „Hoch“ kommen erst an, wenn längst wieder „Niedrig“ gilt, und zählen dann nicht mehr.
    await p.route(heights, async (r) => {
      await sleep(900);
      await r.continue();
    });
    for (const name of ['Niedrig', 'Hoch', 'Auto']) await pick(name);
    await until(async () => (await level()) === 'low', 30000, '„Auto“ wirkt nicht');
    await p.getByText('gerade: Niedrig').waitFor({ timeout: 3000 });
    await p.waitForTimeout(1500);
    await calm();
    await p.unroute(heights);
    const low = await still();
    assert(!low.relief && low.size === 256, `in „Niedrig“: ${JSON.stringify(low)}`);

    // Netz weg: Die bisherige Stufe bleibt vollständig stehen und nichts stürzt ab
    await p.route(heights, (r) => r.abort());
    await p.evaluate(() => caches.keys().then((k) => Promise.all(k.map((x) => caches.delete(x)))));
    await pick('Mittel');
    await p.waitForTimeout(300);
    await calm();
    const kept = await still();
    const blocked = (await level()) === 'low';
    if (blocked) assert((await differ(low, kept)) < 0.03, 'Bild nach dem Netzausfall verändert');
    await p.unroute(heights);
    await pick('Hoch');
    await until(async () => (await level()) === 'high', 30000, 'nach dem Netzausfall kein Umschalten mehr möglich');
    await calm();
    assert((await still()).relief, 'nach dem Netzausfall fehlt das Relief');
    assert(!bad.length, bad.slice(0, 3).join(' | '));
    await quick.close();
    return `Abweichung nach sechsmal Umschalten ${(d * 100).toFixed(2)} %, ohne Netz ${blocked ? 'bleibt die Stufe stehen' : 'half der Zwischenspeicher'}`;
  });

  await check('Alle acht Figuren erscheinen in der Auswahl und bewegen sich', async () => {
    await page.goto(`${BASE}#/figuren`);
    await page.locator('.chars-panel').waitFor({ timeout: 10000 });
    const options = page.getByRole('option');
    assert((await options.count()) === FIGURES.length, `${await options.count()} Figuren in der Auswahl`);
    const parts = [];
    for (const [i, id] of FIGURES.entries()) {
      await options.nth(i).click();
      await until(async () => (await info(page)).character === id, 15000, `${id} erscheint nicht`);
      const r = await page.evaluate(() => {
        const e = window.__engine;
        const gl = e.renderer.getContext();
        const grab = () => {
          const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return px;
        };
        const differ = (a, b) => {
          let n = 0;
          for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 24) n++;
          return n / (a.length / 4);
        };
        for (let j = 0; j < 30; j++) e.frame(1 / 60);
        e.stage.render(e.rig.cam);
        const on = grab();
        const { mesh } = e.character;
        mesh.visible = false;
        e.stage.render(e.rig.cam);
        const off = grab();
        mesh.visible = true;
        // Knochen vor und nach einer Fünftelsekunde
        const pose = () => e.character.mesh.getObjectByProperty('isSkinnedMesh', true).skeleton.bones.flatMap((b) => b.quaternion.toArray());
        const a = pose();
        for (let j = 0; j < 12; j++) e.frame(1 / 60);
        const b = pose();
        return { area: differ(on, off), moved: Math.max(...a.map((v, k) => Math.abs(v - b[k]))), bad: b.filter((v) => !Number.isFinite(v)).length };
      });
      assert(r.area > 0.02, `${id} ist nicht zu sehen (${(r.area * 100).toFixed(2)} % des Bildes)`);
      assert(r.moved > 0.05 && !r.bad, `${id} bewegt sich nicht`);
      parts.push(`${id} ${(r.area * 100).toFixed(0)} %`);
    }
    await shot(page, '26-figur-nova');
    assert(!problems.length, problems.slice(0, 5).join(' | '));
    return parts.join(', ');
  });
  await phone.close();

  await check('Ältere Browser (ohne Hintergrund-Worker und neuere Funktionen): Spiel startet, Tore und Fragen erscheinen', async () => {
    // An dieser Schreibweise scheitern iPhones vor iOS 16.4 schon beim Laden der Datei
    const scripts = readdirSync(join(DIST, 'assets')).filter((f) => f.endsWith('.js'));
    const broken = scripts.filter((f) => /\(\?<[=!]/.test(readFileSync(join(DIST, 'assets', f), 'utf8')));
    assert(scripts.length > 3 && !broken.length, `zu neue Schreibweise: ${broken.join(', ') || 'keine Dateien'}`);

    const old = await browser.newContext({ ...PHONE, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await old.addInitScript(() => {
      const W = window.Worker;
      window.Worker = class {
        constructor(url, o) {
          if (/bau/.test(String(url))) throw new Error('kein Worker');
          return new W(url, o);
        }
      };
      // Stand etwa iOS 15.4
      const missing = [
        [CanvasRenderingContext2D.prototype, ['roundRect', 'reset', 'createConicGradient', 'letterSpacing', 'filter']],
        [Array.prototype, ['toSorted', 'toReversed', 'toSpliced', 'with']],
        [Object, ['groupBy']],
        [Map, ['groupBy']],
        [Promise, ['withResolvers', 'try']],
        [Array, ['fromAsync']],
        [AbortSignal, ['any', 'timeout']],
        [window, ['OffscreenCanvas', 'OffscreenCanvasRenderingContext2D', 'requestIdleCallback', 'CompressionStream', 'DecompressionStream', 'scheduler', 'EyeDropper']],
      ];
      for (const [owner, names] of missing) for (const name of names) delete owner[name];
    });
    const p = await old.newPage();
    focus(p);
    const bad = [];
    watch(p, bad);
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 90000 });
    assert(await p.evaluate(() => !('roundRect' in CanvasRenderingContext2D.prototype) && !('OffscreenCanvas' in window)), 'Funktionen sind noch da');
    await p.click('.play-btn');
    await until(async () => (await info(p)).mode === 'run', 20000, 'Spiel läuft nicht');
    await until(async () => (await info(p)).P > 10, 20000, 'läuft nicht los');
    const plain = await p.evaluate(() => {
      window.__engine.frame(1 / 60);
      return window.__look().plain;
    });
    assert(plain < 0.5, `Bild zu ${Math.round(plain * 100)} % einfarbig`);
    // bis zur ersten Frage vorspulen
    await p.evaluate(() => {
      const e = window.__engine;
      e.autopilot = 'correct';
      window.__draw(false);
      for (let k = 0; k < 1500 && !e.sim.plan.gates.some((g) => g.state === 'asked'); k++) e.frame(1 / 60);
      window.__draw(true);
      e.frame(1 / 60);
    });
    await p.waitForSelector('.qcard .q-legend b', { timeout: 5000 });
    assert(!bad.length, bad.slice(0, 5).join(' | '));
    const n = await p.evaluate(() => window.__engine.world.factory.count);
    await old.close();
    return `${n} Abschnitte gebaut, ${scripts.length} Dateien geprüft`;
  });
}
