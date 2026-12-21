// Schriftsatz für die Antworttafeln: möglichst große Schrift auf wenig Breite (eine Spur ist nur 2,5 m breit).
// Lange Einzelwörter werden an einer Silbengrenze getrennt („Heraus-forderung“), sonst wird an Leerzeichen
// umbrochen; wenn es hilft, wird die Schrift etwas schmaler gesetzt (wie bei Anzeigetafeln am Bahnsteig).
// Rein rechnerisch (Messfunktion wird übergeben) – dadurch ohne Browser testbar.

export interface BoardLayout {
  lines: string[];
  /** Schriftgröße (Einheit der Messfunktion, z. B. Canvas-Pixel). */
  size: number;
  /** Waagerechte Stauchung, 1 = normal. */
  sx: number;
}

export type Measure = (text: string, size: number) => number;

const VOWEL = /[aeiouyäöüàáâãåæèéêëìíîïòóôõøœùúûýÿāēīōūąęįųаеёиоуыэюяіїє]/i;
const LETTER = /\p{L}/u;
/** Buchstabenpaare, die nicht getrennt werden. */
const KEEP = new Set(['ch', 'ck', 'ph', 'th', 'sh', 'qu', 'gh', 'rh']);

const isVowel = (c: string) => VOWEL.test(c);
const isCons = (c: string) => LETTER.test(c) && !isVowel(c);

/**
 * Trennstelle eines langen Wortes nahe der Mitte (Index, vor dem getrennt wird) – oder −1.
 * Regeln (vereinfacht, für Deutsch/Englisch/romanische Sprachen brauchbar): zwischen zwei Konsonanten
 * (Wör-ter, Schmet-terling), sonst vor einem einzelnen Konsonanten zwischen Vokalen (Fa-milie);
 * „ch“, „ck“, „sch“ usw. bleiben zusammen; beide Teile behalten mindestens drei Buchstaben und einen Vokal.
 */
export function hyphenPoint(word: string): number {
  const w = word.toLowerCase();
  const n = w.length;
  if (n < 8) return -1;
  let best = -1;
  let bestScore = Infinity;
  for (let i = 3; i <= n - 3; i++) {
    const a = w[i - 1];
    const b = w[i];
    if (!LETTER.test(a) || !LETTER.test(b)) continue;
    const left = w.slice(0, i);
    const right = w.slice(i);
    if (!VOWEL.test(left) || !VOWEL.test(right)) continue;
    let ok = false;
    let bonus = 0;
    if (isCons(a) && isCons(b)) {
      // nicht in „ch“, „ck“ … und nicht „s|ch“
      ok = !KEEP.has(a + b) && !(a === 's' && w.slice(i, i + 2) === 'ch');
      // „Wör-ter“, aber nicht „Wört-er“: nach einem Konsonantenpaar folgt ein Vokal oder ein weiterer Konsonant
      bonus = 0;
    } else if (isVowel(a) && isCons(b)) {
      // V|CV, V|chV, V|schV
      const c = w.slice(i).startsWith('sch') ? w[i + 3] : w.slice(i).startsWith('ch') || w.slice(i).startsWith('ck') ? w[i + 2] : w[i + 1];
      ok = !!c && isVowel(c);
      bonus = 0.6;
    }
    if (!ok) continue;
    const score = Math.abs(i - n / 2) + bonus;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** Ausgewogene Aufteilung eines Textes mit Leerzeichen auf zwei Zeilen. */
function splitWords(text: string, measure: Measure): [string, string] | null {
  const words = text.split(' ').filter(Boolean);
  if (words.length < 2) return null;
  let best: [string, string] | null = null;
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(measure(a, 100), measure(b, 100));
    if (w < bestW) {
      bestW = w;
      best = [a, b];
    }
  }
  return best;
}

export interface LayoutOptions {
  /** Höchste Schriftgröße (kurze Wörter sollen nicht riesig werden). */
  maxSize: number;
  /** Stärkste erlaubte Stauchung (z. B. 0.8). */
  minSx: number;
  /** Zeilenabstand als Vielfaches der Schriftgröße (bei zwei Zeilen). */
  lineHeight: number;
}

const DEFAULTS: LayoutOptions = { maxSize: Infinity, minSx: 0.8, lineHeight: 1.02 };

/** Größte Schrift, mit der der Text auf die Fläche maxW × maxH passt (eine oder zwei Zeilen). */
export function layoutBoardText(measure: Measure, text: string, maxW: number, maxH: number, o: Partial<LayoutOptions> = {}): BoardLayout {
  const opt = { ...DEFAULTS, ...o };
  const t = text.trim().replace(/\s+/g, ' ');
  const candidates: string[][] = [[t]];
  const words = splitWords(t, measure);
  if (words) candidates.push(words);
  if (!t.includes(' ')) {
    const dash = t.indexOf('-');
    if (dash >= 2 && dash <= t.length - 3) candidates.push([t.slice(0, dash + 1), t.slice(dash + 1)]);
    else {
      const h = hyphenPoint(t);
      if (h > 0) candidates.push([`${t.slice(0, h)}-`, t.slice(h)]);
    }
  }
  let best: BoardLayout | null = null;
  let bestScore = -1;
  for (const lines of candidates) {
    const unit = Math.max(...lines.map((l) => measure(l, 100))) / 100;
    if (!(unit > 0)) continue;
    const byHeight = lines.length === 1 ? maxH * 0.8 : maxH / (lines.length * opt.lineHeight);
    const byWidth = maxW / (unit * opt.minSx);
    const size = Math.min(opt.maxSize, byHeight, byWidth);
    const sx = Math.min(1, maxW / (unit * size));
    // schmaler gesetzte Schrift und zwei Zeilen lesen sich etwas schlechter als eine normale Zeile
    const score = size * (1 - 0.5 * (1 - sx)) * (lines.length === 1 ? 1.12 : 1);
    if (score > bestScore) {
      bestScore = score;
      best = { lines, size, sx };
    }
  }
  return best ?? { lines: [t], size: 1, sx: 1 };
}
