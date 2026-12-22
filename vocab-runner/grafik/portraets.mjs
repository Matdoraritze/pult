// Porträts aller Figuren für Auswahl und Bestenliste, gerendert aus den echten Spielmodellen im echten Spiellicht.
// Aufruf: node grafik/portraets.mjs [ausgabe-ordner] [id …]   (ohne Angaben: src/ui/parts/portraets, alle Figuren)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const [out = `${root}src/ui/parts/portraets`, ...only] = process.argv.slice(2);
/** Blickrichtung und Bildausschnitt: Drehung, Zielhöhe, Bildhöhe (Meter) */
const VIEW = {
  juna: [204, 1.45, 0.66], ben: [158, 1.45, 0.66], lia: [205, 1.45, 0.66], kenji: [157, 1.47, 0.72],
  zoe: [203, 1.46, 0.7], flinn: [157, 1.46, 0.74], robo: [204, 1.46, 0.74], nova: [156, 1.42, 0.74],
};
const SIZE = 192;
mkdirSync(out, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const todo = Object.entries(VIEW).filter(([id]) => !only.length || only.includes(id));
const work = async () => {
  for (let job; (job = todo.shift()); ) {
    const [id, [turn, y, high]] = job;
    const page = await browser.newPage({ viewport: { width: SIZE * 4, height: SIZE * 4 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log(id, 'FEHLER', e.message));
    const fov = 16;
    const far = high / 2 / Math.tan((fov * Math.PI) / 360);
    await page.goto(`${server.resolvedUrls.local[0]}grafik/schau/index.html?was=portraet&id=${id}&dreh=${turn}&fov=${fov}&kam=0,${y + 0.1},${far}&ziel=0,${y},0`);
    await page.waitForFunction('window.__fertig', null, { timeout: 60000 });
    const data = await page.evaluate((size) => {
      let src = document.querySelector('canvas');
      while (src.width > size) {
        const c = document.createElement('canvas');
        c.width = c.height = src.width / 2;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(src, 0, 0, c.width, c.height);
        src = c;
      }
      return src.toDataURL('image/webp', 0.92);
    }, SIZE);
    const buf = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    writeFileSync(`${out}/${id}.webp`, buf);
    console.log(id, buf.length, 'Bytes');
    await page.close();
  }
};
await Promise.all([work(), work()]);
await browser.close();
await server.close();
