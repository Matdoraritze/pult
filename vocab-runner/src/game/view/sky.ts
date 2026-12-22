// Himmel: Verlauf, Sonne, Sterne und die Wolken aus grafik/wolken.py. Daraus entsteht auch die Umgebungskarte,
// die sich in Schienen, Fenstern, Lack und Münzen spiegelt.
import {
  BackSide,
  Color,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  ClampToEdgeWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  UnsignedByteType,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three';
import cloudColor from '../assets/himmel.c.webp?url';
import cloudAlpha from '../assets/himmel.a.webp?url';
import type { Mood } from './moods';
import { TONE_GLSL, U, register } from './shading';
import { loadBitmap } from './surfaces';

const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uHorizon, uHorizonSun, uGround, uDisc, uCloudLit, uCloudShade, uSunDir;
uniform vec4 uSkyP;   // Hof, Seitenlicht, Durchleuchtung, Wolkenmenge
uniform vec2 uSkyQ;   // Sterne, Wolkendrift
uniform sampler2D uCloudC, uCloudA;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 skyColor(vec3 d, float sharp) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, uSunDir), 0.0);
  float flatS = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
  float low = exp(-h * 4.2);
  vec3 hor = mix(uHorizon, uHorizonSun, pow(flatS, 3.0) * exp(-h * 2.0));
  vec3 col = mix(uZenith, hor, low * 0.92 + 0.08 * exp(-h * 1.2));
  float s2 = s * s, s8 = s2 * s2 * s2 * s2;
  col += uHorizonSun * uSkyP.x * (0.10 * s8 + 0.45 * pow(s, 60.0) + 0.9 * pow(s, 700.0));
  // Sterne
  if (uSkyQ.x > 0.0 && d.y > 0.0) {
    vec2 g = vec2(atan(d.x, -d.z), asin(d.y)) * 95.0;
    vec2 id = floor(g);
    float r = hash(id);
    vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) * 0.7 + 0.15;
    float st = smoothstep(0.10, 0.0, length(g - id - o)) * step(0.93, r);
    col += st * (0.5 + 0.8 * hash(id + 1.3)) * uSkyQ.x * smoothstep(0.03, 0.3, d.y);
  }
  // Wolken
  float el = asin(clamp(d.y, -1.0, 1.0)) / 0.8377580;
  if (el > -0.02 && el < 1.0) {
    vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 * 3.0 + 0.36 + uSkyQ.y, 1.0 - el);
    vec3 c = textureLod(uCloudC, uv, sharp).rgb;
    float a = textureLod(uCloudA, uv, sharp).r * uSkyP.w * smoothstep(-0.01, 0.03, el) * smoothstep(1.0, 0.86, el);
    float near = s2 * s2;
    float back = c.b * (uSkyP.z + 1.6 * uSkyP.z * near);
    vec3 cl = uCloudShade * (0.5 + 0.8 * c.g) + uCloudLit * (c.r * uSkyP.y + back);
    // Ferne Wolken versinken im Dunst
    cl = mix(cl, hor, exp(-h * 14.0) * 0.55);
    col = mix(col, cl, a);
  }
  col += uDisc * smoothstep(0.99955, 0.99982, s) * step(sharp, 0.5);
  return mix(col, uGround, smoothstep(0.0, -0.22, d.y));
}
`;

export class Sky {
  readonly mesh: Mesh;
  readonly env: WebGLCubeRenderTarget;
  private cubeCam: CubeCamera;
  private envScene = new Scene();
  private uniforms;
  private textures: Texture[] = [];

  constructor(hdr: boolean, envSize = 128) {
    const col = () => ({ value: new Color() });
    this.uniforms = {
      uZenith: col(),
      uHorizon: col(),
      uHorizonSun: col(),
      uGround: col(),
      uDisc: col(),
      uCloudLit: col(),
      uCloudShade: col(),
      uSkyP: { value: [0, 0, 0, 0] },
      uSkyQ: { value: [0, 0] },
      uCloudC: { value: null as Texture | null },
      uCloudA: { value: null as Texture | null },
      uSunDir: U.uSunDir,
      uExposure: U.uExposure,
    };
    const vertexShader = /* glsl */ `
varying vec3 vD;
void main() {
  vD = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.999999, p.w);
}`;
    const geo = new SphereGeometry(1, 48, 24);
    this.mesh = new Mesh(
      geo,
      register(
        new ShaderMaterial({
          uniforms: this.uniforms,
          vertexShader,
          fragmentShader: `${SKY_GLSL}\n#ifdef DIRECT\nuniform float uExposure;\n${TONE_GLSL}\n#endif\nvarying vec3 vD;\nvoid main() {\n  vec3 c = skyColor(normalize(vD), 0.0);\n#ifdef DIRECT\n  gl_FragColor = vec4(toSrgb(tone(c * uExposure)), 1.0);\n#else\n  gl_FragColor = vec4(min(c, vec3(60.0)), 1.0);\n#endif\n}`,
          side: BackSide,
          depthWrite: false,
        }),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50; // nach allem Festen: verdeckte Punkte kosten nichts
    this.mesh.matrixAutoUpdate = false;

    this.env = new WebGLCubeRenderTarget(envSize, { type: hdr ? HalfFloatType : UnsignedByteType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.cubeCam = new CubeCamera(0.1, 10, this.env);
    const envMesh = new Mesh(
      geo,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader,
        fragmentShader: `${SKY_GLSL}\nvarying vec3 vD;\nvoid main() { gl_FragColor = vec4(min(skyColor(normalize(vD), 2.0), vec3(8.0)), 1.0); }`,
        side: BackSide,
        depthWrite: false,
        depthTest: false,
      }),
    );
    envMesh.frustumCulled = false;
    this.envScene.add(envMesh);
    U.uEnv.value = this.env.texture;
  }

  async load() {
    const [c, a] = await Promise.all([loadBitmap(cloudColor), loadBitmap(cloudAlpha)]);
    this.textures.forEach((t) => t.dispose());
    this.textures = [c, a].map((img) => {
      const t = new Texture(img);
      t.flipY = false;
      t.wrapS = RepeatWrapping;
      t.wrapT = ClampToEdgeWrapping;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.needsUpdate = true;
      return t;
    });
    this.uniforms.uCloudC.value = this.textures[0];
    this.uniforms.uCloudA.value = this.textures[1];
  }

  apply(m: Mood, drift: number) {
    const u = this.uniforms;
    u.uZenith.value.copy(m.zenith);
    u.uHorizon.value.copy(m.horizon);
    u.uHorizonSun.value.copy(m.horizonSun);
    u.uGround.value.copy(m.ground);
    u.uDisc.value.copy(m.disc);
    u.uCloudLit.value.copy(m.cloudLit);
    u.uCloudShade.value.copy(m.cloudShade);
    u.uSkyP.value = [m.halo, m.cloudSide, m.cloudBack, m.cloudAmount];
    u.uSkyQ.value = [m.stars, drift];
  }

  /** Umgebungskarte neu aufnehmen (beim Start und während sich die Stimmung ändert). */
  capture(renderer: WebGLRenderer) {
    this.cubeCam.update(renderer, this.envScene);
  }

  dispose() {
    this.env.dispose();
    this.textures.forEach((t) => t.dispose());
    this.mesh.geometry.dispose();
  }
}
