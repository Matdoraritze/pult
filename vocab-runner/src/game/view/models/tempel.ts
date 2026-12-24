// Hindernisse und Tor der Tempelstadt. Maße wie in der Wortstadt (SPEC in track.ts): Block und Säulentrommel zum
// Überspringen, Reliefsturz und Rankenstamm zum Unterrutschen, die Steinschlange statt der Straßenbahn.
// Die Kante, auf die es ankommt, ist rot-weiß bemalt – so liest man sie auf den ersten Blick.
import { mat4, type P2, type P3 } from '../mesh';
import type { Kit } from '../world/kit';
import { GOLD, MOSSY, PALE, STONE, sunDisc } from '../world/ruinen';
import { GATE_X } from './gate';

const RED = 0xc8402f;
const CREAM = 0xfff1d6;
const TAU = Math.PI * 2;

/** Bemaltes Band aus Feldern in Rot und Weiß, Vorderseite bei z. */
function painted(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, n: number, d = 0.05) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) k.g.use('glatt', { tint: i % 2 ? CREAM : RED, gloss: 0.15 }).box(x0 + i * w, y0, z - d, x0 + (i + 1) * w, y1, z, 'k' + (i ? 'l' : '') + (i < n - 1 ? 'r' : ''));
}

/** Schläuche quer zum Weg: Querschnitte (z, halbe Breite, unten, oben) von hinten nach vorn. */
type Cut = readonly [z: number, w: number, y0: number, y1: number];
function loft(k: Kit, cuts: readonly Cut[], seg: number, steps: number, pow = 0.62, u0 = 0, u1 = 1) {
  k.g.grid(seg, steps, (u, v) => {
    const f = v * (cuts.length - 1);
    const i = Math.min(cuts.length - 2, Math.floor(f));
    const t = f - i;
    const e = t * t * (3 - 2 * t);
    const m = (q: 0 | 1 | 2 | 3) => cuts[i][q] + (cuts[i + 1][q] - cuts[i][q]) * (q ? e : t);
    const a = (u0 + (u1 - u0) * u) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const [y0, y1] = [m(2), m(3)];
    return [Math.sign(c) * Math.pow(Math.abs(c), pow) * m(1), (y0 + y1) / 2 + (Math.sign(s) * Math.pow(Math.abs(s), pow) * (y1 - y0)) / 2, m(0)];
  }, (u) => {
    const s = Math.sin((u0 + (u1 - u0) * u) * TAU);
    return 0.72 + 0.28 * Math.max(0, Math.min(1, s + 0.7));
  });
}

/** Reliefblock mit bemalter Oberkante. */
export function buildBlock(k: Kit) {
  const g = k.g;
  g.use('tempelstein', { tint: MOSSY, scale: 0.5 }).bevel(-0.98, 0, -0.62, 0.98, 0.16, 0.02, 0.03, 'b', 0.6);
  g.use('tempelstein', { tint: STONE, scale: 0.5 }).bevel(-0.93, 0.14, -0.58, 0.93, 0.72, -0.03, 0.03, 'b', 0.75);
  g.use('relief', { tint: PALE, scale: 0.29 }).quad([-0.87, 0.16, -0.022], [0.87, 0.16, -0.022], [0.87, 0.72, -0.022], [-0.87, 0.72, -0.022], [0.7, 0.7, 1, 1]);
  g.use('tempelstein', { tint: PALE, scale: 0.4 }).bevel(-0.99, 0.72, -0.64, 0.99, 0.9, 0.0, 0.03);
  painted(k, -0.96, 0.96, 0.74, 0.88, 0.022, 8, 0.03);
  g.use('metall', GOLD).box(-0.97, 0.7, -0.03, 0.97, 0.728, 0.012, 'k');
  // zwei Goldknäufe obenauf
  for (const s of [-1, 1]) g.use('metall', GOLD).lathe(s * 0.84, 0.88, -0.32, [[0.09, 0], [0.11, 0.03], [0.05, 0.07], [0.001, 0.12]], k.far ? 7 : 12, { smooth: 60 });
}

/** Umgestürzte Säulentrommel, mit Seilen und bemalten Ringen. */
export function buildDrum(k: Kit) {
  const g = k.g;
  const n = k.far ? 10 : 20;
  k.push(mat4.move(-0.98, 0.45, -0.42).multiply(mat4.rotZ(-Math.PI / 2)));
  const ring = (y0: number, y1: number, r: number) => g.lathe(0, y0, 0, [[r - 0.03, 0], [r, 0.02], [r, y1 - y0 - 0.02], [r - 0.03, y1 - y0]], n, { smooth: 30 });
  g.use('tempelstein', { tint: STONE, scale: 0.5 }).lathe(0, 0, 0, [[0.001, 0], [0.36, 0], [0.4, 0.04], [0.4, 1.92], [0.36, 1.96], [0.001, 1.96]], n, { smooth: 30 });
  g.use('relief', { tint: PALE, scale: 0.33 }).lathe(0, 0.65, 0, [[0.43, 0], [0.43, 0.66]], n);
  g.use('metall', GOLD);
  ring(0.6, 0.67, 0.45);
  ring(1.29, 1.36, 0.45);
  for (const [i, y] of [0.05, 0.19, 0.33, 1.45, 1.59, 1.73].entries()) {
    g.use('glatt', { tint: i % 2 ? CREAM : RED, gloss: 0.15 });
    ring(y, y + 0.14, 0.42);
  }
  k.pop();
  // Keile aus Stein halten sie fest
  for (const s of [-1, 1]) for (const z of [0.0, -0.86]) g.use('fels', { tint: 0xe0d8c6, scale: 0.3 }).bevel(s * 0.62 - 0.14, 0, z - 0.1, s * 0.62 + 0.14, 0.17, z + 0.1, 0.04, 'b', 0.6);
}

/** Steinpfosten am Rand der Spur. */
function post(k: Kit, x: number) {
  const g = k.g;
  g.use('tempelstein', { tint: MOSSY, scale: 0.4 }).bevel(x - 0.22, 0, -0.5, x + 0.22, 0.3, -0.02, 0.03, 'b', 0.6);
  g.use('tempelstein', { tint: PALE, scale: 0.4 }).bevel(x - 0.13, 0.28, -0.4, x + 0.13, 3.0, -0.12, 0.025, 'b');
  g.use('metall', GOLD);
  for (const y of [0.42, 2.6]) g.box(x - 0.145, y, -0.415, x + 0.145, y + 0.06, -0.105);
}

/** Hängender Reliefsturz mit bemalten Zähnen: drunter durchrutschen. */
export function buildLintel(k: Kit) {
  const g = k.g;
  for (const s of [-1, 1]) post(k, s * 1.13);
  g.use('tempelstein', { tint: STONE, scale: 0.5 }).bevel(-1.3, 2.98, -0.52, 1.3, 3.24, 0.02, 0.03).bevel(-0.95, 3.24, -0.46, 0.95, 3.42, -0.04, 0.03, 'b');
  // Platte an Ketten
  g.use('tempelstein', { tint: PALE, scale: 0.5 }).bevel(-0.99, 1.6, -0.42, 0.99, 2.66, -0.12, 0.03);
  g.use('relief', { tint: PALE, scale: 0.5 }).quad([-0.94, 1.66, -0.108], [0.94, 1.66, -0.108], [0.94, 2.6, -0.108], [-0.94, 2.6, -0.108]);
  g.use('metall', GOLD);
  for (const x of [-0.72, 0.72]) for (const z of [-0.18, -0.36]) g.rod([x, 2.64, z], [x, 3.0, z], 0.022, 5);
  // Sonnenauge in der Mitte
  k.push(mat4.move(0, 2.13, -0.1).multiply(mat4.rotX(Math.PI / 2)));
  g.lathe(0, 0, 0, [[0.36, 0], [0.36, 0.05], [0.28, 0.08], [0.24, 0.04]], k.far ? 12 : 22, { smooth: 35 });
  g.use('glatt', { tint: 0xffa63c, emit: 0.34, gloss: 0.6 }).lathe(0, 0, 0, [[0.24, 0.03], [0.17, 0.09], [0.001, 0.12]], k.far ? 10 : 18, { smooth: 80 });
  k.pop();
  // Zähne: abwechselnd rot und weiß, Spitze nach unten
  const m = 8;
  const w = 1.96 / m;
  for (let i = 0; i < m; i++) {
    const a = -0.98 + i * w;
    const b = a + w;
    g.use('glatt', { tint: i % 2 ? 0xf0b040 : RED, gloss: 0.15 });
    const [p, q, r]: P3[] = [[a, 1.6, -0.14], [b, 1.6, -0.14], [(a + b) / 2, 1.26, -0.24]];
    const [p1, q1]: P3[] = [[a, 1.6, -0.4], [b, 1.6, -0.4]];
    g.tri3(r, q, p).tri3(r, q1, q).tri3(r, p1, q1).tri3(r, p, p1);
  }
}

/** Quer gewachsener Stamm mit Ranken und Stofffahnen: drunter durchrutschen. */
export function buildTrunk(k: Kit) {
  const g = k.g;
  const n = k.far ? 8 : 14;
  // Astgabeln links und rechts
  for (const s of [-1, 1]) {
    g.use('rinde', { tint: 0xb7a98a, scale: 0.8 }).tube([[s * 1.26, 0, -0.3], [s * 1.12, 0.9, -0.24], [s * 1.18, 1.7, -0.3], [s * 1.08, 2.5, -0.26], [s * 1.24, 3.35, -0.34]], 0.15, k.far ? 6 : 9, 0.07);
    g.tube([[s * 1.12, 1.9, -0.27], [s * 1.28, 2.5, -0.1], [s * 1.3, 3.1, 0.02]], 0.07, 6, 0.03);
  }
  // Stamm
  g.use('rinde', { tint: 0xc4b592, scale: 1 }).tube([[-1.42, 1.92, -0.32], [-0.7, 1.78, -0.26], [0.05, 1.75, -0.27], [0.75, 1.82, -0.24], [1.44, 2.0, -0.3]], 0.31, n, 0.26, true);
  g.use('laub', { tint: 0xa9c46a, scale: 0.7 });
  for (const [x, w] of [[-0.62, 0.5], [0.34, 0.66]] as const) g.grid(6, 3, (u, v) => {
    const a = 0.35 + (1 - u) * 2.3;
    const r = 0.335 + 0.03 * Math.sin(v * Math.PI);
    return [x + (v - 0.5) * w, 1.77 + Math.sin(a) * r, -0.265 + Math.cos(a) * r];
  });
  // Seil mit bemalten Holzplättchen als Unterkante
  const m = 8;
  const w = 1.96 / m;
  for (let i = 0; i < m; i++) {
    const a = -0.98 + i * w;
    const sag = 0.03 * Math.sin((i / (m - 1)) * Math.PI);
    g.use('glatt', { tint: i % 2 ? CREAM : RED, gloss: 0.15 }).box(a + 0.012, 1.25 - sag, -0.03, a + w - 0.012, 1.5 - sag, 0.0, '');
    if (!k.far) g.use('rinde', { tint: 0xd8c18f }).rod([a + w / 2, 1.48 - sag, -0.02], [a + w / 2, 1.72, -0.02], 0.012, 4);
  }
  g.use('rinde', { tint: 0xd8c18f }).tube(Array.from({ length: 7 }, (_, i): P3 => [-1.12 + i * 0.373, 1.52 - 0.03 * Math.sin((i / 6) * Math.PI), -0.015]), 0.022, 5);
  // Lianen, die vom Stamm nach oben laufen
  g.use('rinde', { tint: 0x8ea55c });
  for (const [x, a] of [[-0.8, 0.2], [0.1, -0.3], [0.86, 0.15]] as const) g.tube([[x, 1.98, -0.1], [x + a, 2.5, 0.02], [x + a * 0.4, 3.0, -0.1], [x + a, 3.38, -0.3]], 0.035, 5, 0.02);
  g.tube([[-1.24, 3.3, -0.34], [-0.5, 3.12, -0.3], [0.4, 3.08, -0.32], [1.24, 3.3, -0.34]], 0.05, 6);
  // Blüten
  for (const [x, y, z, c] of [[-0.95, 2.14, -0.05, 0xff7fb0], [0.72, 2.12, 0.0, 0xffd15a], [0.05, 2.06, 0.02, 0xff9a5a]] as const)
    g.use('glatt', { tint: c }).lathe(x, y, z, [[0.02, -0.04], [0.09, 0.02], [0.13, 0.07], [0.05, 0.05], [0.001, 0.04]], k.far ? 6 : 10, { smooth: 50 });
}

export interface Serpent {
  scale: number;
  crest: number;
  eye: number;
}
export const SERPENTS: readonly Serpent[] = [
  { scale: 0x9ccbb0, crest: 0xd84a36, eye: 0xffb43a },
  { scale: 0xe0a98a, crest: 0x2f9d94, eye: 0x5affe0 },
  { scale: 0xe6cd98, crest: 0x3a6fb4, eye: 0xff7a3a },
];
/** Stellen für das Augenleuchten (x, y, z) */
export const SERPENT_EYES: readonly P3[] = [[-0.72, 2.18, -0.6], [0.72, 2.18, -0.6]];

/** Gefiederte Steinschlange auf Rollen, 10,35 m lang; Maul vorn bei z = 0. */
export function buildSerpent(k: Kit, s: Serpent) {
  const g = k.g;
  const far = k.far;
  const LEN = 10.35;
  // Schlitten und Rollen
  g.use('holz', { tint: 0xa88457 }).bevel(-0.92, 0.3, -LEN + 0.1, 0.92, 0.46, -1.5, 0.03, 'b', 0.6);
  g.use('rinde', { tint: 0xb79f78, scale: 0.6 });
  for (let z = -1.9; z > -LEN + 0.2; z -= 1.62) {
    k.push(mat4.move(-1.0, 0.16, z).multiply(mat4.rotZ(-Math.PI / 2)));
    g.lathe(0, 0, 0, [[0.001, 0], [0.16, 0.0], [0.16, 2.0], [0.001, 2.0]], far ? 6 : 12);
    k.pop();
  }
  // Leib: Wellen im Rücken, Reliefpanzer, Goldringe
  const hump = (z: number) => 2.36 + 0.3 * Math.cos((z / LEN) * TAU * 2 + 0.6) - Math.max(0, -z - 9.2) * 0.9;
  const cuts: Cut[] = [];
  const steps = far ? 12 : 24;
  for (let i = 0; i <= steps; i++) {
    const z = -LEN + (i / steps) * (LEN - 1.7);
    const q = Math.max(0, -z - 9.4) / 0.95;
    cuts.push([z, 0.98 * (1 - 0.35 * q * q), 0.44, hump(z)]);
  }
  g.use('relief', { tint: s.scale, scale: 0.62, gloss: 0.2 });
  loft(k, cuts, far ? 12 : 22, steps, 0.6);
  // Schwanzkappe
  const t = cuts[0];
  g.use('tempelstein', { tint: s.scale, scale: 0.5 });
  const cap: P3[] = Array.from({ length: 12 }, (_, i) => {
    const a = (-i / 12) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    return [Math.sign(c) * Math.pow(Math.abs(c), 0.6) * t[1], (t[2] + t[3]) / 2 + (Math.sign(d) * Math.pow(Math.abs(d), 0.6) * (t[3] - t[2])) / 2, t[0]];
  });
  g.poly(cap, 0.8);
  // Bauchplatten in Hell
  for (const q of [-1, 1]) g.use('tempelstein', { tint: PALE, scale: 0.4 }).box(q > 0 ? 0.93 : -1.02, 0.46, -LEN + 0.5, q > 0 ? 1.02 : -0.93, 0.86, -1.9, 'b' + (q > 0 ? 'l' : 'r'), 0.75);
  g.use('metall', GOLD);
  for (let z = -2.35; z > -LEN + 0.9; z -= 2.1) loftRing(k, z, 1.02, 0.42, hump(z) + 0.045, 0.16);
  // Federkamm
  const m = 11;
  for (let i = 0; i < m; i++) {
    const z = -2.5 - i * 0.68;
    if (z < -LEN + 0.8) break;
    const y = hump(z) - 0.04;
    const h = 0.62 + 0.14 * Math.cos(i * 1.9);
    g.use('glatt', { tint: i % 2 ? s.crest : CREAM, gloss: 0.25 });
    feather(k, 0, y, z, 0, h, 0.5);
  }
  // Kopf
  g.use('beton', { tint: s.scale, scale: 0.7, gloss: 0.15 });
  loft(k, [[-2.15, 0.96, 1.1, 2.62], [-1.5, 1.0, 1.14, 2.82], [-0.85, 0.98, 1.16, 2.5], [-0.3, 0.8, 1.16, 1.98], [-0.05, 0.62, 1.2, 1.76], [0.0, 0.3, 1.32, 1.6], [0.0, 0.001, 1.45, 1.47]], far ? 12 : 22, far ? 10 : 20, 0.6);
  g.use('beton', { tint: s.scale, scale: 0.7 });
  loft(k, [[-1.9, 0.9, 0.34, 1.0], [-1.0, 0.92, 0.3, 0.86], [-0.4, 0.8, 0.3, 0.72], [-0.12, 0.6, 0.36, 0.64], [-0.06, 0.3, 0.42, 0.58], [-0.06, 0.001, 0.49, 0.51]], far ? 10 : 18, far ? 8 : 14, 0.6);
  // Schlund mit Glut
  g.use('glatt', { tint: 0x3a1512 }).box(-0.8, 0.7, -1.7, 0.8, 1.3, -1.0, 'btk');
  g.use('glatt', { tint: 0xff6a2a, emit: 0.36 }).quad([-0.62, 0.78, -0.985], [0.62, 0.78, -0.985], [0.62, 1.22, -0.985], [-0.62, 1.22, -0.985]);
  // Zähne
  for (const q of [-1, 1]) {
    g.use('glatt', { tint: 0xfff6e0, gloss: 0.4 });
    for (const [x, z, h, r] of [[0.5, -0.12, 0.46, 0.09], [0.68, -0.34, 0.24, 0.06], [0.78, -0.56, 0.2, 0.055], [0.24, -0.04, 0.2, 0.055]] as const) g.lathe(q * x, 1.24 - h, z, [[0.001, 0], [r * 0.6, h * 0.45], [r, h]], far ? 5 : 8, { smooth: 70 });
    for (const [x, z, h] of [[0.44, -0.2, 0.3], [0.66, -0.5, 0.18]] as const) g.lathe(q * x, 0.62, z, [[0.075, 0], [0.045, h * 0.55], [0.001, h]], far ? 5 : 8, { smooth: 70 });
    // Auge mit Goldrand und Braue
    k.push(mat4.move(q * 0.72, 2.16, -0.66).multiply(mat4.rotY(q * 0.62)).multiply(mat4.rotX(Math.PI / 2 - 0.35)));
    g.use('metall', GOLD).lathe(0, 0, 0, [[0.3, -0.12], [0.3, 0.06], [0.22, 0.1], [0.2, 0.02]], far ? 9 : 18, { smooth: 35 });
    g.use('glatt', { tint: s.eye, emit: 0.4, gloss: 0.7 }).lathe(0, 0, 0, [[0.21, 0], [0.16, 0.1], [0.001, 0.15]], far ? 8 : 16, { smooth: 80 });
    g.use('glatt', { tint: 0x1c1410, gloss: 0.6 }).bevel(-0.035, 0.08, -0.15, 0.035, 0.165, 0.15, 0.03, 'b');
    k.pop();
    k.push(mat4.move(q * 0.66, 2.45, -0.72).multiply(mat4.rotY(q * 0.55)).multiply(mat4.rotZ(q * 0.42)));
    g.use('beton', { tint: s.scale, scale: 0.6 }).bevel(-0.32, -0.08, -0.24, 0.32, 0.09, 0.2, 0.05);
    k.pop();
    // Nüstern
    g.use('glatt', { tint: 0x26302a }).lathe(q * 0.22, 1.74, -0.14, [[0.07, -0.02], [0.06, 0.03], [0.001, 0.02]], 8);
    // Federkranz
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = 0.22 + i * 0.32;
      g.use('glatt', { tint: i % 2 ? CREAM : s.crest, gloss: 0.25 });
      feather(k, q * Math.sin(a) * 0.72, 2.0 + Math.cos(a) * 0.72, -1.75 - i * 0.03, -q * a, 0.74 - i * 0.06, 0.38);
    }
  }
  g.use('glatt', { tint: s.crest, gloss: 0.25 });
  feather(k, 0, 2.74, -1.72, 0, 0.74, 0.4);
  // Stirnjuwel
  k.push(mat4.move(0, 2.42, -0.72).multiply(mat4.rotX(Math.PI / 2 - 0.75)));
  g.use('metall', GOLD).lathe(0, 0, 0, [[0.24, -0.05], [0.24, 0.05], [0.16, 0.08]], far ? 8 : 16, { smooth: 35 });
  g.use('glatt', { tint: s.eye, emit: 0.34, gloss: 0.8 }).lathe(0, 0, 0, [[0.17, 0.04], [0.1, 0.13], [0.001, 0.16]], 6);
  k.pop();
}

/** Goldreif um den Leib. */
function loftRing(k: Kit, z: number, w: number, y0: number, y1: number, d: number) {
  const at = (zz: number, q: number): Cut => [zz, w * q, y0 + (1 - q) * 0.4, y1 - (1 - q) * 1.2];
  loft(k, [at(z - d / 2, 0.985), at(z - d / 2 + 0.02, 1.02), at(z + d / 2 - 0.02, 1.02), at(z + d / 2, 0.985)], k.far ? 12 : 22, 3, 0.6, -0.08, 0.58);
}

/** Feder: spitz zulaufende Platte, Blick nach ±z. */
function feather(k: Kit, x: number, y: number, z: number, lean: number, h: number, w: number) {
  const d = 0.05;
  k.push(mat4.move(x, y, z).multiply(mat4.rotZ(lean)));
  const p: P2[] = [[-w * 0.32, 0], [w * 0.32, 0], [w * 0.5, h * 0.55], [w * 0.28, h * 0.86], [0, h], [-w * 0.28, h * 0.86], [-w * 0.5, h * 0.55]];
  k.g.poly(p.map(([a, b]): P3 => [a, b, d]));
  k.g.poly([...p].reverse().map(([a, b]): P3 => [a, b, -d]));
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]];
    if (i === p.length - 1) break;
    k.g.quad([a[0], a[1], d], [a[0], a[1], -d], [b[0], b[1], -d], [b[0], b[1], d]);
  }
  k.pop();
}

// ---------------------------------------------------------------- Tor

const BEAM_Y = 3.42;
const BACK = -0.2;

/** Tempeltor: Reliefpfeiler, steinerner Sturz, darüber ein Stufengiebel mit Sonnenscheibe und Federkrone. */
export function buildTempleGate(k: Kit) {
  const g = k.g;
  for (const s of [-1, 1]) {
    const x = s * GATE_X;
    g.use('tempelstein', { tint: MOSSY, scale: 0.4 }).bevel(x - 0.44, 0, -0.44, x + 0.44, 0.4, 0.44, 0.04, 'b', 0.6);
    g.use('relief', { tint: PALE, scale: 0.29 }).bevel(x - 0.29, 0.4, -0.3, x + 0.29, 3.06, 0.3, 0.03, 'bt');
    g.use('metall', GOLD);
    for (const y of [0.42, 1.7, 2.96]) g.bevel(x - 0.33, y, -0.34, x + 0.33, y + 0.09, 0.34, 0.02);
    g.use('tempelstein', { tint: STONE, scale: 0.4 }).bevel(x - 0.42, 3.05, -0.42, x + 0.42, BEAM_Y, 0.42, 0.04);
    // Aufsatz mit Kristall
    g.bevel(x - 0.3, 3.75, BACK - 0.26, x + 0.3, 5.44, BACK + 0.26, 0.03, 'b');
    g.use('relief', { tint: PALE, scale: 0.25 }).quad([x - 0.25, 3.9, BACK + 0.272], [x + 0.25, 3.9, BACK + 0.272], [x + 0.25, 5.34, BACK + 0.272], [x - 0.25, 5.34, BACK + 0.272]);
    g.use('metall', GOLD).lathe(x, 5.9, BACK, [[0.3, 0], [0.38, 0.05], [0.3, 0.12], [0.16, 0.16]], 14, { smooth: 40 });
    g.use('glatt', { tint: 0x46e6ff, emit: 0.42, gloss: 0.8 }).lathe(x, 6.02, BACK, [[0.13, 0], [0.19, 0.24], [0.15, 0.5], [0.001, 0.86]], 6);
    for (const [a, l] of [[0.9, 0.5], [2.6, 0.42], [4.4, 0.46]] as const) {
      k.push(mat4.move(x + Math.cos(a) * 0.12, 6.02, BACK + Math.sin(a) * 0.12).multiply(mat4.rotY(-a)).multiply(mat4.rotZ(-0.45)));
      g.use('glatt', { tint: 0x9d8cff, emit: 0.36, gloss: 0.8 }).lathe(0, 0, 0, [[0.07, 0], [0.09, l * 0.5], [0.001, l]], 6);
      k.pop();
    }
  }
  // schlanke Stelen zwischen den Spuren
  for (const x of [-1.25, 1.25]) {
    g.use('tempelstein', { tint: MOSSY, scale: 0.3 }).bevel(x - 0.16, 0, -0.16, x + 0.16, 0.18, 0.16, 0.03, 'b', 0.6);
    g.use('tempelstein', { tint: PALE, scale: 0.3 }).bevel(x - 0.07, 0.16, -0.07, x + 0.07, 3.2, 0.07, 0.015, 'bt');
    g.use('metall', GOLD);
    for (const y of [0.3, 1.12, 2.9]) g.box(x - 0.09, y, -0.09, x + 0.09, y + 0.06, 0.09);
    g.use('tempelstein', { tint: STONE, scale: 0.3 }).bevel(x - 0.15, 3.18, -0.15, x + 0.15, BEAM_Y, 0.15, 0.03);
    g.use('metall', GOLD).box(x - 0.035, 3.74, BACK - 0.035, x + 0.035, 5.5, BACK + 0.035, 'tb');
  }
  // Sturz
  g.use('tempelstein', { tint: STONE, scale: 0.5 }).bevel(-4.6, BEAM_Y, -0.27, 4.6, BEAM_Y + 0.33, 0.27, 0.03);
  g.use('mosaik', { scale: 0.24, gloss: 0.3 }).quad([-4.5, BEAM_Y + 0.05, 0.28], [4.5, BEAM_Y + 0.05, 0.28], [4.5, BEAM_Y + 0.28, 0.28], [-4.5, BEAM_Y + 0.28, 0.28]);
  g.use('glatt', { tint: 0xfff2d8, emit: 0.5 }).box(-3.66, BEAM_Y - 0.03, 0.1, 3.66, BEAM_Y + 0.002, 0.16, 't');
  // Stufengiebel hinter den Tafeln
  const steps: readonly (readonly [number, number, number])[] = [[4.62, 5.44, 5.9], [3.3, 5.9, 6.24], [2.3, 6.24, 6.56], [1.35, 6.56, 6.84]];
  for (const [w, y0, y1] of steps) g.use('tempelstein', { tint: STONE, scale: 0.5 }).bevel(-w, y0, BACK - 0.24, w, y1, BACK + 0.24, 0.035, y0 > 5.5 ? 'b' : '');
  g.use('relief', { tint: PALE, scale: 0.19 }).quad([-4.4, 5.48, BACK + 0.252], [4.4, 5.48, BACK + 0.252], [4.4, 5.86, BACK + 0.252], [-4.4, 5.86, BACK + 0.252]);
  sunDisc(k, 0, 6.24, BACK + 0.26, 0.4, 12);
  k.push(mat4.move(0, 6.24, BACK + 0.42).multiply(mat4.rotX(Math.PI / 2)));
  g.use('glatt', { tint: 0xffb84a, emit: 0.34, gloss: 0.6 }).lathe(0, 0, 0, [[0.17, 0], [0.12, 0.06], [0.001, 0.09]], 16, { smooth: 80 });
  k.pop();
  // Federkrone
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.24;
    g.use('glatt', { tint: i % 2 ? CREAM : i % 4 ? 0x2f9d94 : RED, gloss: 0.25 });
    feather(k, i * 0.27, 6.8 - Math.abs(i) * 0.05, BACK, -a, 0.86 - Math.abs(i) * 0.09, 0.32);
  }
}

/** Steinrahmen der drei Tafeln (Ursprung wie buildPanels). */
export function buildTemplePanels(k: Kit, lanes: readonly number[], w: number, h: number) {
  const g = k.g;
  for (const x of lanes) {
    const a = x - w / 2;
    const b = x + w / 2;
    g.use('tempelstein', { tint: STONE, scale: 0.4 }).bevel(a - 0.05, -0.06, -0.2, b + 0.05, h + 0.06, -0.012, 0.03);
    g.use('metall', GOLD);
    const t = 0.036;
    g.box(a - t, -t, -0.02, b + t, 0.004, 0.03, 'k').box(a - t, h - 0.004, -0.02, b + t, h + t, 0.03, 'k');
    g.box(a - t, 0, -0.02, a + 0.004, h, 0.03, 'ktb').box(b - 0.004, 0, -0.02, b + t, h, 0.03, 'ktb');
  }
}
