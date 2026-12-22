// Kleine Mathe-Helfer und ein reproduzierbarer Zufallsgenerator.

export type Rng = () => number;

/** mulberry32 – schnell, gut genug für Spielinhalte, mit Startwert reproduzierbar. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Bildratenunabhängiges Angleichen: nach 1/rate Sekunden ist ~63 % des Wegs geschafft. */
export const damp = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/**
 * Sekunden seit dem letzten Bild – nie negativ. Der Zeitstempel von requestAnimationFrame kann vor dem zuletzt
 * gemerkten performance.now() liegen (nach einer Blockade um Sekunden). Mit negativer Zeit liefe jede Glättung (damp)
 * rückwärts davon: Die Kamera verlässt die Welt, übrig bleibt ein leeres Bild.
 */
export const elapsed = (now: number, last: number) => (last ? Math.max(0, now - last) / 1000 : 1 / 60);

export const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
export const range = (rng: Rng, lo: number, hi: number) => lo + (hi - lo) * rng();
export const chance = (rng: Rng, p: number) => rng() < p;

export function weighted<T>(rng: Rng, items: readonly [T, number][]): T {
  let total = 0;
  for (const [, w] of items) total += Math.max(0, w);
  let r = rng() * total;
  for (const [v, w] of items) {
    r -= Math.max(0, w);
    if (r <= 0) return v;
  }
  return items[items.length - 1][0];
}

/**
 * Kritisch gedämpfte Feder (wie SmoothDamp): weicher Anlauf, kein Überschwingen, kein Ruck beim Umlenken.
 * Gibt [neuer Wert, neue Geschwindigkeit] zurück.
 */
export function smoothDamp(current: number, target: number, velocity: number, smoothTime: number, dt: number): [number, number] {
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  const v = (velocity - omega * temp) * exp;
  const out = target + (change + temp) * exp;
  // nicht über das Ziel hinaus
  if (target - current > 0 === out > target) return [target, 0];
  return [out, v];
}

/** Hash eines Textes → 32 Bit (für Startwerte aus ?seed=…). */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
