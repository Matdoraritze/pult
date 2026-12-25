// Alle Fächer und Spielmodi, bedient über die Oberfläche und bis zum Ende gespielt. Der Lauf selbst wird Bild für Bild
// ohne Zeichnen gerechnet – so dauert eine Runde Sekunden statt Minuten.
import { PHONE, assert, check, focus, shotSettled, sleep, stored, until, watch } from '../lib.mjs';

/** Seite, die sich bis zum Ende einer Runde durchspielen lässt. */
function player(page, BASE) {
  const running = async () => {
    await until(async () => (await page.evaluate(() => window.__engine?.debugInfo().mode)) === 'run', 60000, 'Spiel läuft nicht');
    await page.evaluate(() => {
      const e = window.__engine;
      e.setActive(false);
      window.__draw(false);
    });
  };
  /**
   * Spielt weiter. until: 'ende' oder Name eines Ereignisses · pilot: 'correct' | 'wrong' | 'alternate'
   * Zwischendurch kommt die Oberfläche zum Zug, wie im echten Spiel.
   */
  const run = (pilot, goal = 'ende', max = 600) =>
    page.evaluate(
      async ([pilot, goal, max]) => {
        const e = window.__engine;
        const seen = (window.__seen = {});
        if (!e.__heard) {
          const handle = e.handle.bind(e);
          e.handle = (events) => {
            for (const x of events) window.__seen[x.type] = (window.__seen[x.type] ?? 0) + 1;
            handle(events);
          };
          e.__heard = true;
        }
        e.autopilot = pilot;
        const texts = new Set();
        for (let i = 0; i < max * 60; i++) {
          if (goal === 'ende' ? e.mode !== 'run' : seen[goal]) return { t: i / 60, seen, texts: [...texts], lives: e.sim.lives, correct: e.sim.correct, wrong: e.sim.wrong };
          e.frame(1 / 60);
          if (i % 30 === 0) {
            await new Promise((ok) => setTimeout(ok));
            const r = document.querySelector('.q-result')?.textContent;
            if (r) texts.add(r);
          }
        }
        throw new Error(`nach ${max} s Spielzeit kein „${goal}“ (${JSON.stringify(seen)})`);
      },
      [pilot, goal, max],
    );
  /** Nach der Auswertung: Bühne wieder normal laufen lassen */
  const rest = () =>
    page.evaluate(() => {
      window.__draw(true);
      window.__engine.autopilot = null;
      window.__engine.setActive(true);
    });
  const pick = async (mode, option) => {
    await page.goto(`${BASE}#/modus`);
    await page.getByRole('radio', { name: new RegExp(`^${mode}`) }).click();
    if (option) await page.locator('.mode-body').getByRole('button', { name: option, exact: true }).click();
  };
  const start = () => page.locator('.play-btn:not([disabled])').click({ timeout: 60000 });
  const done = async () => {
    await page.locator('.summary-sheet').getByRole('button', { name: /^(Fertig|Zur Karte)$/ }).click();
    await rest();
  };
  return { running, run, rest, pick, start, done };
}

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const p = player(page, BASE);
  const sheet = page.locator('.summary-sheet .summary');
  const summary = async () => {
    await sheet.waitFor({ timeout: 8000 });
    return (await sheet.textContent()).replace(/\s+/g, ' ');
  };

  await page.goto(`${BASE}?grafik=low&seed=3`);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });

  await check('Fächer: Mathe, Chemie, Bio, Geografie – Thema wählen, spielen, eigene Fragen', async () => {
    const notes = [];
    for (const [id, name, topic] of [
      ['mathe', 'Mathematik', 'Prozentrechnung'],
      ['chemie', 'Chemie', null],
      ['bio', 'Biologie', null],
      ['geo', 'Geografie', null],
    ]) {
      await page.goto(`${BASE}#/lernen/${id}`);
      const topics = page.locator('.topic-row');
      await topics.first().waitFor({ timeout: 5000 });
      const row = topic ? topics.filter({ hasText: topic }).first() : topics.first();
      const label = (await row.locator('.row-title').textContent()).trim();
      await row.click();
      assert((await row.getAttribute('aria-pressed')) === 'true', `${name}: „${label}“ lässt sich nicht wählen`);
      await p.start();
      await p.running();
      const r = await p.run('correct', 'answer');
      const card = await page.evaluate(() => {
        const q = window.__engine.sim.opts.quiz;
        const a = Array.from({ length: 12 }, () => q.next()).filter(Boolean);
        return a.map((x) => ({ prompt: x.prompt, answers: x.answers, right: x.answers[x.correctIndex] }));
      });
      assert(r.correct === 1, `${name}: Antwort nicht gezählt`);
      assert(card.length === 12, `${name}: nur ${card.length} Fragen`);
      for (const c of card) assert(c.prompt && c.answers.length === 3 && new Set(c.answers).size === 3 && c.right, `${name}: ${JSON.stringify(c)}`);
      assert(new Set(card.map((c) => c.prompt)).size >= 6, `${name}: Fragen wiederholen sich`);
      await page.evaluate(() => window.__engine.pause());
      await page.getByRole('button', { name: 'Runde beenden' }).click();
      const text = await summary();
      assert(text.includes('richtig') || /Richtig/.test(text), `${name}: Auswertung unvollständig`);
      await p.done();
      notes.push(`${name}/${label}`);
    }
    return notes.join(', ');
  });

  await check('Überlegungsphase: sieben Sekunden Stillstand, Tippen läuft sofort weiter', async () => {
    await p.pick('Freier Lauf');
    await p.start();
    await p.running();
    await p.run('correct', 'hold');
    const r = await page.evaluate(() => {
      const e = window.__engine;
      const { sim } = e;
      e.autopilot = null;
      const P0 = sim.P;
      const left0 = sim.hold.left;
      for (let i = 0; i < 60; i++) e.frame(1 / 60);
      const still = sim.P - P0;
      const left1 = sim.hold.left;
      // Spurwechsel zählt noch nicht als Antwort
      sim.input(sim.runner.lane > 0 ? 'left' : 'right');
      for (let i = 0; i < 30; i++) e.frame(1 / 60);
      const held = !!sim.hold;
      let t = 1.5;
      while (sim.hold && t < 12) {
        e.frame(1 / 60);
        t += 1 / 60;
      }
      return { left0, left1, still, held, t, answered: sim.correct + sim.wrong };
    });
    assert(r.left0 > 6.8 && r.left0 <= 7, `Bedenkzeit ${r.left0.toFixed(1)} s`);
    assert(r.still < 0.05, `Figur läuft ${r.still.toFixed(2)} m weiter`);
    assert(r.held, 'Spurwechsel beendet die Bedenkzeit');
    assert(r.t > 6.7 && r.t < 7.4, `läuft nach ${r.t.toFixed(1)} s weiter`);
    await p.run('correct', 'answer');
    const a = await p.run('correct', 'hold');
    await sleep(50);
    const tapped = await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = null;
      for (let i = 0; i < 40; i++) e.frame(1 / 60);
      e.tap();
      e.frame(1 / 60);
      return !e.sim.hold;
    });
    assert(tapped, 'Tippen beendet die Bedenkzeit nicht');
    assert(a.lives === 3, 'Leben verloren');
    await page.evaluate(() => window.__engine.pause());
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await p.done();
    return `Stillstand, danach von selbst weiter nach ${r.t.toFixed(1)} s`;
  });

  await check('Zeitrennen: endet nach Ablauf, Bestwert bleibt gespeichert', async () => {
    await p.pick('Zeitrennen', '60 s');
    await p.start();
    await p.running();
    await page.locator('.hud-time').waitFor({ timeout: 5000 });
    const r = await p.run('correct');
    assert(r.correct >= 3, `nur ${r.correct} Antworten`);
    const text = await summary();
    await shotSettled(page, '30-zeitrennen');
    await p.done();
    await page.goto(`${BASE}#/modus`);
    const best = await page.locator('.mode-body').textContent();
    assert(best.includes(`${r.correct} richtig in 60 s`), `Bestwert: ${best}`);
    assert(text.length > 40, 'Auswertung leer');
    return `${r.correct} richtig`;
  });

  await check('Boss-Kampf: Lebensbalken sinkt, Wächter wird besiegt; falsche Antworten kosten Herzen', async () => {
    await p.pick('Boss-Kampf');
    await p.start();
    await p.running();
    await page.locator('.boss-bar').waitFor({ timeout: 8000 });
    const hit = await p.run('correct', 'boss-hit');
    assert(hit.correct >= 1, 'kein Treffer');
    const r = await p.run('correct');
    assert(r.seen['boss-down'], 'Wächter fällt nicht');
    const won = await summary();
    assert(/ist besiegt/.test(won), won.slice(0, 80));
    await shotSettled(page, '31-boss');
    await page.getByRole('button', { name: 'Nochmal' }).click();
    await p.rest();
    await p.running();
    const l = await p.run('wrong');
    assert(l.lives <= 0 && l.wrong >= 3, `verloren mit ${l.lives} Leben nach ${l.wrong} Fehlern`);
    assert(/steht noch/.test(await summary()), 'Niederlage nicht erkannt');
    await p.done();
    return `${r.correct} Treffer zum Sieg, Niederlage nach ${l.wrong} Fehlern`;
  });

  await check('Schatzsuche: Schlüssel, fünf Truhen, Fund in der Sammlung', async () => {
    await p.pick('Schatzsuche');
    await p.start();
    await p.running();
    // Der Testpilot sammelt keine Schlüssel: sie liegen auf seinem Weg
    await page.evaluate(() => {
      const e = window.__engine;
      const step = e.sim.step.bind(e.sim);
      e.sim.step = (dt) => {
        for (const k of e.sim.spawner.keys) if (!k.taken && k.s - e.sim.P < 1.2 && k.s > e.sim.P) Object.assign(k, { lane: e.sim.runner.lane, y: e.sim.runner.y + 0.9 });
        step(dt);
      };
    });
    const r = await p.run('correct');
    assert(r.seen.key >= 5 && r.seen['chest-open'] === 5, `${r.seen.key} Schlüssel, ${r.seen['chest-open']} Truhen`);
    await summary();
    await shotSettled(page, '32-schatzsuche');
    await p.done();
    await page.goto(`${BASE}#/schaetze`);
    const found = await page.locator('.treasure:not(.locked)').count();
    assert(found >= 1, 'keine Schätze in der Sammlung');
    await shotSettled(page, '33-schaetze');
    return `${found} verschiedene Schätze`;
  });

  await check('Prüfung: unterwegs keine Lösung, am Ende Note, Themen und Fehler zum Üben', async () => {
    await p.pick('Test', 'Kurz');
    await p.start();
    await p.running();
    const r = await p.run('alternate');
    assert(!r.texts.some((t) => /Richtig|Nicht ganz/.test(t)), `Lösung unterwegs verraten: ${r.texts.join(' | ')}`);
    const text = await summary();
    assert((await page.locator('.summary.exam .grade').count()) === 1, 'keine Note');
    // Auch beim Test steht der neue Stand des Geldbeutels da
    const { coins } = await stored(page, 'profile');
    const purse = await page.getByRole('group', { name: /^Geldbeutel/ }).getAttribute('aria-label');
    assert(purse.replace(/\./g, '').includes(`${coins} Münzen`), `${purse}, gespeichert ${coins}`);
    assert(/4 von 8 richtig/.test(text), `Ergebnis: ${text.slice(0, 120)}`);
    assert((await page.locator('.exam-topics .row').count()) >= 1, 'keine Themen');
    assert((await page.locator('.summary.exam .answer-list li').count()) === 4, 'Fehlerliste unvollständig');
    await shotSettled(page, '34-pruefung');
    // Fehler gleich üben: jede Frage, bis sie sitzt
    await page.locator('.practice-btn').filter({ hasText: 'Fehler üben' }).click();
    await p.rest();
    await p.running();
    const u = await p.run('correct');
    assert(u.correct === 4, `${u.correct} statt 4 geübt`);
    await summary();
    await p.done();
    await page.goto(`${BASE}#/statistik`);
    await page.getByText(/^Prüfungen und Tests$/).first().waitFor({ timeout: 5000 });
    await shotSettled(page, '35-fortschritt');
    return '4 von 8, danach 4 Fehler geübt';
  });

  await check('Abenteuer: Etappe schaffen, Sterne, nächste Etappe offen – auch nach Neuladen', async () => {
    await page.goto(`${BASE}#/abenteuer`);
    const stages = page.locator('.chapter button[aria-label*="gesperrt"], .chapter button[aria-label*="offen"], .chapter button[aria-label*="Sterne"]');
    const open = () => page.locator('.chapter button[aria-label*="offen"]').count();
    await stages.first().waitFor({ timeout: 5000 });
    assert((await open()) === 1, `${await open()} offene Etappen am Anfang`);
    await stages.first().click();
    await page.locator('.sheet').getByRole('button', { name: 'Etappe starten' }).click();
    await p.running();
    const r = await p.run('correct');
    const text = await summary();
    assert(/Etappe geschafft/.test(text), text.slice(0, 80));
    await shotSettled(page, '36-etappe');
    await p.done();
    await sleep(500);
    await page.reload();
    await page.goto(`${BASE}#/abenteuer`);
    await stages.first().waitFor({ timeout: 15000 });
    assert(/3 Sterne/.test(await stages.first().getAttribute('aria-label')), `erste Etappe: ${await stages.first().getAttribute('aria-label')}`);
    assert((await open()) === 1 && /offen/.test(await stages.nth(1).getAttribute('aria-label')), 'zweite Etappe bleibt zu');
    await shotSettled(page, '37-abenteuer');
    return `drei Sterne mit ${r.correct} Antworten`;
  });

  await check('Duell am selben Gerät: gleiche Fragen, Vergleich am Ende', async () => {
    await page.goto(`${BASE}#/duell`);
    await page.getByLabel('Name der ersten Person').fill('Mia');
    await page.getByLabel('Name der zweiten Person').fill('Tom');
    await p.start();
    await p.running();
    const first = await page.evaluate(() => window.__engine.sim.opts.seed);
    await p.run('correct');
    await page.getByRole('heading', { name: 'Tom ist dran' }).waitFor({ timeout: 8000 });
    assert(!/\d+\/10/.test(await page.locator('.duel-hero').textContent()), 'Ergebnis der ersten Person verraten');
    await p.rest();
    await p.start();
    await p.running();
    assert((await page.evaluate(() => window.__engine.sim.opts.seed)) === first, 'andere Strecke');
    await p.run('alternate');
    await page.locator('.duel-result').waitFor({ timeout: 8000 });
    assert(/Mia gewinnt/.test(await page.locator('.duel-verdict').textContent()), 'falscher Sieger');
    await shotSettled(page, '38-duell');
    await p.rest();
  });

  await check('Duell über einen Link: andere Person, anderer Browser, dieselben Fragen', async () => {
    await page.goto(`${BASE}#/`);
    await page.goto(`${BASE}#/duell`);
    const fresh = page.getByRole('button', { name: 'Neues Duell' });
    if (await fresh.count()) await fresh.click();
    await page.getByText('Über einen Link').click();
    await page.getByLabel('Dein Name').fill('Mia');
    await p.start();
    await p.running();
    const asked = await page.evaluate(() => window.__engine.sim.opts.seed);
    await p.run('alternate');
    await page.getByText('Jetzt fordere jemanden heraus').waitFor({ timeout: 8000 });
    // Teilen und Zwischenablage gibt es hier nicht: Dann steht der Link zum Kopieren da
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('nicht erlaubt')) }, configurable: true });
    });
    await page.getByRole('button', { name: 'Link teilen' }).click();
    const url = await page.getByLabel('Link zum Kopieren').inputValue();
    assert(url.startsWith(BASE) && url.includes('#/duell/'), `Link ${url.slice(0, 80)}`);
    await p.rest();
    await page.evaluate(() => window.__engine.setActive(false));

    const other = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
    const tom = await other.newPage();
    focus(tom);
    watch(tom, problems);
    const q = player(tom, BASE);
    await tom.goto(url);
    await tom.getByRole('heading', { name: 'Mia fordert dich heraus' }).waitFor({ timeout: 60000 });
    await tom.getByLabel('Dein Name').fill('Tom');
    await q.start();
    await q.running();
    assert((await tom.evaluate(() => window.__engine.sim.opts.seed)) === asked, 'andere Strecke');
    await q.run('correct');
    await tom.locator('.duel-result').waitFor({ timeout: 8000 });
    assert(/Tom gewinnt/.test(await tom.locator('.duel-verdict').textContent()), await tom.locator('.duel-verdict').textContent());
    await shotSettled(tom, '39-duell-link');
    await other.close();
    focus(page);
    return `Link mit ${url.length} Zeichen`;
  });

  await check('Welt wechseln: Tempelstadt freigespielt, der Lauf findet dort statt', async () => {
    const unlocked = await page.evaluate(() => new Promise((ok) => {
      const r = indexedDB.open('vocab-runner');
      r.onsuccess = () => (r.result.transaction('kv').objectStore('kv').get('profile').onsuccess = (ev) => ok(ev.target.result.worlds));
    }));
    await page.goto(`${BASE}#/modus`);
    const card = page.locator('.world-card', { hasText: 'Tempelstadt' });
    await card.waitFor({ timeout: 5000 });
    if (!unlocked.includes('tempel')) return 'noch gesperrt';
    await card.click();
    await p.pick('Freier Lauf');
    await p.start();
    await p.running();
    await p.run('correct', 'answer');
    const zones = await page.evaluate(() => [...new Set(window.__engine.world.chunks.map((c) => c.zone))]);
    assert(zones.every((z) => ['hof', 'schlucht', 'hoehle', 'garten', 'pfad'].includes(z)), `Zonen: ${zones}`);
    await page.evaluate(() => window.__engine.pause());
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await p.done();
    return zones.join(', ');
  });

  await check('Weltwechsel bei langsamem Netz: Das Bild bleibt stehen, bis die neue Welt da ist', async () => {
    const page = await (await browser.newContext({ ...PHONE, serviceWorkers: 'block' })).newPage();
    watch(page, problems);
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    let waiting = 0;
    await page.route('**/*.webp', async (route) => {
      waiting++;
      await sleep(2500);
      waiting--;
      await route.continue();
    });
    await page.evaluate(() => {
      const e = window.__engine;
      window.__trip = e.travel('tempel').then((ok) => ok && e.place);
      // Bei jedem Bild nachsehen: Steht immer etwas da – die Zeichenfläche oder die Kopie des letzten Bilds?
      const canvas = e.renderer.domElement;
      const seen = (window.__seen = { empty: 0, copies: 0, colours: 0 });
      const look = () => {
        const still = document.querySelector('.still:not(.out)');
        if (still && !seen.copies++) {
          const px = still.getContext('2d').getImageData(0, 0, still.width, still.height).data;
          const set = new Set();
          for (let k = 0; k < px.length; k += 404) set.add(((px[k] >> 3) << 10) | ((px[k + 1] >> 3) << 5) | (px[k + 2] >> 3));
          seen.colours = set.size;
        }
        if (Number(getComputedStyle(canvas).opacity) < 1 || (e.moving && !still)) seen.empty++;
        if (e.moving || e.place === 'stadt') requestAnimationFrame(look);
      };
      look();
    });
    await until(async () => waiting > 5, 5000, 'lädt nichts');
    await sleep(900);
    const shown = await page.evaluate(() => ({ place: window.__engine.place, clear: Number(getComputedStyle(window.__engine.renderer.domElement).opacity) }));
    assert(waiting > 5 && shown.place === 'stadt' && shown.clear === 1, `während des Ladens: ${JSON.stringify(shown)}, ${waiting} Bilder unterwegs`);
    assert((await page.evaluate(() => window.__trip)) === 'tempel', 'nicht angekommen');
    const seen = await page.evaluate(() => window.__seen);
    assert(seen.empty === 0 && seen.copies > 0 && seen.colours > 200, `beim Umbau: ${JSON.stringify(seen)}`);
    await until(async () => !(await page.locator('.still').count()), 5000, 'Kopie bleibt liegen');
    // Bilder nicht erreichbar: Die bisherige Welt läuft weiter
    await page.unroute('**/*.webp');
    await page.route('**/*.webp', (route) => route.abort());
    const back = await page.evaluate(() => {
      const before = window.fetch;
      window.fetch = () => Promise.reject(new TypeError('kein Netz'));
      return window.__engine.travel('stadt').then((ok) => ((window.fetch = before), { ok, place: window.__engine.place }));
    });
    assert(back.ok === false && back.place === 'tempel', `ohne Netz: ${JSON.stringify(back)}`);
    await page.context().close();
  });

  await check('Spielmodi: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await phone.close();
}
