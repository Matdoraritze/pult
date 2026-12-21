// Übernommen aus arthursideload-star/handschrift (js/pdfimport.js, Stand ace8ffc): die Hilfen des Arbeitsblatt-Wegs
// für Fotos gedruckter Blätter – Blatt entzerren (unwarp), gerade drehen (straighten), Linien/Rahmen finden (scanOf)
// und für die Texterkennung wegradieren (withoutLines). Unverändert, nur exportiert.
import { normalizeBackground, binarize, estimateSkew, scanPage, paperBlocks, findSheetQuad, warpPerspective } from './ws-scan.js';

// Graustufen eines Canvas (höchstens maxW Bildpunkte breit)
export function grayOf(canvas, maxW = 1600) {
  const k = Math.min(1, maxW / canvas.width);
  const W = Math.max(1, Math.round(canvas.width * k)), H = Math.max(1, Math.round(canvas.height * k));
  let src = canvas;
  if (k < 1) {
    src = document.createElement('canvas');
    src.width = W;
    src.height = H;
    const c2 = src.getContext('2d');
    c2.imageSmoothingQuality = 'high';
    c2.drawImage(canvas, 0, 0, W, H);
  }
  const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const g = new Uint8Array(W * H);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
  return { g, W, H };
}

/** Linien, Kästen und belegte Flächen der Seite (pt), siehe ws-scan.js */
export function scanOf(canvas, wPt, photo = false) {
  const { g, W, H } = grayOf(canvas);
  // Ausgleich von Licht und Schatten nur bei Fotos/Scans – ein PDF ist schon gleichmäßig weiß
  let norm = photo ? normalizeBackground(g, W, H) : g;
  // Fotos rauschen: leicht glätten (hellgraue Flächen bleiben sonst ein Pünktchenmuster), „belegt“ erst ab etwas deutlicherem Grau
  if (photo) norm = boxBlur3(norm, W, H);
  return scanPage(norm, W, H, wPt / W, photo ? { occThreshold: 238, lineContrast: 12, threshold: 238 } : { thinLight: 243 });
}

function boxBlur3(g, W, H) {
  const out = new Uint8Array(g.length);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(H - 1, y + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(W - 1, x + 1);
      let s = 0, n = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) (s += g[yy * W + xx]), n++;
      out[y * W + x] = s / n;
    }
  }
  return out;
}

/** Kopie des Bildes, in der alle gefundenen Linien und Rahmen weiß übermalt sind (nur für die Texterkennung) */
export function withoutLines(canvas, scan, wPt) {
  const k = canvas.width / wPt;
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  ctx.fillStyle = '#fff';
  const pad = 1.2; // pt
  for (const s of scan.hsegs) ctx.fillRect((s.x0 - pad) * k, (s.y - s.thick / 2 - pad) * k, (s.x1 - s.x0 + 2 * pad) * k, (s.thick + 2 * pad) * k);
  for (const s of scan.vsegs) ctx.fillRect((s.x - s.thick / 2 - pad) * k, (s.y0 - pad) * k, (s.thick + 2 * pad) * k, (s.y1 - s.y0 + 2 * pad) * k);
  return out;
}

/**
 * Foto: Blattkanten finden und das Blatt entzerren (Perspektive + Drehung, wie ein Dokumentenscanner).
 * Sind keine Blattkanten zu sehen (Blatt füllt das Foto), bleibt das Foto, wie es ist → null.
 */
export function unwarp(canvas, extra = []) {
  const { g, W, H } = grayOf(canvas, 900);
  const q = findSheetQuad(g, W, H);
  if (!q) return null;
  const k = canvas.width / W;
  // ein paar Pixel nach innen: die Blattkante selbst soll nicht als Linie im Bild bleiben
  const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
  const quad = q.map(([x, y]) => [(cx + (x - cx) * 0.992) * k, (cy + (y - cy) * 0.992) * k]);
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let dw = Math.max(len(quad[0], quad[1]), len(quad[3], quad[2]));
  let dh = Math.max(len(quad[0], quad[3]), len(quad[1], quad[2]));
  const lim = 2400 / Math.max(dw, dh);
  if (lim < 1) (dw *= lim), (dh *= lim);
  (dw = Math.round(dw)), (dh = Math.round(dh));
  const warp = (c) => {
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
    const out = document.createElement('canvas');
    out.width = dw;
    out.height = dh;
    out.getContext('2d').putImageData(new ImageData(warpPerspective(d.data, c.width, c.height, quad, dw, dh), dw, dh), 0, 0);
    return out;
  };
  return { canvas: warp(canvas), extra: extra.map(warp), quad };
}

/** Schiefes Foto/Scan gerade drehen. → { canvas, angle } (angle = gemessene Schräglage in Grad) */
export function straighten(canvas, extra = []) {
  const { g, W, H } = grayOf(canvas, 900);
  const angle = estimateSkew(binarize(normalizeBackground(g, W, H), W, H, 200), W, H, { paper: paperBlocks(g, W, H) });
  if (!angle) return { canvas, extra, angle: 0 };
  const rot = (c) => {
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const ctx = out.getContext('2d');
    // Ecken mit der Randfarbe füllen
    const px = c.getContext('2d', { willReadFrequently: true }).getImageData(2, 2, 1, 1).data;
    ctx.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((-angle * Math.PI) / 180);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c, -c.width / 2, -c.height / 2);
    return out;
  };
  return { canvas: rot(canvas), extra: extra.map(rot), angle };
}
