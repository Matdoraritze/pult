// Große Serien: 10, 20, 30 richtige Antworten in Folge. Die Zeitlupe kommt aus der Spiellogik; hier entsteht, was man
// dabei sieht – goldene Zahl über der Figur, Lichtkranz, Feuerwerk, farbiger Bildrand. Dazu das „×2“ des
// Münz-Multiplikators.
import { Group, Vector3, type PerspectiveCamera, type Vector4 } from 'three';
import { SLOWMO, type StreakMoment } from '../config';
import { clamp, smoothstep } from '../util';
import type { Fx } from './fx';
import type { Halos } from './halos';
import { buildDigits } from './models/digits';
import { BigNumber, type NumberStyle } from './ziffern';

const STYLE: Record<1 | 2 | 3, NumberStyle & { edge: [number, number, number] }> = {
  1: { rim: 0x6b2a0c, ray: [1.0, 0.62, 0.2], edge: [0.55, 0.24, 0.03] },
  2: { rim: 0x0f4590, ray: [0.4, 0.85, 1.3], edge: [0.03, 0.22, 0.6] },
  3: { rim: 0x8e1450, ray: [1.05, 0.38, 0.75], edge: [0.5, 0.05, 0.28] },
};
const DOUBLE: NumberStyle = { rim: 0x6b2a0c, ray: [1.0, 0.65, 0.22] };
const tmp = new Vector3();
/** So lange braucht die Zahl zum Verschwinden (Sekunden) */
const LEAVE = 0.62;

export interface MomentFrame {
  /** echte Zeit seit dem letzten Bild (0 in der Pause) */
  dt: number;
  x: number;
  /** Höhe der Figur samt Freudensprung */
  y: number;
  z: number;
  cam: PerspectiveCamera;
  /** Lage der Szene, in der die Zahl steht (Kamera rechnet in der Welt) */
  root: number;
  /** Feuerwerk möglich? (nicht im Tunnel) */
  sky: boolean;
  /** 0 = heller Tag, 1 = Nacht */
  night: number;
  /** So viel vom oberen Bildrand (Anteil der Höhe) verdeckt die Anzeige – die Zahl bleibt darunter. */
  clear: number;
}

export class MomentShow {
  readonly group = new Group();
  private big: BigNumber;
  private twice: BigNumber;
  private stage: 1 | 2 | 3 = 1;
  private t = -1;
  private end = 0;
  private gone = false;
  private shells: { t: number; x: number; y: number; z: number; hue: number }[] = [];
  private twiceDust = false;

  constructor(
    private fx: Fx,
    private halos: Halos,
  ) {
    const d = buildDigits();
    this.big = new BigNumber(d, 3);
    this.twice = new BigNumber(d, 2);
    this.group.add(this.big.group, this.twice.group);
  }

  get running() {
    return this.t >= 0;
  }

  /** Feuerwerk zündet. side: −1 links … 1 rechts */
  onBurst?: (side: number) => void;

  start(m: StreakMoment) {
    this.stage = m.stage;
    this.t = 0;
    this.gone = false;
    // steht, solange die Zeit langsam läuft, und fliegt mit dem Anlaufen davon
    const hold = SLOWMO.delay + SLOWMO.ease + m.hold - 0.3;
    this.end = 0.55 + hold;
    this.big.show(String(m.streak), STYLE[m.stage], hold, LEAVE);
    this.shells = [];
    const n = [0, 4, 9][m.stage - 1];
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      this.shells.push({ t: 0.3 + i * (m.stage === 3 ? 0.21 : 0.27) + Math.random() * 0.06, x: side * (4 + Math.random() * 13), y: 13 + Math.random() * 9, z: -34 - Math.random() * 22, hue: m.stage === 3 ? i : i % 2 ? 1 : 0 });
    }
  }

  /** „×2“ springt aus der Figur, wenn der Münz-Multiplikator beginnt. */
  double() {
    this.twiceDust = false;
    this.twice.show('×2', DOUBLE, 0.55, 0.5);
  }

  /** Sturz oder neuer Lauf: sofort weg damit. */
  stop() {
    this.t = -1;
    this.shells = [];
    this.big.stop();
    this.twice.stop();
  }

  /** @param edge farbiger Bildrand (rgb, Stärke) – wird gesetzt, solange der Moment läuft */
  update(p: MomentFrame, edge: Vector4) {
    const { cam } = p;
    const dx = cam.position.x - p.x;
    const dz = cam.position.z - (p.root + p.z);
    const dist = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, Math.max(0.1, dz));
    const room = 2 * dist * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 0.74;
    if (this.twice.running) {
      this.twice.update(p.dt, p.x, p.y + 2.45, p.z - 0.2, 0.95, room, yaw * 0.8);
      this.halos.add(p.x, p.y + 2.45, p.z - 0.5, 1.5, 0.5, 0.3, 0.06);
      if (!this.twice.running && !this.twiceDust) {
        this.twiceDust = true;
        this.fx.dissolve(p.x, p.y + 2.9, p.z - 1.6, 0.9, 1);
      }
    }
    if (this.t < 0) return;
    this.t += p.dt;
    const t = this.t;
    const k = smoothstep(0, 0.35, t) * (1 - smoothstep(this.end, this.end + 0.6, t));
    const st = STYLE[this.stage];
    const wide = this.stage === 3 ? 1.35 : 1.2;
    let y = Math.max(2.85, p.y * 0.55 + 2.72);
    // zur Bildmitte gerückt: Beim Zurückfahren der Kamera bleibt die Zahl ganz im Bild
    const x = p.x + dx * 0.12;
    let size = wide;
    if (p.clear > 0) {
      // Karte und Bonuszeile stehen oben: Zahl so weit schrumpfen und absenken, dass sie darunter ganz frei steht
      const at = (h: number) => (1 - tmp.set(x, h, p.root + p.z - 0.35).project(cam).y) / 2;
      const low = y - wide * 0.55;
      const a = at(low);
      const b = at(y + wide * 0.55);
      const free = (a - p.clear) / Math.max(0.01, a - b);
      size = wide * clamp(free, 0.68, 1);
      y = low + size * 0.55 - Math.max(0, 0.68 - free) * wide * 1.1;
    }
    this.big.update(p.dt, x, y, p.z - 0.35, size, room, yaw * 0.85);
    if (k > 0.01) {
      const r = st.ray;
      this.halos.add(x, y, p.z - 0.9, 2.4, r[0] * 0.4 * k, r[1] * 0.4 * k, r[2] * 0.4 * k);
    }
    edge.set(...st.edge, k * (0.3 + this.stage * 0.06));
    if (!this.gone && t > this.end + 0.22) {
      this.gone = true;
      this.fx.dissolve(p.x, y + 0.3, p.z - 1, 1.5, this.stage);
    }
    for (const s of this.shells) {
      if (s.t > t || !p.sky) continue;
      this.fx.firework(p.x * 0.3 + s.x, s.y, p.z + s.z, s.hue, p.night);
      this.onBurst?.(s.x / 17);
    }
    this.shells = this.shells.filter((s) => s.t > t);
    if (t > this.end + 1.4 && !this.shells.length) this.t = -1;
  }
}
