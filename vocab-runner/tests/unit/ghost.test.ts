import { describe, expect, it } from 'vitest';
import { autopilotStep } from '../../src/game/autopilot';
import { TEMPO, distanceAt, speedAt, timeAt } from '../../src/game/config';
import { GhostPlayer, Mark, TAPE_STEP, TapeCurve, cleanTape, compareTapes, type Tape } from '../../src/game/ghost';
import type { Question, QuizProvider } from '../../src/game/quiz';
import { GameSim, type SimOptions } from '../../src/game/sim';
import type { Obstacle } from '../../src/game/track';

const DT = 1 / 60;
const quiz = (correct = 1): QuizProvider => {
  let n = 0;
  return { next: (): Question => ({ caption: '', prompt: `w${++n}`, answers: ['a', 'b', 'c'], correctIndex: correct, meta: null }), answered() {} };
};
const make = (over: Partial<SimOptions> = {}) => new GameSim({ tempo: 'normal', interval: 10, seed: 77, quiz: quiz(), think: 7, fixed: true, record: true, ...over });

/** Alles, was je auf der Strecke stand, mit genauem Ort */
function survey(sim: GameSim, seconds: number, each: (s: GameSim, i: number) => void, dt = DT) {
  const things = new Map<string, true>();
  const gates = new Map<number, number>();
  for (let i = 0; i < seconds / dt; i++) {
    each(sim, i);
    sim.step(dt);
    sim.events.length = 0;
    for (const o of sim.spawner.obstacles) things.set(`${o.kind} ${o.lane} ${o.s.toFixed(4)} ${o.len} ${o.k.toFixed(4)} ${o.variant}`, true);
    for (const p of sim.spawner.powerups) things.set(`${p.kind} ${p.lane} ${p.s.toFixed(4)}`, true);
    for (const g of sim.plan.gates) gates.set(g.id, g.s);
  }
  return { things: [...things.keys()], gates: [...gates.values()] };
}

describe('Feste Strecke', () => {
  it('Weg und Zeit sind genaue Umkehrungen voneinander', () => {
    for (const p of Object.values(TEMPO))
      for (const t of [0, 0.4, 3, 20, 77, 400, 1500]) {
        expect(timeAt(distanceAt(t, p), p)).toBeCloseTo(t, 5);
        // Ableitung des Wegs ist das Tempo
        expect((distanceAt(t + 1e-4, p) - distanceAt(t, p)) / 1e-4).toBeCloseTo(speedAt(t, p), 2);
      }
    expect(timeAt(-5, TEMPO.normal)).toBe(0);
  });

  it('dieselbe Zahl ergibt dieselbe Strecke – auch bei Stürzen, Turbo, anderem Überlegen und anderer Bildrate', () => {
    // Ohne Fokus-Modus (er räumt die Bahn, dafür gibt es den nächsten Test)
    const clean = survey(make({ lives: 99 }), 150, (s) => ((s.focus = 0), autopilotStep(s, (q) => q.correctIndex, 0.2)));
    // läuft stur geradeaus, stürzt also dauernd, wartet jede Überlegungszeit ab und hat ständig Turbo
    const messy = survey(make({ lives: 999 }), 170, (s) => ((s.focus = 0), s.activate('boost')), 1 / 24);
    const until = Math.min(1500, ...[clean, messy].map((x) => Math.max(...x.gates) - 500));
    const cut = (x: string[]) => x.filter((k) => Number(k.split(' ')[2]) < until).sort();
    expect(until).toBeGreaterThan(900);
    expect(cut(messy.things)).toEqual(cut(clean.things));
    expect(cut(clean.things).length).toBeGreaterThan(35);
    const near = (g: number[]) => g.filter((s) => s < until);
    expect(near(messy.gates)).toEqual(near(clean.gates));
  });

  it('Fokus-Modus und Goldregen räumen nur weg: Dahinter liegt dieselbe Strecke wie ohne sie', () => {
    for (const seed of [77, 78, 79]) {
      const without = survey(make({ seed, lives: 99 }), 420, (s) => ((s.focus = 0), (s.streak = 0), autopilotStep(s, (q) => q.correctIndex, 0.2)));
      let runs = 0;
      let rains = 0;
      const sim = make({ seed, lives: 99 });
      const free: [number, number][] = [];
      let calm = false;
      const withIt = survey(sim, 420, (s) => {
        autopilotStep(s, (q) => q.correctIndex, 0.2);
        runs = s.focusRuns;
        rains = s.combos;
        if (s.spawner.calm && !calm) free.push([s.P, Infinity]);
        if (!s.spawner.calm && calm) free[free.length - 1][1] = s.spawner.frontier + 5;
        calm = s.spawner.calm;
      });
      expect(runs).toBeGreaterThan(1);
      expect(rains).toBeGreaterThan(3); // 2, 5, 10 und 15 in Folge
      const at = (k: string) => Number(k.split(' ')[2]);
      const until = Math.min(Math.max(...without.gates), Math.max(...withIt.gates)) - 500;
      const all = new Set(without.things);
      // nichts Neues, nichts verschoben
      expect(withIt.things.filter((k) => at(k) < until && !all.has(k))).toEqual([]);
      // und außerhalb der freien Bahn fehlt nichts
      const have = new Set(withIt.things);
      const outside = without.things.filter((k) => at(k) < until && !free.some(([a, b]) => at(k) > a && at(k) < b));
      expect(outside.length).toBeGreaterThan(40);
      expect(outside.filter((k) => !have.has(k))).toEqual([]);
      expect(withIt.gates.filter((s) => s < until)).toEqual(without.gates.filter((s) => s < until));
    }
  });

  it('ohne feste Strecke bliebe sie nicht gleich (deshalb gibt es sie)', () => {
    const a = survey(make({ fixed: false, lives: 99 }), 60, (s) => autopilotStep(s, (q) => q.correctIndex, 0.2));
    const b = survey(make({ fixed: false, lives: 999 }), 60, (s) => s.activate('boost'), 1 / 24);
    expect(a.gates.slice(0, 5)).not.toEqual(b.gates.slice(0, 5));
  });

  it('bleibt schaffbar: sauberes Spiel ohne Sturz', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sim = make({ seed, lives: 5, keepPath: true, record: false });
      for (let i = 0; i < 160 / DT; i++) {
        autopilotStep(sim, (q) => q.correctIndex);
        sim.step(DT);
        sim.events.length = 0;
      }
      expect(sim.lives, `Strecke ${seed}`).toBe(5);
    }
  });
});

describe('Ghost', () => {
  /** Lauf mit allem: ausweichen, springen, rutschen, überlegen, falsche Antworten, Stürze */
  function recorded(seconds = 120, over: Partial<SimOptions> = {}) {
    const sim = make({ lives: 99, dodge: true, ...over });
    const seen: { t: number; P: number; x: number; y: number; slide: boolean; state: string }[] = [];
    for (let i = 0; i < seconds / DT; i++) {
      // alle paar Sekunden schläft er ein und rennt irgendwo hinein
      if (i % 900 < 760) autopilotStep(sim, (q) => (Number(q.prompt.slice(1)) % 3 ? q.correctIndex : 0), 0.8);
      if (i % 700 === 400) sim.input('jump');
      if (i % 700 === 415) sim.input('slide');
      sim.step(DT);
      sim.events.length = 0;
      seen.push({ t: sim.raceT, P: sim.P, x: sim.runner.x, y: sim.runner.y, slide: sim.runner.sliding, state: sim.state });
    }
    return { sim, seen, tape: sim.recorder!.finish() };
  }

  it('läuft zeitgleich mit der Aufnahme: Strecke, Spur, Sprung und Rutschen stimmen', () => {
    const { seen, tape, sim } = recorded();
    expect(sim.lives, 'der Lauf enthält auch Stürze').toBeLessThan(99);
    const codes = new Set(tape.marks.map((m) => m[1]));
    for (const c of [Mark.lane, Mark.jump, Mark.slide, Mark.crash, Mark.up, Mark.hold, Mark.go]) expect(codes.has(c), `Marke ${c}`).toBe(true);
    const g = new GhostPlayer(tape);
    let far = 0, side = 0, high = 0, pose = 0;
    for (const s of seen) {
      g.advance(s.t - g.t);
      far = Math.max(far, Math.abs(g.P - s.P));
      side += Math.abs(g.runner.x - s.x);
      high = Math.max(high, Math.abs(g.runner.y - s.y));
      if (g.runner.sliding !== s.slide) pose++;
      if (g.crashT >= 0 !== (s.state === 'crashed')) pose++; // höchstens ein Bild daneben
    }
    expect(far).toBeLessThan(0.35);
    expect(side / seen.length).toBeLessThan(0.03);
    expect(high).toBeLessThan(0.35);
    expect(pose / seen.length).toBeLessThan(0.01);
    expect(g.P).toBeCloseTo(tape.distance, 1);
  });

  it('auf fünfzig Strecken: längs auf fünf Zentimeter genau, quer nach einer Zeitlupe höchstens 0,1 Sekunden später', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const sim = make({ seed, dodge: true, lives: 3 });
      const rows: { t: number; x: number; P: number }[] = [];
      for (let i = 0; i < 60 * 60 && sim.state !== 'over'; i++) {
        autopilotStep(sim, (q) => q.correctIndex);
        if (i % 3 === 0) sim.go(); // mal sofort, mal ein paar Bilder nach dem Anhalten
        sim.step(DT);
        sim.events.length = 0;
        rows.push({ t: sim.raceT, x: sim.runner.x, P: sim.P });
      }
      const g = new GhostPlayer(sim.recorder!.finish());
      let off = 0;
      let side = 0;
      let k = 0;
      rows.forEach((r, i) => {
        g.advance(r.t - (rows[i - 1]?.t ?? 0));
        off = Math.max(off, Math.abs(g.P - r.P));
        while (rows[k].t < r.t - 0.1) k++;
        let near = Infinity;
        for (let j = k; j < rows.length && rows[j].t <= r.t + 0.1; j++) near = Math.min(near, Math.abs(rows[j].x - g.runner.x));
        side = Math.max(side, near);
      });
      expect(off, `Strecke ${seed} längs`).toBeLessThan(0.05);
      expect(side, `Strecke ${seed} quer`).toBeLessThan(0.3);
    }
  });

  it('beginnt in der Spur, in der die Aufnahme begonnen hat', () => {
    for (const lane of [0, 1, 2]) {
      const sim = make({ quiz: null, obstacles: false });
      sim.startIn(lane);
      for (let i = 0; i < 120; i++) sim.step(DT);
      const g = new GhostPlayer(cleanTape(JSON.parse(JSON.stringify(sim.recorder!.finish())))!);
      for (let i = 0; i < 100; i++) {
        g.advance(DT);
        expect(g.runner.x, `Spur ${lane}, Bild ${i}`).toBe(sim.runner.x);
      }
    }
  });

  it('kommt mit jeder Bildrate zur selben Zeit am selben Ort an', () => {
    const { tape } = recorded(60);
    const at = (dt: number) => {
      const g = new GhostPlayer(tape);
      const out: number[] = [];
      for (let k = 1; k <= 11; k++) {
        for (let i = 0; i < 900 && g.t < k * 5 - 1e-6; i++) g.advance(Math.min(dt, k * 5 - g.t));
        out.push(g.P, g.runner.lane);
      }
      return out;
    };
    const fine = at(1 / 120);
    at(1 / 20).forEach((v, i) => expect(v).toBeCloseTo(fine[i], 3));
  });

  it('Pausen und Zeitlupen verschieben den Vergleich nicht, Überlegen und Stürze schon', () => {
    const sim = make({ lives: 5 });
    let real = 0;
    for (let i = 0; i < 40 / DT; i++) {
      autopilotStep(sim, () => 0, 0.5); // immer falsch → Zeitlupe nach jeder Antwort
      sim.step(DT);
      sim.events.length = 0;
      real += DT;
    }
    expect(sim.wrong).toBeGreaterThan(1);
    expect(sim.raceT).toBeLessThan(real - 1);
    // Rennzeit = Laufzeit + Stehen vor den Toren (kein Sturz in diesem Lauf)
    expect(sim.lives).toBe(5);
    expect(sim.raceT - sim.t).toBeGreaterThan(0.8);
  });

  it('berührt nichts: Der eigene Lauf ist mit und ohne Ghost auf den Punkt derselbe', () => {
    const { tape } = recorded(40);
    const run = (withGhost: boolean) => {
      const sim = make({ lives: 9 });
      const g = withGhost ? new GhostPlayer(tape) : null;
      for (let i = 0; i < 40 / DT; i++) {
        autopilotStep(sim, (q) => q.correctIndex, 0.8);
        const before = sim.raceT;
        sim.step(DT);
        sim.events.length = 0;
        g?.advance(sim.raceT - before);
      }
      return [sim.P, sim.lives, sim.score, sim.coins, sim.raceT];
    };
    expect(run(true)).toEqual(run(false));
  });

  it('Vorsprung in Metern und Sekunden, Umkehrung der Kurve, nie rückwärts', () => {
    const { tape } = recorded(60);
    const c = new TapeCurve(tape);
    let last = 0;
    for (let t = 0; t <= tape.time + 1; t += 0.03) {
      const p = c.posAt(t);
      expect(p).toBeGreaterThanOrEqual(last - 1e-9);
      last = p;
      const back = c.timeAt(p)!;
      expect(back).toBeLessThanOrEqual(t + TAPE_STEP * 2); // im Stand zählt die Ankunft
    }
    const g = new GhostPlayer(tape);
    for (let i = 0; i < 600; i++) g.advance(DT);
    expect(g.lead(g.P + 12, g.t).metres).toBeCloseTo(12, 6);
    expect(g.lead(g.P + 12, g.t).seconds!).toBeGreaterThan(0);
    expect(g.lead(g.P - 8, g.t).seconds!).toBeLessThan(0);
    expect(g.lead(tape.distance + 5, g.t).seconds).toBeNull();
    // über das Ende hinaus bleibt er stehen
    for (let i = 0; i < 80 / DT; i++) g.advance(DT);
    expect([g.done, g.speed]).toEqual([true, 0]);
    expect(g.P).toBeCloseTo(tape.distance, 2);
  });

  it('Endstand: weiter gewinnt, bei gleicher Strecke die Zeit', () => {
    const run = (speed: number, time: number): Tape => ({ way: Array.from({ length: Math.floor(time / TAPE_STEP + 1e-9) }, () => Math.round(speed * TAPE_STEP * 100)), marks: [], time, distance: speed * time });
    const slow = run(10, 60); // 600 m
    const quick = run(12, 60); // 720 m
    const a = compareTapes(quick, slow);
    expect([a.won, Math.round(a.metres), a.at]).toEqual([true, 120, 600]);
    expect(a.seconds).toBeCloseTo(10, 1);
    const b = compareTapes(slow, quick);
    expect(b.won).toBe(false);
    expect(b.seconds).toBeCloseTo(-10, 1);
    expect(compareTapes(run(12, 50), slow).won).toBe(true); // beide 600 m, aber schneller
  });

  it('beschädigte Aufnahmen werden erkannt', () => {
    const { tape } = recorded(30);
    const copy = () => JSON.parse(JSON.stringify(tape)) as Tape & Record<string, unknown>;
    expect(cleanTape(copy())).toEqual(tape);
    for (const v of [null, 7, 'x', [], {}, { ...copy(), way: 'x' }, { ...copy(), time: NaN }, { ...copy(), time: 9999 }, { ...copy(), distance: 3 }, { ...copy(), way: [1, -4] }, { ...copy(), marks: [[5, 0, 1], [2, 0, 1]] }, { ...copy(), marks: [[5, 99, 1]] }]) expect(cleanTape(v)).toBeNull();
  });

  it('eine Aufnahme bleibt klein', () => {
    const { tape } = recorded(120);
    expect(JSON.stringify(tape).length).toBeLessThan(6000);
  });
});

describe('Knapp ausgewichen', () => {
  const free = (over: Partial<SimOptions> = {}) => new GameSim({ tempo: 'normal', interval: 10, seed: 3, quiz: null, obstacles: false, lives: 3, dodge: true, ...over });
  const put = (sim: GameSim, kind: Obstacle['kind'], ahead: number, lane = 1): Obstacle => {
    const o: Obstacle = { id: 5000 + Math.round((sim.P + ahead) * 100), kind, lane, s: sim.P + ahead, len: kind === 'tram' ? 10.6 : 0.5, k: 0, variant: 0, hit: false };
    sim.spawner.obstacles.push(o);
    return o;
  };
  /** Weicht aus, sobald das Hindernis nur noch so viele Sekunden entfernt ist. */
  function dodge(sim: GameSim, kind: Obstacle['kind'], left: number, how: 'left' | 'jump' | 'slide') {
    const o = put(sim, kind, 30);
    const near: { slow: boolean; how: string; dir: number }[] = [];
    let min = 1;
    let done = false;
    const crashed = () => sim.state !== 'running';
    for (let i = 0; i < 240 * 4 && !crashed(); i++) {
      if (!done && o.s - sim.P - 0.28 <= left * sim.speed) {
        sim.input(how);
        done = true;
      }
      sim.step(1 / 240);
      for (const e of sim.events) if (e.type === 'near') near.push(e);
      sim.events.length = 0;
      min = Math.min(min, sim.timeScale);
    }
    return { near, min, crashed: crashed() };
  }

  it('im letzten Moment gibt es eine kurze Zeitlupe – danach läuft alles wieder normal', () => {
    for (const [kind, left, how] of [['tram', 0.15, 'left'], ['barrier', 0.17, 'jump'], ['overhead', 0.05, 'slide']] as const) {
      const sim = free();
      const r = dodge(sim, kind, left, how);
      expect(r.crashed, how).toBe(false);
      expect(r.near, how).toHaveLength(1);
      expect(r.near[0]).toMatchObject({ slow: true, how: how === 'left' ? 'lane' : how, dir: how === 'left' ? -1 : 0 });
      expect(r.min, how).toBeLessThan(0.45);
      expect([sim.timeScale, sim.nearK]).toEqual([1, 0]);
    }
  });

  it('dauert keine Sekunde und verändert den Lauf nicht dauerhaft', () => {
    const sim = free();
    put(sim, 'tram', 20);
    const o = sim.spawner.obstacles[0];
    let slow = 0;
    let done = false;
    for (let i = 0; i < 6 * 240; i++) {
      if (!done && o.s - sim.P - 0.28 <= 0.15 * sim.speed) {
        sim.input('left');
        done = true;
      }
      sim.step(1 / 240);
      if (sim.timeScale < 1) slow += 1 / 240;
    }
    expect(slow).toBeGreaterThan(0.4);
    expect(slow).toBeLessThan(0.9);
    // Tempo hängt nur an der Laufzeit
    expect(sim.speed).toBeCloseTo(speedAt(sim.t, TEMPO.normal), 6);
  });

  it('gewöhnliches Ausweichen löst nichts aus', () => {
    for (const [kind, left, how] of [['tram', 0.5, 'left'], ['tram', 0.36, 'left'], ['barrier', 0.3, 'jump'], ['overhead', 0.2, 'slide']] as const) {
      const r = dodge(free(), kind, left, how);
      expect([r.crashed, r.near.length, r.min], `${how} ${left}`).toEqual([false, 0, 1]);
    }
  });

  it('nicht zweimal kurz hintereinander, nicht gegen die Uhr, nicht wenn sie abgeschaltet ist', () => {
    const sim = free();
    expect(dodge(sim, 'tram', 0.15, 'left').near[0].slow).toBe(true);
    // gleich noch einmal: erkannt, aber ohne Zeitlupe
    sim.runner.reset(1);
    const o = put(sim, 'barrier', 12);
    let again: boolean | null = null;
    for (let i = 0; i < 480; i++) {
      if (o.s - sim.P - 0.28 <= 0.17 * sim.speed && !sim.runner.airborne && o.s > sim.P) sim.input('jump');
      sim.step(1 / 240);
      for (const e of sim.events) if (e.type === 'near') again = e.slow;
      sim.events.length = 0;
    }
    expect(again).toBe(false);
    expect(dodge(free({ dodge: false }), 'tram', 0.15, 'left').min).toBe(1);
    const timed = free({ rules: { seconds: 60 } });
    expect(dodge(timed, 'tram', 0.15, 'left').min).toBe(1);
    // die Uhr lief dabei genau in echter Zeit
    expect(timed.timeLeft! + timed.clock).toBeCloseTo(60, 6);
  });

  it('nie, wenn gerade eine Frage gestellt ist oder gleich kommt', () => {
    let slow = 0;
    let plain = 0;
    for (let k = 0; k < 40; k++) {
      // eine Bahn mitten auf dem Weg, Schritt für Schritt näher am Tor
      const sim = new GameSim({ tempo: 'fast', interval: 7, seed: 3, quiz: quiz(), think: k % 2 ? 7 : 0, dodge: true, lives: 9, obstacles: false });
      put(sim, 'tram', 12 + k * 3.5);
      const o = sim.spawner.obstacles[0];
      let swerved = false;
      for (let i = 0; i < 14 / DT; i++) {
        if (!swerved && o.s - sim.P - 0.28 <= 0.17 * sim.speed) {
          sim.input('left');
          swerved = true;
        }
        sim.step(DT);
        for (const e of sim.events) {
          if (e.type === 'near') e.slow ? slow++ : plain++;
          if (e.type === 'question') expect(sim.nearK, `Abstand ${k}`).toBe(0);
        }
        sim.events.length = 0;
        if (sim.nearK > 0) expect(sim.hold).toBeNull();
      }
    }
    expect(slow).toBeGreaterThan(4);
    expect(plain).toBeGreaterThan(4);
  });

  it('Eingaben in der Zeitlupe kommen an, und die Spur wird fast so schnell gewechselt wie sonst', () => {
    const sim = free();
    put(sim, 'tram', 20, 1);
    const o = sim.spawner.obstacles[0];
    for (let i = 0; i < 960 && o.s - sim.P - 0.28 > 0.15 * sim.speed; i++) sim.step(1 / 240);
    sim.input('left');
    for (let i = 0; i < 240 && sim.nearK < 1; i++) sim.step(1 / 240);
    expect(sim.nearK).toBe(1);
    sim.runner.lane = 0;
    sim.spawner.obstacles.length = 0;
    sim.input('right');
    sim.input('jump');
    let t = 0;
    while (sim.runner.x < -0.2 && t < 1) {
      sim.step(1 / 240);
      t += 1 / 240;
    }
    expect(sim.runner.lane).toBe(1);
    expect(sim.runner.airborne).toBe(true);
    expect(t).toBeLessThan(0.45);
  });
});
