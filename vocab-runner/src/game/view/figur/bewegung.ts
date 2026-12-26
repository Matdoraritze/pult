// Bewegungen der Figuren: Lauf, Sprung, Landung, Rutschen, Spurwechsel, Sturz und Gesten.
//
// Jeder Zustand liefert eine Haltung als Liste von Gelenkwinkeln („Kanälen“), darüber legen sich Neigung, Landung, Griffe
// und Gesten. Wechselt der Zustand, wird die Abweichung zur neuen Haltung samt Geschwindigkeit übernommen und weich
// abgebaut (Trägheitsübergang). So springt nichts, und jede Bewegung fließt in die nächste. Zuletzt setzt eine
// Beinrechnung die Füße auf den Boden, und Rucksack, Kapuze, Zopf oder Schweif schwingen nach.
import { Quaternion, Vector3 } from 'three';
import { LANE_X, MOVE } from '../../config';
import { JUMP_VELOCITY } from '../../runner';
import { clamp, damp, lerp, smoothstep } from '../../util';
import { BONE_INDEX, type Rig } from './skelett';

/** Körperkanäle: Lage in Metern, Winkel in Grad. pitch + = nach vorn, yaw + = nach links, roll + = nach links geneigt. */
const Y = 0, X = 1, Z = 2, PITCH = 3, YAW = 4, ROLL = 5, S_PITCH = 6, S_YAW = 7, S_ROLL = 8, C_PITCH = 9, C_YAW = 10, C_ROLL = 11, N_PITCH = 12, H_PITCH = 13, H_YAW = 14, H_ROLL = 15;
/** Kanäle je Seite (links ab 16, rechts ab 29). hip/sh + = nach vorn, abd/out + = nach außen, twist + = nach innen. */
const L = 16, R = 29;
const HIP = 0, ABD = 1, TURN = 2, KNEE = 3, ANKLE = 4, TOE = 5, SH = 6, OUT = 7, TWIST = 8, ELBOW = 9, WRIST = 10, CLAV = 11, PLANT = 12;
export const CHANNELS = 42;

export type Gesture = 'fist' | 'both' | 'leap' | 'spin' | 'magnet' | 'shield' | 'double' | 'boost' | 'hammer' | 'wave' | 'wrong';
const GESTURE_TIME: Record<Gesture, number> = { fist: 0.72, both: 1.05, leap: 1.08, spin: 1.14, magnet: 0.62, shield: 0.72, double: 0.7, boost: 0.5, hammer: 0.56, wave: 2.1, wrong: 0.85 };
/** Freudensprung: Absprung, Landung (Spielzeit) und Höhe. Er ist nur zu sehen – die Steuerung merkt nichts davon. */
const LEAP = { up: 0.12, down: 0.86, high: 0.62 };

export interface MotionInput {
  /** Spielzeit seit dem letzten Bild (in Zeitlupe kleiner) */
  dt: number;
  speed: number;
  /** 0 = steht, 1 = läuft */
  moving: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  airborne: boolean;
  airTime: number;
  fastFall: boolean;
  sliding: boolean;
  slideLeft: number;
  /** Sekunden seit dem Sturz, −1 = keiner */
  crashT: number;
  /** bleibt nach dem Sturz sitzen */
  over: boolean;
  /** lockerer Trab im Menü */
  relaxed: boolean;
  /** Schub 0–1 */
  boost: number;
  /** steht nachdenkend vor den Toren */
  wait?: boolean;
  /** Rückspulen: Die Beine laufen rückwärts */
  reverse?: boolean;
}

/** Quer zur Strecke: Mitten der drei Tore, die beim Nachdenken angeschaut werden, und ihr Abstand (m) */
const LOOK_AT = { x: LANE_X as readonly number[], far: 9.5 };

type State = 'run' | 'air' | 'slide' | 'crash';

// ------------------------------------------------------------------ Kurven

/** Periodische Kurve durch Stützpunkte (Catmull-Rom), in eine Tabelle gerechnet. */
const N = 128;
function cycle(t: number[], v: number[]): Float32Array {
  const n = t.length;
  const m = v.map((_, i) => {
    const a = (i + n - 1) % n;
    const b = (i + 1) % n;
    return (v[b] - v[a]) / ((t[b] - t[a] + 1) % 1 || 1);
  });
  const out = new Float32Array(N + 1);
  for (let k = 0; k <= N; k++) {
    const u = (k % N) / N;
    let i = n - 1;
    for (let j = 0; j < n; j++) if (t[j] <= u) i = j;
    const j = (i + 1) % n;
    const h = (t[j] - t[i] + 1) % 1 || 1;
    const s = ((u - t[i] + 1) % 1) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    out[k] = v[i] * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + v[j] * (3 * s2 - 2 * s3) + m[j] * h * (s3 - s2);
  }
  return out;
}
const look = (a: Float32Array, u: number) => {
  const f = (u - Math.floor(u)) * N;
  const i = Math.floor(f);
  return a[i] + (a[i + 1] - a[i]) * (f - i);
};
/** Kurve durch Stützpunkte, außerhalb gehalten. */
function keys(t: readonly number[], v: readonly number[], x: number): number {
  const n = t.length - 1;
  if (x <= t[0]) return v[0];
  if (x >= t[n]) return v[n];
  let i = 0;
  while (t[i + 1] < x) i++;
  const h = t[i + 1] - t[i];
  const s = (x - t[i]) / h;
  const ma = i > 0 ? ((v[i + 1] - v[i - 1]) / (t[i + 1] - t[i - 1])) * h : 0;
  const mb = i + 1 < n ? ((v[i + 2] - v[i]) / (t[i + 2] - t[i])) * h : 0;
  const s2 = s * s;
  const s3 = s2 * s;
  return v[i] * (2 * s3 - 3 * s2 + 1) + ma * (s3 - 2 * s2 + s) + v[i + 1] * (3 * s2 - 2 * s3) + mb * (s3 - s2);
}

// Laufzyklus eines Beins, 0 = Fuß setzt auf (Messwerte aus dem Sprint, etwas überzeichnet)
const T = [0, 0.1, 0.22, 0.33, 0.47, 0.62, 0.76, 0.88];
const SPRINT = {
  hip: cycle(T, [33, 6, -24, -17, 26, 68, 66, 48]),
  knee: cycle(T, [18, 38, 16, 72, 124, 104, 48, 15]),
  ankle: cycle(T, [3, 17, -32, -30, -6, 8, 8, 4]),
  toe: cycle(T, [4, 0, 36, 6, 0, 0, 4, 6]),
};
const JOG = {
  hip: cycle(T, [24, 5, -16, -12, 10, 36, 40, 32]),
  knee: cycle(T, [14, 34, 16, 48, 86, 72, 36, 12]),
  ankle: cycle(T, [5, 14, -24, -20, -4, 6, 8, 6]),
  toe: cycle(T, [4, 0, 28, 5, 0, 0, 4, 6]),
};
const TAU = Math.PI * 2;
const wave = (u: number) => Math.cos(TAU * u);

// Sprung: Anteil der Flugzeit. Drei Arten wechseln sich ab, damit nicht jeder Sprung gleich aussieht: über die Hürde,
// mit angezogenen Knien und als weiter Schritt.
const JT = [0, 0.14, 0.4, 0.7, 1];
const HURDLE = {
  y: [0, 0.02, 0.0, -0.01, -0.03],
  pitch: [8, 2, 13, 17, 12],
  // zur Landung leicht gebeugt: Ein gestrecktes Bein könnte den Aufprall nicht abfedern
  leadHip: [52, 86, 88, 63, 44],
  leadKnee: [72, 84, 58, 37, 34],
  leadAnkle: [0, 8, 6, 8, 4],
  trailHip: [-22, -30, 4, 26, 2],
  trailKnee: [12, 38, 104, 78, 44],
  trailAbd: [0, 4, 24, 14, 2],
  trailAnkle: [-36, -40, -22, -6, 0],
  armUpSh: [36, 108, 92, 44, 26],
  armUpOut: [12, 14, 34, 52, 26],
  armUpElbow: [92, 48, 36, 40, 78],
  armBackSh: [-44, -58, -30, -24, -40],
  armBackOut: [14, 30, 58, 56, 24],
  armBackElbow: [84, 52, 34, 40, 80],
};
const TUCK: typeof HURDLE = {
  y: [0, 0.02, 0.05, 0.02, -0.03],
  pitch: [8, 0, 17, 13, 12],
  leadHip: [52, 82, 112, 74, 44],
  leadKnee: [72, 92, 122, 66, 34],
  leadAnkle: [0, 0, -10, 6, 4],
  trailHip: [-22, 6, 102, 62, 4],
  trailKnee: [12, 78, 126, 82, 44],
  trailAbd: [0, 6, 12, 8, 2],
  trailAnkle: [-36, -26, -12, 2, 0],
  armUpSh: [36, 122, 74, 38, 26],
  armUpOut: [12, 20, 66, 60, 26],
  armUpElbow: [92, 40, 26, 40, 78],
  armBackSh: [-44, 24, 62, 20, -40],
  armBackOut: [14, 38, 68, 60, 24],
  armBackElbow: [84, 58, 26, 42, 80],
};
const STRIDE: typeof HURDLE = {
  y: [0, 0.02, 0.01, -0.01, -0.03],
  pitch: [8, 4, 6, 11, 12],
  leadHip: [52, 88, 84, 62, 44],
  leadKnee: [72, 50, 18, 22, 34],
  leadAnkle: [0, 4, -8, 6, 4],
  trailHip: [-22, -42, -50, -14, 2],
  trailKnee: [12, 28, 44, 66, 44],
  trailAbd: [0, 2, 4, 5, 2],
  trailAnkle: [-36, -42, -40, -16, 0],
  armUpSh: [36, 120, 104, 56, 26],
  armUpOut: [12, 18, 30, 44, 26],
  armUpElbow: [92, 34, 18, 36, 78],
  armBackSh: [-44, -68, -62, -36, -40],
  armBackOut: [14, 24, 36, 42, 24],
  armBackElbow: [84, 32, 20, 38, 80],
};
/** Reihenfolge der Sprungarten (nie zweimal dieselbe) */
const JUMPS = [HURDLE, STRIDE, TUCK, HURDLE, TUCK, STRIDE];
// Sturz: Aufprall, nach hinten auf den Hosenboden, benommen sitzen, wieder hoch
const CT = [0, 0.09, 0.26, 0.46, 0.8, 1.02, 1.25];
const CRASH = {
  y: [-0.03, -0.05, -0.3, -0.565, -0.56, -0.4, -0.1],
  z: [0, 0.03, 0.26, 0.4, 0.4, 0.26, 0.0],
  pitch: [12, 30, -20, -26, -14, 30, 20],
  back: [4, 26, 30, 34, 30, 30, 10],
  head: [-8, 16, -26, 22, 8, -16, -14],
  hipL: [30, 34, 62, 58, 58, 96, 40],
  hipR: [4, 20, 78, 66, 66, 60, -10],
  kneeL: [30, 44, 48, 22, 34, 118, 58],
  kneeR: [24, 34, 26, 12, 46, 96, 30],
  sh: [30, 66, -46, -58, -52, -34, -10],
  out: [18, 56, 66, 34, 30, 34, 16],
  elbow: [62, 40, 18, 12, 20, 64, 92],
};

// ------------------------------------------------------------------ Hilfen

/** Ausklingen von 1 auf 0 ohne Ruck am Anfang; half = Zeit bis etwa zur Hälfte */
function ebb(t: number, half: number) {
  const y = (1.678 * t) / half;
  return y > 14 ? 0 : (1 + y) * Math.exp(-y);
}

const AX = new Vector3(1, 0, 0);
const AY = new Vector3(0, 1, 0);
const AZ = new Vector3(0, 0, 1);
const RAD = Math.PI / 180;
const qa = new Quaternion();
const qb = new Quaternion();
const qc = new Quaternion();
const va = new Vector3();
const vb = new Vector3();
const vc = new Vector3();
const ident = new Quaternion();
/** out = Ry(y) · Rz(z) · Rx(x), Winkel in Grad */
function yzx(out: Quaternion, x: number, y: number, z: number) {
  out.setFromAxisAngle(AY, y * RAD);
  if (z) out.multiply(qa.setFromAxisAngle(AZ, z * RAD));
  return out.multiply(qa.setFromAxisAngle(AX, x * RAD));
}

/** Richtung v auf einen Kegel um axis begrenzen (max = Sinus des größten Winkels). */
const vd = new Vector3();
const vf = new Vector3();
function cone(v: Vector3, axis: Vector3, max: number) {
  v.normalize();
  const cos = v.dot(axis);
  if (cos > 0 && 1 - cos * cos <= max * max) return;
  vd.copy(v).addScaledVector(axis, -cos);
  if (vd.lengthSq() < 1e-8) vd.set(axis.y, -axis.x, 0.001).addScaledVector(axis, -0.001 * axis.z);
  v.copy(axis).multiplyScalar(Math.sqrt(1 - max * max)).addScaledVector(vd.normalize(), max).normalize();
}

interface Dangler {
  bone: number;
  parent: number;
  rest: Vector3;
  len: number;
  stiff: number;
  damp: number;
  gain: number;
  /** größte Auslenkung (Sinus) */
  max: number;
  tip: Vector3;
  vel: Vector3;
  /** Aufhängung im letzten Bild */
  from: Vector3;
  /** Richtung gegenüber dem Körper */
  dir: Vector3;
  ready: boolean;
}
/**
 * Pendel: So weit (rad) bleiben sie je Meter Spurwechsel oder Sprung zurück – mit der vollen Wucht würden sie peitschen –,
 * und so schnell (rad/s) schwingen sie höchstens gegenüber dem Körper.
 */
const SWAY = 0.55;
const WHIP = 17;

export class Motion {
  private readonly target = new Float32Array(CHANNELS);
  private readonly last = new Float32Array(CHANNELS);
  private readonly pose = new Float32Array(CHANNELS);
  private readonly prev = new Float32Array(CHANNELS);
  private readonly off = new Float32Array(CHANNELS);
  private readonly vel = new Float32Array(CHANNELS);
  private fresh = true;
  private state: State = 'run';
  /** Zeit bis zur halben Abweichung beim Übergang */
  private half = 0.06;
  /** Laufphase: 0 = rechter Fuß setzt auf, 0,5 = linker */
  phase = 0.2;
  private stateT = 0;
  private lead: typeof L | typeof R = R;
  private jumpNo = -1;
  private lastSpeed = 0;
  private accel = 0;
  private lastVy = 0;
  private landT = 9;
  private landK = 0;
  private bank = 0;
  private bankV = 0;
  private turn = 0;
  private turnV = 0;
  /** So weit hebt der Boden die Füße gerade an (links, rechts) */
  private readonly press = [0, 0];
  private bump = { t: 9, dir: 0 };
  private reach = { l: 0, r: 0, wait: 0 };
  private hop = 0;
  /** Nachdenken 0–1, Blick von Tor zu Tor und Drehung beim Seitwärtslaufen */
  private still = 0;
  private stillT = 0;
  private scan = 0;
  private side = 0;
  private gesture: { name: Gesture; t: number; len: number } | null = null;
  private time = 0;
  private waveIn = 2.2;
  private blinkIn = 1.6;
  private blinkT = 9;
  private gazeIn = 1;
  /** Blick der Augen (rad), Lidschluss, Kopfdrehung zur Kamera */
  readonly gaze = { x: 0, y: 0, tx: 0, ty: 0, lid: 0 };
  private readonly dangle: Dangler[] = [];
  private readonly wq: Quaternion[] = [];
  private readonly wp: Vector3[] = [];
  /** Punkte im Raum der Figur (für Lichtspuren und Staub): Schuhe links/rechts, Hände links/rechts, Kopf */
  readonly points = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  /** setzt in diesem Bild ein Fuß auf? (für Schrittgeräusch und Staub) */
  step: 0 | 1 | 2 = 0;
  /** Freudensprung: so hoch ist die Figur gerade über ihrer Bahn, und landet sie in diesem Bild? */
  lift = 0;
  touch = false;
  /** Anteil der laufenden Geste an der Haltung, und der Rest einer abgebrochenen: Er klingt aus, statt zu springen */
  private readonly base = new Float32Array(CHANNELS);
  private readonly extra = new Float32Array(CHANNELS);
  private readonly rest = new Float32Array(CHANNELS);
  private restT = 9;
  private restLift = 0;
  private hz = 0;
  private lastLift = 0;

  constructor(public rig: Rig) {
    for (let i = 0; i < rig.bones.length; i++) {
      this.wq.push(new Quaternion());
      this.wp.push(new Vector3());
    }
    this.setRig(rig);
  }

  /** andere Figur, gleiche Bewegung: läuft ohne Sprung weiter */
  setRig(rig: Rig) {
    this.rig = rig;
    this.dangle.length = 0;
    const D = rig.head.dangle;
    const J = rig.joint;
    const add = (bone: string, parent: string, tip: Vector3, stiff: number, dmp: number, gain: number, max: number) => {
      const b = BONE_INDEX[bone];
      const rest = tip.clone().sub(J[b]);
      const len = rest.length();
      this.dangle.push({ bone: b, parent: BONE_INDEX[parent], rest: rest.normalize(), len, stiff, damp: dmp, gain, max, tip: new Vector3(), vel: new Vector3(), from: new Vector3(), dir: new Vector3(), ready: false });
    };
    add('pack', 'chest', J[BONE_INDEX.pack].clone().add(new Vector3(0, -0.26, 0.05)), 420, 15, 0.12, 0.22);
    for (let i = 0; i < 3; i++) {
      const name = `t${i + 1}`;
      const child = i < 2 && D.parent[i + 1] === name;
      const tip = child ? J[BONE_INDEX[`t${i + 2}`]].clone() : new Vector3(...D.tip);
      if (D.stiff[i] > 0) add(name, D.parent[i], tip, D.stiff[i], D.damp[i], D.gain[i], 0.92);
    }
  }

  // ---------------------------------------------------------------- Ereignisse

  /** gegen etwas gestoßen: dir = Seite des Hindernisses (−1 links, 1 rechts) */
  bumped(dir: number) {
    this.bump = { t: 0, dir };
  }
  /** Münze gefangen: dir = Seite (−1 … 1). Die Hand zuckt hin – aber nicht bei jeder einzelnen Münze. */
  coin(dir: number) {
    this.hop = Math.min(1, this.hop + 0.35);
    if (this.reach.wait > 0) return;
    this.reach.wait = 0.42;
    if (dir > 0.1) this.reach.r = 1;
    else if (dir < -0.1) this.reach.l = 1;
    else if (look(SPRINT.hip, this.phase) > look(SPRINT.hip, this.phase + 0.5)) this.reach.l = 1;
    else this.reach.r = 1;
  }
  play(name: Gesture) {
    if (this.state === 'crash') return;
    const g = this.gesture;
    // ein Freudensprung wird zu Ende gesprungen
    if (g && (g.name === 'leap' || g.name === 'spin') && g.t < LEAP.down) return;
    this.cut();
    this.gesture = { name, t: 0, len: GESTURE_TIME[name] };
  }
  /** Laufende Geste abbrechen: Was sie an der Haltung verändert hat, klingt weich aus. */
  private cut() {
    if (!this.gesture) return;
    const k = ebb(this.restT, 0.055);
    const ky = ebb(this.restT, 0.13);
    for (let i = 0; i < CHANNELS; i++) this.rest[i] = this.rest[i] * (i === YAW ? ky : k) + this.extra[i];
    // eine angefangene Drehung nimmt den kürzeren Weg zurück
    this.rest[YAW] -= 360 * Math.round(this.rest[YAW] / 360);
    this.restLift = this.lift;
    this.restT = 0;
    this.gesture = null;
    this.extra.fill(0);
  }
  /** neuer Lauf: alles auf Anfang, ohne Übergang */
  reset() {
    this.fresh = true;
    this.state = 'run';
    this.gesture = null;
    this.restT = 9;
    this.landT = this.bump.t = 9;
    this.bank = this.bankV = this.turn = this.turnV = this.accel = 0;
    this.still = this.stillT = this.side = 0;
    this.press[0] = this.press[1] = 0;
    this.lastSpeed = -1;
    for (const d of this.dangle) d.ready = false;
  }

  // ---------------------------------------------------------------- Haltungen

  private run(o: Float32Array, p: MotionInput) {
    const e = p.relaxed ? 0 : clamp(0.55 + (p.speed - 9) / 14, 0.35, 1) * p.moving;
    const a = 1 - e;
    const k = p.moving;
    const f = this.phase;
    const cr = wave(f - 0.7); // rechtes Bein vorn
    const st = wave(f - 0.13); // rechtes Bein trägt
    const twice = wave(2 * (f - 0.36));
    const lean = (p.relaxed ? 4 : 7 + 5 * e + 9 * p.boost) + clamp(this.accel * 0.55, -9, 13);
    o[Y] = (-0.035 - 0.012 * e + (0.03 + 0.016 * e) * twice) * k;
    o[X] = 0.012 * st * k;
    o[Z] = 0;
    o[PITCH] = lean * 0.55 + 1.6 * wave(2 * (f - 0.02)) * k;
    o[YAW] = (5 + 5 * e) * cr * k;
    o[ROLL] = 3.6 * st * k;
    o[S_PITCH] = lean * 0.25;
    o[S_YAW] = -(6 + 4.5 * e) * cr * k;
    o[S_ROLL] = -3.4 * st * k;
    o[C_PITCH] = lean * 0.2 + 1.2 * twice * k;
    o[C_YAW] = -(9 + 7 * e) * cr * k;
    o[C_ROLL] = -2.2 * st * k;
    o[N_PITCH] = -lean * 0.3;
    o[H_PITCH] = -lean * 0.52 - 1.4 * twice * k;
    o[H_YAW] = (9 + 6 * e) * cr * k * 0.9;
    o[H_ROLL] = 1.8 * st * k;
    for (const s of [L, R] as const) {
      const u = s === R ? f : f + 0.5;
      const v = u + 0.5;
      const mix = (n: 'hip' | 'knee' | 'ankle' | 'toe') => (look(JOG[n], u) * a + look(SPRINT[n], u) * e) * k;
      o[s + HIP] = mix('hip') + 4 * p.boost * k;
      o[s + ABD] = 1 - 2.4 * e;
      o[s + TURN] = 3;
      o[s + KNEE] = mix('knee') + 6 * (1 - k);
      o[s + ANKLE] = mix('ankle');
      o[s + TOE] = mix('toe');
      const w = wave(v - 0.68);
      o[s + SH] = lerp(6, -8, e) - 8 * p.boost + lerp(30, 54, e) * w * k;
      o[s + OUT] = lerp(13, 12, e) + 5 * p.boost - 3 * w;
      o[s + TWIST] = lerp(14, 20, e) + 15 * w * k;
      o[s + ELBOW] = lerp(72, 92, e) * (0.25 + 0.75 * k) + lerp(9, 22, e) * wave(v - 0.71) * k;
      o[s + WRIST] = 9 * wave(v - 0.95) * k;
      o[s + CLAV] = 2 + 4 * w * k;
      const g = u - Math.floor(u);
      o[s + PLANT] = k * (g < 0.5 ? 1 - smoothstep(0.17, 0.25, g) : smoothstep(0.965, 1, g));
    }
  }

  /**
   * Vor den Toren stehen und überlegen: Gewicht auf einem Bein, eine Hand am Kinn, der Blick wandert von Tafel zu Tafel.
   * Wechselt sie die Spur, dreht sie sich zur Seite und läuft hinüber.
   */
  private ponder(o: Float32Array, p: MotionInput, dt: number) {
    this.still = damp(this.still, p.wait ? 1 : 0, p.wait ? 5.5 : 13, dt);
    this.stillT = p.wait ? this.stillT + dt : 0;
    this.side = damp(this.side, p.wait ? clamp(-p.vx * 9, -72, 72) : 0, 15, dt);
    if (this.still < 0.002) return;
    const t = this.stillT;
    // beim Seitwärtslaufen fällt die Haltung ab
    const go = smoothstep(0.8, 3.5, Math.abs(p.vx));
    const k = this.still * (1 - go);
    const chin = k * smoothstep(0.35, 0.85, t);
    // Blickziel: die eigene Tafel zuerst, dann der Reihe nach
    const turn = Math.floor(Math.max(0, t - 0.3) / 1.15) % 4;
    const near = LOOK_AT.x.reduce((b, x, i) => (Math.abs(x - p.x) < Math.abs(LOOK_AT.x[b] - p.x) ? i : b), 0);
    const at = LOOK_AT.x[turn === 0 ? near : turn - 1];
    this.scan = damp(this.scan, (Math.atan2(p.x - at, LOOK_AT.far) * 180) / Math.PI, 7, dt);
    const breath = Math.sin(this.time * 2.1);
    const sway = Math.sin(this.time * 0.9);
    const mix = (i: number, v: number, w = k) => void (o[i] = lerp(o[i], v, w));
    mix(Y, -0.022 + 0.004 * breath);
    mix(X, -0.035 + 0.01 * sway);
    mix(PITCH, 0);
    mix(YAW, -5);
    mix(ROLL, -3.5 - sway);
    mix(S_PITCH, 1);
    mix(S_YAW, 3);
    mix(S_ROLL, 3 + 0.6 * sway);
    mix(C_PITCH, -2 + 1.6 * breath);
    mix(C_YAW, 3 + this.scan * 0.2);
    mix(C_ROLL, 1.5);
    mix(N_PITCH, -5);
    mix(H_PITCH, -12 + 1.5 * Math.sin(this.time * 1.3));
    mix(H_YAW, this.scan);
    mix(H_ROLL, 5 * chin + this.scan * 0.12);
    // Standbein links, rechts locker angewinkelt
    mix(L + HIP, 2);
    mix(L + ABD, 5);
    mix(L + TURN, 7);
    mix(L + KNEE, 5);
    mix(L + ANKLE, 1);
    mix(L + TOE, 0);
    mix(R + HIP, 15);
    mix(R + ABD, 8);
    mix(R + TURN, 16);
    mix(R + KNEE, 25);
    mix(R + ANKLE, 8);
    mix(R + TOE, 0);
    for (const s of [L, R]) {
      mix(s + PLANT, 1);
      mix(s + WRIST, 0);
      mix(s + CLAV, 1.5 + breath);
    }
    // linker Arm quer vor dem Bauch, rechte Hand am Kinn
    mix(L + SH, 4);
    mix(L + OUT, 12);
    mix(L + TWIST, 8);
    mix(L + ELBOW, 22);
    mix(R + SH, 4);
    mix(R + OUT, 12);
    mix(R + TWIST, 8);
    mix(R + ELBOW, 22);
    mix(L + SH, 24, chin);
    mix(L + OUT, 5, chin);
    mix(L + TWIST, 62, chin);
    mix(L + ELBOW, 88, chin);
    mix(R + SH, 44 + 2 * breath, chin);
    mix(R + OUT, -2, chin);
    mix(R + TWIST, 26, chin);
    mix(R + ELBOW, 134 + 4 * Math.sin(this.time * 3.1), chin);
    mix(R + WRIST, 14, chin);
    o[YAW] += this.side * this.still;
    o[H_YAW] -= this.side * this.still * 0.45;
  }

  private air(o: Float32Array, p: MotionInput) {
    const u = clamp(p.airTime / MOVE.jumpTime, 0, 1);
    const a = this.lead;
    const b = a === R ? L : R;
    const m = a === R ? 1 : -1; // Drehsinn: Führungsbein vorn
    const J = (c: readonly number[]) => keys(JT, c, u);
    const A = JUMPS[Math.max(0, this.jumpNo) % JUMPS.length];
    const f = p.fastFall ? smoothstep(-6, -16, p.vy) : 0;
    o[Y] = J(A.y);
    o[X] = o[Z] = 0;
    o[PITCH] = J(A.pitch) + 8 * f;
    o[YAW] = m * 9 * (1 - u * 0.6);
    o[ROLL] = m * 3;
    o[S_PITCH] = J(A.pitch) * 0.4 + 6 * f;
    o[S_YAW] = -m * 8;
    o[S_ROLL] = -m * 3;
    o[C_PITCH] = J(A.pitch) * 0.3;
    o[C_YAW] = -m * 10;
    o[C_ROLL] = 0;
    o[N_PITCH] = -6;
    o[H_PITCH] = -J(A.pitch) * 0.9 + 14 * smoothstep(0.35, 0.8, u);
    o[H_YAW] = m * 8;
    o[H_ROLL] = 0;
    o[a + HIP] = J(A.leadHip) * (1 - f) + 74 * f;
    o[a + ABD] = 4;
    o[a + TURN] = 4;
    o[a + KNEE] = J(A.leadKnee) * (1 - f) + 62 * f;
    o[a + ANKLE] = J(A.leadAnkle);
    o[a + TOE] = 0;
    o[b + HIP] = J(A.trailHip) * (1 - f) + 56 * f;
    o[b + ABD] = J(A.trailAbd);
    o[b + TURN] = 8;
    o[b + KNEE] = J(A.trailKnee) * (1 - f) + 96 * f;
    o[b + ANKLE] = J(A.trailAnkle);
    o[b + TOE] = 0;
    // Der Arm gegenüber dem Führungsbein geht hoch
    o[b + SH] = J(A.armUpSh);
    o[b + OUT] = J(A.armUpOut) + 14 * f;
    o[b + ELBOW] = J(A.armUpElbow);
    o[a + SH] = J(A.armBackSh);
    o[a + OUT] = J(A.armBackOut) + 10 * f;
    o[a + ELBOW] = J(A.armBackElbow);
    for (const s of [L, R]) {
      o[s + TWIST] = 10;
      o[s + WRIST] = -8;
      o[s + CLAV] = 6 + 8 * smoothstep(0.2, 0.6, u);
      o[s + PLANT] = 0;
    }
  }

  private slide(o: Float32Array, p: MotionInput) {
    const up = smoothstep(0.17, 0, p.slideLeft); // Aufrichten
    const down = 1 - up;
    const a = this.lead; // gestrecktes Bein
    const b = a === R ? L : R; // untergeschlagenes Bein, auf dieser Seite stützt die Hand
    const m = a === R ? 1 : -1;
    const t = this.stateT;
    const shake = Math.sin(t * 61) * 0.7 + Math.sin(t * 97) * 0.5;
    o[Y] = lerp(-0.545, -0.26, up) + shake * 0.003 * down;
    o[X] = 0;
    o[Z] = lerp(0.1, 0, up);
    o[PITCH] = lerp(-44, 24, up);
    o[YAW] = m * lerp(16, 6, up);
    o[ROLL] = m * lerp(13, 2, up);
    o[S_PITCH] = lerp(12, 14, up);
    o[S_YAW] = -m * lerp(8, 4, up);
    o[S_ROLL] = -m * lerp(6, 0, up);
    o[C_PITCH] = lerp(14, 8, up) + shake * 0.6;
    o[C_YAW] = -m * lerp(12, 6, up);
    o[C_ROLL] = -m * 4 * down;
    o[N_PITCH] = lerp(10, -14, up);
    o[H_PITCH] = lerp(8, -22, up) + shake * 0.4;
    o[H_YAW] = m * lerp(4, 4, up);
    o[H_ROLL] = -m * 4 * down;
    o[a + HIP] = lerp(43, 78, up);
    o[a + ABD] = lerp(7, 2, up);
    o[a + TURN] = 5;
    o[a + KNEE] = lerp(9, 88, up);
    o[a + ANKLE] = lerp(16, 4, up);
    o[a + TOE] = 8 * down;
    o[b + HIP] = lerp(38, 46, up);
    o[b + ABD] = lerp(34, 6, up);
    o[b + TURN] = lerp(30, 4, up);
    o[b + KNEE] = lerp(118, 92, up);
    o[b + ANKLE] = lerp(-26, 10, up);
    o[b + TOE] = 0;
    o[b + SH] = lerp(-66, -40, up);
    o[b + OUT] = lerp(34, 18, up);
    o[b + TWIST] = lerp(-16, 12, up);
    o[b + ELBOW] = lerp(9, 78, up);
    o[b + WRIST] = -34 * down;
    o[b + CLAV] = 12 * down;
    o[a + SH] = lerp(46, 30, up) + 4 * Math.sin(t * 9);
    o[a + OUT] = lerp(46, 14, up);
    o[a + TWIST] = 8;
    o[a + ELBOW] = lerp(42, 92, up);
    o[a + WRIST] = -10;
    o[a + CLAV] = 6;
    o[L + PLANT] = o[R + PLANT] = 0.6 * up;
    o[a + PLANT] = 0.85;
  }

  private crash(o: Float32Array, p: MotionInput) {
    const t = p.over ? Math.min(p.crashT, 0.72) : p.crashT;
    const K = (c: readonly number[]) => keys(CT, c, t);
    const sit = smoothstep(0.4, 0.55, p.crashT) * (p.over ? 1 : 1 - smoothstep(0.8, 1, p.crashT));
    const w = this.time * (p.over ? 2.6 : 5.2);
    o[Y] = K(CRASH.y);
    o[X] = 0;
    o[Z] = K(CRASH.z);
    o[PITCH] = K(CRASH.pitch) + sit * 1.6 * Math.sin(w * 0.7);
    o[YAW] = 6 + 4 * sit * Math.sin(w * 0.5);
    o[ROLL] = 4 * sit * Math.sin(w);
    o[S_PITCH] = K(CRASH.back) * 0.5;
    o[S_YAW] = 0;
    o[S_ROLL] = -3 * sit * Math.sin(w);
    o[C_PITCH] = K(CRASH.back) * 0.5;
    o[C_YAW] = 0;
    o[C_ROLL] = 0;
    o[N_PITCH] = K(CRASH.head) * 0.4 + 5 * sit * Math.cos(w);
    o[H_PITCH] = K(CRASH.head) * 0.6 + 6 * sit * Math.cos(w);
    o[H_YAW] = 7 * sit * Math.sin(w * 0.5 + 1);
    o[H_ROLL] = 13 * sit * Math.sin(w);
    for (const s of [L, R]) {
      const r = s === R;
      o[s + HIP] = K(r ? CRASH.hipR : CRASH.hipL);
      o[s + ABD] = 9 + 5 * sit;
      o[s + TURN] = 10 * sit;
      o[s + KNEE] = K(r ? CRASH.kneeR : CRASH.kneeL);
      o[s + ANKLE] = 8 * sit;
      o[s + TOE] = 0;
      o[s + SH] = K(CRASH.sh);
      o[s + OUT] = K(CRASH.out) + (r ? 4 : 0);
      o[s + TWIST] = -8 * sit;
      o[s + ELBOW] = K(CRASH.elbow);
      o[s + WRIST] = -40 * sit;
      o[s + CLAV] = 12 * sit;
      o[s + PLANT] = 0.5 * smoothstep(0.85, 1.0, p.crashT) * (p.over ? 0 : 1);
    }
  }

  // ---------------------------------------------------------------- Ablauf

  private enter(s: State, half: number) {
    this.state = s;
    this.stateT = 0;
    this.half = half;
    this.fresh = true;
    this.carry = true;
  }
  private carry = false;

  update(p: MotionInput) {
    const dt = Math.min(p.dt, 0.05);
    this.time += dt;
    this.step = 0;
    if (this.lastSpeed < 0) this.lastSpeed = p.speed;
    if (dt > 0) this.accel = damp(this.accel, clamp((p.speed - this.lastSpeed) / dt, -30, 30), 7, dt);
    this.lastSpeed = p.speed;

    // Zustand
    const want: State = p.crashT >= 0 ? 'crash' : p.airborne ? 'air' : p.sliding ? 'slide' : 'run';
    if (want !== this.state || (want === 'air' && p.airTime < this.stateT - 0.02)) {
      const from = this.state;
      const f = this.phase - Math.floor(this.phase);
      if (want === 'air') {
        this.jumpNo++;
        // das Bein, das gerade nach vorn schwingt, führt
        if (from === 'air') this.lead = this.lead === R ? L : R;
        else this.lead = f > 0.28 && f < 0.86 ? R : L;
        // aus dem Rutschen entfaltet sich der Körper erst im Steigen
        this.enter('air', from === 'slide' ? 0.07 : 0.045);
      } else if (want === 'slide') {
        if (from !== 'air') this.lead = f > 0.28 && f < 0.86 ? R : L;
        this.enter('slide', from === 'air' ? 0.04 : 0.052);
      } else if (want === 'crash') {
        this.cut();
        this.enter('crash', 0.035);
      } else {
        if (from === 'air') {
          this.phase = this.lead === R ? 0.99 : 0.49;
          this.landT = 0;
          this.landK = clamp(-this.lastVy / JUMP_VELOCITY, 0.25, 1.35);
        } else if (from === 'slide') this.phase = this.lead === R ? 0.58 : 0.08;
        else this.phase = 0.06;
        this.enter('run', from === 'air' ? 0.05 : from === 'slide' ? 0.07 : 0.09);
      }
      if (from === 'air' && want === 'slide') this.landT = 9;
    }
    this.stateT += dt;
    if (p.airborne) this.lastVy = p.vy;

    if (this.state === 'run') {
      const hz = (this.hz = (p.relaxed ? 1.5 : 1.42 + p.speed * 0.078 + 0.25 * p.boost) * Math.max(0.2, p.moving));
      const before = this.phase;
      this.phase += p.reverse ? -hz * dt : hz * dt;
      // rückwärts setzt kein Schritt auf (kein Staub, kein Ton)
      if (p.reverse) this.step = 0;
      else if (Math.floor(this.phase) !== Math.floor(before)) this.step = 2;
      else if (Math.floor(this.phase + 0.5) !== Math.floor(before + 0.5)) this.step = 1;
      if (this.phase > 1000) this.phase -= 1000;
    }

    // Zielhaltung mit allem, was sich darüber legt – erst dann der Übergang. So fließt auch weiter, was an einem Zustand
    // hängt: Wer gleich nach der Landung rutscht, kommt aus der Hocke und nicht aus dem Stand.
    const g = this.target;
    this[this.state](g, p);
    if (this.state === 'run') this.ponder(g, p, dt);
    this.layers(g, p, dt);
    const o = this.pose;
    if (this.fresh) {
      for (let i = 0; i < CHANNELS; i++) {
        let d = this.last[i] - g[i];
        let v = this.last[i] - this.prev[i];
        // volle Drehungen zählen nicht
        if (i === YAW) {
          d -= 360 * Math.round(d / 360);
          v -= 360 * Math.round(v / 360);
        }
        this.off[i] = this.carry ? d : 0;
        // Geschwindigkeit übernehmen, aber begrenzt
        const lim = i <= Z ? 4 : 1400;
        this.vel[i] = this.carry && dt > 0 ? clamp(v / Math.max(dt, 1 / 240), -lim, lim) : 0;
      }
      this.fresh = this.carry = false;
    } else if (dt > 0) {
      const y = 1.3863 / this.half; // 4 ln2 / 2
      const eydt = Math.exp(-y * dt);
      for (let i = 0; i < CHANNELS; i++) {
        const j1 = this.vel[i] + this.off[i] * y;
        this.off[i] = eydt * (this.off[i] + j1 * dt);
        this.vel[i] = eydt * (this.vel[i] - j1 * y * dt);
      }
    }
    for (let i = 0; i < CHANNELS; i++) {
      this.prev[i] = this.last[i];
      o[i] = this.last[i] = g[i] + this.off[i];
    }
    this.eyes(p, dt);
    this.solve(o, p, dt);
    this.swing(p, dt);
  }

  /** Alles, was sich über die Grundhaltung legt: Neigung beim Spurwechsel, Landung, Stoß, Griff, Gesten. */
  private layers(o: Float32Array, p: MotionInput, dt: number) {
    // Spurwechsel: Feder mit leichtem Nachschwingen
    const want = clamp(-p.vx * 1.45, -21, 21) * (this.state === 'crash' ? 0 : 1);
    const aim = clamp(-p.vx * 1.45, -21, 21);
    for (let h = dt; h > 1e-6; h -= 1 / 120) {
      const s = Math.min(h, 1 / 120);
      this.bankV += ((want - this.bank) * 560 - this.bankV * 31) * s;
      this.bank += this.bankV * s;
      this.turnV += ((aim - this.turn) * 1600 - this.turnV * 80) * s;
      this.turn += this.turnV * s;
    }
    const b = this.bank;
    // Blick und Schultern drehen sich voraus: schnell, aber mit An- und Auslauf
    const now = this.turn;
    const low = this.state === 'slide' ? 0.45 : 1;
    o[ROLL] += b * 0.95 * low;
    o[YAW] += now * 0.75 * low;
    o[S_ROLL] -= b * 0.18;
    o[C_ROLL] -= b * 0.16;
    o[C_YAW] += now * 0.3 - b * 0.35;
    o[H_YAW] += now * 0.9 - b * 0.35; // der Kopf schaut zuerst
    o[H_ROLL] -= b * 0.55;
    const push = Math.abs(now);
    const outer = now > 0 ? R : L;
    const inner = now > 0 ? L : R;
    if (this.state === 'run') {
      o[outer + ABD] += push * 0.75;
      o[inner + ABD] -= push * 0.2;
      o[Y] -= push * 0.0022;
    }
    o[outer + OUT] += push * 1.35;
    o[inner + OUT] += push * 0.6;
    o[outer + ELBOW] -= push * 1.1;

    // Landung: in die Knie, Oberkörper gibt nach, Arme fallen und fangen ab
    this.landT += dt;
    if (this.landT < 0.7 && this.state === 'run') {
      const x = this.landT / 0.084;
      const k = this.landK * x * Math.exp(1 - x);
      const back = this.landK * smoothstep(0.1, 0.24, this.landT) * (1 - smoothstep(0.24, 0.5, this.landT));
      o[Y] -= 0.16 * k - 0.02 * back;
      o[PITCH] += 13 * k - 3 * back;
      o[S_PITCH] += 7 * k;
      o[C_PITCH] += 6 * k - 3 * back;
      o[H_PITCH] -= 15 * k;
      for (const s of [L, R]) {
        o[s + OUT] += 20 * k;
        o[s + SH] -= 12 * k;
        o[s + ELBOW] -= 26 * k;
        o[s + CLAV] += 8 * k;
        o[s + KNEE] += 22 * k;
        o[s + HIP] += 12 * k;
      }
    }

    // seitlich angestoßen
    this.bump.t += dt;
    if (this.bump.t < 0.6) {
      const k = Math.exp(-this.bump.t * 6.5) * Math.min(1, this.bump.t / 0.04);
      const d = this.bump.dir;
      const s = d > 0 ? R : L;
      const i = d > 0 ? L : R;
      o[ROLL] += d * 22 * k;
      o[YAW] -= d * 20 * k;
      o[C_ROLL] += d * 12 * k;
      o[H_ROLL] += d * 16 * k;
      o[PITCH] += 10 * k;
      o[s + OUT] += 26 * k;
      o[s + ELBOW] += 30 * k;
      o[i + OUT] += 74 * k;
      o[i + ELBOW] -= 60 * k;
      o[i + CLAV] += 16 * k;
    }

    // Münze: Hand greift kurz zur Seite, Körper federt
    this.reach.wait = Math.max(0, this.reach.wait - dt);
    this.reach.l = Math.max(0, this.reach.l - dt / 0.34);
    this.reach.r = Math.max(0, this.reach.r - dt / 0.34);
    this.hop = damp(this.hop, 0, 9, dt);
    o[C_PITCH] -= 2.5 * this.hop;
    o[H_PITCH] -= 3 * this.hop;
    for (const [s, v] of [
      [L, this.reach.l],
      [R, this.reach.r],
    ] as const) {
      if (v <= 0) continue;
      const k = Math.sin(Math.min(1, (1 - v) * 1.25) * Math.PI) * 0.85;
      o[s + SH] = lerp(o[s + SH], 62, k);
      o[s + OUT] = lerp(o[s + OUT], 40, k);
      o[s + ELBOW] = lerp(o[s + ELBOW], 38, k);
      o[s + CLAV] += 6 * k;
    }

    this.base.set(o);
    this.gestures(o, p, dt);
    // Rest der vorigen Geste
    this.restT += dt;
    const k = ebb(this.restT, 0.055);
    const ky = ebb(this.restT, 0.13);
    for (let i = 0; i < CHANNELS; i++) {
      this.extra[i] = this.gesture ? o[i] - this.base[i] : 0;
      if (ky > 0.001) o[i] += this.rest[i] * (i === YAW ? ky : k);
    }
    if (ky > 0.001) this.lift += this.restLift * k;
    // in der Luft setzt kein Fuß auf
    if (this.lift > 0.05) this.step = 0;
  }

  private gestures(o: Float32Array, p: MotionInput, dt: number) {
    // im Menü ab und zu winken
    if (p.relaxed) {
      this.waveIn -= dt;
      if (this.waveIn < 0) {
        this.waveIn = 7 + Math.random() * 5;
        this.play('wave');
      }
    } else this.waveIn = 2.2;
    const g = this.gesture;
    this.lift = 0;
    this.touch = false;
    if (!g) return;
    const before = g.t;
    g.t += dt;
    if (g.t >= g.len) {
      this.gesture = null;
      return;
    }
    const t = g.t;
    const u = t / g.len;
    const w = smoothstep(0, 0.14, t) * (1 - smoothstep(g.len - 0.2, g.len, t));
    const arm = (s: number, sh: number, out: number, twist: number, elbow: number, k = w) => {
      o[s + SH] = lerp(o[s + SH], sh, k);
      o[s + OUT] = lerp(o[s + OUT], out, k);
      o[s + TWIST] = lerp(o[s + TWIST], twist, k);
      o[s + ELBOW] = lerp(o[s + ELBOW], elbow, k);
      o[s + WRIST] = lerp(o[s + WRIST], 0, k);
    };
    switch (g.name) {
      case 'fist': {
        const up = smoothstep(0.1, 0.24, t);
        arm(R, lerp(70, 168, up), lerp(16, -6, up), 10, lerp(128, 24, up));
        o[R + CLAV] += 16 * up * w;
        o[C_ROLL] += 7 * up * w;
        o[H_ROLL] -= 6 * up * w;
        o[C_PITCH] -= 7 * up * w;
        break;
      }
      case 'both': {
        const up = smoothstep(0.08, 0.24, t);
        const pump = Math.sin(clamp((t - 0.24) / 0.5, 0, 1) * Math.PI * 2) * 14;
        for (const s of [L, R]) {
          arm(s, lerp(60, 170, up), lerp(20, -26, up), 0, lerp(120, 18, up) + Math.max(0, pump) * 2);
          o[s + CLAV] += 16 * up * w;
        }
        o[C_PITCH] -= 13 * up * w;
        o[H_PITCH] -= 13 * up * w;
        break;
      }
      case 'leap':
      case 'spin': {
        // wer dabei springt oder rutscht, bricht den Freudensprung weich ab
        if (this.state !== 'run') {
          this.lift = this.lastLift;
          this.cut();
          this.lift = 0;
          return;
        }
        const f = clamp((t - LEAP.up) / (LEAP.down - LEAP.up), 0, 1);
        const air = smoothstep(0, 0.16, f) * (1 - smoothstep(0.86, 1, f));
        const crouch = smoothstep(0, 0.08, t) * (1 - smoothstep(0.1, 0.18, t));
        const spin = g.name === 'spin';
        this.lastLift = this.lift = 4 * f * (1 - f) * LEAP.high * (spin ? 1.2 : 1);
        o[Y] += this.lift - 0.13 * crouch;
        o[PITCH] = lerp(o[PITCH], -7, air) + 12 * crouch;
        // Drehung um die eigene Achse, dabei Arme und Beine angezogen, zum Schluss alles auf
        const turn = spin ? smoothstep(0.06, 0.74, f) : 0;
        const tuck = spin ? Math.sin(Math.PI * clamp(f / 0.7, 0, 1)) : 0;
        o[YAW] += 360 * turn + (spin ? -14 * crouch : 0);
        const open = air * (1 - 0.85 * tuck);
        const up = smoothstep(0.06, 0.24, t) * (1 - smoothstep(LEAP.down, g.len, t));
        for (const s of [L, R]) {
          o[s + PLANT] *= 1 - air;
          o[s + HIP] = lerp(o[s + HIP], (s === R ? 26 : -8) + 34 * tuck, air);
          o[s + ABD] = lerp(o[s + ABD], 31 - 26 * tuck, air);
          o[s + TURN] = lerp(o[s + TURN], -6, air);
          o[s + KNEE] = lerp(o[s + KNEE], (s === R ? 40 : 66) + 34 * tuck, air);
          o[s + ANKLE] = lerp(o[s + ANKLE], -30, air);
          o[s + TOE] = lerp(o[s + TOE], 0, air);
          arm(s, lerp(174, 62, tuck), lerp(-36, 8, tuck), lerp(0, 44, tuck), lerp(12, 116, tuck), up);
          o[s + CLAV] += 15 * open;
        }
        o[S_YAW] *= 1 - air;
        o[C_YAW] *= 1 - air;
        o[C_PITCH] = lerp(o[C_PITCH], -13, open) + 6 * crouch;
        o[H_PITCH] = lerp(o[H_PITCH], -12, open);
        // Solange die Beine in der Luft ihre eigene Haltung haben: Schritt so legen, dass er genau zur Landung passt
        if (f > 0.4 && f < 0.6) this.phase = 100.99 - this.hz * (LEAP.down - t);
        if (before < LEAP.down && t >= LEAP.down) {
          this.touch = true;
          this.landT = 0;
          this.landK = 0.85;
        }
        break;
      }
      case 'magnet': {
        const k = smoothstep(0.04, 0.16, t);
        arm(R, lerp(20, 96, k), 6, 0, lerp(110, 6, k));
        arm(L, -34, 30, 0, 60, w * 0.7);
        o[C_YAW] += 16 * k * w;
        o[H_YAW] -= 12 * k * w;
        break;
      }
      case 'shield': {
        const open = smoothstep(0.24, 0.42, t);
        for (const s of [L, R]) arm(s, lerp(62, 26, open), lerp(-6, 74, open), lerp(62, 0, open), lerp(112, 26, open));
        o[PITCH] += lerp(10, -4, open) * w;
        o[C_PITCH] += lerp(10, -14, open) * w;
        o[H_PITCH] -= lerp(4, 0, open) * w;
        break;
      }
      case 'double': {
        const up = smoothstep(0.04, 0.16, t) * (1 - smoothstep(0.2, 0.32, t));
        for (const s of [L, R]) arm(s, lerp(18, 104, up), 20, 26, lerp(126, 96, up));
        o[C_PITCH] += lerp(9, -8, up) * w;
        o[Y] -= 0.03 * (1 - up) * w;
        break;
      }
      case 'boost': {
        // kurz in die Hocke, dann schießt der Körper nach vorn
        const load = smoothstep(0, 0.09, t) * (1 - smoothstep(0.12, 0.24, t));
        const go = smoothstep(0.14, 0.26, t) * (1 - u * u);
        o[Y] -= 0.13 * load;
        o[PITCH] += 16 * load + 15 * go;
        o[C_PITCH] += 10 * load - 4 * go;
        o[H_PITCH] -= 18 * load + 10 * go;
        for (const s of [L, R]) arm(s, lerp(40, -72, go), lerp(18, 24, go), 0, lerp(110, 12, go), w * Math.max(load, go));
        break;
      }
      case 'hammer': {
        // ausholen über den Kopf, dann mit Schwung nach vorn unten
        const up = smoothstep(0, 0.12, t);
        const hit = smoothstep(0.16, 0.28, t);
        arm(R, lerp(lerp(40, 172, up), 38, hit), lerp(14, 4, up), 8, lerp(lerp(90, 62, up), 16, hit));
        arm(L, lerp(-20, 26, hit), 26, 0, 70, w * 0.6);
        o[C_YAW] += (12 * up - 24 * hit) * w;
        o[C_PITCH] += (-10 * up + 24 * hit) * w;
        o[H_PITCH] -= 8 * hit * w;
        break;
      }
      case 'wave': {
        // Oberarm zur Seite, Unterarm nach oben gedreht: Die Hand winkt neben dem Kopf, nie vor dem Gesicht
        arm(R, 4, 92, -88, 58 + 24 * Math.sin(t * 13));
        o[R + CLAV] += 14 * w;
        o[C_ROLL] += 6 * w;
        o[H_ROLL] -= 7 * w;
        break;
      }
      case 'wrong': {
        const k = Math.sin(t * 17) * (1 - u);
        o[H_YAW] += 17 * k * w;
        o[H_PITCH] += 12 * w;
        o[C_PITCH] += 7 * w;
        for (const s of [L, R]) o[s + CLAV] += 7 * w;
        break;
      }
    }
  }

  private eyes(p: MotionInput, dt: number) {
    const e = this.gaze;
    this.blinkIn -= dt;
    this.blinkT += dt;
    if (this.blinkIn < 0) {
      this.blinkIn = 1.8 + Math.random() * 3.2;
      this.blinkT = 0;
    }
    const b = this.blinkT;
    let lid = b < 0.07 ? b / 0.07 : b < 0.1 ? 1 : b < 0.22 ? 1 - (b - 0.1) / 0.12 : 0;
    if (p.crashT >= 0) lid = Math.max(lid, p.crashT < 0.4 ? 0.85 : 0.35);
    e.lid = lid;
    this.gazeIn -= dt;
    if (this.gazeIn < 0) {
      this.gazeIn = 0.7 + Math.random() * 1.8;
      const wide = p.relaxed ? 0.16 : 0.08;
      e.tx = Math.random() < 0.55 ? 0 : (Math.random() - 0.5) * 2 * wide;
      e.ty = Math.random() < 0.55 ? 0 : (Math.random() - 0.5) * wide;
    }
    e.x = damp(e.x, e.tx + clamp(p.vx * 0.02, -0.25, 0.25), 24, dt);
    e.y = damp(e.y, e.ty, 24, dt);
  }

  // ---------------------------------------------------------------- Knochen setzen

  private solve(o: Float32Array, p: MotionInput, dt: number) {
    const rig = this.rig;
    const J = rig.joint;
    const B = rig.bones;
    const I = BONE_INDEX;
    const wq = this.wq;
    const wp = this.wp;
    const local = (i: number) => B[i].quaternion;
    // Hüfte
    const hips = I.hips;
    B[hips].position.set(o[X], J[hips].y + o[Y], o[Z]);
    yzx(local(hips), -o[PITCH], o[YAW], o[ROLL]);
    wq[hips].copy(local(hips));
    wp[hips].copy(B[hips].position);
    const link = (i: number, parent: number) => {
      wp[i].copy(J[i]).sub(J[parent]).applyQuaternion(wq[parent]).add(wp[parent]);
      wq[i].copy(wq[parent]).multiply(local(i));
    };
    yzx(local(I.spine), -o[S_PITCH], o[S_YAW], o[S_ROLL]);
    link(I.spine, hips);
    yzx(local(I.chest), -o[C_PITCH], o[C_YAW], o[C_ROLL]);
    link(I.chest, I.spine);
    yzx(local(I.neck), -o[N_PITCH], o[H_YAW] * 0.35, o[H_ROLL] * 0.35);
    link(I.neck, I.chest);
    yzx(local(I.head), -o[H_PITCH], o[H_YAW] * 0.65, o[H_ROLL] * 0.65);
    link(I.head, I.neck);

    const ground = -p.y;
    for (const s of [L, R] as const) {
      const n = s === R ? 'R' : 'L';
      const m = s === R ? 1 : -1;
      const i = (b: string) => I[b + n];
      // Arm
      const clav = i('clav');
      local(clav).setFromAxisAngle(AZ, m * o[s + CLAV] * RAD);
      link(clav, I.chest);
      const arm = i('arm');
      local(arm)
        .setFromAxisAngle(AZ, m * o[s + OUT] * RAD)
        .multiply(qa.setFromAxisAngle(AX, o[s + SH] * RAD))
        .multiply(qa.setFromAxisAngle(AY, m * o[s + TWIST] * RAD));
      const fore = i('fore');
      local(fore).setFromAxisAngle(AX, clamp(o[s + ELBOW], 2, 145) * RAD);
      local(i('hand')).setFromAxisAngle(AX, o[s + WRIST] * RAD);
      local(i('armH')).slerpQuaternions(ident, qb.copy(local(arm)).multiply(rig.half['armH' + n]), 0.5);
      local(i('foreH')).slerpQuaternions(ident, qb.copy(local(fore)).multiply(rig.half['foreH' + n]), 0.5);
      // Lage der Hand
      va.copy(J[arm]).sub(J[clav]).applyQuaternion(wq[clav]).add(wp[clav]);
      qb.copy(wq[clav]).multiply(local(arm));
      const la = J[fore].distanceTo(J[arm]);
      va.add(vb.set(0, -la, 0).applyQuaternion(qb));
      qb.multiply(local(fore));
      va.add(vb.set(0, -J[i('hand')].distanceTo(J[fore]) - 0.06, 0).applyQuaternion(qb));
      this.points[s === R ? 3 : 2].copy(va);

      // Bein: vorwärts rechnen, dann den Fuß auf den Boden setzen
      const leg = i('leg');
      const shin = i('shin');
      const foot = i('foot');
      const toe = i('toe');
      yzx(local(leg), o[s + HIP], -m * o[s + TURN], m * o[s + ABD]);
      let knee = clamp(o[s + KNEE], 3, 142) * RAD;
      const hip = wp[leg].copy(J[leg]).sub(J[hips]).applyQuaternion(wq[hips]).add(wp[hips]);
      const ql = wq[leg].copy(wq[hips]).multiply(local(leg));
      const qs = wq[shin].copy(ql).multiply(qa.setFromAxisAngle(AX, -knee));
      const ankle = va.set(0, -rig.thigh, 0).applyQuaternion(ql).add(hip);
      ankle.add(vb.set(0, -rig.shin, 0).applyQuaternion(qs));
      const qf = wq[foot].copy(qs).multiply(qa.setFromAxisAngle(AX, o[s + ANKLE] * RAD));
      local(toe).setFromAxisAngle(AX, clamp(o[s + TOE], -10, 50) * RAD);
      const h = J[foot].y;
      const zt = J[toe].z - J[foot].z;
      const heel = ankle.y + vb.set(0, -h, 0.062).applyQuaternion(qf).y;
      const ball = ankle.y + vb.set(0, -h, zt).applyQuaternion(qf).y;
      vb.set(0, J[toe].y - h, zt).applyQuaternion(qf);
      const tip = ankle.y + vb.y + vc.set(0, -J[toe].y, -0.045).applyQuaternion(qb.copy(qf).multiply(local(toe))).y;
      const lift = ground - Math.min(heel, ball, tip);
      let move = lift > 0 ? lift : Math.max(lift, -0.16) * clamp(o[s + PLANT], 0, 1);
      // Der Boden drückt sofort, aber beim Absprung streckt sich das Bein, statt in einem Bild lang zu werden
      const k = s === R ? 1 : 0;
      move = this.press[k] = Math.max(move, this.press[k] - 2.4 * dt);
      if (Math.abs(move) > 0.0005) {
        ankle.y += move;
        vb.copy(ankle).sub(hip);
        const a = rig.thigh;
        const c = rig.shin;
        const d = clamp(vb.length(), Math.abs(a - c) + 0.02, (a + c) * 0.998);
        knee = Math.PI - Math.acos(clamp((a * a + c * c - d * d) / (2 * a * c), -1, 1));
        // Richtung Hüfte → Knöchel bei diesem Kniewinkel, dann auf das Ziel drehen
        vc.set(0, -a - c * Math.cos(knee), c * Math.sin(knee)).normalize().applyQuaternion(ql);
        qc.setFromUnitVectors(vc, vb.normalize());
        ql.premultiply(qc);
        qs.copy(ql).multiply(qa.setFromAxisAngle(AX, -knee));
        local(leg).copy(wq[hips]).invert().multiply(ql);
      }
      local(shin).setFromAxisAngle(AX, -knee);
      local(foot).copy(qs).invert().multiply(qf);
      local(i('legH')).slerpQuaternions(ident, qb.copy(local(leg)).multiply(rig.half['legH' + n]), 0.5);
      local(i('shinH')).slerpQuaternions(ident, qb.copy(local(shin)).multiply(rig.half['shinH' + n]), 0.5);
      this.points[s === R ? 1 : 0].copy(ankle).add(vb.set(0, -h * 0.5, 0.03).applyQuaternion(qf));
    }
    this.points[4].copy(wp[I.head]).add(va.set(0, 0.18, 0).applyQuaternion(wq[I.head]));
  }

  /** Rucksack, Kapuze, Zopf, Schweif: gefederte Pendel. */
  private swing(p: MotionInput, dt: number) {
    const J = this.rig.joint;
    const wind = (p.relaxed ? 2.5 : p.speed) * p.moving;
    for (const d of this.dangle) {
      const q = this.wq[d.parent];
      const at = this.wp[d.bone].copy(J[d.bone]).sub(J[d.parent]).applyQuaternion(q).add(this.wp[d.parent]);
      const rest = va.copy(d.rest).applyQuaternion(q);
      // Aufhängung im Raum: Höhe und Seite der Figur zählen mit, damit Sprünge und Spurwechsel ziehen
      const ax = at.x + p.x * SWAY * d.len;
      const ay = at.y + p.y * SWAY * d.len;
      if (!d.ready) {
        d.from.set(ax, ay, at.z);
        d.tip.copy(d.from).addScaledVector(rest, d.len);
        d.vel.set(0, 0, 0);
        d.dir.copy(d.rest);
        d.ready = true;
      }
      const start = vf.copy(d.tip);
      const n = Math.ceil(dt * 120 - 1e-6);
      const s = dt / n;
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const hx = d.from.x + (ax - d.from.x) * k;
        const hy = d.from.y + (ay - d.from.y) * k;
        const hz = d.from.z + (at.z - d.from.z) * k;
        const old = vc.copy(d.tip);
        d.vel.x += ((hx + rest.x * d.len - d.tip.x) * d.stiff - d.vel.x * d.damp) * s;
        d.vel.y += ((hy + rest.y * d.len - d.tip.y) * d.stiff - d.vel.y * d.damp - 9.8 * d.gain) * s;
        d.vel.z += ((hz + rest.z * d.len - d.tip.z) * d.stiff - d.vel.z * d.damp + wind * d.gain * 0.9 * (1 + 0.35 * Math.sin(this.time * 17 + d.bone))) * s;
        d.tip.addScaledVector(d.vel, s);
        // Die Spitze bleibt an ihrer Schnur und innerhalb der größten Auslenkung. Ohne das wäre sie nach einem
        // Spurwechsel weit weg und klappte beim Zurückschwingen in einem Bild von einer Seite auf die andere.
        cone(vb.set(d.tip.x - hx, d.tip.y - hy, d.tip.z - hz), rest, d.max);
        d.tip.set(hx + vb.x * d.len, hy + vb.y * d.len, hz + vb.z * d.len);
        d.vel.copy(d.tip).sub(old).divideScalar(s);
      }
      d.from.set(ax, ay, at.z);
      // gegenüber dem Körper nie schneller als erlaubt
      qc.copy(q).invert();
      cone(vb.copy(d.tip).sub(d.from), rest, d.max);
      vb.applyQuaternion(qc);
      const angle = Math.acos(clamp(vb.dot(d.dir), -1, 1));
      const most = WHIP * dt;
      if (angle > most) {
        vb.multiplyScalar(Math.sin(most) / Math.sin(angle)).addScaledVector(d.dir, Math.sin(angle - most) / Math.sin(angle)).normalize();
        d.tip.copy(vb).applyQuaternion(q).multiplyScalar(d.len).add(d.from);
        if (dt > 0) d.vel.copy(d.tip).sub(start).divideScalar(dt);
      }
      d.dir.copy(vb);
      const own = this.rig.bones[d.bone].quaternion.setFromUnitVectors(d.rest, vb);
      this.wq[d.bone].copy(q).multiply(own);
    }
  }
}
