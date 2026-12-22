// Die Musik: ein leichter, federnder Lauf-Groove in D-Dur, komponiert als Notenliste und live aus der Klangbank
// gespielt. Sie wächst mit dem Lauf: im Menü nur Flächen und Glocken, im Spiel kommen Schlagzeug und Bass dazu, mit
// jeder guten Serie weitere Stimmen. So klingt kein Durchgang wie der vorige, und Erfolg ist hörbar.
import { makeRng, type Rng } from '../util';
import type { Instrument } from './bank';
import { midi } from './dsp';

export const BPM = 110;
/** Dauer einer Sechzehntel in Sekunden */
export const STEP = 60 / BPM / 4;
export const BAR = 16 * STEP;
/** Schwung: jede zweite Sechzehntel kommt etwas später */
const SWING = 0.13;

export interface Note {
  /** Beginn im Takt (Sekunden) */
  t: number;
  /** Instrument aus der Klangbank oder Name eines Schlagzeugklangs */
  key: Instrument | 'kick' | 'snap' | 'hat' | 'shaker' | 'open' | 'tom' | 'air';
  /** Halbton (nur Instrumente) bzw. Abspielgeschwindigkeit (Schlagzeug) */
  n: number;
  gain: number;
  pan: number;
  /** Anteil, der in den Hall geht */
  room: number;
}

interface Chord {
  bass: string;
  keys: readonly string[];
  arp: readonly string[];
}
const CHORDS = {
  D: { bass: 'D2', keys: ['A3', 'D4', 'E4', 'F#4'], arp: ['D4', 'F#4', 'A4', 'D5', 'E5', 'F#5'] },
  Bm: { bass: 'B1', keys: ['A3', 'B3', 'D4', 'F#4'], arp: ['B3', 'D4', 'F#4', 'A4', 'B4', 'D5'] },
  G: { bass: 'G2', keys: ['B3', 'D4', 'F#4', 'A4'], arp: ['B3', 'D4', 'G4', 'A4', 'B4', 'D5'] },
  As: { bass: 'A2', keys: ['A3', 'D4', 'E4', 'G4'], arp: ['A3', 'D4', 'E4', 'A4', 'B4', 'E5'] },
  A: { bass: 'A2', keys: ['A3', 'C#4', 'E4', 'G4'], arp: ['A3', 'C#4', 'E4', 'A4', 'C#5', 'E5'] },
  A6: { bass: 'A2', keys: ['A3', 'C#4', 'E4', 'F#4'], arp: ['A3', 'C#4', 'E4', 'F#4', 'A4', 'C#5'] },
  Fm: { bass: 'F#2', keys: ['A3', 'C#4', 'E4', 'F#4'], arp: ['A3', 'C#4', 'F#4', 'A4', 'C#5', 'E5'] },
  Em: { bass: 'E2', keys: ['B3', 'D4', 'E4', 'G4'], arp: ['B3', 'E4', 'G4', 'B4', 'D5', 'E5'] },
} satisfies Record<string, Chord>;
type ChordName = keyof typeof CHORDS;

type Tune = readonly (readonly [number, string])[];
interface Section {
  /** je Takt ein Akkord – oder zwei für die beiden Takthälften */
  chords: readonly (ChordName | readonly [ChordName, ChordName])[];
  /** Melodie: [Sechzehntel ab Abschnittsbeginn, Note] */
  tune: Tune;
}

const A: Section = {
  chords: ['D', 'D', 'Bm', 'Bm', 'G', 'G', 'As', 'A'],
  tune: [
    [0, 'F#5'], [3, 'E5'], [6, 'D5'], [10, 'A4'], [12, 'B4'], [16, 'D5'], [22, 'E5'], [24, 'D5'],
    [32, 'F#5'], [35, 'E5'], [38, 'D5'], [42, 'B4'], [44, 'D5'], [48, 'A4'],
    [64, 'B4'], [67, 'D5'], [70, 'E5'], [74, 'D5'], [76, 'B4'], [80, 'D5'], [83, 'E5'], [86, 'F#5'],
    [96, 'E5'], [102, 'D5'], [104, 'E5'], [108, 'F#5'], [112, 'E5'], [118, 'A4'], [120, 'B4'], [124, 'C#5'],
  ],
};
const B: Section = {
  chords: ['G', 'A6', 'Fm', 'Bm', 'Em', ['As', 'A'], 'D', 'D'],
  tune: [
    [0, 'D5'], [4, 'E5'], [6, 'F#5'], [12, 'A5'], [16, 'E5'], [20, 'F#5'], [22, 'E5'], [28, 'C#5'],
    [32, 'C#5'], [36, 'E5'], [38, 'F#5'], [44, 'E5'], [48, 'D5'], [52, 'F#5'], [56, 'B4'],
    [64, 'G5'], [67, 'F#5'], [70, 'E5'], [74, 'D5'], [76, 'B4'], [80, 'D5'], [83, 'E5'], [88, 'E5'], [92, 'C#5'],
    [96, 'D5'], [102, 'A4'], [108, 'F#4'], [112, 'A4'], [120, 'E5'], [124, 'F#5'],
  ],
};
/** Zwischenteil ohne Melodie: Hier darf das Ohr ausruhen */
const C: Section = { chords: ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'A'], tune: [] };
const FORM = [A, B, A, C];
/** So viele Takte, bis die Form von vorn beginnt */
export const CYCLE = FORM.length * 8;

const KEYS = [
  [0, 3, 6, 10, 13],
  [0, 3, 6, 8, 11, 14],
  [0, 6, 10, 13],
];
const ACCENT = [1, 0.62, 0.78, 0.66, 0.84, 0.6];

/**
 * Ein Takt Musik.
 * @param index fortlaufende Taktnummer @param power 0 = Menü … 4 = große Serie oder Turbo @param seed Lauf (für Abwechslung)
 */
export function bar(index: number, power: number, seed: number): Note[] {
  const out: Note[] = [];
  const rng = makeRng(seed * 131 + index * 977 + 5);
  const section = FORM[Math.floor(index / 8) % FORM.length];
  const round = Math.floor(index / 8);
  const k = index % 8;
  const slot = section.chords[k];
  const chordAt = (step: number): Chord => CHORDS[typeof slot === 'string' ? slot : slot[step < 8 ? 0 : 1]];
  const next = section.chords[(k + 1) % 8];
  const ahead: Chord = CHORDS[typeof next === 'string' ? next : next[0]];
  const time = (step: number) => (step + (step % 2 === 1 ? SWING : 0)) * STEP;
  /** Menschliches Spiel: ein paar Millisekunden und ein Hauch Lautstärke daneben */
  const put = (step: number, key: Note['key'], n: number, gain: number, pan = 0, room = 0.12, loose = 0.006) =>
    out.push({ t: Math.max(0, time(step) + (rng() - 0.5) * loose), key, n, gain: gain * (0.92 + rng() * 0.16), pan, room });

  if (power === 0) {
    menu(put, rng, chordAt, section, k, round);
    return out;
  }

  // Fläche: hält die Akkorde zusammen, wird mit mehr Schlagzeug leiser
  if (k % 2 === 0) for (const n of [1, 3]) put(0, 'pad', midi(chordAt(0).keys[n]), power > 2 ? 0.55 : 0.75, n === 1 ? -0.3 : 0.3, 0.2);

  // Akkorde: Marimba im Wechselschritt
  const pattern = KEYS[(k + (round % 2)) % 3 === 2 ? 2 : k % 2];
  pattern.forEach((s, i) => {
    chordAt(s).keys.forEach((n, j) => {
      if (i > 0 && rng() < 0.18) return;
      put(s, i % 2 || power < 2 ? 'marimba' : 'keys', midi(n), (i % 2 || power < 2 ? 0.46 : 0.42) * ACCENT[i], (j - 1.5) * 0.22, 0.16, 0.012);
    });
  });

  // Bass
  const root = midi(chordAt(0).bass);
  const half = midi(chordAt(8).bass);
  put(0, 'bass', root, 0.34, 0, 0);
  if (rng() < 0.75) put(3, 'bass', root, 0.2, 0, 0);
  put(6, 'bass', root + (root < 40 ? 12 : 7), 0.26, 0, 0);
  put(8, 'bass', half, 0.3, 0, 0);
  if (power > 1) put(11, 'bass', half + (half < 40 ? 12 : 0), 0.22, 0, 0);
  // Anlauf auf den nächsten Akkord
  const target = midi(ahead.bass);
  if (target !== half) put(14, 'bass', target + (target > half ? -2 : 2), 0.22, 0, 0);
  else put(14, 'bass', half + 7, 0.19, 0, 0);

  // Schlagzeug
  const last = k === 7;
  put(0, 'kick', 1, 0.4, 0, 0, 0);
  put(8, 'kick', 1, 0.35, 0, 0, 0);
  if (power > 1) put(k % 2 ? 7 : 6, 'kick', 1, 0.21, 0, 0, 0);
  if (power > 2 && rng() < 0.5) put(14, 'kick', 1, 0.18, 0, 0, 0);
  if (power > 1 || round > 0) for (const s of [4, 12]) put(s, 'snap', 1, power > 2 ? 0.52 : 0.42, 0.06, 0.22, 0.003);
  for (let s = 0; s < 16; s++) {
    const off = s % 4 === 2;
    if (s % 2 === 1 && power < 3) continue;
    put(s, off ? 'hat' : 'shaker', 0.96 + rng() * 0.08, off ? 0.95 : s % 2 ? 0.42 : 0.7, off ? 0.25 : -0.25, 0.04, 0.005);
  }
  if (power > 2 && k % 2 === 1) put(14, 'open', 1, 0.7, 0.25, 0.1);
  if (last) {
    // kleiner Übergang ans Ende jedes Abschnitts
    [10, 12, 13, 14, 15].forEach((s, i) => rng() < 0.85 && put(s, 'tom', 1.3 - i * 0.11, 0.26 + i * 0.03, 0.35 - i * 0.17, 0.2));
  }
  if (k === 0 && round > 0) put(0, 'air', 1, 0.7, 0, 0.3);

  // Melodie: erst Marimba, in der Wiederholung Glocke; einzelne Töne bleiben mal weg
  const lead: Instrument = round % 4 === 1 ? 'bell' : round % 4 === 2 && round > 3 ? 'pluck' : 'marimba';
  for (const [s, n] of section.tune) {
    if (Math.floor(s / 16) !== k) continue;
    if (power < 2 && s % 32 >= 16) continue;
    if (s % 16 && rng() < 0.12) continue;
    const m = midi(n);
    put(s % 16, lead, m, lead === 'bell' ? 0.5 : 0.72, 0.12, 0.28);
    if (power > 3) put(s % 16, 'bell', m + 12, 0.2, -0.3, 0.4);
  }

  // Läufer: gebrochene Akkorde, sobald es gut läuft – und im Zwischenteil, wo die Melodie schweigt
  if (power > 2 || (!section.tune.length && power > 0)) {
    const way = [0, 2, 1, 3, 2, 4, 3, 5];
    for (let s = 0; s < 16; s++) {
      if (power < 3 && s % 2) continue;
      const c = chordAt(s).arp;
      put(s, 'pluck', midi(c[way[(s + k * 3) % 8]]), (s % 4 ? 0.22 : 0.33) * (section.tune.length ? 0.8 : 1.15), s % 2 ? 0.45 : -0.45, 0.25);
    }
  }
  return out;
}

/** Startbildschirm: ruhige Flächen, einzelne Glocken – leise genug, um dabei eine Liste auszusuchen. */
function menu(put: (step: number, key: Note['key'], n: number, gain: number, pan?: number, room?: number, loose?: number) => void, rng: Rng, chordAt: (s: number) => Chord, section: Section, k: number, round: number) {
  const c = chordAt(0);
  if (k % 2 === 0) for (const n of [0, 2]) put(0, 'pad', midi(c.keys[n]), 0.9, n ? 0.3 : -0.3, 0.3);
  put(0, 'bass', midi(c.bass), 0.17, 0, 0);
  c.keys.forEach((n, j) => put(j * 0.5, 'keys', midi(n), 0.36, (j - 1.5) * 0.2, 0.3));
  if (rng() < 0.7) put(10, 'keys', midi(chordAt(10).keys[3]), 0.24, 0.2, 0.3);
  for (const [s, n] of section.tune) {
    // nur jede Phrase einmal, dazwischen Stille
    if (Math.floor(s / 16) !== k || (s % 32 >= 16 && round % 2 === 0) || rng() < 0.3) continue;
    put(s % 16, 'bell', midi(n), 0.42, 0.2, 0.5, 0.02);
  }
}
