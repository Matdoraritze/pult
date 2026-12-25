// Eine PDF-Seite lesen: erst der eingebettete Text, die Texterkennung nur, wenn er fehlt oder offensichtlich nicht reicht.
import type { Page } from '../lernen/material';
import type { Pdf } from './pdf';
import { fullQuad, scanPage, type ScanProgress } from './scan';

export interface ReadPage {
  text: string;
  source: Page['source'];
  /** Anteil unsicher gelesener Zeilen, 0–1 */
  unsure: number;
  doubt?: string[];
  pictures?: number;
}

/** lange Kante des Bildes für die Texterkennung – genug für kleine Schrift, wenig genug für ein Handy */
export const SCAN_EDGE = 2400;
const count = (s: string) => s.match(/\p{L}/gu)?.length ?? 0;

export async function readPdfPage(pdf: Pdf, n: number, o: { signal?: AbortSignal; onProgress?: (p: ScanProgress) => void } = {}): Promise<ReadPage> {
  const { text, pictures, scan, rest } = await pdf.text(n);
  const own: ReadPage = { text: text || rest || '', source: 'pdf', unsure: 0, pictures };
  if ((text && !scan) || o.signal?.aborted) return own;
  const canvas = await pdf.picture(n, SCAN_EDGE);
  try {
    const r = await scanPage({ canvas, quad: fullQuad(canvas.width, canvas.height), detected: false }, o);
    // Gemischte Seite: Es zählt, was mehr vom Text der Seite enthält. Verdorbener Text verliert schon bei ähnlicher Länge
    if (count(r.text) > count(own.text) * (count(text) >= 500 ? 0.8 : 1.2)) return { text: r.text, source: 'scan', unsure: r.unsure, doubt: r.doubt };
    return own;
  } catch (err) {
    if (!text || o.signal?.aborted) throw err;
    // Der eingebettete Text ist da, nur das Bild blieb ungelesen – das sagt der Hinweis auf Abbildungen
    return { ...own, pictures: Math.max(1, pictures) };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
