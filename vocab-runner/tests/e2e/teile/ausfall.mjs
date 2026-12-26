// Wenn etwas nicht klappt: fehlende Dateien, voller Speicher, zwei offene Tabs, zähes Netz. Nichts bleibt stumm hängen,
// und kein Lernstand geht verloren.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, PHONE, assert, check, focus, offlineReady, sleep, until } from '../lib.mjs';

const PLAY = '.play-btn:not([disabled])';
/** Gespeicherten Eintrag lesen */
const stored = (page, key) =>
  page.evaluate(
    (key) =>
      new Promise((ok, no) => {
        const r = indexedDB.open('vocab-runner');
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
          const q = r.result.transaction('kv').objectStore('kv').get(key);
          q.onsuccess = () => (r.result.close(), ok(q.result));
          q.onerror = () => no(q.error);
        };
      }),
    key,
  );

export default async function ({ browser, BASE, server }) {
  const fresh = async (o = {}) => {
    const ctx = await browser.newContext({ ...PHONE, deviceScaleFactor: 1, serviceWorkers: 'block', ...o });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    focus(page);
    return { ctx, page };
  };
  const home = async (page) => {
    await page.goto(BASE);
    await page.waitForSelector(PLAY, { timeout: 60000 });
  };

  await check('Fragen eines Fachs lassen sich nicht laden: Lauf, Duell und Üben sagen es, statt hängen zu bleiben', async () => {
    const { ctx, page } = await fresh();
    await ctx.route(/\/assets\/geo-[\w-]+\.js/, (r) => r.abort());
    await home(page);
    // Geografie als Fach wählen, damit Lauf und Duell daraus fragen
    await page.goto(`${BASE}#/lernen`);
    await page.locator('#app').getByRole('button', { name: /^Geografie/ }).first().click();
    await page.goto(`${BASE}#/duell`);
    await page.getByRole('button', { name: 'Erster Lauf' }).click();
    await page.getByText(/konnten nicht geladen werden/).waitFor({ timeout: 8000 });
    const start = page.getByRole('button', { name: 'Erster Lauf' });
    assert(await start.isEnabled(), 'Duell: Der Startknopf bleibt gesperrt');
    await page.goto(`${BASE}#/`);
    await page.locator('#app .play-btn:not([disabled])').first().click();
    await page.getByText(/konnten nicht geladen werden/).waitFor({ timeout: 12000 });
    await page.waitForSelector(PLAY, { timeout: 8000 });
    await ctx.close();
  });

  await check('Speicher voll: Es steht sofort da, der Tab behält alles, danach wird von selbst gespeichert', async () => {
    const { ctx, page } = await fresh();
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        if (window.__full) throw new DOMException('voll', 'QuotaExceededError');
        return put.apply(this, a);
      };
    });
    await home(page);
    await page.goto(`${BASE}#/einstellungen`);
    await page.evaluate(() => void (window.__full = true));
    const slow = page.getByRole('group', { name: 'Tempo' }).getByRole('button', { name: 'Schnell' });
    await slow.click();
    await page.locator('.toast', { hasText: 'Nicht gespeichert' }).waitFor({ timeout: 5000 });
    await page.getByRole('alert').filter({ hasText: 'noch nicht gespeichert' }).waitFor();
    assert((await stored(page, 'profile')).settings.tempo !== 'fast', 'Der Test hält das Speichern nicht auf');
    await page.goto(`${BASE}#/`);
    await page.locator('#app .home-notice', { hasText: 'noch nicht gespeichert' }).waitFor();
    await page.evaluate(() => void (window.__full = false));
    await until(async () => (await stored(page, 'profile')).settings.tempo === 'fast', 20000, 'nicht von selbst nachgeholt');
    await until(async () => !(await page.locator('#app .home-notice', { hasText: 'noch nicht gespeichert' }).count()), 5000, 'Der Hinweis bleibt stehen');
    await ctx.close();
  });

  await check('Zwei Tabs: Was im einen gelernt wird, überschreibt der andere nicht', async () => {
    const { ctx, page } = await fresh();
    // Solange der zweite Tab seine 3D-Welt ohne Grafikkarte aufbaut, wartet der erste hier bis zu 26 s auf einen Klick
    page.setDefaultTimeout(60000);
    await page.goto(`${BASE}#/listen`);
    await page.locator('#app .screen').waitFor({ timeout: 60000 });
    const second = await ctx.newPage();
    await second.goto(`${BASE}#/einstellungen`);
    await second.locator('#app .screen').waitFor({ timeout: 60000 });
    // Liste im ersten Tab anlegen …
    await page.getByRole('button', { name: /Neue Liste/ }).first().click();
    await page.getByRole('dialog').getByRole('textbox').first().fill('Aus Tab eins');
    await page.getByRole('dialog').getByRole('button', { name: /anlegen|erstellen|speichern/i }).click();
    await until(async () => (await stored(page, 'lists')).length === 2, 5000, 'Liste nicht gespeichert');
    await sleep(500);
    // … danach im zweiten etwas anderes ändern: Beides steht im Speicher
    await second.getByRole('group', { name: 'Tempo' }).getByRole('button', { name: 'Schnell' }).click();
    await until(async () => (await stored(second, 'profile')).settings.tempo === 'fast', 5000, 'Einstellung nicht gespeichert');
    await second.goto(`${BASE}#/listen`);
    await second.locator('#app').getByText('Aus Tab eins').first().waitFor({ timeout: 5000 });
    assert((await stored(second, 'lists')).length === 2, 'Die Liste aus dem ersten Tab ist weg');
    // und zurück: Der erste Tab kennt die Einstellung und schreibt sie nicht zurück
    await page.goto(`${BASE}#/einstellungen`);
    await until(async () => (await page.getByRole('group', { name: 'Tempo' }).getByRole('button', { name: 'Schnell' }).getAttribute('aria-pressed')) === 'true', 5000, 'Der erste Tab zeigt das alte Tempo');
    await ctx.close();
  });

  await check('Zähes Netz oder Serverfehler: Die gespeicherte Fassung öffnet sich trotzdem', async () => {
    const { ctx, page } = await fresh({ serviceWorkers: 'allow' });
    await home(page);
    await offlineReady(page);
    await page.reload();
    await page.waitForSelector(PLAY, { timeout: 60000 });
    // Der Server antwortet auf die Seite gar nicht mehr
    const index = readFileSync(join(DIST, 'index.html'), 'utf8');
    server.hang = true;
    try {
      const t = Date.now();
      await page.reload({ waitUntil: 'commit', timeout: 15000 });
      await page.waitForSelector(PLAY, { timeout: 60000 });
      const sec = (Date.now() - t) / 1000;
      server.hang = false;
      server.fail = true;
      await page.reload({ waitUntil: 'commit', timeout: 15000 });
      await page.waitForSelector(PLAY, { timeout: 60000 });
      assert(index.includes('<div id="app"'), 'Startseite unlesbar');
      return `offen nach ${sec.toFixed(0)} s`;
    } finally {
      server.hang = server.fail = false;
      await ctx.close();
    }
  });
}
