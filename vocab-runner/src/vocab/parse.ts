// Eingetippte oder eingefügte Vokabeln in Paare zerlegen.
//   apple – Apfel · house - Haus · word = Wort · to go: gehen · Tabelle/CSV (Tab, Semikolon) · „apple    Apfel“
import { tidy } from './text';

export interface ParsedPair {
  term: string;
  translation: string;
  /** false: Zeile ließ sich nicht eindeutig trennen (eine Seite fehlt). */
  ok: boolean;
  raw: string;
}

const NUMBERING = /^\s*(?:\(?\d{1,3}[.)]|[•·▪◦●○■□►▸*–—-])\s+/;
// Spaltenköpfe, nach Bedeutung gruppiert: „Englisch | Deutsch“ oder „Wort | Übersetzung“ ist eine Kopfzeile,
// „word – Wort“ (zweimal dieselbe Bedeutung) dagegen eine ganz normale Vokabel.
const HEADER_GROUPS: string[][] = [
  ['englisch', 'english', 'anglais', 'inglés', 'ingles', 'inglese'],
  ['deutsch', 'german', 'allemand', 'alemán', 'aleman', 'tedesco'],
  ['französisch', 'french', 'français', 'francais', 'francés', 'frances', 'francese'],
  ['spanisch', 'spanish', 'espagnol', 'español', 'espanol', 'spagnolo'],
  ['italienisch', 'italian', 'italien', 'italiano'],
  ['latein', 'latin', 'latín', 'latino'],
  ['wort', 'wörter', 'word', 'words', 'vokabel', 'vokabeln', 'term', 'terms', 'mot', 'palabra', 'parola'],
  ['übersetzung', 'translation', 'bedeutung', 'meaning', 'definition', 'traduction', 'traducción', 'traduzione'],
];
const HEADER_GROUP = new Map(HEADER_GROUPS.flatMap((g, i) => g.map((w) => [w, i] as [string, number])));

/** Lautschrift und Seitenverweise aus einem Eintrag entfernen. */
export function stripPhonetics(s: string): string {
  return s
    .replace(/\[[^\]]{1,40}\]/g, ' ')
    .replace(/(^|\s)\/[^/\s][^/]{0,38}\/(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanSide(s: string): string {
  let t = tidy(s.replace(NUMBERING, ''));
  t = stripPhonetics(t);
  // Reste an den Rändern: Trennzeichen, Aufzählungszeichen, Punkt- und Schreiblinien („apple ……… Apfel“, „Name: ____“)
  t = t.replace(/^(?:[\s:;=|,–—_…"“”„'‚‘-]|\.{2,})+|(?:[\s:;=|,–—_…"“”„'‚‘-]|\.{2,})+$/g, '').trim();
  return t;
}

type Splitter = (line: string) => [string, string] | null;

const at = (line: string, i: number, len: number): [string, string] => [line.slice(0, i), line.slice(i + len)];

const SPLITTERS: Splitter[] = [
  // Tabelle (Tab): erste zwei nicht leeren Zellen
  (l) => {
    if (!l.includes('\t')) return null;
    const cells = l.split('\t').map((c) => c.trim()).filter(Boolean);
    return cells.length >= 2 ? [cells[0], cells[1]] : null;
  },
  // Gedankenstrich mit oder ohne Leerzeichen
  (l) => {
    const m = /\s*[–—]\s*/.exec(l);
    return m && m.index > 0 ? at(l, m.index, m[0].length) : null;
  },
  // Bindestrich mit Leerraum auf mindestens einer Seite („apple - Apfel“, „apple -Apfel“)
  (l) => {
    const m = /\s+-+\s*|\s*-+\s+/.exec(l);
    return m && m.index > 0 ? at(l, m.index, m[0].length) : null;
  },
  // Punktlinie („apple ........ Apfel“)
  (l) => {
    const m = /\s*(?:\.{3,}|…+)\s*/.exec(l);
    return m && m.index > 0 ? at(l, m.index, m[0].length) : null;
  },
  (l) => {
    const m = /\s*(?:=>|->|→|⇒|=)\s*/.exec(l);
    return m && m.index > 0 ? at(l, m.index, m[0].length) : null;
  },
  (l) => {
    const m = /\s*\|\s*/.exec(l);
    return m && m.index > 0 ? at(l, m.index, m[0].length) : null;
  },
  (l) => {
    const m = /\s*;\s*/.exec(l);
    return m && m.index > 0 ? at(l, m.index, m[0].length) : null;
  },
  // Doppelpunkt („to go: gehen“), aber keine Uhrzeiten
  (l) => {
    const m = /(^|\D)(\s*:\s+|:(?!\d)\s*)/.exec(l);
    const from = m ? m.index + m[1].length : 0;
    return m && from > 0 ? at(l, from, m[2].length) : null;
  },
  // Spalten aus PDF/Tabellen: zwei oder mehr Leerzeichen
  (l) => {
    const m = / {2,}/.exec(l.trim());
    const t = l.trim();
    return m && m.index > 0 ? at(t, m.index, m[0].length) : null;
  },
  // genau ein Komma und auf beiden Seiten höchstens drei Wörter („apple, Apfel“)
  (l) => {
    const parts = l.split(',');
    if (parts.length !== 2) return null;
    const [a, b] = parts.map((p) => p.trim());
    const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
    return a && b && words(a) <= 3 && words(b) <= 3 ? [a, b] : null;
  },
  // genau zwei Wörter („apple Apfel“)
  (l) => {
    const w = l.trim().split(/\s+/);
    return w.length === 2 ? [w[0], w[1]] : null;
  },
];

/** Wie viele der Trenner am Ende „schwach“ sind (Komma, zwei Wörter) – bei erkannten Fotozeilen erst zuletzt probieren. */
const WEAK = 2;

/** Kopfzeile wie „Englisch | Deutsch“? */
export function isHeaderPair(a: string, b: string): boolean {
  const ga = HEADER_GROUP.get(a.trim().toLowerCase()), gb = HEADER_GROUP.get(b.trim().toLowerCase());
  return ga !== undefined && gb !== undefined && ga !== gb;
}

/**
 * Eine Zeile in Wort und Übersetzung teilen (null: kein Trenner gefunden).
 * @param weak  auch schwache Hinweise nutzen (genau ein Komma, genau zwei Wörter)
 */
export function splitLine(line: string, weak = true): [string, string] | null {
  const l = line.replace(NUMBERING, '');
  for (const s of weak ? SPLITTERS : SPLITTERS.slice(0, -WEAK)) {
    const r = s(l);
    if (!r) continue;
    const a = cleanSide(r[0]), b = cleanSide(r[1]);
    if (a && b) return [a, b];
  }
  return null;
}

/** Ganzer Text → Paare (leere Zeilen und Kopfzeilen wie „Englisch;Deutsch“ fallen weg). */
export function parseVocabText(text: string): ParsedPair[] {
  const out: ParsedPair[] = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const pair = splitLine(line);
    if (pair) {
      if (isHeaderPair(pair[0], pair[1])) continue;
      out.push({ term: pair[0], translation: pair[1], ok: true, raw });
    } else {
      const only = cleanSide(line);
      if (only) out.push({ term: only, translation: '', ok: false, raw });
    }
  }
  return out;
}
