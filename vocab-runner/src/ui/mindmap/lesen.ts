// Dateien für eine Mindmap lesen: PDF, Fotos und Text – auf dem Gerät, mit derselben Texterkennung wie beim Lernmaterial.
import type { Page } from '../../lernen/material';
import { decodeText, kindOf } from '../../ocr/dateien';
import { openPdf } from '../../ocr/pdf';
import { openPhoto, scanPage, type ScanProgress } from '../../ocr/scan';
import { readPdfPage, type ReadPage } from '../../ocr/seite';
import { uid } from '../../vocab/text';
import { progressText } from '../parts/Foto';

/** Mehr passt ohnehin nicht in eine Mindmap, die man noch überblickt */
export const MAX_PAGES = 20;

export interface Step {
  text: string;
  /** echter Anteil, wenn er bekannt ist */
  pct: number | null;
}

const free = (c: HTMLCanvasElement) => {
  c.width = 0;
  c.height = 0;
};

export async function readFiles(files: readonly File[], signal: AbortSignal, onStep: (s: Step) => void): Promise<{ pages: Page[]; problems: string[] }> {
  const pages: Page[] = [];
  const problems: string[] = [];
  const progress = (label: string) => (p: ScanProgress) => onStep({ text: `${label}: ${progressText(p)}`, pct: p.stage === 'download' || p.stage === 'read' ? (p.progress ?? null) : null });
  const take = (name: string, r: ReadPage) => {
    if (signal.aborted) return;
    if (r.text.trim()) pages.push({ id: uid('p'), name, text: r.text, source: r.source, ...(r.unsure ? { unsure: r.unsure } : {}), ...(r.doubt?.length ? { doubt: r.doubt } : {}) });
    else problems.push(`${name}: Hier war kein Text zu erkennen.`);
  };
  for (const f of files) {
    if (signal.aborted) break;
    const name = f.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').trim() || 'Datei';
    try {
      const probe = kindOf(f, new Uint8Array(await f.slice(0, 1024).arrayBuffer()));
      if ('error' in probe) problems.push(probe.error);
      else if (probe.kind === 'pdf') {
        onStep({ text: `${name} wird geöffnet …`, pct: null });
        const pdf = await openPdf(f);
        try {
          const last = Math.min(pdf.pages, MAX_PAGES - pages.length);
          for (let n = 1; n <= last && !signal.aborted; n++) {
            const label = `Seite ${n} von ${last}`;
            onStep({ text: `${label} wird gelesen …`, pct: (n - 1) / last });
            const title = pdf.pages > 1 ? `${name} · S. ${n}` : name;
            // Eine misslungene Seite hält die übrigen nicht auf
            try {
              take(title, await readPdfPage(pdf, n, { signal, onProgress: progress(label) }));
            } catch (err) {
              if (!signal.aborted) problems.push(`${title}: ${(err as Error).message || 'Ließ sich nicht lesen.'}`);
            }
          }
          if (last < pdf.pages) problems.push(`${name}: Gelesen sind die ersten ${last} von ${pdf.pages} Seiten.`);
        } finally {
          pdf.close();
        }
      } else if (probe.kind === 'bild') {
        const photo = await openPhoto(f);
        try {
          take(name, { ...(await scanPage(photo, { signal, onProgress: progress(name) })), source: 'foto' });
        } finally {
          free(photo.canvas);
        }
      } else {
        const text = decodeText(new Uint8Array(await f.arrayBuffer()));
        if (text?.trim()) pages.push({ id: uid('p'), name, text, source: 'text' });
        else problems.push(text === null ? `${name}: Das ist keine Textdatei.` : `${name}: Hier steht kein Text.`);
      }
    } catch (err) {
      if (!signal.aborted) problems.push(`${name}: ${(err as Error).message || 'Ließ sich nicht lesen.'}`);
    }
  }
  return { pages, problems };
}
