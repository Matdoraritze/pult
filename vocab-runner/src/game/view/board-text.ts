// Schriftsatz für die Antworttafeln: möglichst große Schrift auf wenig Breite (eine Spur ist nur 2,5 m breit).
// Lange Einzelwörter werden an einer Silbengrenze getrennt („Heraus-forderung“), sonst wird an Leerzeichen
// umbrochen; wenn es hilft, wird die Schrift etwas schmaler gesetzt (wie bei Anzeigetafeln am Bahnsteig).
// Die Fragekarte trennt nach denselben Regeln (cardText).
// Rein rechnerisch (Messfunktion wird übergeben) – dadurch ohne Browser testbar.
import { hyphenPoint } from './silben';

export interface BoardLayout {
  lines: string[];
  /** Schriftgröße (Einheit der Messfunktion, z. B. Canvas-Pixel). */
  size: number;
  /** Waagerechte Stauchung, 1 = normal. */
  sx: number;
}

export type Measure = (text: string, size: number) => number;

interface Split {
  lines: [string, string];
  /** Mitten im Wort getrennt (Stelle im Text), sonst 0. */
  hyphen: number;
}

/**
 * Lange Antworten auf drei oder vier Zeilen: Wörter so verteilt, dass die längste Zeile möglichst kurz ist.
 * Getrennt wird hier nur an Leerzeichen, Binde- und Schrägstrichen.
 */
function blocks(measure: Measure, t: string, rows: number): string[] | null {
  const parts = t.split(/(?: |([^ ]*?[-/])(?=[^ ]))/).filter(Boolean);
  const words: { text: string; glue: string }[] = [];
  let rest = t;
  for (const w of parts) {
    const at = rest.indexOf(w);
    words.push({ text: w, glue: at > 0 ? ' ' : '' });
    rest = rest.slice(at + w.length);
  }
  const n = words.length;
  if (n < rows) return null;
  const line = (a: number, b: number) => words.slice(a, b).reduce((s, w, i) => s + (i ? w.glue : '') + w.text, '');
  const width = new Map<number, number>();
  const wide = (a: number, b: number) => {
    const k = a * 100 + b;
    let v = width.get(k);
    if (v === undefined) width.set(k, (v = measure(line(a, b), 100)));
    return v;
  };
  let best: { cut: number[]; w: number } | null = null;
  const go = (from: number, left: number, cut: number[], w: number) => {
    if (best && w >= best.w) return;
    if (left === 1) {
      const all = Math.max(w, wide(from, n));
      if (!best || all < best.w) best = { cut: [...cut, n], w: all };
      return;
    }
    for (let i = from + 1; i <= n - left + 1; i++) go(i, left - 1, [...cut, i], Math.max(w, wide(from, i)));
  };
  go(0, rows, [], 0);
  if (!best) return null;
  let a = 0;
  return (best as { cut: number[] }).cut.map((b) => {
    const s = line(a, b);
    a = b;
    return s;
  });
}

/** Alle Möglichkeiten für zwei Zeilen: an Leerzeichen, nach Binde- und Schrägstrichen, in langen Wörtern an einer Silbe. */
function splits(t: string, lang?: string): Split[] {
  const out: Split[] = [];
  for (let i = 1; i < t.length - 1; i++) {
    if (t[i] === ' ') out.push({ lines: [t.slice(0, i), t.slice(i + 1)], hyphen: 0 });
    else if ('-/'.includes(t[i]) && t[i - 1] !== ' ' && t[i + 1] !== ' ') out.push({ lines: [t.slice(0, i + 1), t.slice(i + 1)], hyphen: 0 });
  }
  let at = 0;
  for (const word of t.split(' ')) {
    const h = /[-/]/.test(word) ? -1 : hyphenPoint(word, lang);
    if (h > 0) out.push({ lines: [`${t.slice(0, at + h)}-`, t.slice(at + h)], hyphen: at + h });
    at += word.length + 1;
  }
  return out;
}

export interface LayoutOptions {
  /** Höchste Schriftgröße (kurze Wörter sollen nicht riesig werden). */
  maxSize: number;
  /** Stärkste erlaubte Stauchung (z. B. 0.8). */
  minSx: number;
  /** Zeilenabstand als Vielfaches der Schriftgröße (bei zwei Zeilen). */
  lineHeight: number;
  /** Sprache des Textes (für die Worttrennung). */
  lang?: string;
}

const DEFAULTS: LayoutOptions = { maxSize: Infinity, minSx: 0.8, lineHeight: 1.02 };

/** Größte Schrift, mit der der Text auf die Fläche maxW × maxH passt (eine oder zwei Zeilen, lange Antworten bis vier). */
export function layoutBoardText(measure: Measure, text: string, maxW: number, maxH: number, o: Partial<LayoutOptions> = {}): BoardLayout {
  const opt = { ...DEFAULTS, ...o };
  const t = text.trim().replace(/\s+/g, ' ');
  const candidates: { lines: string[]; hyphen: number }[] = [{ lines: [t], hyphen: 0 }, ...splits(t, opt.lang)];
  // ab hier lohnen sich mehr als zwei Zeilen (kurze Antworten bleiben ruhig in einer oder zwei stehen)
  if (t.length > 18) {
    for (const rows of [3, 4]) {
      const lines = blocks(measure, t, rows);
      if (lines) candidates.push({ lines, hyphen: 0 });
    }
  }
  // Formeln und Rechnungen gehören in eine Zeile, solange sie nicht zu lang sind
  const whole = t.length < 16 && /[=·+]/.test(t) ? 0.6 : 1;
  let best: BoardLayout | null = null;
  let bestScore = -1;
  for (const { lines, hyphen } of candidates) {
    const unit = Math.max(...lines.map((l) => measure(l, 100))) / 100;
    if (!(unit > 0)) continue;
    const byHeight = lines.length === 1 ? maxH * 0.8 : maxH / (lines.length * opt.lineHeight);
    const byWidth = maxW / (unit * opt.minSx);
    const size = Math.min(opt.maxSize, byHeight, byWidth);
    const sx = Math.min(1, maxW / (unit * size));
    // Schmaler gesetzte Schrift und zwei Zeilen lesen sich etwas schlechter als eine normale Zeile. Mehrere Wörter
    // bleiben ganz, solange sie dadurch nicht viel kleiner werden
    const score = size * (1 - 0.5 * (1 - sx)) * (lines.length === 1 ? 1.12 : hyphen && t.includes(' ') ? 0.7 : lines.length > 2 ? 0.96 : whole);
    if (score > bestScore) {
      bestScore = score;
      best = { lines, size, sx };
    }
  }
  return best ?? { lines: [t], size: 1, sx: 1 };
}

/** Breiter als so viele Schriftgrößen passt eine Zeile nicht gut lesbar in ein Drittel der Fragekarte (Handy hochkant). */
const CARD_LINE = 7.5;

export interface CardText {
  /** Text mit unsichtbaren Umbruchstellen (weiche Trennstriche, nach Schrägstrichen). */
  text: string;
  /** Breite in einer Zeile als Vielfaches der Schriftgröße. */
  one: number;
  /** Breite der längeren Zeile, auf zwei Zeilen verteilt. */
  two: number;
}

/** Antwort für die Fragekarte: Den Umbruch macht der Browser, die Schriftgröße folgt aus den beiden Breiten (styles.css). */
export function cardText(measure: Measure, text: string, lang?: string): CardText {
  const t = text.trim().replace(/\s+/g, ' ');
  const em = (s: string) => measure(s, 100) / 100;
  const all = splits(t, lang);
  const best = (list: Split[]) => Math.min(em(t), ...list.map(({ lines: [a, b] }) => Math.max(em(a), em(b))));
  const whole = best(all.filter((c) => !c.hyphen));
  // Wörter nur trennen, wenn Leerzeichen, Binde- und Schrägstriche nicht reichen
  const soft = whole > CARD_LINE ? all.filter((c) => c.hyphen).map((c) => c.hyphen) : [];
  const parts = [0, ...soft].map((from, i, a) => t.slice(from, a[i + 1]));
  return { text: parts.join('\u00ad').replace(/\/(?=\S)/g, '/\u200b'), one: em(t), two: soft.length ? best(all) : whole };
}
