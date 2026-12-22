// Figuren laden: verdichtetes Netz (.fig) und drei Texturen (Farbe, Relief, Glanz/Stoff/Verschattung).
// Erzeugt werden die Dateien von grafik/figur/backen.py.
import { BufferAttribute, BufferGeometry, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace, Texture } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { loadBitmap } from '../surfaces';
import { BONES, type FigureHeader } from './skelett';

const files = import.meta.glob<string>('../../assets/figuren/*', { eager: true, query: '?url', import: 'default' });
const urlOf = (id: string, ext: string) => files[`../../assets/figuren/${id}.${ext}`];

export interface FigureData {
  id: string;
  head: FigureHeader;
  geometry: BufferGeometry;
  color: Texture;
  relief: Texture;
  params: Texture;
  dispose(): void;
}

const STRIDE = 24;

/** Verdichtetes Netz: Kopf (JSON), Punkte und Dreiecke. */
export async function unpack<H extends { vertices: number; indices: number; vbytes: number; ibytes: number }>(buf: ArrayBuffer): Promise<{ head: H; raw: Uint8Array; idx: Uint16Array }> {
  await MeshoptDecoder.ready;
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || dv.getUint32(0, true) !== 0x31474946) throw new Error('Keine Figurendatei');
  const len = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))) as H;
  const raw = new Uint8Array(head.vertices * STRIDE);
  const at = 8 + len;
  MeshoptDecoder.decodeVertexBuffer(raw, head.vertices, STRIDE, new Uint8Array(buf, at, head.vbytes));
  const idx = new Uint16Array(head.indices);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), head.indices, 2, new Uint8Array(buf, at + Math.ceil(head.vbytes / 4) * 4, head.ibytes));
  return { head, raw, idx };
}

/** Figur entpacken (auch für Tests ohne Grafikkarte). */
export async function decodeFigure(buf: ArrayBuffer): Promise<{ head: FigureHeader; geometry: BufferGeometry }> {
  const { head, raw, idx } = await unpack<FigureHeader>(buf);
  if (head.bones.length !== BONES.length || head.bones.some((b, i) => b !== BONES[i])) throw new Error('Figur passt nicht zum Skelett');
  const n = head.vertices;
  const src = new DataView(raw.buffer);
  const pos = new Uint16Array(n * 4);
  const nrm = new Int8Array(n * 4);
  const uv = new Uint16Array(n * 2);
  const joints = new Uint8Array(n * 4);
  const weights = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE;
    for (let k = 0; k < 3; k++) pos[i * 4 + k] = src.getUint16(o + k * 2, true);
    for (let k = 0; k < 4; k++) nrm[i * 4 + k] = src.getInt8(o + 8 + k);
    uv[i * 2] = src.getUint16(o + 12, true);
    uv[i * 2 + 1] = src.getUint16(o + 14, true);
    for (let k = 0; k < 4; k++) {
      joints[i * 4 + k] = raw[o + 16 + k];
      weights[i * 4 + k] = raw[o + 20 + k];
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 4, true));
  g.setAttribute('normal', new BufferAttribute(nrm, 4, true));
  g.setAttribute('uv', new BufferAttribute(uv, 2, true));
  g.setAttribute('skinIndex', new BufferAttribute(joints, 4, false));
  g.setAttribute('skinWeight', new BufferAttribute(weights, 4, true));
  g.setIndex(new BufferAttribute(idx, 1));
  return { head, geometry: g };
}

function texture(img: ImageBitmap, srgb: boolean): Texture {
  const t = new Texture(img);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.flipY = false;
  t.premultiplyAlpha = false;
  t.generateMipmaps = true;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const hasFigure = (id: string) => !!urlOf(id, 'fig') && !!urlOf(id, 'c.webp');

/** Dateien der Figuren, die hier schon zu sehen waren */
const seen = new Set<string>();

/**
 * Der Offline-Vorrat enthält von Anfang an nur die erste Figur (jede wiegt rund ein halbes Megabyte). Alle anderen
 * kommen dazu, sobald sie zu sehen waren – dafür meldet die Seite ihre Dateien dem Service Worker.
 */
async function keepOffline(id: string) {
  const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
  if (!sw) return;
  const tell = () => sw.controller?.postMessage({ keep: [...seen] });
  // eine neue Fassung bringt einen neuen Vorrat mit
  if (!seen.size) sw.addEventListener('controllerchange', tell);
  for (const ext of ['fig', 'c.webp', 'n.webp', 'p.webp']) seen.add(new URL(urlOf(id, ext), location.href).href);
  tell();
}

/** Datei holen; eine unvollständige Antwort zählt als Fehler. */
export async function fetchFigure(id: string): Promise<ArrayBuffer> {
  const r = await fetch(urlOf(id, 'fig'));
  if (!r.ok) throw new Error(`Figur nicht geladen: ${id} (${r.status})`);
  return r.arrayBuffer();
}

/** Figur laden. size: Kantenlänge der Texturen (kleiner auf schwachen Geräten). */
export async function loadFigure(id: string, size = 1024): Promise<FigureData> {
  const res = fetchFigure(id);
  const s = size < 1024 ? size : undefined;
  const [buf, c, n, p] = await Promise.all([res, loadBitmap(urlOf(id, 'c.webp'), s), loadBitmap(urlOf(id, 'n.webp'), s), loadBitmap(urlOf(id, 'p.webp'), s && s / 2)]);
  const { head, geometry } = await decodeFigure(buf);
  void keepOffline(id);
  const color = texture(c, true);
  const relief = texture(n, false);
  const params = texture(p, false);
  return {
    id,
    head,
    geometry,
    color,
    relief,
    params,
    dispose() {
      geometry.dispose();
      for (const t of [color, relief, params]) {
        t.dispose();
        (t.image as ImageBitmap).close?.();
      }
    },
  };
}
