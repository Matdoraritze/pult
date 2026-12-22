// Goldene 3D-Zahlen in der Welt: große Serie (10, 20, 30 …) und „×2“ beim Münz-Multiplikator.
// Die Formen stammen aus grafik/figur/ziffern.py: weicher Goldstrang mit farbigem Emaillerand.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, Euler } from 'three';
import { clamp, smoothstep } from '../util';
import { fetchFigure, unpack } from './figur/datei';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';
import { CAST_MOVING } from './shadows';

export interface DigitHeader {
  lo: [number, number, number];
  scale: number;
  /** Zeichen → [erster Eintrag, Anzahl der Einträge, halbe Breite] */
  glyphs: Record<string, [number, number, number]>;
  vertices: number;
  indices: number;
  vbytes: number;
  ibytes: number;
}

export interface Digits {
  head: DigitHeader;
  glyphs: Record<string, BufferGeometry>;
}

/** Datei entpacken (auch für Tests ohne Grafikkarte). */
export async function decodeDigits(buf: ArrayBuffer): Promise<Digits> {
  const { head, raw, idx } = await unpack<DigitHeader>(buf);
  const n = head.vertices;
  const src = new DataView(raw.buffer);
  const pos = new Uint16Array(n * 4);
  const nrm = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 4 + k] = src.getUint16(i * 24 + k * 2, true);
      nrm[i * 4 + k] = src.getInt8(i * 24 + 8 + k);
    }
    // w: 0 = Gold, 1 = Emaillerand
    nrm[i * 4 + 3] = raw[i * 24 + 16] ? 127 : 0;
  }
  const p = new BufferAttribute(pos, 4, true);
  const q = new BufferAttribute(nrm, 4, true);
  const index = new BufferAttribute(idx, 1);
  const glyphs: Record<string, BufferGeometry> = {};
  for (const [ch, [first, count]] of Object.entries(head.glyphs)) {
    const g = new BufferGeometry();
    g.setAttribute('position', p);
    g.setAttribute('aNrm', q);
    g.setIndex(index);
    g.setDrawRange(first, count);
    glyphs[ch] = g;
  }
  return { head, glyphs };
}

function goldMaterial(u: Record<string, { value: unknown }>): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(u),
      vertexShader: /* glsl */ `
${BEND_GLSL}
attribute vec4 aNrm;
varying vec3 vP, vW, vN;
varying vec2 vL;
varying float vK;
uniform vec4 uBox;
void main() {
  vL = position.xy * uBox.w + uBox.xy;
  vec4 w = modelMatrix * vec4(position.xyz, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vN = mat3(modelMatrix) * aNrm.xyz;
  vK = aNrm.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform vec3 uRim;
uniform float uGlint, uHeat;
varying vec3 vP, vW, vN;
varying vec2 vL;
varying float vK;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  vec3 r = reflect(-v, n);
  float fr = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
  // Studio: heller Himmel oben, warmer Boden, eine scharfe Horizontlinie wie auf poliertem Metall
  float up = r.y;
  vec3 sky = mix(vec3(0.95, 0.83, 0.58), vec3(1.25, 1.16, 0.98), smoothstep(0.0, 0.9, up));
  vec3 ground = mix(vec3(0.30, 0.13, 0.03), vec3(0.72, 0.40, 0.12), smoothstep(-0.1, -0.9, up));
  vec3 env = mix(ground, sky, smoothstep(-0.06, 0.10, up + 0.08 * sin(r.x * 5.0)));
  env += vec3(2.4, 2.1, 1.6) * smoothstep(0.86, 0.985, dot(r, normalize(vec3(-0.45, 0.62, 0.64))));
  env += vec3(1.1, 0.9, 0.6) * smoothstep(0.90, 0.99, dot(r, normalize(vec3(0.62, 0.25, 0.74))));
  vec3 col;
  float line = vL.x + vL.y * 0.42 - uGlint;
  float glint = exp(-line * line * 90.0) + 0.5 * exp(-(line + 0.16) * (line + 0.16) * 700.0);
  if (vK < 0.5) {
    vec3 gold = mix(vec3(1.0, 0.50, 0.10), vec3(1.0, 0.80, 0.32), smoothstep(-0.42, 0.34, vL.y));
    col = env * mix(gold, vec3(1.0, 0.94, 0.8), fr * 0.7);
    col += gold * 0.10;
    col += vec3(2.6, 2.3, 1.7) * glint * (0.35 + 0.65 * n.z);
  } else {
    float d = max(0.0, dot(n, normalize(vec3(-0.3, 0.8, 0.5))));
    col = uRim * (0.45 + 0.75 * d) + env * (0.05 + 0.5 * fr);
    col += uRim * glint * 1.5;
  }
  col *= 1.0 + uHeat * 1.6;
  float td = tunnelDepth(vW);
  col *= mix(0.78, 1.0, daylight(td));
  gl_FragColor = finish(col);
}`,
    }),
  );
}

/** Strahlenkranz hinter der Zahl: weiche Lichtkeile, die sich langsam drehen. */
function rayMaterial(u: Record<string, { value: unknown }>): ShaderMaterial {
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
varying vec2 vQ;
void main() {
  vQ = position.xy * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(bendWorld((modelMatrix * vec4(position, 1.0)).xyz), 1.0);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform vec3 uRay;
uniform float uOn, uTurn;
varying vec2 vQ;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float a = atan(vQ.y, vQ.x);
  float k = 0.5 + 0.5 * sin(a * 9.0 + uTurn);
  float j = 0.5 + 0.5 * sin(a * 5.0 - uTurn * 0.7 + 1.0);
  float rays = smoothstep(0.35, 1.0, k) * 0.75 + smoothstep(0.55, 1.0, j) * 0.45;
  float fall = (1.0 - r) * (1.0 - r);
  float glow = exp(-r * r * 7.0);
  float o = (rays * fall * smoothstep(0.05, 0.35, r) * 0.55 + glow * 0.42) * uOn;
#ifdef DIRECT
  o *= 0.6;
#endif
  gl_FragColor = vec4(uRay * o, 1.0);
}`,
    }),
  );
}

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpE = new Euler();
const tmpP = new Vector3();
const tmpS = new Vector3();

/** Federnder Einschwung 0 → 1 mit leichtem Überschwingen. */
export const spring = (t: number, dur: number) => {
  if (t <= 0) return 0;
  const k = t / dur;
  return k >= 1.8 ? 1 : 1 - Math.exp(-5.2 * k) * Math.cos(k * 7.2);
};

export interface NumberStyle {
  /** Farbe des Emaillerands */
  rim: number;
  /** Farbe des Strahlenkranzes */
  ray: [number, number, number];
}

/** Eine Zahl, die auftaucht, steht und wieder verschwindet. Zeiten in echten Sekunden. */
export class BigNumber {
  readonly group = new Group();
  private meshes: Mesh[] = [];
  private rays: Mesh;
  private u = { uRim: { value: new Color() }, uGlint: { value: -9 }, uHeat: { value: 0 }, uBox: { value: [0, 0, 0, 1] as number[] } };
  private ru = { uRay: { value: new Color() }, uOn: { value: 0 }, uTurn: { value: 0 } };
  private text = '';
  private t = -1;
  private hold = 1;
  private out = 0.5;
  private width = 1;
  private at: number[] = [];

  constructor(
    private digits: Digits,
    /** höchstens so viele Zeichen */
    max: number,
    private glow = true,
  ) {
    const mat = goldMaterial(this.u);
    this.u.uBox.value = [...digits.head.lo, digits.head.scale];
    for (let i = 0; i < max; i++) {
      const m = new Mesh(digits.glyphs['0'], mat);
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.visible = false;
      m.layers.enable(CAST_MOVING);
      this.meshes.push(m);
    }
    this.rays = new Mesh(new PlaneGeometry(1, 1), rayMaterial(this.ru));
    this.rays.renderOrder = 6;
    this.rays.frustumCulled = false;
    this.rays.matrixAutoUpdate = false;
    this.rays.visible = false;
    this.group.add(...this.meshes, this.rays);
  }

  get running() {
    return this.t >= 0;
  }

  /** @param hold so lange steht die Zahl @param out so lange braucht sie zum Verschwinden */
  show(text: string, style: NumberStyle, hold: number, out: number) {
    this.text = [...text].filter((c) => this.digits.glyphs[c]).join('');
    this.t = 0;
    this.hold = hold;
    this.out = out;
    this.u.uRim.value.setHex(style.rim);
    this.ru.uRay.value.setRGB(...style.ray);
    // Zeichen nebeneinander: halbe Breiten, etwas ineinandergerückt
    const half = [...this.text].map((c) => this.digits.head.glyphs[c][2]);
    this.at = [];
    let x = 0;
    half.forEach((w, i) => {
      x += i ? half[i - 1] + w - 0.045 : 0;
      this.at.push(x);
    });
    const l = -half[0];
    const r = x + half[half.length - 1];
    this.at = this.at.map((v) => v - (l + r) / 2);
    this.width = r - l;
    this.meshes.forEach((m, i) => {
      if (i < this.text.length) m.geometry = this.digits.glyphs[this.text[i]];
    });
  }

  stop() {
    this.t = -1;
    for (const m of this.meshes) m.visible = false;
    this.rays.visible = false;
  }

  /**
   * @param room  so breit darf die Zahl höchstens werden (Meter)
   * @param size  gewünschte Höhe (Meter)
   * @param yaw   Drehung zur Kamera hin
   */
  update(dt: number, x: number, y: number, z: number, size: number, room: number, yaw: number) {
    if (this.t < 0) return;
    this.t += dt;
    const t = this.t;
    const n = this.text.length;
    const into = 0.34 + n * 0.07;
    const end = into + this.hold;
    if (t > end + this.out) {
      this.stop();
      return;
    }
    const s = size * Math.min(1, room / (this.width * size));
    const { lo, scale } = this.digits.head;
    // Glanz läuft zweimal über die Zahl, beim Erscheinen glüht sie kurz auf
    const sweep = (from: number, dur: number) => (t > from && t < from + dur ? ((t - from) / dur) * 2.4 - 1.2 : null);
    this.u.uGlint.value = sweep(into * 0.7, 0.5) ?? sweep(into + this.hold * 0.62, 0.55) ?? -9;
    this.u.uHeat.value = Math.exp(-Math.max(0, t - 0.05) * 5) + smoothstep(end, end + this.out * 0.7, t) * 0.5;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    for (let i = 0; i < this.meshes.length; i++) {
      const m = this.meshes[i];
      m.visible = i < n;
      if (i >= n) continue;
      const ti = t - 0.04 - i * 0.07;
      const k = spring(ti, 0.42);
      // Abgang: nacheinander eine Vierteldrehung, dann klein und nach oben davon
      const o = clamp((t - end - i * 0.05) / (this.out - n * 0.05), 0, 1);
      const go = o * o;
      const spin = (1 - clamp(ti / 0.5, 0, 1)) ** 3 * -5.2 + go * 4.2;
      const bob = Math.sin(t * 2.6 + i * 0.9) * 0.03;
      const px = this.at[i] * s * (0.55 + 0.45 * k);
      tmpP.set(x + px * cy, y + (k - 1) * 0.9 + bob + go * 1.3, z - px * sy - go * 2.4);
      tmpQ.setFromEuler(tmpE.set(-0.06 + Math.sin(t * 1.9 + i) * 0.05, yaw + spin + Math.sin(t * 1.6 + i * 0.8) * 0.12, Math.sin(t * 2.1 + i * 1.7) * 0.035));
      const g = Math.max(0.0001, s * k * (1 - go));
      // beim Ankommen kurz gestaucht und wieder lang
      const squash = 1 + Math.exp(-Math.max(0, ti) * 9) * 0.35 * Math.sin(ti * 26);
      m.matrix.compose(tmpP, tmpQ, tmpS.set(g / Math.sqrt(Math.abs(squash) || 1), g * squash, g));
      m.matrix.multiply(tmpM.makeScale(scale, scale, scale).setPosition(lo[0], lo[1], lo[2]));
      m.matrixWorldNeedsUpdate = true;
    }
    const on = smoothstep(0, 0.25, t) * (1 - smoothstep(end, end + this.out * 0.8, t));
    this.rays.visible = this.glow && on > 0.01;
    if (this.rays.visible) {
      this.ru.uOn.value = on;
      this.ru.uTurn.value = t * 0.9;
      const w = Math.max(size * 2.5, this.width * s * 1.9) * (0.7 + 0.3 * spring(t, 0.5));
      this.rays.matrix.compose(tmpP.set(x - sy * -0.35, y, z - cy * 0.35), tmpQ.setFromEuler(tmpE.set(0, yaw, 0)), tmpS.set(w, w, 1));
      this.rays.matrixWorldNeedsUpdate = true;
    }
  }
}

let cached: Promise<Digits> | null = null;
export const loadDigits = () => (cached ??= fetchFigure('ziffern').then(decodeDigits));
