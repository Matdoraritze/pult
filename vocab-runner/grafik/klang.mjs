// Klangprobe: node grafik/klang.mjs <ausgabe-ordner> "<name>|<adresszeile>" …
// Rechnet ganze Läufe samt Musik in WAV-Dateien und misst Lautheit und Spitzen (Szenen siehe grafik/klang/klang.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const [out, ...jobs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = new URL('..', import.meta.url).pathname;
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const { loudness, peak } = await server.ssrLoadModule('/src/game/klang/dsp.ts');
const browser = await chromium.launch();
const run = async (job) => {
  const [name, query] = job.split('|');
  const page = await browser.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log(`[${name}]`, m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log(`[${name}] FEHLER`, e.message.slice(0, 600)));
  await page.goto(`${server.resolvedUrls.local[0]}grafik/klang/index.html?${query}`);
  await page.waitForFunction('window.__fertig', null, { timeout: 110000 });
  const parts = [];
  for (let i = await page.evaluate('window.__teile'); i > 0; i--) parts.push(Buffer.from(await page.evaluate('window.__pcm()'), 'base64'));
  const data = Buffer.concat(parts);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(48000, 24); h.writeUInt32LE(48000 * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(`${out}/${name}.wav`, Buffer.concat([h, data]));
  const log = await page.evaluate('window.__log');
  writeFileSync(`${out}/${name}.txt`, log.join('\n'));
  const f = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
  const l = new Float32Array(f.length / 2).map((_, i) => f[i * 2]);
  const r = new Float32Array(f.length / 2).map((_, i) => f[i * 2 + 1]);
  // Verlauf in Drei-Sekunden-Stücken
  const line = [];
  for (let a = 0; a < l.length; a += 48000 * 3) line.push(loudness([l.slice(a, a + 48000 * 3), r.slice(a, a + 48000 * 3)], 2.9).toFixed(0));
  console.log(`${name.padEnd(14)} Spitze ${peak([l, r]).toFixed(2)}  lauteste 0,4 s ${loudness([l, r], 0.4).toFixed(1)} LUFS  Verlauf ${line.join(' ')}`);
  await page.close();
};
const queue = [...jobs];
await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await run(queue.shift()).catch((e) => console.log('FEHLER', e.message.slice(0, 300))); }));
await browser.close();
await server.close();
