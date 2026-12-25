// Was am Eiswürfel lebt: Tropfen, die sich oben sammeln und an der Wand herunterlaufen, die Ringe, die sie in die Pfütze
// schlagen, und das Glitzern am Ende. Reine Rechnung aus Zeit und Schmelzgrad, gezeichnet wird in eis.ts.

export type Vec4 = readonly [number, number, number, number];

export const DROPS = 6;
export const RINGS = 3;
export const GLINTS = 14;
/** So lange glitzert die Pfütze, wenn die Zeit um ist (s) */
export const GLEAM = 3.2;
/** So lange läuft ein Ring über die Pfütze (s) */
const RING = 1.9;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fract = (x: number) => x - Math.floor(x);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
const rand = (n: number) => fract(Math.sin(n * 91.345) * 47453.5453);

// ---------------------------------------------------------------- Form des Würfels – dieselbe wie iceD im Shader (eis.ts)

function hash(x: number, y: number, z: number): number {
  const a = fract(x * 0.1031);
  const b = fract(y * 0.103);
  const c = fract(z * 0.0973);
  const d = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33);
  return fract((a + d + b + d) * (c + d));
}

function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (f: number) => f * f * (3 - 2 * f);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const row = (b: number, c: number) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}

/** Halbe Breite und halbe Höhe des Würfels */
export function half(melt: number): { x: number; y: number } {
  const v = Math.max(1 - melt, 0);
  return { x: 0.7 * v ** 0.29, y: 0.66 * v ** 0.42 };
}

function iceDistance(px: number, py: number, pz: number, melt: number): number {
  const s = half(melt);
  const y = py - s.y;
  const low = clamp(0.5 - y / (2 * s.y), 0, 1);
  const wide = 1 + 0.24 * melt * low * low;
  // turn(0.62) wie im Shader
  const c = Math.cos(0.62);
  const n = Math.sin(0.62);
  const x = (c * px + n * pz) / wide;
  const z = (-n * px + c * pz) / wide;
  const least = Math.min(s.x, s.y);
  const r = least * mix(0.17, 0.92, smooth(0, 0.85, melt));
  const a = [Math.abs(x) - s.x + r, Math.abs(y) - s.y + r, Math.abs(z) - s.x + r];
  const out = Math.hypot(Math.max(a[0], 0), Math.max(a[1], 0), Math.max(a[2], 0));
  const d = out + Math.min(Math.max(...a), 0) - r;
  return (d + (noise(x * 2.7 + 4, y * 2.7 + 4, z * 2.7 + 4) - 0.5) * least * mix(0.07, 0.34, melt)) * 0.86;
}

/** Abstand der Eiswand von der Mittelachse in Richtung a auf der Höhe y */
export function wall(a: number, y: number, melt: number): number {
  let r = 1.25;
  for (let i = 0; i < 28; i++) {
    const d = iceDistance(Math.sin(a) * r, y, Math.cos(a) * r, melt);
    if (d < 0.002 || r <= 0) break;
    r -= d;
  }
  return Math.max(0, r);
}

// ---------------------------------------------------------------- Tropfen und Ringe

/** Umlauf eines Tropfens (s), Versatz und Richtung; bei jedem Umlauf an einer anderen Stelle */
const period = (i: number) => 10.5 + 1.7 * i;
/** Ab hier taucht der Tropfen in die Pfütze */
const LANDS = 0.92;

function lap(i: number, time: number) {
  const turn = time / period(i) + i * 0.377 + 0.13;
  const n = Math.floor(turn);
  return { n, p: turn - n };
}
/** Meist auf den beiden Seiten, die man sieht */
const side = (i: number, n: number) => -1.25 + ((i + 0.5) / DROPS) * 2.5 + (rand(i * 7.1 + n * 3.7) - 0.5) * 0.5;

/** Mittelpunkt und Größe jedes Tropfens; Größe 0: gerade keiner */
export function drops(time: number, melt: number): Vec4[] {
  const h = 2 * half(melt).y;
  const much = smooth(0.005, 0.04, melt) * smooth(0.94, 0.84, melt);
  return Array.from({ length: DROPS }, (_, i): Vec4 => {
    const { n, p } = lap(i, time);
    const size = (0.036 + 0.018 * rand(i * 3.3 + n)) * smooth(0, 0.36, p) * smooth(1, LANDS, p) * much;
    if (size < 0.004) return [0, 0, 0, 0];
    // erst sammeln und langsam kriechen, dann ruckweise hinunter
    const u = clamp((p - 0.38) / (LANDS - 0.38), 0, 1);
    const run = u + 0.05 * Math.sin(u * Math.PI * 6);
    const y = h * mix(0.9 - 0.07 * smooth(0, 0.38, p), 0.02, run);
    const a = side(i, n);
    const r = wall(a, y, melt);
    return [Math.sin(a) * r, y, Math.cos(a) * r, size];
  });
}

/** Ringe in der Pfütze, wo eben ein Tropfen ankam: x, z, Alter 0–1, Stärke */
export function rings(time: number, melt: number): Vec4[] {
  const found: { age: number; ring: Vec4 }[] = [];
  const much = smooth(0.03, 0.12, melt) * smooth(0.95, 0.86, melt);
  if (much > 0)
    for (let i = 0; i < DROPS; i++) {
      const { n, p } = lap(i, time);
      const [cycle, since] = p >= LANDS ? [n, p - LANDS] : [n - 1, p + 1 - LANDS];
      const age = (since * period(i)) / RING;
      if (age >= 1) continue;
      const a = side(i, cycle);
      const r = wall(a, 0.05, melt) + 0.04;
      found.push({ age, ring: [Math.sin(a) * r, Math.cos(a) * r, age, much * (1 - age) ** 1.5] });
    }
  found.sort((a, b) => a.age - b.age);
  return Array.from({ length: RINGS }, (_, i): Vec4 => found[i]?.ring ?? [0, 0, 0, 0]);
}

// ---------------------------------------------------------------- Glitzern am Ende

/**
 * Lichtpunkte über der Pfütze, since: Sekunden seit dem Ablauf. Sie blitzen von der Mitte nach außen auf, steigen etwas
 * und verlöschen: Ort im Raum und Helligkeit 0–1.
 */
export function glints(since: number, pool: number): Vec4[] {
  return Array.from({ length: GLINTS }, (_, i): Vec4 => {
    const far = Math.sqrt((i + 0.6) / GLINTS);
    const start = 0.15 + far * 1.15 + rand(i * 5.7) * 0.55;
    const k = (since - start) / (0.85 + 0.45 * rand(i * 2.3));
    if (k <= 0 || k >= 1) return [0, 0, 0, 0];
    const a = i * 2.39996;
    const r = far * 1.12 * pool;
    const light = Math.sin(Math.PI * k ** 0.6) ** 2 * (0.6 + 0.4 * rand(i * 9.1));
    return [Math.sin(a) * r, 0.06 + (0.12 + 0.3 * rand(i * 4.9)) * k, Math.cos(a) * r, light];
  });
}
