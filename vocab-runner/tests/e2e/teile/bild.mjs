// Bild: Grafikstufen umschalten, alle Figuren, Welt ohne Hintergrund-Worker.
import { PHONE, assert, check, focus, info, shot, until, watch } from '../lib.mjs';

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

  await check('Ohne Hintergrund-Worker (alte Browser): Welt wird trotzdem gebaut, Spiel läuft', async () => {
    const old = await browser.newContext({ ...PHONE, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await old.addInitScript(() => {
      const W = window.Worker;
      window.Worker = class {
        constructor(url, o) {
          if (/bau/.test(String(url))) throw new Error('kein Worker');
          return new W(url, o);
        }
      };
    });
    const p = await old.newPage();
    focus(p);
    const bad = [];
    watch(p, bad);
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 90000 });
    await p.click('.play-btn');
    await until(async () => (await info(p)).mode === 'run', 20000, 'Spiel läuft nicht');
    await until(async () => (await info(p)).P > 10, 20000, 'läuft nicht los');
    const plain = await p.evaluate(() => {
      window.__engine.frame(1 / 60);
      return window.__look().plain;
    });
    assert(plain < 0.5, `Bild zu ${Math.round(plain * 100)} % einfarbig`);
    assert(!bad.length, bad.slice(0, 5).join(' | '));
    const n = await p.evaluate(() => window.__engine.world.factory.count);
    await old.close();
    return `${n} Abschnitte gebaut`;
  });
}
