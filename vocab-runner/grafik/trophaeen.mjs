// Bilder für den Trophäenraum: jede Trophäe einmal mit durchsichtigem Grund, dazu die Nische mit dem Podest und ein Regal.
// Aufruf: node grafik/trophaeen.mjs [ausgabe-ordner] [id | nische | regal …]   (ohne Angaben: src/ui/parts/trophaeen, alle)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const [out = `${root}src/ui/parts/trophaeen`, ...only] = process.argv.slice(2);
const wanted = (id) => !only.length || only.includes(id);
mkdirSync(`${out}/raum`, { recursive: true });
const server = await createServer({ root, logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let sum = 0;
const open = async (file, ready) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('FEHLER', e.message));
  await page.goto(`${server.resolvedUrls.local[0]}grafik/schau/${file}.html`);
  await page.waitForFunction(ready, null, { timeout: 60000 });
  return page;
};
const save = (name, data) => {
  const buf = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  writeFileSync(`${out}/${name}.webp`, buf);
  sum += buf.length;
};
let todo = null;
const trophies = async () => {
  const page = await open('trophaeen', 'window.__ids');
  todo ??= (await page.evaluate('window.__ids')).filter(wanted);
  for (let id; (id = todo.shift()); )
    save(
      id,
      await page.evaluate((id) => {
        window.__male(id);
        let src = document.querySelector('canvas');
        while (src.width > 420) {
          const c = document.createElement('canvas');
          c.width = src.width / 2;
          c.height = src.height / 2;
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(src, 0, 0, c.width, c.height);
          src = c;
        }
        return src.toDataURL('image/webp', 0.82);
      }, id),
    );
};
const room = async (name, quality) => {
  if (!wanted(name)) return;
  const page = await open('trophaeenraum', 'window.__raum');
  save(`raum/${name}`, await page.evaluate(([n, q]) => window.__raum[n]().toDataURL('image/webp', q), [name, quality]));
};
await Promise.all([trophies(), room('nische', 0.88), room('regal', 0.95)]);
console.log(`${Math.round(sum / 1024)} KB`);
await browser.close();
await server.close();
