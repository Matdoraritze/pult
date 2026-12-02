// usage: node render.js stills OUTDIR t1 t2 ...   |   node render.js frames OUTDIR FPS START END
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
(async () => {
  const [mode, out, ...rest] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--disable-web-security', '--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await p.goto('file://' + path.resolve(__dirname, 'index.html'));
  await p.waitForFunction(() => window.READY && document.fonts.status === 'loaded');
  await p.evaluate(() => document.fonts.ready);
  const stage = await p.$('#stage');
  if (mode === 'stills') {
    for (const ts of rest) { const t = +ts; const name = await p.evaluate((t) => renderFrame(t), t); await p.waitForTimeout(30);
      await stage.screenshot({ path: path.join(out, `t${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 88 }); console.log(t, name); }
  } else {
    const fps = +rest[0], f0 = +rest[1], f1 = +rest[2];
    for (let f = f0; f < f1; f++) { const t0 = Date.now(); await p.evaluate((t) => renderFrame(t), f / fps);
      await stage.screenshot({ path: path.join(out, `f${String(f).padStart(5, '0')}.png`) });
      if (f % 50 === 0) console.log('frame', f, Date.now() - t0, 'ms'); }
  }
  await b.close();
})();
