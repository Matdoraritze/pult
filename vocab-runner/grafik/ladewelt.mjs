// Bilder der Start- und Ladewelt: je Spielwelt ein Straßenzug von der Seite, der sich nahtlos wiederholt, und je Figur ein
// Bogen mit Laufbildern (obere Reihe: ein Doppelschritt, untere Reihe: ein Sprung). Alles aus den echten Spielmodellen.
// Aufruf: node grafik/ladewelt.mjs [ausgabe-ordner] [stadt | tempel | figur …]   (ohne Angaben: public/start, alles)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const [out = `${root}public/start`, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ROW = { stadt: 'c1,c2,c1,c2', tempel: 'hof0,hof1,hof0,hof1' };
/** Name → Welt, Stelle in den Stimmungen (view/moods.ts), Schnee, Aufhellung */
const WORLDS = {
  'stadt-tag': ['stadt', 0, 0, 1],
  'stadt-abend': ['stadt', 1, 0, 1],
  'stadt-nacht': ['stadt', 2, 0, 1],
  'winter-tag': ['stadt', 0, 1, 1],
  'winter-abend': ['stadt', 1, 1, 1],
  'winter-nacht': ['stadt', 2, 1, 1],
  'tempel-tag': ['tempel', 0, 0, 1],
  'tempel-abend': ['tempel', 1, 0, 1],
  'tempel-nacht': ['tempel', 2, 0, 1],
};
const FIGURES = ['juna', 'ben', 'lia', 'kenji', 'zoe', 'flinn', 'robo', 'nova'];

const server = await createServer({ root, logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async (width, height, query) => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log('FEHLER', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
  await page.goto(`${server.resolvedUrls.local[0]}grafik/schau/index.html?${query}`);
  await page.waitForFunction('window.__fertig', null, { timeout: 120000 });
  return page;
};
const save = (name, data) => {
  const buf = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  writeFileSync(`${out}/${name}.webp`, buf);
  console.log(name, Math.round(buf.length / 1024), 'KB');
};

/** Bildpunkte je Meter, Höhe des Bilds, Abstand der Kamera: aus der Ferne gesehen, damit sich beim Verschieben nichts verzerrt */
const SCALE = 72;
const HIGH = 720;
const FAR = 36;
const SLICE = 36;
const PERIOD = 48;
const strip = async (name) => {
  const [world, mood, snow, light] = WORLDS[name];
  const fov = (Math.atan(HIGH / SCALE / 2 / Math.hypot(FAR + 8, 8.3)) * 360) / Math.PI;
  const page = await open(SLICE + 128, HIGH, `was=${world === 'tempel' ? 'strecke' : 'zone'}&welt=${world}&nah=4&folge=${ROW[world]}&kam=${FAR},11.6,-48&ziel=-8,3.3,-48&fov=${fov}&ab=${FAR - 3.4}&nebel=0.35&rand=0&stimmung=${mood}&schnee=${snow}&licht=${light}&horizont=0`);
  save(
    name,
    await page.evaluate(
      ([scale, high, slice, period]) => {
        const c = document.createElement('canvas');
        c.width = period * scale;
        c.height = high;
        const g = c.getContext('2d');
        g.filter = 'blur(0.5px)';
        const src = document.querySelector('canvas');
        window.__zeichne(period / 2 - slice / scale / 2);
        for (let x = 0; x < c.width; x += slice) {
          g.drawImage(src, (src.width - slice) / 2 - 1, 0, slice + 2, high, x - 1, 0, slice + 2, high);
          window.__zeichne(-slice / scale);
        }
        return c.toDataURL('image/webp', 0.44);
      },
      [SCALE, HIGH, SLICE, PERIOD],
    ),
  );
  await page.close();
};

/** Ein Bild ist 1,75 × 2,1 m groß, die Füße stehen 12 cm über dem unteren Rand */
const [FW, FH] = [280, 336];
const FRAMES = 12;
const sheet = async (id) => {
  const k = 3;
  const page = await open(FW * k, FH * k, `was=laufbild&id=${id}&frei=1&locker=1&tempo=8&fov=6&kam=0,1.6,20&ziel=0,0.93,0&stimmung=0`);
  save(
    id,
    await page.evaluate(
      ([w, h, k, n]) => {
        const c = document.createElement('canvas');
        c.width = w * n;
        c.height = h * 2;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        const src = document.querySelector('canvas');
        ['lauf', 'sprung'].forEach((kind, row) => {
          for (let i = 0; i < n; i++) {
            window.__pose(kind, i / n);
            window.__zeichne();
            g.drawImage(src, 0, 0, w * k, h * k, i * w, row * h, w, h);
          }
        });
        return c.toDataURL('image/webp', 0.74);
      },
      [FW, FH, k, FRAMES],
    ),
  );
  await page.close();
};

const jobs = [...Object.keys(WORLDS).map((w) => [w, strip]), ...FIGURES.map((f) => [f, sheet])].filter(([id]) => !only.length || only.includes(id));
const work = async () => {
  for (let job; (job = jobs.shift()); ) await job[1](job[0]);
};
await Promise.all([work(), work(), work()]);
await browser.close();
await server.close();
