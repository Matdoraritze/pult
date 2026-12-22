// Bewegte Elemente der Welt: ziehende Wolken, ab und zu ein Vogelschwarm und Boote auf dem Fluss unter der Brücke.
// Alles als InstancedMesh (je ein Draw Call), Matrizen werden pro Bild nur für die paar Exemplare neu gesetzt.
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { makeRng, range, smoothstep, type Rng } from '../util';
import { GeoBuilder, at, scaled } from './builder';

const CLOUDS = 14;
/** halbe Kantenlänge des Wolkenfelds um die Kamera (bleibt innerhalb der Himmelskugel mit r = 900 m) */
const CLOUD_FIELD = 600;
/** Wolken bleiben beim Laufen ein wenig zurück (Parallaxe) – so spürt man Tempo, ohne dass sie vorbeirasen. */
const CLOUD_PARALLAX = 0.035;
const WIND = 1.4;

const BIRDS = 7;
const BOATS = 3;

export interface AmbientFrame {
  dt: number;
  camX: number;
  camZ: number;
  /** absolute Streckenposition der Kamera */
  camS: number;
  /** liegt ein Tunnel bei s? (dann keine Vögel losschicken) */
  tunnelAt: (s: number) => boolean;
  /** alle gerade gebauten Abschnitte: Startposition und Art */
  chunks: readonly { s0: number; kind: string }[];
  chunkLen: number;
}

function cloudGeometry(): BufferGeometry {
  const b = new GeoBuilder();
  // große Ballen weicher (80 Dreiecke), kleine am Rand grob (20) – zusammen rund 280 je Wolke
  const fine = new IcosahedronGeometry(1, 1);
  const rough = new IcosahedronGeometry(1, 0);
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 1],
    [0.95, -0.12, 0.2, 0.78],
    [-0.9, -0.14, -0.1, 0.72],
    [1.65, -0.26, 0, 0.5],
    [-1.6, -0.28, 0.1, 0.5],
    [0.35, 0.42, -0.12, 0.58],
  ];
  puffs.forEach(([x, y, z, s], i) => b.geometry(i < 3 ? fine : rough, at(x, y, z).multiply(scaled(s, s * 0.62, s * 0.82)), 0xfffaf3, { ao: 0.82 }));
  fine.dispose();
  rough.dispose();
  return b.build();
}

function birdGeometry(): BufferGeometry {
  // Blickrichtung −z, Flügel entlang ±x; Flügelschlag = Skalierung in y (die Spitzen gehen auf und ab)
  const p = [
    0, 0, -0.22, -0.85, 0.32, 0.06, 0, 0, 0.2,
    0, 0, -0.22, 0, 0, 0.2, 0.85, 0.32, 0.06,
  ];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function boatGeometry(): BufferGeometry {
  // Fahrtrichtung +x, Wasserlinie bei y = 0
  const b = new GeoBuilder();
  const hull = 0xf4f1ea;
  b.box(-0.2, -0.3, 0, 4.8, 0.95, 2.0, hull, { top: 0xb98a5a, ao: 0.8 });
  b.box(2.2, -0.3, 0, 1.42, 0.95, 1.42, hull, { top: 0xb98a5a, ao: 0.8, m: new Matrix4().makeRotationY(Math.PI / 4) });
  for (const s of [-1, 1]) b.quad(-0.2, 0.5, s * 1.005, s * 2.3, 0, 0, 0, 0.07, 0, 0xd8483b);
  b.box(-0.9, 0.65, 0, 2.2, 1.0, 1.5, 0xffffff, { top: 0xdedad2 });
  for (const s of [-1, 1]) b.quad(-0.9, 1.25, s * 0.755, s * 0.85, 0, 0, 0, 0.22, 0, 0x2b4a63);
  b.quad(0.205, 1.25, 0, 0, 0, -0.55, 0, 0.22, 0, 0x2b4a63);
  b.box(-1.6, 1.65, 0, 0.12, 0.9, 0.12, 0x8a8f95);
  // Bugwelle und Kielwasser: helle Streifen knapp über dem Wasser
  const foam = new Color(0x4a8aa0).lerp(new Color(0xffffff), 0.55);
  const wake = new Color(0x4a8aa0).lerp(new Color(0xffffff), 0.28);
  for (const s of [-1, 1]) {
    // Kielwasser läuft nach hinten auseinander, Bugwelle liegt außen an den schrägen Bugkanten
    b.quad(-5.2, 0.03, s * 1.7, 2.6, 0, -s * 0.75, 0, 0, -0.22, wake);
    b.quad(2.75, 0.03, s * 0.66, 0.5, 0, -s * 0.5, 0, 0, -0.12, foam);
  }
  b.quad(-3.2, 0.025, 0, 0.7, 0, 0, 0, 0, -0.85, foam);
  return b.build();
}

interface Cloud {
  x: number;
  y: number;
  z: number;
  rot: number;
  sx: number;
  sy: number;
  sz: number;
}

interface Bird {
  ox: number;
  oy: number;
  oz: number;
  phase: number;
  rate: number;
}

interface Boat {
  s0: number;
  x: number;
  z: number;
  dir: number;
  speed: number;
  phase: number;
}

const m4 = new Matrix4();
const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const pos = new Vector3();
const scl = new Vector3();

const wrap = (v: number, half: number) => ((((v + half) % (2 * half)) + 2 * half) % (2 * half)) - half;

export class Ambient {
  readonly group = new Group();
  private rng: Rng = makeRng(4242);
  private time = 0;
  private startZ: number | null = null;

  private clouds: InstancedMesh;
  private cloudMat: MeshBasicMaterial;
  private cloudData: Cloud[] = [];

  private birds: InstancedMesh;
  private birdData: Bird[] = [];
  private flock: { x: number; y: number; z: number; vx: number; vz: number; yaw: number } | null = null;
  private flockTimer = 12;

  private boats: InstancedMesh;
  private boatData: Boat[] = [];
  private seenBridges = new Set<number>();

  constructor(litMaterial: Material) {
    this.cloudMat = new MeshBasicMaterial({ vertexColors: true, fog: false });
    this.clouds = new InstancedMesh(cloudGeometry(), this.cloudMat, CLOUDS);
    this.clouds.frustumCulled = false;
    const r = this.rng;
    for (let i = 0; i < CLOUDS; i++) {
      const s = range(r, 26, 52);
      this.cloudData.push({
        x: range(r, -CLOUD_FIELD, CLOUD_FIELD),
        y: range(r, 70, 125),
        z: range(r, -CLOUD_FIELD, CLOUD_FIELD),
        rot: range(r, 0, Math.PI * 2),
        sx: s * range(r, 0.9, 1.4),
        sy: s * range(r, 0.55, 0.8),
        sz: s * range(r, 0.7, 1.0),
      });
    }

    this.birds = new InstancedMesh(birdGeometry(), new MeshBasicMaterial({ color: 0x3b4149, side: DoubleSide }), BIRDS);
    this.birds.frustumCulled = false;
    this.birds.visible = false;
    for (let i = 0; i < BIRDS; i++) {
      // V-Formation: Anführer vorn, die anderen versetzt dahinter
      const k = Math.ceil(i / 2);
      const s = i === 0 ? 0 : i % 2 ? -1 : 1;
      this.birdData.push({ ox: s * k * 1.9, oy: range(r, -0.5, 0.5), oz: k * 1.6, phase: range(r, 0, Math.PI * 2), rate: range(r, 8.5, 10.5) });
    }

    this.boats = new InstancedMesh(boatGeometry(), litMaterial, BOATS);
    this.boats.frustumCulled = false;
    this.boats.count = 0;
    this.boats.visible = false;

    this.group.add(this.clouds, this.birds, this.boats);
  }

  /** Für die Vorab-Übersetzung der Shader: alle drei Arten einmal sichtbar. */
  warm(): Group {
    const g = new Group();
    const boats = new InstancedMesh(this.boats.geometry, this.boats.material, 1);
    const birds = new InstancedMesh(this.birds.geometry, this.birds.material, 1);
    const clouds = new InstancedMesh(this.clouds.geometry, this.clouds.material, 1);
    for (const mesh of [boats, birds, clouds]) {
      mesh.setMatrixAt(0, new Matrix4());
      mesh.frustumCulled = false;
      g.add(mesh);
    }
    return g;
  }

  /** Im Tunnel wird der Himmel abgedunkelt – die Wolken mit. */
  setDim(f: number) {
    this.cloudMat.color.setScalar(f);
  }

  /** Neuer Lauf / neue Strecke: Boote und Vögel zurücksetzen, Wolken bleiben. */
  reset() {
    this.boatData.length = 0;
    this.boats.count = 0;
    this.boats.visible = false;
    this.seenBridges.clear();
    this.flock = null;
    this.birds.visible = false;
    this.flockTimer = 10;
    this.startZ = null;
  }

  update(f: AmbientFrame) {
    this.time += f.dt;
    this.updateClouds(f);
    this.updateBirds(f);
    this.updateBoats(f);
  }

  private updateClouds(f: AmbientFrame) {
    if (this.startZ === null) this.startZ = f.camZ;
    this.clouds.position.set(f.camX, 0, f.camZ);
    const drift = (this.startZ - f.camZ) * CLOUD_PARALLAX;
    const fade = CLOUD_FIELD - 140;
    for (let i = 0; i < CLOUDS; i++) {
      const c = this.cloudData[i];
      const x = wrap(c.x + this.time * WIND, CLOUD_FIELD);
      const z = wrap(c.z + drift, CLOUD_FIELD);
      // am Rand des Felds schrumpfen, damit das Umspringen auf die andere Seite unsichtbar bleibt
      const k = 1 - smoothstep(fade, CLOUD_FIELD, Math.max(Math.abs(x), Math.abs(z)));
      pos.set(x, c.y, z);
      q.setFromAxisAngle(up, c.rot);
      scl.set(c.sx * k + 0.001, c.sy * k + 0.001, c.sz * k + 0.001);
      this.clouds.setMatrixAt(i, m4.compose(pos, q, scl));
    }
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  private updateBirds(f: AmbientFrame) {
    if (!this.flock) {
      this.flockTimer -= f.dt;
      if (this.flockTimer > 0) return;
      this.flockTimer = range(this.rng, 18, 34);
      // nur draußen und wenn nicht gleich ein Tunnel kommt
      if (f.tunnelAt(f.camS) || f.tunnelAt(f.camS + 70) || f.tunnelAt(f.camS + 140)) return;
      // schräg in Laufrichtung: So ziehen sie ein paar Sekunden durchs (im Hochformat schmale) Bild, statt vorbeizuhuschen
      const dir = this.rng() < 0.5 ? -1 : 1;
      const vx = dir * range(this.rng, 3, 4.6);
      const vz = -range(this.rng, 5, 8);
      this.flock = { x: f.camX - dir * range(this.rng, 20, 28), y: range(this.rng, 17, 23), z: f.camZ - range(this.rng, 80, 105), vx, vz, yaw: Math.atan2(-vx, -vz) };
      this.birds.visible = true;
    }
    const fl = this.flock;
    fl.x += fl.vx * f.dt;
    fl.z += fl.vz * f.dt;
    if (Math.abs(fl.x - f.camX) > 70 || fl.z > f.camZ + 15) {
      this.flock = null;
      this.birds.visible = false;
      return;
    }
    q.setFromAxisAngle(up, fl.yaw);
    const cos = Math.cos(fl.yaw);
    const sin = Math.sin(fl.yaw);
    for (let i = 0; i < BIRDS; i++) {
      const b = this.birdData[i];
      // Formation im Schwarm-Koordinatensystem (−z = vorn) in die Flugrichtung drehen
      const lx = b.ox;
      const lz = b.oz;
      pos.set(fl.x + lx * cos + lz * sin, fl.y + b.oy + Math.sin(this.time * 1.7 + b.phase) * 0.35, fl.z - lx * sin + lz * cos);
      const flap = Math.sin(this.time * b.rate + b.phase);
      scl.set(1, flap > 0 ? flap : flap * 0.65, 1);
      this.birds.setMatrixAt(i, m4.compose(pos, q, scl.multiplyScalar(1.15)));
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }

  private updateBoats(f: AmbientFrame) {
    // neue Brückenabschnitte: mit etwas Glück fährt dort ein Boot den Fluss entlang
    for (const ch of f.chunks) {
      // erst losfahren lassen, wenn man bald dort ist – dann sind sie beim Überqueren auch zu sehen
      if (ch.kind !== 'bridge' || ch.s0 - f.camS > 120 || this.seenBridges.has(ch.s0)) continue;
      this.seenBridges.add(ch.s0);
      if (this.boatData.length >= BOATS || this.rng() > 0.7) continue;
      const dir = this.rng() < 0.5 ? -1 : 1;
      this.boatData.push({
        s0: ch.s0,
        x: -dir * range(this.rng, 14, 48),
        z: -(ch.s0 + (this.rng() < 0.5 ? 5 : 19)),
        dir,
        speed: range(this.rng, 3, 5.5),
        phase: range(this.rng, 0, 6),
      });
    }
    for (let i = this.boatData.length - 1; i >= 0; i--) {
      const b = this.boatData[i];
      b.x += b.dir * b.speed * f.dt;
      if (f.camS - (b.s0 + f.chunkLen) > 40 || Math.abs(b.x) > 220) this.boatData.splice(i, 1);
    }
    if (this.seenBridges.size > 32) for (const s0 of this.seenBridges) if (s0 < f.camS - 400) this.seenBridges.delete(s0);
    for (let i = 0; i < this.boatData.length; i++) {
      const b = this.boatData[i];
      const bob = Math.sin(this.time * 1.3 + b.phase);
      pos.set(b.x, -6.5 + bob * 0.05, b.z);
      q.setFromAxisAngle(up, b.dir > 0 ? 0 : Math.PI);
      this.boats.setMatrixAt(i, m4.compose(pos, q, scl.set(1, 1, 1)));
    }
    this.boats.count = this.boatData.length;
    this.boats.visible = this.boatData.length > 0;
    this.boats.instanceMatrix.needsUpdate = true;
  }
}
