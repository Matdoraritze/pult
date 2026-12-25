// Bewegtes Beiwerk der Welt: Vogelschwärme, Boote auf dem Fluss, treibende Blätter und Staub im Lampenlicht.
import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Material,
} from 'three';
import { smoothstep } from '../util';
import { Batch } from './batch';
import { buildBalloon } from './models/ballon';
import { buildSail, buildSteamer } from './models/boats';
import type { WorldId } from '../../modi/welten';
import type { PropMaterials } from './props';
import { Rain } from './regen';
import { BEND_GLSL, FOG_GLSL, LIGHT_GLSL, STIR_GLSL, register, shared } from './shading';
import { Tauben } from './tauben';
import { Kit } from './world/kit';
import { WATER_Y } from './world/bridge';
import type { ChunkInfo } from './world/sequence';

/** Vogel von oben: Rumpf und zwei Flügel; aWing = Abstand vom Rumpf für den Flügelschlag. */
function birdGeometry(): BufferGeometry {
  const P: [number, number, number, number][] = [
    // Rumpf (x, y, z, Flügel)
    [0, 0.02, -0.34, 0], [-0.045, 0, -0.06, 0], [0.045, 0, -0.06, 0], [0, 0.05, -0.06, 0], [0, 0.0, 0.3, 0], [-0.07, 0.0, 0.42, 0], [0.07, 0.0, 0.42, 0],
    // Flügel links und rechts
    [-0.03, 0.02, -0.14, 0.05], [-0.03, 0.02, 0.1, 0.05], [-0.34, 0.02, -0.17, 0.5], [-0.33, 0.02, 0.06, 0.5], [-0.72, 0.02, 0.04, 1],
    [0.03, 0.02, -0.14, 0.05], [0.03, 0.02, 0.1, 0.05], [0.34, 0.02, -0.17, 0.5], [0.33, 0.02, 0.06, 0.5], [0.72, 0.02, 0.04, 1],
  ];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P.flatMap((p) => p.slice(0, 3))), 3));
  g.setAttribute('aWing', new BufferAttribute(new Float32Array(P.map((p) => p[3])), 1));
  g.setIndex([0, 1, 3, 0, 3, 2, 1, 4, 3, 3, 4, 2, 4, 5, 6, 7, 9, 10, 7, 10, 8, 9, 11, 10, 12, 15, 14, 12, 13, 15, 14, 15, 16]);
  return g;
}

const BIRDS = 11;

/** 0 = Wortstadt, 1 = Tempelstadt: bestimmt Farben der Vögel, Blätter und Glühwürmchen */
const wild = { value: 0 };

class Flock {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private data = new Float32Array(BIRDS * 4);
  private wait = 6;
  private on = false;
  private x = 0;
  private y = 0;
  private z = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private place: { x: number; y: number; z: number; p: number }[] = [];

  constructor() {
    const b = birdGeometry();
    const g = new InstancedBufferGeometry();
    g.index = b.index;
    g.setAttribute('position', b.attributes.position);
    g.setAttribute('aWing', b.attributes.aWing);
    g.setAttribute('iPos', new InstancedBufferAttribute(this.data, 4).setUsage(DynamicDrawUsage));
    g.instanceCount = BIRDS;
    this.mesh = new Mesh(
      g,
      register(
        new ShaderMaterial({
          uniforms: shared({ uHead: { value: new Vector3(0, 0, -1) }, uWild: wild }),
          side: 2,
          vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
uniform float uTime;
uniform vec3 uHead;
attribute float aWing;
attribute vec4 iPos;
varying float vS;
varying vec3 vBird;
uniform float uWild;
void main() {
  // Flügelschlag mit Gleitphasen
  float glide = smoothstep(-0.2, 0.5, sin(uTime * 0.7 + iPos.w * 5.0));
  float beat = sin(uTime * (10.0 + iPos.w * 2.0) + iPos.w * 6.28) * (0.25 + 0.75 * glide);
  vec3 p = position;
  p.y += aWing * (0.42 * beat + 0.08) - aWing * aWing * 0.12;
  p.x *= 1.0 - 0.15 * aWing * abs(beat);
  vec3 f = normalize(uHead);
  vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0)));
  vec3 w = iPos.xyz + (r * p.x + vec3(0.0, 1.0, 0.0) * p.y - f * p.z) * 1.25;
  vec3 q = bendWorld(w);
  vFog = fogAt(q, w);
  vS = 0.75 + 0.25 * beat * aWing;
  // Papageien: roter, blauer oder grüner Leib, Flügelspitzen abgesetzt
  vec3 body = iPos.w < 0.4 ? vec3(0.85, 0.09, 0.05) : iPos.w < 0.7 ? vec3(0.04, 0.32, 0.85) : vec3(0.10, 0.62, 0.16);
  vec3 tip = iPos.w < 0.4 ? vec3(0.06, 0.22, 0.8) : iPos.w < 0.7 ? vec3(1.0, 0.66, 0.05) : vec3(0.9, 0.2, 0.08);
  vBird = mix(vec3(0.16, 0.17, 0.2), mix(body, tip, smoothstep(0.35, 0.8, aWing)) * 1.5, uWild);
  gl_Position = project(q);
}`,
          fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying float vS;
varying vec3 vBird;
void main() {
  vec3 col = vBird * (uAmbSky + uSunCol * 0.12) * vS;
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
        }),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Bei einem großen Erfolg fliegt gleich vor der Kamera ein Schwarm auf. */
  startle(dark: boolean) {
    if (dark || this.on) return;
    this.wait = 0;
    this.burst = true;
  }
  private burst = false;

  update(dt: number, cam: Vector3, dark: boolean) {
    if (!this.on) {
      this.wait -= dt;
      if (this.wait > 0 || dark) return;
      // schräg über die Strecke, vor der Kamera
      this.on = true;
      const side = Math.random() < 0.5 ? -1 : 1;
      this.x = side * (38 + Math.random() * 16);
      this.y = 13 + Math.random() * 7;
      this.z = cam.z - 85 - Math.random() * 40;
      this.vx = -side * (5.5 + Math.random() * 3);
      this.vz = -3 - Math.random() * 6;
      this.vy = 0;
      if (this.burst) {
        // aufgescheucht: vom Wegrand steil nach oben, mit der Figur nach vorn
        this.x = side * 11;
        this.y = 4;
        this.z = cam.z - 40;
        this.vx = -side * 4.5;
        this.vz = -15;
        this.vy = 4.2;
        this.burst = false;
      }
      this.place = Array.from({ length: BIRDS }, (_, i) => {
        // lockere Keilform
        const row = Math.ceil(i / 2);
        const s = i % 2 ? 1 : -1;
        return { x: s * row * 1.25 + (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 1.1, z: row * 1.5 + (Math.random() - 0.5) * 0.8, p: Math.random() };
      });
      (this.mesh.material.uniforms.uHead.value as Vector3).set(this.vx, 0, this.vz);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy *= 1 - Math.min(1, dt * 0.35);
    this.z += this.vz * dt;
    if (Math.abs(this.x) > 60 || this.z > cam.z + 10) {
      this.on = false;
      this.mesh.visible = false;
      this.wait = 9 + Math.random() * 14;
      return;
    }
    const l = Math.hypot(this.vx, this.vz);
    const fx = this.vx / l;
    const fz = this.vz / l;
    this.place.forEach((b, i) => {
      this.data[i * 4] = this.x - fz * b.x - fx * b.z;
      this.data[i * 4 + 1] = this.y + b.y;
      this.data[i * 4 + 2] = this.z + fx * b.x - fz * b.z;
      this.data[i * 4 + 3] = b.p;
    });
    this.mesh.geometry.attributes.iPos.needsUpdate = true;
    this.mesh.visible = true;
  }
}

/** Blätter und Schwebstaub: ein Würfel um die Kamera, der sich mitbewegt und an den Rändern wieder einsetzt. */
function motesMesh(count: number): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('iSeed', new InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const m = new Mesh(
    g,
    register(
      new ShaderMaterial({
        uniforms: shared({ uWild: wild }),
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
${BEND_GLSL}
${STIR_GLSL}
uniform float uTime;
uniform vec4 uTunnel, uEcho;
uniform vec2 uSnow;
attribute vec4 iSeed;
varying vec2 vQ;
varying vec3 vP;
varying float vF;
flat varying float vLeaf, vHue, vGlow;
uniform float uWild;
const vec3 BOX = vec3(22.0, 8.5, 46.0);
void main() {
  vLeaf = step(iSeed.w, 0.30);
  vHue = iSeed.w * 3.3;
  // Wind trägt alles schräg nach rechts, Blätter sinken schneller
  vec3 v = mix(vec3(0.35, -0.10, 0.25), vec3(0.8, -0.55, 0.5), vLeaf);
  vec3 p = iSeed.xyz * BOX + v * uTime;
  p.x += sin(uTime * (0.7 + iSeed.x) + iSeed.y * 6.28) * 0.6;
  p.y += sin(uTime * (0.9 + iSeed.y) + iSeed.z * 6.28) * 0.3;
  vec3 o = cameraPosition + vec3(-BOX.x * 0.5, 0.0, -BOX.z);
  o.y = 0.0;
  vec3 q = mod(p - o, BOX);
  vec3 w = o + q;
  // an den Rändern des Würfels aus- und einblenden
  // Stöße wirbeln auf, der Magnet zieht heran, im Schub treibt alles nach hinten
  vec3 stir = stirAt(w);
  w += vec3(stir.x * 1.5, min(1.2, stir.y * 1.1), stir.z * 1.5) * (0.6 + 0.6 * iSeed.x);
  vF = smoothstep(0.0, 4.0, q.x) * smoothstep(BOX.x, BOX.x - 4.0, q.x) * smoothstep(0.0, 7.0, q.z) * smoothstep(BOX.z, BOX.z - 5.0, q.z) * smoothstep(0.0, 0.4, q.y) * smoothstep(BOX.y, BOX.y - 1.5, q.y);
  vec2 a = min(uTunnel.xz - w.z, w.z - uTunnel.yw);
  float td = max(a.x, a.y);
  // im Winter treiben keine Blätter
  vF *= 1.0 - vLeaf * uSnow.x;
  // keine Blätter im Tunnel
  vF *= mix(1.0, 1.0 - smoothstep(0.0, 4.0, td), vLeaf);
  vP = bendWorld(w);
  vec4 e = viewMatrix * vec4(vP, 1.0);
  // Glühwürmchen: jedes blinkt in seinem eigenen Takt
  vGlow = (1.0 + 0.8 * uEcho.x + uEcho.y) * uWild * (1.0 - vLeaf) * step(0.55 - 0.4 * uEcho.x, iSeed.x) * smoothstep(0.1, 0.9, sin(uTime * (0.8 + iSeed.y * 1.6) + iSeed.z * 40.0)) * smoothstep(5.5, 1.5, q.y);
  float r = iSeed.z * 6.28 + uTime * (1.2 + iSeed.x * 2.0);
  vec2 c = vec2(cos(r), sin(r));
  vec2 k = position.xy * vec2(1.0, mix(1.0, 0.25 + 0.75 * abs(cos(r * 1.3 + iSeed.y * 6.0)), vLeaf));
  vQ = position.xy;
  e.xy += vec2(k.x * c.x - k.y * c.y, k.x * c.y + k.y * c.x) * mix(0.016 + 0.014 * iSeed.y + 0.05 * vGlow, 0.07 + 0.045 * iSeed.y, vLeaf);
  gl_Position = projectionMatrix * e;
}`,
        fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vP;
varying float vF;
flat varying float vLeaf, vHue, vGlow;
uniform float uWild;
void main() {
  float td = tunnelDepth(vP);
  float open = daylight(td);
  vec3 v = normalize(cameraPosition - vP);
  float back = pow(max(0.0, dot(-v, uSunDir)), 6.0);
  if (vLeaf > 0.5) {
    // Blattform: Spitze oben, Mittelrippe
    float w = 0.55 * sqrt(max(0.0, 1.0 - vQ.y * vQ.y)) * (1.0 - 0.35 * vQ.y);
    float a = smoothstep(w, w - 0.12, abs(vQ.x)) * vF;
    if (a < 0.02) discard;
    vec3 alb = mix(vec3(0.62, 0.36, 0.08), mix(vec3(0.34, 0.42, 0.10), vec3(0.72, 0.30, 0.24), step(0.7, vHue)), step(0.35, vHue)) ;
    // Blütenblätter und sattgrünes Laub im Dschungel
    alb = mix(alb, mix(vec3(0.95, 0.30, 0.45), mix(vec3(0.20, 0.50, 0.10), vec3(1.0, 0.72, 0.30), step(0.7, vHue)), step(0.35, vHue)), uWild) * (0.8 + 0.4 * smoothstep(0.02, 0.10, abs(vQ.x)));
    vec3 c = finish(alb * (uAmbSky * 0.9 + uAmbSun * 0.6 + uSunCol * (0.18 + back))).rgb;
    gl_FragColor = vec4(c * a, a);
  } else {
    float d = dot(vQ, vQ);
    if (d > 1.0) discard;
    float a = (1.0 - d) * (1.0 - d) * vF;
    vec3 c = (uSunCol * (0.035 + 0.55 * back) * open + uAmbSky * 0.10 * open + uTube * (0.12 * smoothstep(0.0, 4.0, td))) * a;
    c += vec3(0.75, 1.0, 0.28) * (vGlow * a * (0.15 + 1.5 * max(uLamp.y, 0.5 * smoothstep(0.0, 4.0, td))));
#ifdef DIRECT
    c *= 0.5;
#endif
    gl_FragColor = vec4(c, 0.0);
  }
}`,
      }),
    ),
  );
  m.frustumCulled = false;
  m.renderOrder = 11;
  return m;
}

/** So viele Schneeflocken fallen höchstens gleichzeitig */
const FLAKES = 1500;

/**
 * Schneefall: ein Quader um die Kamera, der sich mitbewegt und an den Rändern wieder einsetzt. Flocken sind weich,
 * taumeln im Wind, fangen Sonne und Laternenlicht und bleiben unter Dächern und im Tunnel aus.
 */
function flakesMesh(): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(FLAKES * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('iSeed', new InstancedBufferAttribute(seed, 4));
  g.instanceCount = FLAKES;
  const m = new Mesh(
    g,
    register(
      new ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
${BEND_GLSL}
uniform float uTime;
uniform vec4 uTunnel, uRoof;
attribute vec4 iSeed;
varying vec2 vQ;
varying vec3 vW;
varying float vA;
const vec3 BOX = vec3(26.0, 12.0, 38.0);
void main() {
  float big = iSeed.w * iSeed.w;
  // große Flocken fallen schneller; der Wind frischt auf und lässt nach
  vec3 p = iSeed.xyz * BOX;
  p.y -= uTime * (0.95 + 0.75 * big + 0.3 * iSeed.x);
  p.x += uTime * 0.42 + 0.8 * sin(uTime * 0.31 + iSeed.z * 2.0) + (0.22 + 0.2 * iSeed.y) * sin(uTime * (0.9 + iSeed.x) + iSeed.y * 6.28);
  p.z += uTime * 0.25 + 0.22 * cos(uTime * (0.8 + iSeed.z) + iSeed.x * 6.28);
  vec3 o = vec3(cameraPosition.x - BOX.x * 0.5, 0.02, cameraPosition.z - BOX.z + 1.0);
  vec3 q = mod(p - o, BOX);
  vec3 w = o + q;
  vW = w;
  vec3 e3 = eyeSpace(bendWorld(w));
  float dist = -e3.z;
  float size = 0.017 + 0.03 * big;
  // nie kleiner als ein Bildpunkt, dafür blasser: sonst flimmert die Ferne
  float least = dist * 0.0019;
  vA = min(1.0, size / least) * 0.92;
  size = max(size, least);
  vA *= smoothstep(0.0, 3.0, q.x) * smoothstep(BOX.x, BOX.x - 3.0, q.x) * smoothstep(0.0, 7.0, q.z) * smoothstep(0.7, 1.9, dist) * smoothstep(0.0, 0.25, q.y);
  vec2 a = min(uTunnel.xz - w.z, w.z - uTunnel.yw);
  vA *= 1.0 - smoothstep(-0.5, 2.0, max(a.x, a.y));
  if (abs(w.x) < uRoof.z && w.y < uRoof.w) vA *= 1.0 - smoothstep(-0.5, 2.0, min(uRoof.x - w.z, w.z - uRoof.y));
  vQ = position.xy;
  gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(e3 + vec3(position.xy * size, 0.0), 1.0);
}`,
        fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vW;
varying float vA;
void main() {
  float d = dot(vQ, vQ);
  if (d > 1.0) discard;
  float a = (1.0 - d) * (1.0 - 0.35 * d) * vA;
  vec3 v = normalize(cameraPosition - vW);
  float back = pow(max(0.0, dot(-v, uSunDir)), 5.0);
  vec3 lit = uAmbSky * 1.15 + uAmbGround * 0.5 + uSunCol * (0.24 + 0.5 * back);
  if (uLamp.y > 0.0) lit += streetLamps(vW, v) * (0.55 * uLamp.y);
  vec3 c = finish(lit * vec3(0.93, 0.96, 1.0)).rgb;
  gl_FragColor = vec4(c * a, a);
}`,
      }),
    ),
  );
  m.frustumCulled = false;
  m.renderOrder = 12;
  m.visible = false;
  return m;
}

/** Schmetterlinge am Wegrand: zwei Flügel, die auf- und zuklappen; jeder flattert um seinen festen Platz an der Strecke. */
function butterflies(count: number): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry();
  // je Flügel ein Viereck: x = Abstand vom Leib (mit Vorzeichen), y = Länge
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, -1, -1, 0, -1, 1, 0, 0, 1, 0, 0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('iSeed', new InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const m = new Mesh(
    g,
    register(
      new ShaderMaterial({
        uniforms: shared(),
        side: 2,
        vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
${STIR_GLSL}
uniform float uTime;
attribute vec4 iSeed;
varying vec2 vQ;
varying float vS;
flat varying vec3 vC;
const float LEN = 72.0;
void main() {
  float t = uTime * (0.55 + iSeed.x * 0.4) + iSeed.y * 40.0;
  float side = iSeed.z < 0.5 ? -1.0 : 1.0;
  float z0 = iSeed.w * LEN;
  float o = cameraPosition.z - LEN + 6.0;
  vec3 w = vec3(side * (4.7 + fract(iSeed.z * 2.0) * 3.6), 0.9 + 1.5 * iSeed.y, o + mod(z0 - o, LEN));
  w += vec3(sin(t * 1.3) * 0.7 + sin(t * 3.1) * 0.2, 0.35 * sin(t * 2.3) + 0.12 * sin(t * 7.0), cos(t * 1.1) * 0.8);
  // ein Stoß hebt sie an und trägt sie vom Weg weg
  vec3 stir = stirAt(w);
  w += vec3(side * min(1.2, abs(stir.x) * 1.4), min(1.4, stir.y * 1.6), stir.z * 0.7);
  vec2 dir = normalize(vec2(cos(t * 1.3) * 0.9 + 0.01, -sin(t * 1.1) * 0.9));
  float flap = sin(uTime * (13.0 + iSeed.x * 5.0) + iSeed.y * 20.0) * 0.5 + 0.35;
  float size = 0.12 + 0.07 * iSeed.x;
  vec2 td = min(uTunnel.xz - w.z, w.z - uTunnel.yw);
  size *= step(max(td.x, td.y), -1.0);
  float open = cos(flap * 1.35);
  vec3 r = vec3(-dir.y, 0.0, dir.x);
  w += (r * position.x * open + vec3(0.0, abs(position.x) * sin(flap * 1.35), 0.0) + vec3(dir.x, 0.15, dir.y) * position.y * 0.8) * size;
  vQ = vec2(abs(position.x), position.y);
  vec3 p = bendWorld(w);
  vFog = fogAt(p, w);
  vS = 0.65 + 0.5 * open;
  vC = iSeed.w < 0.3 ? vec3(0.05, 0.45, 0.95) : iSeed.w < 0.6 ? vec3(1.0, 0.42, 0.05) : iSeed.w < 0.8 ? vec3(0.95, 0.8, 0.15) : vec3(0.85, 0.2, 0.6);
  gl_Position = project(p);
}`,
        fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec2 vQ;
varying float vS;
flat varying vec3 vC;
void main() {
  // Vorder- und Hinterflügel
  float up = length((vQ - vec2(0.48, 0.38)) / vec2(0.52, 0.58));
  float low = length((vQ - vec2(0.36, -0.48)) / vec2(0.38, 0.44));
  float d = min(up, low);
  if (d > 1.0 && vQ.x > 0.05) discard;
  vec3 a = mix(vC, vec3(0.03, 0.02, 0.03), max(smoothstep(0.72, 0.86, d), step(vQ.x, 0.05)));
  vec3 col = a * (uAmbSky * 1.1 + uAmbSun * 0.5 + uSunCol * 0.32) * vS;
  gl_FragColor = finish(mix(col, vFog.rgb, vFog.a));
}`,
      }),
    ),
  );
  m.frustumCulled = false;
  return m;
}

/** Himmelslaternen: warme Lichter, die abends weit draußen langsam aufsteigen. */
function skyLanterns(count: number): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('iSeed', new InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const m = new Mesh(
    g,
    register(
      new ShaderMaterial({
        uniforms: shared({ uGlow: { value: 0 } }),
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
${BEND_GLSL}
uniform float uTime;
attribute vec4 iSeed;
varying vec2 vQ;
varying float vA;
const vec3 BOX = vec3(110.0, 40.0, 96.0);
void main() {
  // weit weg: Sie ziehen langsamer vorbei als die Straße
  vec3 p = iSeed.xyz * BOX;
  p.y += uTime * (0.5 + 0.35 * iSeed.w);
  p.x += sin(uTime * 0.17 + iSeed.w * 6.28) * 3.0;
  p.z += cameraPosition.z * 0.62;
  vec3 o = vec3(-BOX.x * 0.5, 11.0, cameraPosition.z - 52.0 - BOX.z);
  vec3 q = mod(p - o, BOX);
  vec3 w = o + q;
  // über der Strecke bleibt der Himmel frei
  w.x += sign(w.x) * 9.0;
  vA = smoothstep(0.0, 6.0, q.y) * smoothstep(BOX.y, BOX.y - 12.0, q.y) * smoothstep(0.0, 14.0, q.z) * smoothstep(BOX.z, BOX.z - 10.0, q.z);
  vA *= 0.82 + 0.18 * sin(uTime * (2.0 + iSeed.x * 2.0) + iSeed.y * 30.0);
  vec4 e = viewMatrix * vec4(bendWorld(w), 1.0);
  vQ = position.xy;
  e.xy += position.xy * (1.05 + 0.5 * iSeed.w);
  gl_Position = projectionMatrix * e;
}`,
        fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform float uGlow;
varying vec2 vQ;
varying float vA;
void main() {
  // Papierhülle: unten schmaler, von innen beleuchtet, dazu ein weicher Hof
  vec2 q = vQ * 2.6;
  float w = 0.62 + 0.20 * q.y;
  float body = smoothstep(w, w - 0.14, abs(q.x)) * smoothstep(-0.95, -0.80, q.y) * smoothstep(1.02, 0.78, q.y + q.x * q.x * 0.35);
  float hof = max(0.0, exp(-dot(vQ, vQ) * 4.5) - 0.0111);
  float k = vA * uGlow;
  vec3 c = mix(vec3(1.5, 0.52, 0.10), vec3(2.3, 1.35, 0.45), smoothstep(0.6, -0.9, q.y)) * body + vec3(0.65, 0.24, 0.05) * hof * 0.5;
  if (k * (body + hof) < 0.004) discard;
#ifdef DIRECT
  c *= 0.6;
#endif
  gl_FragColor = vec4(c * (k * steadyAdd()), body * k * 0.9);
}`,
      }),
    ),
  );
  m.frustumCulled = false;
  m.renderOrder = 5;
  m.visible = false;
  return m;
}

/** Ballons: Farben der Bahnen und fester Platz am Himmel (seitlich, Höhe, Größe) */
const BALLOONS = [
  { tint: [0xd9503a, 0xf3e6cf, 0xe8a33a], x: -34, y: 25, size: 0.92, at: 0.1 },
  { tint: [0x2f6fae, 0xf3e6cf, 0x58a6c9], x: 40, y: 31, size: 1.05, at: 0.62 },
] as const;
/** Abschnitt vor der Kamera, in dem die Ballons stehen (m) */
const SKY = { near: 62, depth: 120 };

export interface AmbientInput {
  dt: number;
  cam: Vector3;
  /** Stelle der Figur (absolute Meter) */
  s: number;
  dark: boolean;
  /** 0 Tag … 1 Nacht */
  night: number;
  /** Regen 0–1 */
  rain: number;
  chunks: readonly ChunkInfo[];
}

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3(1, 1, 1);
const tmpS2 = new Vector3();
const UP = new Vector3(0, 1, 0);

export class Ambient {
  readonly group = new Group();
  private flock = new Flock();
  private motes: Mesh;
  private flakes = flakesMesh();
  readonly rain = new Rain();
  private flies = butterflies(26);
  private jungle = false;
  private boats: Batch[];
  private balloons: Batch[];
  private lanterns = skyLanterns(30);
  /** Trupps am Wegrand, die auffliegen, wenn die Figur kommt */
  readonly birds = new Tauben();
  private time = 0;

  constructor(mats: PropMaterials, motes = 130) {
    this.motes = motesMesh(motes);
    this.boats = [buildSteamer, buildSail].map((b) => {
      const k = new Kit(6, false);
      b(k);
      const parts: [BufferGeometry, Material][] = [[k.g.build(), mats.solid]];
      if (k.glass.ni) parts.push([k.glass.build(), mats.glass]);
      return new Batch(parts, 4);
    });
    this.balloons = BALLOONS.map((b) => {
      const k = new Kit(6, false);
      buildBalloon(k, ...(b.tint as unknown as [number, number, number]));
      return new Batch([[k.g.build(), mats.solid]], 1);
    });
    this.flies.visible = false;
    this.group.add(this.lanterns, ...this.balloons.flatMap((b) => b.meshes), this.flock.mesh, this.birds.mesh, this.motes, this.flakes, ...this.rain.meshes, this.flies, ...this.boats.flatMap((b) => b.meshes));
  }

  setWorld(world: WorldId) {
    this.jungle = world === 'tempel';
    wild.value = this.jungle ? 1 : 0;
    this.birds.jungle = this.jungle;
  }

  /** Schneefall an oder aus; amount: Menge an Teilchen je Grafikstufe (0–1). */
  setSnow(on: boolean, amount = 1) {
    this.flakes.visible = on;
    this.flakes.geometry.instanceCount = Math.round(FLAKES * amount);
  }

  /** Großer Erfolg: Am Wegrand fliegt ein Schwarm auf. */
  startle(dark: boolean) {
    this.flock.startle(dark);
  }

  update(p: AmbientInput) {
    this.time += p.dt;
    this.flock.update(p.dt, p.cam, p.dark);
    // nachts und im Regen sitzen sie woanders
    this.birds.update(p.dt, p.s, p.chunks, p.night < 0.6 && p.rain < 0.3);
    // nachts schlafen die Falter, dann leuchten die Glühwürmchen
    this.flies.visible = this.jungle && !p.dark && p.night < 0.5 && p.rain < 0.5;
    this.rain.update(p.dt, p.cam.z, p.rain);
    for (const b of this.boats) b.begin();
    for (const c of p.chunks) {
      if (c.kind !== 'bridge') continue;
      // je Abschnitt ein Boot, das quer unter der Brücke hindurchfährt
      const n = Math.round(c.s0 / 24);
      const kind = n % 2;
      const dir = n % 4 < 2 ? 1 : -1;
      const speed = kind ? 2.1 : 3.0;
      const x = dir * (((((n * 47) % 100) + this.time * speed) % 130) - 65);
      const z = -c.s0 - 12 + Math.sin(this.time * 0.3 + n) * 0.8;
      tmpQ.setFromAxisAngle(UP, (dir * Math.PI) / 2);
      tmpM.compose(tmpP.set(x, WATER_Y + Math.sin(this.time * 1.3 + n) * 0.05, z), tmpQ, tmpS);
      this.boats[kind].add(tmpM);
    }
    for (const b of this.boats) b.end();

    // Ballons bei Tag und Abendlicht über der Stadt; sie ziehen viel langsamer vorbei als die Häuser
    this.balloons.forEach((b, i) => {
      b.begin();
      if (!this.jungle && !p.dark && p.night < 0.6 && p.rain < 0.5) {
        const d = BALLOONS[i];
        const u = (d.at * SKY.depth + p.cam.z * 0.3 + 1e6 * SKY.depth) % SKY.depth;
        // Rand weich: Sie sinken aus dem Dunst heran und steigen darüber hinweg
        const near = u / SKY.depth;
        const z = p.cam.z - SKY.near - SKY.depth + u;
        tmpQ.setFromAxisAngle(UP, this.time * 0.05 + i);
        tmpM.compose(tmpP.set(d.x * (1 + 0.25 * near) + Math.sin(this.time * 0.07 + i * 2) * 3, d.y + 34 * Math.max(0, near - 0.8) * 5 + Math.sin(this.time * 0.21 + i) * 1.2, z), tmpQ, tmpS2.setScalar(d.size * smoothstep(0, 0.12, near)));
        b.add(tmpM);
      }
      b.end();
    });
    const glow = smoothstep(0.35, 0.9, p.night);
    this.lanterns.visible = glow > 0.02 && !p.dark;
    this.lanterns.material.uniforms.uGlow.value = glow;
  }
}
