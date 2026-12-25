// Mindmap als Bild und PDF – gezeichnet und zusammengesetzt im Browser, ohne Umweg über einen Dienst.
import { roundedRect } from '../pfad';
import { PALETTE, type MindMap } from './mindmap';
import { layout, linkPath, styleOf, type Box, type Layout, type Measure, type TextStyle } from './layout';

const FONT = (s: TextStyle) => `${s.weight} ${s.size}px ${s.titel ? "'Bricolage Grotesque Variable', " : ''}'Inter Variable', system-ui, sans-serif`;

let pen: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
/** Textbreiten im Browser (gemerkt: Beim Ziehen wird ständig neu angeordnet) */
export const measure: Measure = (text, style) => {
  const k = `${style.size}${style.weight}${style.titel ? 't' : ''}|${text}`;
  const known = widths.get(k);
  if (known !== undefined) return known;
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = FONT(style);
  const w = pen.measureText(text).width * 1.01;
  if (widths.size > 20000) widths.clear();
  widths.set(k, w);
  return w;
};
/** Nach dem Laden der Schriften gelten andere Breiten */
export const forgetWidths = () => widths.clear();

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** „12, 34, 56“ für rgba() im Stylesheet */
export const rgbOf = (hex: string) => channels(hex).join(', ');

/** Farbe mit Weiß gemischt */
export const mixWhite = (hex: string, part: number) => `rgb(${channels(hex).map((c) => Math.round(c * part + 255 * (1 - part))).join(', ')})`;

function node(ctx: CanvasRenderingContext2D, b: Box) {
  const s = styleOf(b.depth);
  const hex = PALETTE[b.color].hex;
  const x = b.x - b.w / 2;
  const y = b.y - b.h / 2;
  roundedRect(ctx, x, y, b.w, b.h, b.depth === 0 ? 30 : b.depth === 1 ? 18 : 13);
  ctx.fillStyle = b.depth === 0 ? '#10282b' : b.depth === 1 ? hex : mixWhite(hex, 0.1);
  ctx.fill();
  if (b.depth > 1) {
    ctx.strokeStyle = mixWhite(hex, 0.45);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let top = y + s.padY;
  ctx.font = FONT(s.text);
  ctx.fillStyle = b.depth < 2 ? '#ffffff' : '#10282b';
  for (const l of b.lines) {
    ctx.fillText(l, b.x, top + s.text.line / 2 + 0.5);
    top += s.text.line;
  }
  ctx.font = FONT(s.note);
  ctx.fillStyle = b.depth < 2 ? 'rgba(255, 255, 255, 0.92)' : '#4b505b';
  top += 3;
  for (const l of b.note) {
    ctx.fillText(l, b.x, top + s.note.line / 2);
    top += s.note.line;
  }
}

/** Größte Bildfläche, die auch ältere iPhones noch zeichnen */
const MAX_PIXELS = 14e6;
const MARGIN = 48;

/** Ganze Mindmap auf ein Canvas zeichnen (eingeklappte Äste bleiben eingeklappt) */
export async function drawMap(m: MindMap): Promise<{ canvas: HTMLCanvasElement; layout: Layout }> {
  await Promise.all([document.fonts?.load(FONT(styleOf(0).text)), document.fonts?.load(FONT(styleOf(2).text))]).catch(() => {});
  forgetWidths();
  const l = layout(m, measure);
  const w = l.x1 - l.x0 + 2 * MARGIN;
  const h = l.y1 - l.y0 + 2 * MARGIN + 26;
  const k = Math.min(3, Math.sqrt(MAX_PIXELS / (w * h)), 8000 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Das Bild lässt sich auf diesem Gerät nicht erstellen.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, (MARGIN - l.x0) * k, (MARGIN - l.y0) * k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const e of l.edges) {
    ctx.strokeStyle = PALETTE[e.color].hex;
    ctx.lineWidth = e.width;
    ctx.stroke(new Path2D(linkPath(l.boxes.get(e.from)!, l.boxes.get(e.to)!, m.lines)));
  }
  for (const b of l.boxes.values()) node(ctx, b);
  ctx.font = "450 12px 'Inter Variable', system-ui, sans-serif";
  ctx.fillStyle = '#8d919b';
  ctx.textAlign = 'right';
  ctx.fillText(`${m.name} · Vocab Runner`, l.x1 + MARGIN - 18, l.y1 + MARGIN + 10);
  return { canvas, layout: l };
}

export const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild lässt sich auf diesem Gerät nicht erstellen.'))), type, quality));

/** PDF mit einer A4-Seite, die das Bild ganz ausfüllt. JPEG darf unverändert hinein, deshalb braucht es keine Bibliothek. */
export function pdfWith(jpeg: Uint8Array, w: number, h: number, title: string): Uint8Array<ArrayBuffer> {
  const wide = w >= h;
  const [pw, ph] = wide ? [842, 595] : [595, 842];
  const pad = 24;
  const k = Math.min((pw - 2 * pad) / w, (ph - 2 * pad) / h);
  const [iw, ih] = [w * k, h * k];
  const enc = new TextEncoder();
  // Titel als UTF-16: Umlaute und Gedankenstriche bleiben heil
  const hex = `FEFF${[...title].flatMap((c) => c.split('').map((u) => u.charCodeAt(0).toString(16).padStart(4, '0'))).join('').toUpperCase()}`;
  const draw = `q ${iw.toFixed(2)} 0 0 ${ih.toFixed(2)} ${((pw - iw) / 2).toFixed(2)} ${((ph - ih) / 2).toFixed(2)} cm /Bild Do Q`;
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (d: string | Uint8Array) => {
    const b = typeof d === 'string' ? enc.encode(d) : d;
    parts.push(b);
    size += b.length;
  };
  const object = (n: number, ...body: (string | Uint8Array)[]) => {
    offsets[n] = size;
    put(`${n} 0 obj\n`);
    for (const b of body) put(b);
    put('\nendobj\n');
  };
  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Bild 4 0 R >> >> /Contents 5 0 R >>`);
  object(4, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
  object(5, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  object(6, `<< /Title <${hex}> /Producer (Vocab Runner) >>`);
  const xref = size;
  put(`xref\n0 7\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

