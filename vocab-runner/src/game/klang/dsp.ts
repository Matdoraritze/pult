// Klangbausteine: Töne, Geräusche und Räume werden berechnet, nicht aufgenommen – also keine Audiodateien, keine
// fremden Rechte, keine Ladezeit. Alles hier ist reine Rechnung (läuft im Worker und in Tests ohne Web Audio).
import { makeRng, type Rng } from '../util';

/** Abtastrate aller Klänge (die übliche der meisten Handys) */
export const SR = 48000;

export type Buf = Float32Array;
/** Ein fertiger Klang: ein Kanal oder zwei (links, rechts) */
export type Sound = Buf[];

export const silence = (seconds: number): Buf => new Float32Array(Math.ceil(seconds * SR));
export const stereo = (seconds: number): [Buf, Buf] => [silence(seconds), silence(seconds)];

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Notenname („F#5“) → Halbton (A4 = 69) */
export function midi(note: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Keine Note: ${note}`);
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const freq = (note: string | number) => 440 * 2 ** (((typeof note === 'number' ? note : midi(note)) - 69) / 12);

// ------------------------------------------------------------------ Töne

export interface PartialOptions {
  /** Anstieg in Sekunden (nie 0 – sonst knackt es) */
  attack?: number;
  /** Zielfrequenz, zu der der Ton gleitet, und Zeitkonstante dafür */
  to?: number;
  glide?: number;
  phase?: number;
}

/**
 * Ein ausschwingender Sinus – aus wenigen davon entstehen Glocken, Holzstäbe, Trommeln und Aufprall.
 * @param t60 Zeit bis zur Unhörbarkeit (−60 dB) in Sekunden
 */
export function partial(b: Buf, at: number, f: number, amp: number, t60: number, o: PartialOptions = {}) {
  const from = Math.max(0, Math.round(at * SR));
  const n = Math.min(b.length - from, Math.ceil(t60 * 1.25 * SR));
  if (f >= SR * 0.45) return;
  const attack = Math.max(0.0008, o.attack ?? 0.0015);
  const rise = Math.exp(-1 / (attack * SR));
  const fall = Math.exp(-6.9078 / (t60 * SR));
  let up = 1;
  let env = amp;
  let ph = o.phase ?? 0;
  if (o.to !== undefined) {
    const k = Math.exp(-1 / ((o.glide ?? 0.05) * SR));
    let d = f - o.to;
    for (let i = 0; i < n; i++) {
      b[from + i] += Math.sin(ph) * env * (1 - up);
      ph += (2 * Math.PI * (o.to + d)) / SR;
      d *= k;
      up *= rise;
      env *= fall;
    }
    return;
  }
  // ohne Gleiten: Rekursion statt Sinusaufrufen
  const w = (2 * Math.PI * f) / SR;
  const c = 2 * Math.cos(w);
  let y1 = Math.sin(ph - w);
  let y0 = Math.sin(ph);
  for (let i = 0; i < n; i++) {
    b[from + i] += y0 * env * (1 - up);
    const y = c * y0 - y1;
    y1 = y0;
    y0 = y;
    up *= rise;
    env *= fall;
  }
}

/** Angerissene Saite: Obertöne, von denen die hohen zuerst verklingen. @param pick Anreißpunkt 0–0,5 @param dark je größer, desto dumpfer */
export function string(b: Buf, at: number, f: number, amp: number, t60: number, count: number, pick: number, dark: number) {
  for (let n = 1; n <= count; n++) {
    const a = (Math.sin(Math.PI * n * pick) / (n * Math.sin(Math.PI * pick))) * n ** -dark;
    // echte Saiten sind etwas steif: Obertöne liegen eine Spur zu hoch
    partial(b, at, f * n * (1 + 0.00012 * n * n), amp * a, t60 / (1 + 0.32 * (n - 1)), { attack: 0.0012 });
  }
}

/** Frequenzmodulation: E-Piano, Summen, Turbine. ratio und index dürfen sich mit der Zeit ändern. */
export function fm(b: Buf, at: number, dur: number, amp: (t: number) => number, f: (t: number) => number, ratio: number, index: (t: number) => number, phase = 0) {
  const from = Math.round(at * SR);
  const n = Math.min(b.length - from, Math.ceil(dur * SR));
  const fade = Math.min(n, 0.05 * SR);
  let c = phase;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const w = (2 * Math.PI * f(t)) / SR;
    b[from + i] += Math.sin(c + index(t) * Math.sin(m)) * amp(t) * Math.min(1, (n - i) / fade);
    c += w;
    m += w * ratio;
  }
}

// ------------------------------------------------------------------ Geräusche

export type FilterKind = 'low' | 'band' | 'high';
type Curve = number | ((u: number) => number);
const at = (c: Curve, u: number) => (typeof c === 'number' ? c : c(u));

/** Filter mit beweglicher Grenzfrequenz (Zustandsfilter nach Simper – bleibt auch beim Fahren stabil). */
export function filter(b: Buf, kind: FilterKind, f: Curve, q: Curve = 0.7): Buf {
  let ic1 = 0;
  let ic2 = 0;
  let a1 = 0;
  let a2 = 0;
  let a3 = 0;
  let k = 0;
  for (let i = 0; i < b.length; i++) {
    if (i % 32 === 0) {
      const u = i / b.length;
      const g = Math.tan((Math.PI * Math.min(SR * 0.45, Math.max(10, at(f, u)))) / SR);
      k = 1 / at(q, u);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    }
    const v0 = b[i];
    const v3 = v0 - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    b[i] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : v0 - k * v1 - v2;
  }
  return b;
}

export interface NoiseOptions {
  kind: FilterKind;
  f: Curve;
  q?: Curve;
  /** Verlauf der Lautstärke über die Dauer (u = 0…1) */
  env: (u: number) => number;
}

/** Gefiltertes Rauschen: Luft, Reiben, Atem, Aufprall. */
export function noise(b: Buf, start: number, dur: number, amp: number, rng: Rng, o: NoiseOptions) {
  const from = Math.max(0, Math.round(start * SR));
  const n = Math.min(b.length - from, Math.ceil(dur * SR));
  if (n <= 0) return;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rng() * 2 - 1;
  filter(x, o.kind, o.f, o.q ?? 0.7);
  for (let i = 0; i < n; i++) b[from + i] += x[i] * amp * o.env(i / n);
}

/** Verlauf: in a (Anteil) ansteigen, danach mit der Krümmung c ausklingen. */
export const swell =
  (a: number, c = 2) =>
  (u: number) =>
    u < a ? Math.sin((u / a) * Math.PI * 0.5) ** 2 : (1 - (u - a) / (1 - a)) ** c;

export interface GrainOptions {
  from: number;
  dur: number;
  count: number;
  f: [number, number];
  t60: [number, number];
  amp: number;
  /** > 1: die meisten Körner kommen früh */
  early?: number;
}

/** Viele winzige Klänge: Kies, Splitter, Funken. */
export function grains(b: Sound, rng: Rng, o: GrainOptions) {
  for (let i = 0; i < o.count; i++) {
    const u = rng() ** (o.early ?? 1);
    const f = o.f[0] * (o.f[1] / o.f[0]) ** rng();
    const t = o.t60[0] * (o.t60[1] / o.t60[0]) ** rng();
    const a = o.amp * (0.35 + 0.65 * rng()) * (1 - 0.7 * u);
    const pan = rng();
    b.forEach((c, k) => partial(c, o.from + u * o.dur, f, a * (b.length === 1 ? 1 : Math.sqrt(k ? pan : 1 - pan)), t, { attack: 0.0008, phase: rng() * 6 }));
  }
}

// ------------------------------------------------------------------ Fertigstellen

/** Weiche Begrenzung: gibt Tiefe und Körper, ohne hart zu verzerren. */
export function saturate(b: Buf, drive: number) {
  const k = 1 / Math.tanh(drive);
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * drive) * k;
}

/** Ränder ausblenden: Kein Klang beginnt oder endet mit einem Knacken. */
export function edges(b: Buf, into = 0.001, out = 0.012) {
  const a = Math.max(1, Math.round(into * SR));
  const z = Math.max(1, Math.round(out * SR));
  for (let i = 0; i < a && i < b.length; i++) b[i] *= i / a;
  for (let i = 0; i < z && i < b.length; i++) b[b.length - 1 - i] *= i / z;
}

/** Bewertung nach ITU-R BS.1770: So laut wirkt der Klang fürs Ohr. */
function weigh(b: Buf): Buf {
  const out = new Float32Array(b.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    const y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    const v = y - 2 * u1 + u2 + 1.99004745483398 * v1 - 0.99007225036621 * v2;
    u2 = u1;
    u1 = y;
    v2 = v1;
    v1 = v;
    out[i] = v;
  }
  return out;
}

/** Größte Lautheit in einem Fenster (Vorgabe 0,2 s) in LUFS. Einkanalig zählt wie auf beiden Lautsprechern. */
export function loudness(s: Sound, window = 0.2): number {
  const w = Math.round(window * SR);
  const hop = Math.round(w / 8);
  const k = s.map(weigh);
  let best = 0;
  let sum = 0;
  const sq = (i: number) => k.reduce((a, c) => a + c[i] * c[i], 0) * (s.length === 1 ? 2 : 1);
  const n = k[0].length;
  for (let i = 0; i < n; i++) {
    sum += sq(i);
    if (i >= w) sum -= sq(i - w);
    if (i % hop === 0 || i === n - 1) best = Math.max(best, sum / w);
  }
  return -0.691 + 10 * Math.log10(best + 1e-12);
}

export const peak = (s: Sound) => s.reduce((m, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);

/** Auf eine gewünschte Lautheit bringen, Spitzen höchstens bis 0,9. So passen alle Klänge von sich aus zusammen. */
export function level(s: Sound, lufs: number): Sound {
  // Gleichanteil und Trittschall weg
  for (const c of s) filter(c, 'high', 28, 0.7);
  for (const c of s) edges(c);
  const gain = Math.min(10 ** ((lufs - loudness(s)) / 20), 0.9 / (peak(s) + 1e-9));
  for (const c of s) for (let i = 0; i < c.length; i++) c[i] *= gain;
  return s;
}

/** Unhörbares Ende abschneiden (−72 dB unter der Spitze) – spart Speicher und Stimmen. */
export function trim(s: Sound): Sound {
  const limit = peak(s) * 0.00025;
  let end = 0;
  for (const c of s) for (let i = c.length - 1; i > end; i--) if (Math.abs(c[i]) > limit) end = i;
  const n = Math.min(s[0].length, end + 1);
  return n > s[0].length * 0.97 ? s : s.map((c) => (edges((c = c.slice(0, n))), c));
}

/** Halbe Abtastrate für Klänge ohne Höhen (Flächen, Wind): halber Speicher, kein hörbarer Unterschied. */
export function halve(s: Sound): Sound {
  return s.map((c) => {
    const f = filter(filter(c.slice(), 'low', 9000, 0.54), 'low', 9000, 1.3);
    return new Float32Array(Math.floor(c.length / 2)).map((_, i) => f[i * 2]);
  });
}

/** Nahtlose Schleife: Das Ende wird in den Anfang geblendet. */
export function loop(s: Sound, fade: number): Sound {
  const f = Math.round(fade * SR);
  return s.map((c) => {
    const n = c.length - f;
    const out = c.slice(0, n);
    for (let i = 0; i < f; i++) {
      const u = i / f;
      out[i] = c[i] * Math.sqrt(u) + c[n + i] * Math.sqrt(1 - u);
    }
    return out;
  });
}

/**
 * Raumantwort für den Hall: frühe Rückwürfe, dann ein dichter Ausklang, in dem die Höhen schneller verschwinden.
 * @param size Nachhallzeit in Sekunden @param bright Grenzfrequenz am Anfang @param dark Grenzfrequenz am Ende
 */
export function room(size: number, bright: number, dark: number, early: readonly [number, number][], seed: number): Sound {
  const s = stereo(size * 1.1);
  s.forEach((c, k) => {
    const rng = makeRng(seed + k * 77);
    for (let i = 0; i < c.length; i++) {
      const t = i / SR;
      c[i] = (rng() * 2 - 1) * Math.exp((-6.9078 * t) / size) * Math.min(1, t / 0.012);
    }
    filter(c, 'low', (u) => bright * (dark / bright) ** Math.min(1, u * 1.6), 0.6);
    for (const [t, a] of early) {
      const i = Math.round((t * (1 + (k ? 0.09 : 0)) + 0.0007 * k) * SR);
      for (let j = 0; j < 24 && i + j < c.length; j++) c[i + j] += a * (rng() * 2 - 1) * (1 - j / 24);
    }
    edges(c, 0.0005, 0.05);
  });
  // gleiche Energie für jeden Raum: Der Hallanteil lässt sich dann am Pult einstellen
  const e = Math.sqrt(s.reduce((a, c) => a + c.reduce((x, v) => x + v * v, 0), 0) / 2);
  for (const c of s) for (let i = 0; i < c.length; i++) c[i] /= e;
  return s;
}
