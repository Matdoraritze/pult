// Text measurement based on precomputed font advance widths.
// Works identically in the browser, on the server and for exports,
// so layouts can be computed deterministically everywhere.
import metricsJson from "./font-metrics.json";

interface FontWeightMetrics {
  w: number[];
  cap: number;
  x: number;
  asc: number;
  desc: number;
}
interface MetricsFile {
  chars: string;
  fonts: Record<string, Record<string, FontWeightMetrics>>;
}

const METRICS = metricsJson as unknown as MetricsFile;
const CHAR_INDEX = new Map<string, number>();
Array.from(METRICS.chars).forEach((c, i) => CHAR_INDEX.set(c, i));

const tableCache = new Map<string, { w: number[]; avg: number }>();

function table(font: string, weight: number) {
  const key = font + "|" + weight;
  const cached = tableCache.get(key);
  if (cached) return cached;
  const fam = METRICS.fonts[font] ?? METRICS.fonts["Inter"];
  const a = fam["400"];
  const b = fam["700"] ?? a;
  const t = Math.max(-0.4, Math.min(1.4, (weight - 400) / 300));
  const w = a.w.map((v, i) => v + (b.w[i] - v) * t);
  const avg = w.reduce((s, v) => s + v, 0) / w.length;
  const res = { w, avg };
  tableCache.set(key, res);
  return res;
}

export function measure(text: string, font: string, weight: number, size: number, tracking = 0): number {
  const tb = table(font, weight);
  let units = 0;
  let n = 0;
  for (const ch of text) {
    const i = CHAR_INDEX.get(ch);
    if (i !== undefined) units += tb.w[i];
    else if (/\s/.test(ch)) units += tb.w[0];
    else units += ch.codePointAt(0)! > 0x2000 ? 1000 : tb.avg;
    n++;
  }
  return (units / 1000) * size + Math.max(0, n - 1) * tracking * size;
}

export interface WrapResult {
  lines: string[];
  /** false if a single word is wider than the box */
  wordsFit: boolean;
  widest: number;
}

export function wrap(
  text: string,
  maxWidth: number,
  font: string,
  weight: number,
  size: number,
  tracking = 0,
): WrapResult {
  const lines: string[] = [];
  let wordsFit = true;
  let widest = 0;
  const space = measure(" ", font, weight, size, tracking);
  for (const para of text.split("\n")) {
    const words = para.split(/[ \t]+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let line = "";
    let lineW = 0;
    for (const word of words) {
      const ww = measure(word, font, weight, size, tracking);
      if (ww > maxWidth) wordsFit = false;
      if (!line) {
        line = word;
        lineW = ww;
      } else if (lineW + space + ww <= maxWidth) {
        line += " " + word;
        lineW += space + ww;
      } else {
        lines.push(line);
        widest = Math.max(widest, lineW);
        line = word;
        lineW = ww;
      }
    }
    lines.push(line);
    widest = Math.max(widest, lineW);
  }
  return { lines, wordsFit, widest };
}

export interface FitOptions {
  text: string;
  font: string;
  weight: number;
  maxSize: number;
  minSize: number;
  width: number;
  height: number;
  lineHeight: number;
  tracking?: number;
  maxLines?: number;
  uppercase?: boolean;
}

export interface FitResult {
  size: number;
  lines: number;
  height: number;
  width: number;
  overflow: boolean;
}

const SAFETY = 0.965; // leave room for renderer differences (kerning, hinting)

export function fitText(o: FitOptions): FitResult {
  const text = o.uppercase ? o.text.toLocaleUpperCase("de-DE") : o.text;
  const width = o.width * SAFETY;
  let size = o.maxSize;
  let last: FitResult | null = null;
  while (size >= o.minSize - 0.01) {
    const r = wrap(text, width, o.font, o.weight, size, o.tracking ?? 0);
    const h = r.lines.length * size * o.lineHeight;
    const ok = r.wordsFit && h <= o.height + 0.5 && (!o.maxLines || r.lines.length <= o.maxLines);
    last = { size, lines: r.lines.length, height: h, width: r.widest, overflow: !ok };
    if (ok) return last;
    size = size > 40 ? size - 2 : size - 1;
  }
  return last ?? { size: o.minSize, lines: 1, height: o.minSize * o.lineHeight, width: 0, overflow: true };
}

/** Height of text at a fixed size within a given width. */
export function textHeight(
  text: string,
  font: string,
  weight: number,
  size: number,
  width: number,
  lineHeight: number,
  tracking = 0,
  uppercase = false,
): { height: number; lines: number; wordsFit: boolean; widest: number } {
  const t = uppercase ? text.toLocaleUpperCase("de-DE") : text;
  const r = wrap(t, width * SAFETY, font, weight, size, tracking);
  return { height: r.lines.length * size * lineHeight, lines: r.lines.length, wordsFit: r.wordsFit, widest: r.widest };
}

export function fontMetrics(font: string) {
  const fam = METRICS.fonts[font] ?? METRICS.fonts["Inter"];
  return fam["400"];
}
