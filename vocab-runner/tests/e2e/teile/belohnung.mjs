// Handy: Power-ups, Schild, Serien, Kollision, Auswertung, Erfolge und Bestenliste.
import { PHONE, assert, check, drop, focus, hurry, info, shot, shotSettled, stored, until, wall, watch } from '../lib.mjs';

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext(PHONE);
  const page = await phone.newPage();
  focus(page);
  /**
   * Wo nur Spielzeit vergehen soll, rechnet das Spiel, ohne zu zeichnen: In Software-Grafik dauert eine Spielsekunde
   * sonst je nach Auslastung bis zu fünf echte. Anzeigen gehören zur Oberfläche und laufen dabei normal weiter.
   */
  const quick = async (work) => {
    await page.evaluate(() => window.__draw(false));
    try {
      return await work();
    } finally {
      await page.evaluate(() => window.__draw(true));
    }
  };
  const problems = [];
  watch(page, problems);

  await page.goto(BASE);
  await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
  await page.click('.play-btn');
  await until(async () => (await info(page)).mode === 'run', 10000, 'Spiel läuft nicht');

  await check('Power-ups: einsammeln, Anzeige mit Restzeit, Ablauf', async () => {
    // Figur bleibt in ihrer Spur, die Strecke wird frei gehalten
    await page.evaluate(() => {
      const e = window.__engine;
      e.autopilot = null;
      window.__free = setInterval(() => (e.sim.spawner.obstacles.length = 0), 20);
    });
    await hurry(page);
    await page.locator('.hint').waitFor({ timeout: 5000 }); // Steuerungshilfe des ersten Laufs
    const names = { double: 'Münzen ×2', boost: 'Turbo', shield: 'Schild', magnet: 'Magnet' };
    const before = (await info(page)).powerupsCollected;
    for (const [kind, name] of Object.entries(names)) {
      await quick(async () => {
        await drop(page, kind);
        await page.locator(`.power-chip[aria-label^="${name}"]`).waitFor({ timeout: 8000 });
      });
      assert((await info(page)).power[kind] > 0, `${name} wirkt nicht`);
      assert(!(await page.locator('.hint').count()), 'Steuerungshilfe liegt über den Power-ups');
    }
    await shot(page, '14-power-ups');
    // mindestens vier – unterwegs kann noch eins von selbst dazukommen
    assert((await info(page)).powerupsCollected >= before + 4, 'nicht alle gezählt');
    const magnet = page.locator('.power-chip[aria-label^="Magnet"]');
    const left = async () => Number((await magnet.getAttribute('aria-label')).match(/(\d+) Sekunden/)[1]);
    const first = await left();
    assert(first >= 8 && first <= 10, `Restzeit ${first} s`);
    await quick(async () => {
      await until(async () => (await left()) <= first - 2, 8000, 'Restzeit zählt nicht herunter');
      await magnet.waitFor({ state: 'detached', timeout: 40000 });
    });
    assert((await info(page)).power.magnet === 0, 'Magnet läuft nicht ab');
    return `Magnet: ${first} s angezeigt, danach weg`;
  });

  await check('Schild fängt einen Aufprall ab', async () => {
    const before = await quick(async () => {
      await drop(page, 'shield');
      await until(async () => (await info(page)).power.shield > 25, 8000, 'Schild nicht aktiv');
      const now = await info(page);
      await wall(page, 14);
      await page.getByText('Der Schild hat dich geschützt').waitFor({ timeout: 8000 });
      return now;
    });
    const after = await info(page);
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    assert(after.shieldSaves === before.shieldSaves + 1, 'Rettung nicht gezählt');
    assert(after.lives === before.lives, `Leben ${before.lives} → ${after.lives}`);
    assert(after.power.shield === 0, 'Schild nicht verbraucht');
  });

  await check('Serie: Bonus ab 3 richtigen, eine falsche Antwort unterbricht nur bis zur zweiten Chance', async () => {
    // Die erste Frage ohne Zeichnen vorspulen: In Software-Grafik dauern zwei Tore sonst über eine Minute
    await page.evaluate(async () => {
      const e = window.__engine;
      e.autopilot = 'correct';
      window.__draw(false);
      for (let i = 0; e.sim.streak < 2 && i < 60 * 120; i++) {
        e.frame(1 / 60);
        if (i % 60 === 59) await new Promise((ok) => setTimeout(ok)); // Oberfläche mitlaufen lassen
      }
      window.__draw(true);
    });
    const banner = page.locator('.combo-banner');
    await banner.waitFor({ timeout: 90000 });
    const text = (await banner.textContent()).replace(/\s+/g, ' ').trim();
    await shot(page, '15-serie');
    assert(/^(3|5|10) in Folge.*\+[\d.]+.*Punkte.*\+\d+ Münzen/.test(text), `Anzeige der Serie: ${text}`);
    const d = await info(page);
    assert(d.streak >= 3 && d.combos >= 1, `Serie ${d.streak}, Meilensteine ${d.combos}`);
    // Falsch antworten, aber nicht bei einer Frage, die selbst schon eine zweite Chance ist
    await page.evaluate(() => {
      const e = window.__engine;
      window.__miss = setInterval(() => (e.autopilot = e.sim.plan.gates.find((g) => g.question && !g.done && g.s > e.sim.P)?.question.again ? 'correct' : 'wrong'), 20);
    });
    await quick(() => page.locator('.hud-combo.lost').waitFor({ timeout: 40000 }));
    await page.evaluate(() => {
      clearInterval(window.__miss);
      window.__engine.autopilot = 'correct';
    });
    const e = await info(page);
    assert(e.streak === 0, `Serie nach falscher Antwort: ${e.streak}`);
    assert(e.bestStreak >= 3, 'beste Serie verloren');
    // Die Karte sagt, was richtig gewesen wäre und dass die Frage wiederkommt; die Serie wartet so lange
    const card = page.locator('.qcard.bad');
    await card.waitFor({ timeout: 8000 });
    assert(/Kommt gleich noch einmal/.test(await card.textContent()), 'kein Hinweis auf die zweite Chance');
    const lost = await page.evaluate(() => window.__engine.sim.saved);
    assert(lost >= 3, `gemerkte Serie: ${lost}`);
    await shot(page, '15b-falsch');
    await quick(async () => {
      await page.locator('.q-again').waitFor({ timeout: 90000 });
      await page.getByText(/^Serie gerettet: wieder \d+ in Folge$/).waitFor({ timeout: 60000 });
    });
    const back = await info(page);
    assert(back.streak > lost, `Serie nach der zweiten Chance: ${back.streak} (unterbrochen bei ${lost})`);
    return `${text}, unterbrochen bei ${lost}, danach wieder ${back.streak}`;
  });

  await check('Fokus-Modus: richtige Antworten füllen ihn, dann freie Bahn und doppelte Punkte mit Restzeit', async () => {
    await page.evaluate(() => {
      const { sim } = window.__engine;
      window.__engine.autopilot = 'correct';
      sim.power.focus = 0;
      sim.focus = 2;
    });
    await quick(async () => {
      await page.getByRole('img', { name: /^Fokus-Modus: [34] von 5 richtigen Antworten$/ }).waitFor({ timeout: 60000 });
      await page.locator('.power-chip[aria-label^="Fokus"]').waitFor({ timeout: 60000 });
    });
    const on = await page.evaluate(() => {
      const { sim } = window.__engine;
      return { left: sim.power.focus, boost: sim.boost, ahead: sim.spawner.obstacles.filter((o) => !o.hit && o.s > sim.P + 4).length, runs: sim.focusRuns };
    });
    assert(on.left > 10 && on.boost >= 2 && on.runs >= 1, `Fokus: ${JSON.stringify(on)}`);
    assert(on.ahead === 0, `${on.ahead} Hindernisse in der freien Bahn`);
    assert(!(await page.locator('.hud-focus').count()), 'Leiste steht noch neben dem laufenden Fokus');
    assert(/×(2|4|8)/.test(await page.locator('.hud-points').textContent()), 'Punktefaktor nicht angezeigt');
    await shot(page, '15c-fokus');
    await quick(() => page.locator('.power-chip[aria-label^="Fokus"]').waitFor({ state: 'detached', timeout: 60000 }));
    return `noch ${on.left.toFixed(0)} s, Punkte ×${on.boost}`;
  });

  await check('Zeitlupe bei zehn richtigen: kurz, steuerbar, danach geht alles normal weiter', async () => {
    const r = await page.evaluate(async () => {
      const e = window.__engine;
      const { sim } = e;
      e.setActive(false); // Bild für Bild selbst takten
      window.__draw(false);
      const free = () => {
        sim.spawner.obstacles.length = 0;
        sim.spawner.powerups.length = 0;
      };
      const until = (fn, max) => {
        for (let i = 0; i < max * 60; i++) {
          if (fn()) return i / 60;
          free();
          e.frame(1 / 60);
        }
        return -1;
      };
      const out = {};
      e.autopilot = null;
      // Gemessen wird aus dem Stand in der Spur: Mitten in einem Wechsel des automatischen Läufers führte der Befehl nur zurück.
      const settled = () => Math.abs(sim.runner.vx) < 0.05;
      if (until(() => sim.state === 'running' && sim.timeScale === 1 && !sim.moment && settled(), 10) < 0) throw new Error('kein normales Tempo');
      // Spurwechsel zum Vergleich: Zeit, bis die Figur drüben ist
      const cross = () => {
        const dir = sim.runner.lane > 0 ? 'left' : 'right';
        const from = sim.runner.x;
        sim.input(dir);
        const t = until(() => Math.abs(sim.runner.x - from) > 2.2, 3);
        return t;
      };
      out.normal = cross();
      sim.streak = 9;
      e.autopilot = 'correct';
      const n = sim.correct;
      if (until(() => sim.correct > n, 40) < 0) throw new Error('kein Tor');
      out.streak = sim.streak;
      out.stage = sim.moment?.stage;
      e.autopilot = null;
      await new Promise((ok) => setTimeout(ok, 60)); // Oberfläche zieht nach
      out.line = document.querySelector('.moment-line')?.textContent ?? '';
      if (until(() => sim.timeScale < 0.35 && settled(), 3) < 0) throw new Error('keine Zeitlupe');
      const p0 = sim.P;
      out.slowCross = cross();
      out.moving = sim.P > p0;
      sim.input('jump');
      e.frame(1 / 60);
      out.jumps = sim.runner.airborne;
      out.rest = until(() => sim.timeScale === 1 && !sim.moment, 6);
      out.speedBack = sim.speed;
      // nächste Frage ganz normal
      e.autopilot = 'correct';
      const m = sim.correct;
      out.next = until(() => sim.correct > m, 40);
      out.after = { streak: sim.streak, moment: !!sim.moment, lives: sim.lives, state: sim.state };
      window.__draw(true);
      e.setActive(true);
      return out;
    });
    assert(r.streak === 10 && r.stage === 1, `Serie ${r.streak}, Stufe ${r.stage}`);
    assert(/Zehn in Folge/.test(r.line), `Anzeige: „${r.line}“`);
    assert(r.normal > 0 && r.slowCross > 0 && r.slowCross < r.normal * 2, `Spurwechsel dauert in der Zeitlupe ${r.slowCross.toFixed(2)} s statt ${r.normal.toFixed(2)} s`);
    assert(r.moving && r.jumps, 'Sprung wirkt in der Zeitlupe nicht');
    assert(r.rest >= 0 && r.rest < 2.5, `Zeitlupe endet nicht (${r.rest})`);
    assert(r.next > 0 && r.after.streak === 11 && !r.after.moment, `danach: ${JSON.stringify(r.after)}`);
    return `Spurwechsel ${r.slowCross.toFixed(2)} s (normal ${r.normal.toFixed(2)} s), nächste Antwort zählt als elfte`;
  });

  await check('Kollision kostet ein Leben', async () => {
    await page.evaluate(() => (window.__engine.autopilot = null));
    const lives = (await info(page)).lives;
    await quick(() => until(async () => (await info(page)).lives < lives, 90000, 'keine Kollision'));
  });

  let runScore = 0;
  await check('Runde beenden und Auswertung', async () => {
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    // Geldbeutel vom ersten Bild an mitschreiben: jeder gezeigte Stand und wie viele Münzen gleichzeitig unterwegs sind
    await page.evaluate(() => {
      const seen = (window.__purse = { list: [], flying: 0 });
      const look = () => {
        const text = document.querySelector('.purse-main b')?.textContent;
        if (text) {
          const n = Number(text.replace(/\D/g, ''));
          if (seen.list[seen.list.length - 1] !== n) seen.list.push(n);
          seen.flying = Math.max(seen.flying, document.getAnimations().filter((a) => a.effect.target?.classList?.contains('purse-fly')).length);
        } else if (seen.list.length) return;
        requestAnimationFrame(look);
      };
      look();
    });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Runde beenden' }).click();
    await page.waitForSelector('.summary-sheet', { timeout: 5000 });
    // Münzen fliegen in den Geldbeutel, die Zahl zählt mit und endet genau beim gespeicherten Stand
    let coins = 0;
    const shown = () => page.evaluate(() => window.__purse.list);
    await until(async () => (coins = (await stored(page, 'profile')).coins) > 0 && (await shown()).at(-1) === coins, 12000, async () => `Geldbeutel ${await shown()} statt ${coins}`);
    const seen = await page.evaluate(() => window.__purse);
    assert(seen.list[0] === 0 && seen.list.length > 3, `Geldbeutel zeigt nur ${seen.list}`);
    assert(seen.list.every((n, i) => !i || n > seen.list[i - 1]), `zählt nicht nur vorwärts: ${seen.list}`);
    assert(seen.flying >= 3 && seen.flying <= 16, `${seen.flying} Münzen in der Luft`);
    const spoken = await page.getByRole('group', { name: /^Geldbeutel/ }).getAttribute('aria-label');
    assert(spoken.replace(/\./g, '').includes(`${coins} Münzen`), spoken);
    await shotSettled(page, '06-auswertung');
    runScore = Number((await page.locator('.summary-score').textContent()).replace(/\D/g, ''));
    assert(runScore > 0, 'keine Punkte in der Auswertung');
    assert((await page.locator('.answer-list li').count()) >= 4, 'Antwortliste unvollständig');
    // Falsch beantwortete Fragen: Erklärung in der Auswertung, Eintrag in der Fehlerliste
    await page.locator('.answer-list .explain').first().waitFor({ timeout: 5000 });
    const share = await page.locator('.answer-list .explain').first().evaluate((el) => el.offsetWidth / el.closest('.answer-list').offsetWidth);
    assert(share > 0.75, `Erklärung in schmaler Spalte: ${Math.round(share * 100)} % der Breite`);
    const missed = (await stored(page, 'fehlerliste')).data.items;
    assert(missed.length >= 1 && missed.every((m) => m.from === 'lauf'), `Fehlerliste nach dem Lauf: ${missed.length}`);
    const rewards = (await page.locator('.reward-list').allTextContents()).join(' ');
    for (const part of ['umgelernt', 'Fokus-Modus', 'Lernziel']) assert(rewards.includes(part), `„${part}“ fehlt unter „Dein Lernen“`);
    for (const name of ['Serienbonus', 'Dreierserie', 'Aufgeladen', 'Werkzeugkasten', 'Gerade noch', 'Ganz bei der Sache']) assert(rewards.includes(name), `Belohnung „${name}“ fehlt`);
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.waitForSelector('.play-btn', { timeout: 5000 });
    const rec = await page.getByRole('button', { name: /^Spielmodus: Freier Lauf/ }).locator('.row-sub').textContent();
    assert(/Rekord/.test(rec) && rec.replace(/\D/g, '') === String(runScore), `${rec} ≠ ${runScore}`);
    return `${runScore} Punkte`;
  });

  await check('Trophäenraum: Neues wird gezeigt, Regale stimmen, nach Neuladen noch da', async () => {
    await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: /^Sammlung/ }).click();
    const label = await page.getByRole('button', { name: /^Trophäen/ }).getAttribute('aria-label');
    const n = Number(label.match(/(\d+) von/)?.[1]);
    assert(n >= 4, `nur ${n} Trophäen`);
    await page.getByRole('button', { name: /^Trophäen/ }).click();
    const done = page.locator('.regal-platz.da');
    await until(async () => (await done.count()) === n, 4000, async () => `${await done.count()} statt ${n} Trophäen`);
    // Alle 52 stehen da, die fehlenden als Umriss mit ihrer Bedingung
    const all = await page.locator('.regal-platz').count();
    assert(all === 52, `${all} statt 52 Plätze`);
    const open = await page.locator('.regal-platz:not(.da)').first().getAttribute('aria-label');
    assert(/Noch offen, \d+ von \d+/.test(open), `Bedingung fehlt: ${open}`);
    await shotSettled(page, '16-trophaeen');
    // Bereich und „nur freigeschaltete“ grenzen die Regale ein
    await page.getByRole('button', { name: /^Laufen: / }).click();
    assert((await page.locator('.regal').count()) === 1, 'Bereich wirkt nicht');
    await page.getByRole('button', { name: /^Alle: / }).click();
    await page.getByRole('button', { name: 'Nur freigeschaltete zeigen' }).click();
    assert((await page.locator('.regal-platz').count()) === n, 'Filter zeigt auch offene');
    await page.getByRole('button', { name: 'Nur freigeschaltete zeigen' }).click();
    await page.locator('.regal-platz', { hasText: 'Dreierserie' }).click();
    await page.getByText(/^Freigeschaltet am/).waitFor({ timeout: 3000 });
    assert(await page.locator('.saal-detail img').evaluate((i) => i.decode().then(() => i.naturalWidth > 0)), 'Bild der Trophäe fehlt');
    await page.reload();
    await until(async () => (await done.count()) === n, 15000, 'Trophäen nach dem Neuladen verloren');
    return `${n} freigeschaltet`;
  });

  await check('Laufspuren: Bedingung und Stand sichtbar, verdiente lassen sich wählen und bleiben', async () => {
    await page.goto(`${BASE}#/figuren/spuren`);
    const card = (name) => page.locator('.trails-strip').getByRole('option', { name: new RegExp(name) });
    await card('Sternenstaub').waitFor({ timeout: 60000 });
    await card('Sternenstaub').click();
    await page.getByText('Dafür: 50 schwere Fragen richtig beantworten.').waitFor({ timeout: 15000 }); // die Spur wird dabei zum ersten Mal gezeichnet
    const button = page.locator('.chars-panel .btn-lg');
    assert((await button.isDisabled()) && /von 50/.test(await button.textContent()), 'gesperrte Spur lässt sich wählen');
    // Eine Spur, die schon verdient ist: die Bedingung (15 in Folge) hat die Zeitlupen-Prüfung nicht erfüllt, also hier eintragen
    await page.evaluate(() => new Promise((ok, no) => {
      const r = indexedDB.open('vocab-runner');
      r.onerror = () => no(r.error);
      r.onsuccess = () => {
        const s = r.result.transaction('kv', 'readwrite').objectStore('kv');
        s.get('profile').onsuccess = (ev) => (s.put({ ...ev.target.result, trails: ['keine', 'gold'] }, 'profile').onsuccess = () => ok());
      };
    }));
    await page.reload();
    await card('Goldspur').waitFor({ timeout: 60000 });
    await card('Goldspur').click();
    await page.getByRole('button', { name: 'Auswählen' }).click();
    await until(() => page.evaluate(() => window.__engine?.trail === 'gold'), 60000, 'Spur läuft nicht mit');
    await shotSettled(page, '16b-laufspuren');
    await page.waitForTimeout(400);
    await page.reload();
    await until(async () => /Aktiv/.test(await card('Goldspur').textContent().catch(() => '')), 60000, 'Wahl nach dem Neuladen verloren');
  });

  await check('Bestenliste zeigt die Runde', async () => {
    await page.goto(`${BASE}#/statistik`);
    const row = page.locator('.board li').first();
    await row.waitFor({ timeout: 5000 });
    const score = (await row.locator('.row-title').textContent()).replace(/\D/g, '');
    assert(score === String(runScore), `${score} ≠ ${runScore}`);
    await shotSettled(page, '17-statistik');
    await page.goto(`${BASE}#/`);
    await page.waitForSelector('.play-btn', { timeout: 60000 }); // Die Seite ist frisch geladen, die Bühne entsteht noch
  });

  await check('Belohnungen: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
  await phone.close();
}
