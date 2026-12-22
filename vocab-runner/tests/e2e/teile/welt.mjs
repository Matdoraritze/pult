// Spielwelt auf dem Handy, Bild für Bild: Die Prüfung taktet die Bilder selbst, unabhängig von der Rechenleistung.
import { PHONE, assert, check, focus, info, shot, shotSettled, sleep, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const world = await browser.newContext(PHONE);
  const page = await world.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  await check('Tunnelausfahrt: nie ein einfarbiges Bild', async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');
    const r = await page.evaluate(() => {
      const e = window.__engine;
      e.setActive(false);
      e.autopilot = 'correct';
      e.renderer.setPixelRatio(0.5);
      e.resize();
      // drei Tunnel gleich hinter die schon gebaute Strecke
      const q = e.world.seq.queue;
      q.length = 0;
      for (let k = 0; k < 3; k++) {
        q.push({ kind: 'tunnelIn', zone: 'tunnel' });
        for (let i = 0; i < 3 + k * 2; i++) q.push({ kind: 'tunnel', zone: 'tunnel' });
        q.push({ kind: 'tunnelOut', zone: 'tunnel' });
        for (let i = 0; i < 3; i++) q.push({ kind: k === 1 ? 'park' : 'city', zone: k === 1 ? 'park' : 'city' });
      }
      const gl = e.renderer.getContext();
      const out = { frames: 0, exits: 0, max: 0, dark: 0 };
      let inside = false;
      let after = 0;
      for (let i = 0; i < 9000 && (out.exits < 3 || after > 0); i++) {
        e.sim.spawner.obstacles.length = 0;
        // Rund um die Öffnungen jedes Bild ansehen, mitten im Tunnel jedes fünfte, draußen nur rechnen
        const s0 = -e.rig.cam.position.z;
        const here = e.world.isTunnel(s0);
        const edge = after > 0 || e.world.isTunnel(s0 + (here ? 40 : 15)) !== here || e.world.isTunnel(s0 - 15) !== here;
        const look = edge || (here && i % 5 === 0);
        window.__draw(look);
        e.frame(1 / 60);
        const camS = -e.rig.cam.position.z;
        if (!Number.isFinite(e.world.tunnelFactor(camS))) throw new Error('Helligkeit im Tunnel ist keine Zahl');
        const now = e.world.isTunnel(camS);
        if (inside && !now) {
          out.exits++;
          after = 60;
        }
        inside = now;
        if (!now && after > 0) after--;
        if (!look) continue;
        const w = gl.drawingBufferWidth;
        const h = gl.drawingBufferHeight;
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const bins = new Map();
        let n = 0;
        for (let k = 0; k < px.length; k += 16) {
          const c = ((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4);
          bins.set(c, (bins.get(c) ?? 0) + 1);
          n++;
        }
        out.frames++;
        out.max = Math.max(out.max, Math.max(...bins.values()) / n);
      }
      window.__draw(true);
      return out;
    });
    assert(r.exits === 3, `nur ${r.exits} Ausfahrten`);
    assert(r.max < 0.5, `ein Bild besteht zu ${Math.round(r.max * 100)} % aus einer Farbe`);
    return `${r.exits} Ausfahrten, ${r.frames} Bilder, höchster Anteil einer Farbe ${Math.round(r.max * 100)} %`;
  });

  await check('Antworten auf den Toren früh lesbar, Grafikspeicher bleibt gleich', async () => {
    const r = await page.evaluate(() => {
      const e = window.__engine;
      e.renderer.setPixelRatio(0.25);
      e.resize();
      const H = e.container.clientHeight;
      const mem = () => ({ geo: e.renderer.info.memory.geometries, tex: e.renderer.info.memory.textures });
      const out = { start: mem(), calls: 0, tris: 0, phases: [] };
      // einmal mit dem Tempo vom Rundenanfang, einmal wie nach zwei Minuten
      for (const t0 of [0, 120]) {
        e.sim.t = t0;
        const seen = new Map();
        const skip = new Set(e.sim.plan.gates.filter((g) => g.state !== 'planned').map((g) => g.id));
        let speed = 0;
        for (let i = 0; i < 60 * 65; i++) {
          e.sim.spawner.obstacles.length = 0;
          window.__draw(i % 10 === 0); // für Speicher und Draw Calls reicht jedes zehnte Bild
          e.frame(1 / 60);
          out.calls = Math.max(out.calls, e.renderer.info.render.calls);
          out.tris = Math.max(out.tris, e.renderer.info.render.triangles);
          for (const g of e.sim.plan.gates) {
            if (g.state !== 'asked' || skip.has(g.id)) continue;
            const t = (g.s - e.sim.P) / Math.max(1, e.sim.speed);
            // Höhe der Großbuchstaben der kleinsten Schrift in CSS-Pixeln
            const px = e.gates.screenTextPx(g, g.s - e.sim.P + e.rig.followDistance, e.rig.cam.fov, H);
            const o = seen.get(g.id) ?? { t8: 0, t11: 0, done: false };
            if (!o.t8 && px >= 8) o.t8 = t;
            if (!o.t11 && px >= 11) o.t11 = t;
            if (t < 0.3) o.done = true;
            seen.set(g.id, o);
            speed = e.sim.speed;
          }
        }
        out.phases.push({ speed, gates: [...seen.values()].filter((o) => o.done) });
      }
      out.end = mem();
      window.__draw(true);
      return out;
    });
    const med = (gates, k) => gates.map((g) => g[k]).sort((a, b) => a - b)[Math.floor(gates.length / 2)];
    const notes = [];
    for (const [i, p] of r.phases.entries()) {
      assert(p.gates.length >= 4, `nur ${p.gates.length} Tore`);
      const t8 = med(p.gates, 't8');
      const t11 = med(p.gates, 't11');
      notes.push(`${p.speed.toFixed(0)} m/s: ab ${t8.toFixed(1)} s lesbar, ab ${t11.toFixed(1)} s groß`);
      assert(t8 >= (i ? 2.6 : 3) && t11 >= (i ? 1.8 : 2.2), `zu spät lesbar – ${notes.at(-1)}`);
    }
    assert(r.end.geo === r.start.geo && r.end.tex <= r.start.tex + 1, `Grafikspeicher wächst: ${JSON.stringify([r.start, r.end])}`);
    assert(r.calls < 90 && r.tris < 90000, `${r.calls} Draw Calls, ${r.tris} Dreiecke`);
    return `${notes.join(' · ')} · höchstens ${r.calls} Draw Calls, ${Math.round(r.tris / 1000)}k Dreiecke`;
  });

  await check('Figur bleibt auch bei schnellen doppelten Spurwechseln im Bild', async () => {
    const max = await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = null;
      const V = e.character.mesh.position.constructor;
      let worst = 0;
      let dir = 'left';
      window.__draw(false);
      for (let i = 0; i < 60 * 25; i++) {
        e.sim.spawner.obstacles.length = 0;
        const k = i % 47;
        if (k === 0) dir = dir === 'left' ? 'right' : 'left';
        if (k === 0 || k === 3) e.sim.input(dir);
        e.frame(1 / 60);
        e.rig.cam.updateMatrixWorld(true);
        const p = e.character.mesh.getWorldPosition(new V());
        for (const dx of [-0.42, 0.42]) worst = Math.max(worst, Math.abs(new V(p.x + dx, p.y + 1.1, p.z).project(e.rig.cam).x));
      }
      window.__draw(true);
      return worst;
    });
    assert(max < 0.95, `Körperkante bei ${Math.round(max * 100)} % der halben Bildbreite`);
    return `höchstens ${Math.round(max * 100)} % der halben Bildbreite`;
  });

  await check('Alter Zeitstempel nach einer Blockade wirft die Kamera nicht aus der Bahn', async () => {
    const [before, after] = await page.evaluate(() => {
      const e = window.__engine;
      const view = () => [e.rig.cam.position.y, e.rig.cam.fov];
      e.frame(0);
      const a = view();
      // so meldet der Browser das erste Bild, wenn der Hauptthread kurz zuvor blockiert war
      e.active = true;
      e.loop(e.last - 2000);
      cancelAnimationFrame(e.raf);
      e.active = false;
      return [a, view()];
    });
    for (const i of [0, 1]) assert(Math.abs(before[i] - after[i]) < 0.01, `Kamera springt: ${JSON.stringify([before, after])}`);
  });

  await check('Rundenende im Tunnel: Startbildschirm im Freien', async () => {
    await page.evaluate(() => {
      const e = window.__engine;
      const q = e.world.seq.queue;
      q.length = 0;
      q.push({ kind: 'tunnelIn', zone: 'tunnel' });
      for (let i = 0; i < 8; i++) q.push({ kind: 'tunnel', zone: 'tunnel' });
      q.push({ kind: 'tunnelOut', zone: 'tunnel' });
      window.__draw(false);
      for (let i = 0; i < 4000 && !(e.world.isTunnel(e.offset + e.sim.P - 30) && e.world.isTunnel(e.offset + e.sim.P)); i++) {
        e.sim.spawner.obstacles.length = 0;
        e.frame(1 / 60);
      }
      window.__draw(true);
      if (!e.world.isTunnel(e.offset + e.sim.P)) throw new Error('Tunnel nicht erreicht');
      e.renderer.setPixelRatio(1);
      e.resize();
      e.setActive(true);
      e.pause();
    });
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.waitForSelector('.play-btn', { timeout: 8000 });
    await sleep(1500);
    await shot(page, '20-start-nach-tunnel');
    const near = await page.evaluate(() => {
      const e = window.__engine;
      const s = e.offset + e.sim.P;
      return e.world.chunks.filter((c) => c.zone === 'tunnel' && c.s0 + 24 > s - 25).length;
    });
    assert(near === 0, `${near} Tunnelabschnitte vor der Figur`);
  });

  await check('Handy entzieht die 3D-Grafik: Lauf pausiert, Bild kommt zurück, nichts geht verloren', async () => {
    // Anteil der häufigsten Farbe im gerade gezeichneten Bild
    const plain = () =>
      page.evaluate(() => {
        const e = window.__engine;
        e.renderer.render(e.scene, e.rig.cam);
        const gl = e.renderer.getContext();
        const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const bins = new Map();
        for (let k = 0; k < px.length; k += 16) {
          const c = ((px[k] >> 4) << 8) | ((px[k + 1] >> 4) << 4) | (px[k + 2] >> 4);
          bins.set(c, (bins.get(c) ?? 0) + 1);
        }
        return Math.max(...bins.values()) / (px.length / 16);
      });
    const lose = () => page.evaluate(() => (window.__lose ??= window.__engine.renderer.getContext().getExtension('WEBGL_lose_context')).loseContext());
    const saved = () =>
      page.evaluate(() => new Promise((ok) => {
        const r = indexedDB.open('vocab-runner');
        r.onsuccess = () => (r.result.transaction('kv').objectStore('kv').get('profile').onsuccess = (ev) => ok(ev.target.result.gamesPlayed));
      }));
    const before = await saved();
    await page.click('.play-btn:not([disabled])');
    await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    await until(async () => (await info(page)).P > 30, 20000, 'läuft nicht los');
    await lose();
    const notice = page.locator('.pause-notice');
    await notice.waitFor({ timeout: 3000 });
    const p0 = (await info(page)).P;
    assert((await info(page)).mode === 'paused', 'läuft ohne Bild weiter');
    assert(await page.getByRole('button', { name: 'Weiter' }).isDisabled(), '„Weiter“ ohne Grafik möglich');
    await page.keyboard.press('Escape');
    await sleep(500);
    assert((await info(page)).P === p0, 'Strecke geht ohne Bild weiter');
    await shotSettled(page, '24-grafik-unterbrochen');
    await page.evaluate(() => window.__lose.restoreContext());
    await notice.waitFor({ state: 'detached', timeout: 20000 });
    const share = await plain();
    assert(share < 0.5, `Bild besteht nach der Rückkehr zu ${Math.round(share * 100)} % aus einer Farbe`);
    await page.getByRole('button', { name: 'Weiter' }).click();
    await until(async () => (await info(page)).P > p0 + 5, 8000, 'läuft danach nicht weiter');
    // kommt sie nicht zurück: Runde sichern, neu laden
    await lose();
    await notice.waitFor({ timeout: 3000 });
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.getByText('3D-Grafik unterbrochen.').waitFor({ timeout: 5000 });
    await shotSettled(page, '25-start-ohne-grafik');
    await page.getByRole('button', { name: 'Neu laden' }).click();
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    const after = await saved();
    assert(after === before + 1, `gespeicherte Runden: ${before} → ${after}`);
    assert((await plain()) < 0.5, 'nach dem Neuladen kein Bild');
    assert(!problems.length, problems.slice(0, 5).join(' | '));
    return `nach der Rückkehr höchstens ${Math.round(share * 100)} % eine Farbe`;
  });

  await world.close();
}
