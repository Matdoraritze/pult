// Überlegungsphase vor den Toren und die Regeln der Spielmodi – im echten Spielablauf durchgespielt.
import { describe, expect, it } from 'vitest';
import { autopilotStep } from '../../src/game/autopilot';
import { BOSS, FINISH_TIME, LANE_X, THINK, bossDamage, type RunRules } from '../../src/game/config';
import type { Question, QuizProvider } from '../../src/game/quiz';
import { GameSim, type SimEvent } from '../../src/game/sim';
import type { Tempo } from '../../src/vocab/types';

const provider = (): QuizProvider => {
  let n = 0;
  return { next: (): Question => ({ caption: '', prompt: `w${++n}`, answers: ['a', 'b', 'c'], correctIndex: n % 3 }), answered() {} };
};
const make = (o: { seed?: number; tempo?: Tempo; rules?: RunRules; think?: number; lives?: number } = {}) =>
  new GameSim({ tempo: o.tempo ?? 'normal', interval: 8, seed: o.seed ?? 3, quiz: provider(), think: o.think ?? 7, rules: o.rules, lives: o.lives });

const DT = 1 / 60;
/** Laufen lassen, bis pred gilt; sammelt alle Ereignisse. */
function until(sim: GameSim, pred: (e: SimEvent[]) => boolean, opts: { pick?: (q: Question) => number; patience?: number; max?: number } = {}) {
  const log: SimEvent[] = [];
  for (let i = 0; i < (opts.max ?? 400) / DT; i++) {
    if (sim.state === 'running') autopilotStep(sim, opts.pick ?? ((q) => q.correctIndex), opts.patience ?? Infinity);
    sim.step(DT);
    const now = [...sim.events];
    log.push(...now);
    sim.events.length = 0;
    if (pred(now)) return log;
  }
  throw new Error('nicht erreicht');
}
const has = (type: SimEvent['type']) => (e: SimEvent[]) => e.some((x) => x.type === type);

describe('Überlegungsphase', () => {
  it('hält bei jedem Tempo weich vor den Toren an und zeigt vorher die Frage', () => {
    for (const tempo of ['relaxed', 'normal', 'fast'] as Tempo[]) {
      for (let seed = 1; seed <= 6; seed++) {
        const sim = make({ tempo, seed, lives: 99 });
        const log = until(sim, has('hold'));
        expect(log.some((e) => e.type === 'question')).toBe(true);
        const gate = sim.hold!.gate;
        expect(gate.s - sim.P).toBeGreaterThan(THINK.stop - 0.2);
        expect(gate.s - sim.P).toBeLessThan(THINK.stop + 0.2);
        expect(sim.speed).toBe(0);
        expect(sim.lives).toBe(99);
      }
    }
  });

  it('bremst ohne Ruck: Das Tempo ändert sich nie sprunghaft', () => {
    const sim = make();
    let last = sim.speed;
    let worst = 0;
    for (let i = 0; i < 60 * 60; i++) {
      autopilotStep(sim, (q) => q.correctIndex, 1);
      sim.step(DT);
      sim.events.length = 0;
      if (sim.timeScale === 1) worst = Math.max(worst, last - sim.speed);
      last = sim.speed;
    }
    // höchstens 24 m/s² – darüber wirkt das Anhalten wie ein Aufprall
    expect(worst).toBeLessThan(24 * DT);
  });

  it('dauert ohne Tippen genau sieben Sekunden und läuft dann von selbst weiter', () => {
    const sim = make();
    until(sim, has('hold'));
    const from = sim.clock;
    const P = sim.P;
    const log = until(sim, has('go'));
    expect(sim.clock - from).toBeGreaterThan(6.97);
    expect(sim.clock - from).toBeLessThan(7.05);
    expect(sim.P - P).toBeLessThan(0.3);
    expect(log.filter((e) => e.type === 'tick').map((e) => (e as { left: number }).left)).toEqual([3, 2, 1]);
    expect(log.find((e) => e.type === 'go')).toMatchObject({ tapped: false });
    until(sim, has('answer'), { max: 4 });
  });

  it('ein Tippen beendet sie sofort – die Figur läuft durch das gerade gewählte Tor', () => {
    for (const lane of [0, 1, 2]) {
      const sim = make({ seed: 5 });
      until(sim, has('hold'));
      const gate = sim.hold!.gate;
      while (sim.runner.lane !== lane) sim.input(sim.runner.lane < lane ? 'right' : 'left');
      for (let i = 0; i < 30; i++) sim.step(DT);
      expect(sim.runner.x).toBeCloseTo(LANE_X[lane], 1);
      expect(sim.speed).toBe(0);
      const at = sim.clock;
      expect(sim.go()).toBe(true);
      expect(sim.hold).toBeNull();
      sim.step(DT);
      expect(sim.speed).toBeGreaterThan(0);
      for (let i = 0; i < 180 && gate.state !== 'passed'; i++) sim.step(DT);
      expect(gate.state).toBe('passed');
      expect(gate.chosen).toBe(lane);
      expect(sim.clock - at).toBeLessThan(1.4);
      // schnell entschieden gibt einen Bonus
      expect(gate.quick).toBeGreaterThan(0.85);
      expect(sim.go()).toBe(false);
    }
  });

  it('auch nach dem Weiterlaufen lässt sich die Spur noch wechseln', () => {
    const sim = make();
    until(sim, has('hold'));
    const gate = sim.hold!.gate;
    until(sim, has('go'), { pick: () => 1 });
    sim.input('left');
    for (let i = 0; i < 240 && gate.state !== 'passed'; i++) sim.step(DT);
    expect(gate.chosen).toBe(0);
  });

  it('hält Uhren an: Power-ups laufen nicht ab und die Schwierigkeit steigt nicht', () => {
    const sim = make();
    until(sim, has('hold'));
    sim.activate('magnet');
    const [t, left, score] = [sim.t, sim.power.magnet, sim.score];
    for (let i = 0; i < 60 * 5; i++) sim.step(DT);
    expect(sim.hold).not.toBeNull();
    expect([sim.t, sim.power.magnet, sim.score]).toEqual([t, left, score]);
  });

  it('Springen heißt im Stand „los“, Rutschen tut nichts', () => {
    const sim = make();
    until(sim, has('hold'));
    sim.input('slide');
    sim.step(DT);
    expect(sim.hold).not.toBeNull();
    expect(sim.runner.sliding).toBe(false);
    sim.input('jump');
    expect(sim.hold).toBeNull();
    expect(sim.runner.airborne).toBe(false);
  });

  it('abgeschaltet läuft alles wie bisher ohne Halt', () => {
    const sim = make({ think: 0 });
    const log = until(sim, has('answer'));
    expect(log.some((e) => e.type === 'hold')).toBe(false);
  });

  it('ein ganzer Lauf bleibt mit sauberem Spiel sturzfrei', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const sim = make({ seed, tempo: seed % 2 ? 'normal' : 'fast' });
      for (let i = 0; i < 150 / DT; i++) {
        autopilotStep(sim, (q) => q.correctIndex, 0.4);
        sim.step(DT);
        sim.events.length = 0;
      }
      expect(sim.lives, `seed ${seed}`).toBe(3);
      expect(sim.correct).toBeGreaterThan(8);
      expect(sim.wrong).toBe(0);
    }
  });
});

describe('Spielmodi', () => {
  it('Prüfung: feste Fragenzahl, keine Hindernisse, keine Leben, keine Verräter', () => {
    const sim = make({ rules: { questions: 6, quiet: true, secret: true, lives: Infinity } });
    const log = until(sim, has('over'), { pick: (q) => (q.correctIndex + (q.prompt === 'w2' ? 1 : 0)) % 3, patience: 0.2 });
    expect(sim.answers).toHaveLength(6);
    expect([sim.correct, sim.wrong]).toEqual([5, 1]);
    expect(sim.spawner.obstacles).toHaveLength(0);
    expect(sim.coins).toBe(0);
    for (const t of ['combo', 'moment', 'combo-lost', 'crash', 'power'] as const) expect(log.some((e) => e.type === t), t).toBe(false);
    expect(log.filter((e) => e.type === 'finish')).toEqual([{ type: 'finish', won: true }]);
  });

  it('Zeitrennen: Die Uhr läuft auch beim Überlegen, falsche Antworten kosten Zeit', () => {
    const sim = make({ rules: { seconds: 40, penalty: 5, lives: Infinity } });
    until(sim, has('hold'));
    const left = sim.timeLeft!;
    for (let i = 0; i < 120; i++) sim.step(DT);
    expect(left - sim.timeLeft!).toBeCloseTo(2, 1);
    sim.go();
    const g = sim.plan.gates.find((x) => x.state === 'asked')!;
    sim.runner.lane = (g.question!.correctIndex + 1) % 3;
    const before = sim.timeLeft!;
    const at = sim.clock;
    until(sim, has('answer'), { pick: () => sim.runner.lane, max: 5 });
    expect(before - sim.timeLeft!).toBeCloseTo(5 + (sim.clock - at), 1);
    until(sim, has('over'));
    expect(sim.timeLeft).toBe(0);
  });

  it('Etappe mit Ziel: endet nach genug richtigen Antworten, die Figur läuft aus', () => {
    const sim = make({ rules: { goal: 3 } });
    until(sim, has('finish'), { patience: 0.2 });
    expect(sim.correct).toBe(3);
    expect(sim.won).toBe(true);
    const [at, P] = [sim.clock, sim.P];
    until(sim, has('over'));
    expect(sim.clock - at).toBeCloseTo(FINISH_TIME, 1);
    expect(sim.P).toBeGreaterThan(P + 2);
    expect(sim.speed).toBeLessThan(1);
  });

  it('Boss: Treffer schaden, Serien und schnelle Antworten stärker', () => {
    expect(bossDamage(1, 0)).toBe(BOSS.hit);
    expect(bossDamage(4, 0)).toBeGreaterThan(bossDamage(1, 0));
    expect(bossDamage(4, 1)).toBeGreaterThan(bossDamage(4, 0));
    const sim = make({ rules: { boss: 100, wrongCostsLife: true } });
    const log = until(sim, has('over'), { patience: 0.2 });
    const hits = log.filter((e): e is Extract<SimEvent, { type: 'boss-hit' }> => e.type === 'boss-hit');
    expect(hits.length).toBeGreaterThanOrEqual(4);
    expect(hits.length).toBeLessThanOrEqual(8);
    expect(hits[hits.length - 1].left).toBe(0);
    expect(log.some((e) => e.type === 'boss-down')).toBe(true);
    expect(sim.won).toBe(true);
  });

  it('Boss: Drei falsche Antworten verlieren den Kampf', () => {
    const sim = make({ rules: { boss: 100, wrongCostsLife: true } });
    const log = until(sim, has('over'), { pick: (q) => (q.correctIndex + 1) % 3, patience: 0.2 });
    expect(log.filter((e) => e.type === 'boss-strike')).toHaveLength(3);
    expect(sim.won).toBe(false);
    expect(sim.bossHp).toBe(100);
  });

  it('Schatzsuche: Schlüssel und richtige Antwort öffnen die Truhe', () => {
    const sim = make({ rules: { treasure: true, chests: 3 }, seed: 11 });
    const log = until(sim, has('over'), { patience: 0.2 });
    expect(sim.chestsOpened).toBe(3);
    expect(sim.won).toBe(true);
    const keys = log.filter((e) => e.type === 'key').length;
    expect(keys).toBeGreaterThanOrEqual(3);
    for (const e of log) if (e.type === 'chest') expect(Math.abs(e.chest.x)).toBeCloseTo(1.25, 2);
  });

  it('Schatzsuche: ohne Schlüssel bleibt die Truhe zu', () => {
    const sim = make({ rules: { treasure: true, chests: 3 }, seed: 11 });
    sim.spawner.keys.length = 0;
    const log = until(sim, has('chest-locked'), { patience: 0.2 });
    expect(log.some((e) => e.type === 'chest-open')).toBe(false);
  });
});
