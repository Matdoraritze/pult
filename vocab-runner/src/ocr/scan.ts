// Foto einer Seite → Vokabelpaare (Vokabelseite) oder Fließtext (Buchseite, Arbeitsblatt). Alles läuft auf dem Gerät.
// Bildaufbereitung und Texterkennung stammen unverändert aus Handschrift (siehe handschrift/HERKUNFT.md):
// Blatt finden, Perspektive entzerren, gerade drehen → PaddleOCR (PP-OCRv6), Ersatzweg Tesseract.
import { tesseractLangs } from '../vocab/languages';
import type { LangCode } from '../vocab/types';
import { onlySpecks, poorlyRead, shaky, sureLetters, turnsFor, type Turn } from './ausrichtung';
import { detectBoard, loadPhoto, processBoard } from './handschrift/board-image.js';
import { PADDLE_UNSURE_BELOW, readBoard } from './handschrift/board-ocr.js';
import { straighten } from './handschrift/sheet-prep.js';
import { readingOrder } from './lesen';
import { letters, spaceOut, unhyphen } from './nachbessern';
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
  const proc = (await processBoard(canvas, full ? null : photo.quad, { forAI: false, keepRaw: true, enhance: true, maxEdge: 2600 })) as Proc;
  if (o.signal?.aborted) throw aborted();
  const attempt = async (p: Proc) => {
    await frame();
    const r = (await readBoard(full ? level(p) : p, {
      signal: o.signal,
      engine: o.engine ?? 'auto',
      langs,
      onProgress: (p: { engine: Engine; phase: 'load' | 'init' | 'read'; loaded?: number; total?: number; cached?: boolean; progress?: number }) => {
        if (p.phase === 'load') report({ stage: 'download', engine: p.engine, progress: p.total ? (p.loaded ?? 0) / p.total : (p.progress ?? null) });
        else if (p.phase === 'init') report({ stage: 'init', engine: p.engine, progress: null });
        else report({ stage: 'read', engine: p.engine, progress: typeof p.progress === 'number' ? p.progress : null });
      },
    })) as { lines: OcrLine[]; info: { engine: Engine; fallback?: string } };
    const { engine, fallback } = r.info;
    const lines = r.lines || [];
    return { lines, engine, fallback, sure: sureLetters(lines, unsureBelow(engine)), poor: poorlyRead(lines, unsureBelow(engine)) };
  };
  let best = await attempt(proc);
  if (best.poor)
    for (const turn of turnsOf(proc.canvas)) {
      if (o.signal?.aborted) throw aborted();
      report({ stage: 'prepare', progress: null });
      const r = await attempt(turned(proc, turn));
      // Nur deutlich Besseres zählt: Eine kaum lesbare Handschrift soll nicht kopfüber geraten werden
      if (r.sure > best.sure * 1.5 + 20) best = r;
      if (!best.poor) break;
    }
  return { lines: best.lines, engine: best.engine, fallback: best.fallback };
}

type Proc = { canvas: HTMLCanvasElement; rawCanvas: HTMLCanvasElement | null; ocrCanvas: HTMLCanvasElement | null; dark: boolean };

/** Ohne Blattkanten: wenigstens die Schräglage ausgleichen (Scan, Screenshot, Foto ganz nah) */
function level(proc: Proc): Proc {
  const raw = proc.rawCanvas ?? proc.canvas;
  const st = straighten(raw, raw === proc.canvas ? [] : [proc.canvas]) as { canvas: HTMLCanvasElement; extra: HTMLCanvasElement[]; angle: number };
  return st.angle ? { ...proc, rawCanvas: st.canvas, canvas: raw === proc.canvas ? st.canvas : st.extra[0] } : proc;
}

function turnsOf(canvas: HTMLCanvasElement): Turn[] {
  const k = Math.min(1, 800 / Math.max(canvas.width, canvas.height));
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(canvas.width * k));
  small.height = Math.max(1, Math.round(canvas.height * k));
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  const gray = new Uint8Array(small.width * small.height);
  for (let i = 0; i < gray.length; i++) gray[i] = (data[4 * i] * 77 + data[4 * i + 1] * 150 + data[4 * i + 2] * 29) >> 8;
  // Tinte ist, was sich deutlich vom Papier (dem häufigen Ton) abhebt – auf Tafeln ist sie heller
  const paper = gray.slice().sort()[gray.length >> 1];
  return turnsFor(gray.map((g) => (Math.abs(g - paper) > 48 ? 1 : 0)), small.width, small.height);
}

function turned(proc: Proc, turn: Turn): Proc {
  const rot = (c: HTMLCanvasElement | null) => {
    if (!c) return null;
    const out = document.createElement('canvas');
    [out.width, out.height] = turn === 180 ? [c.width, c.height] : [c.height, c.width];
    const ctx = out.getContext('2d')!;
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((turn * Math.PI) / 180);
    ctx.drawImage(c, -c.width / 2, -c.height / 2);
    return out;
  };
  return { ...proc, canvas: rot(proc.canvas)!, rawCanvas: rot(proc.rawCanvas), ocrCanvas: rot(proc.ocrCanvas) };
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
  const low = real.filter((l) => shaky(l, unsureBelow(engine)));
  const text = spaceOut(letters(unhyphen(readingOrder(segmentsOf(lines, 1.6)))));
  // Ohne Text fehlt die Seite, und das steht dann auch da
  return { text: onlySpecks(text) ? '' : text, unsure: real.length ? low.length / real.length : 0, doubt: low.map((l) => spaceOut(letters(l.text.trim()))), engine };
}

const aborted = () => Object.assign(new Error('abgebrochen'), { code: 'aborted' });
const frame = () => new Promise<void>((res) => requestAnimationFrame(() => setTimeout(res, 0)));

export { LOCAL_OCR_MB, localOcrCached, localOcrSupported, preloadLocalOcr } from './handschrift/local-ocr.js';
