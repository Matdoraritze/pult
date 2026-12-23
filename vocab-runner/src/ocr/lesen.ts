// Zeilen mit Positionen → Fließtext in Lesereihenfolge.
// Schulbuchseiten haben oft zwei Spalten, Überschriften über die ganze Breite und Kästen am Rand. Spalten werden an
// durchgehenden senkrechten Lücken erkannt; Zeilen, die über die Lücke reichen, teilen die Seite in Abschnitte.

export interface Piece {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const median = (xs: number[]) => (xs.length ? xs.slice().sort((a, b) => a - b)[xs.length >> 1] : 0);
const mid = (p: Piece) => (p.y0 + p.y1) / 2;

export function readingOrder(all: readonly Piece[]): string {
  const pieces = all.filter((p) => p.text.trim() && p.x1 > p.x0 && p.y1 > p.y0);
  if (!pieces.length) return '';
  const h = median(pieces.map((p) => p.y1 - p.y0));
  return block(pieces, h, 0)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function block(ps: Piece[], h: number, depth: number): string[] {
  const gap = depth < 4 ? gutter(ps, h) : null;
  if (!gap) return rows(ps, h);
  const [g0, g1] = gap;
  const across = ps.filter((p) => p.x0 < g0 && p.x1 > g1).sort((a, b) => mid(a) - mid(b));
  const rest = ps.filter((p) => !across.includes(p));
  const out: string[] = [];
  const section = (from: number, to: number) => {
    const part = rest.filter((p) => mid(p) >= from && mid(p) < to);
    const left = part.filter((p) => (p.x0 + p.x1) / 2 < (g0 + g1) / 2);
    const right = part.filter((p) => !left.includes(p));
    // ohne Leerzeile dazwischen: Ein Satz darf unten links beginnen und oben rechts weitergehen
    // Was unter beiden Spalten abgesetzt für sich steht (Titel eines Kastens), gehört zum breiten Teil darunter
    const tail = to < Infinity ? [...below(left, right, h), ...below(right, left, h)] : [];
    const main = (side: Piece[]) => side.filter((p) => !tail.includes(p));
    if (left.length) out.push(...block(main(left), h, depth + 1));
    if (right.length) out.push(...block(main(right), h, depth + 1));
    if (tail.length) out.push('', ...rows(tail, h));
  };
  let y = -Infinity;
  for (let i = 0; i < across.length; ) {
    // aufeinanderfolgende breite Zeilen gehören zusammen
    let j = i + 1;
    while (j < across.length && !rest.some((p) => mid(p) > mid(across[j - 1]) && mid(p) < mid(across[j]))) j++;
    section(y, mid(across[i]));
    out.push('', ...rows(across.slice(i, j), h), '');
    y = mid(across[j - 1]);
    i = j;
  }
  section(y, Infinity);
  return out;
}

/** Zeilen einer Spalte, die mit Abstand unter ihrem Fließtext und unter der anderen Spalte stehen */
function below(side: Piece[], other: Piece[], h: number): Piece[] {
  if (side.length < 4 || !other.length) return [];
  const sorted = side.slice().sort((a, b) => mid(a) - mid(b));
  const floor = Math.max(...other.map((p) => p.y1));
  for (let i = sorted.length - 1; i > 0 && i >= sorted.length - 3; i--) {
    if (sorted[i].y0 < floor) return [];
    if (sorted[i].y0 - sorted[i - 1].y1 > h * 0.9) return sorted.slice(i);
  }
  return [];
}

/** Senkrechte Lücke zwischen zwei Textspalten (nicht zwischen Tabellenspalten: Dort gehören die Zeilen zusammen). */
function gutter(ps: Piece[], h: number): [number, number] | null {
  if (ps.length < 6) return null;
  const x0 = Math.min(...ps.map((p) => p.x0)), x1 = Math.max(...ps.map((p) => p.x1));
  const w = x1 - x0;
  if (w < h * 16) return null;
  const N = 240;
  const cover = new Array<number>(N).fill(0);
  for (const p of ps) for (let b = Math.max(0, Math.floor(((p.x0 - x0) / w) * N)); b < Math.min(N, Math.ceil(((p.x1 - x0) / w) * N)); b++) cover[b]++;
  const few = Math.max(2, ps.length * 0.14);
  let best: [number, number] | null = null;
  for (let b = Math.floor(N * 0.18); b < N * 0.82; b++) {
    if (cover[b] > few) continue;
    let e = b;
    while (e < N && cover[e] <= few) e++;
    const from = x0 + (b / N) * w, to = x0 + (e / N) * w;
    if (e < N && to - from >= h * 0.7 && (!best || to - from > best[1] - best[0]) && twoColumns(ps, from, to)) best = [from, to];
    b = e;
  }
  return best;
}

function twoColumns(ps: Piece[], g0: number, g1: number): boolean {
  const m = (g0 + g1) / 2;
  const sides = [ps.filter((p) => p.x1 <= m), ps.filter((p) => p.x0 >= m)];
  if (sides.some((s) => s.length < 3)) return false;
  const ext = sides.map((s) => [Math.min(...s.map((p) => p.y0)), Math.max(...s.map((p) => p.y1))]);
  const both = Math.min(ext[0][1], ext[1][1]) - Math.max(ext[0][0], ext[1][0]);
  if (both < 0.4 * Math.min(ext[0][1] - ext[0][0], ext[1][1] - ext[1][0])) return false;
  // Fließtext füllt seine Spalte; Jahreszahlen oder Stichwörter links einer Erklärung tun das nicht
  return sides.every((s) => {
    const width = Math.max(...s.map((p) => p.x1)) - Math.min(...s.map((p) => p.x0));
    return median(s.map((p) => p.x1 - p.x0)) >= 0.55 * width && median(s.map((p) => p.text.length)) >= 14;
  });
}

/** Ein Abschnitt ohne Spalten: Stücke gleicher Höhe zu Zeilen verbinden, Absätze an größeren Abständen trennen. */
function rows(ps: Piece[], h: number): string[] {
  const list: { ps: Piece[]; y0: number; y1: number }[] = [];
  for (const p of ps.slice().sort((a, b) => mid(a) - mid(b))) {
    const r = list[list.length - 1];
    const over = r ? Math.min(r.y1, p.y1) - Math.max(r.y0, p.y0) : 0;
    if (r && over > 0.5 * Math.min(r.y1 - r.y0, p.y1 - p.y0)) {
      r.ps.push(p);
      r.y0 = Math.min(r.y0, p.y0);
      r.y1 = Math.max(r.y1, p.y1);
    } else list.push({ ps: [p], y0: p.y0, y1: p.y1 });
  }
  const step = median(list.slice(1).map((r, i) => r.y0 - list[i].y0).filter((d) => d > 0));
  const out: string[] = [];
  list.forEach((r, i) => {
    const before = list[i - 1];
    if (before) {
      const big = (x: typeof r) => median(x.ps.map((p) => p.y1 - p.y0)) > h * 1.35;
      if (r.y0 - before.y0 > step + h * 0.6 || big(r) !== big(before)) out.push('');
    }
    out.push(r.ps.sort((a, b) => a.x0 - b.x0).map((p) => p.text.trim()).join(' '));
  });
  return out;
}
