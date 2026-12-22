// Bilder aus dem echten Spiel an einer gewünschten Stelle – für die Entwicklung, ohne auf den Lauf zu warten:
//   node grafik/spiel.mjs <ausgabe-ordner> "<name>|<breite>x<höhe>@<dpr>|<angaben>" …
// film=0.2,0.6,… nimmt statt eines Bildes eine Reihe auf (Sekunden nach js), nebeneinander in einem Bild.
// Angaben: menue · seite (nur Oberfläche) · m=<Strecke in Metern> · pilot=correct · grafik=high · js=<Ausdruck vor dem Bild, e = Engine; oder @datei> · nach=<Sekunden nach js>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const [out, ...jobs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = new URL('..', import.meta.url).pathname;
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const run = async (job) => {
  const [name, size, ...rest] = job.split('|');
  const o = Object.fromEntries(rest.join('|').split('&').map((x) => [x.split('=')[0], x.split('=').slice(1).join('=')]));
  if (o.js?.startsWith('@')) o.js = readFileSync(o.js.slice(1), 'utf8');
  const [, w, h, d] = size.match(/(\d+)x(\d+)@?([\d.]*)/);
  const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(d || 1), isMobile: +w < 700, hasTouch: +w < 700, locale: 'de-DE' });
  const page = await context.newPage();
  page.on('console', (m) => !/GL Driver|vite/.test(m.text()) && console.log(`[${name}]`, m.text().slice(0, 1800)));
  page.on('pageerror', (e) => console.log(`[${name}] FEHLER`, (e.stack || e.message).slice(0, 900)));
  await page.goto(`${base}?grafik=${o.grafik ?? 'high'}&seed=${o.seed ?? 'vorschau'}#/${o.route ?? ''}`);
  if ('seite' in o) {
    // reine Oberfläche (Einstellungen, Listen …): Das Spiel ruht dort, ein normales Bildschirmfoto genügt
    await page.waitForTimeout(+(o.seite || 2500));
    if (o.js) await page.evaluate((c) => new Function(`return (async () => { ${c} })()`)(), o.js);
    await page.screenshot({ path: `${out}/${name}.png` });
    await context.close();
    return;
  }
  await page.waitForFunction('window.__engine && window.__engine.raf > 0', null, { timeout: 40000 });
  if (!('menue' in o)) {
    await page.evaluate(() => { const e = window.__engine; cancelAnimationFrame(e.raf); e.active = false; e.stage.draw = false; });
    await page.evaluate(() => { location.hash = '#/spielen'; });
    await page.waitForFunction('window.__engine.mode === "run"', null, { timeout: 15000 });
  }
  const res = await page.evaluate(
    async ({ m, pilot, js, nach, dauer, film }) => {
      const e = window.__engine;
      cancelAnimationFrame(e.raf);
      e.active = false;
      e.stage.draw = false;
      e.autopilot = pilot || 'correct';
      const run = (sec) => { for (let t = 0; t < sec; t += 1 / 60) e.frame(1 / 60); };
      if (m) for (let i = 0; i < 60 * 900 && e.sim.P < +m && e.mode === 'run'; i++) e.frame(1 / 60);
      if (dauer) run(+dauer);
      while (!e.world.factory.done) await new Promise((r) => setTimeout(r, 30));
      if (js) await new Function('e', 'run', `return (async () => { ${js} })()`)(e, run);
      if (js) await new Promise((r) => setTimeout(r, 80)); // die Anzeige darf auf die Ereignisse antworten
      if (nach) run(+nach);
      if (film) {
        const c = document.createElement('canvas');
        const times = film.split(',').map(Number);
        const src = e.renderer.domElement;
        c.width = src.width * times.length;
        c.height = src.height;
        const g = c.getContext('2d');
        e.world.uploadAll();
        let t = 0;
        times.forEach((end, i) => {
          for (; t < end - 1 / 120; t += 1 / 60) {
            e.stage.draw = t + 1 / 60 >= end - 1 / 120;
            e.frame(1 / 60);
          }
          g.drawImage(src, i * src.width, 0);
        });
        return { url: c.toDataURL('image/png'), P: Math.round(e.sim.P), mode: e.mode, calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles };
      }
      run(0.05);
      e.world.uploadAll();
      e.stage.draw = true;
      const t0 = performance.now();
      e.frame(1 / 60);
      const gl = e.renderer.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const url = e.renderer.domElement.toDataURL('image/png');
      return { url, ms: Math.round(performance.now() - t0), calls: e.renderer.info.render.calls, tris: e.renderer.info.render.triangles, P: Math.round(e.sim.P), mode: e.mode, err: gl.getError(), mem: { ...e.renderer.info.memory } };
    },
    { m: o.m, pilot: o.pilot, js: o.js, nach: o.nach, dauer: o.dauer, film: o.film },
  );
  console.log(`[${name}]`, JSON.stringify({ ...res, url: undefined }));
  if ('ui' in o || 'menue' in o) {
    // Oberfläche mit aufnehmen: Spielbild als Standbild hinterlegen
    await page.evaluate((u) => { const i = new Image(); i.src = u; i.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; const c = document.querySelector('.game-canvas'); c.after(i); return i.decode(); }, res.url);
    await page.screenshot({ path: `${out}/${name}.png` });
  } else writeFileSync(`${out}/${name}.png`, Buffer.from(res.url.split(',')[1], 'base64'));
  await context.close();
};
const queue = [...jobs];
await Promise.all(Array.from({ length: 2 }, async () => { while (queue.length) { const j = queue.shift(); await run(j).catch((e) => console.log('ABBRUCH', j, e.message.slice(0, 400))); } }));
await browser.close();
await server.close();
