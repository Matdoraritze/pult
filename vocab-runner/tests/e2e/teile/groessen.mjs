// Bildschirmgrößen vom kleinen Handy bis zum Computer, hoch und quer.
import { PHONE, assert, check, cutText, focus, info, leave, readable, shot, shotSettled, sleep, steadyWords, thinkTime, until, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const sizes = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await sizes.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);

  /** Größe ändern wie beim Drehen des Handys und warten, bis Oberfläche und Bühne sie übernommen haben. */
  async function resizeTo(w, h) {
    await page.setViewportSize({ width: w, height: h });
    await until(() => page.evaluate(([w, h]) => innerWidth === w && innerHeight === h && window.__engine.container.clientWidth === w, [w, h]), 5000, `Größe ${w}×${h} nicht übernommen`);
    await sleep(150);
  }

  await check('Start und Figurenauswahl: Figur ganz im freien Teil, alles bedienbar', async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    const tested = [];
    for (const [route, panel, buttons] of [
      // Die Startseite geht unter der Karte weiter: Fest im Bild sind Kopfzeile, Karte und Hauptnavigation
      ['#/', '.home-card', '.home-top button, .home-card button, .dock button'],
      ['#/figuren', '.chars-panel', '.chars-top button, .chars-preview button, .chars-panel > .btn'],
    ]) {
      await page.goto(BASE + route);
      await page.waitForSelector(panel, { timeout: 10000 });
      await until(() => page.evaluate(() => !!window.__engine && window.__engine.mode === 'attract'), 30000, 'Bühne nicht bereit');
      for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 720]]) {
        await resizeTo(w, h);
        const r = await page.evaluate(
          ([panel, buttons]) => {
            const e = window.__engine;
            e.setActive(false);
            window.__draw(false);
            const V = e.rig.cam.position.constructor;
            const at = (y) => {
              const c = e.rig.cam;
              c.updateMatrixWorld(true);
              const v = new V(e.sim.runner.x, y, -(e.offset + e.sim.P)).project(c);
              return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
            };
            const p = document.querySelector(panel).getBoundingClientRect();
            const wide = innerWidth / innerHeight >= 1.25;
            const free = wide ? { l: p.right, r: innerWidth, t: 0, b: innerHeight } : { l: 0, r: innerWidth, t: 0, b: p.top };
            const out = { head: 1e9, foot: -1e9, jumpHead: 1e9, left: 1e9, right: -1e9, small: 1e9 };
            for (let i = 0; i < 60 * 20; i++) {
              if (i % 300 === 200) e.preview('jump');
              e.frame(1 / 60);
              if (i < 150) continue; // Kamera kommt an
              const { y, airborne } = e.sim.runner;
              const [x, head] = at(y + 1.78);
              const [, foot] = at(y);
              out.jumpHead = Math.min(out.jumpHead, head);
              out.left = Math.min(out.left, x);
              out.right = Math.max(out.right, x);
              // im Sprung und kurz danach holt die Kamera erst auf
              if (airborne || e.sim.runner.groundTime < 0.3) continue;
              out.head = Math.min(out.head, head);
              out.foot = Math.max(out.foot, foot);
              out.small = Math.min(out.small, foot - head);
            }
            window.__draw(true);
            e.setActive(true);
            const outside = [...document.querySelectorAll(buttons)].filter((b) => {
              const q = b.getBoundingClientRect();
              return q.width > 0 && (q.left < 0 || q.right > innerWidth + 0.5 || q.top < 0 || q.bottom > innerHeight + 0.5);
            });
            return { ...out, free, outside: outside.map((b) => b.textContent.trim() || b.getAttribute('aria-label')) };
          },
          [panel, buttons],
        );
        const at = `${route} bei ${w}×${h}`;
        assert(r.head >= r.free.t && r.foot <= r.free.b, `${at}: Figur ${Math.round(r.head)}–${Math.round(r.foot)}, frei bis ${Math.round(r.free.b)}`);
        assert(r.left > r.free.l + 30 && r.right < r.free.r - 30, `${at}: Figur bei x ${Math.round(r.left)}–${Math.round(r.right)}`);
        assert(r.jumpHead >= 0, `${at}: Kopf beim Sprung ${Math.round(-r.jumpHead)} px über dem Bildrand`);
        assert(r.small > h * 0.2, `${at}: Figur nur ${Math.round(r.small)} px hoch`);
        assert(!r.outside.length, `${at}: nicht ganz im Bild: ${r.outside.join(', ')}`);
        if (route === '#/') {
          // Alles Weitere erreicht man durch Blättern, ganz und nicht hinter der Hauptnavigation
          const hidden = await page.evaluate(() => {
            const out = [];
            const dock = document.querySelector('.dock').getBoundingClientRect();
            for (const b of document.querySelectorAll('.home-page button')) {
              b.scrollIntoView({ block: 'center' });
              const q = b.getBoundingClientRect();
              const x = (q.left + q.right) / 2;
              const over = q.left < dock.right && q.right > dock.left && q.top < dock.bottom && q.bottom > dock.top;
              if (q.left < -0.5 || q.right > innerWidth + 0.5 || q.top < 0 || q.bottom > innerHeight || over || !b.contains(document.elementFromPoint(x, (q.top + q.bottom) / 2))) out.push(b.getAttribute('aria-label') || b.textContent.trim());
            }
            document.querySelector('.home').scrollTo(0, 0);
            return out;
          });
          assert(!hidden.length, `${at}: nicht erreichbar: ${hidden.join(', ')}`);
        }
        if (w === 844) await shotSettled(page, route === '#/' ? '21-start-quer' : '22-figuren-quer');
        if (route === '#/') tested.push(`${w}×${h}`);
      }
    }
    return tested.join(', ');
  });

  await check('Menüs: kein Text abgeschnitten, keine Seite zu breit', async () => {
    const pages = ['#/', '#/listen', '#/listen/sample-en-de', '#/scan/sample-en-de', '#/statistik', '#/einstellungen', '#/figuren', '#/erfolge', '#/modus', '#/abenteuer', '#/duell', '#/schaetze', '#/lernen', '#/lernen/mathe', '#/lernen/geschichte', '#/lernen/chemie', '#/hochladen/geschichte', '#/ghost', '#/reise', '#/sammlung', '#/pruefen', '#/pruefung', '#/muendlich', '#/quiz', '#/fehler', '#/stadt', '#/reisepass'];
    for (const [w, h] of [[320, 568], [375, 667], [844, 390]]) {
      for (const route of pages) {
        await page.goto(BASE + route);
        await resizeTo(w, h);
        const r = await cutText(page);
        assert(!r.cut.length, `${w}×${h} ${route}: ${r.cut.join(', ')}`);
        assert(r.wide <= 0, `${w}×${h} ${route}: ${r.wide} px zu breit`);
      }
    }
    // Startseite in jedem Spielmodus und mit jedem Fach
    await resizeTo(320, 568);
    const modes = page.getByRole('radio');
    await page.goto(`${BASE}#/modus`);
    await modes.first().waitFor({ timeout: 5000 });
    for (let i = (await modes.count()) - 1; i >= 0; i--) {
      await page.goto(`${BASE}#/modus`);
      await modes.nth(i).click();
      await page.goto(`${BASE}#/`);
      await page.locator('.choice-row').first().waitFor({ timeout: 5000 });
      const cut = await page.$$eval('.choice-row span', (l) => l.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline').map((el) => el.textContent));
      assert(!cut.length, `Startseite abgeschnitten: ${cut.join(', ')}`);
    }
    await page.goto(`${BASE}#/lernen/vokabeln`); // Die Seiten der Fächer haben die Auswahl verändert
    await page.locator('.subject-page').getByText('Englisch – Starter').waitFor({ timeout: 5000 });
    return `${pages.length} Seiten in drei Größen, Startseite in sieben Spielmodi`;
  });

  await check('Handy im Querformat, ohne Überlegungszeit: Antworttafeln frei und früh lesbar', async () => {
    await resizeTo(844, 390);
    await thinkTime(page, BASE, 'Aus');
    await page.click('.play-btn:not([disabled])');
    await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');
    await steadyWords(page);
    const r = await page.evaluate(async () => {
      const e = window.__engine;
      e.setActive(false);
      e.autopilot = 'correct';
      e.cb.onFirstAction?.();
      window.__draw(false);
      const cam = e.rig.cam;
      const V = cam.position.constructor;
      const seen = new Map();
      let worst = 0;
      let frames = 0;
      for (let i = 0; i < 60 * 80; i++) {
        e.sim.spawner.obstacles.length = 0;
        e.sim.spawner.powerups.length = 0; // ohne Turbo: gemessen wird das normale Tempo
        e.frame(1 / 60);
        const g = e.sim.plan.gates.find((x) => x.state === 'asked');
        if (!g) continue;
        const t = (g.s - e.sim.P) / Math.max(1, e.sim.speed);
        const px = e.gates.screenTextPx(g, g.s - e.sim.P + e.rig.followDistance, cam.fov, innerHeight);
        const o = seen.get(g.id) ?? { room: e.gates.find(g)?.room ?? 0, t8: 0, t11: 0, done: false };
        if (!o.t8 && px >= 8) o.t8 = t;
        if (!o.t11 && px >= 11) o.t11 = t;
        if (t < 0.3) o.done = true;
        seen.set(g.id, o);
        if (i % 6 || t > 3.5 || t < 0.9) continue;
        await new Promise((ok) => setTimeout(ok)); // Oberfläche nachziehen lassen
        const card = document.querySelector('.qcard')?.getBoundingClientRect();
        const inst = e.gates.pool.find((x) => x.gate === g);
        if (!card || !inst) continue;
        inst.boardGroup.updateWorldMatrix(true, true);
        cam.updateMatrixWorld(true);
        for (const b of inst.boards) {
          const pts = [[-1.21, -0.71], [1.21, 0.71]].map(([x, y]) => new V(x, y, 0).applyMatrix4(b.mesh.matrixWorld).project(cam));
          const [x0, x1] = pts.map((v) => ((v.x + 1) / 2) * innerWidth);
          const [y1, y0] = pts.map((v) => ((1 - v.y) / 2) * innerHeight);
          const hit = Math.max(0, Math.min(x1, card.right) - Math.max(x0, card.left)) * Math.max(0, Math.min(y1, card.bottom) - Math.max(y0, card.top));
          worst = Math.max(worst, hit / ((x1 - x0) * (y1 - y0)));
          frames++;
        }
      }
      window.__draw(true);
      return { worst, frames, gates: [...seen.values()].filter((o) => o.done) };
    });
    assert(r.gates.length >= 5 && r.frames > 100, `nur ${r.gates.length} Tore, ${r.frames} Messungen`);
    assert(r.worst < 0.1, `Fragekarte verdeckt ${Math.round(r.worst * 100)} % einer Tafel`);
    const early = readable(r.gates, [[2.8, 1.85], [2.4, 1.5], [1.85, 1.15]]);
    return `${early}, höchstens ${Math.round(r.worst * 100)} % einer Tafel verdeckt`;
  });

  /** Überschneidungen aller sichtbaren Anzeigen miteinander und mit der Figur (alle Spuren, langsam und schnell). */
  const overlaps = () =>
    page.evaluate(() => {
      const e = window.__engine;
      const { rig } = e;
      const cam = rig.cam;
      const V = cam.position.constructor;
      const s = e.offset + e.sim.P;
      const boxes = {};
      for (const [lane, x] of [['links', -2.5], ['in der Mitte', 0], ['rechts', 2.5]]) {
        for (const speed of [0, 1]) {
          for (rig.focusTarget of [0, 1]) {
            for (let i = 0; i < 150; i++) rig.update(1 / 60, x, 0, s, speed, false);
            cam.updateMatrixWorld(true);
            const xs = [];
            const ys = [];
            for (const dx of [-0.35, 0.35]) {
              for (const y of [0, 1.8]) {
                const v = new V(x + dx, y, -s).project(cam);
                xs.push(((v.x + 1) / 2) * innerWidth);
                ys.push(((1 - v.y) / 2) * innerHeight);
              }
            }
            boxes[`Figur ${lane}${speed ? ', schnell' : ''}${rig.focusTarget ? ', vor dem Tor' : ''}`] = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
          }
        }
      }
      let shown = 0;
      for (const sel of ['.hud-score', '.hud-right', '.qcard', '.combo-banner', '.toast-life', '.ach-toast', '.hud-combo', ...[1, 2, 3, 4, 5].map((i) => `.power-chip:nth-child(${i})`)]) {
        const el = document.querySelector(sel);
        if (!el || getComputedStyle(el).visibility === 'hidden') continue;
        boxes[sel] = el.getBoundingClientRect();
        shown++;
      }
      const out = [];
      const names = Object.keys(boxes);
      const figure = (n) => n.startsWith('Figur');
      names.forEach((a, i) => {
        const p = boxes[a];
        if (!figure(a) && (p.left < 0 || p.right > innerWidth + 0.5 || p.top < 0 || p.bottom > innerHeight + 0.5)) out.push(`${a} ragt hinaus`);
        for (const b of names.slice(i + 1)) {
          const q = boxes[b];
          if (figure(a) && figure(b)) continue;
          if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`${a} über ${b}`);
        }
      });
      return { out, shown };
    });

  // Erfolge erscheinen nacheinander – erst nach einer Pause ohne Meldung ist wirklich Ruhe
  const quiet = (rounds = 8) =>
    until(async () => {
      for (let i = 0; i < rounds; i++) {
        if (await page.locator('.combo-banner, .toast-life, .ach-toast, .power-chip.fresh').count()) return false;
        await sleep(100);
      }
      return true;
    }, 15000, 'Meldungen bleiben stehen');

  await check('Meldungen im Spiel verdecken weder einander noch die Figur', async () => {
    const nothing = { coins: 0, distance: 0, score: 0, bestStreak: 0, powerups: 0, powerKinds: [], shieldSaves: 0, combos: 0, focusRuns: 0 };
    // alles auf einmal: vier Power-ups, lange Serie, Combo, letztes Leben – dazu die Fokus-Leiste oder der Fokus selbst und ein Erfolg
    const showAll = (progress, focus) =>
      page.evaluate(([progress, focus]) => {
        const e = window.__engine;
        e.runProgress = () => progress;
        e.cb.onHud({
          score: 128450, coins: 1319, multiplier: 4, streak: 12, lives: 1, distance: 9000 + Math.random(), comboPrev: 10, comboNext: 15,
          lane: 1, hold: null, timeLeft: null, answered: 12, saved: 0, focus: { filled: focus ? 5 : 4, need: 5 }, boss: null, keys: 0, chests: 0,
          powers: [['magnet', 8, 10], ['shield', 25, 30], ['double', 9, 12], ['boost', 9, 12], ...(focus ? [['focus', 14, 18]] : [])].map(([kind, left, total]) => ({ kind, left, total })),
        });
        for (const k of ['magnet', 'shield', 'double', 'boost', ...(focus ? ['focus'] : [])]) e.cb.onPower(k);
        e.cb.onCombo({ streak: 10, level: 3, points: 1500, coins: 25 });
        e.cb.onCrash(1);
      }, [progress, focus]);
    // Beim ersten Mal steht die Erklärung eines Power-ups allein da, Erfolge warten so lange: einmal alles durchlaufen lassen
    await showAll(nothing, true);
    await quiet(36);
    // je Größe ein anderer Erfolg, denn jeder wird nur einmal gemeldet
    for (const [w, h, news] of [
      [844, 390, { powerKinds: ['magnet', 'shield', 'double', 'boost'] }],
      [360, 640, { shieldSaves: 1 }],
      [390, 664, { coins: 1000 }], // iPhone mit eingeblendeten Browserleisten
      [390, 844, { bestStreak: 20 }],
      [1280, 720, { distance: 42195 }],
    ]) {
      await resizeTo(w, h);
      await page.evaluate(() => {
        // Größe ist neu, die Engine steht: einmal zeichnen, sonst bliebe die Bühne leer
        window.__engine.resize();
        window.__engine.frame(0);
      });
      for (const [progress, name] of [[nothing, 'ohne Erfolg'], [{ ...nothing, ...news }, 'mit Erfolg']]) {
        await quiet();
        await showAll(progress, progress !== nothing);
        await sleep(700);
        const toast = await page.locator('.ach-toast').count();
        if (h === 844 && toast) await shot(page, '23-alle-meldungen');
        const { out, shown } = await overlaps();
        assert(toast === (progress === nothing ? 0 : 1), `${w}×${h} ${name}: ${toast} Erfolgsmeldungen`);
        // im Hochformat macht die Combo-Anzeige der Erfolgsmeldung so lange Platz
        assert(shown === (progress === nothing ? 10 : w > h ? 12 : 11), `${w}×${h} ${name}: ${shown} Anzeigen sichtbar`);
        assert(!out.length, `${w}×${h} ${name}: ${out.join(', ')}`);
      }
    }
  });

  await check('Fragekarte: lange Wörter und Antworten stehen vollständig da', async () => {
    let id = 9000;
    let smallest = Infinity;
    await quiet(); // Meldungen aus der vorigen Prüfung
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [667, 375], [844, 390], [1280, 720]]) {
      await resizeTo(w, h);
      await page.evaluate(() => window.__engine.resize());
      for (const [prompt, promptLang, answers] of [
        ['responsibility', 'en', ['Herausforderung', 'Fehler', 'Freundschaft']],
        ['Geschwindigkeitsbegrenzung', 'de', ['speed limit', 'to say goodbye', 'to draw attention to something']],
        ['to pay attention', 'en', ['Geschwindigkeitsbegrenzung', 'sich verabschieden', 'auf etwas aufmerksam machen']],
        // so lang wie bei eigenem Lernmaterial
        ['Warum wurde die Krankenversicherung 1883 eingeführt?', 'de', ['Weil Bismarck die Arbeiter für den Staat gewinnen wollte', 'Weil es im ganzen Land keine Steuern mehr gab', 'Weil alle Staaten in Europa damit einverstanden waren']],
      ]) {
        await page.evaluate(
          ([id, prompt, promptLang, answers]) => window.__engine.cb.onQuestion({ id, question: { caption: 'Was bedeutet das englische Wort', prompt, promptLang, answers, correctIndex: 0, lang: promptLang === 'en' ? 'de' : 'en' } }),
          [++id, prompt, promptLang, answers],
        );
        await sleep(700);
        const r = await page.evaluate(() => {
          const cut = (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
          const plain = (el) => el.textContent.replaceAll('\u00ad', '');
          const words = [...document.querySelectorAll('.q-legend b')];
          const asked = document.querySelector('.q-prompt');
          const text = asked.firstChild;
          const sign = (back) => {
            const at = document.createRange();
            at.setStart(text, text.length - back - 1);
            at.setEnd(text, text.length - back);
            return at.getBoundingClientRect().bottom;
          };
          // Ganze Fragen bringen ihr Fragezeichen selbst mit, zu einzelnen Wörtern setzt es die Karte
          const mark = asked.querySelector('.q-mark');
          const own = text.data.endsWith('?');
          return {
            texts: words.map(plain),
            cut: words.filter(cut).map(plain),
            card: cut(document.querySelector('.q-legend')) || document.querySelector('.qcard').getBoundingClientRect().bottom > innerHeight,
            px: Math.min(...words.map((b) => parseFloat(getComputedStyle(b).fontSize))),
            // Das Fragezeichen steht in derselben Zeile wie das Ende des Wortes, und kein Wort ist breiter als die Karte
            mark: !!mark !== own && Math.abs(own ? sign(1) - sign(0) : sign(0) - mark.getBoundingClientRect().bottom) < 6,
            wide: cut(asked.parentElement),
            lines: Math.round(asked.clientHeight / parseFloat(getComputedStyle(asked).lineHeight)),
          };
        });
        const where = `${w}×${h} „${prompt}“`;
        assert(r.texts.join() === answers.join(), `${where}: ${r.texts.join(', ')}`);
        assert(!r.cut.length && !r.card, `${where} abgeschnitten: ${r.cut.join(', ') || 'Karte'}`);
        assert(r.mark && !r.wide && r.lines <= (prompt.length > 40 ? 5 : prompt.length > 14 ? 2 : 1), `${where}: gefragtes Wort in ${r.lines} Zeilen${r.mark ? '' : ', Fragezeichen allein'}`);
        const { out } = await overlaps();
        assert(!out.length, `${where}: ${out.join(', ')}`);
        smallest = Math.min(smallest, r.px);
      }
    }
    return `kleinste Schrift ${smallest.toFixed(1)} px`;
  });

  await check('Überlegungsphase: Figur und alle drei Tafeln groß im Bild, nichts verdeckt', async () => {
    await leave(page);
    await thinkTime(page, BASE, '7 Sekunden');
    const notes = [];
    for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [667, 375], [844, 390], [1280, 720]]) {
      await resizeTo(w, h);
      await page.goto(`${BASE}#/`);
      await page.click('.play-btn:not([disabled])');
      await until(async () => (await info(page)).mode === 'run', 20000, 'Spiel läuft nicht');
      await steadyWords(page);
      const r = await page.evaluate(async () => {
        const e = window.__engine;
        const { sim } = e;
        e.setActive(false);
        window.__draw(false);
        e.autopilot = 'correct';
        const cam = e.rig.cam;
        const V = cam.position.constructor;
        const run = (n) => {
          for (let i = 0; i < n; i++) {
            sim.spawner.obstacles.length = 0;
            sim.spawner.powerups.length = 0;
            e.frame(1 / 60);
          }
        };
        const ui = () => new Promise((ok) => setTimeout(ok, 420)); // Karte fertig eingeblendet
        const box = (pts) => {
          const xs = pts.map((v) => ((v.x + 1) / 2) * innerWidth);
          const ys = pts.map((v) => ((1 - v.y) / 2) * innerHeight);
          return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
        };
        const inside = (b) => b.l >= -1 && b.r <= innerWidth + 1 && b.t >= -1 && b.b <= innerHeight + 1;
        const over = (a, b) => (Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t))) / ((a.r - a.l) * (a.b - a.t));
        const bad = [];
        let px = 1e9;
        let holds = 0;
        for (let q = 0; q < 2; q++) {
          for (let i = 0; i < 60 * 40 && !sim.hold; i++) run(1);
          if (!sim.hold) throw new Error('kein Halt');
          holds++;
          e.autopilot = null;
          run(45);
          await ui();
          run(30); // Kamera richtet sich nach der Karte
          const gate = sim.hold.gate;
          const inst = e.gates.pool.find((x) => x.gate === gate);
          for (const lane of [0, 1, 2]) {
            while (sim.runner.lane !== lane && sim.hold) {
              sim.input(sim.runner.lane < lane ? 'right' : 'left');
              run(12);
            }
            run(30);
            await ui();
            if (!sim.hold) throw new Error('Bedenkzeit zu Ende');
            sim.hold.left = 7;
            cam.updateMatrixWorld(true);
            inst.boardGroup.updateWorldMatrix(true, true);
            const s = e.offset + sim.P;
            const x = sim.runner.x;
            const card = document.querySelector('.qcard').getBoundingClientRect();
            const think = document.querySelector('.think').getBoundingClientRect();
            const rect = (d) => ({ l: d.left, r: d.right, t: d.top, b: d.bottom });
            // Kopf und Oberkörper – auf kleinen Handys dürfen die Beine unter dem Hinweis stehen
            const body = box([-0.42, 0.42].flatMap((dx) => [0.8, 1.8].map((y) => new V(x + dx, y, -s).project(cam))));
            if (!inside(body)) bad.push(`Figur in Spur ${lane} ragt hinaus`);
            if (over(body, rect(think)) > 0.02) bad.push(`Hinweis verdeckt die Figur in Spur ${lane}`);
            inst.boards.forEach((b, k) => {
              const t = box([[-1.21, -0.71], [1.21, -0.71], [1.21, 0.71], [-1.21, 0.71]].map(([bx, by]) => new V(bx, by, 0).applyMatrix4(b.mesh.matrixWorld).project(cam)));
              if (!inside(t)) bad.push(`Tafel ${k} ragt hinaus (Spur ${lane})`);
              const c = over(t, rect(card));
              if (c > 0.02) bad.push(`Karte verdeckt Tafel ${k} zu ${Math.round(c * 100)} %`);
              if (over(t, body) > 0.02) bad.push(`Figur verdeckt Tafel ${k} (Spur ${lane})`);
            });
            px = Math.min(px, e.gates.screenTextPx(gate, gate.s - sim.P + e.rig.followDistance, cam.fov, innerHeight));
          }
          e.autopilot = 'correct';
          for (let i = 0; i < 600 && sim.plan.gates.includes(gate) && gate.state === 'asked'; i++) run(1);
        }
        return { bad: [...new Set(bad)], px, holds };
      });
      assert(!r.bad.length, `${w}×${h}: ${r.bad.join(', ')}`);
      assert(r.px >= 12, `${w}×${h}: Schrift auf den Tafeln nur ${r.px.toFixed(1)} px`);
      notes.push(`${w}×${h}: ${r.px.toFixed(0)} px`);
      await leave(page);
    }
    assert(!problems.length, problems.slice(0, 5).join(' | '));
    return `Großbuchstaben auf den Tafeln ${notes.join(' · ')}`;
  });

  await sizes.close();
}
