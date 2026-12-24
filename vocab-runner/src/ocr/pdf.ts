// PDF-Dateien auf dem Gerät lesen (PDF.js von Mozilla, Apache-2.0). Die Bibliothek wird erst geladen, wenn sie gebraucht
// wird. Enthält eine Seite Text, wird er direkt übernommen; eingescannte Seiten werden als Bild gezeichnet und
// laufen durch dieselbe Texterkennung wie Fotos.
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { readingOrder, type Piece } from './lesen';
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

export interface Pdf {
  pages: number;
  /** Text der Seite (ab 1) in Lesereihenfolge und Zahl der Abbildungen; leer, wenn die Seite ein Scan ist */
  text(n: number): Promise<{ text: string; pictures: number }>;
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
      const view = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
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
      const text = unhyphen(readingOrder(pieces));
      const ok = legible(text);
      const pictures = ok ? await countPictures(page, pdf.OPS) : 0;
      page.cleanup();
      return { text: ok ? text : '', pictures };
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

/** Abbildungen ab Daumennagelgröße; Logos, Linien und Schmuck zählen nicht. Ihr Inhalt wird nicht ausgewertet. */
async function countPictures(page: PDFPageProxy, OPS: Lib['OPS']): Promise<number> {
  try {
    const list = await page.getOperatorList();
    const seen = new Set<string>();
    list.fnArray.forEach((fn, i) => {
      const [id, w, h] = (list.argsArray[i] ?? []) as [unknown, number, number];
      if (fn === OPS.paintImageXObject && w >= 140 && h >= 100) seen.add(String(id));
    });
    return seen.size;
  } catch {
    return 0;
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
