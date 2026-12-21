// Die Spielfigur: eine einzige SkinnedMesh (1 Draw Call) aus einfachen, runden Formen, prozedural animiert.
// Läuft in −z-Richtung; die Kamera sieht meist den Rücken (Kapuzenpulli, Rucksack, Turnschuhe).
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Matrix4,
  MeshLambertMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, smoothstep } from '../util';
import { GeoBuilder, at } from './builder';
import { PLAYER_COLORS as C } from './palette';

const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'] as const;
type BoneName = (typeof BONES)[number];

// Gelenkpositionen in der Grundhaltung (Modellraum, Füße bei y = 0)
const J = {
  hips: new Vector3(0, 0.9, 0),
  spine: new Vector3(0, 0.98, 0),
  chest: new Vector3(0, 1.18, 0),
  neck: new Vector3(0, 1.41, 0),
  head: new Vector3(0, 1.47, 0),
  armL: new Vector3(-0.235, 1.35, 0),
  foreL: new Vector3(-0.25, 1.08, 0),
  armR: new Vector3(0.235, 1.35, 0),
  foreR: new Vector3(0.25, 1.08, 0),
  thighL: new Vector3(-0.1, 0.88, 0),
  shinL: new Vector3(-0.1, 0.48, 0),
  footL: new Vector3(-0.1, 0.09, 0),
  thighR: new Vector3(0.1, 0.88, 0),
  shinR: new Vector3(0.1, 0.48, 0),
  footR: new Vector3(0.1, 0.09, 0),
};

const PARENT: Record<BoneName, BoneName | null> = {
  root: null,
  hips: 'root',
  spine: 'hips',
  chest: 'spine',
  neck: 'chest',
  head: 'neck',
  armL: 'chest',
  foreL: 'armL',
  armR: 'chest',
  foreR: 'armR',
  thighL: 'hips',
  shinL: 'thighL',
  footL: 'shinL',
  thighR: 'hips',
  shinR: 'thighR',
  footR: 'shinR',
};

function capsule(r: number, len: number) {
  return new CapsuleGeometry(r, len, 3, 10, 1);
}
const roundBox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);
const sphere = (r: number, ws = 14, hs = 10) => new SphereGeometry(r, ws, hs);

function buildParts(): Map<BoneName, GeoBuilder> {
  const parts = new Map<BoneName, GeoBuilder>();
  const b = (n: BoneName) => {
    if (!parts.has(n)) parts.set(n, new GeoBuilder());
    return parts.get(n)!;
  };
  const m = (x: number, y: number, z: number, r?: Matrix4) => at(x, y, z, r);

  // Becken + Hose
  b('hips').geometry(roundBox(0.33, 0.2, 0.21, 0.07), m(0, 0.88, 0), C.pants);
  // Unterer Rumpf (Pulli)
  b('spine').geometry(roundBox(0.37, 0.26, 0.23, 0.09), m(0, 1.04, 0), C.hoodieDark);
  b('spine').geometry(roundBox(0.24, 0.1, 0.05, 0.03), m(0, 1.02, -0.11), C.hoodieDark); // Bauchtasche
  // Oberkörper
  const ch = b('chest');
  ch.geometry(roundBox(0.42, 0.3, 0.25, 0.1), m(0, 1.27, 0), C.hoodie);
  ch.geometry(sphere(0.13, 12, 8), new Matrix4().makeTranslation(0, 1.4, 0.08).scale(new Vector3(1.25, 0.7, 0.9)), C.hoodieDark); // Kapuze
  // Kordeln
  for (const x of [-0.045, 0.045]) ch.geometry(capsule(0.008, 0.09), m(x, 1.32, -0.13), 0xffffff);
  // Rucksack + Träger
  ch.geometry(roundBox(0.3, 0.36, 0.14, 0.06), m(0, 1.2, 0.18), C.pack);
  ch.geometry(roundBox(0.22, 0.14, 0.05, 0.03), m(0, 1.11, 0.26), C.packDark);
  ch.geometry(roundBox(0.06, 0.03, 0.02, 0.01), m(0, 1.36, 0.255), 0xf2f2f2);
  for (const x of [-0.12, 0.12]) ch.geometry(roundBox(0.045, 0.3, 0.03, 0.012), m(x, 1.29, -0.12), C.packDark);
  // Hals + Kopf
  b('neck').geometry(capsule(0.055, 0.06), m(0, 1.44, 0), C.skin);
  const hd = b('head');
  hd.geometry(sphere(0.165, 18, 14), m(0, 1.62, 0), C.skin);
  hd.geometry(sphere(0.172, 18, 12), new Matrix4().makeTranslation(0, 1.665, 0.022).scale(new Vector3(1.0, 0.86, 1.0)), C.hair);
  hd.geometry(sphere(0.07, 10, 8), new Matrix4().makeTranslation(0.05, 1.77, -0.09).scale(new Vector3(1.6, 0.55, 1)), C.hair); // Strähne
  for (const x of [-0.158, 0.158]) hd.geometry(sphere(0.04, 8, 6), m(x, 1.6, 0.005), C.skin); // Ohren
  for (const x of [-0.058, 0.058]) hd.geometry(sphere(0.024, 8, 6), new Matrix4().makeTranslation(x, 1.615, -0.152).scale(new Vector3(0.8, 1.15, 0.5)), C.eye);
  hd.geometry(sphere(0.02, 8, 6), new Matrix4().makeTranslation(0, 1.565, -0.16).scale(new Vector3(1.6, 0.6, 0.6)), 0xc98d73); // Mund
  // Arme
  for (const [side, up, fo] of [[-1, 'armL', 'foreL'], [1, 'armR', 'foreR']] as const) {
    b(up).geometry(capsule(0.062, 0.17), m(side * 0.245, 1.215, 0), C.hoodie);
    b(fo).geometry(capsule(0.054, 0.15), m(side * 0.25, 0.955, 0), C.hoodie);
    b(fo).geometry(capsule(0.058, 0.02), m(side * 0.25, 0.86, 0), C.hoodieDark); // Bündchen
    b(fo).geometry(sphere(0.052, 10, 8), m(side * 0.25, 0.8, -0.005), C.skin);
  }
  // Beine
  for (const [side, th, sh, ft] of [[-1, 'thighL', 'shinL', 'footL'], [1, 'thighR', 'shinR', 'footR']] as const) {
    b(th).geometry(capsule(0.083, 0.26), m(side * 0.1, 0.68, 0), C.pants);
    b(sh).geometry(capsule(0.068, 0.27), m(side * 0.1, 0.29, 0), C.pants);
    const f = b(ft);
    f.geometry(roundBox(0.13, 0.085, 0.27, 0.04), m(side * 0.1, 0.06, -0.045), C.shoe);
    f.geometry(roundBox(0.135, 0.03, 0.28, 0.012), m(side * 0.1, 0.017, -0.045), C.sole);
    f.geometry(roundBox(0.11, 0.05, 0.08, 0.02), m(side * 0.1, 0.1, 0.05), 0xe6e6e3);
  }
  return parts;
}

function buildGeometry(): BufferGeometry {
  const parts = buildParts();
  const geos: BufferGeometry[] = [];
  for (const [name, builder] of parts) {
    const g = builder.build();
    const n = g.getAttribute('position').count;
    const idx = BONES.indexOf(name);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = idx;
      sw[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new BufferAttribute(sw, 4));
    // Index einheitlich als 32 Bit, damit das Zusammenfügen klappt
    const index = g.getIndex()!;
    g.setIndex(new BufferAttribute(new Uint32Array(index.array as ArrayLike<number>), 1));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false)!;
  merged.computeBoundingSphere();
  return merged;
}

export interface PoseInput {
  dt: number;
  speed: number;
  /** 0 = steht, 1 = rennt. */
  run: number;
  airborne: boolean;
  vy: number;
  airTime: number;
  sliding: boolean;
  groundTime: number;
  /** Seitliche Geschwindigkeit (Spurwechsel) für die Schräglage. */
  vx: number;
  stumble: number;
  /** Sturz: −1 = keiner, sonst Sekunden seit dem Aufprall. */
  crashT: number;
  blink: boolean;
  /** Startbildschirm: lockeres Joggen statt Sprint. */
  relaxed?: boolean;
}

export class Character {
  readonly mesh: SkinnedMesh;
  private bones = new Map<BoneName, Bone>();
  private phase = 0;
  private wJump = 0;
  private wSlide = 0;
  private wCrash = 0;
  private bank = 0;
  private landKick = 0;

  constructor() {
    const geo = buildGeometry();
    const mat = new MeshLambertMaterial({ vertexColors: true });
    this.mesh = new SkinnedMesh(geo, mat);
    const list: Bone[] = [];
    for (const name of BONES) {
      const bone = new Bone();
      bone.name = name;
      const parent = PARENT[name];
      const pos = name === 'root' ? new Vector3() : J[name as Exclude<BoneName, 'root'>];
      const ppos = parent && parent !== 'root' ? J[parent as Exclude<BoneName, 'root'>] : new Vector3();
      bone.position.copy(pos).sub(ppos);
      if (parent) this.bones.get(parent)!.add(bone);
      this.bones.set(name, bone);
      list.push(bone);
    }
    const root = this.bones.get('root')!;
    this.mesh.add(root);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new Skeleton(list));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  private bone(n: BoneName) {
    return this.bones.get(n)!;
  }

  update(p: PoseInput) {
    const { dt } = p;
    const freq = p.relaxed ? 1.7 : 1.55 + p.speed * 0.075;
    this.phase += Math.PI * 2 * freq * dt * Math.max(0.15, p.run);
    const ph = this.phase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const run = p.run;
    const amp = p.relaxed ? 0.62 : 1;

    this.wJump = damp(this.wJump, p.airborne ? 1 : 0, p.airborne ? 22 : 16, dt);
    this.wSlide = damp(this.wSlide, p.sliding ? 1 : 0, 18, dt);
    this.wCrash = damp(this.wCrash, p.crashT >= 0 ? 1 : 0, p.crashT >= 0 ? 14 : 6, dt);
    this.bank = damp(this.bank, clamp(-p.vx * 0.03, -0.28, 0.28), 14, dt);
    if (p.groundTime < dt * 1.5 && p.groundTime >= 0) this.landKick = 1;
    this.landKick = Math.max(0, this.landKick - dt / 0.16);

    const B = (n: BoneName) => this.bone(n).rotation;
    const root = this.bone('root');
    const hips = this.bone('hips');

    // --- Laufen
    const knee = (x: number) => -(0.32 + 1.15 * Math.pow(Math.max(0, x), 0.8)) * run * amp;
    let thL = 0.92 * s * run * amp;
    let thR = -0.92 * s * run * amp;
    let shL = knee(c);
    let shR = knee(-c);
    let ftL = 0.25 * Math.sin(ph + 0.6) * run;
    let ftR = -0.25 * Math.sin(ph + 0.6) * run;
    let arL = -0.8 * s * run * amp;
    let arR = 0.8 * s * run * amp;
    let frL = 1.35 + 0.25 * s * run;
    let frR = 1.35 - 0.25 * s * run;
    let azL = -0.12;
    let azR = 0.12;
    let spine = -0.16 * run * (p.relaxed ? 0.6 : 1);
    let chestY = 0.2 * s * run;
    let hipsY = -0.12 * s * run;
    let headX = 0.1 * run;
    let bob = 0.045 * Math.cos(2 * ph) * run * amp;
    let rootX = 0;
    let rootY = 0;
    let rootZ = 0;

    // --- Sprung (beide Beine angezogen, Arme zum Ausgleich)
    const wj = this.wJump;
    if (wj > 0.001) {
      const up = clamp(p.vy / 8, -1, 1);
      const tuck = smoothstep(-0.6, 0.6, up) * 0.5 + 0.5 * smoothstep(0.0, 0.25, p.airTime);
      thL = lerp(thL, 1.15 * tuck + 0.1, wj);
      thR = lerp(thR, 0.35 * tuck - 0.25, wj);
      shL = lerp(shL, -1.7 * tuck, wj);
      shR = lerp(shR, -1.1 * tuck - 0.3, wj);
      ftL = lerp(ftL, 0.3, wj);
      ftR = lerp(ftR, 0.2, wj);
      arL = lerp(arL, -0.7, wj);
      arR = lerp(arR, 1.9 * tuck, wj);
      frL = lerp(frL, 0.9, wj);
      frR = lerp(frR, 0.6, wj);
      azL = lerp(azL, -0.55, wj);
      azR = lerp(azR, 0.35, wj);
      spine = lerp(spine, -0.28 * tuck, wj);
      chestY = lerp(chestY, 0.1, wj);
      hipsY = lerp(hipsY, 0, wj);
      bob = lerp(bob, 0, wj);
    }

    // --- Rutschen (zurückgelehnt, Beine voraus)
    const ws = this.wSlide;
    if (ws > 0.001) {
      thL = lerp(thL, -0.05, ws);
      thR = lerp(thR, 0.55, ws);
      shL = lerp(shL, -0.1, ws);
      shR = lerp(shR, -1.35, ws);
      ftL = lerp(ftL, -0.4, ws);
      ftR = lerp(ftR, 0.1, ws);
      arL = lerp(arL, -0.35, ws);
      arR = lerp(arR, 0.25, ws);
      frL = lerp(frL, 0.5, ws);
      frR = lerp(frR, 1.0, ws);
      azL = lerp(azL, -0.9, ws);
      azR = lerp(azR, 0.9, ws);
      spine = lerp(spine, 0.12, ws);
      chestY = lerp(chestY, 0, ws);
      hipsY = lerp(hipsY, 0, ws);
      headX = lerp(headX, -0.75, ws);
      bob = lerp(bob, 0, ws);
      rootX = lerp(rootX, 1.12, ws);
      rootY = lerp(rootY, 0.1, ws);
      rootZ = lerp(rootZ, -0.55, ws);
    }

    // --- Sturz (nach hinten fallen, kurz liegen)
    const wc = this.wCrash;
    if (wc > 0.001) {
      const t = Math.max(0, p.crashT);
      const fall = smoothstep(0, 0.32, t);
      thL = lerp(thL, 0.6, wc);
      thR = lerp(thR, 0.2, wc);
      shL = lerp(shL, -0.5, wc);
      shR = lerp(shR, -0.9, wc);
      arL = lerp(arL, 2.4, wc);
      arR = lerp(arR, 2.1, wc);
      frL = lerp(frL, 0.3, wc);
      frR = lerp(frR, 0.4, wc);
      azL = lerp(azL, -0.8, wc);
      azR = lerp(azR, 0.7, wc);
      spine = lerp(spine, 0.2, wc);
      headX = lerp(headX, -0.3, wc);
      bob = lerp(bob, 0, wc);
      rootX = lerp(rootX, 1.45 * fall, wc);
      rootY = lerp(rootY, 0.12 * fall, wc);
      rootZ = lerp(rootZ, 0.35 * fall + 0.15 * Math.sin(Math.min(1, t * 3) * Math.PI), wc);
    }

    // Stolpern: kurzer Ruck
    const st = p.stumble > 0 ? Math.sin((1 - p.stumble / 0.5) * Math.PI) : 0;
    spine += st * 0.35;
    arL += st * 0.9;
    arR -= st * 0.6;

    B('thighL').x = thL;
    B('thighR').x = thR;
    B('shinL').x = shL;
    B('shinR').x = shR;
    B('footL').x = ftL;
    B('footR').x = ftR;
    B('armL').set(arL, 0, azL);
    B('armR').set(arR, 0, azR);
    B('foreL').x = frL;
    B('foreR').x = frR;
    B('spine').x = spine;
    B('chest').y = chestY;
    B('hips').y = hipsY;
    B('head').x = headX;
    B('neck').x = -spine * 0.3;

    // Wurzel: Schräglage, Wippen, Landestauchung
    const squash = this.landKick * (1 - wj) * 0.11;
    hips.position.y = J.hips.y + bob - squash * 0.6;
    root.rotation.set(rootX, -this.bank * 0.35, this.bank);
    root.position.set(0, rootY, rootZ);
    root.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
    this.mesh.visible = !p.blink;
  }
}
