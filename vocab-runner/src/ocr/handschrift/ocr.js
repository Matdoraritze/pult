// Übernommen aus arthursideload-star/handschrift (js/ocr.js, Stand ace8ffc) – Anpassungen für Vocab Runner:
//   * Tesseract.js kommt aus dem eigenen Paket (npm, v7) statt per <script> vom CDN; Worker, WASM-Kern und
//     Sprachpakete liegen auf der eigenen Seite unter ocr/tesseract/ (scripts/prepare-ocr-assets.mjs).
//   * Mehrere Sprachen (z. B. Englisch + Deutsch für eine Vokabelliste) statt nur Deutsch.
//   * tesseract.js v7 liefert Zeilen nur noch als Block-Baum (blocks → paragraphs → lines): wird hier wie in v5
//     zu einer flachen Zeilenliste umgebaut. prepareImage und cleanOcrText sind unverändert.
//
// Foto → Text: Texterkennung (Tesseract.js) direkt im Browser. Es wird nichts hochgeladen.
// Die Bibliothek wird erst beim ersten Foto geladen (kein Gewicht für den Start der App).

const base = () => (typeof document !== 'undefined' ? document.baseURI : self.location.href);
export const OCR_URLS = {
  worker: () => new URL('ocr/tesseract/worker.min.js', base()).href,
  core: () => new URL('ocr/tesseract/core', base()).href,
  lang: () => new URL('ocr/tesseract/lang', base()).href,
};
/** Sprachpakete, die mit der App ausgeliefert werden (Tesseract-Codes). */
export const OCR_LANGS = ['eng', 'deu', 'fra', 'spa', 'ita', 'lat'];

let workerPromise = null;
let workerLangs = '';
let progressCb = null;

async function getWorker(langs) {
  const key = langs.join('+');
  if (workerPromise && workerLangs !== key) {
    const old = workerPromise;
    workerPromise = null;
    old.then((w) => w.terminate()).catch(() => {});
  }
  if (!workerPromise) {
    workerLangs = key;
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      return createWorker(langs, 1, {
        workerPath: OCR_URLS.worker(),
        corePath: OCR_URLS.core(),
        langPath: OCR_URLS.lang(),
        logger: (m) => progressCb && progressCb(m),
      });
    })().catch((err) => {
      workerPromise = null;
      throw Object.assign(new Error('Die Texterkennung konnte nicht geladen werden. Prüf deine Internetverbindung.'), { cause: err });
    });
  }
  return workerPromise;
}

/** Worker beenden (Speicher freigeben). */
export async function stopTesseract() {
  const p = workerPromise;
  workerPromise = null;
  if (p) await p.then((w) => w.terminate()).catch(() => {});
}

/** Foto → Graustufen-Canvas: begrenzt die Größe, streckt den Kontrast, dreht Tafelbilder um. */
export async function prepareImage(file, { maxSide = 2600, minSide = 1500 } = {}) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (_) {
    bmp = await createImageBitmap(file);
  }
  const k = Math.min(maxSide / Math.max(bmp.width, bmp.height), Math.max(1, minSide / Math.max(bmp.width, bmp.height)));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  const color = document.createElement('canvas'); // Farbbild für Arbeitsblatt-Fotos (Hintergrund)
  color.width = w;
  color.height = h;
  color.getContext('2d').drawImage(c, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0;
    d[i] = g;
    hist[g]++;
  }
  const total = w * h;
  const pct = (p) => {
    let a = 0;
    for (let i = 0; i < 256; i++) if ((a += hist[i]) >= total * p) return i;
    return 255;
  };
  let mean = 0;
  for (let i = 0; i < 256; i++) mean += i * hist[i];
  mean /= total;
  const invert = mean < 105; // dunkle Tafel mit heller Schrift
  // Kontrast strecken. Helles Blatt: Papier = überwiegende Helligkeit, Schrift = dunkelste Pixel (wenige Prozent!).
  // Tafel: Grund = überwiegende Helligkeit (dunkel), Kreide = hellste Pixel.
  let lo = invert ? pct(0.35) : pct(0.004);
  let hi = invert ? pct(0.996) : pct(0.6);
  if (hi - lo < 40) (lo = 0), (hi = 255); // kaum Kontrast gemessen: Bild unverändert lassen
  for (let i = 0; i < d.length; i += 4) {
    let g = ((d[i] - lo) / (hi - lo)) * 255;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    if (invert) g = 255 - g;
    d[i] = d[i + 1] = d[i + 2] = g;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: c, color, inverted: invert, width: w, height: h };
}

/** Räumt typische Erkennungsreste auf (Leerzeilen, Zeilenenden, lose Striche). */
export function cleanOcrText(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, '').replace(/^[|¦]\s+/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Erkennt Text auf einem (vorbereiteten) Canvas. */
export async function recognizeCanvas(canvas, onProgress, { langs = ['deu'] } = {}) {
  progressCb = onProgress || null;
  onProgress && onProgress({ status: 'Texterkennung wird geladen', progress: 0 });
  const worker = await getWorker(langs.filter((l) => OCR_LANGS.includes(l)).length ? langs.filter((l) => OCR_LANGS.includes(l)) : ['deu']);
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
  progressCb = null;
  const flat = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) flat.push(l);
  const lines = flat
    .map((l) => ({
      text: (l.text || '').replace(/\s+$/g, ''),
      x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1,
      conf: l.confidence,
      words: (l.words || []).filter((w) => w.text && w.text.trim()).map((w) => ({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, conf: w.confidence })),
    }))
    .filter((l) => l.text.trim());
  return { text: cleanOcrText(data.text), lines };
}

/**
 * @param {File|Blob} file
 * @param {(p:{status:string, progress:number})=>void} [onProgress]
 * @returns {Promise<{ text:string, lines:{text:string, x0:number,y0:number,x1:number,y1:number}[], width:number, height:number, inverted:boolean, canvas:HTMLCanvasElement, color:HTMLCanvasElement }>}
 */
export async function recognizeImage(file, onProgress, opts) {
  onProgress && onProgress({ status: 'Bild wird vorbereitet', progress: 0 });
  const prep = await prepareImage(file);
  const r = await recognizeCanvas(prep.canvas, onProgress, opts);
  return { ...r, width: prep.width, height: prep.height, inverted: prep.inverted, canvas: prep.canvas, color: prep.color };
}
