// Geschwindigkeitsboost und Zeitlupe nach großen Serien.
import { describe, expect, it } from 'vitest';
import { autopilotStep } from '../../src/game/autopilot';
import { BOOST, LANE_X, POWER, SLOWMO, TEMPO, speedAt, streakMoment } from '../../src/game/config';
import type { Question, QuizProvider } from '../../src/game/quiz';
import { GameSim } from '../../src/game/sim';
import type { Tempo } from '../../src/vocab/types';

const quiz = (): QuizProvider => {
  let n = 0;
  return {
    next: (): Question => ({ caption: 'Was bedeutet', prompt: `w${n}`, answers: ['a', 'b', 'c'], correctIndex: n++ % 3 }),
    answered() {},
  };
};
const make = (seed: number, tempo: Tempo = 'normal') => new GameSim({ tempo, interval: 10, seed, quiz: quiz(), keepPath: true, lives: 99 });
const DT = 1 / 60;

describe('Geschwindigkeitsboost', () => {
  it('macht die Figur wirklich schneller und lässt danach wieder nach', () => {
    const plain = new GameSim({ tempo: 'normal', interval: 10, seed: 4, quiz: null, obstacles: false });
    const fast = new GameSim({ tempo: 'normal', interval: 10, seed: 4, quiz: null, obstacles: false });
    fast.activate('boost');
    let top = 0;
    for (let i = 0; i < POWER.boost.duration * 60; i++) {
      plain.step(DT);
      fast.step(DT);
      top = Math.max(top, fast.speed / plain.speed);
    }
    expect(fast.P / plain.P).toBeGreaterThan(1.2);
    // Antritt am Anfang kräftiger als das Dauertempo
    expect(top).toBeGreaterThan(BOOST.pace + 0.05);
    expect(top).toBeLessThan(BOOST.pace + BOOST.burst);
    for (let i = 0; i < 180; i++) fast.step(DT);
    expect(fast.pace).toBe(1);
    expect(fast.power.boost).toBe(0);
  });

  it('das Tempo bleibt unter der Obergrenze – auch spät im schnellen Lauf', () => {
    const sim = new GameSim({ tempo: 'fast', interval: 10, seed: 2, quiz: null, obstacles: false });
    for (let i = 0; i < 60 * 400; i++) {
      if (i % 300 === 0) sim.activate('boost');
      sim.step(DT);
      expect(sim.speed).toBeLessThan(Math.max(BOOST.limit, speedAt(sim.t, TEMPO.fast) * BOOST.asked) + 0.6);
    }
  });

  it('mit Dauerboost bleibt der Weg schaffbar, und vor den Toren ist genauso viel Zeit zum Lesen', () => {
    for (const tempo of ['relaxed', 'normal', 'fast'] as Tempo[]) {
      for (let seed = 1; seed <= 6; seed++) {
        const sim = make(seed, tempo);
        let asked = 0;
        const leads: number[] = [];
        for (let i = 0; i < 60 * 150; i++) {
          sim.power.boost = 5;
          autopilotStep(sim, (q) => q.correctIndex);
          sim.step(DT);
          for (const e of sim.events) {
            expect(e.type === 'crash' ? `Sturz bei ${sim.P.toFixed(0)} m, seed ${seed}, ${tempo}` : '').toBe('');
            if (e.type === 'question') asked = sim.t;
            if (e.type === 'answer') leads.push(sim.t - asked);
          }
          sim.events.length = 0;
        }
        expect(leads.length).toBeGreaterThan(9);
        for (const l of leads) {
          expect(l).toBeGreaterThan(5);
          expect(l).toBeLessThan(5.7);
        }
      }
    }
  });
});

describe('Zeitlupe nach großen Serien', () => {
  it('kommt bei 10, 20 und 30, danach nur noch alle 50', () => {
    const hits = Array.from({ length: 160 }, (_, i) => i).filter((n) => streakMoment(n));
    expect(hits).toEqual([10, 20, 30, 50, 100, 150]);
    expect([10, 20, 30].map((n) => streakMoment(n)!.stage)).toEqual([1, 2, 3]);
  });

  it('ist kurz, steigert sich, endet im normalen Tempo – und danach laufen die Fragen weiter', () => {
    const sim = make(3);
    const seen: { streak: number; real: number; slowest: number }[] = [];
    let cur: (typeof seen)[number] | null = null;
    const asks: number[] = [];
    for (let i = 0; i < 60 * 345; i++) {
      autopilotStep(sim, (q) => q.correctIndex);
      sim.step(DT);
      for (const e of sim.events) {
        if (e.type === 'moment') seen.push((cur = { streak: e.moment.streak, real: 0, slowest: 1 }));
        if (e.type === 'question') asks.push(sim.clock);
        expect(e.type).not.toBe('crash');
      }
      sim.events.length = 0;
      if (sim.moment && cur) {
        cur.real += DT;
        cur.slowest = Math.min(cur.slowest, sim.timeScale);
      }
      if (!sim.moment) expect(sim.timeScale).toBe(1);
    }
    expect(seen.map((s) => s.streak)).toEqual([10, 20, 30]);
    for (const s of seen) {
      expect(s.real).toBeLessThan(2.7);
      expect(s.real).toBeGreaterThan(1.5);
      expect(s.slowest).toBeLessThan(0.35);
    }
    expect(seen[2].slowest).toBeLessThan(seen[0].slowest);
    expect(seen[2].real).toBeGreaterThan(seen[0].real);
    // die Fragen kommen weiter im gewohnten Abstand (die Zeitlupe verschiebt sie höchstens um ihre eigene Dauer)
    const gaps = asks.slice(1).map((t, i) => t - asks[i]);
    expect(Math.max(...gaps)).toBeLessThan(13);
    expect(Math.min(...gaps)).toBeGreaterThan(8.5);
  });

  it('die Steuerung bleibt in der Zeitlupe direkt, und niemand läuft in ein Hindernis', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const sim = make(seed);
      sim.streak = 9;
      let t = -1;
      let from = 0;
      let reached = -1;
      for (let i = 0; i < 60 * 40 && reached < 0; i++) {
        if (t < 0) autopilotStep(sim, (q) => q.correctIndex);
        sim.step(DT);
        for (const e of sim.events) expect(e.type).not.toBe('crash');
        sim.events.length = 0;
        if (sim.moment && sim.timeScale < 0.35 && t < 0) {
          // mitten in der Zeitlupe die Spur wechseln
          t = sim.clock;
          from = sim.runner.lane;
          sim.input(from === 0 ? 'right' : 'left');
        }
        if (t >= 0 && Math.abs(sim.runner.x - LANE_X[sim.runner.lane]) < 0.25) reached = sim.clock - t;
      }
      expect(reached).toBeGreaterThan(0);
      // in normalem Tempo dauert derselbe Wechsel etwa 0,27 s
      expect(reached).toBeLessThan(0.27 / SLOWMO.steer + 0.06);
    }
  });

  it('eine falsche Antwort löst keine Feier aus, sondern den ruhigen Lernmoment', () => {
    const sim = make(5);
    sim.streak = 9;
    let moments = 0;
    for (let i = 0; i < 60 * 20; i++) {
      autopilotStep(sim, (q) => (q.correctIndex + 1) % 3);
      sim.step(DT);
      moments += sim.events.filter((e) => e.type === 'moment').length;
      sim.events.length = 0;
    }
    expect(sim.wrong).toBeGreaterThan(0);
    expect(moments).toBe(0);
    expect(sim.timeScale).toBe(1);
  });
});
