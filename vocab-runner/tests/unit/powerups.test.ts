import { describe, expect, it } from 'vitest';
import { autopilotStep } from '../../src/game/autopilot';
import { CHARACTERS, characterById, DEFAULT_CHARACTER } from '../../src/game/characters';
import { comboBonus, LIVES, MAGNET_RANGE, nextComboAt, POWER, POWER_FACTOR, POWER_KINDS, POWER_SPAWN, prevComboAt, SCORE, type PowerKind } from '../../src/game/config';
import type { Question, QuizProvider } from '../../src/game/quiz';
import { GameSim, type SimEvent } from '../../src/game/sim';
import { SPEC, type Obstacle } from '../../src/game/track';

const DT = 1 / 60;

/** Fragen, deren richtige Antwort immer in der mittleren Spur steht. */
const quiz = (): QuizProvider => {
  let n = 0;
  return { next: (): Question => ({ caption: '', prompt: `w${++n}`, answers: ['a', 'b', 'c'], correctIndex: 1, meta: null }), answered() {} };
};

/** Freie Strecke: keine Hindernisse, keine Münzen – alles Weitere legt der Test selbst hin. */
const open = (withQuiz = false, lives = LIVES) => new GameSim({ tempo: 'normal', interval: 10, seed: 3, quiz: withQuiz ? quiz() : null, obstacles: false, lives });

function advance(sim: GameSim, seconds: number, each?: (sim: GameSim) => void): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    each?.(sim);
    sim.step(DT);
    events.push(...sim.events);
    sim.events.length = 0;
  }
  return events;
}

const put = (sim: GameSim, kind: PowerKind, ahead: number, lane = 1) => sim.spawner.powerups.push({ id: 9000 + sim.spawner.powerups.length, kind, s: sim.P + ahead, lane, y: 1.15, taken: false });
const coinAt = (sim: GameSim, ahead: number, lane = 1) => sim.spawner.coins.push({ id: 8000 + sim.spawner.coins.length + Math.round(sim.P * 1000), s: sim.P + ahead, lane, y: 0.95, taken: false });
const barrier = (sim: GameSim, ahead: number, lane = 1): Obstacle => {
  const o: Obstacle = { id: 7000 + Math.round((sim.P + ahead) * 100), kind: 'tram', lane, s: sim.P + ahead, len: SPEC.tram.len, k: 0, variant: 0, hit: false };
  sim.spawner.obstacles.push(o);
  return o;
};
const count = (events: SimEvent[], type: SimEvent['type']) => events.filter((e) => e.type === type).length;

describe('Power-ups', () => {
  it('liegen regelmäßig, abwechslungsreich und ohne Hindernis davor auf dem freien Weg', () => {
    const kinds = new Set<PowerKind>();
    for (let seed = 1; seed <= 8; seed++) {
      const sim = new GameSim({ tempo: 'normal', interval: 10, seed, quiz: quiz(), keepPath: true, lives: 99 });
      const seen = new Map<number, { s: number; lane: number; kind: PowerKind }>();
      const obstacles = new Map<number, Obstacle>();
      advance(sim, 200, (s) => {
        autopilotStep(s, (q) => q.correctIndex);
        for (const p of s.spawner.powerups) seen.set(p.id, p);
        for (const o of s.spawner.obstacles) obstacles.set(o.id, o);
      });
      const list = [...seen.values()].sort((a, b) => a.s - b.s);
      expect(list.length, `seed ${seed}`).toBeGreaterThan(5);
      expect(list[0].s).toBeGreaterThan(POWER_SPAWN.first);
      expect(list[0].s, `erstes Power-up bei seed ${seed}`).toBeLessThan(500);
      for (let i = 1; i < list.length; i++) expect(list[i].s - list[i - 1].s).toBeGreaterThan(POWER_SPAWN.gapMin * 0.9);
      for (const p of list) {
        kinds.add(p.kind);
        for (const o of obstacles.values()) if (o.lane === p.lane && !o.k) expect(p.s > o.s + o.len || p.s < o.s - 1, `Power-up steckt bei seed ${seed} in ${o.kind}`).toBe(true);
      }
      // der Läufer folgt dem Weg und sammelt sie dabei wirklich ein
      expect(sim.powerupsCollected, `seed ${seed}`).toBeGreaterThan(3);
    }
    expect(kinds).toEqual(new Set(POWER_KINDS));
  });

  it('werden nur in der eigenen Spur eingesammelt', () => {
    const sim = open();
    put(sim, 'boost', 6, 0);
    const ev = advance(sim, 1);
    expect(count(ev, 'power')).toBe(0);
    expect(sim.power.boost).toBe(0);
  });

  it('wirken genau so lange wie angegeben und melden ihr Ende einmal', () => {
    for (const kind of POWER_KINDS) {
      const sim = open();
      put(sim, kind, 5);
      let on = -1;
      let off = -1;
      const ev = advance(sim, POWER[kind].duration + 3, (s) => {
        if (s.power[kind] > 0 && on < 0) on = s.t;
        if (on >= 0 && s.power[kind] === 0 && off < 0) off = s.t;
      });
      expect(count(ev, 'power'), kind).toBe(1);
      expect(sim.powerupsCollected).toBe(1);
      expect(off - on, kind).toBeGreaterThan(POWER[kind].duration - 0.1);
      expect(off - on, kind).toBeLessThan(POWER[kind].duration + 0.1);
      expect(ev.filter((e) => e.type === 'power-end')).toEqual([{ type: 'power-end', kind, used: false }]);
    }
  });

  it('erneutes Einsammeln startet die Zeit neu (sie addiert sich nicht)', () => {
    const sim = open();
    sim.activate('magnet');
    advance(sim, 6);
    expect(sim.power.magnet).toBeCloseTo(POWER.magnet.duration - 6, 1);
    put(sim, 'magnet', 2);
    advance(sim, 0.5);
    expect(sim.power.magnet).toBeLessThanOrEqual(POWER.magnet.duration);
    expect(sim.power.magnet).toBeGreaterThan(POWER.magnet.duration - 0.6);
  });

  it('Magnet zieht Münzen aus allen Spuren an – ohne ihn nur die eigene Spur', () => {
    for (const on of [false, true]) {
      const sim = open();
      for (const lane of [0, 1, 2]) for (let i = 0; i < 4; i++) coinAt(sim, 6 + i * 2, lane);
      if (on) sim.activate('magnet');
      const ev = advance(sim, 2);
      expect(sim.coins).toBe(on ? 12 : 4);
      expect(sim.magnetCoins > 0).toBe(on);
      if (on) expect(ev.some((e) => e.type === 'coin' && e.magnet && e.coin.lane === 0)).toBe(true);
    }
  });

  it('Magnet reicht nur bis zur festgelegten Entfernung', () => {
    const sim = open();
    sim.activate('magnet');
    coinAt(sim, MAGNET_RANGE.ahead + 2, 0);
    sim.step(1 / 120);
    expect(sim.coins).toBe(0);
    advance(sim, 0.6);
    expect(sim.coins).toBe(1);
  });

  it('Schild fängt genau einen Aufprall ab und ist dann verbraucht', () => {
    const sim = open();
    sim.activate('shield');
    const first = barrier(sim, 8);
    const ev = advance(sim, 1.2);
    expect(count(ev, 'shield-hit')).toBe(1);
    expect(ev.filter((e) => e.type === 'power-end')).toEqual([{ type: 'power-end', kind: 'shield', used: true }]);
    expect(count(ev, 'crash')).toBe(0);
    expect(sim.lives).toBe(LIVES);
    expect(sim.power.shield).toBe(0);
    expect(sim.shieldSaves).toBe(1);
    expect(sim.spawner.obstacles).not.toContain(first);
    // der nächste Aufprall kostet wieder ein Leben
    advance(sim, 0.5);
    barrier(sim, 8);
    const next = advance(sim, 1.2);
    expect(count(next, 'crash')).toBe(1);
    expect(sim.lives).toBe(LIVES - 1);
  });

  it('Münzen ×2 und Geschwindigkeitsboost verändern genau das, was sie sollen', () => {
    const plain = open();
    const double = open();
    const boost = open();
    double.activate('double');
    boost.activate('boost');
    for (const sim of [plain, double, boost]) {
      for (let i = 0; i < 5; i++) coinAt(sim, 5 + i * 2);
      advance(sim, 2);
    }
    expect([plain.coins, double.coins, boost.coins]).toEqual([5, 5 * POWER_FACTOR.double, 5]);
    expect(plain.P).toBeCloseTo(double.P, 6);
    expect(double.score - plain.score).toBeCloseTo(5 * SCORE.coin, 6);
    // Boost: spürbar weiter in derselben Zeit – und jeder Meter und jede Münze zählt doppelt
    expect(boost.P).toBeGreaterThan(plain.P * 1.15);
    expect(plain.score).toBeCloseTo(plain.P * SCORE.perMeter + 5 * SCORE.coin, 6);
    expect(boost.score).toBeCloseTo((boost.P * SCORE.perMeter + 5 * SCORE.coin) * POWER_FACTOR.boost, 6);
  });
});

describe('Combos', () => {
  it('Stufen bei 3, 5 und 10, danach alle 5', () => {
    const at = Array.from({ length: 31 }, (_, i) => i).filter((n) => comboBonus(n));
    expect(at).toEqual([3, 5, 10, 15, 20, 25, 30]);
    expect([3, 5, 10].map((n) => comboBonus(n)!.level)).toEqual([1, 2, 3]);
    expect(comboBonus(5)!.points).toBeGreaterThan(comboBonus(3)!.points);
    expect(comboBonus(10)!.points).toBeGreaterThan(comboBonus(5)!.points);
  });

  it('Fortschrittsanzeige liegt immer zwischen zwei Stufen', () => {
    for (let n = 0; n <= 40; n++) {
      expect(prevComboAt(n), `${n}`).toBeLessThanOrEqual(n);
      expect(nextComboAt(n), `${n}`).toBeGreaterThan(n);
      expect(comboBonus(nextComboAt(n)), `${n}`).not.toBeNull();
      if (n >= 3) expect(comboBonus(prevComboAt(n)), `${n}`).not.toBeNull();
    }
  });

  it('Serie bringt Boni, eine falsche Antwort setzt sie zurück', () => {
    const sim = open(true);
    let lane = 1;
    const bonuses: number[] = [];
    let lost: number[] = [];
    const until = (cond: () => boolean) => {
      for (let i = 0; i < 60 * 300 && !cond(); i++) {
        sim.runner.reset(lane);
        sim.step(DT);
        for (const e of sim.events) {
          if (e.type === 'combo') bonuses.push(e.bonus.streak);
          if (e.type === 'combo-lost') lost.push(e.streak);
        }
        sim.events.length = 0;
      }
    };
    until(() => sim.correct === 5);
    expect(bonuses).toEqual([3, 5]);
    expect(sim.streak).toBe(5);
    expect(sim.combos).toBe(2);
    expect(sim.comboCoins).toBe(comboBonus(3)!.coins + comboBonus(5)!.coins);
    expect(sim.multiplier).toBeGreaterThan(1);

    lane = 0; // jetzt absichtlich falsch
    until(() => sim.wrong === 1);
    expect(sim.streak).toBe(0);
    expect(lost).toEqual([5]);
    expect(sim.multiplier).toBe(1);
    expect(sim.bestStreak).toBe(5);

    lane = 1;
    until(() => sim.correct === 8);
    expect(sim.streak).toBe(3);
    expect(bonuses).toEqual([3, 5, 3]);

    // kurze Serien (unter 3) melden keinen Verlust
    lane = 0;
    until(() => sim.wrong === 2);
    lane = 1;
    until(() => sim.correct === 10);
    lost = [];
    lane = 0;
    until(() => sim.wrong === 3);
    expect(lost).toEqual([]);
  });

  it('ein Sturz beendet die Combo nicht – sie hängt nur an den Antworten', () => {
    const sim = open(true, 9);
    sim.streak = 4;
    barrier(sim, 8);
    const ev = advance(sim, 1);
    expect(count(ev, 'crash')).toBe(1);
    expect(sim.streak).toBe(4);
  });
});

describe('Figuren', () => {
  it('eindeutig, die erste ist frei, die übrigen kosten zunehmend mehr', () => {
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(CHARACTERS.length);
    expect(CHARACTERS[0].id).toBe(DEFAULT_CHARACTER);
    expect(CHARACTERS[0].price).toBe(0);
    for (let i = 1; i < CHARACTERS.length; i++) expect(CHARACTERS[i].price).toBeGreaterThan(CHARACTERS[i - 1].price);
    // jede sieht anders aus
    expect(new Set(CHARACTERS.map((c) => JSON.stringify(c.look))).size).toBe(CHARACTERS.length);
  });

  it('unbekannte Figur → Standardfigur', () => {
    expect(characterById('gibt-es-nicht').id).toBe(DEFAULT_CHARACTER);
    expect(characterById(null).id).toBe(DEFAULT_CHARACTER);
  });
});
