// Lichthöfe: weiche, zur Kamera gedrehte Lichtflecken für Scheinwerfer, Warnleuchten, Münzglanz und Power-ups.
// Alle zusammen brauchen einen einzigen Zeichenaufruf.
import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

export class Halos {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private pos: Float32Array;
  private col: Float32Array;
  private n = 0;

  constructor(private capacity = 96) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new Float32Array(capacity * 4);
    this.col = new Float32Array(capacity * 4);
    g.setAttribute('iPos', new InstancedBufferAttribute(this.pos, 4).setUsage(DynamicDrawUsage));
    g.setAttribute('iCol', new InstancedBufferAttribute(this.col, 4).setUsage(DynamicDrawUsage));
    g.instanceCount = 0;
    this.mesh = new Mesh(
      g,
      register(
        new ShaderMaterial({
          uniforms: shared(),
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          vertexShader: /* glsl */ `
${BEND_GLSL}
attribute vec4 iPos, iCol;
varying vec2 vQ;
varying vec4 vC;
varying vec3 vP;
void main() {
  vQ = position.xy;
  vC = iCol;
  vP = bendWorld((modelMatrix * vec4(iPos.xyz, 1.0)).xyz);
  vec4 v = viewMatrix * vec4(vP, 1.0);
  // etwas zur Kamera rücken, damit das eigene Gehäuse den Hof nicht anschneidet
  v.xyz *= 1.0 - min(0.4, 0.35 / max(0.5, -v.z));
  // ganz ferne Lichter bleiben als Punkt sichtbar
  float s = max(iPos.w, -v.z * 0.0045);
  v.xy += position.xy * s;
  gl_Position = projectionMatrix * v;
}`,
          fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec2 vQ;
varying vec4 vC;
varying vec3 vP;
void main() {
  float d = dot(vQ, vQ);
  if (d > 1.0) discard;
  // w: 0 = weicher Hof, 1 = Stern mit Strahlen
  float g = exp(-d * 5.5) - 0.0041;
  float core = exp(-d * 60.0);
  float ray = exp(-abs(vQ.x) * 26.0) * exp(-abs(vQ.y) * 3.2) + exp(-abs(vQ.y) * 26.0) * exp(-abs(vQ.x) * 3.2);
  float a = mix(g + core * 1.4, core * 2.0 + ray * (1.0 - d), vC.w);
  float len = length(vP - cameraPosition);
  a *= exp(-pow(max(0.0, len - uFogP.x) * uFogP.y * 0.8, 1.6));
#ifdef DIRECT
  gl_FragColor = vec4(vC.rgb * a * 0.5, 1.0);
#else
  gl_FragColor = vec4(vC.rgb * (a * steadyAdd()), 1.0);
#endif
}`,
        }),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  begin() {
    this.n = 0;
  }

  /** @param star 0 = weicher Hof, 1 = funkelnder Stern */
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, star = 0) {
    if (this.n >= this.capacity) return;
    const o = this.n++ * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = size;
    this.col[o] = r;
    this.col[o + 1] = g;
    this.col[o + 2] = b;
    this.col[o + 3] = star;
  }

  end() {
    const g = this.mesh.geometry;
    g.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    g.attributes.iPos.needsUpdate = true;
    g.attributes.iCol.needsUpdate = true;
  }
}
