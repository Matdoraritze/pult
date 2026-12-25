// Fachbegriffe und Schlüsselwörter: Aus Aufgaben, eigenem Material und der Begriffsliste eines Fachs werden Paare aus
// Begriff und Erklärung. Außerdem erkennt dieser Teil, welche erwarteten Wörter in einer frei formulierten Antwort
// vorkommen. Verglichen werden Wortstämme – ob eine Antwort inhaltlich stimmt, kann das nicht beurteilen.
import { fold as foldText } from '../vocab/text';
import { stem, stems, words } from './inhalte';
import type { SubjectId, Task } from './typen';
import { termPool } from './vorrat';

export interface Term {
  term: string;
  /** Umschreibung, wie sie in den Aufgaben oder im Material steht */
  meaning: string;
}

/** Aufgaben, die zu einer Umschreibung den Begriff suchen */
const NAMES_TERM = /(?:gemeint|passt)\?$/;
const PREFIX = /^Welcher Begriff ist gemeint\?\s*/;
/** „Was ist die Industrialisierung?“, „Wer war Friedrich Ebert?“, „Was bedeutet „Inflation“?“ */
const ASKS_TERM = [/^Was (?:bedeutet|bezeichnet|heißt) „(.+)“\?$/, /^Was versteht man unter (?:(?:dem|der|den|einem|einer) )?(.+)\?$/, /^(?:Was|Wer) (?:ist|war|sind|waren) (?:(?:der|die|das|ein|eine) )?(.+)\?$/];

/** Steckt in der Aufgabe ein Begriff mit seiner Erklärung? */
export function termOf(t: Pick<Task, 'caption' | 'prompt' | 'answer' | 'form'>): Term | null {
  if (t.form === 'begriff') return { term: t.answer, meaning: t.prompt.replace(PREFIX, '') };
  if (t.form === 'erklaerung') {
    for (const re of ASKS_TERM) {
      const m = re.exec(t.prompt.trim());
      if (m) return { term: m[1], meaning: t.answer };
    }
    return null;
  }
  if (t.form) return null;
  return NAMES_TERM.test(t.caption) && !t.prompt.endsWith('?') ? { term: t.answer, meaning: t.prompt } : null;
}

/** Begriffsliste des Fachs: Begriff → Kurzerklärung */
export function glossary(subject: SubjectId): Term[] {
  return termPool(subject).map(({ term, text }) => ({ term, meaning: text }));
}

/** Gleich für alle Beugungen eines Ausdrucks („Dritter Stand“, „den Dritten Stand“) und jede Wortfolge */
export const stemKey = (s: string) => [...stems(s.replace(/\([^)]*\)/g, ' '))].sort().join(' ');

const same = (a: string, b: string) => foldText(a) === foldText(b);
export const inGlossary = (subject: SubjectId, word: string): Term | null => glossary(subject).find((g) => same(g.term, word)) ?? null;

// ---------------------------------------------------------------- Schlüsselwörter

/** Allerweltswörter, die als Schlüsselbegriff nichts aussagen */
const DULL = new Set(['Beispiel', 'Teil', 'Teile', 'Art', 'Arten', 'Form', 'Zahl', 'Name', 'Mensch', 'Menschen', 'Jahr', 'Jahre', 'Tag', 'Dinge', 'Sache', 'Stelle', 'Seite', 'Weise', 'Ende', 'Anfang', 'Hilfe', 'Reihe', 'Dazu', 'Dabei', 'Daraus', 'Darum', 'Hier', 'Sie', 'Es', 'Er', 'Ihr', 'Ihre', 'Auch', 'Ohne', 'Rund', 'Etwa', 'Fast', 'Erste', 'Ersten', 'Zweite', 'Zweiten', 'Merke', 'Übergang']);

/**
 * Wichtige Wörter einer Musterantwort: Hauptwörter, Zahlen und Formeln, der Reihe nach. Reichen sie nicht, kommen
 * bedeutungstragende Eigenschafts- und Tätigkeitswörter dazu.
 * @param without  Text der Frage: Was dort schon steht, wird nicht verlangt
 */
export function keyTerms(model: string, without = '', max = 6): string[] {
  const skip = stems(without);
  const out: string[] = [];
  const seen = new Set<string>();
  const take = (w: string) => {
    const s = stem(w);
    if (out.length >= max || seen.has(s) || skip.has(s) || DULL.has(w) || !stems(w).size) return;
    seen.add(s);
    out.push(w);
  };
  const parts = model.split(/[.!?:;]\s+/);
  const nouns: string[] = [];
  const others: string[] = [];
  for (const part of parts) {
    words(part).forEach((w, i) => {
      const noun = /^\p{Lu}[\p{L}-]{2,}$/u.test(w) && (i > 0 || isNounStart(w));
      if (noun || /\d{3}/.test(w) || (/\d/.test(w) && /\p{L}/u.test(w)) || /^\p{Lu}{2,}$/u.test(w)) nouns.push(w);
      else if (/\d/.test(w)) return;
      else if (w.length >= 5) others.push(w);
    });
  }
  nouns.forEach(take);
  if (out.length < 2) others.forEach(take);
  return out;
}

/** Am Satzanfang ist alles großgeschrieben: nur typische Hauptwort-Endungen zählen */
const isNounStart = (w: string) => /(?:ung|heit|keit|schaft|tion|ismus|ment|tät|nis|tum|ie|ik|ur|er|zeit|stoff|zahl|form)$/.test(w) && w.length > 5;

/** Zahl der Tippfehler zwischen zwei Wörtern (vertauschte Nachbarn zählen einmal), höchstens max + 1 */
export function typos(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = prev;
    prev = row;
  }
  return Math.min(max + 1, prev[b.length]);
}

export interface Match {
  found: string[];
  missing: string[];
}

/** Welche erwarteten Begriffe stehen in der Antwort? Auch in Zusammensetzungen („Wassermoleküle“) und mit Tippfehler. */
export function matchTerms(text: string, expected: readonly string[]): Match {
  const said: string[] = words(text);
  const saidStems = said.map(stem);
  const has = (term: string) =>
    words(term).every((w) => {
      const s = stem(w);
      if (/^\d/.test(s)) return said.includes(w);
      return saidStems.some((x) => x === s || (s.length >= 4 && x.length > s.length && x.includes(s)) || (s.length >= 6 && typos(x, s, 1) <= 1));
    });
  const found = expected.filter(has);
  return { found, missing: expected.filter((t) => !found.includes(t)) };
}

/** Text in Stücke teilen, damit die Oberfläche die Schlüsselwörter hervorheben kann. */
export function highlight(text: string, terms: readonly string[]): { text: string; on: boolean }[] {
  const want = new Set(terms.flatMap((t) => words(t).map(stem)));
  if (!want.size) return [{ text, on: false }];
  const out: { text: string; on: boolean }[] = [];
  const add = (s: string, on: boolean) => {
    const last = out[out.length - 1];
    if (!s) return;
    if (last && last.on === on) last.text += s;
    else out.push({ text: s, on });
  };
  let at = 0;
  for (const m of text.matchAll(/[\p{L}\d]+(?:[-.,][\p{L}\d]+)*/gu)) {
    add(text.slice(at, m.index), false);
    add(m[0], want.has(stem(m[0])));
    at = m.index! + m[0].length;
  }
  add(text.slice(at), false);
  return out;
}
