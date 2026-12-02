// Extra captures for the classroom spot (new in this session; same helpers as before).
const fs = require('fs');
const path = require('path');
const { openApp, setRange, setText, tab, canvasPng, settle, SCR } = require('./lib');
const OUT = SCR + '/cap';
const only = process.argv[2] || 'all';
const want = (k) => only === 'all' || only.split(',').includes(k);
const mk = (d) => { fs.mkdirSync(path.join(OUT, d), { recursive: true }); return path.join(OUT, d); };
const pad = (n) => String(n).padStart(3, '0');
const ANSWERS = '1. Ausgangsstoffe: Kohlenstoffdioxid und Wasser. Produkte: Glucose und Sauerstoff.\n2. Chlorophyll ist der grüne Farbstoff. Es nimmt die Lichtenergie auf.\n3a) In den Chloroplasten.\n3b) Sie liefert den Sauerstoff zum Atmen und ist die Grundlage unserer Nahrung.';
const HOMEWORK = fs.readFileSync(SCR + '/work/homework.txt', 'utf8');

async function writeDefaults(page) {
  await tab(page, 'write');
  await page.click('#set-width-presets button[data-v="0.5"]');
  await setRange(page, '#set-size', 112);
  await page.selectOption('#set-paper', 'liniert-weit');
  await settle(page, 300);
}
const top0 = (page) => page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.controls, aside, .panel').forEach((e) => (e.scrollTop = 0)); });

(async () => {
  if (want('wsui')) { // Arbeitsblatt tab at iPad size: load sheet, answers typed live
    const d = mk('wsui');
    const { browser, page } = await openApp({ dsf: 2.5 });
    await writeDefaults(page);
    await tab(page, 'worksheet');
    await top0(page); await settle(page, 300);
    await page.screenshot({ path: `${d}/a_empty.png` });
    await page.locator('#ws-file').setInputFiles(SCR + '/work/ws/arbeitsblatt.pdf');
    await page.waitForFunction(() => document.querySelector('#ws-pages canvas'), null, { timeout: 30000 });
    await settle(page, 1500);
    await setRange(page, '#ws-size', 100);
    await top0(page); await settle(page, 400);
    await page.screenshot({ path: `${d}/b_loaded.png` });
    // type answers progressively (chunks), screenshot each step
    let i = 0;
    for (let n = 6; n <= ANSWERS.length + 5; n += 6) {
      await setText(page, '#ws-text', ANSWERS.slice(0, Math.min(n, ANSWERS.length)));
      await settle(page, 260);
      await page.screenshot({ path: `${d}/t${pad(i++)}.png` });
    }
    await settle(page, 800);
    await page.screenshot({ path: `${d}/c_full.png` });
    const boxes = await page.evaluate(() => {
      const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
      return { text: r('#ws-text'), pages: r('#ws-pages canvas'), bar: r('#tab-worksheet .preview-bar'), load: r('#ws-load'), tabs: r('.tabs') };
    });
    fs.writeFileSync(`${d}/boxes.json`, JSON.stringify(boxes));
    console.log('wsui frames', i, boxes);
    await browser.close();
  }
  if (want('wsprog')) { // hi-res sheet, answers appearing one by one
    const d = mk('wsprog');
    const { browser, page } = await openApp({ width: 1800, height: 1300, dsf: 2, wide: 1300 });
    await writeDefaults(page);
    await tab(page, 'worksheet');
    await page.locator('#ws-file').setInputFiles(SCR + '/work/ws/arbeitsblatt.pdf');
    await page.waitForFunction(() => document.querySelector('#ws-pages canvas'), null, { timeout: 30000 });
    await settle(page, 1500);
    await setRange(page, '#ws-size', 100);
    const lines = ANSWERS.split('\n');
    await canvasPng(page, '#ws-pages canvas', `${d}/000.png`);
    for (let n = 1; n <= lines.length; n++) {
      await setText(page, '#ws-text', lines.slice(0, n).join('\n'));
      await settle(page, 900);
      await canvasPng(page, '#ws-pages canvas', `${d}/${pad(n)}.png`);
    }
    await browser.close();
  }
  if (want('bars')) { // export bar + tab bar close-ups, hi-dpi
    const d = mk('bars');
    const { browser, page } = await openApp({ dsf: 3 });
    await writeDefaults(page);
    await setText(page, '#text', HOMEWORK);
    await settle(page, 600);
    await top0(page); await settle(page, 300);
    const clip = async (sel, file, padX = 10, padY = 8) => {
      const b = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
      await page.screenshot({ path: file, clip: { x: Math.max(0, b.x - padX), y: Math.max(0, b.y - padY), width: b.w + 2 * padX, height: b.h + 2 * padY } });
    };
    await clip('#tab-write .export', `${d}/export.png`);
    await clip('.tabs', `${d}/tabs.png`);
    await clip('.topbar', `${d}/topbar.png`, 0, 0);
    // pen/colour controls
    await clip('#set-pen', `${d}/pen.png`);
    await clip('#set-ink', `${d}/ink.png`);
    await browser.close();
  }
  if (want('tabsui')) { // every tab at iPad size, for classmates' screens
    const d = mk('tabsui');
    const { browser, page } = await openApp({ dsf: 1.5 });
    await writeDefaults(page);
    await setText(page, '#text', HOMEWORK); await settle(page, 600);
    await top0(page); await page.screenshot({ path: `${d}/write.png` });
    for (const t of ['timeline', 'mindmap', 'table']) {
      await tab(page, t);
      await page.click(`#tab-${t} [data-example]`); await settle(page, 900);
      await top0(page); await page.screenshot({ path: `${d}/${t}.png` });
    }
    await tab(page, 'worksheet');
    await page.locator('#ws-file').setInputFiles(SCR + '/work/ws/arbeitsblatt.pdf');
    await page.waitForFunction(() => document.querySelector('#ws-pages canvas'), null, { timeout: 30000 });
    await settle(page, 1200);
    await setText(page, '#ws-text', ANSWERS); await settle(page, 1200);
    await top0(page); await page.screenshot({ path: `${d}/worksheet.png` });
    await tab(page, 'font'); await settle(page, 600);
    await top0(page); await page.screenshot({ path: `${d}/font.png` });
    await tab(page, 'gn'); await settle(page, 600);
    await top0(page); await page.screenshot({ path: `${d}/gn.png` });
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
