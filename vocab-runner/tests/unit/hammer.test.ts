import { describe, expect, it } from 'vitest';
import { autopilotStep } from '../../src/game/autopilot';
import { POWER, SCORE, SMASH } from '../../src/game/config';
import type { Question, QuizProvider } from '../../src/game/quiz';
import { GameSim, type SimEvent } from '../../src/game/sim';
import { SPEC, breakable, type Obstacle, type ObstacleKind } from '../../src/game/track';

const DT = 1 / 60;
const quiz = (): QuizProvider => ({ next: (): Question => ({ caption: '', prompt: 'x', answers: ['a', 'b', 'c'], correctIndex: 1, meta: null }), answered() {} });
const open = () => new GameSim({ tempo: 'normal', interval: 10, seed: 3, quiz: null, obstacles: false, lives: 3 });
const put = (sim: GameSim, kind: ObstacleKind, ahead: number, lane = 1): Obstacle => {
  const o: Obstacle = { id: 7000 + Math.round((sim.P + ahead) * 100), kind, lane, s: sim.P + ahead, len: SPEC[kind].len, k: 0, variant: 0, hit: false };
  sim.spawner.obstacles.push(o);
  return o;
};
function advance(sim: GameSim, seconds: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    sim.step(DT);
    events.push(...sim.events);
    sim.events.length = 0;
  }
  return events;
}
const types = (ev: SimEvent[]) => ev.map((e) => e.type).filter((t) => t !== 'runner');

describe('Hammer und Kisten', () => {
  it('ohne Hammer ist eine Kiste ein Hindernis wie jedes andere – auch mit jedem anderen Power-up', () => {
    const plain = open();
    put(plain, 'crate', 14);
    expect(types(advance(plain, 1.4))).toEqual(['crash']);
    expect([plain.lives, plain.smashed]).toEqual([2, 0]);
    for (const kind of ['magnet', 'double', 'boost'] as const) {
      const sim = open();
      sim.activate(kind);
      put(sim, 'crate', 14);
      expect(types(advance(sim, 1.4)), kind).toContain('crash');
      expect(sim.smashed, kind).toBe(0);
    }
  });

  it('mit Hammer zerspringt sie, bringt Punkte und Münzen und ist sofort ganz weg', () => {
    const sim = open();
    sim.activate('hammer');
    const o = put(sim, 'crate', 14);
    const before = sim.score;
    const ev = advance(sim, 1.4);
    expect(types(ev)).toEqual(['smash']);
    expect(ev.find((e) => e.type === 'smash')).toMatchObject({ o, coins: SMASH.coins, n: 1 });
    expect(sim.spawner.obstacles).toHaveLength(0);
    expect([sim.lives, sim.smashed, sim.coins]).toEqual([3, 1, SMASH.coins]);
    expect(sim.score - before).toBeCloseTo(sim.P * SCORE.perMeter + SCORE.smash, 6);
    // dort ist wirklich nichts mehr: Der Hammer ist aus, und die Stelle lässt sich gefahrlos durchlaufen
    sim.power.hammer = 0;
    sim.P = sim.prevP = o.s - 5;
    expect(types(advance(sim, 0.8))).toEqual([]);
  });

  it('alles andere bleibt hart', () => {
    expect((Object.keys(SPEC) as ObstacleKind[]).filter(breakable)).toEqual(['crate']);
    for (const kind of ['barrier', 'overhead', 'tram'] as const) {
      const sim = open();
      sim.activate('hammer');
      put(sim, kind, 14);
      expect(types(advance(sim, 1.4)), kind).toEqual(['crash']);
      expect(sim.smashed).toBe(0);
    }
  });

  it('wirkt genau so lange wie angezeigt, danach steht die nächste Kiste wieder im Weg', () => {
    const sim = open();
    sim.activate('hammer');
    const ev = advance(sim, POWER.hammer.duration + 0.1);
    expect(ev.filter((e) => e.type === 'power-end')).toEqual([{ type: 'power-end', kind: 'hammer', used: false }]);
    put(sim, 'crate', 14);
    expect(types(advance(sim, 1.2))).toEqual(['crash']);
  });

  it('auch gestreift und kurz nach einem Sturz zerspringt sie; der Schild bleibt dabei heil', () => {
    const sim = open();
    sim.activate('hammer');
    sim.activate('shield');
    sim.invulnerable = 2;
    put(sim, 'crate', 10);
    expect(types(advance(sim, 1))).toEqual(['smash']);
    expect(sim.power.shield).toBeGreaterThan(0);
    // seitlich hineingelaufen
    const o = put(sim, 'crate', 0.2, 0);
    o.len = 12;
    sim.input('left');
    expect(types(advance(sim, 0.4))).toEqual(['smash']);
    expect(sim.runner.lane).toBe(0);
  });

  it('Kisten stehen nie auf dem freien Weg, nach einem Hammer stehen mehr davon', () => {
    let rich = 0, plain = 0, richWay = 0, way = 0, hammers = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const sim = new GameSim({ tempo: 'normal', interval: 10, seed, quiz: quiz(), keepPath: true, lives: 9, think: 0 });
      const crates = new Map<number, Obstacle>();
      const spots: number[] = [];
      const seen = new Set<number>();
      for (let i = 0; i < 100 / DT; i++) {
        autopilotStep(sim, (q) => q.correctIndex);
        sim.step(DT);
        sim.events.length = 0;
        for (const o of sim.spawner.obstacles) if (o.kind === 'crate') crates.set(o.id, o);
        for (const p of sim.spawner.powerups)
          if (p.kind === 'hammer' && !seen.has(p.id)) {
            seen.add(p.id);
            spots.push(p.s);
          }
      }
      expect(sim.lives, `Strecke ${seed}`).toBe(9);
      const path = new Map(sim.spawner.path.map((p) => [p.s, p.lane]));
      for (const o of crates.values()) if (path.has(o.s)) expect(o.lane).not.toBe(path.get(o.s));
      hammers += spots.length;
      const near = (s: number) => spots.some((h) => s > h && s < h + 150);
      for (const o of crates.values()) near(o.s) ? rich++ : plain++;
      richWay += spots.length * 150;
      way += sim.P - spots.length * 150;
    }
    expect(hammers).toBeGreaterThan(6);
    // je hundert Meter
    expect((rich / richWay) * 100).toBeGreaterThan(1.8);
    expect((rich / richWay) / (plain / way)).toBeGreaterThan(2);
    // … aber keine Goldgrube: Ein Hammer bringt weniger Münzen, als in derselben Zeit auf dem Weg liegen
    expect((rich / hammers) * SMASH.coins).toBeLessThan(20);
  }, 30_000);
});
