// Startwelt vor der 3D-Welt, Seitenwechsel ohne Lücke und Blockade, reduzierte Bewegung, Ersatz ohne Unschärfe, alle Größen.
import { PHONE, assert, check, cutText, focus, shotSettled, sleep, until, watch } from '../lib.mjs';

const ROUTES = [
  '', '#/lernen', '#/pruefen', '#/statistik', '#/sammlung', '#/karten', '#/mindmaps', '#/mindmaps/neu', '#/erfolge', '#/figuren', '#/schaetze',
  '#/pruefung', '#/muendlich', '#/quiz', '#/fehler', '#/modus', '#/reise', '#/abenteuer', '#/ghost', '#/listen', '#/listen/sample-en-de', '#/hochladen/chemie', '#/einstellungen',
  '#/stadt', '#/reisepass',
];

export default async function ({ browser, BASE }) {
  const problems = [];
  const open = async (options = {}, blocked = []) => {
    const context = await browser.newContext({ ...PHONE, ...options });
    const page = await context.newPage();
    for (const b of blocked) await page.route(b, (r) => r.abort());
    if (!blocked.length) watch(page, problems);
    focus(page);
    return { context, page };
  };

  await check('Startwelt: sofort eine Szene, springt beim Antippen, weicht der 3D-Welt', async () => {
    const { context, page } = await open();
    // Bühne zurückhalten, damit die Startwelt allein zu sehen ist
    let go;
    const held = new Promise((ok) => (go = ok));
    await page.route(/assets\/engine-.*\.js/, async (r) => (await held, r.continue()));
    await page.goto(BASE, { waitUntil: 'commit' });
    await page.locator('#startwelt').waitFor();
    await page.locator('.home').waitFor();
    await sleep(500);
    const s = await page.evaluate(() => {
      const w = document.getElementById('startwelt');
      const r = w.getBoundingClientRect();
      return { full: r.width >= innerWidth && r.height >= innerHeight, shown: getComputedStyle(w).visibility === 'visible' && !w.hidden, images: [...new Set(performance.getEntriesByType('resource').filter((e) => /\/start\//.test(e.name)).map((e) => e.name.split('/').pop()))], busy: document.querySelector('.home .steps, .home [role=status]')?.textContent ?? '' };
    });
    assert(s.full && s.shown, 'Szene fehlt');
    // verschiedene Bilder: page.route schaltet den Zwischenspeicher ab, dann holt sich die CSS-Fläche dasselbe Bild manchmal noch einmal
    assert(s.images.length <= 2, `${s.images.length} Bilder geladen statt höchstens zwei: ${s.images.join(', ')}`);
    await shotSettled(page, 'startwelt');
    go();
    await page.locator('.play-btn:not([disabled])').waitFor({ timeout: 60000 });
    await until(() => page.evaluate(() => { const w = document.getElementById('startwelt'); return w.hidden || getComputedStyle(w).visibility === 'hidden' || getComputedStyle(w).display === 'none'; }), 5000, 'Startwelt bleibt stehen');
    await context.close();
    return `${s.images.length} Bilder`;
  });

  await check('Bühne nicht erreichbar: Hinweis und erneuter Versuch, Lernkarten gehen trotzdem', async () => {
    const { context, page } = await open({}, [/assets\/engine-.*\.js/]);
    await page.goto(BASE);
    const again = page.locator('.play-btn.reload, .home-card .btn-primary').first();
    await again.waitFor({ timeout: 20000 });
    await page.locator('.home .area.tone-karten').click();
    await page.locator('.stapel').first().waitFor();
    await page.goBack();
    await again.waitFor();
    await page.unroute(/assets\/engine-.*\.js/);
    await again.click();
    await page.locator('.play-btn:not([disabled]):not(.reload)').waitFor({ timeout: 60000 });
    await context.close();
  });

  const { context, page } = await open();
  await page.goto(BASE);
  await page.locator('.play-btn:not([disabled])').waitFor({ timeout: 60000 });

  await check('Seitenwechsel: neue Seite sofort da und bedienbar, alte vergeht, kein leeres Bild', async () => {
    const r = await page.evaluate(async () => {
      const out = [];
      const frame = () => new Promise(requestAnimationFrame);
      for (const h of ['#/karten', '#/mindmaps', '#/erfolge', '#/einstellungen', '#/']) {
        const t0 = performance.now();
        location.hash = h;
        let there = 0;
        let empty = 0;
        let ghosts = 0;
        while (performance.now() - t0 < 700) {
          await frame();
          const p = document.querySelector('#app > :is(.screen, .home, .chars)');
          if (!p) empty++;
          else if (!there) {
            there = performance.now() - t0;
            // bedienbar heißt: Ein Tipp in die Mitte landet auf der neuen Seite, nicht auf dem Abbild
            const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
            if (hit?.closest('.abgang')) out.push(`${h}: Abbild fängt Eingaben ab`);
          }
          ghosts = Math.max(ghosts, document.querySelectorAll('.abgang').length);
        }
        // Unter Last dauert ein einziges Bild hier manchmal länger als der ganze Übergang: kurz nachwarten, dann muss es weg sein
        for (let i = 0; i < 20 && document.querySelector('.abgang'); i++) await new Promise((ok) => setTimeout(ok, 100));
        const left = document.querySelectorAll('.abgang').length;
        if (empty) out.push(`${h}: ${empty} leere Bilder`);
        if (ghosts > 1) out.push(`${h}: ${ghosts} Abbilder zugleich`);
        if (left) out.push(`${h}: Abbild bleibt liegen`);
      }
      return out;
    });
    assert(!r.length, r.join('; '));
  });

  await check('Hektisches Tippen und Zurück mitten im Übergang: am Ende genau eine Seite', async () => {
    for (let k = 0; k < 3; k++) {
      await page.evaluate(() => {
        const tile = document.querySelector('.home .area.tone-karten');
        tile?.click();
        tile?.click();
        tile?.click();
      });
      await page.goBack();
      await until(async () => (await page.locator('.home').count()) >= 1, 3000, 'nicht zurück auf der Startseite');
    }
    await sleep(700);
    const r = await page.evaluate(() => ({ pages: document.querySelectorAll('#app > :is(.screen, .home, .chars)').length, ghosts: document.querySelectorAll('.abgang').length, hash: location.hash }));
    assert(r.pages === 1 && r.ghosts === 0, JSON.stringify(r));
    assert(/^(#\/?)?$/.test(r.hash), `falsche Seite: ${r.hash}`);
  });

  await check('Zurück führt an dieselbe Stelle, die Pfeiltaste des Browsers auch', async () => {
    await page.goto(`${BASE}#/erfolge`);
    await page.locator('.screen').waitFor();
    await sleep(600);
    await page.evaluate(() => (document.querySelector('.screen').scrollTop = 900));
    await sleep(200);
    const was = await page.evaluate(() => document.querySelector('#app .screen').scrollTop);
    await page.evaluate(() => (location.hash = '#/einstellungen'));
    await sleep(500);
    await page.goBack();
    await sleep(500);
    const now = await page.evaluate(() => document.querySelector('#app .screen').scrollTop);
    assert(was > 300 && Math.abs(now - was) < 30, `${was} → ${now}`);
  });

  await check('Lauf beginnt mit Doppeltipp genau einmal, Pause, weiter, Ende, Auswertung', async () => {
    await page.goto(BASE);
    await page.locator('.play-btn:not([disabled])').waitFor({ timeout: 60000 });
    await page.evaluate(() => {
      window.__runs = 0;
      const e = window.__engine;
      const begin = e.startRun.bind(e);
      e.startRun = (o) => (window.__runs++, begin(o));
      const b = document.querySelector('.play-btn');
      b.click();
      b.click();
    });
    await until(() => page.evaluate(() => window.__engine.mode === 'run'), 20000, 'kein Lauf');
    await sleep(600);
    assert((await page.evaluate(() => window.__runs)) === 1, 'Lauf startet mehrfach');
    await page.evaluate(() => window.__engine.pause());
    await page.getByRole('button', { name: 'Weiter' }).first().click();
    await until(() => page.evaluate(() => window.__engine.mode === 'run'), 8000, 'läuft nicht weiter');
    await page.evaluate(() => window.__engine.pause());
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.locator('.summary-sheet').waitFor();
    const start = page.locator('.summary-sheet').getByRole('button', { name: /Startseite|Start$|Menü|Fertig/ }).first();
    await start.click();
    await page.locator('#app > .home').waitFor();
    await sleep(500);
    assert((await page.locator('.summary-sheet, .abgang').count()) === 0, 'Auswertung bleibt liegen');
  });
  await context.close();

  await check('Reduzierte Bewegung: Wechsel ohne Abbild und ohne Bewegung', async () => {
    const { context, page } = await open({ reducedMotion: 'reduce' });
    await page.goto(`${BASE}#/karten`);
    await page.locator('.stapel').first().waitFor();
    const r = await page.evaluate(async () => {
      let ghosts = 0;
      let moving = 0;
      for (const h of ['#/mindmaps', '#/erfolge', '#/karten']) {
        location.hash = h;
        for (let i = 0; i < 12; i++) {
          await new Promise(requestAnimationFrame);
          ghosts += document.querySelectorAll('.abgang').length;
          const p = document.querySelector('#app > .screen');
          if (p && !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(p).transform)) moving++;
        }
      }
      return { ghosts, moving };
    });
    assert(!r.ghosts && !r.moving, JSON.stringify(r));
    await context.close();
  });

  await check('Ohne Unschärfe im Browser: Flächen werden dicht, alles bleibt lesbar', async () => {
    const { context, page } = await open();
    // Browser ohne backdrop-filter
    await page.addInitScript(() => {
      const real = CSS.supports.bind(CSS);
      CSS.supports = (...a) => (/backdrop-filter/.test(a.join(' ')) ? false : real(...a));
    });
    await page.goto(`${BASE}#/karten`);
    await page.locator('.stapel').first().waitFor();
    await sleep(400);
    const r = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      const nav = getComputedStyle(document.querySelector('.nav'), '::before');
      return { glas: document.documentElement.dataset.glas, blur: nav.backdropFilter || nav.webkitBackdropFilter || 'none', text: css.getPropertyValue('--text') };
    });
    assert(r.glas === 'leicht', `Stufe ${r.glas}`);
    assert(r.blur === 'none', `Leiste unscharf: ${r.blur}`);
    await shotSettled(page, 'ohne-unschaerfe');
    await context.close();
  });

  await check('Alle Seiten auf Handy, Tablet und Computer: nichts abgeschnitten, nichts zu breit, Tippflächen groß genug', async () => {
    const SIZES = [[320, 568], [390, 844], [844, 390], [820, 1180], [1280, 800]];
    const bad = [];
    const sweep = async (scheme, routes) => {
      const { context, page } = await open({ colorScheme: scheme });
      await page.goto(BASE);
      await page.locator('.home').waitFor();
      for (const route of routes) {
        await page.evaluate((h) => (location.hash = h || '#/'), route);
        await sleep(450);
        for (const [width, height] of SIZES) {
          await page.setViewportSize({ width, height });
          await sleep(120);
          const { cut, wide } = await cutText(page, '#app');
          if (cut.length || wide > 0) bad.push(`${route || 'Start'} ${width}×${height} ${scheme}: ${cut.slice(0, 2).join(' | ') || `${wide} px zu breit`}`);
          const small = await page.evaluate(() =>
            [...document.querySelectorAll('#app button, #app a[href], #app [role=button]')]
              .filter((b) => b.offsetParent && !b.disabled)
              .map((b) => {
                // unsichtbar vergrößerte Tippfläche zählt mit
                const r = b.getBoundingClientRect();
                const more = getComputedStyle(b, '::before').content !== 'none' ? -2 * parseFloat(getComputedStyle(b, '::before').top || 0) : 0;
                return { r: { width: r.width, height: r.height + Math.max(0, more || 0) }, t: (b.getAttribute('aria-label') ?? b.textContent).trim().slice(0, 30) };
              })
              // Tagesbalken der Statistik sind schmal, aber hoch und ohne Lücke dazwischen
              .filter(({ r }) => r.width && (r.height < 36 || (r.width < 36 && r.height < 100)))
              .map(({ r, t }) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`),
          );
          if (small.length) bad.push(`${route || 'Start'} ${width}×${height}: zu klein ${small.slice(0, 3).join(', ')}`);
        }
      }
      await context.close();
    };
    const half = Math.ceil(ROUTES.length / 2);
    await Promise.all(['light', 'dark'].flatMap((c) => [sweep(c, ROUTES.slice(0, half)), sweep(c, ROUTES.slice(half))]));
    assert(!bad.length, `${bad.length}: ${[...new Set(bad)].slice(0, 12).join(' ;; ')}`);
    return `${ROUTES.length} Seiten × ${SIZES.length} Größen × hell/dunkel`;
  });

  await check('Nachgeladene Seiten: Steht eine da, verschwindet sie nicht noch einmal hinter dem Ladebild', async () => {
    for (const [hash, part] of [['#/reisepass', '.pass-cover'], ['#/pruefung', '.start-bar']]) {
      const { context, page } = await open();
      await page.addInitScript((part) => {
        // Der ungünstigste Augenblick: Die Uhr des Ladebilds (300 ms) wird fällig, wenn die Seite gerade gezeichnet ist
        const due = new Map();
        const [set, clear] = [window.setTimeout.bind(window), window.clearTimeout.bind(window)];
        let id = 1e9;
        window.setTimeout = (f, ms, ...a) => (ms === 300 ? (due.set(++id, f), id) : set(f, ms, ...a));
        window.clearTimeout = (id) => (due.delete(id), clear(id));
        window.__steps = [];
        new MutationObserver(() => {
          const there = !!document.querySelector(`#app ${part}`);
          if (there === (window.__steps.at(-1) === 'da')) return;
          window.__steps.push(there ? 'da' : 'weg');
          if (window.__steps.length > 1) return;
          window.__due = due.size;
          for (const [id, f] of [...due]) (due.delete(id), f());
        }).observe(document, { childList: true, subtree: true });
      }, part);
      await page.goto(`${BASE}?grafik=low${hash}`);
      await page.waitForFunction(() => window.__steps.length, null, { timeout: 60000 });
      await sleep(1500);
      const [steps, due] = await page.evaluate(() => [window.__steps.join(', '), window.__due]);
      assert(due > 0, `${hash}: Uhr des Ladebilds nicht gefunden`);
      assert(steps === 'da', `${hash}: ${steps}`);
      await context.close();
    }
  });

  await check('Keine Fehler im Browser', async () => {
    assert(!problems.length, problems.slice(0, 5).join('\n      '));
  });
}
