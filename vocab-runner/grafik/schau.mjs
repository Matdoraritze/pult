// Bilder aus dem Schaufenster: node grafik/schau.mjs <ausgabe-ordner> "<name>|<breite>x<höhe>@<dpr>|<adresszeile>" …
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const [out, ...jobs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = new URL('..', import.meta.url).pathname;
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const run = async (job) => {
  const [name, size, query] = job.split('|');
  const [, w, h, d] = size.match(/(\d+)x(\d+)@?([\d.]*)/);
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(d || 1) });
  page.on('console', (m) => { if (!/GL Driver|vite/.test(m.text())) console.log(`[${name}]`, m.text().slice(0, 1500)); });
  page.on('pageerror', (e) => console.log(`[${name}] FEHLER`, e.message.slice(0, 500)));
  await page.goto(`${base}grafik/schau/index.html?${query}`);
  await page.waitForFunction('window.__fertig', null, { timeout: 100000 });
  await page.screenshot({ path: `${out}/${name}.png` });
  await page.close();
};
const queue = [...jobs];
await Promise.all(Array.from({ length: 2 }, async () => { while (queue.length) await run(queue.shift()); }));
await browser.close();
await server.close();
