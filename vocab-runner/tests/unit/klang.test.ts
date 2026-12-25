import { describe, expect, it } from 'vitest';
import type { Sfx } from '../../src/game/audio';
import { autopilotStep } from '../../src/game/autopilot';
import { LOOPS, PENTA, bankKeys, render, zone, type Instrument } from '../../src/game/klang/bank';
import { SR, freq, loudness, midi, peak } from '../../src/game/klang/dsp';
import { BAR, CYCLE, bar } from '../../src/game/klang/musik';
import { cue } from '../../src/game/klang/regie';
import type { Question } from '../../src/game/quiz';
import { GameSim } from '../../src/game/sim';

const INSTRUMENTS = new Set(['marimba', 'bell', 'pluck', 'bass', 'keys', 'pad']);

describe('Klangbank', () => {
  const keys = bankKeys();
  const all = new Map(keys.map((k) => [k, render(k)]));

  it('kennt jeden Klang genau einmal und lässt ohne Musik deren Klänge weg', () => {
    expect(new Set(keys).size).toBe(keys.length);
    const quiet = bankKeys(false);
    expect(quiet.length).toBeLessThan(keys.length);
    for (const k of quiet) expect(keys).toContain(k);
    expect(quiet.some((k) => /^(kick|snap|pad:|bass:|pluck:)/.test(k))).toBe(false);
    // für Antworten und Ergebnis braucht es diese Instrumente auch ohne Musik
    for (const i of ['marimba:', 'bell:', 'keys:']) expect(quiet.some((k) => k.startsWith(i))).toBe(true);
  });

  it('jeder Klang ist sauber: keine ungültigen Werte, nicht übersteuert, kein Knacken, kein Gleichanteil', () => {
    for (const [k, { data, rate }] of all) {
      const n = data[0].length;
      expect(n / rate, k).toBeGreaterThan(0.03);
      expect(n / rate, k).toBeLessThan(6.5);
      expect(peak(data), k).toBeLessThanOrEqual(0.91);
      expect(peak(data), k).toBeGreaterThan(0.01);
      for (const c of data) {
        expect(c.length, k).toBe(n);
        let sum = 0;
        let bad = 0;
        for (const v of c) {
          if (!Number.isFinite(v)) bad++;
          sum += v;
        }
        expect(bad, k).toBe(0);
        expect(Math.abs(sum / n), `${k} Gleichanteil`).toBeLessThan(0.004);
        if (LOOPS.has(k) || k.startsWith('room')) continue;
        expect(Math.abs(c[0]), `${k} Anfang`).toBeLessThan(0.003);
        expect(Math.abs(c[n - 1]), `${k} Ende`).toBeLessThan(0.003);
      }
    }
  });

  it('Schleifen schließen nahtlos', () => {
    for (const k of LOOPS)
      for (const c of all.get(k)!.data) {
        // Sprung von hinten nach vorn nicht größer als sonst zwischen zwei Werten
        let step = 0;
        for (let i = 1; i < 4000; i++) step = Math.max(step, Math.abs(c[i] - c[i - 1]));
        expect(Math.abs(c[0] - c[c.length - 1]), k).toBeLessThanOrEqual(step * 1.2);
      }
  });

  it('häufige Klänge sind leise, besondere lauter – und nichts ist aufdringlich', () => {
    const loud = (k: string) => loudness(all.get(k)!.data);
    for (const k of ['step0', 'lane0', 'tap', 'bird0']) expect(loud(k), k).toBeLessThan(-30);
    for (const k of ['coin0', 'jump0', 'land0', 'slide0', 'whoosh']) {
      expect(loud(k), k).toBeLessThan(-24);
      expect(loud(k), k).toBeGreaterThan(-31);
    }
    for (const k of ['magnet', 'shield', 'double', 'boost', 'hammer']) {
      expect(loud(k), k).toBeLessThan(-18);
      expect(loud(k), k).toBeGreaterThan(-21);
    }
    for (const [k, r] of all) if (!k.startsWith('room')) expect(loudness(r.data), k).toBeLessThan(-16);
  });

  it('bleibt klein im Speicher', () => {
    let bytes = 0;
    for (const { data } of all.values()) bytes += data.length * data[0].length * 4;
    // zwei Spielwelten mit eigener Umgebung (gemessen: 24,2 MB)
    expect(bytes).toBeLessThan(26e6);
  });

  it('trifft die Tonhöhe: Marimba A4 klingt mit 440 Hz', () => {
    const { data } = all.get(`marimba:${midi('A4')}`)!;
    // Nulldurchgänge im Ausklang zählen (dort klingt nur noch der Grundton)
    const from = Math.floor(0.25 * SR);
    const n = Math.floor(0.25 * SR);
    let z = 0;
    for (let i = from; i < from + n; i++) if (data[0][i] < 0 && data[0][i + 1] >= 0) z++;
    expect(z / (n / SR)).toBeGreaterThan(435);
    expect(z / (n / SR)).toBeLessThan(446);
    expect(freq('A4')).toBe(440);
  });

  it('Noten zwischen den gerechneten Tönen werden höchstens wenige Halbtöne verschoben', () => {
    for (const [name, lo, hi] of [['marimba', 'A3', 'F#6'], ['bell', 'D4', 'B6'], ['keys', 'G3', 'D5']] as [Instrument, string, string][])
      for (let n = midi(lo); n <= midi(hi); n++) {
        const z = zone(name, n);
        expect(all.has(z.key), z.key).toBe(true);
        expect(Math.abs(12 * Math.log2(z.rate)), `${name} ${n}`).toBeLessThanOrEqual(5.01);
      }
  });
});

describe('Musik', () => {
  const D_MAJOR = new Set([2, 4, 6, 7, 9, 11, 1]);

  it.each(['stadt', 'tempel'] as const)('%s: spielt nur vorhandene Klänge, sauber im Takt und in der Tonart (D-Dur, h-Moll)', (world) => {
    const keys = new Set(bankKeys());
    for (let power = 0; power <= 4; power++)
      for (let i = 0; i < CYCLE + 4; i++) {
        const notes = bar(i, power, 7, world);
        expect(notes.length, `Takt ${i}`).toBeGreaterThan(0);
        for (const n of notes) {
          expect(n.t).toBeGreaterThanOrEqual(0);
          expect(n.t).toBeLessThan(BAR);
          expect(n.gain).toBeGreaterThan(0);
          expect(n.gain).toBeLessThan(1.1);
          expect(Math.abs(n.pan)).toBeLessThanOrEqual(0.5);
          if (INSTRUMENTS.has(n.key)) {
            const z = zone(n.key as Instrument, n.n);
            expect(keys.has(z.key), z.key).toBe(true);
            expect(Math.abs(12 * Math.log2(z.rate)), `${n.key} ${n.n}`).toBeLessThanOrEqual(5.01);
            // Durchgangstöne im Bass dürfen leiterfremd sein
            if (n.key !== 'bass') expect(D_MAJOR.has(n.n % 12), `${n.key} ${n.n} in Takt ${i}`).toBe(true);
          } else expect(keys.has(n.key), n.key).toBe(true);
        }
      }
  });

  it('jede Welt hat ihr eigenes Stück', () => {
    const tune = (world: 'stadt' | 'tempel') => JSON.stringify(Array.from({ length: CYCLE }, (_, i) => bar(i, 2, 3, world)));
    expect(tune('stadt')).not.toBe(tune('tempel'));
    expect(bar(5, 2, 3)).toEqual(bar(5, 2, 3, 'stadt'));
  });

  it.each(['stadt', 'tempel'] as const)('%s: wächst mit der Serie und klingt in jedem Lauf etwas anders', (world) => {
    const count = (power: number) => Array.from({ length: CYCLE }, (_, i) => bar(i, power, 3, world).length).reduce((a, b) => a + b, 0);
    expect(count(0)).toBeLessThan(count(1) * 0.35);
    for (let p = 1; p < 4; p++) expect(count(p + 1), `Stufe ${p + 1}`).toBeGreaterThan(count(p));
    expect(bar(5, 2, 1, world)).toEqual(bar(5, 2, 1, world));
    expect(bar(5, 2, 1, world)).not.toEqual(bar(5, 2, 2, world));
  });

  it('Münzen und Antworten liegen auf derselben Tonleiter wie die Musik', () => {
    for (const n of PENTA) expect(D_MAJOR.has(midi(`${n}4`) % 12)).toBe(true);
  });
});

describe('Klangregie', () => {
  const quiz = () => {
    let n = 0;
    return { next: (): Question => ({ caption: '', prompt: `w${n}`, answers: ['a', 'b', 'c'], correctIndex: n++ % 3 }), answered: () => {} };
  };
  /** Zeichnet auf, was gespielt würde */
  const recorder = () => {
    const calls: [string, ...unknown[]][] = [];
    const sfx = new Proxy({}, { get: (_, name: string) => (...args: unknown[]) => void calls.push([name, ...args]) }) as unknown as Sfx;
    return { calls, sfx, names: () => calls.map((c) => c[0]) };
  };
  const play = (seconds: number, right: boolean, streak = 0) => {
    const sim = new GameSim({ tempo: 'normal', interval: 7, seed: 11, quiz: quiz() });
    sim.streak = streak;
    const r = recorder();
    const events: string[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      autopilotStep(sim, (q) => (right ? q.correctIndex : (q.correctIndex + 1) % 3));
      // der Autopilot weicht meist zur Seite aus – hier zusätzlich springen und rutschen
      if (Math.abs((t % 12) - 6) < 1 / 120 && !sim.runner.sliding) sim.input('jump');
      if (Math.abs((t % 12) - 9) < 1 / 120 && !sim.runner.airborne) sim.input('slide');
      sim.step(1 / 60);
      for (const e of sim.events) {
        events.push(e.type === 'runner' ? e.e : e.type);
        cue(r.sfx, e, sim);
      }
      sim.events.length = 0;
    }
    return { ...r, events };
  };
  const count = (list: string[], x: string) => list.filter((y) => y === x).length;

  it('gibt jedem Ereignis seinen Klang', () => {
    const { names, events } = play(90, true);
    const n = names();
    for (const [event, sound] of [['coin', 'coin'], ['jump', 'jump'], ['land', 'land'], ['slide', 'slide'], ['lane', 'lane'], ['question', 'question'], ['answer', 'gate']] as const) {
      expect(count(events, event), event).toBeGreaterThan(0);
      expect(count(n, sound), sound).toBe(count(events, event));
    }
    expect(count(n, 'correct')).toBe(count(events, 'answer'));
    expect(count(n, 'wrong')).toBe(0);
    expect(count(n, 'combo')).toBeGreaterThan(0);
    // die Zehner-Serie ist dabei: eigener Klang statt des Combo-Laufs
    expect(count(n, 'big')).toBe(1);
  });

  it('große Serien bekommen je Stufe ihren eigenen Klang', () => {
    for (const [start, stage] of [[9, 1], [19, 2], [29, 3]] as const) {
      const { calls } = play(14, true, start);
      expect(calls.find((c) => c[0] === 'big'), `ab ${start}`).toEqual(['big', stage]);
    }
  });

  it('falsche Antworten klingen falsch', () => {
    const { names } = play(20, false);
    expect(count(names(), 'wrong')).toBeGreaterThan(0);
    expect(count(names(), 'correct')).toBe(0);
  });
});
