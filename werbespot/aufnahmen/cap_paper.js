// High-resolution captures of the app's own page canvases (wide window -> large canvas).
const fs = require('fs');
const path = require('path');
const { openApp, setRange, setText, tab, canvasPng, settle, SCR } = require('./lib');
const OUT = SCR + '/cap';
const only = process.argv[2] || 'all';
const want = (k) => only === 'all' || only.split(',').includes(k);
const mk = (d) => { fs.mkdirSync(path.join(OUT, d), { recursive: true }); return path.join(OUT, d); };
const pad = (n) => String(n).padStart(3, '0');
const HOMEWORK = fs.readFileSync(SCR + '/work/homework.txt', 'utf8');
const PARA = 'Bei der Fotosynthese stellen Pflanzen aus Kohlenstoffdioxid und Wasser mithilfe von Licht Traubenzucker her. Dabei wird Sauerstoff frei.';
const MINDMAP = `Fotosynthese
- Ausgangsstoffe
  - Wasser
  - Kohlenstoffdioxid
  - Licht
- Produkte
  - Glucose
  - Sauerstoff
- Ort
  - Chloroplasten
  - Blätter
- Bedeutung
  - Nahrung
  - Atemluft`;

async function base(page) {
  await tab(page, 'write');
  await page.click('#set-width-presets button[data-v="0.5"]');
  await setRange(page, '#set-letter', 100);
  await setRange(page, '#set-size', 112);
  await page.selectOption('#set-paper', 'liniert-weit');
  await page.dispatchEvent('#set-paper', 'change');
  await settle(page, 400);
}
const W = '#pages canvas';

(async () => {
  const { browser, page } = await openApp({ width: 1800, height: 1300, dsf: 2, wide: 1300 });
  await base(page);
  console.log('canvas', await page.evaluate(() => { const c = document.querySelector('#pages canvas'); return c.width + 'x' + c.height; }));

  if (want('live')) { // C2: typing appears live in handwriting
    const d = mk('live');
    await setRange(page, '#set-size', 125);
    const full = '7:00 Uhr. Hausaufgabe vergessen...';
    let i = 0;
    for (let n = 8; n <= full.length; n++) {
      await setText(page, '#text', full.slice(0, n));
      await settle(page, 220);
      await canvasPng(page, W, `${d}/${pad(i++)}.png`);
    }
    await setRange(page, '#set-size', 112);
  }

  if (want('page')) { // D: full homework page
    const d = mk('page');
    await setText(page, '#text', HOMEWORK);
    await settle(page, 600);
    await canvasPng(page, W, `${d}/full.png`);
  }

  if (want('mess')) { // F: Unordentlichkeit 0 -> 100
    const d = mk('mess');
    await setText(page, '#text', PARA);
    await setRange(page, '#set-size', 122);
    for (let v = 0, i = 0; v <= 100; v += 5, i++) {
      await setRange(page, '#set-mess', v);
      await settle(page, 220);
      await canvasPng(page, W, `${d}/${pad(i)}.png`);
    }
    await setRange(page, '#set-mess', 35);
    await setRange(page, '#set-size', 112);
  }

  if (want('style')) { // G: pen / paper / colour switching
    const d = mk('style');
    await setText(page, '#text', PARA);
    await setRange(page, '#set-size', 122);
    const steps = [
      async () => { await page.click('#set-pen button[data-v="fountain"]'); await page.click('#set-ink button[data-v="#1c1c1e"]'); },
      async () => { await page.selectOption('#set-paper', 'kariert'); },
      async () => { await page.click('#set-ink button[data-v="#b3261e"]'); },
      async () => { await page.click('#set-paper-color button[data-v="dunkel"]'); await page.click('#set-ink button[data-v="#f2f2f2"]'); await page.click('#set-pen button[data-v="ballpoint"]'); },
      async () => { await page.click('#set-paper-color button[data-v="gelb"]'); await page.click('#set-ink button[data-v="#1f2f6b"]'); await page.click('#tab-write [data-script] button[data-v="cursive"]'); await page.selectOption('#set-paper', 'liniert-weit'); },
      async () => { await page.selectOption('#set-paper', 'punkte'); await page.click('#set-paper-color button[data-v="weiss"]'); await page.click('#set-ink button[data-v="#1d7a46"]'); },
      async () => { await page.click('#set-pen button[data-v="fountain"]'); await page.click('#set-ink button[data-v="#6b2fa3"]'); await page.selectOption('#set-paper', 'kariert-weit'); },
    ];
    let i = 0;
    for (const s of steps) { await s(); await settle(page, 350); await canvasPng(page, W, `${d}/${pad(i++)}.png`); }
    // back to defaults
    await page.click('#tab-write [data-script] button[data-v="print"]');
    await page.click('#set-pen button[data-v="ballpoint"]');
    await page.click('#set-ink button[data-v="#1f2f6b"]');
    await page.click('#set-paper-color button[data-v="weiss"]');
    await page.selectOption('#set-paper', 'liniert-weit');
    await setRange(page, '#set-size', 112);
    await settle(page, 300);
  }

  if (want('ws')) { // E: worksheet
    const d = mk('ws');
    await tab(page, 'worksheet');
    await page.locator('#ws-file').setInputFiles(SCR + '/work/ws/arbeitsblatt.pdf');
    await page.waitForFunction(() => document.querySelector('#ws-pages canvas'), null, { timeout: 30000 });
    await settle(page, 1200);
    await setRange(page, '#ws-size', 100);
    await canvasPng(page, '#ws-pages canvas', `${d}/empty.png`);
    await setText(page, '#ws-text', '1. Ausgangsstoffe: Kohlenstoffdioxid und Wasser. Produkte: Glucose und Sauerstoff.\n2. Chlorophyll ist der grüne Farbstoff. Es nimmt die Lichtenergie auf.\n3a) In den Chloroplasten.\n3b) Sie liefert den Sauerstoff zum Atmen und ist die Grundlage unserer Nahrung.');
    await settle(page, 1200);
    await canvasPng(page, '#ws-pages canvas', `${d}/full.png`);
  }

  async function progressive(tabName, d, text, opts) {
    await tab(page, tabName);
    const sel = `#tab-${tabName} .pages canvas`;
    if (opts) await opts();
    const lines = text.split('\n');
    for (let n = 1; n <= lines.length; n++) {
      await setText(page, `#${tabName}-text`, lines.slice(0, n).join('\n'));
      await settle(page, 300);
      await canvasPng(page, sel, `${d}/${pad(n - 1)}.png`);
    }
  }
  if (want('mindmap')) {
    const d = mk('mindmap');
    await progressive('mindmap', d, MINDMAP, async () => {
      await page.click('#mindmap-orient button[data-v="hoch"]');
      await setRange(page, '#mindmap-size', 115);
    });
  }
  if (want('timeline')) {
    const d = mk('timeline');
    await tab(page, 'timeline');
    await page.click('#tab-timeline [data-example]');
    await settle(page, 400);
    const ex = await page.inputValue('#timeline-text');
    await progressive('timeline', d, ex, async () => {
      await page.click('#timeline-orient button[data-v="hoch"]');
      await page.click('#timeline-dir button[data-v="senkrecht"]');
      await setRange(page, '#timeline-size', 120);
    });
  }
  if (want('table')) {
    const d = mk('table');
    await tab(page, 'table');
    await page.click('#tab-table [data-example]');
    await settle(page, 400);
    const ex = await page.inputValue('#table-text');
    await progressive('table', d, ex, async () => { await setRange(page, '#table-size', 115); });
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
