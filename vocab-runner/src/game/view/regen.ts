// Regen: fallende Tropfen und die kleinen Kronen, wo sie auf der Strecke aufschlagen. Beide bewegen sich mit der Kamera
// mit und setzen an den Rändern wieder ein, wie der Schnee in ambient.ts. Nässe, Pfützen und Ringe stehen in shading.ts.
import {
  BufferAttribute,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector3,
} from 'three';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

/** So viele Tropfen fallen und so viele Kronen spritzen höchstens gleichzeitig */
const DROPS = 1500;
const SPLASHES = 150;
/** Fallgeschwindigkeit mit etwas Wind (m/s) */
const FALL = new Vector3(0.9, -9.5, 0.6);

type RainMesh = Mesh<InstancedBufferGeometry, ShaderMaterial>;

function quads(count: number, vertexShader: string, fragmentShader: string, extra: Record<string, { value: unknown }> = {}): RainMesh {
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
        uniforms: shared(extra),
        transparent: true,
        depthWrite: false,
        // Bänder wechseln je nach Blick die Seite
        side: 2,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader,
        fragmentShader,
      }),
    ),
  );
  m.frustumCulled = false;
  m.renderOrder = 12;
  m.visible = false;
  return m;
}

/** Wo es trocken bleibt: im Tunnel und unter dem Bahnhofsdach (dieselben Grenzen wie bei den Schneeflocken) */
const DRY_GLSL = /* glsl */ `
float wetAir(vec3 w) {
  vec2 a = min(uTunnel.xz - w.z, w.z - uTunnel.yw);
  float k = 1.0 - smoothstep(-0.5, 2.0, max(a.x, a.y));
  if (abs(w.x) < uRoof.z && w.y < uRoof.w) k *= 1.0 - smoothstep(-0.5, 2.0, min(uRoof.x - w.z, w.z - uRoof.y));
  return k;
}
`;

/** Tropfen als kurze Striche in Fallrichtung: Läuft die Kamera schneller, kommen sie ihr schräger entgegen. */
const dropsMesh = (rush: { value: Vector3 }) =>
  quads(
    DROPS,
    /* glsl */ `
${BEND_GLSL}
uniform float uTime;
uniform vec2 uRain;
uniform vec3 uRush;
uniform vec4 uTunnel, uRoof;
attribute vec4 iSeed;
varying vec2 vQ;
varying vec3 vW;
varying float vA;
${DRY_GLSL}
const vec3 BOX = vec3(22.0, 11.0, 30.0);
void main() {
  vec3 p = iSeed.xyz * BOX + vec3(${FALL.x.toFixed(2)}, ${FALL.y.toFixed(2)}, ${FALL.z.toFixed(2)}) * (0.86 + 0.28 * iSeed.w) * uTime;
  vec3 o = vec3(cameraPosition.x - BOX.x * 0.5, 0.02, cameraPosition.z - BOX.z + 1.0);
  vec3 q = mod(p - o, BOX);
  vec3 w = o + q;
  vW = w;
  // Spur des Tropfens während einer kurzen Belichtung
  vec3 a = eyeSpace(bendWorld(w));
  vec3 b = eyeSpace(bendWorld(w - uRush * 0.021));
  float dist = -a.z;
  float size = 0.0055 + 0.004 * iSeed.w;
  float least = dist * 0.00085;
  vA = min(1.0, size / least) * smoothstep(0.0, 2.5, q.x) * smoothstep(BOX.x, BOX.x - 2.5, q.x) * smoothstep(0.0, 8.0, q.z) * smoothstep(1.6, 4.6, dist);
  vA *= step(fract(iSeed.w * 7.13), uRain.x) * wetAir(w);
  size = max(size, least);
  vQ = position.xy;
  vec2 along = b.xy / min(b.z, -0.2) - a.xy / min(a.z, -0.2);
  vec2 side = normalize(vec2(-along.y, along.x) + 1e-6);
  vec3 e = mix(a, b, position.y * 0.5 + 0.5);
  e.xy += side * position.x * size;
  gl_Position = vA < 0.01 || b.z > -0.4 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(e, 1.0);
}`,
    /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vW;
varying float vA;
void main() {
  // vorn am hellsten, nach hinten ausgezogen
  float a = (1.0 - vQ.x * vQ.x) * smoothstep(1.0, -0.4, vQ.y) * vA;
  vec3 v = normalize(cameraPosition - vW);
  float back = pow(max(0.0, dot(-v, uSunDir)), 4.0);
  vec3 lit = uAmbSky * 1.5 + uAmbGround * 0.4 + uSunCol * (0.1 + 0.5 * back);
  if (uLamp.y > 0.0) lit += streetLamps(vW, v) * (0.75 * uLamp.y);
  vec3 c = finish(lit).rgb;
  a *= 0.42;
  gl_FragColor = vec4(c * a, a);
}`,
    { uRush: rush },
  );

/** Kronen: drei Tröpfchen springen aus dem Aufschlag und fallen zurück. Jede Runde sitzt an einer anderen Stelle. */
const splashMesh = () =>
  quads(
    SPLASHES,
    /* glsl */ `
${BEND_GLSL}
uniform float uTime;
uniform vec2 uRain;
uniform vec4 uTunnel, uRoof;
attribute vec4 iSeed;
varying vec2 vQ;
varying vec3 vW;
varying float vA, vK;
${DRY_GLSL}
float h1(float n) { return fract(sin(n * 78.233) * 43758.5453); }
const vec2 BOX = vec2(8.0, 16.0);
void main() {
  float turn = uTime * (2.3 + iSeed.z) + iSeed.w;
  float n = floor(turn);
  vK = fract(turn);
  vec2 spot = vec2(h1(iSeed.x * 91.0 + n * 0.731), h1(iSeed.y * 57.0 + n * 1.317)) * BOX;
  // fester Platz auf der Straße, auch wenn die Kamera weiterzieht
  float z0 = cameraPosition.z - 2.0;
  vec3 w = vec3(spot.x - BOX.x * 0.5, 0.0, z0 - mod(z0 - spot.y, BOX.y));
  vW = w;
  vec3 e = eyeSpace(bendWorld(w));
  float size = 0.09 + 0.07 * iSeed.x;
  vA = step(fract(iSeed.w * 5.7), uRain.x) * wetAir(w) * smoothstep(BOX.y, 6.0, z0 - w.z) * (1.0 - vK);
  vQ = position.xy;
  gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(e + vec3(position.x * size * 1.3, (position.y + 1.0) * size, 0.03), 1.0);
}`,
    /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec3 vW;
varying float vA, vK;
float dot2(vec2 c, float r) { vec2 d = vQ - c; return smoothstep(r, r * 0.35, length(d)); }
void main() {
  float up = 3.4 * vK * (1.0 - vK) - 0.86;
  float a = max(max(dot2(vec2(-0.75 * vK, up * 0.8), 0.15), dot2(vec2(0.8 * vK, up * 0.7 - 0.1), 0.13)), dot2(vec2(0.1 * vK, up), 0.17));
  a = max(a, dot2(vec2(0.0, -0.92), 0.42 * (1.0 - vK)) * 0.6) * vA * 0.5;
  if (a < 0.01) discard;
  vec3 lit = uAmbSky * 1.7 + uSunCol * 0.16;
  if (uLamp.y > 0.0) lit += streetLamps(vW + vec3(0.0, 0.1, 0.0), vec3(0.0, 1.0, 0.0)) * (0.8 * uLamp.y);
  gl_FragColor = vec4(finish(lit).rgb * a, a);
}`,
  );

export class Rain {
  private readonly rush = { value: FALL.clone().negate() };
  private readonly drops = dropsMesh(this.rush);
  private readonly splashes = splashMesh();
  readonly meshes = [this.drops, this.splashes];
  private lastZ = 0;
  private pace = 0;

  /** Menge an Teilchen: Grafikstufe und Einstellung (0–1) */
  set amount(k: number) {
    this.drops.geometry.instanceCount = Math.round(DROPS * k);
    this.splashes.geometry.instanceCount = Math.round(SPLASHES * k);
  }

  update(dt: number, camZ: number, rain: number) {
    const on = rain > 0.01;
    this.drops.visible = this.splashes.visible = on;
    // Tempo der Kamera, ohne den Sprung beim Versetzen der Welt
    if (dt > 0) {
      const v = (camZ - this.lastZ) / dt;
      if (Math.abs(v) < 60) this.pace += (v - this.pace) * Math.min(1, dt * 6);
    }
    this.lastZ = camZ;
    if (on) this.rush.value.set(FALL.x, FALL.y, FALL.z - this.pace);
  }
}
