// Dateien für eine Mindmap lesen: PDF, Fotos und Text – auf dem Gerät, mit derselben Texterkennung wie beim Lernmaterial.
import type { Page } from '../../lernen/material';
import { openPdf } from '../../ocr/pdf';
import { fullQuad, openPhoto, scanPage, type Photo } from '../../ocr/scan';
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
  const scan = async (photo: Photo, name: string, source: Page['source'], label: string) => {
    try {
      const r = await scanPage(photo, { signal, onProgress: (p) => onStep({ text: `${label}: ${progressText(p)}`, pct: p.stage === 'download' || p.stage === 'read' ? (p.progress ?? null) : null }) });
      if (r.text.trim()) pages.push({ id: uid('p'), name, text: r.text, source, ...(r.unsure ? { unsure: r.unsure } : {}), ...(r.doubt?.length ? { doubt: r.doubt } : {}) });
      else problems.push(`${name}: Hier war kein Text zu erkennen.`);
    } finally {
      free(photo.canvas);
    }
  };
  for (const f of files) {
    if (signal.aborted) break;
    const name = f.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').trim() || 'Datei';
    try {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        onStep({ text: `${name} wird geöffnet …`, pct: null });
        const pdf = await openPdf(f);
        try {
          const last = Math.min(pdf.pages, MAX_PAGES - pages.length);
          for (let n = 1; n <= last && !signal.aborted; n++) {
            const label = `Seite ${n} von ${last}`;
            onStep({ text: `${label} wird gelesen …`, pct: (n - 1) / last });
            const { text } = await pdf.text(n);
            const title = pdf.pages > 1 ? `${name} · S. ${n}` : name;
            if (text) pages.push({ id: uid('p'), name: title, text, source: 'pdf' });
            else {
              const canvas = await pdf.picture(n, 2400);
              await scan({ canvas, quad: fullQuad(canvas.width, canvas.height), detected: false }, title, 'scan', label);
            }
          }
          if (last < pdf.pages) problems.push(`${name}: Gelesen sind die ersten ${last} von ${pdf.pages} Seiten.`);
        } finally {
          pdf.close();
        }
      } else if (f.type.startsWith('image/') || /\.(?:jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(f.name)) await scan(await openPhoto(f), name, 'foto', name);
      else if (f.type.startsWith('text/') || /\.(?:txt|md)$/i.test(f.name)) pages.push({ id: uid('p'), name, text: await f.text(), source: 'text' });
      else problems.push(`${f.name}: Möglich sind Bilder, PDF- und Textdateien.`);
    } catch (err) {
      if (!signal.aborted) problems.push(`${name}: ${(err as Error).message || 'Ließ sich nicht lesen.'}`);
    }
  }
  return { pages, problems };
}
