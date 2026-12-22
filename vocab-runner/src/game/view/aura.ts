// Sichtbare Wirkung der Power-ups an der Figur: Energiehülle (Schild), Feldlinien (Magnet), kreisende Münzen
// (Verdoppler), Leuchtspuren (Boost). Jede Wirkung ist nur so lange zu sehen, wie das Power-up wirklich arbeitet.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  Group,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import type { PowerKind } from '../config';
import { clamp, damp, smoothstep } from '../util';
import { Batch } from './batch';
import type { Halos } from './halos';
import { coinGeo } from './models/coin';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';
import { Trails } from './trails';

export interface AuraInput {
  dt: number;
  x: number;
  y: number;
  z: number;
  sliding: boolean;
  /** Restzeit je Power-up (0 = aus). */
  power: Record<PowerKind, number>;
  /** Anfangspunkte der Leuchtspuren (Schuhe, Hände) */
  heads: readonly Vector3[];
}

/** Energiehülle mit Wabenmuster: baut sich von unten auf, Treffer laufen als Welle darüber. */
function shieldMaterial(u: Record<string, { value: unknown }>): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(u),
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
${BEND_GLSL}
varying vec3 vL, vN, vP, vW;
void main() {
  vL = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  // Normale eines gestreckten Körpers
  vN = normalize(mat3(modelMatrix) * (vL / vec3(dot(modelMatrix[0], modelMatrix[0]), dot(modelMatrix[1], modelMatrix[1]), dot(modelMatrix[2], modelMatrix[2]))));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform float uOn, uBreak, uWarn, uHit;
uniform vec3 uHitDir;
varying vec3 vL, vN, vP, vW;
/** Abstand zum Wabenrand (0 = Rand) und Kennung der Wabe */
vec3 hex(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  vec3 r = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec3(h.xy, 0.0) : vec3(h.zw, 1.0);
  vec2 a = abs(r.xy);
  float d = 0.5 - max(dot(a, s * 0.5), a.x);
  vec2 id = r.z < 0.5 ? c.xy : c.zw + 0.5;
  return vec3(d, fract(sin(dot(id, vec2(41.3, 289.1))) * 43758.5453), 0.0);
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  float ndv = abs(dot(n, v));
  float f = pow(1.0 - ndv, 2.4);
  // Waben auf der Kugel (Zylinderlage, an den Polen ausgeblendet)
  vec2 uv = vec2(atan(vL.z, vL.x) / 6.2831853 * 20.0, asin(clamp(vL.y, -1.0, 1.0)) * 3.6);
  vec3 h = hex(uv);
  float pole = smoothstep(0.95, 0.7, abs(vL.y));
  float line = smoothstep(0.075, 0.015, h.x) * pole;
  float cell = smoothstep(0.75, 1.0, sin(uTime * 1.7 + h.y * 40.0)) * pole;
  // Aufbau: eine helle Kante wandert nach oben, dahinter steht die Hülle
  float edge = uOn * 2.5 - 1.2 - vL.y;
  float built = smoothstep(0.0, 0.12, edge);
  float front = exp(-abs(edge) * 14.0) * step(uOn, 0.999);
  // Treffer: Welle vom Aufprallpunkt aus
  float ang = acos(clamp(dot(vL, uHitDir), -1.0, 1.0));
  float ripple = uHit > 0.0 ? exp(-pow((ang - (1.0 - uHit) * 3.4) * 4.0, 2.0)) * uHit : 0.0;
  float sweep = exp(-pow(fract(vL.y * 0.25 - uTime * 0.16) * 7.0 - 1.0, 2.0));
  vec3 base = vec3(0.10, 0.52, 1.25);
  vec3 r = reflect(-v, n);
  float td = tunnelDepth(vW);
  vec3 env = textureLod(uEnv, r, 1.5).rgb * daylight(td);
  vec3 hv = normalize(uSunDir + v);
  float spec = pow(max(dot(n, hv), 0.0), 160.0) * 3.5 + pow(max(dot(n, normalize(vec3(-0.4, 0.7, 0.6))), 0.0), 50.0) * 0.45;
  float glow = f * 1.35 + 0.045 + line * (0.16 + 0.75 * f + 0.6 * sweep + 1.8 * ripple) + cell * 0.12 + ripple * 0.7;
  vec3 col = base * glow + vec3(0.65, 0.9, 1.0) * (line * ripple * 1.6 + front * 2.2) + env * f * 0.35 + vec3(0.9, 0.97, 1.0) * spec;
  float a = clamp(0.06 + 0.42 * f + line * 0.10, 0.0, 0.7);
  float k = built * uWarn;
  // Zerspringen: Wabe für Wabe verschwindet
  k *= 1.0 - smoothstep(h.y * 0.7, h.y * 0.7 + 0.3, uBreak);
  col += base * uBreak * 1.5 * step(0.001, uBreak);
  if (k + front <= 0.003) discard;
  vec4 o = finish(col);
  gl_FragColor = vec4(o.rgb * max(k, front * step(uBreak, 0.0)), a * k);
}`,
    }),
  );
}

/** Magnetfeldlinien: Schleifen vom Kopf zu den Füßen, auf denen Licht wandert. */
function fieldMaterial(u: Record<string, { value: unknown }>): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(u),
      transparent: true,
      depthWrite: false,
      side: 2,
      forceSinglePass: true,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
${BEND_GLSL}
attribute vec3 aDir;
attribute vec3 aInfo;
uniform float uOn, uSpin;
varying vec3 vI;
varying vec3 vP;
void main() {
  vI = aInfo;
  float a = uSpin + aInfo.z * 0.0;
  float c = cos(a), s = sin(a);
  mat3 rot = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 p = (modelMatrix * vec4(rot * position * mix(0.35, 1.0, uOn), 1.0)).xyz;
  vec3 d = rot * aDir;
  p = bendWorld(p);
  vec3 side = normalize(cross(d, normalize(cameraPosition - p)) + 1e-4);
  p += side * aInfo.y * 0.022;
  vP = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform float uOn, uWarn;
varying vec3 vI;
varying vec3 vP;
void main() {
  float run = fract(vI.x * 1.5 - uTime * 0.9 + vI.z * 0.37);
  float dash = smoothstep(0.0, 0.5, run) * smoothstep(1.0, 0.9, run);
  float ends = smoothstep(0.0, 0.12, vI.x) * smoothstep(1.0, 0.88, vI.x);
  float a = exp(-vI.y * vI.y * 3.0) * (0.10 + 0.95 * dash) * ends * uOn * uWarn;
#ifdef DIRECT
  a *= 0.6;
#endif
  gl_FragColor = vec4(mix(vec3(1.7, 0.25, 0.16), vec3(0.45, 0.65, 1.9), vI.x) * a, 1.0);
}`,
    }),
  );
}

function fieldGeometry(lines: number, seg: number): BufferGeometry {
  const pos: number[] = [];
  const dir: number[] = [];
  const info: number[] = [];
  const idx: number[] = [];
  for (let l = 0; l < lines; l++) {
    const az = (l / lines) * Math.PI * 2;
    const R = l % 2 ? 1.05 : 0.78;
    const pt = (i: number) => {
      // Dipolfeld: r = R · sin²θ
      const th = (0.1 + 0.8 * (i / seg)) * Math.PI;
      const r = R * Math.sin(th) ** 2;
      return new Vector3(Math.cos(az) * r * Math.sin(th), 1.25 * r * Math.cos(th) * 1.7 + 0.95, Math.sin(az) * r * Math.sin(th));
    };
    for (let i = 0; i <= seg; i++) {
      const p = pt(i);
      const d = pt(Math.min(seg, i + 1)).sub(pt(Math.max(0, i - 1))).normalize();
      const v = pos.length / 3;
      for (const e of [-1, 1]) {
        pos.push(p.x, p.y, p.z);
        dir.push(d.x, d.y, d.z);
        info.push(i / seg, e, l);
      }
      if (i < seg) idx.push(v, v + 1, v + 3, v, v + 3, v + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aDir', new BufferAttribute(new Float32Array(dir), 3));
  g.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 3));
  g.setIndex(idx);
  return g;
}

const BOOST = new Color(0.8, 0.3, 1.7);
const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3();
const UP = new Vector3(0, 1, 0);

export class PowerAura {
  readonly group = new Group();
  private shield: Mesh;
  private su = { uOn: { value: 0 }, uBreak: { value: 0 }, uWarn: { value: 1 }, uHit: { value: 0 }, uHitDir: { value: new Vector3(0, 0, -1) } };
  private field: Mesh;
  private fu = { uOn: { value: 0 }, uWarn: { value: 1 }, uSpin: { value: 0 } };
  private coins: Batch;
  private coinOn = 0;
  readonly trails = new Trails(4);
  private boostOn = 0;
  private time = 0;
  private breaking = 0;
  private place = new Vector3(0, 0.95, 0);
  private size = new Vector3(0.9, 1.16, 0.9);

  constructor(
    gold: Material,
    private halos: Halos,
  ) {
    this.shield = new Mesh(new SphereGeometry(1, 36, 24), shieldMaterial(this.su));
    this.shield.renderOrder = 9;
    this.field = new Mesh(fieldGeometry(8, 26), fieldMaterial(this.fu));
    this.field.renderOrder = 7;
    this.coins = new Batch([[coinGeo(true).build(), gold]], 6, false);
    for (const m of [this.shield, this.field]) {
      m.visible = false;
      m.frustumCulled = false;
    }
    this.group.add(this.shield, this.field, ...this.coins.meshes, this.trails.mesh);
  }

  /** Schild hat einen Aufprall abgefangen: Welle über die Hülle, dann zerspringt sie. */
  shatter() {
    this.breaking = 0.0001;
    this.su.uHit.value = 1;
    this.su.uHitDir.value.set(0, 0.1, -1).normalize();
  }

  update(p: AuraInput) {
    const dt = p.dt;
    this.time += dt;
    const t = this.time;
    const warn = (left: number) => (left > 0 && left < 3 ? 0.55 + 0.45 * Math.cos(left * 12) : 1);

    // Hülle: umschließt die Figur auch beim Rutschen
    const sh = p.power.shield;
    if (this.breaking > 0) {
      this.breaking += dt * 2.6;
      if (this.breaking >= 1) {
        this.breaking = 0;
        this.su.uOn.value = 0;
      }
    } else this.su.uOn.value = clamp(this.su.uOn.value + (sh > 0 ? dt * 1.9 : -dt * 3), 0, 1);
    this.su.uBreak.value = this.breaking;
    this.su.uHit.value = Math.max(0, this.su.uHit.value - dt * 1.9);
    this.su.uWarn.value = this.breaking > 0 ? 1 : warn(sh);
    this.shield.visible = this.su.uOn.value > 0.005;
    const slide = p.sliding ? 1 : 0;
    this.place.set(0, damp(this.place.y, slide ? 0.55 : 0.95, 16, dt), damp(this.place.z, slide ? 0.12 : 0, 16, dt));
    this.size.set(damp(this.size.x, slide ? 1.05 : 0.9, 16, dt), damp(this.size.y, slide ? 0.7 : 1.16, 16, dt), damp(this.size.z, slide ? 1.3 : 0.9, 16, dt));
    if (this.shield.visible) {
      const pulse = (1 + Math.sin(t * 3) * 0.012) * (1 + this.breaking * 0.45);
      this.shield.position.set(p.x, p.y + this.place.y, p.z + this.place.z);
      this.shield.scale.copy(this.size).multiplyScalar(pulse);
    }

    // Magnetfeld
    const mg = p.power.magnet;
    this.fu.uOn.value = damp(this.fu.uOn.value, mg > 0 ? 1 : 0, 6, dt);
    this.fu.uWarn.value = warn(mg);
    this.fu.uSpin.value += dt * 0.9;
    this.field.visible = this.fu.uOn.value > 0.01;
    if (this.field.visible) {
      this.field.position.set(p.x, p.y + (p.sliding ? -0.25 : 0), p.z);
      this.field.scale.set(1, p.sliding ? 0.65 : 1, 1);
      const k = this.fu.uOn.value * this.fu.uWarn.value;
      this.halos.add(p.x, p.y + 1, p.z, 1.5, 0.28 * k, 0.06 * k, 0.05 * k);
    }

    // Münz-Verdoppler: drei Münzen kreisen um die Hüfte
    const db = p.power.double;
    this.coinOn = damp(this.coinOn, db > 0 ? 1 : 0, 7, dt);
    this.coins.begin();
    if (this.coinOn > 0.02) {
      const k = this.coinOn;
      const w = db > 0 && db < 3 ? 0.75 + 0.25 * Math.cos(db * 12) : 1;
      for (let i = 0; i < 3; i++) {
        const a = t * 3.4 + (i / 3) * Math.PI * 2;
        const r = 0.74 + 0.5 * (1 - k);
        tmpP.set(p.x + Math.cos(a) * r, p.y + (p.sliding ? 0.5 : 0.95) + Math.sin(a * 2 + t) * 0.1, p.z + Math.sin(a) * r);
        tmpQ.setFromAxisAngle(UP, -a * 1.6);
        this.coins.add(tmpM.compose(tmpP, tmpQ, tmpS.setScalar(0.42 * k * w)));
        this.halos.add(tmpP.x, tmpP.y, tmpP.z, 0.24, 0.75 * k, 0.5 * k, 0.14 * k);
      }
      this.halos.add(p.x, p.y + 1, p.z + 0.1, 1.3, 0.16 * k * w, 0.1 * k * w, 0.02 * k);
    }
    this.coins.end();

    // Boost: Bänder an Schuhen und Händen
    const bo = p.power.boost;
    this.boostOn = damp(this.boostOn, bo > 0 ? smoothstep(0, 0.8, bo) : 0, bo > 0 ? 5 : 4, dt);
    this.trails.update(dt, p.heads, this.boostOn, BOOST, 0.085);
    if (this.boostOn > 0.02) this.halos.add(p.x, p.y + 0.9, p.z + 0.2, 1.4, 0.22 * this.boostOn, 0.09 * this.boostOn, 0.42 * this.boostOn);
  }
}
