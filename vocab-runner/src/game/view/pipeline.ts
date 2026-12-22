// Bildausgabe: Szene mit hohem Helligkeitsumfang zeichnen, helle Stellen überstrahlen lassen, Lichtstrahlen,
// Belichtung (wie das Auge, das sich an Tunnel und Tageslicht gewöhnt), Tonwertkurve und Farbabstimmung.
import {
  Color,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  AdditiveBlending,
  OrthographicCamera,
  BufferGeometry,
  Float32BufferAttribute,
  RGBAFormat,
  RGBFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedInt101111Type,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type PixelFormat,
  type TextureDataType,
  type WebGLRenderer,
} from 'three';
import { TONE_GLSL } from './shading';

export interface Look {
  exposure: number;
  contrast: number;
  saturation: number;
  shadowTint: Color;
  lightTint: Color;
  bloom: number;
  vignette: number;
  /** Lichtstrahlen: Stärke und Ausgangspunkt (0–1 im Bild) */
  shafts: number;
  shaftX: number;
  shaftY: number;
  /** Geschwindigkeitsrausch 0–1 (Schleier am Rand) */
  rush: number;
  /** Farbton am Rand (Schaden, Combo …): rgb + Stärke */
  edge: Vector4;
}

export function defaultLook(): Look {
  return {
    exposure: 1,
    contrast: 1,
    saturation: 1,
    shadowTint: new Color(1, 1, 1),
    lightTint: new Color(1, 1, 1),
    bloom: 1,
    vignette: 0.2,
    shafts: 0,
    shaftX: 0.5,
    shaftY: 0.5,
    rush: 0,
    edge: new Vector4(0, 0, 0, 0),
  };
}

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Kann die Grafikkarte Bilder mit hohem Helligkeitsumfang beschreiben? */
export function hdrSupported(renderer: WebGLRenderer): boolean {
  return renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
}

export class Pipeline {
  private scene: WebGLRenderTarget;
  private format: PixelFormat;
  private type: TextureDataType;
  private chain: WebGLRenderTarget[] = [];
  private shaftA: WebGLRenderTarget | null = null;
  private shaftB: WebGLRenderTarget | null = null;
  private quad: Mesh;
  private quadScene = new Scene();
  private cam = new OrthographicCamera();
  private bright: ShaderMaterial;
  private down: ShaderMaterial;
  private up: ShaderMaterial;
  private shaft: ShaderMaterial;
  private final: ShaderMaterial;
  private w = 0;
  private h = 0;
  private frame = 0;

  constructor(
    private renderer: WebGLRenderer,
    private opts: { samples: number; bloom: boolean; shafts: boolean; direct?: boolean },
  ) {
    // 11/11/10 Bit genügen und halbieren den Speicherverkehr gegenüber 16 Bit je Kanal
    const small = renderer.extensions.has('EXT_color_buffer_float');
    this.format = small && !opts.direct ? RGBFormat : RGBAFormat;
    // ohne hohen Helligkeitsumfang rechnen die Materialien schon in fertige Bildschirmfarben um
    this.type = opts.direct ? UnsignedByteType : small ? UnsignedInt101111Type : HalfFloatType;
    this.scene = new WebGLRenderTarget(4, 4, {
      format: this.format,
      type: this.type,
      samples: opts.samples,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
      resolveDepthBuffer: false,
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, extra = {}) =>
      new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, ...extra });

    this.bright = pass(
      /* glsl */ `
uniform sampler2D uT; uniform vec2 uPx; uniform float uExp; varying vec2 vUv;
vec3 s(vec2 o) {
  vec3 c = min(texture2D(uT, vUv + o * uPx).rgb * uExp, vec3(24.0));
  float l = max(c.r, max(c.g, c.b));
  float k = max(0.0, l - 1.05);
  c *= k / max(l, 1e-4) * smoothstep(0.0, 0.8, k);
  return c / (1.0 + l * 0.25);
}
void main() {
  gl_FragColor = vec4((s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0))) * 0.25, 1.0);
}`,
      { uT: { value: null }, uPx: { value: new Vector2() }, uExp: { value: 1 } },
    );
    this.down = pass(
      /* glsl */ `
uniform sampler2D uT; uniform vec2 uPx; varying vec2 vUv;
void main() {
  vec3 c = texture2D(uT, vUv).rgb * 4.0;
  c += texture2D(uT, vUv + vec2(-1.0, -1.0) * uPx).rgb;
  c += texture2D(uT, vUv + vec2(1.0, -1.0) * uPx).rgb;
  c += texture2D(uT, vUv + vec2(-1.0, 1.0) * uPx).rgb;
  c += texture2D(uT, vUv + vec2(1.0, 1.0) * uPx).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`,
      { uT: { value: null }, uPx: { value: new Vector2() } },
    );
    this.up = pass(
      /* glsl */ `
uniform sampler2D uT; uniform vec2 uPx; uniform float uK; varying vec2 vUv;
void main() {
  vec3 c = texture2D(uT, vUv + vec2(-2.0, 0.0) * uPx).rgb + texture2D(uT, vUv + vec2(2.0, 0.0) * uPx).rgb;
  c += texture2D(uT, vUv + vec2(0.0, -2.0) * uPx).rgb + texture2D(uT, vUv + vec2(0.0, 2.0) * uPx).rgb;
  c += (texture2D(uT, vUv + vec2(-1.0, 1.0) * uPx).rgb + texture2D(uT, vUv + vec2(1.0, 1.0) * uPx).rgb) * 2.0;
  c += (texture2D(uT, vUv + vec2(-1.0, -1.0) * uPx).rgb + texture2D(uT, vUv + vec2(1.0, -1.0) * uPx).rgb) * 2.0;
  gl_FragColor = vec4(c / 12.0 * uK, 1.0);
}`,
      { uT: { value: null }, uPx: { value: new Vector2() }, uK: { value: 1 } },
      { blending: AdditiveBlending, transparent: true },
    );
    this.shaft = pass(
      /* glsl */ `
uniform sampler2D uT; uniform vec2 uC; uniform float uL; varying vec2 vUv;
void main() {
  vec2 d = (uC - vUv) * uL;
  vec3 c = vec3(0.0);
  float w = 1.0, tw = 0.0;
  for (int i = 0; i < 7; i++) { c += texture2D(uT, vUv + d * (float(i) / 7.0)).rgb * w; tw += w; w *= 0.9; }
  gl_FragColor = vec4(c / tw, 1.0);
}`,
      { uT: { value: null }, uC: { value: new Vector2() }, uL: { value: 0.3 } },
    );
    this.final = pass(
      /* glsl */ `
uniform sampler2D uT;
#ifdef BLOOM
uniform sampler2D uB;
#endif
#ifdef SHAFTS
uniform sampler2D uS; uniform float uShaft;
#endif
uniform float uExp, uBloom, uContrast, uSat, uVig, uRush, uSeed;
uniform vec3 uLo, uHi;
uniform vec4 uEdge;
uniform vec2 uAsp;
varying vec2 vUv;
${TONE_GLSL}
void main() {
#ifdef COPY
  gl_FragColor = texture2D(uT, vUv);
  return;
#endif
  vec2 q = vUv - vec2(0.5, 0.52);
  float r = dot(q * uAsp, q * uAsp);
  vec3 c;
  if (uRush > 0.001) {
    // Schleier zum Rand hin, die Mitte bleibt scharf
    float k = uRush * smoothstep(0.05, 0.5, r) * 0.085;
    c = vec3(0.0);
    for (int i = 0; i < 6; i++) c += texture2D(uT, vUv - q * k * (float(i) / 5.0)).rgb;
    c /= 6.0;
  } else c = texture2D(uT, vUv).rgb;
#ifdef BLOOM
  c += texture2D(uB, vUv).rgb * uBloom;
#endif
#ifdef SHAFTS
  c += texture2D(uS, vUv).rgb * uShaft;
#endif
  c *= uExp;
  c *= 1.0 - uVig * smoothstep(0.08, 0.75, r);
  c = tone(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c *= mix(uLo, uHi, smoothstep(0.05, 0.75, l));
  c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
  c = mix(c, uEdge.rgb, uEdge.a * smoothstep(0.06, 0.6, r));
  c = toSrgb(clamp(c, 0.0, 1.0));
  // feinstes Rauschen gegen Farbstufen im Himmel
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`,
      {
        uT: { value: null },
        uB: { value: null },
        uS: { value: null },
        uShaft: { value: 0 },
        uExp: { value: 1 },
        uBloom: { value: 1 },
        uContrast: { value: 0 },
        uSat: { value: 1 },
        uVig: { value: 0 },
        uRush: { value: 0 },
        uSeed: { value: 0 },
        uLo: { value: new Color() },
        uHi: { value: new Color() },
        uEdge: { value: new Vector4() },
        uAsp: { value: new Vector2(1, 1) },
      },
      { defines: { ...(opts.bloom ? { BLOOM: 1 } : {}), ...(opts.shafts ? { SHAFTS: 1 } : {}), ...(opts.direct ? { COPY: 1 } : {}) } },
    );
    this.quad = new Mesh(g, this.final);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(w: number, h: number) {
    w = Math.max(4, Math.round(w));
    h = Math.max(4, Math.round(h));
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.scene.setSize(w, h);
    this.chain.forEach((t) => t.dispose());
    this.chain = [];
    this.shaftA?.dispose();
    this.shaftB?.dispose();
    const mk = (a: number, b: number) =>
      new WebGLRenderTarget(Math.max(2, a), Math.max(2, b), {
        format: this.format,
        type: this.type,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: false,
        depthBuffer: false,
      });
    if (this.opts.bloom) {
      let a = Math.round(w / 4);
      let b = Math.round(h / 4);
      for (let i = 0; i < 5; i++) {
        this.chain.push(mk(a, b));
        a = Math.round(a / 2);
        b = Math.round(b / 2);
      }
    }
    if (this.opts.shafts) {
      this.shaftA = mk(Math.round(w / 8), Math.round(h / 8));
      this.shaftB = mk(Math.round(w / 8), Math.round(h / 8));
    }
  }

  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quadScene, this.cam);
  }

  /** extras: Überstrahlen und Lichtstrahlen (dürfen bei Zeitnot entfallen) */
  render(scene: Scene, camera: Camera, look: Look, extras = true) {
    const r = this.renderer;
    const auto = r.autoClear;
    r.setRenderTarget(this.scene);
    r.autoClear = true;
    r.render(scene, camera);
    r.autoClear = false;
    const px = (m: ShaderMaterial, t: WebGLRenderTarget) => (m.uniforms.uPx.value as Vector2).set(1 / t.width, 1 / t.height);
    const f = this.final.uniforms;
    const bloom = this.opts.bloom && extras;
    if (bloom) {
      const c = this.chain;
      this.bright.uniforms.uT.value = this.scene.texture;
      this.bright.uniforms.uExp.value = look.exposure;
      px(this.bright, this.scene);
      this.pass(this.bright, c[0]);
      for (let i = 1; i < c.length; i++) {
        this.down.uniforms.uT.value = c[i - 1].texture;
        px(this.down, c[i - 1]);
        this.pass(this.down, c[i]);
      }
      if (this.opts.shafts && look.shafts > 0.001) {
        const s = this.shaft.uniforms;
        (s.uC.value as Vector2).set(look.shaftX, look.shaftY);
        s.uT.value = c[1].texture;
        s.uL.value = 0.75;
        this.pass(this.shaft, this.shaftA);
        s.uT.value = this.shaftA!.texture;
        s.uL.value = 0.75 / 7;
        this.pass(this.shaft, this.shaftB);
        f.uS.value = this.shaftB!.texture;
      }
      for (let i = c.length - 1; i > 0; i--) {
        this.up.uniforms.uT.value = c[i].texture;
        this.up.uniforms.uK.value = 0.82;
        px(this.up, c[i]);
        this.pass(this.up, c[i - 1]);
      }
      f.uB.value = c[0].texture;
    }
    f.uT.value = this.scene.texture;
    f.uShaft.value = bloom ? look.shafts / Math.max(0.2, look.exposure) : 0;
    f.uExp.value = look.exposure;
    f.uBloom.value = bloom ? (look.bloom * 0.3) / Math.max(0.2, look.exposure) : 0;
    f.uContrast.value = (look.contrast - 1) * 3;
    f.uSat.value = look.saturation;
    f.uVig.value = look.vignette;
    f.uRush.value = look.rush;
    f.uSeed.value = (this.frame = (this.frame + 1) % 64) * 5.588238;
    (f.uLo.value as Color).copy(look.shadowTint);
    (f.uHi.value as Color).copy(look.lightTint);
    (f.uEdge.value as Vector4).copy(look.edge);
    const a = this.w / this.h;
    (f.uAsp.value as Vector2).set(Math.min(1, a * 1.25), 1);
    this.pass(this.final, null);
    r.autoClear = auto;
  }

  dispose() {
    this.scene.dispose();
    this.chain.forEach((t) => t.dispose());
    this.shaftA?.dispose();
    this.shaftB?.dispose();
    for (const m of [this.bright, this.down, this.up, this.shaft, this.final]) m.dispose();
    this.quad.geometry.dispose();
  }
}
