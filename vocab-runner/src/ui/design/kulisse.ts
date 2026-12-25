// Kulisse: Aus einem Bild der Spielwelt wird weiches Licht hinter den Seiten. Reine Rechnung, damit der Kontrast der Texte
// darüber nicht vom Zufall abhängt: Helligkeit und Buntheit landen immer im selben schmalen Bereich – egal, ob in der
// Spielwelt gerade Mittag oder Mitternacht ist.

/** Bildpunkte RGBA, zeilenweise */
export interface Pixels {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/** Bereich, in dem die Helligkeit (0–1) liegt, wie viel Farbe bleibt und wie stark die gemeinsame Farbe einfließt (fade: zusätzlich in den Schatten) */
export const LIGHT = { lo: 0.86, hi: 0.97, chroma: 0.75, max: 0.1, grade: [0.905, 0.95, 0.945], amount: 0.46, fade: 0 };
export const DARK = { lo: 0.07, hi: 0.32, chroma: 0.9, max: 0.14, grade: [0.045, 0.115, 0.125], amount: 0.5, fade: 0.36 };

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Weichzeichnen: drei Durchgänge eines Kastenfilters kommen einer Glockenkurve sehr nahe. */
export function soften(p: Pixels, radius: number, passes = 3): Pixels {
  let src = Float32Array.from(p.data);
  let dst = new Float32Array(src.length);
  const { w, h } = p;
  const size = radius * 2 + 1;
  const run = (len: number, lines: number, step: number, line: number) => {
    for (let l = 0; l < lines; l++)
      for (let c = 0; c < 3; c++) {
        const base = l * line + c;
        const at = (i: number) => src[base + Math.max(0, Math.min(len - 1, i)) * step];
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += at(i);
        for (let i = 0; i < len; i++) {
          dst[base + i * step] = sum / size;
          sum += at(i + radius + 1) - at(i - radius);
        }
      }
    [src, dst] = [dst, src];
  };
  for (let n = 0; n < passes; n++) {
    run(w, h, 4, w * 4);
    run(h, w, w * 4, 4);
  }
  const out = new Uint8ClampedArray(p.data.length);
  for (let i = 0; i < out.length; i++) out[i] = i % 4 === 3 ? 255 : src[i];
  return { w, h, data: out };
}

/** Helligkeit in den erlaubten Bereich spannen, Farbton behalten, Buntheit begrenzen. */
export function tint(p: Pixels, dark: boolean): Pixels {
  const range = dark ? DARK : LIGHT;
  const n = p.w * p.h;
  const lumas = new Float32Array(n);
  for (let i = 0; i < n; i++) lumas[i] = luma(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]) / 255;
  const sorted = Float32Array.from(lumas).sort();
  const lo = sorted[Math.floor(n * 0.03)] ?? 0;
  const hi = sorted[Math.floor(n * 0.97)] ?? 1;
  const out = new Uint8ClampedArray(p.data.length);
  for (let i = 0; i < n; i++) {
    // Kaum Unterschiede im Bild (Nebel, Tunnel): in der Mitte bleiben statt Rauschen aufzublasen
    const t = hi - lo < 0.02 ? 0.5 : Math.max(0, Math.min(1, (lumas[i] - lo) / (hi - lo)));
    const y = range.lo + (range.hi - range.lo) * t;
    const d = [0, 1, 2].map((c) => (p.data[i * 4 + c] / 255 - lumas[i]) * range.chroma);
    const most = Math.max(...d.map(Math.abs));
    // Farbe begrenzen und nie über den Rand hinausschieben: Sonst kippt der Farbton
    const k = Math.min(1, range.max / (most || 1), ...d.map((v) => (v > 0 ? (1 - y) / v : v < 0 ? y / -v : 1)));
    // Eine Spur gemeinsamer Farbe (Pflasterlicht bzw. Petrol), damit jede Welt zur Oberfläche passt
    const mix = range.amount + range.fade * (1 - t);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(((y + d[c] * k) * (1 - mix) + range.grade[c] * mix) * 255);
    out[i * 4 + 3] = 255;
  }
  return { w: p.w, h: p.h, data: out };
}

/** Mittlere Helligkeit (0–1) eines Ausschnitts, angegeben in Teilen der Breite und Höhe. */
export function brightness(p: Pixels, box: { x0: number; y0: number; x1: number; y1: number }): number {
  let sum = 0;
  let n = 0;
  for (let y = Math.floor(box.y0 * p.h); y < Math.min(p.h, Math.ceil(box.y1 * p.h)); y++)
    for (let x = Math.floor(box.x0 * p.w); x < Math.min(p.w, Math.ceil(box.x1 * p.w)); x++) {
      const i = (y * p.w + x) * 4;
      sum += luma(p.data[i], p.data[i + 1], p.data[i + 2]);
      n++;
    }
  return n ? sum / n / 255 : 0.5;
}

export const backdrop = (p: Pixels, dark: boolean): Pixels => tint(soften(p, Math.max(2, Math.round(p.w / 14))), dark);
