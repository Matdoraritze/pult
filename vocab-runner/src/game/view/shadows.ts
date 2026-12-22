// Sonnenschatten in zwei Lagen. Die feste Welt liegt auf einer eigenen Karte und wird nur neu gezeichnet, wenn das
// Fenster ein Stück weiterrückt – im Hintergrund und über mehrere Bilder verteilt, damit es dabei nie ruckelt.
// In jedem Bild kommen dann nur die beweglichen Dinge dazu (Figur, Züge, Tore …).
import {
  DepthFormat,
  DepthTexture,
  DoubleSide,
  Frustum,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  UnsignedShortType,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type Mesh,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { U } from './shading';

/** Ebenen für den Schattenwurf (zusätzlich zur Sichtebene 0): feste Welt und Bewegliches. */
export const CAST_FIXED = 1;
export const CAST_MOVING = 3;

const BACK = 7; // Meter hinter der Kamera
const STEP = 12; // so oft rückt das Fenster weiter
const EARLY = 5; // so viele Meter vorher beginnt die Arbeit am nächsten Fenster
const BUDGET = 26000; // Dreiecke der festen Welt je Bild

/** Feste Netze, die in das Lichtfenster ragen: Körper und Laub (mit Löchern in der Blattform). */
export type Casters = (view: Frustum, solid: Mesh[], leaves: Mesh[]) => void;

function target(w: number, h: number) {
  // 16 Bit genügen (3 mm Auflösung) und halbieren den Speicherverkehr
  const depth = new DepthTexture(w, h, UnsignedShortType);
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

const triangles = (g: BufferGeometry) => (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;

/** Eine Karte der festen Welt: ihr Fenster auf die Strecke und was darauf noch zu zeichnen ist. */
class Plate {
  readonly target: WebGLRenderTarget;
  readonly cam = new OrthographicCamera();
  /** von der Welt auf die Karte */
  readonly matrix = new Matrix4();
  readonly sun = new Vector3();
  win = NaN;
  dir = -1;
  version = -1;
  readonly solid: Mesh[] = [];
  readonly leaves: Mesh[] = [];

  constructor(w: number, h: number) {
    this.target = target(w, h);
    this.cam.matrixAutoUpdate = false;
    this.cam.matrixWorldAutoUpdate = false;
  }
  get busy() {
    return this.solid.length + this.leaves.length > 0;
  }
  /** angefangene Arbeit verwerfen */
  drop() {
    this.solid.length = this.leaves.length = 0;
    this.win = NaN;
  }
}

export class SunShadow {
  /** die gezeigte Karte der festen Welt und die, an der gerade gearbeitet wird */
  private shown: Plate;
  private draft: Plate;
  /** feste und bewegliche Schatten zusammen – diese Karte sehen die Materialien */
  private out: WebGLRenderTarget;
  private solid: ShaderMaterial;
  private leaves: ShaderMaterial;
  private stage = new Scene();
  private version = 0;
  private view = new Frustum();
  private m4 = new Matrix4();
  /** wie oft die feste Welt neu gezeichnet wurde: insgesamt und davon in einem Rutsch (Messung) */
  redraws = 0;
  atOnce = 0;

  constructor(
    readonly width: number,
    readonly height: number,
    /** Reichweite nach vorn in Metern */
    readonly reach: number,
    leafTex: { value: Texture | null },
  ) {
    this.shown = new Plate(width, height);
    this.draft = new Plate(width, height);
    this.out = target(width, height);
    const base = { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.2, polygonOffsetUnits: 4, colorWrite: false };
    this.solid = new ShaderMaterial({ ...base, vertexShader: depthVertex, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
    this.leaves = new ShaderMaterial({
      ...base,
      defines: { LEAVES: 1 },
      uniforms: { uLeaf: leafTex },
      vertexShader: depthVertex,
      fragmentShader: 'uniform sampler2D uLeaf; varying vec2 vUv; void main() { if (texture2D(uLeaf, vUv).a < 0.42) discard; gl_FragColor = vec4(1.0); }',
    });
    this.stage.matrixWorldAutoUpdate = false;
    U.uShadow.value = this.out.depthTexture;
    U.uShadowP.value.x = 1 / width;
    U.uShadowP.value.y = 1 / height;
  }

  /** In der Nähe ist etwas Neues aufgetaucht: Karte bei nächster Gelegenheit erneuern. */
  invalidate() {
    this.version++;
  }

  /** Fenster auf die Strecke legen: von z0 (etwas hinter der Kamera) in Blickrichtung dir (−1 = voraus, +1 = zurück). */
  private fit(p: Plate, camZ: number, dir: number) {
    const L = p.sun;
    const cam = p.cam;
    // Achsen der Karte: quer zur Straße und längs der Straße
    const x = new Vector3(L.y, -L.x, 0).normalize();
    const y = new Vector3().crossVectors(L, x).normalize();
    const lo = new Vector3(Infinity, Infinity, Infinity);
    const hi = new Vector3(-Infinity, -Infinity, -Infinity);
    const c = new Vector3();
    const q = new Vector3();
    for (const px of [-13, 13])
      for (const py of [-1, 12])
        for (const pz of [camZ - dir * BACK, camZ + dir * (this.reach + STEP)]) {
          c.set(px, py, pz);
          q.set(c.dot(x), c.dot(y), c.dot(L));
          lo.min(q);
          hi.max(q);
        }
    // auf ganze Texel einrasten, damit die Ränder beim Laufen nicht flimmern
    const wx = hi.x - lo.x;
    const wy = hi.y - lo.y;
    const x0 = Math.floor((lo.x * this.width) / wx) * (wx / this.width);
    const y0 = Math.floor((lo.y * this.height) / wy) * (wy / this.height);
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
    p.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    p.matrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }

  /** Karte für ein Fenster beginnen: leeren und sammeln, was hineingehört. */
  private begin(r: WebGLRenderer, p: Plate, casters: Casters, win: number, dir: number) {
    p.drop();
    p.win = win;
    p.dir = dir;
    p.version = this.version;
    p.sun.copy(U.uSunDir.value);
    this.fit(p, dir * win * STEP, dir);
    r.setRenderTarget(p.target);
    r.clear(true, true, false);
    this.view.setFromProjectionMatrix(this.m4.multiplyMatrices(p.cam.projectionMatrix, p.cam.matrixWorldInverse));
    casters(this.view, p.solid, p.leaves);
    this.redraws++;
  }

  /** So viel davon zeichnen, wie das Budget (in Dreiecken) erlaubt. */
  private work(r: WebGLRenderer, p: Plate, budget: number) {
    r.setRenderTarget(p.target);
    for (const [list, mat] of [
      [p.solid, this.solid],
      [p.leaves, this.leaves],
    ] as const) {
      if (!list.length || budget <= 0) continue;
      const now: Mesh[] = [];
      while (list.length && budget > 0) {
        const m = list.pop()!;
        // inzwischen abgebaut
        if (!m.visible) continue;
        now.push(m);
        budget -= triangles(m.geometry);
      }
      this.draw(r, now, mat, p.cam, CAST_FIXED);
    }
  }

  private draw(r: WebGLRenderer, what: Object3D[], mat: ShaderMaterial, cam: OrthographicCamera, layer: number) {
    if (!what.length) return;
    cam.layers.set(layer);
    this.stage.children = what;
    this.stage.overrideMaterial = mat;
    r.render(this.stage, cam);
    this.stage.children = [];
  }

  /**
   * @param casters  liefert die feste Welt
   * @param movers   darunter liegt alles Bewegliche (Ebene CAST_MOVING); die Weltmatrizen müssen aktuell sein
   */
  render(r: WebGLRenderer, casters: Casters, movers: Object3D[], camZ: number, dir = -1) {
    const prev = r.getRenderTarget();
    const auto = r.autoClear;
    r.autoClear = false;
    const s = dir * camZ;
    const at = Math.floor(s / STEP);
    const soon = Math.floor((s + EARLY) / STEP);
    const a = this.shown;
    if (a.dir !== dir || a.sun.distanceToSquared(U.uSunDir.value) > 1e-6 || !(Math.abs(at - a.win) <= 1)) {
      // Start, Blickwechsel oder gewanderte Sonne: alles auf einmal
      this.draft.drop();
      this.begin(r, a, casters, at, dir);
      this.work(r, a, Infinity);
      this.atOnce++;
      // Ziel anlegen, damit gleich hineinkopiert werden kann
      r.initRenderTarget(this.out);
      U.uShadowM.value.copy(a.matrix);
    } else {
      const b = this.draft;
      if (!b.busy && (a.win !== soon || a.version !== this.version)) this.begin(r, b, casters, soon, dir);
      if (Number.isFinite(b.win)) {
        this.work(r, b, BUDGET);
        if (!b.busy) {
          a.win = NaN;
          this.shown = b;
          this.draft = a;
          U.uShadowM.value.copy(b.matrix);
        }
      }
    }
    r.copyTextureToTexture(this.shown.target.depthTexture!, this.out.depthTexture!);
    r.setRenderTarget(this.out);
    this.draw(r, movers, this.solid, this.shown.cam, CAST_MOVING);
    r.autoClear = auto;
    r.setRenderTarget(prev);
  }

  dispose() {
    for (const t of [this.shown.target, this.draft.target, this.out]) {
      t.depthTexture?.dispose();
      t.dispose();
    }
    this.solid.dispose();
    this.leaves.dispose();
    U.uShadow.value = null;
  }
}
