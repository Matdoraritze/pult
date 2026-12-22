// Leuchtspuren: Bänder, die Schuhe, Hände und Schultern hinter sich herziehen. Die Bänder drehen sich zur Kamera.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

const POINTS = 22;

export class Trails {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** je Band: letzte Orte (neueste zuerst) */
  private hist: Vector3[][];
  private pos: Float32Array;
  private dir: Float32Array;
  private acc = 0;
  private u = { uCol: { value: new Color(1, 1, 1) }, uK: { value: 0 }, uWide: { value: 0.09 } };
  private filled = false;

  constructor(private count: number) {
    const n = count * POINTS;
    this.hist = Array.from({ length: count }, () => Array.from({ length: POINTS }, () => new Vector3()));
    this.pos = new Float32Array(n * 2 * 3);
    this.dir = new Float32Array(n * 2 * 3);
    const info = new Float32Array(n * 2 * 2);
    const idx: number[] = [];
    for (let b = 0; b < count; b++)
      for (let i = 0; i < POINTS; i++) {
        const v = (b * POINTS + i) * 2;
        info.set([i / (POINTS - 1), -1, i / (POINTS - 1), 1], v * 2);
        if (i < POINTS - 1) idx.push(v, v + 1, v + 3, v, v + 3, v + 2);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('aDir', new BufferAttribute(this.dir, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('aInfo', new BufferAttribute(info, 2));
    g.setIndex(idx);
    this.mesh = new Mesh(
      g,
      register(
        new ShaderMaterial({
          uniforms: shared(this.u),
          transparent: true,
          depthWrite: false,
          side: 2,
          forceSinglePass: true,
          blending: AdditiveBlending,
          vertexShader: /* glsl */ `
${BEND_GLSL}
attribute vec3 aDir;
attribute vec2 aInfo;
uniform float uWide;
varying vec2 vI;
void main() {
  vI = aInfo;
  vec3 p = bendWorld((modelMatrix * vec4(position, 1.0)).xyz);
  vec3 side = cross(aDir, normalize(cameraPosition - p));
  float l = length(side);
  p += (l > 0.001 ? side / l : vec3(1.0, 0.0, 0.0)) * aInfo.y * uWide * (1.0 - 0.75 * aInfo.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
          fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform vec3 uCol;
uniform float uK;
varying vec2 vI;
void main() {
  float a = (1.0 - vI.x) * (1.0 - vI.x) * smoothstep(0.0, 0.06, vI.x);
  float core = exp(-vI.y * vI.y * 9.0);
  float wide = 1.0 - vI.y * vI.y;
  vec3 c = uCol * (wide * 0.55) + mix(uCol, vec3(2.2), 0.6) * core * 0.8;
  c *= a * uK;
#ifdef DIRECT
  c *= 0.6;
#endif
  gl_FragColor = vec4(c, 1.0);
}`,
        }),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  /** @param heads  Anfangspunkte der Bänder @param k Stärke 0–1 */
  update(dt: number, heads: readonly Vector3[], k: number, color: Color, wide = 0.09) {
    this.mesh.visible = k > 0.01;
    this.u.uK.value = k;
    this.u.uCol.value.copy(color);
    this.u.uWide.value = wide;
    if (k <= 0.01) {
      this.filled = false;
      return;
    }
    if (!this.filled) {
      this.filled = true;
      this.hist.forEach((h, b) => h.forEach((p) => p.copy(heads[b])));
    }
    this.acc += dt;
    const step = 1 / 75;
    const shift = Math.min(POINTS - 2, Math.floor(this.acc / step));
    this.acc -= Math.floor(this.acc / step) * step;
    for (let b = 0; b < this.count; b++) {
      const h = this.hist[b];
      // Lücken bei niedriger Bildrate gleichmäßig auffüllen
      const from = h[0].clone();
      for (let s = 1; s <= shift; s++) {
        const p = h.pop()!;
        p.lerpVectors(from, heads[b], s / Math.max(1, shift));
        h.unshift(p);
      }
      h[0].copy(heads[b]);
      for (let i = 0; i < POINTS; i++) {
        const p = h[i];
        const q = h[Math.min(POINTS - 1, i + 1)];
        const o = h[Math.max(0, i - 1)];
        const v = (b * POINTS + i) * 6;
        const dx = o.x - q.x;
        const dy = o.y - q.y;
        const dz = o.z - q.z;
        const l = Math.hypot(dx, dy, dz) || 1;
        for (const e of [0, 3]) {
          this.pos[v + e] = p.x;
          this.pos[v + e + 1] = p.y;
          this.pos[v + e + 2] = p.z;
          this.dir[v + e] = dx / l;
          this.dir[v + e + 1] = dy / l;
          this.dir[v + e + 2] = l === 1 && !dz ? 1 : dz / l;
        }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aDir.needsUpdate = true;
  }
}
