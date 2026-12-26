// Die Klangbank: alle Klänge des Spiels, berechnet aus den Bausteinen in dsp.ts.
//
// Klangsprache: Holz, Glas und Luft. Belohnungen klingen nach Marimba und Glocken in D-Dur (dieselbe Tonart wie die
// Musik – deshalb passt jede Münze zu jedem Takt), Bewegungen nach Luft und Boden, Zusammenstöße kurz und dumpf.
// Die zweite Zahl bei jedem Klang ist seine Lautheit (LUFS): So ist die Mischung hier an einer Stelle abgestimmt.
import { makeRng } from '../util';
import { SR, filter, fm, freq, grains, halve, level, loop, midi, noise, partial, room, saturate, silence, stereo, string, swell, trim, type Buf, type Sound } from './dsp';

/** Pentatonik in D: Töne, die über jedem Akkord der Musik stimmen */
export const PENTA = ['D', 'E', 'F#', 'A', 'B'] as const;

// ------------------------------------------------------------------ Instrumente (für Musik und Tonfolgen)

const marimba = (n: number): Sound => {
  const f = freq(n);
  const T = 0.95 * (262 / f) ** 0.5;
  const b = silence(T * 1.2);
  partial(b, 0, f, 1, T, { attack: 0.0018 });
  partial(b, 0, f * 1.0025, 0.22, T * 1.15, { attack: 0.004, phase: 1 });
  partial(b, 0, f * 3.95, 0.2, T * 0.24);
  partial(b, 0, f * 9.4, 0.06, T * 0.09);
  noise(b, 0, 0.018, 0.16, makeRng(n), { kind: 'low', f: 1500, env: swell(0.1, 2) });
  return [b];
};

const bell = (n: number): Sound => {
  const f = freq(n);
  const T = 1.9 * (587 / f) ** 0.35;
  // links und rechts minimal verstimmt: Die Glocke steht breit im Raum
  return [-1, 1].map((k) => {
    const b = silence(T);
    const d = 1 + k * 0.0009;
    partial(b, 0, f * d, 1, T, { attack: 0.002 });
    partial(b, 0, f * 2.0 * d, 0.24, T * 0.55, { phase: k });
    partial(b, 0, f * 3.01, 0.1, T * 0.3);
    partial(b, 0, f * 4.07 * d, 0.1, T * 0.2);
    partial(b, 0, f * 6.6, 0.03, T * 0.08);
    return b;
  });
};

const pluck = (n: number): Sound => {
  const f = freq(n);
  const b = silence(0.8);
  string(b, 0, f, 1, 0.75 * (294 / f) ** 0.3, 14, 0.21, 0.35);
  noise(b, 0, 0.008, 0.12, makeRng(n), { kind: 'band', f: 2600, env: swell(0.1, 2) });
  return [b];
};

const bass = (n: number): Sound => {
  const f = freq(n);
  const b = silence(0.75);
  // viele Obertöne: Handylautsprecher geben den Grundton kaum wieder, das Ohr ergänzt ihn aus ihnen
  string(b, 0, f, 1, 1.0, 22, 0.17, 0.1);
  partial(b, 0, f, 0.3, 0.9, { attack: 0.004 });
  noise(b, 0, 0.012, 0.16, makeRng(n), { kind: 'low', f: 1400, env: swell(0.1, 2) });
  saturate(b, 2.2);
  filter(b, 'low', 2600, 0.6);
  return [b];
};

const keys = (n: number): Sound => {
  const f = freq(n);
  const T = 1.5 * (294 / f) ** 0.25;
  return [-1, 1].map((k) => {
    const b = silence(T);
    const d = f * (1 + k * 0.0011);
    const env = (t: number) => Math.min(1, t / 0.003) * Math.exp((-6.2 * t) / T);
    fm(b, 0, T, env, () => d, 1, (t) => 0.75 * Math.exp(-t / 0.28) + 0.16, k);
    // „Zunge“: heller Anschlag wie beim E-Piano
    fm(b, 0, 0.35, (t) => 0.1 * Math.min(1, t / 0.001) * Math.exp(-t / 0.05), () => d * 7.02, 1, () => 0.4);
    return b;
  });
};

const pad = (n: number): Sound => {
  const f = freq(n);
  const len = 4.6;
  return [0, 1].map((k) => {
    const b = silence(len);
    const rng = makeRng(n * 7 + k);
    for (const cents of [-7, 0, 6]) {
      const g = f * 2 ** ((cents + (k ? 1.5 : -1.5)) / 1200);
      for (let h = 1; h <= 7; h++) {
        // Sinus und langsames Atmen als Rekursion – spart beim Rechnen neun Zehntel der Zeit
        const osc = (f0: number, p0: number) => ({ c: 2 * Math.cos((2 * Math.PI * f0) / SR), y0: Math.sin(p0), y1: Math.sin(p0 - (2 * Math.PI * f0) / SR) });
        const o = osc(g * h, rng() * 6.283);
        const l = osc(0.15 + rng() * 0.25, h);
        const a = 0.33 * h ** -1.7;
        for (let i = 0; i < b.length; i++) {
          b[i] += o.y0 * a * (0.8 + 0.2 * l.y0);
          let y = o.c * o.y0 - o.y1;
          o.y1 = o.y0;
          o.y0 = y;
          y = l.c * l.y0 - l.y1;
          l.y1 = l.y0;
          l.y0 = y;
        }
      }
    }
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      b[i] *= Math.min(1, t / 0.7) ** 1.5 * Math.min(1, (len - t) / 1.9) ** 1.5;
    }
    return b;
  });
};

/** Je Instrument die gerechneten Töne; dazwischen wird höchstens ein paar Halbtöne verschoben. */
const ZONES = {
  marimba: ['D3', 'A3', 'D4', 'A4', 'D5', 'A5', 'D6'],
  bell: ['D4', 'A4', 'D5', 'A5', 'D6', 'A6'],
  pluck: ['A3', 'E4', 'B4', 'F#5'],
  bass: ['E1', 'A1', 'D2', 'G2', 'C3'],
  keys: ['G3', 'D4', 'A4'],
  pad: ['A3', 'E4'],
} as const;
export type Instrument = keyof typeof ZONES;
const PLAY: Record<Instrument, [(n: number) => Sound, number]> = { marimba: [marimba, -20], bell: [bell, -20], pluck: [pluck, -21], bass: [bass, -17], keys: [keys, -21], pad: [pad, -27] };

/** Nächster gerechneter Ton und Abspielgeschwindigkeit für eine Note. */
export function zone(name: Instrument, note: string | number): { key: string; rate: number } {
  const n = typeof note === 'number' ? note : midi(note);
  let best = midi(ZONES[name][0]);
  for (const z of ZONES[name]) if (Math.abs(midi(z) - n) < Math.abs(best - n)) best = midi(z);
  return { key: `${name}:${best}`, rate: 2 ** ((n - best) / 12) };
}

// ------------------------------------------------------------------ Klänge

const mono = (seconds: number, fill: (b: Buf) => void): Sound => {
  const b = silence(seconds);
  fill(b);
  return [b];
};
/** Beide Seiten bekommen denselben Aufbau mit eigenem Zufall – das klingt breit, aber nicht auseinandergerissen. */
const wide = (seconds: number, seed: number, fill: (b: Buf, rng: () => number, side: -1 | 1) => void): Sound => stereo(seconds).map((b, k) => (fill(b, makeRng(seed + k * 101), k ? 1 : -1), b));
const add = (s: Sound, fill: (b: Buf, side: number) => void) => (s.forEach((b, k) => fill(b, k ? 1 : -1)), s);

type Entry = readonly [() => Sound, number];
const SOUNDS = {
  // ---- Münzen: kurzes, helles „ti-ting“; die Tonhöhe kommt vom Pult (jede weitere Münze einer Reihe einen Ton höher)
  ...Object.fromEntries(
    [0, 1, 2].map((v) => [
      `coin${v}`,
      [
        () =>
          mono(0.4, (b) => {
            const f = freq('A5');
            partial(b, 0, f * 1.498, 0.32, 0.07, { attack: 0.001 });
            partial(b, 0.026, f * 2, 1, 0.3, { attack: 0.0012 });
            partial(b, 0.026, f * 4.01, 0.26, 0.17 + v * 0.02);
            partial(b, 0.026, f * (5.45 + v * 0.13), 0.15, 0.1);
            partial(b, 0.026, f * (8.3 - v * 0.2), 0.06, 0.05);
            // etwas Körper unter dem Glanz
            partial(b, 0.026, f, 0.16, 0.09, { attack: 0.002 });
            noise(b, 0.024, 0.006, 0.12, makeRng(v), { kind: 'high', f: 6000, env: swell(0.2, 1) });
          }),
        -26,
      ] as Entry,
    ]),
  ),
  coinPull: [
    () =>
      mono(0.3, (b) => {
        partial(b, 0, 620, 0.5, 0.16, { to: 1240, glide: 0.03, attack: 0.012 });
        partial(b, 0.05, 1760, 0.8, 0.2);
        partial(b, 0.05, 3530, 0.16, 0.1);
      }),
    -29,
  ],

  // ---- Bewegung
  ...Object.fromEntries(
    [0, 1, 2].flatMap((v) => [
      [
        `jump${v}`,
        [
          () =>
            mono(0.36, (b) => {
              const r = makeRng(11 + v);
              noise(b, 0, 0.3, 1, r, { kind: 'band', f: (u) => 480 + 1500 * Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.62) + v * 90, q: 1.2, env: swell(0.22, 1.8) });
              noise(b, 0, 0.05, 0.5, r, { kind: 'high', f: 3200, env: swell(0.15, 2) });
              partial(b, 0, 190 + v * 9, 0.75, 0.2, { to: 390 + v * 18, glide: 0.055, attack: 0.008 });
              // Abstoß der Sohle, dann schlägt der Stoff im Wind
              noise(b, 0, 0.022, 0.7, r, { kind: 'band', f: 1500 + v * 200, q: 1, env: swell(0.08, 2) });
              grains([b], r, { from: 0.06, dur: 0.2, count: 12, f: [700, 2200], t60: [0.012, 0.035], amp: 0.2, early: 1.2 });
            }),
          -27,
        ] as Entry,
      ],
      [
        `land${v}`,
        [
          () =>
            mono(0.3, (b) => {
              const r = makeRng(31 + v);
              partial(b, 0, 158 + v * 10, 0.7, 0.15, { to: 62, glide: 0.024, attack: 0.002 });
              noise(b, 0, 0.055, 1.1, r, { kind: 'band', f: 720 + v * 60, q: 0.8, env: swell(0.06, 2.4) });
              noise(b, 0.004, 0.16, 0.5, r, { kind: 'band', f: 2300, q: 0.8, env: swell(0.1, 2.4) });
              grains([b], r, { from: 0.012, dur: 0.17, count: 22, f: [1400, 4600], t60: [0.008, 0.03], amp: 0.3, early: 1.7 });
            }),
          -26,
        ] as Entry,
      ],
      [
        `lane${v}`,
        [
          () =>
            mono(0.2, (b) => {
              noise(b, 0, 0.19, 1, makeRng(51 + v), { kind: 'band', f: (u) => 800 + 1900 * Math.sin(Math.PI * u) + v * 160, q: 1.5, env: (u) => Math.sin(Math.PI * u ** 0.8) ** 2 });
            }),
          -32,
        ] as Entry,
      ],
    ]),
  ),
  ...Object.fromEntries(
    [0, 1].map((v) => [
      `slide${v}`,
      [
        () =>
          wide(0.78, 71 + v, (b, r) => {
            const body: (u: number) => number = (u) => Math.min(1, u / 0.05) * (1 - u) ** 1.1;
            noise(b, 0, 0.74, 0.8, r, { kind: 'band', f: (u) => 1750 - 850 * u, q: 0.8, env: body });
            noise(b, 0, 0.74, 0.8, r, { kind: 'low', f: 420, env: body });
            noise(b, 0, 0.05, 0.9, r, { kind: 'band', f: 900, env: swell(0.2, 2) });
            // raues Reiben statt glattem Rauschen
            let m = 0;
            for (let i = 0; i < b.length; i++) {
              if (i % 640 === 0) m = 0.55 + 0.45 * r();
              b[i] *= m;
            }
            filter(b, 'low', 5200);
            // Aufsetzen der Hüfte
            partial(b, 0.012, 132 - v * 10, 0.5, 0.13, { to: 70, glide: 0.03, attack: 0.003 });
            grains([b], r, { from: 0.03, dur: 0.6, count: 26, f: [1800, 5600], t60: [0.006, 0.02], amp: 0.22 });
          }),
        -28,
      ] as Entry,
    ]),
  ),
  ...Object.fromEntries(
    [0, 1, 2, 3].map((v) => [
      `step${v}`,
      [
        () =>
          mono(0.12, (b) => {
            const r = makeRng(91 + v);
            partial(b, 0, 118 + v * 8, 0.7, 0.07, { to: 72, glide: 0.015 });
            noise(b, 0, 0.03, 0.8, r, { kind: 'low', f: 1300 + v * 150, env: swell(0.1, 2) });
            noise(b, 0.006, 0.05, 0.25, r, { kind: 'band', f: 2700, env: swell(0.2, 2) });
          }),
        -36,
      ] as Entry,
    ]),
  ),

  // ---- Fragen und Tore
  whoosh: [
    () =>
      wide(0.7, 111, (b, r, side) => {
        noise(b, 0, 0.62, 1, r, { kind: 'band', f: (u) => 260 + 1900 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.5, q: 1, env: swell(0.34 + side * 0.04, 2) });
        noise(b, 0, 0.5, 0.5, r, { kind: 'low', f: 260, env: swell(0.35, 1.6) });
      }),
    -27,
  ],
  air: [
    () =>
      wide(0.9, 121, (b, r) => {
        noise(b, 0, 0.85, 1, r, { kind: 'band', f: (u) => 2600 + 4200 * u, q: 0.7, env: swell(0.3, 2.2) });
      }),
    -34,
  ],
  spool: [
    () =>
      mono(0.6, (b) => {
        // Rückspulen: Rauschen mit steigender Tonhöhe und das Zwitschern eines schnellen Bandes
        const r = makeRng(151);
        noise(b, 0, 0.56, 0.7, r, { kind: 'band', f: (u) => 900 + 2300 * u, q: 1.6, env: swell(0.4, 1.8) });
        for (let i = 0; i < 9; i++) {
          const u = i / 9;
          partial(b, 0.03 + u * 0.44, 520 + 760 * u + 160 * r(), 0.16 * Math.sin(Math.PI * (0.12 + 0.8 * u)), 0.07, { to: 700 + 900 * u, glide: 0.03, attack: 0.006 });
        }
      }),
    -31,
  ],
  shimmer: [
    () => {
      const s = stereo(1.5);
      const r = makeRng(131);
      // Glitzern nur aus Tönen der Pentatonik – klingt nach Musik statt nach Störgeräusch
      for (let i = 0; i < 30; i++) {
        const u = r() ** 1.3;
        const f = freq(`${PENTA[Math.floor(r() * 5)]}${r() < 0.6 ? 7 : 6}`);
        const pan = r();
        s.forEach((b, k) => partial(b, u * 0.8, f * (1 + (r() - 0.5) * 0.002), (1 - u * 0.75) * (0.4 + 0.6 * r()) * Math.sqrt(k ? pan : 1 - pan), 0.22 + 0.3 * r(), { attack: 0.003 }));
      }
      return s;
    },
    -28,
  ],
  dull: [
    () =>
      mono(0.45, (b) => {
        // stumpfer Holzklotz: falsche Antwort, ohne zu strafen
        partial(b, 0, 196, 0.8, 0.24, { to: 174, glide: 0.09, attack: 0.003 });
        partial(b, 0, 392, 0.4, 0.14, { to: 349, glide: 0.08 });
        for (const [f, a, t] of [[622, 0.42, 0.1], [934, 0.34, 0.075], [1410, 0.2, 0.05]] as const) partial(b, 0, f, a, t);
        noise(b, 0, 0.05, 0.7, makeRng(141), { kind: 'band', f: 900, q: 0.8, env: swell(0.08, 2) });
      }),
    -24,
  ],

  // ---- Power-ups
  magnet: [
    () => {
      const s = wide(1.15, 151, (b, r, side) => {
        // Spule: anschwellendes Summen, das sich zusammenzieht
        fm(b, 0, 1.0, (t) => Math.min(1, t / 0.07) * Math.exp(-t * 3.4) * (0.72 + 0.28 * Math.sin(t * t * 210 + side)), (t) => 92 + 150 * (1 - Math.exp(-t * 6)) + side * 0.6, 1.5, (t) => 0.4 + 2.6 * Math.exp(-t * 5));
        partial(b, 0.02, 293, 0.34, 0.75, { to: 880, glide: 0.16, attack: 0.03 });
        noise(b, 0, 0.5, 0.1, r, { kind: 'band', f: (u) => 900 + 3600 * u, q: 2, env: swell(0.5, 2) });
      });
      return add(s, (b, side) => {
        for (const [f, a, t] of [[1864, 0.22, 0.34], [2793, 0.13, 0.24], [4420, 0.09, 0.14], [6270, 0.04, 0.09]] as const) partial(b, 0.012, f * (1 + side * 0.0012), a, t);
      });
    },
    -20,
  ],
  shield: [
    () =>
      wide(1.6, 161, (b, r, side) => {
        // Kuppel schließt sich: tiefes „Wumm“, darüber fächert Glas auf
        fm(b, 0, 1.4, (t) => 0.9 * Math.min(1, t / 0.12) * Math.exp(-t * 3) * (0.85 + 0.15 * Math.sin(t * 34 + side)), (t) => 73.4 * (1 + (1 - Math.exp(-t * 7))), 1, (t) => 0.5 * Math.exp(-t * 3));
        ['D5', 'A5', 'D6', 'F#6', 'A6'].forEach((n, i) => {
          partial(b, 0.03 + i * 0.05, freq(n) * (1 + side * 0.0014), 0.34 - i * 0.03, 1.1 - i * 0.12, { attack: 0.018 });
          partial(b, 0.03 + i * 0.05, freq(n) * 2.76, 0.03, 0.2);
        });
        noise(b, 0, 0.9, 0.13, r, { kind: 'band', f: (u) => 1500 + 6000 * u, q: 1, env: swell(0.35, 2) });
      }),
    -20,
  ],
  double: [
    () => {
      const s = stereo(1.25);
      const r = makeRng(171);
      // Münzen fallen in die Kasse, am Ende der helle Ring
      ['A5', 'D6', 'F#6', 'A6', 'D7'].forEach((n, i) => {
        const f = freq(n);
        s.forEach((b, k) => {
          const pan = 0.8 + 0.2 * (k === i % 2 ? 1 : -1);
          partial(b, i * 0.062, f, (0.5 + i * 0.09) * pan, 0.24 + i * 0.08);
          partial(b, i * 0.062, f * 2.74, 0.13 * pan, 0.11);
          partial(b, i * 0.062, f * 5.3, 0.05 * pan, 0.05);
        });
      });
      s.forEach((b, k) => {
        partial(b, 0.33, freq('D6') * (1 + (k ? 1 : -1) * 0.001), 0.55, 0.85);
        partial(b, 0.33, freq('A6'), 0.36, 0.7);
        noise(b, 0.32, 0.05, 0.2, r, { kind: 'high', f: 5000, env: swell(0.1, 2) });
      });
      grains(s, r, { from: 0.3, dur: 0.5, count: 16, f: [3500, 8000], t60: [0.05, 0.2], amp: 0.09, early: 1.5 });
      return s;
    },
    -20,
  ],
  boost: [
    () => {
      const s = wide(1.7, 181, (b, r, side) => {
        // Zündung: Luft staut sich und reißt nach vorn weg
        noise(b, 0, 1.6, 1, r, { kind: 'band', f: (u) => (u < 0.2 ? 240 + 3400 * (u / 0.2) ** 2 : 3640 * (1 - (u - 0.2) / 0.8) ** 1.4 + 420), q: 0.9, env: swell(0.19, 2.6) });
        noise(b, 0, 1.2, 0.8, r, { kind: 'low', f: (u) => 180 + 260 * u, env: swell(0.2, 2) });
        // Turbine läuft hoch
        for (let n = 1; n <= 9; n++) partial(b, 0.02, 64 * n * (1 + side * 0.002), 0.5 / n ** 1.5, 1.4 / n ** 0.3, { to: 236 * n * (1 + side * 0.002), glide: 0.16, attack: 0.05, phase: n });
        partial(b, 0.05, 880, 0.12, 0.7, { to: 2349, glide: 0.2, attack: 0.08 });
      });
      return add(s, (b) => {
        partial(b, 0.26, 118, 1.1, 0.4, { to: 46, glide: 0.05, attack: 0.003 });
        saturate(b, 0.9);
      });
    },
    -19,
  ],
  hammer: [
    () => {
      const s = wide(1.3, 185, (b, r, side) => {
        // Amboss: heller Stahl über einem tiefen Schlag
        for (const [f, a, t] of [[587, 0.5, 0.8], [1480, 0.42, 0.7], [2217, 0.3, 0.5], [3322, 0.2, 0.34], [4699, 0.1, 0.2]] as const) partial(b, 0.09, f * (1 + side * 0.0016), a, t, { attack: 0.0015 });
        noise(b, 0, 0.12, 0.5, r, { kind: 'band', f: (u) => 700 + 2600 * u, q: 0.9, env: swell(0.85, 2) });
        noise(b, 0.09, 0.05, 0.6, r, { kind: 'high', f: 3200, env: swell(0.05, 2.4) });
      });
      return add(s, (b) => {
        partial(b, 0.09, 150, 1.0, 0.34, { to: 73, glide: 0.05, attack: 0.002 });
        saturate(b, 0.8);
      });
    },
    -20,
  ],
  powerdown: [
    () =>
      wide(0.7, 191, (b, r, side) => {
        partial(b, 0, freq('A5') * (1 + side * 0.001), 0.7, 0.32, { attack: 0.006 });
        partial(b, 0.11, freq('D5') * (1 + side * 0.001), 0.7, 0.5, { attack: 0.006 });
        noise(b, 0, 0.5, 0.25, r, { kind: 'band', f: (u) => 1800 - 1400 * u, q: 1.2, env: swell(0.12, 2) });
      }),
    -29,
  ],
  glass: [
    () => {
      const r = makeRng(201);
      const s = wide(1.3, 202, (b, q) => {
        noise(b, 0, 0.16, 0.9, q, { kind: 'high', f: 2600, env: swell(0.03, 2.6) });
        partial(b, 0, 230, 0.9, 0.42, { to: 62, glide: 0.07, attack: 0.002 });
      });
      grains(s, r, { from: 0.005, dur: 0.75, count: 95, f: [1900, 8200], t60: [0.03, 0.26], amp: 0.3, early: 2.3 });
      return s;
    },
    -19,
  ],

  // ---- Zerschlagen mit dem Hammer
  crate0: [
    () => {
      const s = wide(0.75, 221, (b, r) => {
        partial(b, 0, 175, 1, 0.16, { to: 84, glide: 0.03, attack: 0.002 });
        for (const [f, a, t] of [[392, 0.5, 0.09], [713, 0.42, 0.07], [1120, 0.28, 0.05]] as const) partial(b, 0.004, f, a, t);
        noise(b, 0, 0.14, 1, r, { kind: 'band', f: 1500, q: 0.6, env: swell(0.03, 2.4) });
        // Splittern: kurze, trockene Knackser
        for (let i = 0; i < 9; i++) noise(b, 0.03 + r() * 0.24, 0.012 + r() * 0.02, 0.35 + 0.4 * r(), r, { kind: 'band', f: 900 + r() * 2200, q: 1.4, env: swell(0.08, 2.2) });
      });
      grains(s, makeRng(222), { from: 0.12, dur: 0.45, count: 14, f: [420, 1300], t60: [0.02, 0.07], amp: 0.24, early: 1.6 });
      return s;
    },
    -22,
  ],
  jar0: [
    () => {
      const s = wide(0.85, 231, (b, r) => {
        partial(b, 0, 260, 0.9, 0.12, { to: 120, glide: 0.03, attack: 0.002 });
        for (const [f, a, t] of [[880, 0.4, 0.1], [1430, 0.34, 0.08], [2350, 0.22, 0.05]] as const) partial(b, 0.002, f, a, t);
        noise(b, 0, 0.1, 0.9, r, { kind: 'band', f: 2300, q: 0.6, env: swell(0.03, 2.4) });
      });
      grains(s, makeRng(232), { from: 0.02, dur: 0.6, count: 40, f: [900, 3600], t60: [0.02, 0.09], amp: 0.26, early: 2 });
      return s;
    },
    -22,
  ],

  // ---- Zusammenstöße
  bump: [
    () =>
      mono(0.32, (b) => {
        const r = makeRng(211);
        partial(b, 0, 205, 0.8, 0.13, { to: 128, glide: 0.03 });
        for (const [f, a, t] of [[431, 0.5, 0.09], [917, 0.45, 0.07], [1490, 0.3, 0.05], [2210, 0.14, 0.035]] as const) partial(b, 0, f, a, t);
        noise(b, 0, 0.06, 1, r, { kind: 'band', f: 1100, q: 0.7, env: swell(0.06, 2) });
      }),
    -23,
  ],
  crash: [
    () => {
      const r = makeRng(221);
      const s = wide(1.3, 222, (b, q, side) => {
        partial(b, 0, 128, 1.3, 0.5, { to: 41, glide: 0.05, attack: 0.002 });
        noise(b, 0, 0.42, 1, q, { kind: 'low', f: (u) => 2600 * (1 - u) ** 2 + 240, env: swell(0.03, 2.4) });
        for (const [f, a, t] of [[311, 0.2, 0.5], [523, 0.16, 0.42], [791, 0.12, 0.34], [1187, 0.08, 0.25], [1723, 0.05, 0.18]] as const) partial(b, 0.004, f * (1 + side * 0.003), a, t);
      });
      grains(s, r, { from: 0.05, dur: 0.75, count: 42, f: [900, 4200], t60: [0.02, 0.09], amp: 0.2, early: 1.6 });
      s.forEach((b) => saturate(b, 1.2));
      return s;
    },
    -18,
  ],

  // ---- Große Serien
  rise: [
    () =>
      wide(0.62, 231, (b, r, side) => {
        // rückwärts anschwellende Luft: kündigt den Moment an
        noise(b, 0, 0.62, 1, r, { kind: 'band', f: (u) => 500 + 6200 * u ** 2, q: 1.1, env: (u) => u ** 3 * (1 - Math.max(0, u - 0.97) / 0.03) });
        for (const n of ['A4', 'D5', 'A5']) partial(b, 0, freq(n) * 0.5 * (1 + side * 0.002), 0.03, 9, { to: freq(n), glide: 0.25, attack: 0.4 });
      }),
    -25,
  ],
  boom: [
    () => {
      const s = wide(2.0, 241, (b, r) => {
        partial(b, 0, 104, 1.2, 1.5, { to: 36.7, glide: 0.09, attack: 0.003 });
        partial(b, 0, 208, 0.35, 0.4, { to: 73.4, glide: 0.07 });
        noise(b, 0, 0.5, 0.45, r, { kind: 'low', f: (u) => 900 * (1 - u) + 120, env: swell(0.02, 3) });
        // Anschlag und Fahne in der Mitte: So ist der Schlag auch ohne Tieftöner zu hören
        noise(b, 0, 0.22, 0.95, r, { kind: 'band', f: (u) => 1500 - 900 * u, q: 0.7, env: swell(0.03, 2.6) });
        noise(b, 0, 1.6, 0.2, r, { kind: 'band', f: (u) => 4200 - 2600 * u, q: 0.6, env: swell(0.03, 3) });
      });
      s.forEach((b) => saturate(b, 1.4));
      return s;
    },
    -17,
  ],
  firework: [
    () => {
      const r = makeRng(251);
      const s = wide(1.9, 252, (b, q) => {
        partial(b, 0, 96, 0.8, 0.45, { to: 48, glide: 0.05, attack: 0.003 });
        noise(b, 0, 0.36, 1, q, { kind: 'band', f: (u) => 1000 * (1 - u) + 320, q: 0.6, env: swell(0.03, 2.6) });
      });
      grains(s, r, { from: 0.16, dur: 1.3, count: 140, f: [1800, 6600], t60: [0.008, 0.04], amp: 0.42, early: 1.3 });
      s.forEach((b) => filter(b, 'low', 4300));
      return s;
    },
    -25,
  ],

  // ---- Oberfläche
  tap: [
    () =>
      mono(0.09, (b) => {
        partial(b, 0, 1318, 0.6, 0.035);
        partial(b, 0, 440, 0.5, 0.045);
        noise(b, 0, 0.006, 0.3, makeRng(261), { kind: 'band', f: 3000, env: swell(0.2, 1) });
      }),
    -34,
  ],

  // ---- Schlagzeug
  kick: [
    () =>
      mono(0.4, (b) => {
        partial(b, 0, 152, 1, 0.32, { to: 47, glide: 0.028, attack: 0.0015 });
        partial(b, 0, 420, 0.4, 0.05, { to: 140, glide: 0.012 });
        noise(b, 0, 0.014, 0.6, makeRng(271), { kind: 'low', f: 3200, env: swell(0.08, 2) });
        saturate(b, 1.8);
      }),
    -18,
  ],
  snap: [
    () =>
      wide(0.32, 281, (b, r) => {
        for (const [t, a] of [[0, 0.5], [0.011, 0.6], [0.021, 1]] as const) noise(b, t, 0.12, a, r, { kind: 'band', f: 1850, q: 1.5, env: swell(0.02, 5) });
        noise(b, 0.02, 0.2, 0.25, r, { kind: 'band', f: 3800, q: 0.7, env: swell(0.02, 3) });
      }),
    -22,
  ],
  hat: [
    () =>
      mono(0.08, (b) => {
        noise(b, 0, 0.07, 1, makeRng(291), { kind: 'high', f: 7200, q: 0.8, env: swell(0.06, 3.5) });
        filter(b, 'low', 12500);
      }),
    -31,
  ],
  shaker: [
    () =>
      mono(0.12, (b) => {
        noise(b, 0, 0.11, 1, makeRng(301), { kind: 'band', f: 6200, q: 0.9, env: (u) => Math.sin(Math.PI * u ** 0.6) ** 2 });
      }),
    -31,
  ],
  open: [
    () =>
      wide(0.36, 311, (b, r) => {
        noise(b, 0, 0.34, 1, r, { kind: 'high', f: 6800, q: 0.8, env: swell(0.02, 2.6) });
        filter(b, 'low', 12000);
      }),
    -31,
  ],
  tom: [
    () =>
      mono(0.45, (b) => {
        partial(b, 0, 210, 1, 0.34, { to: 147, glide: 0.04 });
        partial(b, 0, 334, 0.3, 0.16, { to: 236, glide: 0.04 });
        noise(b, 0, 0.02, 0.25, makeRng(321), { kind: 'low', f: 1800, env: swell(0.1, 2) });
      }),
    -21,
  ],

  // ---- Umgebung (Schleifen und Vogelstimmen)
  wind: [
    () =>
      loop(
        wide(7, 331, (b, r) => {
          noise(b, 0, 7, 1, r, { kind: 'band', f: (u) => 420 + 160 * Math.sin(u * 19) + 90 * Math.sin(u * 47 + 1), q: 0.55, env: (u) => 0.75 + 0.25 * Math.sin(u * 31 + 2) });
          noise(b, 0, 7, 0.25, r, { kind: 'band', f: 1900, q: 0.5, env: (u) => 0.7 + 0.3 * Math.sin(u * 23) });
        }),
        1,
      ),
    -30,
  ],
  tunnel: [
    () =>
      loop(
        wide(7, 341, (b, r, side) => {
          noise(b, 0, 7, 1, r, { kind: 'low', f: 150, q: 0.9, env: (u) => 0.8 + 0.2 * Math.sin(u * 27 + side) });
          noise(b, 0, 7, 0.4, r, { kind: 'band', f: (u) => 330 + 40 * Math.sin(u * 13), q: 3, env: (u) => 0.6 + 0.4 * Math.sin(u * 17 + 1) });
          noise(b, 0, 7, 0.3, r, { kind: 'band', f: (u) => 760 + 90 * Math.sin(u * 11 + 2), q: 1.4, env: (u) => 0.6 + 0.4 * Math.sin(u * 21) });
        }),
        1,
      ),
    -30,
  ],
  // Wasser: Rauschen des Falls, darüber Plätschern
  water: [
    () =>
      loop(
        wide(7, 361, (b, r, side) => {
          noise(b, 0, 7, 0.8, r, { kind: 'band', f: (u) => 900 + 120 * Math.sin(u * 13 + side), q: 0.4, env: (u) => 0.85 + 0.15 * Math.sin(u * 29) });
          noise(b, 0, 7, 0.5, r, { kind: 'band', f: (u) => 2600 + 300 * Math.sin(u * 37), q: 0.6, env: (u) => 0.7 + 0.3 * Math.sin(u * 53 + side) });
          for (let t = 0.05; t < 6.8; t += 0.03 + r() * 0.12) {
            const f = 500 + r() * 1100;
            partial(b, t, f, 0.1 + 0.16 * r(), 0.05 + r() * 0.05, { to: f * (1.3 + r() * 0.5), glide: 0.03, attack: 0.004 });
          }
        }),
        1,
      ),
    -30,
  ],
  // Regen: feines Rauschen in der Luft, darunter einzelne Tropfen auf Stein und Blech
  rain: [
    () =>
      loop(
        wide(5.5, 381, (b, r, side) => {
          noise(b, 0, 5.5, 0.7, r, { kind: 'band', f: (u) => 3400 + 260 * Math.sin(u * 17 + side), q: 0.35, env: (u) => 0.85 + 0.15 * Math.sin(u * 23 + side) });
          noise(b, 0, 5.5, 0.35, r, { kind: 'band', f: 1100, q: 0.5, env: (u) => 0.8 + 0.2 * Math.sin(u * 41) });
          for (let t = 0.03; t < 5.4; t += 0.012 + r() * 0.05) {
            const f = 1500 + r() * 2600;
            partial(b, t, f, 0.05 + 0.13 * r() * r(), 0.012 + r() * 0.02, { to: f * 0.7, glide: 0.01, attack: 0.002 });
          }
        }),
        1,
      ),
    -31,
  ],
  // Grillen und Frösche der Dschungelnacht
  crickets: [
    () =>
      loop(
        wide(7, 371, (b, r) => {
          for (const [f, every, amp] of [[4300, 0.62, 0.35], [3650, 0.87, 0.28], [5100, 1.13, 0.2]] as const)
            for (let t = r() * 0.4; t < 6.7; t += every * (0.92 + r() * 0.16)) for (let i = 0; i < 4; i++) partial(b, t + i * 0.036, f * (0.995 + r() * 0.01), amp, 0.05, { attack: 0.008 });
          for (let t = 0.8; t < 6.4; t += 1.3 + r() * 1.4) for (let i = 0; i < 2; i++) partial(b, t + i * 0.13, 420 + r() * 60, 0.35, 0.1, { to: 330, glide: 0.05, attack: 0.012 });
        }),
        1,
      ),
    -37,
  ],
  // Tropfen in der Kristallhöhle
  drip: [
    () =>
      mono(0.5, (b) => {
        partial(b, 0, 880, 0.7, 0.12, { to: 1480, glide: 0.03, attack: 0.002 });
        partial(b, 0.055, 1320, 0.4, 0.3, { to: 1720, glide: 0.04, attack: 0.002 });
      }),
    -32,
  ],
  ...Object.fromEntries(
    [0, 1, 2, 3].map((v) => [
      `bird${v}`,
      [
        () =>
          mono(1.1, (b) => {
            const r = makeRng(351 + v * 5);
            let t = 0.02;
            const base = 2700 + r() * 900;
            for (let i = 0; i < 3 + Math.floor(r() * 4) && t < 0.9; i++) {
              const f = base * (0.85 + r() * 0.5);
              const d = 0.05 + r() * 0.08;
              partial(b, t, f, 0.5 + 0.5 * r(), d * 2.2, { to: f * (r() < 0.5 ? 1.22 : 0.8), glide: d * 0.6, attack: 0.012 });
              t += d + 0.03 + r() * 0.09;
            }
          }),
        -37,
      ] as Entry,
    ]),
  ),
} satisfies Record<string, Entry>;

/** Räume für den Hall */
export const ROOMS = {
  /** Straße: kurze Rückwürfe der Fassaden */
  street: () => room(1.3, 7000, 1800, [[0.017, 2.2], [0.029, 1.6], [0.047, 1.2], [0.071, 0.8]], 5),
  /** Tunnel: lang und dunkel */
  tube: () => room(2.4, 4200, 700, [[0.011, 3], [0.023, 2.6], [0.037, 2.2], [0.055, 1.7], [0.079, 1.3]], 9),
};

/** Klänge, die nur die Musik braucht: Ist sie aus, werden sie gar nicht erst berechnet. */
const MUSIC = /^(kick|snap|hat|shaker|open|tom|pad:|bass:|pluck:)/;
/** Kommt zuletzt dran: Umgebung und Seltenes */
const LATE = /^(bird|firework|wind|tunnel|water|rain|crickets|drip|glass|crash|powerdown|crate|jar)/;

/** Alle Klänge in der Reihenfolge, in der sie gebraucht werden: Bewegung und Antworten, Räume, Musik, Umgebung. */
export function bankKeys(music = true): string[] {
  const own = Object.keys(SOUNDS);
  const tones = (Object.keys(ZONES) as Instrument[]).flatMap((i) => ZONES[i].map((n) => `${i}:${midi(n)}`));
  const all = [...own.filter((k) => !LATE.test(k) && !MUSIC.test(k)), ...tones.filter((k) => !MUSIC.test(k)), 'room:street', 'room:tube', ...own.filter((k) => LATE.test(k))];
  return music ? [...all, ...own.filter((k) => MUSIC.test(k)), ...tones.filter((k) => MUSIC.test(k))] : all;
}

/** Umgebung in Schleife */
export const LOOPS = new Set(['wind', 'tunnel', 'water', 'rain', 'crickets']);

export interface Rendered {
  data: Sound;
  /** Abtastrate */
  rate: number;
}

/** Einen Klang berechnen. Unbekannte Namen sind ein Programmierfehler. */
export function render(key: string): Rendered {
  const [name, arg] = key.split(':');
  if (name === 'room') return { data: ROOMS[arg as keyof typeof ROOMS](), rate: SR };
  if (arg) {
    const [make, lufs] = PLAY[name as Instrument];
    const s = trim(level(make(Number(arg)), lufs));
    return name === 'pad' ? { data: halve(s), rate: SR / 2 } : { data: s, rate: SR };
  }
  const e = (SOUNDS as Record<string, Entry>)[name];
  if (!e) throw new Error(`Unbekannter Klang: ${key}`);
  const s = level(e[0](), e[1]);
  // Schleifen müssen Anfang und Ende behalten
  if (LOOPS.has(name)) return { data: halve(s), rate: SR / 2 };
  return { data: trim(s), rate: SR };
}
