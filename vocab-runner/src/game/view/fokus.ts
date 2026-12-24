// Fokus-Modus: eine ruhige Lichtbahn, die der Figur vorausläuft, und ein Ring um ihre Füße. Beides liegt flach auf der
// Strecke und lässt Tore und Fragen frei.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, ShaderMaterial } from 'three';
import { clamp, damp } from '../util';
import type { Halos } from './halos';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

const LENGTH = 52;
const WIDTH = 2.3;

/** Streifen vor der Figur (−z), fein genug unterteilt für die Krümmung der Welt. */
function pathGeometry(): BufferGeometry {
  const rows = 26;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const v = (j / rows) ** 1.5;
    for (const u of [0, 1]) {
      pos.push((u - 0.5) * WIDTH, 0, 1.2 - v * LENGTH);
      uv.push(u, v);
    }
    if (j < rows) idx.push(j * 2, j * 2 + 1, j * 2 + 3, j * 2, j * 2 + 3, j * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

export class FocusPath {
  readonly group = new Group();
  private u = { uOn: { value: 0 }, uFlow: { value: 0 } };
  private path: Mesh;

  constructor(private halos: Halos) {
    this.path = new Mesh(
      pathGeometry(),
      register(
        new ShaderMaterial({
          uniforms: shared(this.u),
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          vertexShader: /* glsl */ `
${BEND_GLSL}
varying vec3 vQ;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vQ = vec3((uv.x - 0.5) * ${WIDTH.toFixed(1)}, uv.y, uv.y * ${LENGTH.toFixed(1)});
  gl_Position = project(bendWorld(w.xyz));
}`,
          fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform float uOn, uFlow;
varying vec3 vQ;
void main() {
  // zwei feine Ränder, dazwischen Winkel, die nach vorn laufen
  float x = abs(vQ.x);
  float px = fwidth(vQ.x) + 0.008;
  float edge = smoothstep(px * 1.6 + 0.02, 0.0, abs(x - 0.98));
  float glow = exp(-pow((x - 0.98) * 5.0, 2.0)) * 0.22;
  float d = fract((vQ.z + x * 0.75) / 5.2 - uFlow);
  float pz = fwidth(vQ.z) / 5.2 + 0.01;
  float chev = smoothstep(0.0, pz + 0.02, d) * smoothstep(0.15, 0.15 - pz - 0.03, d) * smoothstep(0.72, 0.55, x);
  float grow = smoothstep(uOn * 1.15, uOn * 1.15 - 0.15, vQ.y);
  float a = (edge * 0.75 + glow + chev * 0.42) * grow * smoothstep(1.0, 0.45, vQ.y) * smoothstep(0.0, 0.05, vQ.y);
#ifdef DIRECT
  a *= 0.55;
#endif
  gl_FragColor = vec4(vec3(0.20, 1.10, 0.88) * (a * steadyAdd()), 1.0);
}`,
        }),
      ),
    );
    this.path.position.y = 0.075;
    this.path.renderOrder = 6;
    this.path.frustumCulled = false;
    this.path.visible = false;
    this.group.add(this.path);
  }

  /** @param left Restzeit (0 = aus) */
  update(dt: number, x: number, y: number, z: number, left: number) {
    const u = this.u.uOn;
    u.value = left > 0 ? Math.min(1, u.value + dt * 1.3) : damp(u.value, 0, 5, dt);
    this.path.visible = u.value > 0.01;
    if (!this.path.visible) return;
    const blink = left > 0 && left < 3 ? 0.6 + 0.4 * Math.cos(left * 12) : 1;
    this.u.uFlow.value = (this.u.uFlow.value + dt * 1.1) % 1;
    this.path.position.x = damp(this.path.position.x, x, 12, dt);
    this.path.position.z = z;
    const k = clamp(u.value * 1.4, 0, 1) * blink;
    this.halos.add(x, y + 1.0, z + 0.1, 1.7, 0.05 * k, 0.24 * k, 0.2 * k);
    this.halos.add(x, 0.12, z, 1.1, 0.06 * k, 0.32 * k, 0.26 * k);
  }
}
