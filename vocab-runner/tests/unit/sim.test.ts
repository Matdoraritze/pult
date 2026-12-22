import { describe, expect, it } from 'vitest';
import { autopilotStep } from '../../src/game/autopilot';
import { PLAYER } from '../../src/game/config';
import type { Question, QuizProvider } from '../../src/game/quiz';
import { GameSim } from '../../src/game/sim';
import { SPEC } from '../../src/game/track';
import type { Tempo } from '../../src/vocab/types';

function provider(answerCorrectly: () => boolean, log: { asked: number }): QuizProvider {
  let n = 0;
  return {
    next(): Question {
      log.asked++;
      n++;
      return { caption: 'Was bedeutet das englische Wort', prompt: `w${n}`, answers: ['a', 'b', 'c'], correctIndex: n % 3, meta: { ok: answerCorrectly() } };
    },
    answered() {},
  };
}

const autopilot = autopilotStep;

function run(seed: number, tempo: Tempo, seconds: number, interval = 10) {
  const log = { asked: 0 };
  const sim = new GameSim({ tempo, interval, seed, quiz: provider(() => true, log), keepPath: true, lives: 99 });
  const questions: number[] = [];
  const answers: number[] = [];
  /** Zeitpunkte, zu denen der Geschwindigkeitsboost lief */
  const boosted: number[] = [];
  let crashes = 0;
  let bumps = 0;
  const dt = 1 / 60;
  for (let i = 0; i < seconds / dt; i++) {
    autopilot(sim, (q) => q.correctIndex);
    sim.step(dt);
    if (sim.pace > 1) boosted.push(sim.clock);
    for (const e of sim.events) {
      if (e.type === 'crash') crashes++;
      if (e.type === 'bump') bumps++;
      if (e.type === 'question') questions.push(sim.clock);
      if (e.type === 'answer') answers.push(sim.clock);
    }
    sim.events.length = 0;
  }
  return { sim, crashes, bumps, questions, answers, boosted };
}

describe('Spielablauf', () => {
  it('der erzeugte Weg ist mit sauberem Spiel ohne Sturz schaffbar', () => {
    for (const tempo of ['relaxed', 'normal', 'fast'] as Tempo[]) {
      for (let seed = 1; seed <= 12; seed++) {
        const { crashes, bumps, sim } = run(seed, tempo, 200);
        expect(crashes, `Sturz bei seed ${seed}, Tempo ${tempo}, Strecke ${sim.P.toFixed(0)}`).toBe(0);
        expect(bumps, `Anstoßen bei seed ${seed}`).toBe(0);
        expect(sim.P).toBeGreaterThan(2000);
      }
    }
  });

  it('Fragen erscheinen etwa im eingestellten Abstand, Tore folgen nach der Vorlaufzeit', () => {
    for (const interval of [8, 10, 15]) {
      const { questions, answers, boosted } = run(7, 'normal', 150, interval);
      expect(questions.length).toBeGreaterThan(150 / interval - 3);
      let plain = 0;
      questions.slice(1).forEach((t, i) => {
        // mit Geschwindigkeitsboost ist die Figur etwas früher am nächsten Tor (höchstens um ein Fünftel)
        const fast = boosted.some((b) => b > questions[i] && b < t);
        if (!fast) plain++;
        expect(t - questions[i]).toBeGreaterThan(fast ? interval * 0.8 : interval - 1.5);
        expect(t - questions[i]).toBeLessThan(interval + 1.5);
      });
      expect(plain).toBeGreaterThan(3);
      expect(questions[0]).toBeLessThan(Math.min(7, interval) + 1.5);
      for (let i = 0; i < answers.length; i++) {
        const lead = answers[i] - questions[i];
        expect(lead).toBeGreaterThan(4.5);
        expect(lead).toBeLessThan(6.5);
      }
    }
  });

  it('vor und nach den Toren stehen keine Hindernisse', () => {
    const sim = new GameSim({ tempo: 'fast', interval: 8, seed: 3, quiz: provider(() => true, { asked: 0 }), keepPath: true });
    const seen = new Map<number, { kind: string; lane: number; s: number; len: number; k: number }>();
    const zones = new Map<number, { s: number; s0: number; s1: number }>();
    for (let i = 0; i < 60 * 120; i++) {
      autopilot(sim, (q) => q.correctIndex);
      sim.step(1 / 60);
      sim.events.length = 0;
      for (const o of sim.spawner.obstacles) seen.set(o.id, o);
      for (const g of sim.plan.gates) zones.set(g.id, { s: g.s, ...sim.plan.zoneOf(g) });
    }
    let checked = 0;
    for (const z of zones.values()) {
      if (z.s > sim.P) continue;
      for (const o of seen.values()) {
        // aus Sicht der Figur belegter Bereich; fahrende Bahnen sind kürzer „sichtbar“ (kommen entgegen)
        const far = o.k ? o.s + o.len / (1 + o.k) : o.s + o.len;
        expect(o.s >= z.s1 || far <= z.s0, `Hindernis ${o.kind} bei ${o.s.toFixed(1)} in Torzone ${z.s0.toFixed(1)}–${z.s1.toFixed(1)}`).toBe(true);
        // fahrende Bahnen dürfen nie durch ein Tor fahren
        if (o.k) expect(z.s < o.s - 2 || z.s > o.s + o.len + o.k * 200, 'Bahn fährt durch ein Tor').toBe(true);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('falsche Antwort löst Lernmoment (Zeitlupe) aus, richtige Antwort Bonusmünzen', () => {
    let wrong = true;
    const sim = new GameSim({ tempo: 'normal', interval: 10, seed: 5, quiz: provider(() => true, { asked: 0 }), lives: 99 });
    let slowSeen = false;
    let bonus = 0;
    for (let i = 0; i < 60 * 40; i++) {
      autopilot(sim, (q) => (wrong ? (q.correctIndex + 1) % 3 : q.correctIndex));
      sim.step(1 / 60);
      for (const e of sim.events) if (e.type === 'answer') wrong = !wrong;
      sim.events.length = 0;
      if (sim.timeScale < 0.5) slowSeen = true;
      bonus = Math.max(bonus, sim.spawner.coins.filter((c) => c.bonus).length);
    }
    expect(sim.wrong).toBeGreaterThan(0);
    expect(sim.correct).toBeGreaterThan(0);
    expect(slowSeen).toBe(true);
    expect(bonus).toBeGreaterThan(0);
  });

  it('frontaler Aufprall kostet ein Leben, danach geht es weiter; ohne Leben ist Schluss', () => {
    const sim = new GameSim({ tempo: 'normal', interval: 10, seed: 9, quiz: null, lives: 2 });
    let crashes = 0;
    let over = false;
    for (let i = 0; i < 60 * 120 && !over; i++) {
      sim.step(1 / 60); // niemand steuert → früher oder später ein Hindernis
      for (const e of sim.events) {
        if (e.type === 'crash') crashes++;
        if (e.type === 'over') over = true;
      }
      sim.events.length = 0;
    }
    expect(crashes).toBe(2);
    expect(over).toBe(true);
    expect(sim.lives).toBe(0);
  });

  it('Trefferboxen: über eine Schranke springen, unter einem Balken rutschen', () => {
    expect(SPEC.barrier.y1).toBeLessThan(1.5);
    expect(SPEC.overhead.y0).toBeGreaterThan(PLAYER.slideHeight);
    expect(SPEC.overhead.y0).toBeLessThan(PLAYER.height);
  });
});
