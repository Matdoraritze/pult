// Vögel am Wegrand: Kleine Trupps picken auf dem Gehweg und fliegen auf, wenn die Figur nahe kommt oder neben ihnen
// landet. Sie sitzen neben der Strecke und steigen dort auch auf – über den Spuren ist nie einer. Wo sie sitzen, hängt nur
// von der Stelle der Strecke ab, nicht vom Zufall.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { clamp, makeRng } from '../util';
import { BEND_GLSL, FOG_GLSL, LIGHT_GLSL, register, shared } from './shading';
import { WALK_Y } from './world/street';
import type { ChunkInfo, ChunkKind } from './world/sequence';

/** Hier gibt es einen Rand mit festem Boden und freiem Himmel */
const PLACES: ReadonlySet<ChunkKind> = new Set<ChunkKind>(['city', 'park', 'hof', 'pfad']);
const CHUNK = 24;
/** innerster Platz (m neben der Mitte): Die äußerste Spur endet bei 3,75 m */
export const NEAREST = 4.75;
/** weiter außen stehen Häuser */
export const FARTHEST = 7.4;
/** So nah darf die Figur kommen: gut eine Sekunde vorher fliegen sie auf, damit man es bei jedem Tempo sieht */
export const shyAt = (speed: number) => clamp(speed * 1.05, 11, 34);
const FLIGHT = 3.2;
const MAX = 24;

export interface Bird {
  x: number;
  z: number;
  /** Blickrichtung im Sitzen (rad) */
  dir: number;
  /** eigener Takt 0–1 */
  seed: number;
  /** zögert so lange, bis er auffliegt (s) */
  lag: number;
}
export interface Troop {
  /** Mitte auf der Strecke (absolute Meter) */
  s: number;
  side: -1 | 1;
  birds: Bird[];
  /** Sekunden seit dem Aufscheuchen, −1 = sitzt */
  t: number;
  /** Tempo der Figur beim Auffliegen: So schnell fliegen sie ungefähr mit */
  v: number;
}

/** Der Trupp eines Abschnitts oder keiner – immer derselbe für dieselbe Stelle. */
export function troopAt(chunk: { s0: number; kind: ChunkKind }): Troop | null {
  if (!PLACES.has(chunk.kind)) return null;
  const n = Math.round(chunk.s0 / CHUNK);
  const rng = makeRng((n * 7919 + 101) >>> 0);
  rng();
  if (rng() > 0.55) return null;
  const side = rng() < 0.5 ? -1 : 1;
  const s = chunk.s0 + 4 + rng() * 16;
  const count = 3 + Math.floor(rng() * 4);
  const mid = NEAREST + 0.55 + rng() * 0.5;
  const birds = Array.from({ length: count }, () => ({
    x: side * Math.min(6.4, Math.max(NEAREST, mid + (rng() - 0.5) * 1.5)),
    z: -(s + (rng() - 0.5) * 2.6),
    dir: rng() * Math.PI * 2,
    seed: rng(),
    lag: rng() * 0.35,
  }));
  return { s, side, birds, t: -1, v: 0 };
}

/** Ort eines Vogels t Sekunden nach dem Aufscheuchen: steil nach oben, etwas nach außen, mit der Figur nach vorn. */
export function flightAt(b: Bird, side: number, t: number, v = 0): { x: number; y: number; z: number; up: number } {
  const u = Math.max(0, t - b.lag);
  const out = 1 - Math.exp(-u * 1.4);
  const x = b.x + side * out * Math.max(0, FARTHEST - Math.abs(b.x)) * (0.55 + 0.45 * b.seed);
  return { x, y: WALK_Y + u * (2.6 + 1.3 * b.seed) + u * u * 1.1, z: b.z - u * (4 + 4 * b.seed + v * 0.45), up: Math.min(1, u * 5) };
}

export class Tauben {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private place = new Float32Array(MAX * 4);
  private pose = new Float32Array(MAX * 4);
  private troops = new Map<number, Troop | null>();
  private wild = { value: 0 };
  private speed = 0;
  private last = 0;
  /** abgeschaltet bei ruhiger Bewegung */
  on = true;

  constructor() {
    const g = new InstancedBufferGeometry();
    const b = body();
    g.index = b.index;
    for (const k of ['position', 'aPart']) g.setAttribute(k, b.getAttribute(k));
    g.setAttribute('iPlace', new InstancedBufferAttribute(this.place, 4).setUsage(DynamicDrawUsage));
    g.setAttribute('iPose', new InstancedBufferAttribute(this.pose, 4).setUsage(DynamicDrawUsage));
    g.instanceCount = 0;
    this.mesh = new Mesh(g, material(this.wild));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  set jungle(on: boolean) {
    this.wild.value = on ? 1 : 0;
    this.troops.clear();
  }

  /** Etwas Lautes an dieser Stelle (Landung, Treffer): Im Umkreis fliegt alles auf. */
  scare(s: number, reach: number) {
    for (const t of this.troops.values()) if (t && t.t < 0 && Math.abs(t.s - s) < reach) this.rise(t);
  }

  /** Stand für Prüfungen: Vögel im Bild, davon in der Luft, und wie nah der innerste der Mitte kommt */
  get state() {
    const n = this.mesh.geometry.instanceCount;
    let flying = 0;
    let inner = Infinity;
    for (let i = 0; i < n; i++) {
      if (this.pose[i * 4 + 1] > 0) flying++;
      inner = Math.min(inner, Math.abs(this.place[i * 4]));
    }
    return { n, flying, inner };
  }

  private rise(t: Troop) {
    t.t = 0;
    t.v = this.speed;
  }

  /** @param s Stelle der Figur (absolute Meter) @param awake es ist hell und trocken genug */
  update(dt: number, s: number, chunks: readonly ChunkInfo[], awake: boolean) {
    const a = this.mesh.geometry;
    let n = 0;
    if (dt > 0) this.speed = clamp((s - this.last) / dt, 0, 45);
    this.last = s;
    if (this.on) {
      for (const c of chunks) {
        if (c.s0 > s + 90 || c.s0 + CHUNK < s - 12) continue;
        if (!this.troops.has(c.s0)) this.troops.set(c.s0, awake ? troopAt(c) : null);
      }
      for (const [key, t] of this.troops) {
        if (key + CHUNK < s - 14 || key > s + 400) {
          this.troops.delete(key);
          continue;
        }
        if (!t || t.t > FLIGHT + 0.4) continue;
        if (t.t >= 0) t.t += dt;
        else if (t.s - s < shyAt(this.speed)) this.rise(t);
        for (const b of t.birds) {
          if (n >= MAX) break;
          const f = flightAt(b, t.side, Math.max(0, t.t), t.v);
          this.place.set([f.x, f.y, f.z, b.seed], n * 4);
          this.pose.set([b.dir, f.up, t.side, 0], n * 4);
          n++;
        }
      }
    }
    a.instanceCount = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    a.attributes.iPlace.needsUpdate = true;
    a.attributes.iPose.needsUpdate = true;
  }
}

/** Kleiner Vogel aus wenigen Flächen. aPart: Abstand vom Rumpf (Flügel), Kopf 0–1, Bauch 0–1. Er blickt nach −z. */
function body(): BufferGeometry {
  const pos: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const tri = (...p: [number, number, number, number, number, number][]) => {
    const at = pos.length / 3;
    for (const [x, y, z, w, h, b] of p) {
      pos.push(x, y, z);
      part.push(w, h, b);
    }
    for (let i = 2; i < p.length; i++) index.push(at, at + i - 1, at + i);
  };
  // Rumpf: Ringe von der Brust zum Schwanz (z, Höhe der Mitte, halbe Breite, halbe Höhe)
  const rings = [[-0.13, 0.16, 0.02, 0.02], [-0.08, 0.145, 0.06, 0.065], [0.02, 0.13, 0.07, 0.07], [0.12, 0.125, 0.045, 0.04], [0.24, 0.115, 0.05, 0.008]];
  const N = 6;
  const ring = (r: number[], i: number): [number, number, number, number, number, number] => {
    const a = (i / N) * Math.PI * 2;
    return [Math.cos(a) * r[2], r[1] + Math.sin(a) * r[3], r[0], 0, 0, Math.sin(a) < -0.2 ? 1 : 0];
  };
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) tri(ring(rings[k], i), ring(rings[k], i + 1), ring(rings[k + 1], i + 1), ring(rings[k + 1], i));
  // Kopf und Schnabel
  const head = [[-0.2, 0.225, 0.012, 0.012], [-0.17, 0.235, 0.034, 0.036], [-0.125, 0.225, 0.036, 0.04], [-0.09, 0.19, 0.03, 0.03]];
  for (let k = 0; k + 1 < head.length; k++)
    for (let i = 0; i < N; i++) {
      const h = (r: number[], j: number) => {
        const v = ring(r, j);
        v[4] = 1;
        v[5] = 0;
        return v;
      };
      tri(h(head[k], i), h(head[k], i + 1), h(head[k + 1], i + 1), h(head[k + 1], i));
    }
  // Flügel: innen und außen
  for (const s of [-1, 1]) {
    tri([s * 0.05, 0.17, -0.07, 0.05, 0, 0], [s * 0.2, 0.17, -0.09, 0.5, 0, 0], [s * 0.19, 0.17, 0.05, 0.5, 0, 0], [s * 0.05, 0.17, 0.08, 0.05, 0, 0]);
    tri([s * 0.2, 0.17, -0.09, 0.5, 0, 0], [s * 0.38, 0.17, 0.0, 1, 0, 0], [s * 0.19, 0.17, 0.05, 0.5, 0, 0]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 3));
  g.setIndex(index);
  return g;
}

const material = (wild: { value: number }) =>
  register(
    new ShaderMaterial({
      uniforms: shared({ uWild: wild }),
      side: 2,
      vertexShader: /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
uniform float uTime, uWild;
attribute vec3 aPart;
attribute vec4 iPlace, iPose;
varying vec3 vW, vAlb;
void main() {
  float up = iPose.y, seed = iPlace.w;
  vec3 p = position;
  float wing = aPart.x;
  float beat = sin(uTime * (21.0 + 6.0 * seed) + seed * 40.0);
  if (wing > 0.0) {
    // im Sitzen liegen die Flügel an, im Flug schlagen sie
    vec3 folded = vec3(sign(p.x) * 0.066, 0.165 - 0.05 * wing, p.z * 0.6 + 0.05 + 0.10 * wing);
    vec3 open = vec3(p.x * (1.0 - 0.15 * abs(beat) * wing), p.y + wing * 0.30 * beat, p.z);
    p = mix(folded, open, up);
  }
  // picken: Der Kopf geht mal nach unten, dazwischen schaut er umher
  float t = uTime * (0.9 + seed * 0.7) + seed * 17.0;
  float peck = smoothstep(0.55, 0.9, sin(t)) * (0.6 + 0.4 * sin(t * 9.0)) * (1.0 - up);
  p.y -= aPart.y * peck * 0.17;
  p.z -= aPart.y * peck * 0.05;
  p *= mix(1.45, 1.85, uWild * 0.4 + 0.6 * up);
  // im Flug nach vorn und leicht nach außen gerichtet
  float a = mix(iPose.x + 0.5 * sin(t * 0.37) * (1.0 - up), -iPose.z * 0.35, up);
  vec2 c = vec2(cos(a), sin(a));
  p = vec3(p.x * c.x + p.z * c.y, p.y, -p.x * c.y + p.z * c.x);
  vec3 w = iPlace.xyz + p;
  vW = w;
  vec3 city = mix(vec3(0.20, 0.23, 0.30), vec3(0.42, 0.42, 0.44), step(0.62, seed));
  city = mix(city, vec3(0.10, 0.20, 0.17), aPart.y * 0.7);
  city = mix(city, vec3(0.07, 0.08, 0.10), smoothstep(0.7, 1.0, wing));
  vec3 wild = seed < 0.4 ? vec3(0.80, 0.07, 0.04) : seed < 0.7 ? vec3(0.03, 0.27, 0.78) : vec3(0.08, 0.52, 0.12);
  wild = mix(wild, seed < 0.4 ? vec3(0.05, 0.2, 0.75) : vec3(0.95, 0.6, 0.05), smoothstep(0.4, 0.9, wing));
  vAlb = mix(city, wild, uWild) * (1.0 - 0.45 * aPart.z);
  vec3 q = bendWorld(w);
  vFog = fogAt(q, w);
  gl_Position = project(q);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vW, vAlb;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(n, cameraPosition - vW) < 0.0) n = -n;
  Light L = lightAt(vW, n);
  vec3 lit = ambientAt(n) * L.open + uSunCol * (max(0.0, dot(n, uSunDir)) * 0.8 + 0.06) * L.sun;
  if (uLamp.y > 0.0) lit += streetLamps(vW, n) * uLamp.y;
  gl_FragColor = finish(mix(vAlb * lit, vFog.rgb, vFog.a));
}`,
    }),
  );
