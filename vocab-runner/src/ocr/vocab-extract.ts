// Erkannte Textzeilen (mit Positionen) → Vokabelpaare.
//
// Vokabelseiten sind meist Tabellen: links das Wort (oft mit Lautschrift), rechts die Übersetzung, manchmal eine
// dritte Spalte mit Beispielen – oder zwei solche Listen nebeneinander. Andere schreiben „apple – Apfel“ in eine Zeile.
//   1. Zeilenstücke an großen Wortlücken trennen (Tesseract liefert ganze Zeilen über alle Spalten).
//   2. Stücke zu Tabellenzeilen gruppieren (gleiche Höhe).
//   3. Spalten an senkrechten Lücken finden, die durch fast alle Zeilen gehen.
//   4. Spalten einordnen: Lautschrift, Fremdsprache, Übersetzung (einfache Sprachmerkmale) → Spaltenpaare.
//   5. Zeilen ohne Wort setzen die Übersetzung darüber fort (Umbruch in der Zelle).
// Nichts wird erfunden: Jede Ausgabe stammt wörtlich aus der Erkennung; unsichere Stellen werden markiert.
import { cleanSide, isHeaderPair, splitLine } from '../vocab/parse';
import type { LangCode } from '../vocab/types';

export interface OcrWord {
  text: string;
  conf: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrLine {
  text: string;
  conf: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  words?: OcrWord[];
}

export interface ExtractOptions {
  source: LangCode;
  target: LangCode;
  /** Wort-Sicherheit (0–100), unter der ein Paar als unsicher gilt. */
  unsureBelow?: number;
}

export interface ExtractedPair {
  term: string;
  translation: string;
  unsure: boolean;
  /** Position im Bild (für die Reihenfolge und die Anzeige). */
  y: number;
  /** Bei zwei Listen nebeneinander: 0 = linke, 1 = rechte. */
  group: number;
}

export interface Extracted {
  pairs: ExtractedPair[];
  /** Erkannter Text, der keinem Paar zugeordnet werden konnte (Überschriften, Seitenzahlen …). */
  leftovers: string[];
  /** Anzahl erkannter Spalten (1 = „Wort – Übersetzung“ in einer Zeile). */
  columns: number;
  /** true: die Fremdsprache stand rechts. */
  swapped: boolean;
}

interface Seg {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h: number;
  cy: number;
  minConf: number;
}

interface Row {
  segs: Seg[];
  y0: number;
  y1: number;
  cy: number;
  h: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

// ------------------------------------------------------------------ 1. Stücke

function wordConf(w: OcrWord | undefined, fallback: number) {
  return w && Number.isFinite(w.conf) ? w.conf : fallback;
}

/** Trennzeichen, Nummern, Aufzählungszeichen: landen nicht im Paar, zählen also nicht für „unsicher“. */
const PUNCT_ONLY = /^[\p{P}\p{S}\d\s]+$/u;

/** Zeile an Wortlücken > gapK × Zeilenhöhe in Stücke teilen. */
export function segmentsOf(lines: OcrLine[], gapK = 0.9): Seg[] {
  const out: Seg[] = [];
  for (const l of lines) {
    const text = (l.text || '').trim();
    if (!text) continue;
    const h = Math.max(1, l.y1 - l.y0);
    const words = (l.words || []).filter((w) => w.text && w.text.trim() && w.x1 > w.x0);
    const make = (ws: OcrWord[] | null, t: string): Seg => {
      const x0 = ws ? Math.min(...ws.map((w) => w.x0)) : l.x0;
      const x1 = ws ? Math.max(...ws.map((w) => w.x1)) : l.x1;
      const scored = ws ? ws.filter((w) => !PUNCT_ONLY.test(w.text.trim())) : [];
      const minConf = scored.length ? Math.min(...scored.map((w) => wordConf(w, l.conf))) : ws && ws.length ? 100 : l.conf;
      return { text: t, x0, x1, y0: l.y0, y1: l.y1, h, cy: (l.y0 + l.y1) / 2, minConf: Number.isFinite(minConf) ? minConf : 100 };
    };
    // Wörter passen nicht zum Text (z. B. andere Anzahl): Zeile als Ganzes nehmen
    const joined = words.map((w) => w.text.trim()).join(' ');
    if (words.length < 2 || joined.replace(/\s+/g, '') !== text.replace(/\s+/g, '')) {
      out.push(make(words.length ? words : null, text));
      continue;
    }
    const sorted = words.slice().sort((a, b) => a.x0 - b.x0);
    let group: OcrWord[] = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].x0 - group[group.length - 1].x1;
      if (gap > gapK * h) {
        out.push(make(group, group.map((w) => w.text.trim()).join(' ')));
        group = [sorted[i]];
      } else group.push(sorted[i]);
    }
    out.push(make(group, group.map((w) => w.text.trim()).join(' ')));
  }
  return out;
}

/** Reine Nummerierung („3.“, „12)“, „•“) – gehört zu keiner Spalte. */
const NUMBER_ONLY = /^(?:\(?\d{1,3}[.)]?|[•·▪◦●○■□►▸*–—-])$/;

// ------------------------------------------------------------------ 2. Zeilen

export function rowsOf(segs: Seg[]): Row[] {
  const rows: Row[] = [];
  for (const s of segs.slice().sort((a, b) => a.cy - b.cy || a.x0 - b.x0)) {
    let best: Row | null = null;
    let bestOv = 0;
    for (const r of rows) {
      const ov = Math.min(r.y1, s.y1) - Math.max(r.y0, s.y0);
      const hmin = Math.min(r.y1 - r.y0, s.h);
      // Zeilen auf gleicher Höhe – aber nicht, wenn das Stück waagerecht mit einem Stück der Zeile kollidiert
      if (ov > 0.45 * hmin && Math.abs(r.cy - s.cy) < 0.65 * Math.max(r.h, s.h) && !r.segs.some((o) => o.x0 < s.x1 && s.x0 < o.x1)) {
        if (ov > bestOv) (best = r), (bestOv = ov);
      }
    }
    if (best) {
      best.segs.push(s);
      best.y0 = Math.min(best.y0, s.y0);
      best.y1 = Math.max(best.y1, s.y1);
      best.cy = (best.y0 + best.y1) / 2;
      best.h = Math.max(best.h, s.h);
    } else rows.push({ segs: [s], y0: s.y0, y1: s.y1, cy: s.cy, h: s.h });
  }
  for (const r of rows) r.segs.sort((a, b) => a.x0 - b.x0);
  return rows.sort((a, b) => a.cy - b.cy);
}

// ------------------------------------------------------------------ 3. Spalten

export interface Column {
  x0: number;
  x1: number;
}

/**
 * Senkrechte Lücken, durch die (fast) keine Zeile geht, teilen die Seite in Spalten.
 * Nur Zeilen mit mehreren Stücken zählen als Beleg – Überschriften über die ganze Breite stören so nicht.
 */
export function columnsOf(rows: Row[], medH: number): Column[] {
  const segs = rows.flatMap((r) => r.segs);
  if (!segs.length) return [];
  const minX = Math.min(...segs.map((s) => s.x0));
  const maxX = Math.max(...segs.map((s) => s.x1));
  const multi = rows.filter((r) => r.segs.length >= 2);
  if (multi.length < Math.max(2, rows.length * 0.25)) return [{ x0: minX, x1: maxX }];
  const bin = Math.max(1, medH / 4);
  const n = Math.max(1, Math.ceil((maxX - minX) / bin) + 1);
  const cover = new Float32Array(n);
  for (const r of rows) {
    // Zeilen mit nur einem breiten Stück (Überschrift, Satz) zählen halb
    const wgt = r.segs.length >= 2 ? 1 : 0.5;
    for (const s of r.segs) {
      const a = Math.floor((s.x0 - minX) / bin), b = Math.ceil((s.x1 - minX) / bin);
      for (let i = Math.max(0, a); i < Math.min(n, b); i++) cover[i] += wgt;
    }
  }
  const limit = Math.max(0.5, multi.length * 0.1);
  const minGap = Math.max(2, Math.round((0.9 * medH) / bin));
  const cols: Column[] = [];
  let start = 0;
  let i = 0;
  while (i < n) {
    if (cover[i] <= limit) {
      let j = i;
      while (j < n && cover[j] <= limit) j++;
      // Lücke in der Mitte (links und rechts belegt) und breit genug → Spaltengrenze
      if (i > 0 && j < n && j - i >= minGap) {
        cols.push({ x0: minX + start * bin, x1: minX + i * bin });
        start = j;
      }
      i = j;
    } else i++;
  }
  cols.push({ x0: minX + start * bin, x1: maxX });
  // Spalten ohne eigenes Stück fallen weg
  return cols.filter((c) => segs.some((s) => (s.x0 + s.x1) / 2 >= c.x0 && (s.x0 + s.x1) / 2 <= c.x1));
}

function columnIndex(cols: Column[], s: Seg): number {
  const cx = (s.x0 + s.x1) / 2;
  let best = 0, bestD = Infinity;
  cols.forEach((c, i) => {
    const d = cx < c.x0 ? c.x0 - cx : cx > c.x1 ? cx - c.x1 : 0;
    if (d < bestD) (bestD = d), (best = i);
  });
  return best;
}

// ------------------------------------------------------------------ 4. Sprachen

const IPA = /[ˈˌəæʃʒθðŋɪʊɔɑɜʌːɒɛ]/;
/** Sieht die Zelle wie Lautschrift aus? */
export function isPhonetic(t: string): boolean {
  const s = t.trim();
  if (!s) return false;
  if (/^\[.*\]$/.test(s) || /^\/.*\/$/.test(s)) return true;
  const ipa = [...s].filter((c) => IPA.test(c)).length;
  return ipa >= 2 || (ipa >= 1 && s.length <= 6);
}

type Marker = [RegExp, number];
const MARKERS: Partial<Record<LangCode, Marker[]>> = {
  de: [
    [/[äöüß]/i, 1.2],
    [/(^|\s)(der|die|das|den|dem|des|ein|eine|einen|einem|sich|etw\.?|jdn\.?|jdm\.?|jds\.?|und|nicht|von|mit)(\s|$)/i, 1],
    [/(ung|keit|heit|lich|isch|chen|schaft)(\s|$|,)/i, 0.7],
    [/sch|tz|ei|ie/i, 0.25],
  ],
  en: [
    [/(^|\s)(to|the|a|an|sb\.?|sth\.?|of|and|be|is|it|you|your|something|somebody)(\s|$)/i, 1],
    [/(ing|tion|ly|ness|ful|ous|ight)(\s|$|,)/i, 0.7],
    [/th|wh|ck|ee|oo|w/i, 0.3],
    [/'s|n't/i, 0.6],
  ],
  fr: [
    [/[éèêàçùâîôû]/i, 1],
    [/(^|\s)(le|la|les|l'|l’|un|une|des|du|de|et|qu|se|s')(\s|$)/i, 1],
    [/(eau|eux|oir|ette|ion|ment)(\s|$|,)/i, 0.6],
  ],
  es: [
    [/[ñ¿¡áíóú]/i, 1.1],
    [/(^|\s)(el|la|los|las|un|una|y|de|se)(\s|$)/i, 1],
    [/(ción|dad|mente|ado|ido)(\s|$|,)/i, 0.6],
  ],
  it: [
    [/(^|\s)(il|lo|la|gli|le|un|uno|una|e|di|che)(\s|$)/i, 1],
    [/(zione|mente|ggi|cci|gli)(\s|$|,)?/i, 0.6],
    [/[àèìòù]/i, 0.7],
  ],
  la: [
    [/(us|um|ae|is|or|ere|are|ire|que|orum|arum)(\s|$|,)/i, 0.8],
    [/(^|\s)-?(i|ae|is|us|orum)\s*[,.]?\s*(m|f|n)\.?(\s|$)/i, 1.2],
  ],
};

/** Wie sehr klingt eine Spalte nach Sprache `code`? (Treffer je Zelle, grob) */
export function languageScore(cells: string[], code: LangCode): number {
  const ms = MARKERS[code];
  if (!ms || !cells.length) return 0;
  let sum = 0;
  for (const c of cells) for (const [re, w] of ms) if (re.test(c)) sum += w;
  return sum / cells.length;
}

// ------------------------------------------------------------------ 5. Paare

interface Cell {
  text: string;
  minConf: number;
}

const cleanCell = (t: string) => cleanSide(t.replace(/\s*[•·]\s*$/, ''));

/** Kapitelangaben („Lektion 5“, „Unit 4“, „Leçon 3“) – Überschrift, keine Vokabel. */
const SECTION = /(?:^|\s)(?:lektion|unit|lesson|le[çc]on|lecci[óo]n|lezione|kapitel|chapter|chapitre|cap[íi]tulo|seite|page|teil|part|modul|module|thema|topic|step|[ée]tape)\s*\d+/i;

/** Kopfzeile, Formularfeld („Name: … Datum: …“) oder Überschrift statt Vokabel? */
export function notVocab(rawTerm: string, rawTranslation: string, term: string, translation: string): boolean {
  if (isHeaderPair(term, translation)) return true;
  if (/:\s*$/.test(rawTerm) && /:\s*$/.test(rawTranslation)) return true;
  return SECTION.test(term) || SECTION.test(translation);
}

export function extractVocab(lines: OcrLine[], o: ExtractOptions): Extracted {
  const unsureBelow = o.unsureBelow ?? 75;
  const segs = segmentsOf(lines).filter((x) => !NUMBER_ONLY.test(x.text.trim()));
  if (!segs.length) return { pairs: [], leftovers: [], columns: 0, swapped: false };
  const medH = median(segs.map((s) => s.h)) || 1;
  const rows = rowsOf(segs);
  const cols = columnsOf(rows, medH);

  // Zellen je Zeile und Spalte
  const grid: (Cell | null)[][] = rows.map((r) => {
    const cells: (Cell | null)[] = cols.map(() => null);
    for (const s of r.segs) {
      const ci = columnIndex(cols, s);
      const c = cells[ci];
      cells[ci] = c ? { text: `${c.text} ${s.text}`, minConf: Math.min(c.minConf, s.minConf) } : { text: s.text, minConf: s.minConf };
    }
    return cells;
  });

  const pairs: ExtractedPair[] = [];
  const leftovers: string[] = [];
  let swapped = false;

  if (cols.length <= 1) {
    rows.forEach((r) => {
      const text = r.segs.map((s) => s.text).join('  ');
      const minConf = Math.min(...r.segs.map((s) => s.minConf));
      let pair: [string, string] | null = null;
      if (r.segs.length >= 2) {
        // größte Lücke zwischen zwei Stücken = Grenze Wort | Übersetzung
        let at = 1, gap = -Infinity;
        for (let i = 1; i < r.segs.length; i++) {
          const g = r.segs[i].x0 - r.segs[i - 1].x1;
          if (g > gap) (gap = g), (at = i);
        }
        pair = [r.segs.slice(0, at).map((s) => s.text).join(' '), r.segs.slice(at).map((s) => s.text).join(' ')];
      }
      pair ??= splitLine(text, false) ?? splitLine(text, true);
      if (!pair) return void leftovers.push(text);
      const term = cleanCell(pair[0]), translation = cleanCell(pair[1]);
      if (!term || !translation || notVocab(pair[0], pair[1], term, translation)) return void leftovers.push(text);
      pairs.push({ term, translation, unsure: minConf < unsureBelow, y: r.cy, group: 0 });
    });
    return finish(pairs, leftovers, 1, false, o);
  }

  // Spalten einordnen
  const colCells = cols.map((_, ci) => grid.map((g) => g[ci]?.text ?? '').filter(Boolean));
  const phon = colCells.map((cells) => cells.length > 0 && cells.filter(isPhonetic).length / cells.length > 0.5);
  const kinds = colCells.map((cells, ci) => {
    if (phon[ci]) return 'P' as const;
    if (o.source === o.target) return 'U' as const;
    const s = languageScore(cells, o.source), t = languageScore(cells, o.target);
    if (s > t + 0.15) return 'S' as const;
    if (t > s + 0.15) return 'T' as const;
    return 'U' as const;
  });
  const usable = cols.map((_, i) => i).filter((i) => kinds[i] !== 'P');
  const pairCols: [number, number][] = [];
  const used = new Set<number>();
  // Fremdsprache links von der Übersetzung (häufigster Fall), sonst umgekehrt
  for (const i of usable) {
    if (used.has(i) || kinds[i] !== 'S') continue;
    const j = usable.find((k) => k > i && !used.has(k) && (kinds[k] === 'T' || kinds[k] === 'U'));
    if (j !== undefined) {
      pairCols.push([i, j]);
      used.add(i).add(j);
    }
  }
  if (!pairCols.length) {
    const ts = usable.filter((i) => kinds[i] === 'T');
    const ss = usable.filter((i) => kinds[i] !== 'T');
    if (ts.length && ss.length && ts[0] < ss[0]) {
      // Übersetzung steht links (z. B. „Deutsch | Englisch“)
      pairCols.push([ss[0], ts[0]]);
      swapped = true;
    } else if (usable.length >= 2) pairCols.push([usable[0], usable[1]]);
  }
  if (!pairCols.length) {
    for (const r of rows) leftovers.push(r.segs.map((s) => s.text).join(' '));
    return finish([], leftovers, cols.length, false, o);
  }
  for (const [a, b] of pairCols) if (a > b) swapped = true;

  pairCols.forEach(([sc, tc], group) => {
    let last: ExtractedPair | null = null;
    let lastRow = -10;
    let pending: { text: string; minConf: number; row: number } | null = null;
    const near = (ri: number, from: number) => ri - from === 1 && rows[ri].y0 - rows[from].y1 < 0.9 * medH;
    rows.forEach((r, ri) => {
      const s = grid[ri][sc], t = grid[ri][tc];
      if (s && isPhonetic(s.text) && !t) return;
      if (s && t) {
        const term = cleanCell(s.text), translation = cleanCell(t.text);
        if (pending) leftovers.push(pending.text);
        pending = null;
        if (!term || !translation) return;
        if (notVocab(s.text, t.text, term, translation)) return void leftovers.push(`${s.text} ${t.text}`);
        last = { term, translation, unsure: Math.min(s.minConf, t.minConf) < unsureBelow, y: r.cy, group };
        lastRow = ri;
        pairs.push(last);
      } else if (t) {
        const tr = cleanCell(t.text);
        if (!tr) return;
        if (pending && ri - pending.row <= 2) {
          // Wort stand eine Zeile höher (Zellen nicht auf gleicher Höhe)
          const term = cleanCell(pending.text);
          pending = null;
          if (!term) return;
          last = { term, translation: tr, unsure: true, y: r.cy, group };
          lastRow = ri;
          pairs.push(last);
        } else if (last && near(ri, lastRow)) {
          // Umbruch in der Übersetzungszelle
          last.translation = `${last.translation} ${tr}`.replace(/\s+/g, ' ');
          last.unsure ||= t.minConf < unsureBelow;
          lastRow = ri;
        } else leftovers.push(tr);
      } else if (s) {
        const term = cleanCell(s.text);
        if (!term) return;
        if (last && near(ri, lastRow) && /[,(/–-]$/.test(last.term)) {
          // Umbruch in der Wortzelle („to look forward,“ / „to sth.“)
          last.term = `${last.term} ${term}`;
          lastRow = ri;
        } else {
          if (pending) leftovers.push(pending.text);
          pending = { text: s.text, minConf: s.minConf, row: ri };
        }
      }
    });
    if (pending) leftovers.push((pending as { text: string }).text);
  });
  // Text in Spalten, die zu keinem Paar gehören (Beispielsätze, Lautschrift), zählt nicht als Rest
  return finish(pairs, leftovers, cols.length, swapped, o);
}

function finish(pairs: ExtractedPair[], leftovers: string[], columns: number, swapped: boolean, _o: ExtractOptions): Extracted {
  // Doppelte (gleiches Paar mehrfach erkannt) zusammenfassen
  const seen = new Set<string>();
  const out: ExtractedPair[] = [];
  for (const p of pairs.sort((a, b) => a.group - b.group || a.y - b.y)) {
    const k = `${p.term.toLowerCase()}\u0000${p.translation.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return { pairs: out, leftovers: leftovers.map((l) => l.trim()).filter(Boolean), columns, swapped };
}
