// Computer: Tastatur und dunkle Darstellung.
import { MOVE, assert, check, focus, info, shot, shotSettled, sleep, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE', colorScheme: 'dark' });
  const page = await desk.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  await check('Desktop: Startseite und Spiel mit Tastatur', async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await shot(page, '10-desktop-start');
    await page.keyboard.press('Enter').catch(() => {});
    if (!(await page.locator('.hud').count())) await page.click('.play-btn');
    await page.waitForSelector('.hud', { timeout: 10000 });
    await until(async () => (await info(page)).mode === 'run', 8000, 'Spiel läuft nicht');
    const lane = (await info(page)).lane;
    await page.keyboard.press(lane > 0 ? 'a' : 'd');
    await until(async () => (await info(page)).lane !== lane, MOVE, 'WASD wirkt nicht');
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    // erste Frage nach ~10 s Spielzeit; großzügige Echtzeit-Grenze für langsame Software-Grafik
    await page.locator('.q-prompt').first().waitFor({ timeout: 90000 });
    await sleep(1200);
    await shot(page, '11-desktop-frage');
    const d = await info(page);
    return `${d.calls} Draw Calls, ${Math.round(d.triangles / 1000)}k Dreiecke`;
  });

  await check('Dunkle Darstellung: Listen und Einstellungen', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.goto(`${BASE}#/listen`);
    await page.locator('#app').getByText('Englisch – Starter').waitFor();
    await shotSettled(page, '12-dunkel-listen');
    await page.goto(`${BASE}#/einstellungen`);
    await page.getByText('Abfragerichtung').waitFor();
    await shotSettled(page, '13-dunkel-einstellungen');
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await desk.close();
}
