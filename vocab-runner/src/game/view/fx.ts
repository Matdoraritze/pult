// Funken, Staub, Glanzpunkte und Druckwellen. Jedes Teilchen wird beim Entstehen einmal eingetragen, seine Bahn
// rechnet danach die Grafikkarte aus – so kosten auch viele Teilchen fast nichts, und alles ist ein Zeichenaufruf.
import {
  BufferAttribute,
  CustomBlending,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type Color,
} from 'three';
import type { PowerKind } from '../config';
import type { TrailId } from '../spuren';
import { POWER_LIGHT } from './powerups';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

type RGB = readonly [number, number, number];

/** Arten: Funke (Strich), Lichtpunkt, Staub, Stern, stehende Welle, Bodenwelle, Splitter */
const SPARK = 0;
/** Funke, der den Hintergrund etwas abdeckt */
const BURST = 0.25;
const GLOW = 1;
const DUST = 2;
const STAR = 3;
const WAVE = 4;
const GROUND = 5;
const SHARD = 6;
/** Papier (Konfetti), feste Scherben und Blätter: beleuchtet und deckend, alles andere leuchtet */
const PAPER = 7;
const PANE = 8;
const LEAF = 9;

const GOLD: RGB = [2.4, 1.5, 0.42];
const WHITE: RGB = [2.2, 2.1, 1.9];
const STONE: RGB = [0.62, 0.56, 0.48];
const SAND: RGB = [0.66, 0.58, 0.36];
const SNOWY: RGB = [0.86, 0.92, 1.0];
const LEAVES: readonly RGB[] = [[0.3, 0.46, 0.1], [0.7, 0.42, 0.08]];
const PETALS: readonly RGB[] = [[0.9, 0.3, 0.45], [0.26, 0.5, 0.1]];

interface Emit {
  kind: number;
  color: RGB;
  size: number;
  life: number;
  /** Grundgeschwindigkeit */
  v?: RGB;
  /** zufällige Geschwindigkeit in alle Richtungen */
  spread?: number;
  /** Streuung am Ort */
  jitter?: number;
  gravity?: number;
  drag?: number;
}

class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private next = 0;
  private time = 0;
  private until = -1;
  private u = { uNow: { value: 0 } };
  /** Anteil der Teilchen (Grafikstufe) */
  amount = 1;

  constructor(private cap: number) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < 4; i++) {
      const a = new InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(DynamicDrawUsage);
      if (i === 0) (a.array as Float32Array).fill(-1e3);
      g.setAttribute(`a${i}`, a);
    }
    g.instanceCount = cap;
    this.mesh = new Mesh(
      g,
      register(
        new ShaderMaterial({
          uniforms: shared(this.u),
          transparent: true,
          depthWrite: false,
          blending: CustomBlending,
          blendSrc: OneFactor,
          blendDst: OneMinusSrcAlphaFactor,
          vertexShader: /* glsl */ `
${BEND_GLSL}
attribute vec4 a0, a1, a2, a3;
uniform float uNow;
varying vec2 vQ;
varying vec3 vC, vP;
varying float vT, vF;
flat varying float vK, vR;
void main() {
  // a0 Ort+Beginn, a1 Tempo+Dauer, a2 Farbe+Größe, a3 Schwerkraft, Luftwiderstand, Art, Zufall
  float t = uNow - a0.w;
  float q = t / a1.w;
  vQ = position.xy;
  vF = 1.0;
  vC = a2.rgb;
  vT = q;
  vK = a3.z;
  vR = a3.w;
  if (t < 0.0 || q >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vec3(0.0); return; }
  float k = max(a3.y, 0.01);
  float e = exp(-k * t);
  float f = (1.0 - e) / k;
  vec3 p = a0.xyz + a1.xyz * f - vec3(0.0, a3.x, 0.0) * ((t - f) / k);
  vec3 vel = a1.xyz * e - vec3(0.0, a3.x * f, 0.0);
  p.y = max(p.y, 0.03);
  float s = a2.w;
  vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
  if (vK > 3.5 && vK < 5.5) {
    // Wellen stehen quer zur Strecke oder liegen am Boden
    s *= 0.25 + 0.75 * (1.0 - pow(1.0 - q, 2.6));
    w += (vK < 4.5 ? vec3(position.xy, 0.0) : vec3(position.x, 0.0, -position.y)) * s;
    vP = bendWorld(w);
    vC *= smoothstep(1.0, 7.0, length(vP - cameraPosition));
    gl_Position = project(vP);
    return;
  }
  vP = bendWorld(w);
  vec4 v = viewMatrix * vec4(vP, 1.0);
  // was der Kamera zu nahe kommt, vergeht – sonst wird ein Funke zum Fleck
  float near = smoothstep(1.0, 5.0, -v.z);
  if (vK > 6.5) s *= near;
  else vC *= near;
  if (vK < 0.5) {
    // Funken ziehen sich in Flugrichtung in die Länge
    s *= 1.0 - q * q;
    vec2 d = (mat3(viewMatrix) * mat3(modelMatrix) * vel).xy;
    float l = length(d);
    vec2 r = l > 0.001 ? d / l : vec2(1.0, 0.0);
    float len = s + min(l * 0.035, 0.42);
    v.xy += r * position.x * len + vec2(-r.y, r.x) * position.y * s * 0.42;
  } else if (vK > 5.5) {
    // Splitter taumeln
    float a = vR * 6.28 + t * (5.0 + 6.0 * vR);
    vec2 c = vec2(cos(a), sin(a));
    float flip = cos(a * 1.3 + vR * 9.0);
    vF = flip;
    vec2 o = vec2(position.x, position.y * (vK > 6.5 ? 0.12 + 0.88 * abs(flip) : flip)) * s * (vK > 6.5 ? 1.0 : 1.0 - q * 0.5);
    v.xy += vec2(o.x * c.x - o.y * c.y, o.x * c.y + o.y * c.x);
  } else {
    if (vK > 1.5 && vK < 2.5) s *= 0.55 + 0.9 * sqrt(q);
    else s *= sin(3.14159 * pow(q, 0.6)) * 0.85 + 0.15;
    float a = vR * 6.28 + (vK > 2.5 ? t * 2.0 : t * 0.4 * (vR - 0.5));
    vec2 c = vec2(cos(a), sin(a));
    v.xy += vec2(position.x * c.x - position.y * c.y, position.x * c.y + position.y * c.x) * s;
  }
  gl_Position = projectionMatrix * v;
}`,
          fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vC, vP;
varying float vT, vF;
flat varying float vK, vR;
void main() {
  float d2 = dot(vQ, vQ);
  float fade = 1.0 - vT;
  float a;
  vec4 o;
  if (vK > 6.5) {
    // Papier und Glasscherben: feste, beleuchtete Flächen – bleiben auch vor hellem Himmel sichtbar
    if (vK < 7.5) { if (abs(vQ.x) > 0.62) discard; }
    else if (vK > 8.5) { if (abs(vQ.x) > 0.56 * (1.0 - vQ.y * vQ.y)) discard; }
    else if (vQ.y < -0.8 || vQ.y > 0.95 - abs(vQ.x + 0.3 * sin(vR * 50.0)) * 1.9) discard;
    a = smoothstep(1.0, 0.72, vT);
    float td = tunnelDepth(vP);
    vec3 light = (uAmbSky * 0.9 + uAmbSun * 0.6 + uSunCol * (0.1 + 0.34 * abs(vF))) * daylight(td) + uTube * 0.6 * smoothstep(-1.0, 3.0, td);
    // Rückseite dunkler, beim Kippen blitzt die Fläche auf
    // Blätter glänzen kaum und haben eine helle Mittelrippe
    bool leaf = vK > 8.5;
    vec3 tint = leaf ? vC * (1.0 + 0.7 * smoothstep(0.1, 0.03, abs(vQ.x))) : vC;
    vec3 c = finish(tint * light * (vF > 0.0 ? 1.0 : 0.72) + uSunCol * daylight(td) * (leaf ? 0.05 : 0.35) * smoothstep(0.93, 1.0, abs(vF))).rgb;
    o = vec4(c * a, a);
  } else if (vK > 1.5 && vK < 2.5) {
    // Staub: weiche Wölkchen im Licht der Umgebung
    if (d2 > 1.0) discard;
    float n = sin(vQ.x * 4.1 + vR * 40.0) * sin(vQ.y * 3.7 + vR * 23.0) + 0.5 * sin(vQ.x * 9.0 - vR * 11.0) * sin(vQ.y * 8.0 + vR * 31.0);
    a = smoothstep(1.0, 0.0, d2 + n * 0.22) * fade * fade * smoothstep(0.0, 0.12, vT) * 0.42;
    float td = tunnelDepth(vP);
    vec3 light = (uAmbSky * 0.8 + uAmbSun * 0.5 + uSunCol * (0.16 + 0.10 * vQ.y)) * daylight(td) + uTube * 0.45 * smoothstep(-1.0, 3.0, td);
    vec3 c = finish(vC * light).rgb;
    o = vec4(c * a, a);
  } else {
    if (vK < 0.5) a = exp(-vQ.y * vQ.y * 5.0) * smoothstep(1.0, 0.1, abs(vQ.x)) * fade * 1.5;
    else if (vK < 1.5) a = (exp(-d2 * 4.5) - 0.011) * step(d2, 1.0) * fade;
    else if (vK < 3.5) {
      float ray = exp(-abs(vQ.x) * 22.0) * exp(-abs(vQ.y) * 3.0) + exp(-abs(vQ.y) * 22.0) * exp(-abs(vQ.x) * 3.0);
      a = (exp(-d2 * 60.0) * 2.0 + ray * (1.0 - min(d2, 1.0))) * smoothstep(0.0, 0.1, vT) * fade;
    } else if (vK < 5.5) {
      float r = sqrt(d2);
      a = (smoothstep(0.90, 0.985, r) * smoothstep(1.0, 0.985, r) + 0.045 * smoothstep(0.35, 0.95, r) * step(r, 1.0)) * fade * fade;
    } else {
      // Splitter: glänzende Scherben
      vec2 q = vQ;
      if (q.y < -0.7 || q.y > 0.9 - abs(q.x + 0.25 * sin(vR * 50.0)) * 1.8) discard;
      a = fade * (0.55 + 0.45 * sin(vT * 26.0 + vR * 30.0));
    }
#ifdef DIRECT
    a *= 0.55;
#endif
    // Feuerwerk deckt etwas: Auch vor hellen Wolken bleiben die Farben satt
    o = vec4(vC * (a * steadyAdd()), vK > 0.2 && vK < 0.5 ? min(1.0, a * 0.9) : 0.0);
  }
  gl_FragColor = o;
}`,
        }),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
  }

  emit(n: number, x: number, y: number, z: number, o: Emit, always = false) {
    n = always ? n : Math.max(1, Math.round(n * this.amount));
    const j = o.jitter ?? 0.1;
    const sp = o.spread ?? 0;
    const v = o.v ?? [0, 0, 0];
    const attr = [0, 1, 2, 3].map((i) => this.mesh.geometry.getAttribute(`a${i}`) as InstancedBufferAttribute);
    const [A, B, C, D] = attr.map((q) => q.array as Float32Array);
    for (let i = 0; i < n; i++) {
      const k = this.next * 4;
      this.next = (this.next + 1) % this.cap;
      // gleichmäßig auf einer Kugel verteilt
      const c = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - c * c);
      const m = sp * (0.35 + 0.65 * Math.random());
      const life = always ? o.life : o.life * (0.65 + 0.7 * Math.random());
      A[k] = x + (Math.random() - 0.5) * 2 * j;
      A[k + 1] = y + (Math.random() - 0.5) * 2 * j;
      A[k + 2] = z + (Math.random() - 0.5) * 2 * j;
      A[k + 3] = this.time;
      B[k] = v[0] + Math.cos(a) * r * m;
      B[k + 1] = v[1] + c * m;
      B[k + 2] = v[2] + Math.sin(a) * r * m;
      B[k + 3] = life;
      C[k] = o.color[0];
      C[k + 1] = o.color[1];
      C[k + 2] = o.color[2];
      C[k + 3] = always ? o.size : o.size * (0.65 + 0.7 * Math.random());
      D[k] = o.gravity ?? 0;
      D[k + 1] = o.drag ?? 1.5;
      D[k + 2] = o.kind;
      D[k + 3] = Math.random();
      this.until = Math.max(this.until, this.time + life);
    }
    for (const q of attr) q.needsUpdate = true;
  }

  update(dt: number) {
    this.time += dt;
    // Uhr zurückstellen, sobald nichts mehr fliegt (hält die Rechengenauigkeit auf der Grafikkarte)
    if (this.time > this.until && this.time > 60) {
      const a = this.mesh.geometry.getAttribute('a0') as InstancedBufferAttribute;
      (a.array as Float32Array).fill(-1e3);
      a.needsUpdate = true;
      this.time = 0;
      this.until = -1;
    }
    this.u.uNow.value = this.time;
    this.mesh.visible = this.time <= this.until;
  }
}

const rgb = (c: Color, k = 1): RGB => [c.r * k, c.g * k, c.b * k];

export class Fx {
  readonly group = new Group();
  private p = new Particles(1200);
  /** Was unter den Schuhen aufstiebt: Staub, Schnee oder – im Regen – Wasser */
  private dust: RGB = STONE;
  private wet = 0;

  /** Boden unter der Figur: Schnee 0–1, Regen 0–1 (im Tunnel und in der Halle beides 0), Tempelstadt */
  ground(snow: number, rain: number, jungle: boolean) {
    this.dust = snow > 0.5 ? SNOWY : jungle ? SAND : STONE;
    this.wet = snow > 0.5 ? 0 : rain;
  }

  /** Spritzer aus den Pfützen: kleine Tropfen im Bogen und ein Ring am Boden */
  private splash(x: number, z: number, k: number) {
    if (this.wet < 0.25) return;
    this.p.emit(Math.round(9 * k), x, 0.08, z, { kind: SPARK, color: [0.62, 0.74, 0.86], size: 0.038, life: 0.42, v: [0, 2.5 * k, -4], spread: 2.3 * k, gravity: 10, drag: 0.6, jitter: 0.16 });
    this.wave(x, 0.05, z, [0.3, 0.36, 0.42], 0.9 + 0.5 * k, 0.42, true);
  }

  /**
   * Es rieselt aus den Bäumen am Wegrand: Blätter, im Winter Schnee. Alles entsteht neben der Strecke und fällt nach
   * außen – über den Spuren und vor den Tafeln bleibt es frei.
   */
  rustle(z: number, k: number, snow: boolean, jungle: boolean) {
    for (const side of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const x = side * (5 + 1.1 * i);
        const at = z - 7 - 9 * i;
        if (snow) this.p.emit(Math.round(5 * k), x, 4.2, at, { kind: DUST, color: SNOWY, size: 0.3, life: 1.1, v: [side * 0.5, -0.8, -3], spread: 0.7, gravity: 2.2, drag: 1.2, jitter: 0.8 });
        else
          for (const color of jungle ? PETALS : LEAVES) this.p.emit(Math.round(2 * k), x, 3.9, at, { kind: LEAF, color, size: 0.12, life: 1.6, v: [side * 0.9, -0.3, -4], spread: 0.6, gravity: 1.6, drag: 1.1, jitter: 0.9 });
      }
  }

  constructor() {
    this.group.add(this.p.mesh);
  }

  /** Menge der Teilchen (Grafikstufe) */
  set amount(k: number) {
    this.p.amount = k;
  }

  update(dt: number) {
    this.p.update(dt);
  }

  /** Eine Druckwelle: quer zur Strecke oder am Boden. */
  private wave(x: number, y: number, z: number, color: RGB, size: number, life = 0.5, ground = false) {
    this.p.emit(1, x, y, z, { kind: ground ? GROUND : WAVE, color, size, life, jitter: 0 }, true);
  }

  /** Farben des Konfettis: Spielfarben statt Regenbogen, etwas matter als Funken */
  private paper(n: number, x: number, y: number, z: number, v: RGB, spread: number) {
    for (const c of [[0.95, 0.3, 0.1], [0.12, 0.62, 0.27], [0.98, 0.7, 0.1], [0.1, 0.42, 0.9], [0.92, 0.9, 0.84]] as RGB[]) this.p.emit(n, x, y, z, { kind: PAPER, color: c, size: 0.085, life: 1.5, v, spread, gravity: 8, drag: 0.45, jitter: 0.25 });
  }

  /** @param soft vom Magneten gezogen: nur ein paar Funken, sonst geht die Figur im Glanz unter */
  coin(x: number, y: number, z: number, soft = false) {
    if (soft) {
      this.p.emit(2, x, y, z, { kind: SPARK, color: [1.5, 0.95, 0.28], size: 0.04, life: 0.36, v: [0, 1.4, -2], spread: 2.4, gravity: 5 });
      return;
    }
    this.p.emit(8, x, y, z, { kind: SPARK, color: GOLD, size: 0.055, life: 0.46, v: [0, 2.2, -7], spread: 3, gravity: 6 });
    this.p.emit(1, x, y + 0.15, z, { kind: STAR, color: [3, 2.3, 1.1], size: 0.62, life: 0.34, v: [0, 1.6, -8], jitter: 0.05 }, true);
    this.p.emit(1, x, y, z, { kind: WAVE, color: [1.5, 1.0, 0.32], size: 0.75, life: 0.3, v: [0, 0.8, -8], jitter: 0 }, true);
  }

  /** Abdruck beim Absprung. */
  jump(x: number, z: number) {
    this.splash(x, z, 0.7);
    this.p.emit(5, x, 0.1, z + 0.15, { kind: DUST, color: this.dust, size: 0.2, life: 0.4, v: [0, 0.4, 2.2], spread: 0.9, drag: 3 });
  }

  land(x: number, z: number, strong = 1) {
    this.splash(x, z, strong);
    const n = Math.round((this.dust === SNOWY ? 11 : 7) * strong);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      this.p.emit(1, x + Math.cos(a) * 0.2, 0.1, z + 0.1 + Math.sin(a) * 0.15, { kind: DUST, color: this.dust, size: 0.24, life: 0.5, v: [Math.cos(a) * 2.1 * strong, 0.45, Math.sin(a) * 1.4 + 1.4], drag: 3.4, jitter: 0.04 }, true);
    }
  }

  /** Rutschen: Staubfahne und ein paar Funken vom Boden. */
  slide(x: number, z: number, sparks = true) {
    this.p.emit(2, x, 0.12, z + 0.45, { kind: DUST, color: this.dust, size: 0.24, life: 0.45, v: [0, 0.55, 3], spread: 0.8, drag: 2.4 });
    if (sparks) this.p.emit(2, x, 0.06, z + 0.3, { kind: SPARK, color: [2.6, 1.5, 0.5], size: 0.03, life: 0.3, v: [0, 1.1, 5], spread: 1.6, gravity: 8 });
  }

  /** Schrittstaub. */
  step(x: number, z: number, k = 1) {
    this.p.emit(1, x, 0.07, z + 0.12, { kind: DUST, color: this.dust, size: 0.13 * k, life: 0.34, v: [0, 0.35, 1.6], spread: 0.35, drag: 3, jitter: 0.03 });
  }

  impact(x: number, y: number, z: number) {
    this.p.emit(20, x, y, z, { kind: SPARK, color: WHITE, size: 0.07, life: 0.5, v: [0, 2, 1.5], spread: 6, gravity: 11 });
    this.p.emit(12, x, 0.5, z, { kind: DUST, color: STONE, size: 0.5, life: 0.75, v: [0, 1.1, 1], spread: 2.2, drag: 2.2 });
    this.wave(x, y, z + 0.1, [1.6, 1.4, 1.2], 1.5, 0.32);
  }

  puff(x: number, y: number, z: number) {
    this.p.emit(10, x, y, z, { kind: DUST, color: [0.8, 0.77, 0.7], size: 0.62, life: 0.65, v: [0, 1.1, 0], spread: 2.2, drag: 2, jitter: 0.4 });
  }

  /**
   * @param quiet große Serie: nur die Wellen, der Rest gehört der Feier
   * @param speed Lauftempo: Konfetti und Scherben ziehen mit, sonst wären sie sofort hinter der Kamera
   */
  gate(x: number, z: number, good: boolean, quiet = false, speed = 14) {
    const c: RGB = good ? [0.3, 2.3, 0.8] : [2.4, 0.4, 0.25];
    if (quiet) {
      this.wave(x, 0.06, z - 1.5, [0.3, 1.2, 0.55], 2.4, 0.5, true);
      return;
    }
    this.p.emit(good ? 26 : 12, x, 1.5, z, { kind: SPARK, color: c, size: 0.065, life: 0.7, v: [0, 2.6, -4], spread: good ? 5 : 3, gravity: 7, jitter: 0.5 });
    if (good) {
      this.p.emit(10, x, 1.7, z, { kind: STAR, color: [1.6, 2.6, 1.7], size: 0.34, life: 0.75, v: [0, 1.6, -5], spread: 2.2, gravity: 1.5, jitter: 0.7 });
      this.wave(x, 1.5, z - 1.5, [0.35, 1.5, 0.65], 2.1, 0.45);
      this.wave(x, 0.06, z - 1.5, [0.3, 1.2, 0.55], 2.4, 0.5, true);
      // Konfetti aus beiden Torpfosten, im Bogen über die Strecke
      for (const side of [-1, 1]) this.paper(6, side * 3.6, 0.8, z - 4, [-side * 3.6, 7.6, -speed * 0.95], 2.6);
    } else {
      this.wave(x, 1.6, z, [1.6, 0.3, 0.2], 1.8, 0.45);
      // die Tafel zerspringt: dunkle und rote Scherben fallen nach vorn herunter
      this.p.emit(16, x, 3.9, z - 0.4, { kind: PANE, color: [0.78, 0.07, 0.05], size: 0.15, life: 0.95, v: [0, 1.2, -speed * 1.15], spread: 3.4, gravity: 13, drag: 0.35, jitter: 0.9 });
      this.p.emit(10, x, 3.9, z - 0.4, { kind: PANE, color: [0.1, 0.1, 0.12], size: 0.17, life: 1.0, v: [0, 0.8, -speed * 1.1], spread: 3, gravity: 13, drag: 0.35, jitter: 0.9 });
    }
  }

  /** Power-up eingesammelt: Splitter der Glaskugel, Funken und zwei Druckwellen in seiner Farbe. */
  power(kind: PowerKind, x: number, y: number, z: number) {
    const c = POWER_LIGHT[kind];
    this.p.emit(14, x, y, z, { kind: SHARD, color: rgb(c, 1.6), size: 0.1, life: 0.7, v: [0, 2.2, -5], spread: 3.6, gravity: 6, jitter: 0.3 });
    this.p.emit(18, x, y, z, { kind: SPARK, color: rgb(c, 3), size: 0.06, life: 0.6, v: [0, 1.8, -5], spread: 5, gravity: 3 });
    this.p.emit(8, x, y, z, { kind: STAR, color: WHITE, size: 0.32, life: 0.5, v: [0, 1.4, -6], spread: 2, jitter: 0.4 });
    this.wave(x, y, z - 0.2, rgb(c, 1.7), 2.1, 0.5);
    this.wave(x, 0.06, z, rgb(c, 1.5), 2.8, 0.6, true);
  }

  /** Fokus-Modus beginnt: ruhige türkise Ringe am Boden und aufsteigende Lichtpunkte. */
  focus(x: number, z: number) {
    const c: RGB = [0.3, 1.7, 1.35];
    for (let i = 0; i < 3; i++) this.p.emit(1, x, 0.07 + i * 0.01, z - i * 1.4, { kind: GROUND, color: [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], size: 2.6 + i * 1.5, life: 0.7 + i * 0.22, jitter: 0 }, true);
    this.p.emit(22, x, 0.4, z - 0.8, { kind: STAR, color: [0.9, 2.4, 2.1], size: 0.26, life: 1.3, v: [0, 2.2, -8], spread: 1.6, gravity: -0.6, jitter: 1.1 });
    this.p.emit(18, x, 0.9, z, { kind: SPARK, color: c, size: 0.05, life: 1.0, v: [0, 1.8, -7], spread: 3, gravity: 0.5, jitter: 0.5 });
  }

  /** Zweite Chance genutzt: Ein Funkenbogen schließt sich zum Kreis. */
  comeback(x: number, z: number) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      this.p.emit(1, x + Math.cos(a) * 0.95, 1.1 + Math.sin(a) * 1.05, z - 0.6, { kind: STAR, color: [0.7, 2.2, 2.6], size: 0.3, life: 0.45 + (i / 18) * 0.4, v: [-Math.cos(a) * 1.4, -Math.sin(a) * 1.4, -9], jitter: 0 }, true);
    }
    this.wave(x, 0.06, z, [0.4, 1.3, 1.6], 3.2, 0.6, true);
  }

  /** Goldregen: Funken fallen über die Strecke vor der Figur. */
  goldRain(x: number, z: number, length: number) {
    for (let i = 0; i < 9; i++) this.p.emit(7, x * 0.3, 6.5, z - (length * (i + 0.5)) / 9, { kind: SPARK, color: GOLD, size: 0.07, life: 1.5, v: [0, -1.5, 0], spread: 1.4, gravity: 3.2, drag: 0.5, jitter: 3.2 });
  }

  /** Laufspur der Figur (selbst verdient und gewählt); etwa 30-mal je Sekunde aufgerufen. Sie weht ein Stück mit. */
  trail(id: TrailId, x: number, y: number, z: number) {
    const r = Math.random();
    if (id === 'blaetter' && r < 0.75) {
      const c = ([[0.3, 0.52, 0.08], [0.95, 0.5, 0.06], [0.85, 0.22, 0.05]] as RGB[])[Math.floor(Math.random() * 3)];
      this.p.emit(1, x, y + 0.25, z + 0.4, { kind: LEAF, color: c, size: 0.15, life: 1.2, v: [0, 1.9, -8], spread: 2.1, gravity: 2.4, drag: 0.7, jitter: 0.3 });
    } else if (id === 'funken') this.p.emit(r < 0.5 ? 2 : 1, x, y + 0.14, z + 0.3, { kind: SPARK, color: [3.0, 1.2, 0.28], size: 0.055, life: 0.7, v: [0, 2.6, -7], spread: 2.4, gravity: 6.5, jitter: 0.18 });
    else if (id === 'gold' && r < 0.85) this.p.emit(1, x, y + 0.7, z + 0.4, { kind: STAR, color: [2.7, 1.75, 0.4], size: 0.27, life: 0.85, v: [0, 0.4, -8], spread: 0.8, gravity: 0.8, jitter: 0.42 });
    else if (id === 'sterne' && r < 0.8) this.p.emit(1, x, y + 0.9, z + 0.4, { kind: STAR, color: r < 0.4 ? [0.8, 1.5, 3.0] : [2.2, 1.5, 3.0], size: r < 0.2 ? 0.34 : 0.2, life: 1.2, v: [0, 0.3, -8.5], spread: 0.35, gravity: -0.25, jitter: 0.6 });
  }

  /** Schild fängt einen Aufprall ab: Die Hülle zerspringt. */
  shieldBreak(x: number, y: number, z: number) {
    const c: RGB = [0.5, 1.5, 3];
    this.p.emit(30, x, y, z, { kind: SHARD, color: [0.45, 1.2, 2.4], size: 0.15, life: 0.85, v: [0, 2.4, -1], spread: 5.5, gravity: 8, jitter: 0.6 });
    this.p.emit(24, x, y, z, { kind: SPARK, color: c, size: 0.075, life: 0.6, v: [0, 2, 0], spread: 7, gravity: 6 });
    this.wave(x, y, z, [0.5, 1.3, 2.4], 3.2, 0.5);
    this.wave(x, 0.06, z, [0.4, 1.1, 2.2], 4, 0.65, true);
    this.puff(x, 0.5, z - 0.9);
  }

  /**
   * Hammer trifft: Kisten werden zu Brettern, Krüge zu Scherben. Alles fliegt mit der Figur nach vorn und zur Seite weg.
   * @param n das wievielte in Folge – die Wucht wächst ein wenig
   */
  smash(x: number, z: number, clay: boolean, speed: number, n: number) {
    const v: RGB = [0, 3.4, -speed * 1.12];
    const k = 1 + Math.min(4, n - 1) * 0.08;
    if (clay) {
      this.p.emit(16, x, 1.05, z - 0.4, { kind: PANE, color: [0.62, 0.24, 0.1], size: 0.23, life: 1.05, v, spread: 5.2 * k, gravity: 14, drag: 0.3, jitter: 0.6 });
      this.p.emit(8, x, 1.3, z - 0.4, { kind: PANE, color: [0.45, 0.15, 0.06], size: 0.15, life: 1.15, v, spread: 6 * k, gravity: 14, drag: 0.3, jitter: 0.6 });
    } else {
      this.p.emit(14, x, 1.05, z - 0.4, { kind: PAPER, color: [0.34, 0.18, 0.07], size: 0.24, life: 1.05, v, spread: 5.2 * k, gravity: 14, drag: 0.3, jitter: 0.65 });
      this.p.emit(10, x, 1.3, z - 0.4, { kind: PAPER, color: [0.22, 0.11, 0.04], size: 0.13, life: 1.15, v, spread: 6.4 * k, gravity: 14, drag: 0.3, jitter: 0.6 });
    }
    this.p.emit(5, x, 1.1, z - 0.4, { kind: PANE, color: [0.03, 0.55, 0.47], size: 0.13, life: 1.0, v, spread: 5, gravity: 13, drag: 0.3, jitter: 0.5 });
    this.p.emit(9, x, 0.8, z - 0.5, { kind: DUST, color: clay ? [0.75, 0.5, 0.36] : [0.72, 0.6, 0.44], size: 0.5, life: 0.55, v: [0, 1.2, -speed * 1.05], spread: 2.4, drag: 2, jitter: 0.5 });
    this.p.emit(10, x, 1.1, z - 0.2, { kind: SPARK, color: [0.3, 2.3, 1.95], size: 0.06, life: 0.5, v: [0, 2, -speed * 0.8], spread: 6, gravity: 7, jitter: 0.3 });
    this.wave(x, 1.1, z - 0.9, [0.2, 1.5, 1.25], 2.0 * k, 0.32);
  }

  /** Knapp ausgewichen: ein paar Funken und ein Windhauch an der Seite, an der es fast geknallt hätte. @param side −1 links … 1 rechts */
  near(x: number, y: number, z: number, side: number, speed: number, strong: boolean) {
    this.p.emit(strong ? 7 : 3, x + side * 0.5, y, z - 0.3, { kind: SPARK, color: [1.5, 2.0, 2.5], size: 0.042, life: 0.5, v: [-side * 0.6, 0.8, -speed * 0.35], spread: 2.2, gravity: 4, drag: 1.2, jitter: 0.22 });
    if (strong) this.p.emit(2, x + side * 0.45, y, z - 0.4, { kind: STAR, color: [1.9, 2.3, 2.6], size: 0.3, life: 0.5, v: [0, 0.5, -speed * 0.7], spread: 0.6, jitter: 0.25 });
  }

  /** Combo-Stufe erreicht: goldener Funkenregen um die Figur, je höher die Stufe, desto mehr. */
  combo(x: number, z: number, level: number) {
    this.p.emit(16 + level * 14, x, 0.9, z, { kind: SPARK, color: GOLD, size: 0.06, life: 0.95, v: [0, 5 + level * 0.7, -5], spread: 2.6 + level * 0.6, gravity: 9, jitter: 0.3 });
    this.p.emit(6 + level * 5, x, 1.3, z, { kind: STAR, color: [2.8, 2.2, 1.2], size: 0.36, life: 0.8, v: [0, 1.6, -6], spread: 2.6, gravity: 1, jitter: 0.6 });
    this.wave(x, 0.06, z, [1.7, 1.15, 0.4], 2.6 + level * 0.6, 0.65, true);
  }

  /** Große Serie: Lichtkranz in mehreren Ringen und Funkenregen von oben (Stufe 1–3). */
  streak(x: number, z: number, stage: number) {
    const hue: RGB[] = [GOLD, [0.7, 1.9, 2.6], [2.5, 0.8, 2.3]];
    const c = hue[Math.min(2, stage - 1)];
    const soft: RGB = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55];
    for (let i = 0; i < 1 + stage; i++) this.p.emit(1, x, 1.1, z - 1 - i * 0.6, { kind: WAVE, color: i % 2 ? [1, 0.95, 0.85] : soft, size: 2.2 + i * 0.9, life: 0.55 + i * 0.14, v: [0, 0, -7], jitter: 0 }, true);
    this.wave(x, 0.06, z, soft, 5 + stage, 0.9, true);
    this.p.emit(26 + stage * 16, x, 1.3, z - 0.6, { kind: SPARK, color: c, size: 0.06, life: 1.3, v: [0, 5.5, -9], spread: 4.5 + stage, gravity: 7, jitter: 0.4 });
    this.p.emit(10 + stage * 8, x, 2, z - 2.5, { kind: STAR, color: [2.4, 2.1, 1.6], size: 0.3, life: 1.3, v: [0, 1.2, -9], spread: 3.4, gravity: 0.6, jitter: 1.4 });
  }

  /** Feuerwerk über der Stadt: heller Kern, Kugel aus Funken, glitzernder Nachregen. */
  firework(x: number, y: number, z: number, hue: number, night: number) {
    const all: RGB[] = [[3.2, 1.5, 0.25], [0.35, 1.5, 3.1], [3.1, 0.45, 1.4], [0.6, 2.8, 0.8], [2.6, 0.9, 3.0]];
    const c = all[hue % all.length];
    // am Tag satt statt grell: Vor hellen Wolken trägt die Farbe, nachts das Leuchten
    const k = 0.3 + 0.55 * night;
    const d: RGB = [c[0] * k, c[1] * k, c[2] * k];
    this.p.emit(1, x, y, z, { kind: GLOW, color: c, size: 4, life: 0.32, jitter: 0 }, true);
    this.p.emit(46, x, y, z, { kind: BURST, color: d, size: 0.24, life: 1.3, spread: 14, gravity: 3.2, drag: 1.9, jitter: 0.1 });
    this.p.emit(18, x, y, z, { kind: STAR, color: [2.8, 2.5, 2.0], size: 0.7, life: 1.5, spread: 8, gravity: 2.6, drag: 1.7, jitter: 0.6 });
  }

  /** Zahl löst sich auf: Goldstaub fliegt nach vorn und oben davon. */
  dissolve(x: number, y: number, z: number, wide: number, stage: number) {
    const c = [GOLD, [0.8, 1.9, 2.8] as RGB, [2.7, 0.9, 1.8] as RGB][Math.min(2, stage - 1)];
    for (let i = 0; i < 5; i++) {
      const px = x + (i / 4 - 0.5) * wide;
      this.p.emit(6, px, y, z, { kind: SPARK, color: i % 2 ? c : GOLD, size: 0.055, life: 0.85, v: [0, 2.4, -9], spread: 2.6, gravity: 3, jitter: 0.25 });
      this.p.emit(3, px, y, z, { kind: STAR, color: [2.8, 2.3, 1.4], size: 0.34, life: 0.9, v: [0, 1.6, -8], spread: 1.6, gravity: 1, jitter: 0.3 });
    }
  }

  /** Goldene Serie (ab 30): feiner Goldstaub hinter der Figur. */
  gild(x: number, y: number, z: number) {
    this.p.emit(1, x, y + 0.7, z + 0.15, { kind: STAR, color: [2.7, 1.9, 0.7], size: 0.2, life: 0.75, v: [0, 0.35, 1.2], spread: 0.5, gravity: 0.7, drag: 1.2, jitter: 0.42 }, true);
  }

  /** Münz-Verdoppler: Glitzern am Körper. */
  sparkle(x: number, y: number, z: number) {
    this.p.emit(1, x + (Math.random() - 0.5) * 0.9, y + 0.3 + Math.random() * 1.5, z + (Math.random() - 0.5) * 0.4, { kind: STAR, color: [2.6, 1.8, 0.6], size: 0.2, life: 0.6, v: [0, 0.5, -2], drag: 0.6, jitter: 0 });
  }

  /** Geschwindigkeitsboost: Lichtstriche ziehen an der Figur vorbei. */
  streaks(x: number, y: number, z: number, speed: number) {
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 2.4;
      const px = x + Math.cos(a) * r;
      const py = Math.max(0.12, y + 1.3 + Math.sin(a) * r);
      this.p.emit(1, px, py, z - 12, { kind: SPARK, color: Math.random() < 0.6 ? [1.3, 0.6, 2.7] : [1.9, 1.8, 2.4], size: 0.045, life: 0.55, v: [0, 0, speed * 0.6], drag: 0.05, jitter: 0 }, true);
    }
  }

  /** Start des Boosts: Stoßwelle nach hinten. */
  launch(x: number, y: number, z: number) {
    for (let i = 0; i < 3; i++) this.p.emit(1, x, y + 1, z + 0.4 + i * 0.7, { kind: WAVE, color: [0.9, 0.45, 1.9], size: 1.3 + i * 0.5, life: 0.45 + i * 0.1, v: [0, 0, -2], jitter: 0 }, true);
    this.p.emit(12, x, 0.3, z + 0.5, { kind: DUST, color: STONE, size: 0.4, life: 0.7, v: [0, 0.8, 3], spread: 1.8, drag: 2 });
  }

  /** Antritt aus dem Stand: Staub und Steinchen fliegen nach hinten weg. */
  dash(x: number, z: number, strong: boolean) {
    const k = strong ? 1 : 0.5;
    this.p.emit(Math.round(16 * k), x, 0.1, z + 0.3, { kind: DUST, color: this.dust, size: 0.42, life: 0.75, v: [0, 0.9 * k, 3.4 * k], spread: 1.5, drag: 2.2, jitter: 0.25 });
    if (!strong) return;
    this.p.emit(10, x, 0.12, z + 0.2, { kind: SPARK, color: GOLD, size: 0.05, life: 0.4, v: [0, 1.6, 5], spread: 2.2, gravity: 8, drag: 1.2, jitter: 0.15 });
  }

  /** Prüfung: Antwort abgegeben – ein ruhiger, neutraler Lichtring. */
  pass(x: number, z: number) {
    this.wave(x, 1.5, z - 1.5, [0.5, 0.8, 1.3], 2, 0.45);
    this.wave(x, 0.06, z - 1.5, [0.4, 0.65, 1.0], 2.4, 0.5, true);
  }

  /** Lichtkugel trifft: Blitz, Splitter und Funken in ihrer Farbe. */
  blast(x: number, y: number, z: number, color: RGB, strong: boolean) {
    const k = strong ? 1 : 0.6;
    this.p.emit(1, x, y, z, { kind: GLOW, color, size: 3.4 * k, life: 0.28, jitter: 0 }, true);
    this.p.emit(Math.round(34 * k), x, y, z, { kind: SPARK, color, size: 0.1, life: 0.8, v: [0, 1.5, 3], spread: 9 * k, gravity: 8, jitter: 0.4 });
    this.p.emit(Math.round(16 * k), x, y, z, { kind: PANE, color: [0.5, 0.44, 0.33], size: 0.2, life: 1.1, v: [0, 2.5, 4], spread: 6 * k, gravity: 11, jitter: 0.6 });
    this.wave(x, y, z + 0.2, [color[0] * 0.6, color[1] * 0.6, color[2] * 0.6], 3.2 * k + 1, 0.45);
  }

  /** Truhe springt auf: Münzen und Edelsteine sprühen heraus. */
  loot(x: number, z: number) {
    this.p.emit(22, x, 0.8, z, { kind: SPARK, color: GOLD, size: 0.09, life: 1.1, v: [0, 5.6, -5], spread: 3, gravity: 9, jitter: 0.25 });
    for (const c of [[0.9, 0.1, 0.16], [0.08, 0.45, 0.95], [0.1, 0.7, 0.25]] as RGB[]) this.p.emit(4, x, 0.8, z, { kind: PANE, color: c, size: 0.12, life: 1.2, v: [0, 5, -5], spread: 2.6, gravity: 9, jitter: 0.25 });
    this.p.emit(9, x, 1.0, z, { kind: STAR, color: [2.8, 2.3, 1.3], size: 0.42, life: 0.9, v: [0, 2.4, -5], spread: 2, gravity: 1, jitter: 0.5 });
    this.wave(x, 0.06, z, [1.7, 1.15, 0.4], 2.8, 0.6, true);
  }

  /** Nach einer richtigen Antwort: ein grüngoldener Schweif, der kurz mit der Figur läuft. @param k 1 → 0 */
  afterglow(x: number, y: number, z: number, k: number, speed: number) {
    const green = Math.random() < 0.5;
    this.p.emit(1, x + (Math.random() - 0.5) * 0.7, y + 0.25 + Math.random() * 1.3, z + 0.2, { kind: STAR, color: green ? [0.7, 2.3 * k + 0.4, 1.0] : [2.5, 1.8, 0.6], size: 0.16 + 0.16 * k, life: 0.55, v: [0, 0.7, -speed * 0.55], spread: 0.7, drag: 1.4, jitter: 0.05 }, true);
  }

  /** Neue Bestmarke, Erfolg: Konfetti in den Spielfarben und Goldfunken. */
  confetti(x: number, y: number, z: number, speed = 8) {
    this.paper(7, x, y, z, [0, 6.4, -speed], 3.6);
    this.p.emit(14, x, y, z, { kind: SPARK, color: GOLD, size: 0.06, life: 1.0, v: [0, 5, -speed], spread: 3.4, gravity: 7, drag: 0.8, jitter: 0.4 });
  }
}
