const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.resolve(__dirname, '../work/ws/worksheet.html'));
  await p.pdf({ path: path.resolve(__dirname, '../work/ws/arbeitsblatt.pdf'), format: 'A4', printBackground: true });
  await b.close();
})();
