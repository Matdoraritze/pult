// Rückspulen: Nach einer falschen Antwort läuft das Bild wie ein Videoband ein Stück zurück, hält vor den Toren an – die
// richtige Tafel leuchtet – und holt danach die Gegenwart wieder ein.
// Nur das Bild reist. Der Lauf selbst geht in seiner Zeitlupe weiter (dort ist die Strecke frei), Regeln, Punkte, Zeit und
// Aufnahme merken nichts davon.
import { clamp, lerp, smoothstep } from '../util';

/** Haltung der Figur an einer Stelle der Strecke */
export interface TapeFrame {
  P: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  airborne: boolean;
  airTime: number;
  fastFall: boolean;
  sliding: boolean;
  slideLeft: number;
}

/** So viele Meter merkt sich das Band */
const LENGTH = 26;
/** Abstand der Bilder auf dem Band (m) */
const STEP = 0.12;
/** So viel Weg legt das Standbild noch zurück (m): Ein ganz starres Bild sähe nach Fehler aus */
const DRIFT = 0.45;

/** Ablauf in echten Sekunden: Anlauf, zurück, Standbild, wieder vor. Passt in die Zeitlupe nach einem Fehler (2,03 s). */
export const REWIND = { wait: 0.1, back: 0.5, hold: 0.72, forward: 0.52 } as const;
export const REWIND_TIME = REWIND.wait + REWIND.back + REWIND.hold + REWIND.forward;

export type RewindPhase = 'back' | 'hold' | 'forward';

export interface Look extends TapeFrame {
  /** Zeit, um die sich die Figur bewegt (s) */
  dt: number;
  /** Tempo, mit dem sie dabei zu laufen scheint (m/s) */
  speed: number;
  /** Beine laufen rückwärts */
  reverse: boolean;
  /** Uhr der Funken und Splitter: rückwärts, angehalten oder normal */
  fx: number;
  /** 0–1: Tafeln stehen wieder, die Lösung leuchtet */
  show: number;
  /** 0–1: wie sehr das Bild nach Videoband aussieht */
  film: number;
  phase: RewindPhase;
}

export class Rewind {
  private tape: TapeFrame[] = [];
  private t = -1;
  private gate = 0;
  private from = 0;
  private to = 0;
  private last = 0;
  /** Spielzeit der Funken seit der Antwort – so weit läuft ihre Uhr zurück */
  private spent = 0;
  private passed = false;
  private look: Look = { P: 0, x: 0, y: 0, vx: 0, vy: 0, airborne: false, airTime: 0, fastFall: false, sliding: false, slideLeft: 0, dt: 0, speed: 0, reverse: false, fx: 0, show: 0, film: 0, phase: 'back' };

  get active() {
    return this.t >= 0;
  }

  /** Neue Runde: altes Band weg */
  clear() {
    this.tape.length = 0;
    this.stop();
  }

  /** Sofort in die Gegenwart (Sturz, Ende der Runde) */
  stop() {
    this.t = -1;
  }

  /** Jedes Bild aufrufen: merkt sich, wo die Figur war. */
  record(r: Omit<TapeFrame, 'P'>, P: number) {
    const { tape } = this;
    const end = tape[tape.length - 1];
    if (end && P < end.P) tape.length = 0;
    else if (end && P - end.P < STEP) return;
    tape.push({ P, x: r.x, y: r.y, vx: r.vx, vy: r.vy, airborne: r.airborne, airTime: r.airTime, fastFall: r.fastFall, sliding: r.sliding, slideLeft: r.slideLeft });
    while (tape.length > 2 && tape[1].P < P - LENGTH) tape.shift();
  }

  /** @param gate Lage des Tores  @param before so viele Meter davor hält das Band an */
  start(gate: number, before: number): boolean {
    const first = this.tape[0];
    if (!first) return false;
    const to = Math.max(gate - before, first.P);
    // gerade erst losgelaufen: Es gibt nichts zurückzuspulen
    if (gate - to < 3) return false;
    this.t = 0;
    this.gate = gate;
    this.to = to;
    this.from = this.last = -1;
    this.spent = 0;
    this.passed = false;
    return true;
  }

  /** Bild auf dem Band an der Stelle P, zwischen zwei Aufnahmen gemittelt */
  private at(P: number, now: TapeFrame, out: TapeFrame) {
    const { tape } = this;
    let i = tape.length - 1;
    while (i > 0 && tape[i].P > P) i--;
    const a = tape[i] ?? now;
    const b = tape[i + 1] ?? now;
    const k = b.P > a.P ? clamp((P - a.P) / (b.P - a.P), 0, 1) : 0;
    const near = k < 0.5 ? a : b;
    out.P = P;
    out.x = lerp(a.x, b.x, k);
    // aus dem Stand vor dem Tor bleibt die Figur am Boden
    out.y = lerp(a.y, b.y, k);
    out.vx = near.vx;
    out.vy = near.vy;
    out.airborne = near.airborne;
    out.airTime = near.airTime;
    out.fastFall = near.fastFall;
    out.sliding = near.sliding;
    out.slideLeft = near.slideLeft;
  }

  /**
   * @param dt  echte Zeit
   * @param sdt Spielzeit (Uhr der Funken)
   * @param now wo die Figur wirklich ist
   * @param pace Lauftempo (m/s)
   * Ergebnis: was gerade zu sehen ist, oder null = die Gegenwart
   */
  update(dt: number, sdt: number, now: TapeFrame, pace: number): Look | null {
    if (this.t < 0) return null;
    this.t += dt;
    const { look: o, to } = this;
    let t = this.t - REWIND.wait;
    if (t < 0) {
      this.spent += sdt;
      return null;
    }
    if (this.from < 0) this.from = this.last = now.P;
    let P: number;
    if (t < REWIND.back) {
      o.phase = 'back';
      const k = t / REWIND.back;
      P = lerp(this.from, to, smoothstep(0, 1, k));
      o.film = smoothstep(0, 0.3, k);
      o.show = smoothstep(0.25, 0.8, k);
      o.fx = -Math.min(this.spent, dt);
      this.spent = Math.max(0, this.spent - dt);
    } else if ((t -= REWIND.back) < REWIND.hold) {
      o.phase = 'hold';
      P = to + DRIFT * (t / REWIND.hold);
      o.film = 1 - 0.55 * smoothstep(0, 0.2, t);
      o.show = 1;
      // ein Wimpernschlag vor den ersten Funken anhalten
      o.fx = this.spent < 0 ? 0 : -0.002;
      this.spent = -1;
    } else if ((t -= REWIND.hold) < REWIND.forward) {
      o.phase = 'forward';
      const k = t / REWIND.forward;
      // sanft anlaufen und genau im Tempo der Gegenwart ankommen
      P = lerp(to + DRIFT, now.P, smoothstep(0, 1, k));
      o.film = 0.45 * (1 - smoothstep(0.35, 1, k));
      o.show = 1 - smoothstep(0.55, 0.9, k);
      if (P >= this.gate) this.passed = true;
      o.fx = this.passed ? dt : 0;
    } else {
      this.stop();
      return null;
    }
    P = Math.min(P, now.P);
    const v = dt > 0 ? (P - this.last) / dt : 0;
    this.last = P;
    this.at(P, now, o);
    o.reverse = v < 0;
    // Beine: höchstens so schnell, wie es noch nach Laufen aussieht
    o.speed = Math.max(9, pace);
    o.dt = dt * Math.min(1.7, Math.abs(v) / o.speed);
    return o;
  }
}
