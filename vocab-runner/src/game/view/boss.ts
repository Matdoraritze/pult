// Der Wächter: schwebt vor der Figur her, weicht vor Toren nach oben aus (die Antworten bleiben frei), steckt Treffer
// ein und schlägt zurück. Lichtkugeln tragen die richtige Antwort vom Tor zu ihm – und seine Wut zur Figur.
import { Group, Mesh, Vector3, type BufferGeometry } from 'three';
import type { WorldId } from '../../modi/welten';
import { clamp, damp, smoothstep } from '../util';
import type { Fx } from './fx';
import type { Halos } from './halos';
import { GUARDIAN, buildFist, buildGuardian } from './models/waechter';
import { CAST_MOVING } from './shadows';
import { solidMaterial } from './shading';
import { Kit } from './world/kit';

/** Flugzeit einer Lichtkugel (s) – auf den Klang abgestimmt */
export const ORB = 0.34;
const DIST = 25;
const V = new Vector3();

type Phase = 'off' | 'in' | 'on' | 'down';
interface Orb {
  t: number;
  from: Vector3;
  /** true = zur Figur */
  back: boolean;
  crit: boolean;
}

export interface BossFrame {
  dt: number;
  /** Figur */
  x: number;
  y: number;
  P: number;
  /** Ein Tor mit gestellter Frage steht vor der Figur */
  gate: boolean;
  /** Blick auf die Tafeln in der Überlegungsphase 0–1 */
  think: number;
  /** Lebenskraft 0–1 */
  health: number;
}

export class BossShow {
  readonly group = new Group();
  private world: WorldId;
  private head: Mesh;
  private fists: [Mesh, Mesh];
  private phase: Phase = 'off';
  private t = 0;
  private time = 0;
  private y = 22;
  private x = 0;
  private lift = 0;
  /** Nachwirkung von Treffern: Rückstoß und Aufleuchten */
  private recoil = 0;
  private flash = 0;
  private punch = 9;
  private orbs: Orb[] = [];
  private spin = 0;
  private pos = new Vector3();

  constructor(
    private halos: Halos,
    private fx: Fx,
    world: WorldId = 'stadt',
  ) {
    this.world = world;
    const mat = solidMaterial();
    const mesh = (g: BufferGeometry) => {
      const m = new Mesh(g, mat);
      m.layers.enable(CAST_MOVING);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    const [h, l, r] = this.build();
    this.head = mesh(h);
    this.fists = [mesh(l), mesh(r)];
    this.group.visible = false;
  }

  private build(): BufferGeometry[] {
    const make = (f: (k: Kit) => void) => {
      const k = new Kit(9, false);
      f(k);
      return k.g.build();
    };
    return [make((k) => buildGuardian(k, this.world)), make((k) => buildFist(k, this.world, -1)), make((k) => buildFist(k, this.world, 1))];
  }

  setWorld(world: WorldId) {
    if (world === this.world) return;
    this.world = world;
    const all = [this.head, ...this.fists];
    this.build().forEach((g, i) => {
      all[i].geometry.dispose();
      all[i].geometry = g;
    });
  }

  get active() {
    return this.phase !== 'off';
  }

  start() {
    this.phase = 'in';
    this.t = 0;
    this.y = 24;
    this.x = 0;
    this.orbs.length = 0;
    this.recoil = this.flash = this.lift = this.spin = 0;
    this.punch = 9;
  }

  stop() {
    this.phase = 'off';
    this.group.visible = false;
    this.orbs.length = 0;
  }

  /** Richtige Antwort: Lichtkugel vom Tor (Spur x) zum Wächter */
  hit(x: number, z: number, crit: boolean) {
    this.orbs.push({ t: 0, from: new Vector3(x, 2.2, z), back: false, crit });
  }

  /** Falsche Antwort: Er schlägt zu. */
  strike() {
    this.punch = 0;
    this.orbs.push({ t: -0.12, from: this.pos.clone(), back: true, crit: false });
  }

  down() {
    if (this.phase === 'off') return;
    this.phase = 'down';
    this.t = 0;
  }

  update(f: BossFrame) {
    if (this.phase === 'off') return;
    const { dt } = f;
    this.t += dt;
    this.time += dt;
    const t = this.time;
    this.group.visible = true;
    this.recoil = damp(this.recoil, 0, 4.5, dt);
    this.flash = damp(this.flash, 0, 6, dt);
    this.punch += dt;
    // vor Toren steigt er über die Tafeln
    this.lift = damp(this.lift, f.gate ? 1 : 0, 2.2, dt);
    const hurt = 1 - f.health;
    const goalY = 7.6 + 3.6 * this.lift + 3.2 * f.think + Math.sin(t * 1.7) * 0.35;
    this.y = this.phase === 'in' ? damp(this.y, goalY, 2.4, dt) : damp(this.y, goalY, 4, dt);
    if (this.phase === 'in' && this.t > 2.2) this.phase = 'on';
    // je schwächer, desto unruhiger
    this.x = damp(this.x, Math.sin(t * (0.55 + hurt * 0.5)) * (2.2 + hurt * 1.4) - f.x * 0.25, 2, dt);
    let scale = 1;
    let roll = Math.sin(t * 0.9) * 0.05 + Math.sin(t * 31) * 0.05 * this.recoil;
    let y = this.y;
    const z = -(f.P + DIST + this.recoil * 5);
    if (this.phase === 'down') {
      // kippt, trudelt und zerspringt
      const k = clamp(this.t / 1.35, 0, 1);
      this.spin += dt * (2 + 9 * k);
      y += 1.6 * Math.sin(Math.min(1, k * 1.6) * Math.PI) - 5.5 * k * k;
      roll += this.spin * 0.5;
      scale = 1 - 0.35 * k;
      if (Math.random() < 0.5) this.fx.puff(this.x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 3, z);
      if (k >= 1) {
        this.fx.blast(this.x, y, z, this.world === 'tempel' ? [0.5, 2.6, 2.3] : [3, 1.7, 0.5], true);
        this.fx.firework(this.x, y + 1, z, 0, 1);
        this.stop();
        return;
      }
    }
    this.pos.set(this.x, y, z);
    const h = this.head;
    h.position.copy(this.pos);
    h.scale.setScalar(scale);
    // schaut die Figur an
    h.rotation.set(0.16 + 0.05 * Math.sin(t * 1.3) - 0.45 * this.recoil, Math.atan2(f.x - this.x, DIST) * 0.9 + Math.sin(t * 0.8) * 0.06, roll);
    const g = GUARDIAN[this.world];
    this.fists.forEach((m, i) => {
      const s = i ? 1 : -1;
      // Ausholen und Zuschlagen: erst zurück, dann weit nach vorn
      const p = this.punch - i * 0.09;
      const reach = p < 0.12 ? -smoothstep(0, 0.12, p) * 1.2 : p < 0.7 ? -1.2 + 9 * smoothstep(0.12, 0.26, p) - 7.8 * smoothstep(0.3, 0.7, p) : 0;
      const away = this.phase === 'down' ? this.t * 3 : 0;
      m.position.set(this.x + s * (g.fist + away + 0.2 * Math.sin(t * 1.4 + i)), y - 1.3 + 0.35 * Math.sin(t * 1.9 + i * 1.7) - away * 1.4 - Math.max(0, reach) * 0.35, z + 0.8 + reach);
      m.rotation.set(0.1 * Math.sin(t * 1.2 + i), -s * 0.12, s * 0.1 * Math.sin(t * 1.5) + (this.phase === 'down' ? s * this.spin : 0));
      m.scale.setScalar(scale);
    });
    // Augen
    const e = 0.75 + 0.25 * Math.sin(t * 3.1) + this.flash * 1.6;
    for (const [ex, ey, ez] of g.eyes) {
      V.set(ex, ey, ez).multiplyScalar(scale).applyEuler(h.rotation).add(this.pos);
      this.halos.add(V.x, V.y, V.z, g.size * (0.9 + 0.5 * this.flash), g.color[0] * e, g.color[1] * e, g.color[2] * e);
    }
    if (this.flash > 0.02) this.halos.add(this.x, y, z + 1.6, 4.4, 1.6 * this.flash, 1.3 * this.flash, 0.9 * this.flash);
    // Rauch bei schwerem Schaden
    if (hurt > 0.45 && Math.random() < dt * 7 * hurt) this.fx.puff(this.x + (Math.random() - 0.5) * 1.6, y + 1.4, z);
    this.fly(dt, f, z);
  }

  private fly(dt: number, f: BossFrame, z: number) {
    this.orbs = this.orbs.filter((o) => {
      o.t += dt;
      if (o.t < 0) return true;
      const k = clamp(o.t / ORB, 0, 1);
      const to = o.back ? V.set(f.x, f.y + 1.1, -f.P) : V.set(this.x, this.pos.y, z + 1.4);
      const c = o.back ? ([1.9, 0.35, 0.2] as const) : this.world === 'tempel' ? ([0.5, 1.9, 1.5] as const) : ([1.9, 1.3, 0.45] as const);
      for (let i = 0; i < 6; i++) {
        const q = Math.max(0, k - i * 0.07);
        const e = q * q * (3 - 2 * q);
        const w = (1 - i / 7) * (o.crit ? 1.4 : 1);
        this.halos.add(o.from.x + (to.x - o.from.x) * e, o.from.y + (to.y - o.from.y) * e + Math.sin(q * Math.PI) * (o.back ? 0.6 : 2.2), o.from.z + (to.z - o.from.z) * e, (i ? 0.9 : 1.5) * w, c[0] * w, c[1] * w, c[2] * w, i ? 0 : 1);
      }
      if (k < 1) return true;
      if (o.back) this.fx.blast(to.x, to.y, to.z - 0.4, [2.6, 0.5, 0.3], false);
      else {
        this.recoil = o.crit ? 1 : 0.65;
        this.flash = 1;
        this.fx.blast(to.x, to.y, to.z, [c[0] * 1.5, c[1] * 1.5, c[2] * 1.5], o.crit);
      }
      return false;
    });
  }
}
