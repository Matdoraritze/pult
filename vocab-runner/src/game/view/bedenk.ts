// Countdown der Überlegungsphase: ein Lichtring am Boden um die Figur, der langsam abläuft. Beim Loslaufen springt er
// als Welle auf. Ruhig genug, um daneben zu lesen – die letzten drei Sekunden schlagen sanft mit.
import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { clamp, damp } from '../util';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

const SIZE = 3.4;

export class ThinkRing {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private on = 0;
  private burst = 9;
  private beat = 0;
  private warm = 0;

  constructor() {
    const g = new PlaneGeometry(SIZE, SIZE);
    g.rotateX(-Math.PI / 2);
    this.mesh = new Mesh(
      g,
      register(
        new ShaderMaterial({
          uniforms: shared({ uOn: { value: 0 }, uLeft: { value: 1 }, uBurst: { value: 1 }, uBeat: { value: 0 }, uWarm: { value: 0 } }),
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          vertexShader: /* glsl */ `
${BEND_GLSL}
varying vec2 vQ;
varying vec3 vP;
void main() {
  vQ = uv * 2.0 - 1.0;
  vP = bendWorld((modelMatrix * vec4(position, 1.0)).xyz);
  gl_Position = project(vP);
}`,
          fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform float uOn, uLeft, uBurst, uBeat, uWarm;
varying vec2 vQ;
varying vec3 vP;
void main() {
  float r = length(vQ) * ${(SIZE / 2).toFixed(2)};
  // vorn (zum Tor hin) beginnt der Bogen, er läuft im Uhrzeigersinn ab
  float a = atan(vQ.x, vQ.y) / 6.2831853 + 0.5;
  a = fract(a + 0.5);
  float aa = fwidth(r) * 1.2 + 0.004;
  float R = 0.92 + 0.05 * uBeat;
  float band = 1.0 - smoothstep(0.035, 0.035 + aa, abs(r - R));
  float glow = exp(-abs(r - R) * 9.0) * 0.35;
  float edge = 0.004 + aa * 0.12;
  float lit = 1.0 - smoothstep(uLeft - edge, uLeft + edge, a);
  float tip = exp(-pow((a - uLeft) * 6.2831853 * R * 8.0, 2.0)) * band;
  vec3 gold = mix(vec3(1.15, 0.86, 0.42), vec3(1.35, 0.55, 0.24), uWarm);
  vec3 c = gold * ((band * 1.25 + glow) * lit + tip * 1.4) + vec3(0.7, 0.78, 0.9) * band * (1.0 - lit) * 0.16;
  // leiser Lichtsee darunter
  c += gold * exp(-r * r * 2.2) * 0.10;
  c *= uOn;
  if (uBurst < 1.0) {
    float w = 0.92 + uBurst * 0.75;
    c += gold * exp(-pow((r - w) * 9.0, 2.0)) * (1.0 - uBurst) * (1.0 - uBurst) * 1.8;
  }
#ifdef DIRECT
  c *= 0.6;
#endif
  gl_FragColor = vec4(c, 1.0);
}`,
        }),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** Loslaufen: Der Ring springt auf. */
  go() {
    this.burst = 0;
  }
  /** eine der letzten drei Sekunden */
  tick() {
    this.beat = 1;
  }

  /** @param left Anteil der Zeit, der noch bleibt; null = keine Überlegungsphase */
  update(dt: number, x: number, z: number, left: number | null) {
    this.on = left === null ? 0 : damp(this.on, 1, 7, dt);
    this.burst += dt / 0.45;
    this.beat *= Math.exp(-dt * 5);
    const u = this.mesh.material.uniforms;
    if (left !== null) {
      u.uLeft.value = left;
      this.warm = damp(this.warm, left < 0.44 ? 1 : 0, 4, dt);
    }
    u.uOn.value = this.on;
    u.uBurst.value = clamp(this.burst, 0, 1);
    u.uBeat.value = this.beat;
    u.uWarm.value = this.warm;
    this.mesh.visible = this.on > 0.01 || this.burst < 1;
    // beim Aufspringen bleibt er stehen, wo die Figur gewartet hat
    if (left !== null) this.mesh.position.set(x, 0.045, z);
  }
}
