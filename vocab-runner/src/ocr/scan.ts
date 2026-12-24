// Foto einer Seite → Vokabelpaare (Vokabelseite) oder Fließtext (Buchseite, Arbeitsblatt). Alles läuft auf dem Gerät.
// Bildaufbereitung und Texterkennung stammen unverändert aus Handschrift (siehe handschrift/HERKUNFT.md):
// Blatt finden, Perspektive entzerren, gerade drehen → PaddleOCR (PP-OCRv6), Ersatzweg Tesseract.
import { tesseractLangs } from '../vocab/languages';
import type { LangCode } from '../vocab/types';
import { detectBoard, loadPhoto, processBoard } from './handschrift/board-image.js';
import { PADDLE_UNSURE_BELOW, readBoard } from './handschrift/board-ocr.js';
import { straighten } from './handschrift/sheet-prep.js';
import { readingOrder } from './lesen';
import { spaceOut, unhyphen } from './nachbessern';
import { extractVocab, segmentsOf, type Extracted, type OcrLine } from './vocab-extract';

export type Point = [number, number];
/** Ecken oben links, oben rechts, unten rechts, unten links (in Foto-Pixeln). */
export type Quad = [Point, Point, Point, Point];

export interface Photo {
  canvas: HTMLCanvasElement;
  /** Gefundene Blattecken oder das ganze Bild. */
  quad: Quad;
  detected: boolean;
}

export const fullQuad = (w: number, h: number): Quad => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

/** Foto laden (Ausrichtung aus EXIF) und das Blatt darin suchen. */
export async function openPhoto(file: Blob): Promise<Photo> {
  const canvas: HTMLCanvasElement = await loadPhoto(file, 3200);
  await frame();
  try {
    const d = detectBoard(canvas) as { quad: number[][] | null };
    if (d.quad && d.quad.length === 4 && plausible(d.quad as Quad, canvas.width, canvas.height)) return { canvas, quad: d.quad.map((p) => [p[0], p[1]]) as Quad, detected: true };
  } catch (err) {
    console.warn('Blattsuche fehlgeschlagen', err);
  }
  return { canvas, quad: fullQuad(canvas.width, canvas.height), detected: false };
}

/** Viereck groß genug und nicht verdreht? */
function plausible(q: Quad, w: number, h: number) {
  return area(q) > 0.12 * w * h && convex(q);
}

export function area(q: Quad) {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % 4];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}

export function convex(q: Quad) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(z) < 1e-6) continue;
    const s = Math.sign(z);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** Ecken nach dem Verschieben wieder in die Reihenfolge oben links → im Uhrzeigersinn bringen. */
export function orderQuad(q: Quad): Quad {
  const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
  const sorted = q.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  // Start bei der Ecke mit der kleinsten Summe x + y (oben links)
  let start = 0;
  sorted.forEach((p, i) => p[0] + p[1] < sorted[start][0] + sorted[start][1] && (start = i));
  return [0, 1, 2, 3].map((i) => sorted[(start + i) % 4]) as Quad;
}

const isFull = (q: Quad, w: number, h: number) => {
  const f = fullQuad(w, h);
  return q.every((p, i) => Math.hypot(p[0] - f[i][0], p[1] - f[i][1]) < Math.max(w, h) * 0.01);
};

export interface ScanProgress {
  stage: 'prepare' | 'download' | 'init' | 'read';
  /** 0…1 oder null (unbestimmt) */
  progress: number | null;
  engine?: 'paddle' | 'tesseract';
}

export interface ScanResult {
  extracted: Extracted;
  lines: OcrLine[];
  text: string;
  engine: 'paddle' | 'tesseract';
  fallback?: string;
}

type Engine = 'paddle' | 'tesseract';
interface ReadOptions {
  onProgress?: (p: ScanProgress) => void;
  signal?: AbortSignal;
  engine?: 'auto' | Engine;
}

/** Entzerren, gerade drehen, Text lesen. */
async function readLines(photo: Photo, langs: string[], o: ReadOptions): Promise<{ lines: OcrLine[]; engine: Engine; fallback?: string }> {
  const report = o.onProgress ?? (() => {});
  report({ stage: 'prepare', progress: null });
  await frame();
  const { canvas } = photo;
  const full = isFull(photo.quad, canvas.width, canvas.height);
  type Proc = { canvas: HTMLCanvasElement; rawCanvas: HTMLCanvasElement | null; ocrCanvas: HTMLCanvasElement | null; dark: boolean };
  let proc = (await processBoard(canvas, full ? null : photo.quad, { forAI: false, keepRaw: true, enhance: true, maxEdge: 2600 })) as Proc;
  if (o.signal?.aborted) throw aborted();
  if (full) {
    // Ohne Blattkanten: wenigstens die Schräglage ausgleichen (Scan, Screenshot, Foto ganz nah)
    const raw = proc.rawCanvas ?? proc.canvas;
    const st = straighten(raw, raw === proc.canvas ? [] : [proc.canvas]) as { canvas: HTMLCanvasElement; extra: HTMLCanvasElement[]; angle: number };
    if (st.angle) proc = { ...proc, rawCanvas: st.canvas, canvas: raw === proc.canvas ? st.canvas : st.extra[0] };
  }
  await frame();
  const r = (await readBoard(proc, {
    signal: o.signal,
    engine: o.engine ?? 'auto',
    langs,
    onProgress: (p: { engine: Engine; phase: 'load' | 'init' | 'read'; loaded?: number; total?: number; cached?: boolean; progress?: number }) => {
      if (p.phase === 'load') report({ stage: 'download', engine: p.engine, progress: p.total ? (p.loaded ?? 0) / p.total : (p.progress ?? null) });
      else if (p.phase === 'init') report({ stage: 'init', engine: p.engine, progress: null });
      else report({ stage: 'read', engine: p.engine, progress: typeof p.progress === 'number' ? p.progress : null });
    },
  })) as { lines: OcrLine[]; info: { engine: Engine; fallback?: string } };
  return { lines: r.lines || [], engine: r.info.engine, fallback: r.info.fallback };
}

/** Darunter gilt eine Zeile als unsicher gelesen (0–100) */
const unsureBelow = (engine: Engine) => (engine === 'paddle' ? PADDLE_UNSURE_BELOW : 70);

/** Foto einer Vokabelseite → Vokabelpaare. */
export async function scanVocab(photo: Photo, o: ReadOptions & { source: LangCode; target: LangCode }): Promise<ScanResult> {
  const { lines, engine, fallback } = await readLines(photo, tesseractLangs(o.source, o.target), o);
  const extracted = extractVocab(lines, { source: o.source, target: o.target, unsureBelow: unsureBelow(engine) });
  return { extracted, lines, text: lines.map((l) => l.text).join('\n'), engine, fallback };
}

export interface PageResult {
  /** Fließtext in Lesereihenfolge */
  text: string;
  /** Anteil unsicher gelesener Zeilen, 0–1 */
  unsure: number;
  /** diese Zeilen im Wortlaut */
  doubt: string[];
  engine: Engine;
}

/** Foto einer Buchseite oder eines Arbeitsblatts → Fließtext. */
export async function scanPage(photo: Photo, o: ReadOptions = {}): Promise<PageResult> {
  const { lines, engine } = await readLines(photo, tesseractLangs('de', 'de'), o);
  const real = lines.filter((l) => /\p{L}{2}/u.test(l.text));
  const low = real.filter((l) => l.conf < unsureBelow(engine));
  return { text: spaceOut(unhyphen(readingOrder(segmentsOf(lines, 1.6)))), unsure: real.length ? low.length / real.length : 0, doubt: low.map((l) => spaceOut(l.text.trim())), engine };
}

const aborted = () => Object.assign(new Error('abgebrochen'), { code: 'aborted' });
const frame = () => new Promise<void>((res) => requestAnimationFrame(() => setTimeout(res, 0)));

export { LOCAL_OCR_MB, localOcrCached, localOcrSupported, preloadLocalOcr } from './handschrift/local-ocr.js';
