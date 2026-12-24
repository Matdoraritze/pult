// Oberflächen der Spielwelt: Ziegel, Putz, Schotter, Pflaster … als Schichten einer einzigen Textur.
// So kommt ein ganzer Straßenabschnitt mit einem einzigen Zeichenaufruf aus.
// Die Bilder entstehen in grafik/texturen.py; hier werden sie geladen und die Reliefs auf der Grafikkarte berechnet.
import {
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Texture,
  UnsignedByteType,
  WebGLArrayRenderTarget,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { WorldId } from '../../modi/welten';
import { LAYERS, LAYER_INDEX, LAYER_NAMES, layersOf, type LayerName } from './atlas';
import { U } from './shading';

const files = import.meta.glob<string>('../assets/tex/*.webp', { eager: true, query: '?url', import: 'default' });
const urlOf = (name: string, kind: 'c' | 'h') => files[`../assets/tex/${name}.${kind}.webp`];

/** Bild laden und (falls gewünscht) verkleinern. */
export async function loadBitmap(url: string, size?: number): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Grafik nicht geladen: ${url.slice(0, 80)} (${res.status})`);
  const blob = await res.blob();
  const opts: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (size) Object.assign(opts, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(blob, opts);
  } catch {
    img = await createImageBitmap(blob);
  }
  if (!size || img.width === size) return img;
  // ältere Browser kennen die Optionen nicht: Sie melden einen Fehler oder liefern das Bild in voller Größe
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(img, 0, 0, size, size);
  img.close();
  return createImageBitmap(c);
}

const board = new Mesh(new PlaneGeometry(1, 1));
board.frustumCulled = false;
const easel = new Scene().add(board);
const eye = new OrthographicCamera();

/** Auf der Grafikkarte malen: mat bestimmt jeden Bildpunkt des Ziels. */
export function paint(renderer: WebGLRenderer, mat: ShaderMaterial, target: WebGLRenderTarget, layer = 0) {
  const before = renderer.getRenderTarget();
  board.material = mat;
  renderer.setRenderTarget(target, layer);
  renderer.render(easel, eye);
  renderer.setRenderTarget(before);
}

/** Füllt das ganze Ziel, siehe paint. */
export const PAINT_VERTEX = 'void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }';

const reliefShader = {
  vertexShader: PAINT_VERTEX,
  fragmentShader: /* glsl */ `
uniform sampler2D uH;
uniform vec4 uP; // Relief, Rauheit, Rauheit je Höhe, Größe
float h(ivec2 p) { int n = int(uP.w); return texelFetch(uH, (p + n) % n, 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float gx = (h(p + ivec2(1, 0)) - h(p - ivec2(1, 0))) * 0.5 * uP.x;
  float gy = (h(p + ivec2(0, 1)) - h(p - ivec2(0, 1))) * 0.5 * uP.x;
  vec3 n = normalize(vec3(-gx, gy, 1.0));
  float c = h(p);
  // Vertiefung gegenüber der Umgebung (für die Verdeckung)
  float m = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982;
    m += h(p + ivec2(vec2(cos(a), sin(a)) * 5.0));
  }
  float cav = clamp(0.80 + (c - m / 8.0) * 1.6, 0.0, 1.0);
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(uP.y + uP.z * (c - 0.5), 0.04, 1.0), cav);
}`,
};

/** Adressen aller Oberflächen einer Welt */
export const surfaceUrls = (world: WorldId, relief: boolean) =>
  layersOf(world)
    .filter((x) => x !== 'glatt')
    .flatMap((x) => (relief ? [urlOf(x, 'c'), urlOf(x, 'h')] : [urlOf(x, 'c')]));

/** Bilder aller Schichten: Farben und (falls gebraucht) Höhen */
type Images = { colors: ImageBitmap[]; heights: ImageBitmap[] };


export class Surfaces {
  readonly albedo: DataArrayTexture;
  relief: WebGLArrayRenderTarget | null = null;

  /** Oberflächen in der Reihenfolge der Schichten; geladen werden alle außer der glatten */
  private readonly layers: LayerName[];
  private readonly names: LayerName[];

  constructor(
    private renderer: WebGLRenderer,
    readonly size: number,
    private withRelief: boolean,
    private aniso: number,
    readonly world: WorldId = 'stadt',
  ) {
    const n = LAYER_NAMES.length;
    this.layers = layersOf(world);
    this.names = this.layers.filter((x) => x !== 'glatt');
    this.albedo = new DataArrayTexture(null, size, size, n);
    this.albedo.colorSpace = SRGBColorSpace;
    this.setup(this.albedo);
  }

  private setup(t: Texture) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = Math.min(this.aniso, this.renderer.capabilities.getMaxAnisotropy());
  }

  /** Passt diese Fassung zu einer Grafikstufe? (Die Schärfe im flachen Winkel lässt sich nachträglich ändern.) */
  fits(size: number, relief: boolean, world: WorldId = 'stadt') {
    return size === this.size && relief === this.withRelief && world === this.world;
  }

  /** Schärfe im flachen Winkel ändern, ohne etwas neu zu laden. */
  sharpen(aniso: number) {
    const { renderer } = this;
    const ext = renderer.extensions.get('EXT_texture_filter_anisotropic') as EXT_texture_filter_anisotropic | null;
    const n = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
    const gl = renderer.getContext() as WebGL2RenderingContext;
    for (const t of [this.albedo, this.relief?.texture]) {
      if (!t || t.anisotropy === n) continue;
      t.anisotropy = n;
      const { __webglTexture } = renderer.properties.get(t) as { __webglTexture?: WebGLTexture };
      if (!ext || !__webglTexture) continue;
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, __webglTexture);
      gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, n);
      renderer.state.unbindTexture();
    }
  }

  /** Bilder aller Schichten holen. */
  async fetch(): Promise<Images> {
    const all = (kind: 'c' | 'h') => Promise.all(this.names.map((x) => loadBitmap(urlOf(x, kind), this.size === 512 ? undefined : this.size)));
    const [colors, heights] = await Promise.all([all('c'), this.withRelief ? all('h') : []]);
    return { colors, heights };
  }

  /** Auf die Grafikkarte legen und einsetzen: in einem Zug, damit nie eine halbe Fassung zu sehen ist. */
  upload({ colors, heights }: Images) {
    const { renderer, size } = this;
    const n = LAYER_NAMES.length;
    const gl = renderer.getContext() as WebGL2RenderingContext;

    // Farbe: Speicher anlegen lassen, Schichten einzeln hochladen
    this.albedo.source.dataReady = false;
    this.albedo.needsUpdate = true;
    renderer.initTexture(this.albedo);
    const props = renderer.properties.get(this.albedo) as { __webglTexture: WebGLTexture };
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, props.__webglTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const white = new Uint8Array(size * size * 4).fill(255);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, white);
    this.names.forEach((x, i) => {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, LAYER_INDEX[x], size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, colors[i]);
      colors[i].close();
    });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    U.uAlb.value = this.albedo;
    U.uRough.value = this.layers.map((x) => LAYERS[x].rough);

    // Relief: aus den Höhen Normale, Rauheit und Vertiefung berechnen (die Sparfassung kommt ohne aus)
    this.relief?.dispose();
    this.relief = null;
    U.uNrm.value = null;
    if (!this.withRelief) return;
    const rt = new WebGLArrayRenderTarget(size, size, n, { depthBuffer: false, type: UnsignedByteType });
    this.setup(rt.texture);
    rt.texture.generateMipmaps = false;
    const mat = new ShaderMaterial({ ...reliefShader, uniforms: { uH: { value: null as Texture | null }, uP: { value: [0, 0, 0, size] } }, depthTest: false, depthWrite: false });
    this.layers.forEach((x, i) => {
      const L = LAYERS[x];
      const h = i > 0 && this.withRelief ? heights[this.names.indexOf(x)] : null;
      const tex = new Texture(h ?? blank());
      tex.minFilter = tex.magFilter = LinearFilter;
      tex.generateMipmaps = false;
      tex.flipY = false;
      tex.needsUpdate = true;
      mat.uniforms.uH.value = tex;
      mat.uniforms.uP.value = [h ? L.relief * (size / 512) : 0, L.rough, h ? L.roughH : 0, h ? size : 4];
      paint(renderer, mat, rt, i);
      tex.dispose();
      h?.close();
    });
    const rp = renderer.properties.get(rt.texture) as { __webglTexture: WebGLTexture };
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, rp.__webglTexture);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, Math.log2(size));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    renderer.state.unbindTexture();
    mat.dispose();
    this.relief = rt;
    U.uNrm.value = rt.texture;
  }

  dispose() {
    this.albedo.dispose();
    this.relief?.dispose();
  }
}

let blankCanvas: HTMLCanvasElement | null = null;
/** Kleine graue Fläche für Schichten ohne Relief. */
function blank() {
  if (!blankCanvas) {
    blankCanvas = document.createElement('canvas');
    blankCanvas.width = blankCanvas.height = 4;
    const g = blankCanvas.getContext('2d')!;
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 4, 4);
  }
  return blankCanvas;
}
