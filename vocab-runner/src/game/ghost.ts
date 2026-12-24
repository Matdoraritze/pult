// Ghost: ein früherer Lauf als Aufnahme – reine Logik ohne Grafik (testbar).
// Aufgenommen wird, was die Figur tut (Spurwechsel, Sprung, Rutschen, Anstoßen, Sturz, Anhalten) und wie weit sie zu jedem
// Zeitpunkt war. Beim Abspielen läuft dieselbe Bewegungslogik wie im Spiel, nur ohne Hindernisse: Der Ghost stößt nie an.
//
// Zeitbasis ist die Rennzeit der Simulation. Sie zählt Überlegen und Hinfallen mit, aber weder Pausen noch Zeitlupen –
// sonst wäre im Vorteil, wer keine Zeitlupe hatte.
import { Runner, type Action } from './runner';
import { clamp } from './util';

/** Abstand der Streckenmarken in Sekunden */
export const TAPE_STEP = 0.1;
/** Länger wird nicht aufgenommen (dann bleibt der Ghost dort stehen) */
export const TAPE_MAX = 30 * 60;
const SUBSTEP = 1 / 120;

/** up: steht (wieder) aufrecht in dieser Spur – beim Start und nach einem Sturz */
export const Mark = { lane: 0, jump: 1, slide: 2, bump: 3, crash: 4, up: 5, hold: 6, go: 7 } as const;
export type MarkCode = (typeof Mark)[keyof typeof Mark];

export interface Tape {
  /** zurückgelegte Zentimeter je TAPE_STEP */
  way: number[];
  /** [Millisekunden, was, Spur] */
  marks: [number, MarkCode, number][];
  /** Dauer in Sekunden und Strecke in Metern am Ende */
  time: number;
  distance: number;
}

export class GhostRecorder {
  private way: number[] = [];
  private marks: Tape['marks'] = [];
  private at = 0;
  private lastT = 0;
  private lastP = 0;
  private full = false;

  mark(t: number, code: MarkCode, lane = 0) {
    if (!this.full) this.marks.push([Math.round(t * 1000), code, lane]);
  }

  /** Nach jedem Schritt: Rennzeit und Position. */
  sample(t: number, P: number) {
    if (this.full || t <= this.lastT) return;
    for (let next = (this.way.length + 1) * TAPE_STEP; next <= t; next += TAPE_STEP) {
      const k = (next - this.lastT) / (t - this.lastT);
      const cm = Math.round((this.lastP + (P - this.lastP) * k) * 100);
      this.way.push(cm - this.at);
      this.at = cm;
    }
    this.lastT = t;
    this.lastP = P;
    if (t >= TAPE_MAX) this.full = true;
  }

  finish(): Tape {
    return { way: [...this.way], marks: this.marks.map((m) => [...m] as Tape['marks'][number]), time: Math.round(this.lastT * 1000) / 1000, distance: Math.round(this.lastP * 100) / 100 };
  }
}

/** Aufnahme aus dem Speicher prüfen. null: unbrauchbar. */
export function cleanTape(v: unknown): Tape | null {
  const t = v as Partial<Tape> | null;
  if (!t || typeof t !== 'object' || !Array.isArray(t.way) || !Array.isArray(t.marks)) return null;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  if (!ok(t.time) || !ok(t.distance) || t.time <= 0 || t.distance <= 0) return null;
  if (t.way.length > TAPE_MAX / TAPE_STEP + 2 || !t.way.every(ok)) return null;
  const sum = t.way.reduce((a, b) => a + b, 0) / 100;
  if (sum > t.distance + 1 || Math.abs(t.way.length * TAPE_STEP - t.time) > TAPE_STEP * 1.5) return null;
  const marks: Tape['marks'] = [];
  let last = 0;
  for (const m of t.marks) {
    if (!Array.isArray(m) || !ok(m[0]) || m[0] < last || !Object.values(Mark).includes(m[1] as MarkCode)) return null;
    last = m[0];
    marks.push([m[0], m[1] as MarkCode, clamp(Math.round(Number(m[2]) || 0), 0, 2)]);
  }
  return { way: [...t.way], marks, time: t.time, distance: t.distance };
}

/** Position über der Zeit und umgekehrt. */
export class TapeCurve {
  /** Position bei jeder Marke, 0 am Start, zuletzt das Ende */
  private readonly s: number[] = [0];
  private readonly t: number[] = [0];

  constructor(readonly tape: Tape) {
    let sum = 0;
    tape.way.forEach((cm, i) => {
      sum += cm / 100;
      this.s.push(sum);
      this.t.push((i + 1) * TAPE_STEP);
    });
    if (tape.time > this.t[this.t.length - 1] + 1e-3) {
      this.s.push(Math.max(sum, tape.distance));
      this.t.push(tape.time);
    }
  }

  /** Weich durch die Marken und nie rückwärts (monotone kubische Kurve). */
  posAt(t: number): number {
    const { s, t: T } = this;
    const n = s.length - 1;
    if (t <= 0 || n < 1) return 0;
    if (t >= T[n]) return s[n];
    const i = Math.min(n - 1, Math.floor(t / TAPE_STEP + 1e-9));
    const h = T[i + 1] - T[i];
    const slope = (k: number) => (s[k + 1] - s[k]) / (T[k + 1] - T[k]);
    const here = slope(i);
    const tangent = (a: number, b: number) => (a <= 0 || b <= 0 ? 0 : (2 * a * b) / (a + b));
    const m0 = i > 0 ? tangent(slope(i - 1), here) : here;
    const m1 = i + 1 < n ? tangent(here, slope(i + 1)) : here;
    const u = clamp((t - T[i]) / h, 0, 1);
    const u2 = u * u;
    const u3 = u2 * u;
    return s[i] * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + s[i + 1] * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2);
  }

  /** Wann war er zum ersten Mal bei P? null: so weit kam er nicht. */
  timeAt(P: number): number | null {
    const { s, t } = this;
    if (P <= 0) return 0;
    if (P > s[s.length - 1] + 1e-6) return null;
    // Beide halten am selben Punkt: Ein Zentimeter Rundung darf nicht erst das Weiterlaufen treffen
    P -= 0.02;
    let lo = 0;
    let hi = s.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (s[mid] < P) lo = mid;
      else hi = mid;
    }
    const d = s[hi] - s[lo];
    return d <= 0 ? t[hi] : t[lo] + ((P - s[lo]) / d) * (t[hi] - t[lo]);
  }
}

/** Spielt eine Aufnahme ab. Die Lage (x, y, Haltung) kommt aus derselben Bewegungslogik wie bei der Spielfigur. */
export class GhostPlayer {
  readonly runner = new Runner();
  readonly curve: TapeCurve;
  t = 0;
  P = 0;
  speed = 0;
  /** Sekunden seit dem Sturz, −1 = keiner */
  crashT = -1;
  /** steht nachdenkend vor den Toren */
  waiting = false;
  private next = 0;

  constructor(readonly tape: Tape) {
    this.curve = new TapeCurve(tape);
  }

  /** Die Aufnahme ist zu Ende: Er bleibt, wo er ist. */
  get done() {
    return this.t >= this.tape.time;
  }

  advance(dt: number) {
    if (dt <= 0) return;
    const n = Math.max(1, Math.ceil(dt / SUBSTEP));
    const h = dt / n;
    const from = this.P;
    for (let i = 0; i < n; i++) {
      while (this.next < this.tape.marks.length && this.tape.marks[this.next][0] / 1000 <= this.t + 1e-6) this.apply(this.tape.marks[this.next++]);
      this.t += h;
      if (this.crashT >= 0) this.crashT += h;
      this.runner.update(h);
    }
    this.runner.events.length = 0;
    this.P = this.curve.posAt(this.t);
    this.speed = Math.max(0, (this.P - from) / dt);
  }

  private apply([, code, lane]: Tape['marks'][number]) {
    const r = this.runner;
    switch (code) {
      case Mark.lane:
        r.lane = lane;
        break;
      case Mark.jump:
      case Mark.slide:
        r.input((code === Mark.jump ? 'jump' : 'slide') satisfies Action);
        break;
      case Mark.bump:
        r.lane = lane;
        r.stumble = 0.5;
        break;
      case Mark.crash:
        this.crashT = 0;
        break;
      case Mark.up:
        this.crashT = -1;
        r.reset(lane);
        break;
      case Mark.hold:
        this.waiting = true;
        break;
      case Mark.go:
        this.waiting = false;
    }
  }

  /** Vorsprung der Figur: Meter jetzt und Sekunden an ihrer Stelle (null: dort war der Ghost nie). Plus = vorn. */
  lead(P: number, t: number): { metres: number; seconds: number | null } {
    const then = this.curve.timeAt(P);
    return { metres: P - this.P, seconds: then === null ? null : then - t };
  }
}

/** Runde Marken für Zwischenzeiten */
export const MILESTONES = [250, 500, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000] as const;

/** Endstand gegen den Ghost: bei wem es weiterging, und wer an der letzten gemeinsamen Stelle früher war. */
export interface Duel {
  /** Meter mehr (+) oder weniger (−) als der Ghost am Ende */
  metres: number;
  /** An der letzten gemeinsamen Stelle: Sekunden früher (+) oder später (−) */
  seconds: number;
  at: number;
  won: boolean;
}

export function compareTapes(mine: Tape, ghost: Tape): Duel {
  const at = Math.min(mine.distance, ghost.distance);
  const seconds = (new TapeCurve(ghost).timeAt(at) ?? ghost.time) - (new TapeCurve(mine).timeAt(at) ?? mine.time);
  const metres = mine.distance - ghost.distance;
  // gleich weit (auf den Meter): Dann entscheidet die Zeit
  return { metres, seconds, at, won: Math.abs(metres) >= 1 ? metres > 0 : seconds > 0 };
}

