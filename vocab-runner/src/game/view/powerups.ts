// Power-ups auf der Strecke: ein Schmuckstück in einer Glaskugel, darum ein Messingring, darunter ein Lichtkreis.
// Gleiche Teile teilen sich je einen Zeichenaufruf.
import {
  AdditiveBlending,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { LANE_X, POWER_KINDS, VIEW_AHEAD, type PowerKind } from '../config';
import type { PowerUp } from '../track';
import { Batch } from './batch';
import type { Halos } from './halos';
import { buildPower, ringGeo } from './models/powerups';
import { contactGeometry, type PropMaterials } from './props';
import { BEND_GLSL, FOG_GLSL, LIGHT_GLSL, register, shared } from './shading';

/** Farben der Power-ups (gleich in Welt und Anzeige). */
export const POWER_COLOR: Record<PowerKind, number> = {
  magnet: 0xff453a,
  shield: 0x2f9bff,
  double: 0xffc21a,
  boost: 0xb45cff,
  hammer: 0x14b8a6,
};

/** dieselben Farben als Licht */
export const POWER_LIGHT: Record<PowerKind, Color> = {
  magnet: new Color(1.0, 0.16, 0.1),
  shield: new Color(0.12, 0.5, 1.15),
  double: new Color(1.15, 0.68, 0.12),
  boost: new Color(0.62, 0.22, 1.15),
  hammer: new Color(0.06, 0.92, 0.78),
};

/** Glaskugel: spiegelt den Himmel, färbt den Rand, bleibt in der Mitte klar. */
export function orbMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
varying vec3 vN, vP, vW, vC, vL;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vL = normalize(position);
  vN = mat3(modelMatrix) * mat3(instanceMatrix) * vL;
  vC = instanceColor;
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vN, vP, vW, vC, vL;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float f = pow(1.0 - ndv, 2.6);
  Light L = lightAt(vW, n);
  vec3 r = reflect(-v, n);
  vec3 env = textureLod(uEnv, r, 1.2).rgb * L.open + uTube * (0.25 * L.inside);
  // schimmernde Bänder wandern unter der Oberfläche
  float b = 0.5 + 0.5 * sin(vL.y * 9.0 + 2.6 * sin(atan(vL.z, vL.x) * 2.0 + uTime * 1.1) - uTime * 1.6);
  vec3 h = normalize(uSunDir + v);
  // Glanzlicht wie ein kleines Fenster oben links
  vec3 q = reflect(-v, n);
  vec2 wq = vec2(dot(q, normalize(cross(v, vec3(0.0, 1.0, 0.0)))), q.y);
  float win = smoothstep(0.10, 0.05, abs(wq.x - 0.42)) * smoothstep(0.11, 0.06, abs(wq.y - 0.72)) * 0.9;
  float spec = pow(max(dot(n, h), 0.0), 1600.0) * 4.0 * L.sun + win;
  float rim = smoothstep(0.55, 0.95, 1.0 - ndv);
  vec3 col = env * (0.02 + 0.6 * f) + (vC * (f * (0.95 + 0.7 * b) + 0.55 * rim + 0.012) + vec3(1.0, 0.97, 0.9) * spec) * steady();
  float a = clamp(0.02 + 0.5 * f + 0.25 * rim, 0.0, 0.8);
  vec4 o = finish(mix(col / max(a, 0.001), vFog.rgb, vFog.a));
  gl_FragColor = vec4(o.rgb * a, a);
}`,
    }),
  );
}

/** Lichtkreis am Boden mit wanderndem Strichmuster. */
function discMaterial(): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
${BEND_GLSL}
varying vec2 vQ;
varying vec3 vP, vC;
void main() {
  vQ = position.xz * 2.0;
  vC = instanceColor;
  vP = bendWorld((modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz);
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vP, vC;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float an = atan(vQ.y, vQ.x);
  float glow = exp(-r * r * 4.0) * 0.55;
  float ring = smoothstep(0.045, 0.0, abs(r - 0.70)) * smoothstep(-0.2, 0.25, sin(an * 6.0 + uTime * 1.7));
  float thin = smoothstep(0.02, 0.0, abs(r - 0.84)) * 0.6;
  float pulse = fract(uTime * 0.55);
  float wave = smoothstep(0.10, 0.0, abs(r - pulse)) * (1.0 - pulse) * 0.5;
  float a = (glow + ring + thin + wave) * exp(-length(vP - cameraPosition) * 0.01);
#ifdef DIRECT
  a *= 0.7;
#endif
  gl_FragColor = vec4(vC * (a * 1.25 * steadyAdd()), 1.0);
}`,
    }),
  );
}

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3();
const tmpE = new Euler();

/** Instanzen mit eigener Farbe. */
class Colored {
  readonly mesh: InstancedMesh;
  private n = 0;
  constructor(geo: BufferGeometry, mat: Material, readonly cap: number, order: number) {
    this.mesh = new InstancedMesh(geo, mat, cap);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = order;
  }
  begin() {
    this.n = 0;
  }
  add(m: Matrix4, c: Color, k = 1) {
    if (this.n >= this.cap) return;
    this.mesh.setMatrixAt(this.n, m);
    const a = this.mesh.instanceColor!.array as Float32Array;
    a[this.n * 3] = c.r * k;
    a[this.n * 3 + 1] = c.g * k;
    a[this.n * 3 + 2] = c.b * k;
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

interface Pop {
  kind: PowerKind;
  x: number;
  y: number;
  z: number;
  t: number;
}
const POP = 0.42;

/** Power-ups auf der Strecke. */
export class PowerItems {
  readonly group = new Group();
  private items = new Map<PowerKind, Batch>();
  private rings: Batch;
  private orbs: Colored;
  private discs: Colored;
  private pops: Pop[] = [];
  private time = 0;

  constructor(
    mats: PropMaterials,
    private halos: Halos,
  ) {
    for (const k of POWER_KINDS) {
      const p = buildPower(k);
      const parts: [BufferGeometry, Material][] = [];
      if (p.solid) parts.push([p.solid.build(), mats.solid]);
      if (p.gold) parts.push([p.gold.build(), mats.gold]);
      if (p.sign) parts.push([p.sign.build(), mats.sign]);
      const b = new Batch(parts, 6, parts[0][0]);
      this.items.set(k, b);
      this.group.add(...b.meshes);
    }
    this.rings = new Batch([[ringGeo().build(), mats.solid]], 12);
    this.orbs = new Colored(new SphereGeometry(0.5, 30, 20), orbMaterial(), 12, 6);
    this.discs = new Colored(contactGeometry(), discMaterial(), 12, 2);
    this.group.add(...this.rings.meshes, this.orbs.mesh, this.discs.mesh);
  }

  /** Eingesammelt: Die Kugel platzt auf, das Schmuckstück fliegt zur Figur. */
  pop(p: PowerUp) {
    this.pops.push({ kind: p.kind, x: LANE_X[p.lane], y: p.y, z: -p.s, t: 0 });
  }

  update(dt: number, playerS: number, items: PowerUp[], player = { x: 0, y: 0 }) {
    this.time += dt;
    const t = this.time;
    for (const b of this.items.values()) b.begin();
    this.rings.begin();
    this.orbs.begin();
    this.discs.begin();
    const max = playerS + VIEW_AHEAD;
    for (const p of items) {
      if (p.taken || p.s > max || p.s < playerS - 12) continue;
      const c = POWER_LIGHT[p.kind];
      const x = LANE_X[p.lane];
      const y = p.y + 0.08 + Math.sin(t * 2.0 + p.s * 0.37) * 0.09;
      const z = -p.s;
      // etwas größer als eine Münze, damit es auf dem Handy schon von weitem auffällt
      // dreht sich, zeigt aber die meiste Zeit seine Vorderseite
      const turn = t * 1.5 + p.s;
      tmpQ.setFromEuler(tmpE.set(-0.3 + Math.sin(t * 1.3 + p.s) * 0.1, turn - Math.sin(turn * 2) * 0.42, 0));
      this.items.get(p.kind)!.add(tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.setScalar(1.62)));
      tmpQ.setFromEuler(tmpE.set(0.42 + Math.sin(t * 0.9) * 0.25, t * -1.1, Math.sin(t * 0.7 + 1) * 0.35));
      this.rings.add(tmpM.compose(tmpP, tmpQ, tmpS.setScalar(1.36)));
      this.orbs.add(tmpM.compose(tmpP, tmpQ.identity(), tmpS.setScalar(1.42 + Math.sin(t * 3.1 + p.s) * 0.04)), c);
      this.discs.add(tmpM.compose(tmpP.set(x, 0.05, z), tmpQ, tmpS.set(2.2, 1, 2.2)), c);
      // Lichthof hinter der Kugel: sie hebt sich vom Boden ab, das Schmuckstück bleibt klar erkennbar
      this.halos.add(x, y - 0.35, z - 1.3, 1.7, c.r * 0.34, c.g * 0.34, c.b * 0.34);
    }
    this.pops = this.pops.filter((p) => (p.t += dt) < POP);
    for (const p of this.pops) {
      const k = p.t / POP;
      const e = 1 - (1 - k) * (1 - k);
      const c = POWER_LIGHT[p.kind];
      // Schmuckstück wirbelt zur Brust der Figur, die Kugel dehnt sich und vergeht
      tmpQ.setFromEuler(tmpE.set(0, t * 2 + k * 9, 0));
      const s = 1.62 * (1 - k * k * 0.75);
      tmpP.set(p.x + (player.x - p.x) * e, p.y + (player.y + 1.15 - p.y) * e + Math.sin(k * Math.PI) * 0.55, p.z + (-playerS - p.z - 0.2) * e);
      this.items.get(p.kind)!.add(tmpM.compose(tmpP, tmpQ, tmpS.setScalar(s)));
      this.halos.add(tmpP.x, tmpP.y, tmpP.z, 1.3 * (1 - k * 0.5), c.r * 1.2, c.g * 1.2, c.b * 1.2);
      this.orbs.add(tmpM.compose(tmpP, tmpQ.identity(), tmpS.setScalar(1.36 + e * 1.5)), c, 1.6 * (1 - k) * (1 - k));
    }
    for (const b of this.items.values()) b.end();
    this.rings.end();
    this.orbs.end();
    this.discs.end();
  }
}
