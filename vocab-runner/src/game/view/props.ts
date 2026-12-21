// Hindernisse (Schranke, Balken, Bahn) und Münzen als InstancedMesh: ein Draw Call pro Art, egal wie viele.
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LANE_X, VIEW_AHEAD } from '../config';
import { nearEdge, SPEC, type Coin, type Obstacle } from '../track';
import { GeoBuilder, at, rotX } from './builder';
import { ACCENT, COIN, METAL, TRAM } from './palette';

const TRAM_CAR = SPEC.tram.len;

function barrierGeometry(): { lit: BufferGeometry; glow: BufferGeometry } {
  const b = new GeoBuilder();
  const g = new GeoBuilder();
  // Füße + Beine
  for (const x of [-0.85, 0.85]) {
    b.box(x, 0, -0.2, 0.16, 0.06, 0.8, METAL.darker);
    b.box(x, 0, -0.2, 0.08, 0.92, 0.08, METAL.dark, { ao: 0.8 });
  }
  // Tafel mit roten und weißen Feldern
  const n = 7;
  const w = 2.0 / n;
  for (let i = 0; i < n; i++) {
    const col = i % 2 === 0 ? ACCENT.red : 0xf4f2ee;
    b.box(-1 + w * (i + 0.5), 0.46, -0.2, w, 0.44, 0.07, col, { top: new Color(col).multiplyScalar(0.9) });
  }
  b.box(0, 0.42, -0.2, 2.04, 0.04, 0.09, METAL.dark);
  b.box(0, 0.9, -0.2, 2.04, 0.04, 0.09, METAL.dark);
  // Warnleuchten
  for (const x of [-0.85, 0.85]) {
    b.box(x, 0.94, -0.2, 0.14, 0.08, 0.14, METAL.darker);
    g.box(x, 1.02, -0.2, 0.11, 0.1, 0.11, 0xffb02e);
  }
  return { lit: b.build(), glow: g.build() };
}

function overheadGeometry(): { lit: BufferGeometry; glow: BufferGeometry } {
  const b = new GeoBuilder();
  const g = new GeoBuilder();
  for (const x of [-1.13, 1.13]) {
    b.box(x, 0, -0.25, 0.14, 2.75, 0.14, METAL.mid, { ao: 0.8, top: METAL.light });
    b.box(x, 0, -0.25, 0.34, 0.08, 0.34, METAL.darker);
  }
  // Balken mit Warnstreifen
  const n = 9;
  const w = 2.12 / n;
  for (let i = 0; i < n; i++) {
    const col = i % 2 === 0 ? ACCENT.yellow : 0x2b2f36;
    b.box(-1.06 + w * (i + 0.5), 1.28, -0.25, w, 0.52, 0.32, col, { top: new Color(col).multiplyScalar(0.92), ao: 0.88 });
  }
  b.box(0, 1.8, -0.25, 2.4, 0.08, 0.38, METAL.dark);
  b.box(0, 2.6, -0.25, 2.4, 0.12, 0.2, METAL.mid);
  // Hängeschild + Leuchten
  b.box(0, 1.92, -0.25, 1.1, 0.5, 0.06, 0x203043);
  g.quad(0, 2.17, -0.21, 0.42, 0, 0, 0, 0.11, 0, 0xffd35a);
  for (const x of [-0.7, 0.7]) g.box(x, 1.81, -0.25, 0.16, 0.06, 0.16, 0xff8a3a);
  return { lit: b.build(), glow: g.build() };
}

function tramGeometry(): { lit: BufferGeometry; glow: BufferGeometry } {
  const b = new GeoBuilder();
  const g = new GeoBuilder();
  const L = TRAM_CAR - 0.25;
  const zc = -L / 2;
  const W = 2.12;
  // Fahrwerk
  b.box(0, 0.05, zc, W - 0.4, 0.35, L - 0.6, TRAM.under);
  for (const zz of [-1.8, -(L - 1.8)]) {
    b.box(0, 0.0, zz, W - 0.25, 0.45, 2.2, 0x2a2d31);
    for (const x of [-0.72, 0.72]) for (const dz of [-0.6, 0.6]) b.geometry(new CylinderGeometry(0.32, 0.32, 0.16, 12).rotateZ(Math.PI / 2), at(x, 0.32, zz + dz), 0x1c1e21);
  }
  // Wagenkasten (abgerundet)
  const body = new RoundedBoxGeometry(W, 2.95, L, 3, 0.22);
  b.geometry(body, at(0, 0.4 + 1.475, zc), TRAM.body, { ao: 0.82, aoHeight: 0.9 });
  // Seitenfenster-Band und Zierstreifen
  for (const side of [-1, 1]) {
    const x = side * (W / 2 + 0.006);
    b.quad(x, 2.05, zc, 0, 0, -side * (L / 2 - 0.9), 0, 0.55, 0, TRAM.window, new Color(TRAM.window).multiplyScalar(0.8));
    for (let k = 1; k < 5; k++) b.quad(x + side * 0.004, 2.05, -(0.9 + (k * (L - 1.8)) / 5), 0, 0, -side * 0.07, 0, 0.56, 0, TRAM.body);
    b.quad(x, 1.15, zc, 0, 0, -side * (L / 2 - 0.25), 0, 0.09, 0, TRAM.stripe);
    // Türen
    for (const dz of [-2.6, -(L - 2.6)]) b.quad(x + side * 0.003, 1.45, dz, 0, 0, -side * 0.62, 0, 1.0, 0, new Color(TRAM.body).multiplyScalar(0.9));
  }
  // Front zur Kamera: große Scheibe, Zielanzeige, Scheinwerfer, Akzentstreifen
  const fz = 0.006;
  b.quad(0, 2.05, fz, W / 2 - 0.22, 0, 0, 0, 0.62, 0, TRAM.window, new Color(TRAM.window).multiplyScalar(0.75));
  b.quad(0, 1.15, fz + 0.001, W / 2 - 0.05, 0, 0, 0, 0.1, 0, TRAM.stripe);
  g.quad(0, 2.88, fz + 0.002, 0.62, 0, 0, 0, 0.11, 0, 0xffb347);
  for (const x of [-0.72, 0.72]) {
    g.quad(x, 0.88, fz + 0.002, 0.16, 0, 0, 0, 0.08, 0, TRAM.light);
  }
  // Dach: Stromabnehmer
  b.box(0, 3.35, -L * 0.45, 1.3, 0.22, 2.2, 0xbfc3c8, { ao: 0.9 });
  b.box(0, 3.57, -L * 0.45, 0.06, 0.06, 1.6, METAL.dark, { m: rotX(0.5) });
  b.box(0, 3.95, -L * 0.45 - 0.35, 1.0, 0.05, 0.08, METAL.dark);
  // Heck (falls sichtbar)
  for (const x of [-0.75, 0.75]) g.quad(x, 1.0, -L - 0.006, -0.12, 0, 0, 0, 0.07, 0, TRAM.tail);
  return { lit: b.build(), glow: g.build() };
}

function coinGeometry(): BufferGeometry {
  const b = new GeoBuilder();
  const disc = new CylinderGeometry(0.34, 0.34, 0.075, 22).rotateX(Math.PI / 2);
  b.geometry(disc, new Matrix4(), COIN.rim);
  const face = new CylinderGeometry(0.27, 0.27, 0.095, 22).rotateX(Math.PI / 2);
  b.geometry(face, new Matrix4(), COIN.face);
  const mark = new CylinderGeometry(0.1, 0.1, 0.11, 6).rotateX(Math.PI / 2);
  b.geometry(mark, new Matrix4(), COIN.inner);
  return b.build();
}

class Pool {
  readonly mesh: InstancedMesh;
  readonly glow: InstancedMesh | null;
  private used = 0;
  constructor(lit: BufferGeometry, glow: BufferGeometry | null, litMat: MeshLambertMaterial, glowMat: MeshBasicMaterial, readonly capacity: number) {
    this.mesh = new InstancedMesh(lit, litMat, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.glow = glow ? new InstancedMesh(glow, glowMat, capacity) : null;
    if (this.glow) {
      this.glow.instanceMatrix.setUsage(DynamicDrawUsage);
      this.glow.frustumCulled = false;
      this.glow.count = 0;
    }
  }
  begin() {
    this.used = 0;
  }
  add(m: Matrix4) {
    if (this.used >= this.capacity) return;
    this.mesh.setMatrixAt(this.used, m);
    this.glow?.setMatrixAt(this.used, m);
    this.used++;
  }
  end() {
    for (const m of [this.mesh, this.glow]) {
      if (!m) continue;
      m.count = this.used;
      m.visible = this.used > 0; // leere Sammlungen gar nicht erst zum Zeichnen anmelden
      m.instanceMatrix.needsUpdate = true;
    }
  }
}

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3();
const UP = new Vector3(0, 1, 0);

export interface Popping {
  x: number;
  y: number;
  z: number;
  t: number;
  /** Vom Magneten herangezogen: fliegt zur Figur statt nach oben. */
  magnet: boolean;
}

const POP_TIME = 0.28;
const MAGNET_TIME = 0.24;

/** Alle Hindernisse, Münzen und Kontaktschatten. */
export class Props {
  readonly group = new Object3D();
  private barrier: Pool;
  private overhead: Pool;
  private tram: Pool;
  private coins: InstancedMesh;
  private shadows: InstancedMesh;
  private pops: Popping[] = [];
  private spin = 0;

  constructor(litMat: MeshLambertMaterial, glowMat: MeshBasicMaterial, blob: Texture) {
    const b = barrierGeometry();
    const o = overheadGeometry();
    const t = tramGeometry();
    this.barrier = new Pool(b.lit, b.glow, litMat, glowMat, 24);
    this.overhead = new Pool(o.lit, o.glow, litMat, glowMat, 20);
    this.tram = new Pool(t.lit, t.glow, litMat, glowMat, 24);
    this.coins = new InstancedMesh(coinGeometry(), new MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x8a6a2a, emissive: 0x3a2600 }), 260);
    this.coins.instanceMatrix.setUsage(DynamicDrawUsage);
    this.coins.frustumCulled = false;
    this.coins.count = 0;
    const shadowGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shadows = new InstancedMesh(shadowGeo, new MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, color: 0x2a221c, opacity: 0.8 }), 64);
    this.shadows.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    this.shadows.renderOrder = 1;
    for (const p of [this.barrier, this.overhead, this.tram]) {
      this.group.add(p.mesh);
      if (p.glow) this.group.add(p.glow);
    }
    this.group.add(this.coins, this.shadows);
  }

  /** Münze eingesammelt: kurz hochfliegen und verschwinden (Magnet: zur Figur fliegen). */
  pop(c: Coin, playerX: number, magnet = false) {
    if (magnet) this.pops.push({ x: LANE_X[c.lane], y: c.y, z: -c.s, t: 0, magnet: true });
    else this.pops.push({ x: LANE_X[c.lane] * 0.6 + playerX * 0.4, y: c.y, z: -c.s, t: 0, magnet: false });
  }

  /**
   * @param player  aktuelle Position der Figur (Ziel herangezogener Münzen)
   */
  update(dt: number, playerS: number, obstacles: Obstacle[], coins: Coin[], hidden: Set<number>, player = { x: 0, y: 0 }) {
    this.spin += dt * 3.2;
    for (const p of [this.barrier, this.overhead, this.tram]) p.begin();
    let sh = 0;
    const addShadow = (x: number, z: number, w: number, d: number, a = 1) => {
      if (sh >= 64) return;
      tmpM.compose(tmpP.set(x, 0.025, z), tmpQ.identity(), tmpS.set(w, 1, d * a));
      this.shadows.setMatrixAt(sh++, tmpM);
    };
    const max = playerS + VIEW_AHEAD;
    for (const o of obstacles) {
      if (hidden.has(o.id)) continue;
      const s = nearEdge(o, playerS);
      if (s > max || s + o.len < playerS - 30) continue;
      const x = LANE_X[o.lane];
      if (o.kind === 'tram') {
        const cars = Math.max(1, Math.round(o.len / TRAM_CAR));
        for (let k = 0; k < cars; k++) {
          tmpM.makeTranslation(x, 0, -(s + k * TRAM_CAR));
          this.tram.add(tmpM);
        }
        addShadow(x, -(s + o.len / 2), 2.9, o.len + 1.2);
      } else {
        tmpM.makeTranslation(x, 0, -s);
        if (o.kind === 'barrier') {
          this.barrier.add(tmpM);
          addShadow(x, -s - 0.2, 2.6, 1.3);
        } else {
          this.overhead.add(tmpM);
          addShadow(x, -s - 0.25, 2.9, 1.0);
        }
      }
    }
    for (const p of [this.barrier, this.overhead, this.tram]) p.end();
    this.shadows.count = sh;
    this.shadows.visible = sh > 0;
    this.shadows.instanceMatrix.needsUpdate = true;

    // Münzen
    let n = 0;
    tmpQ.setFromAxisAngle(UP, this.spin);
    for (const c of coins) {
      if (c.taken || c.s > max || c.s < playerS - 15) continue;
      if (n >= 250) break;
      const bob = Math.sin(this.spin * 0.9 + c.s * 0.5) * 0.06;
      tmpM.compose(tmpP.set(LANE_X[c.lane], c.y + bob, -c.s), tmpQ, tmpS.set(1, 1, 1));
      this.coins.setMatrixAt(n++, tmpM);
    }
    // eingesammelte Münzen: hoch, größer, weg – vom Magneten gezogene fliegen im Bogen zur Figur
    this.pops = this.pops.filter((p) => (p.t += dt) < (p.magnet ? MAGNET_TIME : POP_TIME));
    for (const p of this.pops) {
      if (n >= 260) break;
      tmpQ.setFromAxisAngle(UP, this.spin * 4);
      if (p.magnet) {
        const k = p.t / MAGNET_TIME;
        const e = k * k * (3 - 2 * k);
        const sc = 1 - 0.55 * k * k;
        tmpP.set(p.x + (player.x - p.x) * e, p.y + (player.y + 1.0 - p.y) * e + Math.sin(k * Math.PI) * 0.5, p.z + (-playerS - p.z) * e);
        tmpM.compose(tmpP, tmpQ, tmpS.set(sc, sc, sc));
      } else {
        const k = p.t / POP_TIME;
        const sc = (1 + k * 0.6) * (1 - k * k);
        tmpM.compose(tmpP.set(p.x, p.y + k * 1.4, p.z - k * 2), tmpQ, tmpS.set(sc, sc, sc));
      }
      this.coins.setMatrixAt(n++, tmpM);
    }
    this.coins.count = n;
    this.coins.visible = n > 0;
    this.coins.instanceMatrix.needsUpdate = true;
  }
}
