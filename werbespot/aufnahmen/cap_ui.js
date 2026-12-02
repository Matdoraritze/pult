// iPad-size captures of the real interface (820x1180 CSS px).
const fs = require('fs');
const path = require('path');
const { openApp, setRange, setText, tab, settle, SCR } = require('./lib');
const OUT = SCR + '/cap';
const only = process.argv[2] || 'all';
const want = (k) => only === 'all' || only.split(',').includes(k);
const mk = (d) => { fs.mkdirSync(path.join(OUT, d), { recursive: true }); return path.join(OUT, d); };
const pad = (n) => String(n).padStart(3, '0');
const HOMEWORK = fs.readFileSync(SCR + '/work/homework.txt', 'utf8');
const VIEW = { x0: -0.35, x1: 1.85, y0: -1.45, y1: 0.75 };

async function writeDefaults(page) {
  await tab(page, 'write');
  await page.click('#set-width-presets button[data-v="0.5"]');
  await setRange(page, '#set-size', 112);
  await page.selectOption('#set-paper', 'liniert-weit');
  await settle(page, 300);
}

(async () => {
  if (want('gate')) {
    const d = mk('gate');
    const { browser, page } = await openApp({ gate: true, dsf: 2 });
    await page.waitForSelector('.gate-ink', { state: 'visible', timeout: 20000 });
    await settle(page, 500);
    for (let f = 0; f < 40; f++) {
      const t = 500 + (f / 30) * 3000;
      await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), t);
      await page.screenshot({ path: `${d}/${pad(f)}.png` });
    }
    await browser.close();
  }

  if (want('pad')) {
    const d = mk('pad');
    const variants = JSON.parse(fs.readFileSync(SCR + '/work/a-variants.json', 'utf8'));
    const { browser, page } = await openApp({ dsf: 3, font: 'work/font-noa.json' });
    await tab(page, 'font');
    await settle(page, 500);
    console.log('cur', await page.textContent('#cur-char'));
    const box = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const a = r('.editor-head'), v = r('#variants'), p = r('#pad');
      return { x: 0, y: a.top - 14, w: 820, h: v.bottom + 16 - (a.top - 14), pad: { left: p.left, top: p.top, width: p.width, height: p.height } };
    });
    fs.writeFileSync(`${d}/box.json`, JSON.stringify(box));
    const clip = { x: box.x, y: box.y, width: box.w, height: box.h };
    const P = box.pad;
    const s = Math.min(P.width / (VIEW.x1 - VIEW.x0), P.height / (VIEW.y1 - VIEW.y0));
    const ox = (P.width - (VIEW.x1 - VIEW.x0) * s) / 2, oy = (P.height - (VIEW.y1 - VIEW.y0) * s) / 2;
    const toPx = (x, y) => [P.left + ox + (x - VIEW.x0) * s, P.top + oy + (y - VIEW.y0) * s];
    let i = 0;
    const shot = async () => page.screenshot({ path: `${d}/${pad(i++)}.png`, clip });
    await shot(); // empty pad
    for (const v of variants) {
      const strokes = v.s.map((st) => { const pts = []; for (let k = 0; k < st.length; k += 3) pts.push(toPx(st[k] + 0.15, st[k + 1])); return pts; });
      const total = strokes.reduce((a, b) => a + b.length, 0);
      const FR = 9;
      let done = 0, nextAt = total / FR;
      for (const pts of strokes) {
        await page.mouse.move(pts[0][0], pts[0][1]);
        await page.mouse.down();
        for (const [x, y] of pts.slice(1)) {
          await page.mouse.move(x, y);
          done++;
          if (done >= nextAt) { await shot(); nextAt += total / FR; }
        }
        await page.mouse.up();
        done++;
      }
      await settle(page, 60);
      await shot(); // after pen lift
      await page.click('#pad-save');
      await settle(page, 350);
      await shot(); // saved
    }
    await settle(page, 300);
    await shot();
    console.log('pad frames', i, 'cur', await page.textContent('#cur-char'));
    await browser.close();
  }

  if (want('type')) {
    const d = mk('type');
    const { browser, page } = await openApp({ dsf: 3 });
    await writeDefaults(page);
    await setText(page, '#text', '');
    await page.click('#text');
    const r = await page.evaluate(() => { const f = document.querySelector('#text').closest('.field').getBoundingClientRect(); return { x: f.left - 8, y: f.top - 8, width: f.width + 16, height: f.height + 16 }; });
    let i = 0;
    await page.screenshot({ path: `${d}/${pad(i++)}.png`, clip: r });
    for (const ch of '7:00 Uhr') {
      await page.keyboard.type(ch);
      await settle(page, 40);
      await page.screenshot({ path: `${d}/${pad(i++)}.png`, clip: r });
    }
    await browser.close();
  }

  if (want('slider')) {
    const d = mk('slider');
    const { browser, page } = await openApp({ dsf: 3 });
    await writeDefaults(page);
    await page.evaluate(() => document.querySelector('#set-mess').scrollIntoView({ block: 'center' }));
    await settle(page, 300);
    const r = await page.evaluate(() => { const f = document.querySelector('#set-mess').closest('.field').getBoundingClientRect(); return { x: f.left - 14, y: f.top - 10, width: f.width + 28, height: f.height + 20 }; });
    for (let v = 0, i = 0; v <= 100; v += 5, i++) {
      await setRange(page, '#set-mess', v);
      await settle(page, 60);
      await page.screenshot({ path: `${d}/${pad(i)}.png`, clip: r });
    }
    await browser.close();
  }

  if (want('charset')) {
    const d = mk('charset');
    const { browser, page } = await openApp({ dsf: 3 });
    await tab(page, 'font');
    await settle(page, 500);
    await page.evaluate(() => document.querySelector('#font-progress').scrollIntoView({ block: 'start' }));
    await settle(page, 300);
    const r = await page.evaluate(() => {
      const a = document.querySelector('#font-progress').getBoundingClientRect();
      const b = document.querySelector('#charset').getBoundingClientRect();
      return { x: a.left - 16, y: a.top - 14, width: a.width + 32, height: Math.min(b.bottom, 1180) - a.top + 24 };
    });
    console.log('charset clip', r, await page.textContent('#font-progress'));
    await page.screenshot({ path: `${d}/grid.png`, clip: r });
    await browser.close();
  }

  if (want('ui')) {
    const d = mk('ui');
    const { browser, page } = await openApp({ dsf: 2 });
    await writeDefaults(page);
    await setText(page, '#text', HOMEWORK);
    await settle(page, 700);
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.controls, aside, .panel').forEach((e) => (e.scrollTop = 0)); });
    await page.screenshot({ path: `${d}/write.png` });
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
