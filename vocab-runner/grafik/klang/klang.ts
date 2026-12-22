// Klangprobe: spielt einen Lauf mit der echten Spiellogik durch und rechnet den Ton dazu in einen Puffer (schneller als
// in Echtzeit, ohne Lautsprecher). Nur für die Entwicklung, siehe grafik/klang.mjs.
// Aufruf: ?dauer=40&seed=5&antworten=correct&musik=1&serie=9&power=boost@8,double@16&tunnel=20-26&szene=lauf
import { Sfx } from '../../src/game/audio';
import { autopilotStep } from '../../src/game/autopilot';
import { POWER, type PowerKind } from '../../src/game/config';
import { cue, soundState } from '../../src/game/klang/regie';
import { GameSim } from '../../src/game/sim';
import type { Question } from '../../src/game/quiz';

const q = new URLSearchParams(location.search);
const RATE = 48000;

async function main() {
  const len = Number(q.get('dauer') ?? 30);
  const music = q.get('musik') !== '0';
  const fx = q.get('effekte') !== '0';
  const scene = q.get('szene') ?? 'lauf';
  const sfx = new Sfx();
  sfx.set({ sound: true, volume: Number(q.get('laut') ?? 1), music });
  await new Promise<void>((done) => {
    const t = setInterval(() => {
      if (!sfx.store.complete) return;
      clearInterval(t);
      done();
    }, 30);
  });
  const ctx = new OfflineAudioContext(2, len * RATE, RATE);
  sfx.attach(ctx);

  let n = 0;
  const quiz = {
    next: (): Question => ({ caption: '', prompt: `w${n}`, answers: ['a', 'b', 'c'], correctIndex: n++ % 3 }),
    answered: () => {},
  };
  const sim = new GameSim({ tempo: 'normal', interval: Number(q.get('abstand') ?? 10), seed: Number(q.get('seed') ?? 5), quiz });
  const start = Number(q.get('serie') ?? 0);
  if (start) {
    sim.streak = start;
    sim.bestStreak = start;
  }
  const powers = (q.get('power') ?? '').split(',').filter(Boolean).map((p) => ({ kind: p.split('@')[0] as PowerKind, at: Number(p.split('@')[1]) }));
  const tunnels = (q.get('tunnel') ?? '').split(',').filter(Boolean).map((t) => t.split('-').map(Number));
  const right = q.get('antworten') ?? 'correct';
  const log: string[] = [];
  let stepT = 0;
  let foot: 1 | 2 = 1;
  const DT = 1 / 60;
  let t = 0;
  let over = false;
  const frame = () => {
    if (scene === 'menue') {
      if (t === 0) sfx.setScene('menu');
      sfx.update(soundState(sim, false, 0, DT));
      return;
    }
    if (t === 0) sfx.begin();
    for (const p of powers)
      if (p.at >= 0 && t >= p.at) {
        p.at = -1;
        sim.power[p.kind] = POWER[p.kind].duration;
        if (fx) cue(sfx, { type: 'power', kind: p.kind } as never, sim);
        log.push(`${t.toFixed(2)} Power-up ${p.kind}`);
      }
    if (!over) {
      autopilotStep(sim, (x) => (right === 'correct' ? x.correctIndex : (x.correctIndex + 1) % 3));
      if (q.get('sturz') && t > Number(q.get('sturz'))) {
        over = true;
        sfx.crash();
        sfx.finish();
        log.push(`${t.toFixed(2)} Sturz und Ende`);
      }
    }
    if (!over) sim.step(DT);
    for (const e of sim.events) {
      if (e.type !== 'gate-armed') log.push(`${t.toFixed(2)} ${e.type}${e.type === 'runner' ? ` ${e.e}` : ''}${e.type === 'answer' ? ` Serie ${sim.streak}` : ''}`);
      if (fx) cue(sfx, e, sim);
    }
    sim.events.length = 0;
    const r = sim.runner;
    stepT += DT * sim.timeScale;
    if (!over && stepT > 0.27 && !r.airborne && !r.sliding) {
      stepT = 0;
      foot = foot === 1 ? 2 : 1;
      if (fx) sfx.step(foot);
    }
    sfx.update(soundState(sim, tunnels.some(([a, b]) => t >= a && t < b), 0, DT));
  };
  // alle 1/60 s anhalten und das Spiel einen Schritt weiterdrehen (Haltepunkte liegen auf 128er-Blöcken)
  const at = (k: number) => (Math.round((k * DT * RATE) / 128) * 128) / RATE;
  const total = Math.floor((len - 0.05) / DT);
  const plan = (k: number) => {
    if (k >= total) return;
    void ctx.suspend(at(k)).then(() => {
      t = k * DT;
      frame();
      plan(k + 1);
      void ctx.resume();
    });
  };
  plan(0);
  const out = await ctx.startRendering();
  const l = out.getChannelData(0);
  const rr = out.getChannelData(1);
  const pcm = new Float32Array(l.length * 2);
  for (let i = 0; i < l.length; i++) {
    pcm[i * 2] = l[i];
    pcm[i * 2 + 1] = rr[i];
  }
  const w = window as unknown as { __log: string[]; __pcm: () => string; __teile: number; __fertig: boolean };
  const bytes = new Uint8Array(pcm.buffer);
  const PART = 3 << 20;
  let next = 0;
  w.__log = log;
  w.__teile = Math.ceil(bytes.length / PART);
  w.__pcm = () => {
    const part = bytes.subarray(next, (next += PART));
    let s = '';
    for (let i = 0; i < part.length; i += 0x8000) s += String.fromCharCode(...part.subarray(i, i + 0x8000));
    return btoa(s);
  };
  w.__fertig = true;
}
void main().catch((e) => console.error('FEHLER', e));
