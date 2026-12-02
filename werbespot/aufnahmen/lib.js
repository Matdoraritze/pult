const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const SCR = path.resolve(__dirname, '..');
async function openApp({ width = 820, height = 1180, dsf = 2, font = 'work/font-final.json', gate = false, wide = 0 } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, locale: 'de-DE' });
  if (!gate) {
    // Recording mode: no Supabase connection -> the app's own offline entry for a returning user.
    await context.route(/supabase/, (r) => r.abort());
    await context.addInitScript(() => {
      try {
        localStorage.setItem('handschrift.lastUser', JSON.stringify({ id: 'demo', email: '' }));
        localStorage.setItem('handschrift.tourDone', '1');
      } catch (_) {}
    });
  }
  await context.addInitScript(() => {
    const css = '#offline-banner{display:none!important} #toast{display:none!important} .account .cloud-status,.account [class*=status]{visibility:hidden!important} *{caret-color:transparent}';
    const add = () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  });
  if (wide) await context.addInitScript((w) => {
    const add = () => { const s = document.createElement('style'); s.textContent = `main{max-width:none!important} .pages{max-width:${w}px!important} .ws-drop{max-width:${w}px!important}`; document.head.appendChild(s); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  }, wide);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto('https://deinehandschrift.com/', { waitUntil: 'networkidle' });
  if (gate) return { browser, context, page };
  await page.waitForFunction(() => document.body.dataset.auth === 'unlocked', null, { timeout: 20000 });
  if (font) {
    await page.locator('#font-import').setInputFiles(path.join(SCR, font));
    await page.waitForTimeout(800);
  }
  return { browser, context, page };
}
async function setRange(page, sel, v) {
  await page.evaluate(([sel, v]) => {
    const el = document.querySelector(sel);
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [sel, v]);
}
async function setText(page, sel, v) {
  await page.evaluate(([sel, v]) => {
    const el = document.querySelector(sel);
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [sel, v]);
}
async function tab(page, name) {
  await page.click(`.tabs button[data-tab="${name}"]`);
  await page.waitForTimeout(300);
}
// Save the first canvas inside `sel` exactly as the app rendered it.
async function canvasPng(page, sel, file) {
  const data = await page.evaluate((sel) => {
    const c = document.querySelector(sel);
    return c.toDataURL('image/png');
  }, sel);
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
}
const settle = (page, ms = 250) => page.waitForTimeout(ms);
module.exports = { openApp, setRange, setText, tab, canvasPng, settle, SCR };
