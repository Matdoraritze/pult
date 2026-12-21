// Power-ups in der Welt (schwebende, sich drehende Symbole in einer Leuchtblase) und ihre Wirkung an der Figur
// (Schutzblase, Magnetfeld, Funkenspur). Alles instanziert bzw. ein Netz je Effekt – wenige Draw Calls.
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Texture,
} from 'three';
import { LANE_X, POWER_KINDS, VIEW_AHEAD, type PowerKind } from '../config';
import type { PowerUp } from '../track';
import { clamp } from '../util';
import { GeoBuilder, at, rotZ } from './builder';

/** Farben der Power-ups (gleich in Welt und Anzeige). */
export const POWER_COLOR: Record<PowerKind, number> = {
  magnet: 0xff453a,
  shield: 0x0a84ff,
  double: 0xffc21a,
  boost: 0xbf5af2,
};

const SILVER = 0xe3e7ec;

function starShape(outer: number, inner: number, points = 5) {
  const s = new Shape();
  for (let i = 0; i <= points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  return s;
}

function shieldShape(k = 1) {
  const s = new Shape();
  s.moveTo(0, 0.3 * k);
  s.quadraticCurveTo(0.14 * k, 0.235 * k, 0.27 * k, 0.25 * k);
  s.lineTo(0.27 * k, 0.03 * k);
  s.quadraticCurveTo(0.25 * k, -0.2 * k, 0, -0.33 * k);
  s.quadraticCurveTo(-0.25 * k, -0.2 * k, -0.27 * k, 0.03 * k);
  s.lineTo(-0.27 * k, 0.25 * k);
  s.quadraticCurveTo(-0.14 * k, 0.235 * k, 0, 0.3 * k);
  return s;
}

function extrude(shape: Shape, depth: number, bevel = 0.018) {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Symbol je Power-up (Ursprung in der Mitte, Vorderseite zeigt nach +z). */
function emblem(kind: PowerKind): BufferGeometry {
  const b = new GeoBuilder();
  const c = POWER_COLOR[kind];
  switch (kind) {
    case 'magnet': {
      b.geometry(new TorusGeometry(0.19, 0.078, 10, 22, Math.PI), at(0, 0.02, 0, rotZ(Math.PI)), c);
      for (const x of [-0.19, 0.19]) {
        b.geometry(new CylinderGeometry(0.078, 0.078, 0.15, 14), at(x, 0.095, 0), c);
        b.geometry(new CylinderGeometry(0.081, 0.081, 0.1, 14), at(x, 0.22, 0), SILVER);
      }
      break;
    }
    case 'shield': {
      b.geometry(extrude(shieldShape(), 0.07), new Matrix4(), c);
      b.geometry(extrude(shieldShape(0.58), 0.05, 0.012), at(0, -0.01, 0.055), 0x8fd0ff);
      break;
    }
    case 'double': {
      const coin = (x: number, y: number, z: number) => {
        b.geometry(new CylinderGeometry(0.21, 0.21, 0.06, 24).rotateX(Math.PI / 2), at(x, y, z), 0xd9971c);
        b.geometry(new CylinderGeometry(0.165, 0.165, 0.075, 24).rotateX(Math.PI / 2), at(x, y, z), 0xf7c64a);
        b.geometry(new CylinderGeometry(0.07, 0.07, 0.085, 6).rotateX(Math.PI / 2), at(x, y, z), 0xffe58a);
      };
      coin(-0.1, -0.07, -0.05);
      coin(0.1, 0.08, 0.05);
      break;
    }
    case 'boost': {
      b.geometry(extrude(starShape(0.31, 0.135), 0.07), new Matrix4(), c);
      b.geometry(extrude(starShape(0.16, 0.07), 0.05, 0.01), at(0, 0, 0.055), 0xf1d6ff);
      break;
    }
  }
  return b.build();
}

/** Leuchtende Blase: Rand hell, Mitte fast durchsichtig (additiv, keine Sortierprobleme). */
function bubbleMaterial(color = 0xffffff) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { color: { value: new Color(color) }, strength: { value: 1 }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vY;
      uniform vec3 color;
      void main() {
        #ifdef USE_INSTANCING
          mat4 m = modelViewMatrix * instanceMatrix;
        #else
          mat4 m = modelViewMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #else
          vC = color;
        #endif
        vec4 mv = m * vec4(position, 1.0);
        vN = normalize(mat3(m) * normal);
        vV = normalize(-mv.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vY;
      uniform float strength; uniform float time;
      void main() {
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.2);
        float bands = 0.85 + 0.15 * sin(vY * 18.0 - time * 3.0);
        float a = (rim * 0.95 + 0.06) * bands * strength;
        gl_FragColor = vec4(vC * a, 1.0);
      }`,
  });
}

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3();
const UP = new Vector3(0, 1, 0);
const tmpC = new Color();

interface Pop {
  kind: PowerKind;
  x: number;
  y: number;
  z: number;
  t: number;
}

/** Power-ups auf der Strecke. */
export class PowerItems {
  readonly group = new Group();
  private meshes = new Map<PowerKind, InstancedMesh>();
  private bubbles: InstancedMesh;
  private glows: InstancedMesh;
  private bubbleMat = bubbleMaterial();
  private pops: Pop[] = [];
  private spin = 0;
  private time = 0;

  constructor(glow: Texture) {
    const mat = new MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: 0x777777, emissive: 0x202020 });
    for (const k of POWER_KINDS) {
      const m = new InstancedMesh(emblem(k), mat, 6);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      this.meshes.set(k, m);
      this.group.add(m);
    }
    this.bubbles = new InstancedMesh(new SphereGeometry(0.5, 22, 16), this.bubbleMat, 12);
    this.bubbles.instanceColor = new InstancedBufferAttribute(new Float32Array(12 * 3), 3).setUsage(DynamicDrawUsage);
    this.bubbles.instanceMatrix.setUsage(DynamicDrawUsage);
    this.bubbles.frustumCulled = false;
    this.bubbles.count = 0;
    this.bubbles.renderOrder = 6;
    const glowMat = new MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.75 });
    this.glows = new InstancedMesh(new PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), glowMat, 12);
    this.glows.instanceColor = new InstancedBufferAttribute(new Float32Array(12 * 3), 3).setUsage(DynamicDrawUsage);
    this.glows.instanceMatrix.setUsage(DynamicDrawUsage);
    this.glows.frustumCulled = false;
    this.glows.count = 0;
    this.glows.renderOrder = 1;
    this.group.add(this.bubbles, this.glows);
  }

  /** Eingesammelt: kurz aufblähen und verschwinden. */
  pop(p: PowerUp) {
    this.pops.push({ kind: p.kind, x: LANE_X[p.lane], y: p.y, z: -p.s, t: 0 });
  }

  update(dt: number, playerS: number, items: PowerUp[]) {
    this.spin += dt * 2.4;
    this.time += dt;
    this.bubbleMat.uniforms.time.value = this.time;
    const counts = new Map<PowerKind, number>(POWER_KINDS.map((k) => [k, 0]));
    let nb = 0;
    const max = playerS + VIEW_AHEAD;
    const place = (kind: PowerKind, x: number, y: number, z: number, scale: number, bubble: number) => {
      const m = this.meshes.get(kind)!;
      const n = counts.get(kind)!;
      if (n >= 6) return;
      tmpQ.setFromAxisAngle(UP, this.spin);
      tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(scale, scale, scale));
      m.setMatrixAt(n, tmpM);
      counts.set(kind, n + 1);
      if (nb < 12 && bubble > 0) {
        tmpQ.identity();
        tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.setScalar(bubble));
        this.bubbles.setMatrixAt(nb, tmpM);
        tmpC.setHex(POWER_COLOR[kind]);
        this.bubbles.setColorAt(nb, tmpC);
        tmpM.compose(tmpP.set(x, 0.05, z), tmpQ, tmpS.set(scale, 1, scale));
        this.glows.setMatrixAt(nb, tmpM);
        this.glows.setColorAt(nb, tmpC);
        nb++;
      }
    };
    for (const p of items) {
      if (p.taken || p.s > max || p.s < playerS - 12) continue;
      const bob = Math.sin(this.time * 2.2 + p.s * 0.37) * 0.09;
      // etwas größer als eine Münze, damit es auf dem Handy schon von weitem auffällt
      place(p.kind, LANE_X[p.lane], p.y + bob, -p.s, 1.3, 1.25 + Math.sin(this.time * 3.1 + p.s) * 0.05);
    }
    this.pops = this.pops.filter((p) => (p.t += dt) < 0.3);
    for (const p of this.pops) {
      const k = p.t / 0.3;
      const sc = (1 + k * 0.9) * (1 - k * k);
      place(p.kind, p.x, p.y + k * 0.8, p.z - k * 1.5, sc * 1.3, sc * 1.7);
    }
    for (const [k, m] of this.meshes) {
      m.count = counts.get(k)!;
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    }
    for (const m of [this.bubbles, this.glows]) {
      m.count = nb;
      m.visible = nb > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  /** Für die Vorab-Übersetzung der Shader: alles einmal sichtbar machen. */
  warm(): Group {
    const g = new Group();
    for (const k of POWER_KINDS) {
      const m = new InstancedMesh(this.meshes.get(k)!.geometry, this.meshes.get(k)!.material, 1);
      m.setMatrixAt(0, new Matrix4());
      g.add(m);
    }
    const b = new InstancedMesh(this.bubbles.geometry, this.bubbleMat, 1);
    b.instanceColor = new InstancedBufferAttribute(new Float32Array(3).fill(1), 3);
    b.setMatrixAt(0, new Matrix4());
    const gl = new InstancedMesh(this.glows.geometry, this.glows.material, 1);
    gl.instanceColor = new InstancedBufferAttribute(new Float32Array(3).fill(1), 3);
    gl.setMatrixAt(0, new Matrix4());
    g.add(b, gl);
    return g;
  }
}

export interface AuraInput {
  dt: number;
  x: number;
  y: number;
  z: number;
  sliding: boolean;
  /** Restzeit je Power-up (0 = aus). */
  power: Record<PowerKind, number>;
}

/** Sichtbare Wirkung aktiver Power-ups an der Figur. */
export class PowerAura {
  readonly group = new Group();
  private shield: Mesh;
  private shieldMat = bubbleMaterial(0x64d2ff);
  private rings: Mesh[] = [];
  private ringMat: MeshBasicMaterial;
  private time = 0;
  private shieldOn = 0;
  private magnetOn = 0;

  constructor() {
    this.shield = new Mesh(new SphereGeometry(1, 28, 18), this.shieldMat);
    this.shield.renderOrder = 7;
    this.shield.visible = false;
    this.ringMat = new MeshBasicMaterial({ color: POWER_COLOR.magnet, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.6 });
    const ringGeo = new RingGeometry(0.92, 1.0, 56).rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const r = new Mesh(ringGeo, this.ringMat.clone());
      r.renderOrder = 2;
      r.visible = false;
      this.rings.push(r);
      this.group.add(r);
    }
    this.group.add(this.shield);
  }

  update(p: AuraInput) {
    this.time += p.dt;
    // Schutzblase: blendet weich ein/aus, blinkt in den letzten 3 Sekunden
    const sh = p.power.shield;
    this.shieldOn = clamp(this.shieldOn + (sh > 0 ? 1 : -1) * p.dt * 5, 0, 1);
    this.shield.visible = this.shieldOn > 0.01;
    if (this.shield.visible) {
      const warn = sh > 0 && sh < 3 ? 0.55 + 0.45 * Math.cos(this.time * 14) : 1;
      this.shieldMat.uniforms.strength.value = this.shieldOn * warn;
      this.shieldMat.uniforms.time.value = this.time;
      const pulse = 1 + Math.sin(this.time * 4) * 0.025;
      if (p.sliding) {
        this.shield.position.set(p.x, p.y + 0.55, p.z + 0.1);
        this.shield.scale.set(1.05 * pulse, 0.68 * pulse, 1.25 * pulse);
      } else {
        this.shield.position.set(p.x, p.y + 0.95, p.z);
        this.shield.scale.set(0.86 * pulse, 1.12 * pulse, 0.86 * pulse);
      }
    }
    // Magnet: Ringwellen am Boden, die von der Figur weglaufen
    const mg = p.power.magnet;
    this.magnetOn = clamp(this.magnetOn + (mg > 0 ? 1 : -1) * p.dt * 4, 0, 1);
    this.rings.forEach((r, i) => {
      r.visible = this.magnetOn > 0.01;
      if (!r.visible) return;
      const k = (this.time * 0.9 + i / this.rings.length) % 1;
      const s = 0.8 + k * 3.2;
      r.position.set(p.x, 0.06, p.z);
      r.scale.set(s, 1, s);
      const warn = mg > 0 && mg < 3 ? 0.5 + 0.5 * Math.cos(this.time * 12) : 1;
      (r.material as MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.75 * this.magnetOn * warn;
    });
  }

  /** Für die Vorab-Übersetzung der Shader. */
  warm(): Group {
    const g = new Group();
    const s = new Mesh(this.shield.geometry, this.shieldMat);
    const r = new Mesh(this.rings[0].geometry, this.rings[0].material);
    g.add(s, r);
    return g;
  }
}

