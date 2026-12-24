// Hörmodus und Tageszeit. Die Testumgebung hat keine Stimmen: Mit einer nachgebauten Sprachausgabe wird der Ablauf
// geprüft, ohne sie der Ersatzweg des echten Browsers.
import { PHONE, assert, check, focus, info, shot, shotSettled, sleep, thinkTime, until, watch } from '../lib.mjs';

/** Sprachausgabe mit einer Stimme auf dem Gerät und einer im Netz. window.__voice.mute: nichts passiert. */
const fakeSpeech = () => {
  const said = (window.__said = []);
  window.__voice = { mute: false };
  const voices = [
    { name: 'Wolke', lang: 'en-GB', localService: false, voiceURI: 'wolke', default: true },
    { name: 'Daniel', lang: 'en-GB', localService: true, voiceURI: 'daniel', default: false },
    { name: 'Samantha', lang: 'en-US', localService: true, voiceURI: 'samantha', default: false },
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

export default async function ({ browser, BASE }) {
  const problems = [];
  const phone = await browser.newContext(PHONE);
  await phone.addInitScript(fakeSpeech);
  const page = await phone.newPage();
  focus(page);
  watch(page, problems);
  const said = () => page.evaluate(() => window.__said);
  const card = page.locator('.qcard');
  const askedWord = () => page.evaluate(() => window.__engine.sim.plan.gates.find((g) => g.state === 'asked')?.question?.prompt);

  const start = async () => {
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await page.click('.play-btn');
    await until(async () => (await info(page)).mode === 'run', 20000, 'Spiel läuft nicht');
    await page.locator('.q-hear').waitFor({ timeout: 90000 });
  };

  await check('Hörmodus: auf „Lernen“ einschalten, Startseite zeigt ihn', async () => {
    await page.goto(`${BASE}#/lernen`);
    await page.getByRole('switch', { name: 'Hörmodus' }).check();
    await shotSettled(page, '30-hoermodus-lernen');
    await page.goto(BASE);
    await page.getByText(/· Hörmodus/).waitFor({ timeout: 30000 });
  });

  await check('Frage wird vorgelesen, das Wort steht nirgends, die Stimme ist vom Gerät', async () => {
    await start();
    await until(async () => (await said()).length, 10000, 'nichts vorgelesen');
    const word = await askedWord();
    const [first] = await said();
    assert(first.voice === 'Daniel', `Stimme ${first.voice}`);
    assert(word.replace(/\s*\(.*?\)/g, '').includes(first.text.split(',')[0].split(' ')[0]), `gesagt „${first.text}“, gefragt „${word}“`);
    assert((await card.locator('.q-prompt').count()) === 0, 'Wort steht auf der Karte');
    assert(!(await card.textContent()).includes(word), 'Wort steht im Kartentext');
    await shot(page, '31-hoermodus-frage');
    return `„${first.text}“ mit ${first.voice}`;
  });

  await check('Wiederholen, langsam und mit der Taste R; „Wort zeigen“ deckt auf', async () => {
    const before = (await said()).length;
    await page.getByRole('button', { name: 'Wort noch einmal hören' }).click();
    await until(async () => (await said()).length === before + 1, 5000, 'nicht wiederholt');
    await page.getByRole('button', { name: 'Langsam' }).click();
    await until(async () => (await said()).length === before + 2, 5000, 'nicht langsam wiederholt');
    assert((await said()).at(-1).rate < 0.8, 'nicht langsamer');
    await page.keyboard.press('r');
    await until(async () => (await said()).length === before + 3, 5000, 'Taste R wirkt nicht');
    await page.getByRole('button', { name: 'Wort zeigen' }).click();
    await card.locator('.q-prompt').waitFor({ timeout: 3000 });
    assert((await card.locator('.q-prompt').textContent()).replace(/[­?]/g, '').trim().length > 0, 'leer');
    await shot(page, '32-hoermodus-gezeigt');
  });

  await check('Pause ist still, „Weiter“ liest noch einmal; nach der Antwort steht das Wortpaar da', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Weiter' }).waitFor({ timeout: 5000 });
    const n = (await said()).length;
    await sleep(800);
    assert((await said()).length === n, 'liest in der Pause');
    await page.getByRole('button', { name: 'Weiter' }).click();
    await until(async () => (await said()).length === n + 1, 6000, 'nach der Pause nicht vorgelesen');
    await page.evaluate(() => (window.__engine.autopilot = 'correct'));
    await page.evaluate(() => window.__engine.tap());
    await page.locator('.qcard.good .q-answer').waitFor({ timeout: 90000 });
    await until(async () => (await said()).length === n + 2, 5000, 'nach der Antwort nicht noch einmal gelesen');
  });

  await check('Bleibt die Stimme stumm, steht das Wort nach wenigen Sekunden da', async () => {
    await page.evaluate(() => {
      window.__voice.mute = true;
      window.__engine.autopilot = null;
    });
    await page.locator('.q-hear:not(.small) ~ *, .q-hear').first().waitFor({ timeout: 90000 });
    await until(async () => (await card.locator('.q-note').count()) > 0, 90000, 'kein Ersatz');
    await card.locator('.q-prompt').waitFor({ timeout: 3000 });
    return await card.locator('.q-note').textContent();
  });

  await check('Einstellungen: Stimme wählen, probehören, Online-Stimme nur auf Wunsch', async () => {
    await page.evaluate(() => (window.__voice.mute = false));
    await page.goto(`${BASE}#/einstellungen`);
    const select = page.getByRole('combobox', { name: /Englisch/ });
    const options = () => select.locator('option').allTextContents();
    assert((await options()).join() === 'Daniel,Samantha', `Stimmen: ${await options()}`);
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

  await check('Hörmodus aus: alles wie gewohnt, nichts wird gelesen', async () => {
    await page.getByRole('switch', { name: 'Hörmodus' }).uncheck();
    await page.goto(BASE);
    await page.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await page.evaluate(() => (window.__said.length = 0));
    await page.click('.play-btn');
    await card.locator('.q-prompt').waitFor({ timeout: 90000 });
    assert(!(await page.locator('.q-hear').count()), 'Hörknöpfe sichtbar');
    assert(!(await said()).length, 'trotzdem vorgelesen');
  });
  await phone.close();

  await check('Ohne jede Stimme (echter Browser): Hinweis, und das Wort steht auf der Karte', async () => {
    const bare = await browser.newContext(PHONE);
    const p = await bare.newPage();
    focus(p);
    watch(p, problems);
    await p.goto(`${BASE}#/lernen`);
    await p.getByRole('switch', { name: 'Hörmodus' }).check();
    const voices = await p.evaluate(() => speechSynthesis.getVoices().length);
    if (!voices) await p.getByText(/keine Stimme/).waitFor({ timeout: 8000 });
    await p.goto(BASE);
    await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
    await p.click('.play-btn');
    await p.locator('.qcard .q-prompt, .qcard .q-note').first().waitFor({ timeout: 90000 });
    await p.locator('.qcard .q-prompt').waitFor({ timeout: 12000 });
    await shot(p, '34-hoermodus-ohne-stimme');
    await bare.close();
    return `${voices} Stimmen im Testbrowser`;
  });

  await check('Licht folgt der Uhr und lässt sich fest einstellen', async () => {
    const context = await browser.newContext(PHONE);
    await context.addInitScript(() => (window.__hour = 23));
    const p = await context.newPage();
    focus(p);
    watch(p, problems);
    const mood = () => p.evaluate(() => window.__engine.stage.moodIndex);
    const open = async () => {
      await p.goto(BASE);
      await p.waitForSelector('.play-btn:not([disabled])', { timeout: 60000 });
      await sleep(600);
    };
    await open();
    assert((await mood()) === 2, `nachts ${await mood()}`);
    await shot(p, '35-start-nacht');
    for (const [label, index, name] of [['Morgen', 3, 'morgen'], ['Abend', 1, 'abend'], ['Tag', 0, 'tag']]) {
      await p.goto(`${BASE}#/einstellungen`);
      await p.getByRole('group', { name: 'Tageszeit' }).getByRole('button', { name: label, exact: true }).click();
      await p.goto(`${BASE}#/`);
      await until(async () => (await mood()) === index, 5000, `${label}: ${await mood()}`);
      await sleep(1600);
      await shot(p, `36-start-${name}`);
    }
    await open();
    assert((await mood()) === 0, 'Wahl nach Neuladen verloren');
    await context.close();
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
      await p.waitForFunction(() => window.__engine.sim.hold, null, { timeout: 90000 });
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

  await check('Hörmodus und Tageszeit: keine Fehler in der Konsole, keine fehlenden Dateien', async () => {
    assert(!problems.length, problems.slice(0, 5).join(' | '));
  });
}
