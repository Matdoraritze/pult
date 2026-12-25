// PDF-Dateien auf dem Gerät lesen (PDF.js von Mozilla, Apache-2.0). Die Bibliothek wird erst geladen, wenn sie gebraucht
// wird. Enthält eine Seite Text, wird er direkt übernommen; eingescannte Seiten werden als Bild gezeichnet und
// laufen durch dieselbe Texterkennung wie Fotos.
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { readingOrder, type Piece } from './lesen';
import { tidyText } from './dateien';
import { unhyphen } from './nachbessern';

type Lib = typeof import('pdfjs-dist');
let lib: Promise<Lib> | null = null;

/** Kann der Browser Module in einem Hintergrundprozess ausführen? (Firefox erst ab 2023) */
function moduleWorkers(): boolean {
  let ok = false;
  try {
    new Worker('data:text/javascript,', {
      get type() {
        ok = true;
        return 'module' as const;
      },
    }).terminate();
  } catch {
    /* dann eben nicht */
  }
  return ok;
}

function load(): Promise<Lib> {
  lib ??= (async () => {
    const pdf = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as Lib;
    if (moduleWorkers()) pdf.GlobalWorkerOptions.workerPort = new Worker(new URL('./pdf-worker.js', import.meta.url), { type: 'module' });
    // sonst rechnet PDF.js auf der Seite selbst
    else await import('./pdf-worker.js');
    return pdf;
  })().catch((err) => {
    lib = null;
    throw err;
  });
  return lib;
}

export interface PdfText {
  text: string;
  pictures: number;
  /** Die Seite besteht fast nur aus einem Bild und hat kaum oder verdorbenen Text: Die Texterkennung sollte nachsehen */
  scan?: boolean;
  /** zu wenig Text, um sich darauf zu verlassen – besser als nichts, falls die Texterkennung auch nichts findet */
  rest?: string;
}

export interface Pdf {
  pages: number;
  /** Text der Seite (ab 1) in Lesereihenfolge und Zahl der Abbildungen; leer, wenn die Seite ein Scan ist */
  text(n: number): Promise<PdfText>;
  /** Seite als Bild, lange Kante höchstens `edge` Pixel */
  picture(n: number, edge: number): Promise<HTMLCanvasElement>;
  close(): void;
}

export async function openPdf(file: Blob): Promise<Pdf> {
  let pdf: Lib;
  try {
    pdf = await load();
  } catch {
    throw new Error('Das Lesen von PDF-Dateien konnte nicht geladen werden. Bist du online?');
  }
  let doc: PDFDocumentProxy;
  try {
    // isEvalSupported aus: keine Programme aus der Datei ausführen
    doc = await pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: true, verbosity: 0 }).promise;
  } catch (err) {
    const name = (err as Error).name;
    throw new Error(name === 'PasswordException' ? 'Diese PDF-Datei ist mit einem Passwort geschützt.' : 'Diese PDF-Datei lässt sich nicht öffnen.');
  }
  return {
    pages: doc.numPages,
    async text(n) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      // Quer eingelegte Seiten: Steht der meiste Text senkrecht, wird die Seite dafür gedreht
      const view = page.getViewport({ scale: 1, rotation: (page.rotate + turnOf(content.items, page.rotate)) % 360 });
      const pieces: Piece[] = [];
      let last: (Piece & { h: number }) | null = null;
      for (const it of content.items) {
        if (!('str' in it)) continue;
        const [a, b, c, d, x, y] = pdf.Util.transform(view.transform, it.transform) as number[];
        const h = Math.hypot(c, d);
        // schräger oder senkrechter Text (Bildnachweise am Rand) stört nur
        if (!h || Math.abs(b) > Math.abs(a) * 0.2) continue;
        if (!it.str.trim()) {
          if (last && it.str && x - last.x1 < h * 0.9) last.text += ' ';
          continue;
        }
        const piece = { text: it.str, x0: x, x1: x + it.width * view.scale, y0: y - h * 0.8, y1: y + h * 0.2, h };
        const gap = last ? x - last.x1 : 0;
        if (last && Math.abs(piece.y1 - last.y1) < h * 0.35 && gap > -h * 0.5 && gap < h * 0.9) {
          last.text += (gap > h * 0.17 && !/\s$/.test(last.text) ? ' ' : '') + it.str;
          last.x1 = piece.x1;
          last.y0 = Math.min(last.y0, piece.y0);
        } else {
          last = piece;
          pieces.push(piece);
        }
      }
      const text = tidyText(unhyphen(readingOrder(pieces)));
      const ok = legible(text);
      const { count, cover } = ok ? await imagesOn(page, pdf.OPS) : { count: 0, cover: 0 };
      page.cleanup();
      if (!ok) return { text: '', pictures: 0, ...(text.trim() && !/[\ue000-\uf8ff\ufffd]/.test(text) ? { rest: text } : {}) };
      // Eingescannte Seite mit digitaler Kopfzeile oder schlechter Texterkennung des Scanners
      const scan = cover > 0.5 && ((text.match(/\p{L}/gu)?.length ?? 0) < 500 || garbage(text) > 0.06);
      return { text, pictures: scan ? 0 : count, ...(scan ? { scan } : {}) };
    },
    async picture(n, edge) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, edge / Math.max(base.width, base.height)) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d', { alpha: false })!;
      await page.render({ canvasContext: ctx, viewport, background: '#ffffff' }).promise;
      page.cleanup();
      return canvas;
    },
    close: () => void doc.destroy(),
  };
}

/** Um wie viel Grad muss die Seite gedreht werden, damit der meiste Text waagerecht steht? */
function turnOf(items: readonly unknown[], rotate: number): number {
  const n = [0, 0, 0, 0];
  for (const it of items as { str?: string; transform?: number[] }[]) {
    if (!it.str?.trim() || !it.transform) continue;
    const [a, b] = it.transform;
    // Schreibrichtung in der gezeigten Seite (PDF zählt gegen den Uhrzeigersinn, `rotate` im Uhrzeigersinn)
    const angle = (((Math.round((Math.atan2(b, a) * 2) / Math.PI) * 90 - rotate) % 360) + 360) % 360;
    n[angle / 90] += it.str.trim().length;
  }
  const best = n.indexOf(Math.max(...n));
  return best && n[best] > n[0] * 3 && n[best] >= 40 ? best * 90 : 0;
}

/** Anteil der Wörter, in denen Ziffern oder Sonderzeichen stecken („Bevö1kerung“, „d|e“) */
function garbage(text: string): number {
  const list = text.match(/\S*\p{L}{2}\S*/gu) ?? [];
  return list.length ? list.filter((w) => /\p{Ll}[\d|{}<>~^_#@¦¬]\p{Ll}|\p{Ll}\p{Lu}\p{Ll}/u.test(w)).length / list.length : 0;
}

/**
 * Abbildungen ab Daumennagelgröße; Logos, Linien und Schmuck zählen nicht. Ihr Inhalt wird nicht ausgewertet.
 * `cover`: Anteil der Seite, den das größte Bild einnimmt – bei Scans fast die ganze.
 */
async function imagesOn(page: PDFPageProxy, OPS: Lib['OPS']): Promise<{ count: number; cover: number }> {
  try {
    const list = await page.getOperatorList();
    const [x0, y0, x1, y1] = page.view;
    const area = Math.max(1, Math.abs((x1 - x0) * (y1 - y0)));
    const seen = new Set<string>();
    // Wie groß ein Bild erscheint, steckt in den Umrechnungen davor
    let size = 1;
    let cover = 0;
    const stack: number[] = [];
    const det = (m: ArrayLike<number> | null | undefined) => (m && m.length >= 4 ? Math.abs(m[0] * m[3] - m[1] * m[2]) : 1);
    list.fnArray.forEach((fn, i) => {
      const args = (list.argsArray[i] ?? []) as unknown[];
      if (fn === OPS.save) stack.push(size);
      else if (fn === OPS.restore) size = stack.pop() ?? 1;
      else if (fn === OPS.transform) size *= det(args as number[]);
      else if (fn === OPS.paintFormXObjectBegin) {
        stack.push(size);
        size *= det(args[0] as number[] | null);
      } else if (fn === OPS.paintFormXObjectEnd) size = stack.pop() ?? 1;
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
        cover = Math.max(cover, Math.min(1, size / area));
        const [id, w, h] = args as [unknown, number, number];
        if (fn === OPS.paintImageXObject && w >= 140 && h >= 100) seen.add(String(id));
      }
    });
    return { count: seen.size, cover };
  } catch {
    return { count: 0, cover: 0 };
  }
}

/** Genug echter Text? Scans haben keinen, manche Dateien nur Zeichensalat (Schriften ohne Zuordnung). */
export function legible(text: string): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 40) return false;
  const odd = text.match(/[\u0000-\u0008\u000e-\u001f\ue000-\uf8ff\ufffd]/g)?.length ?? 0;
  const words = text.match(/\p{L}{3,}/gu) ?? [];
  const spoken = words.filter((w) => /[aeiouyäöüáéíóúàèìòùâêîôûœæ]/i.test(w)).length;
  return odd < text.length * 0.03 && spoken > words.length * 0.75;
}
