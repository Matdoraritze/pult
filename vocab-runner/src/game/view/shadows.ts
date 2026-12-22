// Sonnenschatten. Die feste Welt wird nur neu gezeichnet, wenn das Fenster ein Stück weiterrückt; in jedem Bild
// kommen dann nur die beweglichen Dinge dazu (Figur, Züge, Tore …). Das spart auf dem Handy den größten Teil der Arbeit.
import {
  DepthFormat,
  DepthTexture,
  DoubleSide,
  LessEqualCompare,
  LinearFilter,
  OrthographicCamera,
  ShaderMaterial,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { U } from './shading';

/** Ebenen für den Schattenwurf (zusätzlich zur Sichtebene 0). */
export const CAST_STATIC = 1;
export const CAST_LEAVES = 2;
export const CAST_MOVING = 3;

const BACK = 4; // Meter hinter der Kamera
const STEP = 12; // so oft rückt das Fenster weiter

function target(w: number, h: number) {
  const depth = new DepthTexture(w, h, UnsignedIntType);
  depth.format = DepthFormat;
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = depth.magFilter = LinearFilter;
  return new WebGLRenderTarget(w, h, { depthTexture: depth, generateMipmaps: false });
}

const depthVertex = /* glsl */ `
#ifdef LEAVES
attribute vec2 aUv;
varying vec2 vUv;
#endif
#include <common>
#include <skinning_pars_vertex>
void main() {
  vec3 transformed = position.xyz;
#ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinning_vertex>
#endif
  vec4 p = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
#ifdef LEAVES
  vUv = aUv * 32.0;
#endif
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
}`;

export class SunShadow {
  readonly cam = new OrthographicCamera();
  private fixed: WebGLRenderTarget;
  private out: WebGLRenderTarget;
  private solid: ShaderMaterial;
  private leaves: ShaderMaterial;
  private window = NaN;
  private sun = new Vector3();
  private dirty = true;
  /** wie oft die feste Welt neu gezeichnet wurde (Messung) */
  redraws = 0;

  constructor(
    readonly width: number,
    readonly height: number,
    /** Reichweite nach vorn in Metern */
    readonly reach: number,
    leafTex: { value: Texture | null },
  ) {
    this.fixed = target(width, height);
    this.out = target(width, height);
    const base = { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.2, polygonOffsetUnits: 6, colorWrite: false };
    this.solid = new ShaderMaterial({ ...base, vertexShader: depthVertex, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
    this.leaves = new ShaderMaterial({
      ...base,
      defines: { LEAVES: 1 },
      uniforms: { uLeaf: leafTex },
      vertexShader: depthVertex,
      fragmentShader: 'uniform sampler2D uLeaf; varying vec2 vUv; void main() { if (texture2D(uLeaf, vUv).a < 0.42) discard; gl_FragColor = vec4(1.0); }',
    });
    this.cam.matrixAutoUpdate = false;
    U.uShadow.value = this.out.depthTexture;
    U.uShadowP.value.x = 1 / width;
    U.uShadowP.value.y = 1 / height;
  }

  invalidate() {
    this.dirty = true;
  }

  /** Fenster auf die Strecke legen: von z0 (etwas hinter der Kamera) in Blickrichtung dir (−1 = voraus, +1 = zurück). */
  private fit(camZ: number, dir: number) {
    const L = this.sun;
    const cam = this.cam;
    // Achsen der Karte: quer zur Straße und längs der Straße
    const x = new Vector3(L.y, -L.x, 0).normalize();
    const y = new Vector3().crossVectors(L, x).normalize();
    const lo = new Vector3(Infinity, Infinity, Infinity);
    const hi = new Vector3(-Infinity, -Infinity, -Infinity);
    const p = new Vector3();
    for (const px of [-13, 13])
      for (const py of [-1, 12])
        for (const pz of [camZ - dir * BACK, camZ + dir * (this.reach + STEP)]) {
          p.set(px, py, pz);
          const q = new Vector3(p.dot(x), p.dot(y), p.dot(L));
          lo.min(q);
          hi.max(q);
        }
    // auf ganze Texel einrasten, damit die Ränder beim Laufen nicht flimmern
    const tx = (hi.x - lo.x) / this.width;
    const ty = (hi.y - lo.y) / this.height;
    const x0 = Math.floor(lo.x / tx) * tx;
    const y0 = Math.floor(lo.y / ty) * ty;
    const wx = hi.x - lo.x;
    const wy = hi.y - lo.y;
    cam.left = 0;
    cam.right = wx;
    cam.bottom = 0;
    cam.top = wy;
    cam.near = 0;
    cam.far = hi.z - lo.z + 75;
    const o = new Vector3().addScaledVector(x, x0).addScaledVector(y, y0).addScaledVector(L, hi.z + 70);
    cam.matrix.makeBasis(x, y, L).setPosition(o);
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.updateProjectionMatrix();
    const m = U.uShadowM.value;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    m.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }

  render(renderer: WebGLRenderer, scene: Scene, camZ: number, dir = -1) {
    const win = dir < 0 ? Math.floor(-camZ / STEP) : 1e7 + Math.floor(camZ / STEP);
    const prev = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    const override = scene.overrideMaterial;
    const cam = this.cam;
    if (this.dirty || win !== this.window || this.sun.distanceToSquared(U.uSunDir.value) > 1e-6) {
      this.window = win;
      this.dirty = false;
      this.sun.copy(U.uSunDir.value);
      this.fit((dir < 0 ? -win : win - 1e7) * STEP, dir);
      renderer.setRenderTarget(this.fixed);
      renderer.autoClear = true;
      cam.layers.set(CAST_STATIC);
      scene.overrideMaterial = this.solid;
      renderer.render(scene, cam);
      renderer.autoClear = false;
      cam.layers.set(CAST_LEAVES);
      scene.overrideMaterial = this.leaves;
      renderer.render(scene, cam);
      this.redraws++;
      // Ziel anlegen, damit gleich hineinkopiert werden kann
      renderer.setRenderTarget(this.out);
      renderer.initRenderTarget(this.out);
    }
    renderer.copyTextureToTexture(this.fixed.depthTexture!, this.out.depthTexture!);
    renderer.setRenderTarget(this.out);
    renderer.autoClear = false;
    cam.layers.set(CAST_MOVING);
    scene.overrideMaterial = this.solid;
    renderer.render(scene, cam);
    scene.overrideMaterial = override;
    renderer.autoClear = auto;
    renderer.setRenderTarget(prev);
  }

  dispose() {
    this.fixed.depthTexture?.dispose();
    this.out.depthTexture?.dispose();
    this.fixed.dispose();
    this.out.dispose();
    this.solid.dispose();
    this.leaves.dispose();
    U.uShadow.value = null;
  }
}
