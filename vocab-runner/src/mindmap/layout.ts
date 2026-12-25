// Anordnung einer Mindmap: Hauptbegriff in der Mitte, Äste links und rechts, Unterpunkte nach außen gestapelt.
// Rein rechnerisch: dieselben Zeilen, Maße und Linien benutzen Bildschirm, Vorschaubild und Export.
import { colorOf, rootOf, type Lines, type MapNode, type MindMap } from './mindmap';

export interface TextStyle {
  size: number;
  weight: number;
  line: number;
  titel?: boolean;
}
export interface NodeStyle {
  text: TextStyle;
  note: TextStyle;
  /** größte Breite des Textes */
  max: number;
  padX: number;
  padY: number;
  noteLines: number;
}
export const STYLES: readonly NodeStyle[] = [
  { text: { size: 24, weight: 720, line: 29, titel: true }, note: { size: 14, weight: 450, line: 19 }, max: 240, padX: 28, padY: 20, noteLines: 3 },
  { text: { size: 18, weight: 660, line: 23, titel: true }, note: { size: 13, weight: 450, line: 17 }, max: 210, padX: 18, padY: 11, noteLines: 3 },
  { text: { size: 15, weight: 600, line: 19 }, note: { size: 13, weight: 450, line: 17 }, max: 210, padX: 14, padY: 9, noteLines: 4 },
];
export const styleOf = (depth: number) => STYLES[Math.min(depth, STYLES.length - 1)];

/** Textbreite messen. Ohne Browser (Tests): grobe Schätzung je Zeichen */
export type Measure = (text: string, style: TextStyle) => number;
export const guess: Measure = (t, s) => [...t].reduce((n, c) => n + (/[iljtfr.,:;'!| ]/.test(c) ? 0.32 : /[mwMW]/.test(c) ? 0.88 : /\p{Lu}/u.test(c) ? 0.68 : 0.56), 0) * s.size;

/** Umbrechen; Wörter, die allein zu breit sind, werden geteilt. Mehr als `lines` Zeilen enden mit „…“. */
export function wrap(text: string, max: number, style: TextStyle, measure: Measure, lines = 99): string[] {
  const out: string[] = [];
  for (const part of text.split('\n')) {
    let cur = '';
    for (let word of part.split(/\s+/).filter(Boolean)) {
      if (cur && measure(`${cur} ${word}`, style) <= max) {
        cur += ` ${word}`;
        continue;
      }
      if (cur) out.push(cur);
      while (measure(word, style) > max && word.length > 4) {
        // zu breites Wort: am Bindestrich oder an der letzten passenden Stelle trennen
        let n = word.length - 1;
        while (n > 3 && measure(`${word.slice(0, n)}-`, style) > max) n--;
        const dash = word.lastIndexOf('-', n);
        const at = dash > 2 ? dash + 1 : n;
        out.push(dash > 2 ? word.slice(0, at) : `${word.slice(0, at)}-`);
        word = word.slice(at);
      }
      cur = word;
    }
    if (cur) out.push(cur);
  }
  if (out.length <= lines) return out;
  const last = out[lines - 1].replace(/[\s.,;:–-]+$/, '');
  return [...out.slice(0, lines - 1), `${last} …`];
}

export interface Box {
  node: MapNode;
  depth: number;
  /** Mitte */
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  note: string[];
  /** Richtung, in die Unterpunkte wachsen (Hauptbegriff: 0) */
  side: -1 | 0 | 1;
  color: number;
  /** Zahl der eingeklappten Knoten */
  hidden: number;
}
export interface Edge {
  from: string;
  to: string;
  color: number;
  width: number;
}
/** Start, zwei Stützpunkte, Ende */
type Curve = [number, number, number, number, number, number, number, number];
export interface Layout {
  boxes: Map<string, Box>;
  edges: Edge[];
  /** Rahmen um alles */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const GAP_X = [64, 42, 34];
const GAP_Y = [22, 9, 7];
/** Hauptäste stehen weiter auseinander, wenn sie selbst Unterpunkte tragen */
const BRANCH_GAP = 14;

export function layout(m: Pick<MindMap, 'nodes' | 'lines'>, measure: Measure = guess): Layout {
  const boxes = new Map<string, Box>();
  const kids = new Map<string, MapNode[]>();
  for (const n of m.nodes) if (n.parent) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n]);

  const size = (n: MapNode, depth: number) => {
    const s = styleOf(depth);
    const lines = wrap(n.text, s.max, s.text, measure);
    const note = n.note ? wrap(n.note, s.max + 10, s.note, measure, s.noteLines) : [];
    const w = Math.max(...lines.map((l) => measure(l, s.text)), ...note.map((l) => measure(l, s.note)), 26);
    return { lines, note, w: Math.ceil(w) + 2 * s.padX, h: lines.length * s.text.line + (note.length ? note.length * s.note.line + 3 : 0) + 2 * s.padY };
  };
  const count = (id: string): number => (kids.get(id) ?? []).reduce((n, c) => n + 1 + count(c.id), 0);
  /** Unterpunkte, die sich einreihen (von Hand gesetzte nehmen keinen Platz weg) */
  const row = (n: MapNode, side?: -1 | 1) => (n.folded ? [] : (kids.get(n.id) ?? []).filter((c) => !c.at && (side === undefined || (c.side ?? 1) === side)));

  const heights = new Map<string, number>();
  const gap = (depth: number) => GAP_Y[Math.min(depth, GAP_Y.length - 1)];
  const stack = (list: MapNode[], depth: number) => list.reduce((sum, c, i) => sum + tall(c, depth + 1) + (i ? gap(depth) + extra(list[i - 1], c, depth) : 0), 0);
  const extra = (a: MapNode, b: MapNode, depth: number) => (depth === 0 && (row(a).length || row(b).length) ? BRANCH_GAP : 0);
  function tall(n: MapNode, depth: number): number {
    const known = heights.get(n.id);
    if (known !== undefined) return known;
    const h = Math.max(size(n, depth).h, stack(row(n), depth));
    heights.set(n.id, h);
    return h;
  }

  const put = (n: MapNode, depth: number, x: number, y: number, side: -1 | 0 | 1) => {
    const s = size(n, depth);
    const box: Box = { node: n, depth, x, y, ...s, side, color: colorOf(m, n.id), hidden: n.folded ? count(n.id) : 0 };
    boxes.set(n.id, box);
    if (n.folded) return;
    const place = (list: MapNode[], dir: -1 | 1) => {
      let top = y - stack(list, depth) / 2;
      list.forEach((c, i) => {
        if (i) top += gap(depth) + extra(list[i - 1], c, depth);
        const h = tall(c, depth + 1);
        put(c, depth + 1, x + dir * (s.w / 2 + GAP_X[Math.min(depth, 2)] + size(c, depth + 1).w / 2), top + h / 2, dir);
        top += h;
      });
    };
    if (side === 0) {
      place(row(n, 1), 1);
      place(row(n, -1), -1);
    } else place(row(n), side);
    for (const c of kids.get(n.id) ?? []) if (c.at) put(c, depth + 1, x + c.at.x, y + c.at.y, c.at.x < 0 ? -1 : 1);
  };
  put(rootOf(m), 0, 0, 0, 0);

  const edges: Edge[] = [];
  for (const b of boxes.values()) {
    const a = b.node.parent && boxes.get(b.node.parent);
    if (a) edges.push({ from: a.node.id, to: b.node.id, color: b.color, width: b.depth === 1 ? 4.5 : b.depth === 2 ? 2.5 : 1.8 });
  }
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const b of boxes.values()) {
    x0 = Math.min(x0, b.x - b.w / 2);
    x1 = Math.max(x1, b.x + b.w / 2);
    y0 = Math.min(y0, b.y - b.h / 2);
    y1 = Math.max(y1, b.y + b.h / 2);
  }
  return { boxes, edges, x0, y0, x1, y1 };
}

/** Linie vom Rand des einen zum Rand des anderen Kastens; je nach Lage seitlich oder senkrecht */
function curve(a: Box, b: Box, lines: Lines): Curve {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) > (a.w + b.w) / 2 + 6 || Math.abs(dy) < (a.h + b.h) / 2) {
    const s = dx < 0 ? -1 : 1;
    // Beim Hauptbegriff beginnt die Linie weiter innen: Die Äste wachsen aus ihm heraus
    const x1 = a.x + s * (a.w / 2 - (a.depth === 0 ? 10 : 0));
    const x2 = b.x - s * (b.w / 2);
    const mid = lines === 'gerade' ? (x2 - x1) / 3 : (x2 - x1) * 0.55;
    const flat = lines === 'gerade' ? dy / 3 : 0;
    return [x1, a.y, x1 + mid, a.y + flat, x2 - mid, b.y - flat, x2, b.y];
  }
  const s = dy < 0 ? -1 : 1;
  const y1 = a.y + s * (a.h / 2);
  const y2 = b.y - s * (b.h / 2);
  const mid = lines === 'gerade' ? (y2 - y1) / 3 : (y2 - y1) * 0.55;
  const flat = lines === 'gerade' ? dx / 3 : 0;
  return [a.x, y1, a.x + flat, y1 + mid, b.x - flat, y2 - mid, b.x, y2];
}

/** Linie zwischen zwei Kästen als SVG-Pfad */
export function linkPath(a: Box, b: Box, lines: Lines): string {
  const [x1, y1, cx1, cy1, cx2, cy2, x2, y2] = curve(a, b, lines).map((v) => Math.round(v * 10) / 10);
  if (lines === 'gerade') return `M${x1} ${y1}L${x2} ${y2}`;
  if (lines === 'ecke') return y1 === cy1 ? `M${x1} ${y1}H${(x1 + x2) / 2}V${y2}H${x2}` : `M${x1} ${y1}V${(y1 + y2) / 2}H${x2}V${y2}`;
  return `M${x1} ${y1}C${cx1} ${cy1} ${cx2} ${cy2} ${x2} ${y2}`;
}

/** Nachbar in einer Richtung (Pfeiltasten) */
export function neighbour(l: Layout, id: string, dir: 'left' | 'right' | 'up' | 'down'): string | null {
  const from = l.boxes.get(id);
  if (!from) return null;
  let best: string | null = null;
  let score = Infinity;
  for (const [key, b] of l.boxes) {
    if (key === id) continue;
    const dx = b.x - from.x;
    const dy = b.y - from.y;
    const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    const across = Math.abs(dir === 'left' || dir === 'right' ? dy : dx);
    if (along < 6 || across > along * 2.5 + 60) continue;
    // Verwandte gehen vor
    const kin = b.node.parent === id || from.node.parent === key || (b.node.parent && b.node.parent === from.node.parent) ? 0.45 : 1;
    const s = (along + across * 1.6) * kin;
    if (s < score) [best, score] = [key, s];
  }
  return best;
}

