// Hörmodus. Die eingebaute Stimme wird an den echten Aufnahmen gemessen: Kommt am Ausgang des Mischpults Ton an? Für die
// Stimme des Geräts gibt es hier eine nachgebaute Sprachausgabe, denn die Testumgebung hat keine.
import { PHONE, assert, check, focus, info, shot, shotSettled, sleep, until, watch } from '../lib.mjs';

/** Sprachausgabe mit einer Stimme auf dem Gerät und einer im Netz. window.__voice.mute: nichts passiert. */
const fakeSpeech = () => {
  const said = (window.__said = []);
  window.__voice = { mute: false };
  const voices = [
    { name: 'Wolke', lang: 'en-GB', localService: false, voiceURI: 'wolke', default: true },
    { name: 'Daniel', lang: 'en-GB', localService: true, voiceURI: 'daniel', default: false },
    { name: 'Samantha', lang: 'en-US', localService: true, voiceURI: 'samantha', default: false },
    { name: 'Thomas', lang: 'fr-FR', localService: true, voiceURI: 'thomas', default: false },
  ];
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
      this.volume = 1;
      this.rate = 1;
    }
  };
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    addEventListener() {},
    cancel() {},
    resume() {},
    speak(u) {
      if (!u.text.trim()) return;
      said.push({ text: u.text, voice: u.voice?.name, rate: u.rate });
      if (window.__voice.mute) return;
      setTimeout(() => u.onstart?.(), 20);
      setTimeout(() => u.onend?.(), 300);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
};

/** Wie ein iPhone: merkt sich, wie die Seite ihren Ton einordnet (ambient = Stummschalter gilt, playback = immer hörbar). */
const fakeSession = () => {
  window.__session = { type: 'auto' };
  Object.defineProperty(navigator, 'audioSession', { value: window.__session, configurable: true });
};

/** Mithören: jede Ansage der eingebauten Stimme mit Länge und lautester Stelle am Ausgang der Stimme */
const listen = (page) =>
  page.evaluate(() => {
    const sfx = window.__engine.sfx;
    if (window.__heard) return;
    const heard = (window.__heard = []);
    const say = sfx.say.bind(sfx);
    sfx.say = (parts, o) => {
      const one = { seconds: parts.reduce((t, p) => t + p.pause + p.buffer.duration, 0), parts: parts.length, peak: 0, ended: false };
      heard.push(one);
      say(parts, {
        ...o,
        onStart: () => {
          const { desk } = sfx;
          const ear = desk.ctx.createAnalyser();
          ear.fftSize = 32768; // eine Dreiviertelsekunde: überbrückt die langen Bilder der Testumgebung
          desk.voice.connect(ear);
          const data = new Float32Array(32768);
          const t = setInterval(() => {
            ear.getFloatTimeDomainData(data);
            for (const v of data) one.peak = Math.max(one.peak, Math.abs(v));
          }, 20);
          setTimeout(() => clearInterval(t), one.seconds * 1000 + 400);
          o.onStart?.();
        },
        onEnd: () => {
          one.ended = true;
          o.onEnd?.();
        },
      });
    };
  });

export default async function ({ browser, BASE }) {
  const problems = [];
  const phone = await browser.newContext(PHONE);
  await phone.addInitScript(fakeSpeech);
  await phone.addInitScript(fakeSession);
  const page = await phone.newPage();
  focus(page);
  watch(page, problems);
  const said = () => page.evaluate(() => window.__said);
  const heard = () => page.evaluate(() => window.__heard);
  const card = page.locator('.qcard');
  const askedWord = () => page.evaluate(() => window.__engine.sim.plan.gates.find((g) => g.state === 'asked')?.question?.prompt);
  const ready = async (p = page) => {
    await p.waitForFunction(() => window.__engine?.world?.factory?.done, null, { timeout: 60000 });
    await listen(p);
  };
  /** Bis zur ersten Frage nur rechnen, nicht zeichnen: Das geht in der Testumgebung viel schneller. */
  const firstQuestion = async (p, what = '.q-hear') => {
    await p.evaluate(() => window.__draw(false));
    await p.locator(what).first().waitFor({ timeout: 90000 });
    await p.evaluate(() => window.__draw(true));
  };
  /** Ansage Nummer n abwarten: lang genug, laut genug, zu Ende */
  const spoken = async (n, what, p = page) => {
    const get = () => p.evaluate(() => window.__heard);
    await until(async () => (await get()).length >= n && (await get())[n - 1].ended, 15000, `${what}: ${JSON.stringify(await get())}`);
    const h = (await get())[n - 1];
    assert(h.peak > 0.1, `${what}: am Ausgang nur ${h.peak.toFixed(3)}`);
    assert(h.seconds > 0.2 && h.seconds < 6, `${what}: ${h.seconds.toFixed(2)} s`);
    return h;
  };

  const start = async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await listen(page);
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Spiel läuft nicht');
    await firstQuestion(page);
  };

  await check('Hörmodus einschalten: Sofort ist ein Wort zu hören, auch bei stumm geschaltetem iPhone', async () => {
    await page.goto(`${BASE}#/lernen`);
    await ready();
    await page.getByRole('switch', { name: 'Hörmodus' }).check();
    const first = await spoken(1, 'Hörprobe beim Einschalten');
    const type = await page.evaluate(() => window.__session.type);
    assert(type === 'playback', `Audiositzung ${type}`);
    await page.getByRole('button', { name: /Hörprobe/ }).click();
    await spoken(2, 'Hörprobe');
    assert(!(await said()).length, 'das Gerät sprach mit');
    await page.getByText('Nichts gehört?').waitFor({ timeout: 5000 });
    await shotSettled(page, '30-hoermodus-lernen');
    await page.goto(BASE);
    await page.getByText(/· Hörmodus/).waitFor({ timeout: 30000 });
    return `Spitze ${first.peak.toFixed(2)}, ${first.seconds.toFixed(1)} s`;
  });

  await check('Frage wird vorgelesen, das Wort steht nirgends', async () => {
    await start();
    const h = await spoken(1, 'Frage');
    const word = await askedWord();
    assert((await card.locator('.q-prompt').count()) === 0, 'Wort steht auf der Karte');
    assert(!(await card.textContent()).includes(word), 'Wort steht im Kartentext');
    assert(!(await said()).length, 'das Gerät sprach mit');
    await shot(page, '31-hoermodus-frage');
    return `„${word}“, Spitze ${h.peak.toFixed(2)}`;
  });

  await check('Wiederholen, langsam und mit der Taste R; „Wort zeigen“ deckt auf', async () => {
    const n = (await heard()).length;
    await page.getByRole('button', { name: 'Wort noch einmal hören' }).click();
    const normal = await spoken(n + 1, 'wiederholt');
    await page.getByRole('button', { name: 'Langsam' }).click();
    const slow = await spoken(n + 2, 'langsam');
    assert(slow.seconds > normal.seconds * 1.35, `langsam ${slow.seconds.toFixed(2)} s statt ${normal.seconds.toFixed(2)} s`);
    await page.keyboard.press('r');
    await spoken(n + 3, 'Taste R');
    await page.getByRole('button', { name: 'Wort zeigen' }).click();
    await card.locator('.q-prompt').waitFor({ timeout: 3000 });
    assert((await card.locator('.q-prompt').textContent()).replace(/[­?]/g, '').trim().length > 0, 'leer');
    await shot(page, '32-hoermodus-gezeigt');
    return `normal ${normal.seconds.toFixed(2)} s, langsam ${slow.seconds.toFixed(2)} s`;
  });

  await check('Pause ist still, „Weiter“ liest noch einmal; nach der Antwort steht das Wortpaar da', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Weiter' }).waitFor({ timeout: 5000 });
    const n = (await heard()).length;
    await sleep(800);
    assert((await heard()).length === n, 'liest in der Pause');
    await page.getByRole('button', { name: 'Weiter' }).click();
    await spoken(n + 1, 'nach der Pause');
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    await page.evaluate(() => window.__engine.tap());
    await page.locator('.qcard.good .q-answer').waitFor({ timeout: 90000 });
    await spoken(n + 2, 'nach der Antwort');
  });

  await check('Einstellungen: Gerätestimme wählen, probehören, zurück zur eingebauten, Online-Stimme nur auf Wunsch', async () => {
    await page.goto(`${BASE}#/einstellungen`);
    const select = page.getByRole('combobox', { name: /Englisch/ });
    const options = () => select.locator('option').allTextContents();
    assert((await options()).join() === 'Eingebaute Stimme,Daniel,Samantha', `Stimmen: ${await options()}`);
    await select.selectOption('samantha');
    await page.evaluate(() => (window.__said.length = 0));
    await page.getByRole('button', { name: 'Englisch: probehören' }).click();
    await until(async () => (await said()).at(-1)?.voice === 'Samantha', 5000, 'falsche Stimme');
    await page.getByRole('switch', { name: 'Online-Stimmen erlauben' }).check();
    assert((await options()).some((o) => o.includes('(online)')), 'Online-Stimme fehlt');
    await shotSettled(page, '33-hoermodus-einstellungen');
    await page.reload();
    assert((await select.inputValue()) === 'samantha', 'Wahl nach Neuladen verloren');
  });

  await check('Gerätestimme im Spiel; bleibt sie stumm, steht das Wort nach zwei Versuchen da', async () => {
    await start();
    await until(async () => (await said()).length, 10000, 'nichts vorgelesen');
    const [first] = await said();
    assert(first.voice === 'Samantha', `Stimme ${first.voice}`);
    assert(!(await heard()).length, 'eingebaute Stimme sprach mit');
    await page.getByRole('button', { name: 'Langsam' }).click();
    await until(async () => (await said()).at(-1).rate < 0.8, 5000, 'nicht langsamer');
    await page.evaluate(() => (window.__voice.mute = true));
    await page.getByRole('button', { name: 'Wort noch einmal hören' }).click();
    await card.locator('.q-note').waitFor({ timeout: 15000 });
    await card.locator('.q-prompt').waitFor({ timeout: 3000 });
    return await card.locator('.q-note').textContent();
  });

  await check('Andere Sprachen und unbekannte Wörter spricht das Gerät', async () => {
    const lists = [
      { id: 'l-fr', name: 'Französisch', sourceLang: 'fr', targetLang: 'de', entries: [['la gare', 'der Bahnhof'], ['le pont', 'die Brücke'], ['la ville', 'die Stadt'], ['le mot', 'das Wort']] },
      { id: 'l-en', name: 'Seltenes', sourceLang: 'en', targetLang: 'de', entries: [['quokkaphant', 'Quokkafant'], ['blorbification', 'Blorben'], ['zindrel', 'Zindrel'], ['wuggery', 'Wugge']] },
    ].map((l) => ({ ...l, createdAt: 1, updatedAt: 2, entries: l.entries.map(([term, translation], i) => ({ id: `${l.id}-${i}`, term, translation })) }));
    await page.goto(`${BASE}#/einstellungen`);
    await page.locator('input[type=file][accept*="json"]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'vocab-runner', version: 1, lists })) });
    await page.getByText('2 Listen übernommen').waitFor({ timeout: 5000 });
    await page.getByRole('combobox', { name: /Englisch/ }).selectOption({ label: 'Eingebaute Stimme' });
    await ready();
    const n = (await heard()).length;
    for (const [name, text, voice] of [['Französisch', 'la gare', 'Thomas'], ['Seltenes', 'quokkaphant', 'Samantha']]) {
      await page.goto(`${BASE}#/lernen`);
      await page.getByRole('button', { name: new RegExp(name) }).click();
      await page.evaluate(() => (window.__said.length = 0));
      await page.getByRole('button', { name: /Hörprobe/ }).click();
      await until(async () => (await said()).length, 6000, `${name}: nichts vorgelesen`);
      const s = (await said())[0];
      assert(s.voice === voice && s.text === text, `${name}: „${s.text}“ mit ${s.voice}`);
    }
    assert((await heard()).length === n, 'die eingebaute Stimme sprach mit');
  });

  await check('Ist der Ton aus, führt ein Knopf direkt zum hörbaren Wort', async () => {
    await page.goto(`${BASE}#/einstellungen`);
    await page.getByRole('switch', { name: 'Ton', exact: true }).uncheck();
    await page.goto(`${BASE}#/lernen`);
    await page.getByRole('button', { name: /Starter/ }).click();
    assert(!(await page.getByRole('button', { name: /Hörprobe/ }).count()), 'Hörprobe trotz ausgeschaltetem Ton');
    const n = (await heard()).length;
    await page.getByRole('button', { name: /Ton einschalten/ }).click();
    await spoken(n + 1, 'nach dem Einschalten');
    await page.getByRole('button', { name: /Hörprobe/ }).waitFor({ timeout: 3000 });
  });

  await check('Hörmodus aus: alles wie gewohnt, nichts wird gelesen, der Stummschalter gilt wieder', async () => {
    await page.getByRole('switch', { name: 'Hörmodus' }).uncheck();
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await listen(page);
    await page.evaluate(() => (window.__said.length = 0));
    await page.click('.play-btn');
    await firstQuestion(page, '.qcard .q-prompt');
    assert(!(await page.locator('.q-hear').count()), 'Hörknöpfe sichtbar');
    assert(!(await said()).length && !(await heard()).length, 'trotzdem vorgelesen');
    const type = await page.evaluate(() => window.__session.type);
    assert(type === 'ambient', `Audiositzung ${type}`);
  });
  await phone.close();

  await check('Browser ganz ohne Stimmen, ohne Netz: Englisch ist trotzdem zu hören', async () => {
    const bare = await browser.newContext(PHONE);
    const p = await bare.newPage();
    focus(p);
    watch(p, problems);
    await p.goto(`${BASE}#/lernen`);
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await sleep(1500);
    await p.reload();
    await ready(p);
    await p.getByRole('switch', { name: 'Hörmodus' }).check();
    await spoken(1, 'mit Netz', p);
    await sleep(1500);
    await bare.setOffline(true);
    await p.goto(BASE);
    await p.reload();
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await listen(p);
    await p.click('.play-btn');
    await firstQuestion(p);
    const h = await spoken(1, 'ohne Netz', p);
    assert(!(await p.locator('.qcard .q-note').count()), 'Karte meldet Stille');
    await shot(p, '34-hoermodus-ohne-netz');
    const voices = await p.evaluate(() => speechSynthesis.getVoices().length);
    await bare.close();
    return `${voices} Stimmen im Testbrowser, Spitze ${h.peak.toFixed(2)}`;
  });

  await check('Ist gar nichts zu hören (Aufnahmen gesperrt, keine Stimme), steht das Wort auf der Karte', async () => {
    const bare = await browser.newContext({ ...PHONE, serviceWorkers: 'block' });
    await bare.route(/\/assets\/(\d{3}-|dateien-)/, (r) => r.abort());
    const p = await bare.newPage();
    focus(p);
    await p.goto(`${BASE}#/lernen`);
    await ready(p);
    await p.getByRole('switch', { name: 'Hörmodus' }).check();
    await p.getByText('Gerade kam kein Ton').waitFor({ timeout: 12000 });
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await p.click('.play-btn');
    await firstQuestion(p, '.qcard .q-note');
    await p.locator('.qcard .q-prompt').waitFor({ timeout: 3000 });
    await bare.close();
  });

  await check('Kleine Handys und Querformat: Karte und Knöpfe ganz im Bild, Tafeln frei, groß genug zum Tippen', async () => {
    const notes = [];
    for (const [w, h] of [[320, 568], [390, 844], [667, 375], [844, 390]]) {
      const context = await browser.newContext({ ...PHONE, viewport: { width: w, height: h } });
      await context.addInitScript(fakeSpeech);
      const p = await context.newPage();
      focus(p);
      watch(p, problems);
      await p.goto(`${BASE}#/lernen`);
      await p.getByRole('switch', { name: 'Hörmodus' }).check();
      await p.goto(BASE);
      await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      await p.click('.play-btn:not([disabled])');
      await p.evaluate(() => window.__draw(false));
      await p.waitForFunction(() => window.__engine.sim.hold, null, { timeout: 90000 });
      await p.evaluate(() => window.__draw(true));
      await sleep(1800);
      const r = await p.evaluate(() => {
        const e = window.__engine;
        const cam = e.rig.cam;
        const V = cam.position.constructor;
        const card = document.querySelector('.qcard').getBoundingClientRect();
        const buttons = [...document.querySelectorAll('.q-hear button')].map((b) => b.getBoundingClientRect());
        const g = e.sim.plan.gates.find((x) => x.state === 'asked');
        const inst = e.gates.pool.find((x) => x.gate === g);
        inst.boardGroup.updateWorldMatrix(true, true);
        cam.updateMatrixWorld(true);
        let hit = 0;
        for (const b of inst.boards) {
          const pts = [[-1.21, -0.71], [1.21, 0.71]].map(([x, y]) => new V(x, y, 0).applyMatrix4(b.mesh.matrixWorld).project(cam));
          const [x0, x1] = pts.map((v) => ((v.x + 1) / 2) * innerWidth);
          const [y1, y0] = pts.map((v) => ((1 - v.y) / 2) * innerHeight);
          hit = Math.max(hit, (Math.max(0, Math.min(x1, card.right) - Math.max(x0, card.left)) * Math.max(0, Math.min(y1, card.bottom) - Math.max(y0, card.top))) / ((x1 - x0) * (y1 - y0)));
        }
        // der Countdown am unteren Rand muss frei bleiben
        const t = document.querySelector('.think')?.getBoundingClientRect();
        const covers = !!t && t.left < card.right && t.right > card.left && t.top < card.bottom && t.bottom > card.top;
        return {
          covers,
          inside: card.left >= 0 && card.top >= 0 && card.right <= innerWidth + 0.5 && card.bottom <= innerHeight + 0.5,
          small: Math.min(...buttons.map((b) => Math.min(b.width, b.height))),
          out: buttons.some((b) => b.left < card.left - 0.5 || b.right > card.right + 0.5 || b.bottom > card.bottom + 0.5),
          count: buttons.length,
          hit,
        };
      });
      await shot(p, `37-hoeren-${w}x${h}`);
      assert(r.inside && !r.out && r.count === 3, `${w}×${h}: ${JSON.stringify(r)}`);
      assert(r.small >= 33, `${w}×${h}: Knopf nur ${r.small} px`);
      assert(!r.covers, `${w}×${h}: Karte verdeckt den Countdown`);
      assert(r.hit < 0.1, `${w}×${h}: Karte verdeckt ${Math.round(r.hit * 100)} % einer Tafel`);
      notes.push(`${w}×${h}: ${Math.round(r.hit * 100)} %`);
      await context.close();
    }
    return `verdeckt ${notes.join(' · ')}`;
  });

  await check('Hörmodus: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    const real = problems.filter((p) => !/ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(p)); // absichtlich ohne Netz
    assert(!real.length, real.slice(0, 5).join(' | '));
  });
}
