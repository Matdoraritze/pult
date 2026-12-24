// Hindernisse, Bahnen und Münzen auf der Strecke. Gleiche Dinge teilen sich einen Zeichenaufruf; was weit weg ist,
// wird mit einem einfachen Modell gezeichnet.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3, type Material } from 'three';
import { LANE_X, VIEW_AHEAD } from '../config';
import { SPEC, nearEdge, type Coin, type Obstacle } from '../track';
import { Batch } from './batch';
import type { Halos } from './halos';
import { goldMaterial, glassMaterial, signMaterial } from './materials';
import { coinDisc, coinGeo } from './models/coin';
import { buildCrates, buildJars } from './models/kisten';
import { buildBarrier, buildCart, buildOverhead, buildTarp } from './models/obstacles';
import { SERPENTS, SERPENT_EYES, buildBlock, buildDrum, buildLintel, buildSerpent, buildTrunk } from './models/tempel';
import { LIVERIES, buildTram } from './models/tram';
import { BEND_GLSL, LIGHT_GLSL, register, shared, solidMaterial } from './shading';
import { Kit } from './world/kit';
import type { Texture } from 'three';
import type { WorldId } from '../../modi/welten';

const TRAM_CAR = SPEC.tram.len;

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3();
const UP = new Vector3(0, 1, 0);

export interface PropMaterials {
  solid: ShaderMaterial;
  glass: ShaderMaterial;
  sign: ShaderMaterial;
  gold: ShaderMaterial;
}

export const propMaterials = (signs: { value: Texture | null }): PropMaterials => ({ solid: solidMaterial(), glass: glassMaterial(), sign: signMaterial(signs), gold: goldMaterial() });

/** Modell in zwei Fassungen: nah und fern. */
class Model {
  readonly near: Batch;
  readonly far: Batch;
  constructor(build: (k: Kit) => void, mats: PropMaterials, capacity: number) {
    const make = (far: boolean) => {
      const k = new Kit(3, far);
      build(k);
      const parts: [BufferGeometry, Material][] = [[k.g.build(), mats.solid]];
      if (k.glass.ni) parts.push([k.glass.build(), mats.glass]);
      if (k.sign.ni) parts.push([k.sign.build(), mats.sign]);
      return parts;
    };
    const far = make(true);
    // Schatten wirft immer das einfache Modell
    this.near = new Batch(make(false), capacity, far[0][0]);
    this.far = new Batch(far, capacity, far[0][0]);
  }
  get meshes() {
    return [...this.near.meshes, ...this.far.meshes];
  }
  begin() {
    this.near.begin();
    this.far.begin();
  }
  add(m: Matrix4, far: boolean) {
    (far ? this.far : this.near).add(m);
  }
  end() {
    this.near.end();
    this.far.end();
  }
  dispose() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.dispose();
    }
  }
}

/** Weicher Kontaktschatten: erdet Dinge auch dort, wo die Sonne keinen Schatten wirft. */
export function contactMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
${BEND_GLSL}
varying vec2 vQ;
varying vec3 vP;
void main() {
  vQ = position.xz * 2.0;
#ifdef USE_INSTANCING
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
#else
  vec4 w = modelMatrix * vec4(position, 1.0);
#endif
  vP = bendWorld(w.xyz);
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vP;
void main() {
  vec2 q = max(abs(vQ) - 0.45, 0.0) / 0.55;
  float a = 1.0 - smoothstep(0.0, 1.0, length(q));
#ifdef SHADOW
  a *= 0.42;
#else
  a *= 0.62;
#endif
  a *= exp(-length(vP - cameraPosition) * 0.012);
  gl_FragColor = vec4(uAmbSky * 0.03, a);
}`,
    }),
  );
}

export function contactGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export interface Popping {
  x: number;
  y: number;
  z: number;
  t: number;
  /** Vom Magneten herangezogen: fliegt zur Figur statt nach oben. */
  magnet: boolean;
}

const POP_TIME = 0.42;
/** So lange versinkt ein Hindernis, wenn der Fokus-Modus die Bahn räumt */
const SINK_TIME = 0.5;
export const MAGNET_TIME = 0.26;

/** Lichter an einem Hindernis: Stellen, Größe, Farbe; blink = Warnblinken statt Dauerlicht */
interface Lights {
  at: readonly (readonly [number, number, number])[];
  size: number;
  color: readonly [number, number, number];
  blink: boolean;
}
interface ObstacleSet {
  trams: Model[];
  barriers: Model[];
  overheads: Model[];
  /** Zerbrechliches (Hammer) */
  crates: Model[];
  /** Lichter je Bauart (Sperren, dann Balken) */
  lights: { barriers: readonly (Lights | null)[]; overheads: readonly (Lights | null)[] };
}
const AMBER = [1.5, 0.72, 0.12] as const;

function obstacleSet(world: WorldId, mats: PropMaterials): ObstacleSet {
  const make = (b: (k: Kit) => void, n: number) => new Model(b, mats, n);
  if (world === 'tempel')
    return {
      trams: SERPENTS.map((s) => make((k) => buildSerpent(k, s), 16)),
      barriers: [buildBlock, buildDrum].map((b) => make(b, 18)),
      overheads: [buildLintel, buildTrunk].map((b) => make(b, 14)),
      crates: [make(buildJars, 14)],
      lights: { barriers: [null, null], overheads: [{ at: [[0, 2.13, 0.05]], size: 0.62, color: [1.2, 0.6, 0.14], blink: false }, null] },
    };
  return {
    trams: LIVERIES.map((l) => make((k) => buildTram(k, l), 16)),
    barriers: [buildBarrier, buildCart].map((b) => make(b, 18)),
    overheads: [buildOverhead, buildTarp].map((b) => make(b, 14)),
    crates: [make(buildCrates, 14)],
    lights: {
      barriers: [{ at: [[-0.78, 1.08, -0.16], [0.78, 1.08, -0.16]], size: 0.34, color: AMBER, blink: true }, null],
      overheads: [
        { at: [[-0.72, 2.36, -0.1], [0.72, 2.36, -0.1]], size: 0.36, color: [1.5, 0.28, 0.12], blink: true },
        { at: [[-0.9, 3.17, -0.16], [0.9, 3.17, -0.16]], size: 0.34, color: AMBER, blink: true },
      ],
    },
  };
}

/** Alle Hindernisse, Münzen und Kontaktschatten. */
export class Props {
  readonly group = new Group();
  private set: ObstacleSet;
  private coinNear: Batch;
  private coinFar: Batch;
  private contact: InstancedMesh;
  private pops: Popping[] = [];
  private spin = 0;
  /** ab dieser Entfernung (m) genügen die einfachen Modelle */
  reach = 46;

  constructor(
    private mats: PropMaterials,
    private halos: Halos,
    private world: WorldId = 'stadt',
  ) {
    this.set = obstacleSet(world, mats);
    this.coinNear = new Batch([[coinGeo(false).build(), mats.gold]], 150, coinDisc());
    this.coinFar = new Batch([[coinGeo(true).build(), mats.gold]], 240);
    this.contact = new InstancedMesh(contactGeometry(), contactMaterial(), 64);
    this.contact.instanceMatrix.setUsage(DynamicDrawUsage);
    this.contact.frustumCulled = false;
    this.contact.count = 0;
    this.contact.renderOrder = 1;
    for (const m of this.models) this.group.add(...m.meshes);
    this.group.add(...this.coinNear.meshes, ...this.coinFar.meshes, this.contact);
  }

  private get models() {
    return [...this.set.trams, ...this.set.barriers, ...this.set.overheads, ...this.set.crates];
  }

  /** Hindernisse einer anderen Welt; die bisherigen verlassen die Grafikkarte. */
  setWorld(world: WorldId) {
    if (world === this.world) return;
    this.world = world;
    for (const m of this.models) {
      this.group.remove(...m.meshes);
      m.dispose();
    }
    this.set = obstacleSet(world, this.mats);
    for (const m of this.models) this.group.add(...m.meshes);
  }

  /** Münze eingesammelt: kurz hochfliegen und verschwinden (Magnet: zur Figur fliegen). */
  pop(c: Coin, playerX: number, magnet = false) {
    if (magnet) this.pops.push({ x: LANE_X[c.lane], y: c.y, z: -c.s, t: 0, magnet: true });
    else this.pops.push({ x: LANE_X[c.lane] * 0.6 + playerX * 0.4, y: c.y, z: -c.s, t: 0, magnet: false });
  }

  /**
   * @param player  aktuelle Position der Figur (Ziel herangezogener Münzen)
   * @param hammer  0–1: So hell leuchtet, was der Hammer gerade zerschlagen kann
   */
  /** Hindernisse, die sich gerade auflösen: Sie versinken der Reihe nach im Boden. */
  private sinking: { o: Obstacle; s: number; t: number }[] = [];
  sink(gone: readonly Obstacle[], playerS: number) {
    for (const o of gone) {
      const s = nearEdge(o, playerS);
      if (s < playerS + VIEW_AHEAD) this.sinking.push({ o, s, t: -Math.max(0, s - playerS) / 95 });
    }
  }

  update(dt: number, playerS: number, obstacles: Obstacle[], coins: Coin[], hidden: Set<number>, player = { x: 0, y: 0 }, night = 0, hammer = 0) {
    this.spin += dt * 3.2;
    for (const p of this.models) p.begin();
    this.coinNear.begin();
    this.coinFar.begin();
    let sh = 0;
    const addContact = (x: number, z: number, w: number, d: number) => {
      if (sh >= 64) return;
      tmpM.compose(tmpP.set(x, 0.03, z), tmpQ.identity(), tmpS.set(w, 1, d));
      this.contact.setMatrixAt(sh++, tmpM);
    };
    const max = playerS + VIEW_AHEAD;
    const blink = Math.sin(this.spin * 2.1) > 0 ? 1 : 0.12;
    this.sinking = this.sinking.filter((x) => (x.t += dt) < SINK_TIME);
    const place = (o: Obstacle, s: number, drop: number) => {
      if (s > max || s + o.len < playerS - 30) return;
      const x = LANE_X[o.lane];
      const dist = s - playerS;
      if (o.kind === 'tram') {
        const cars = Math.max(1, Math.round(o.len / TRAM_CAR));
        const model = this.set.trams[(o.variant + o.lane) % this.set.trams.length];
        for (let c = 0; c < cars; c++) {
          tmpM.makeTranslation(x, -drop, -(s + c * TRAM_CAR));
          model.add(tmpM, dist + c * TRAM_CAR > this.reach);
        }
        if (!drop) addContact(x, -(s + o.len / 2), 3.3, o.len + 1.6);
        // Scheinwerfer: entgegenkommende Bahnen haben Fernlicht
        const f = (o.k ? 1.5 : 0.5) * (0.7 + night * 0.8);
        if (dist > -2 && !drop) {
          if (this.world === 'tempel') {
            for (const [ex, ey, ez] of SERPENT_EYES) this.halos.add(x + ex, ey, -s + ez + 0.25, 0.42 + 0.3 * f, 1.3 * f, 0.72 * f, 0.2 * f);
            if (o.k) this.halos.add(x, 0.98, -s - 0.5, 0.9, 1.1 * f, 0.34 * f, 0.08 * f);
          } else {
            this.halos.add(x, 1.16, -s + 0.12, 0.5 + 0.35 * f, 1.5 * f, 1.25 * f, 0.85 * f);
            for (const q of [-0.72, 0.72]) this.halos.add(x + q, 0.72, -s + 0.05, 0.28 + 0.2 * f, 1.1 * f, 0.92 * f, 0.62 * f);
          }
        }
      } else if (o.kind === 'crate') {
        tmpM.makeTranslation(x, 0, -s);
        this.set.crates[0].add(tmpM, dist > this.reach);
        addContact(x, -s - 0.55, 2.7, 1.9);
        // Nur mit Hammer in der Hand: Die Plakette leuchtet auf – jetzt geht es mitten hindurch
        if (hammer > 0.02 && dist > -1 && dist < 90) {
          const l = hammer * (0.75 + 0.25 * Math.sin(this.spin * 2.6)) * (0.8 + night * 0.4);
          this.halos.add(x, 1.03, -s + 0.2, 1.5, 0.02 * l, 0.34 * l, 0.29 * l);
        }
      } else {
        tmpM.makeTranslation(x, -drop, -s);
        const tall = o.kind === 'overhead';
        const set = tall ? this.set.overheads : this.set.barriers;
        const v = o.variant % set.length;
        set[v].add(tmpM, dist > this.reach);
        if (!drop) addContact(x, -s - 0.25, tall ? 2.9 : 2.5, tall ? 1.4 : 1.5);
        const lit = (tall ? this.set.lights.overheads : this.set.lights.barriers)[v];
        if (lit && dist > -1 && dist < 90 && !drop) {
          const l = (lit.blink ? blink : 0.8) * (0.8 + night * 0.7);
          const [r, g, b] = lit.color;
          for (const [lx, ly, lz] of lit.at) this.halos.add(x + lx, ly, -s + lz, lit.size, r * l, g * l, b * l);
        }
      }
    };
    for (const o of obstacles) if (!hidden.has(o.id)) place(o, nearEdge(o, playerS), 0);
    for (const x of this.sinking) place(x.o, x.s, Math.max(0, x.t / SINK_TIME) ** 2 * (x.o.kind === 'tram' ? 5 : 4));
    for (const p of this.models) p.end();
    this.contact.count = sh;
    this.contact.visible = sh > 0;
    this.contact.instanceMatrix.needsUpdate = true;

    // Münzen: drehen sich als Welle, ab und zu blitzt eine auf
    const near = playerS + this.reach * 0.7;
    for (const c of coins) {
      if (c.taken || c.s > max || c.s < playerS - 12) continue;
      const a = this.spin + c.s * 0.12;
      const y = c.y + Math.sin(this.spin * 0.9 + c.s * 0.5) * 0.06;
      tmpQ.setFromAxisAngle(UP, a);
      tmpM.compose(tmpP.set(LANE_X[c.lane], y, -c.s), tmpQ, tmpS.set(1, 1, 1));
      (c.s < near ? this.coinNear : this.coinFar).add(tmpM);
      const g = Math.sin(this.spin * 1.35 + c.s * 2.37 + c.lane * 4.1);
      if (g > 0.975 && c.s < playerS + 60) {
        const k = (g - 0.975) * 40;
        this.halos.add(LANE_X[c.lane] + 0.14, y + 0.17, -c.s + 0.1, 0.42 * k, 2.2 * k, 1.8 * k, 1.0 * k, 1);
      }
    }
    // eingesammelte Münzen: hoch, größer, weg – vom Magneten gezogene fliegen im Bogen zur Figur
    this.pops = this.pops.filter((p) => (p.t += dt) < (p.magnet ? MAGNET_TIME : POP_TIME));
    for (const p of this.pops) {
      tmpQ.setFromAxisAngle(UP, this.spin * 4);
      if (p.magnet) {
        const k = p.t / MAGNET_TIME;
        const e = k * k * (3 - 2 * k);
        const sc = 1 - 0.55 * k * k;
        tmpP.set(p.x + (player.x - p.x) * e, p.y + (player.y + 1.0 - p.y) * e + Math.sin(k * Math.PI) * 0.5, p.z + (-playerS - p.z) * e);
        tmpM.compose(tmpP, tmpQ, tmpS.set(sc, sc, sc));
        const g = Math.sin(k * Math.PI) * 0.9;
        this.halos.add(tmpP.x, tmpP.y, tmpP.z, 0.5, 0.7 * g, 0.45 * g, 0.1 * g);
      } else {
        const k = p.t / POP_TIME;
        // springt hoch, läuft ein Stück mit und verschwindet im Glanz
        const sc = (1 + 0.35 * Math.sin(k * Math.PI)) * (1 - k ** 4);
        tmpQ.setFromAxisAngle(UP, this.spin * 4 + k * 9);
        tmpM.compose(tmpP.set(p.x, p.y + 2.1 * k * (1.6 - k * 0.6) * 0.75, p.z + (-playerS - 0.6 - p.z) * Math.min(1, k * 1.4) - k * 1.4), tmpQ, tmpS.set(sc, sc, sc));
        const g = Math.sin(k * Math.PI);
        this.halos.add(tmpP.x, tmpP.y, tmpP.z, 0.55, 0.6 * g, 0.38 * g, 0.08 * g);
      }
      this.coinNear.add(tmpM);
    }
    this.coinNear.end();
    this.coinFar.end();
  }
}
