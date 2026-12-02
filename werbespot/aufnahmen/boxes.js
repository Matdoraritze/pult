const { openApp, setRange, setText, tab, settle, SCR } = require('./lib');
(async () => {
  const { browser, page } = await openApp({ dsf: 1 });
  await tab(page, 'write'); await page.click('#set-width-presets button[data-v="0.5"]'); await setRange(page, '#set-size', 112);
  await page.selectOption('#set-paper', 'liniert-weit'); await setText(page, '#text', require('fs').readFileSync(SCR + '/work/homework.txt', 'utf8')); await settle(page, 600);
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.controls, aside, .panel').forEach((e) => (e.scrollTop = 0)); });
  console.log(JSON.stringify(await page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    return { png: r('#export-png'), cut: r('#export-cut'), pdf: r('#export-pdf'), gn: r('#export-gn'), pages: r('#pages canvas'), pen: r('#set-pen'), ink: r('#set-ink') }; })));
  await browser.close();
})();
