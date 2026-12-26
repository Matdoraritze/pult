// Textstelle: Wo im eigenen Material steht der Satz, auf den sich eine Frage stützt?
// Gesucht wird im gespeicherten Text der Seiten. Trennstriche, Zeilenumbrüche und Aufzählungszeichen stören dabei nicht.
// Ist der Satz nicht wiederzufinden (Text geändert, Seite entfernt), wird das gesagt und nichts geraten.
import { parseMaterialTopic, type Card, type Material, type Page } from './material';

/** Was von einer beantworteten Frage bekannt ist */
export interface Origin {
  entryId?: string;
  topic?: string;
  source?: string;
  explain?: string;
}

export interface Passage {
  material: Material;
  page: Page;
  /** Anfang und Ende im Text der Seite; null: Der Satz steht so nicht mehr da */
  range: [number, number] | null;
  /** false: nur die Stelle, die am besten passt */
  exact: boolean;
}

/** Weniger als so viele Zeichen sagen nichts über die Stelle aus */
const SHORT = 8;
/** So viel vom gesuchten Satz muss an der besten Stelle vorkommen */
const ENOUGH = 0.6;

/** Kennungen von Aufgaben aus eigenem Material: „m:<material>:<frage>“, bei offenen Fragen mit Vorsatz */
const idOf = (o: Origin) => {
  const m = /(?:^|:)m:([^:]+):([^:]+)/.exec(o.entryId ?? '');
  const material = m?.[1] ?? parseMaterialTopic(o.topic ?? '')?.id;
  return material ? { material, card: m?.[2] } : null;
};

/** Nur Buchstaben und Ziffern, klein geschrieben – dazu, wo jedes Zeichen im Original steht */
function letters(text: string): { key: string; at: number[] } {
  const at: number[] = [];
  let key = '';
  for (const m of text.matchAll(/[\p{L}\p{N}]/gu)) {
    const c = m[0].toLowerCase();
    key += c;
    for (let i = 0; i < c.length; i++) at.push(m.index!);
  }
  return { key, at };
}

/** Ende des Satzzeichens gleich hinter der Fundstelle mitnehmen */
const closing = (text: string, end: number) => end + (/^[.!?…:;)“”"»]*/.exec(text.slice(end, end + 4))?.[0].length ?? 0);

function find(text: string, quote: string): { range: [number, number]; exact: boolean; score: number } | null {
  const want = letters(quote);
  if (want.key.length < SHORT) return null;
  const { key, at } = letters(text);
  const i = key.indexOf(want.key);
  if (i >= 0) return { range: [at[i], closing(text, at[i + want.key.length - 1] + 1)], exact: true, score: 1 };
  // Nicht wörtlich da (Tabelle, ersetztes Fürwort): der Satz oder die Zeile mit den meisten gemeinsamen Wörtern
  const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 3 || /\d/.test(w)));
  const need = words(quote);
  if (need.size < 2) return null;
  let best: { range: [number, number]; exact: boolean; score: number } | null = null;
  for (const m of text.matchAll(/[^\n.!?…]+(?:[.!?…]+|\n|$)/g)) {
    const have = words(m[0]);
    let n = 0;
    for (const w of need) if (have.has(w)) n++;
    const score = n / need.size;
    if (score < ENOUGH || score <= (best?.score ?? 0)) continue;
    const from = m.index! + (m[0].length - m[0].trimStart().length);
    best = { range: [from, m.index! + m[0].trimEnd().length], exact: false, score };
  }
  return best;
}

const quotesOf = (o: Origin, c: Card | undefined) => [...new Set([o.source, c?.source, o.explain].map((q) => q?.trim() ?? ''))].filter((q) => letters(q).key.length >= SHORT);

/** Lohnt sich der Knopf? Es gibt das Material noch, es hat Text, und die Frage stammt aus einem Satz darin. */
export function hasPassage(o: Origin, materialOf: (id: string) => Material | null): boolean {
  const id = idOf(o);
  const m = id && materialOf(id.material);
  if (!m || !m.pages.some((p) => p.text.trim())) return false;
  return !!o.source || !!m.cards.find((c) => c.id === id.card)?.source;
}

export function passageOf(o: Origin, materialOf: (id: string) => Material | null): Passage | null {
  const id = idOf(o);
  const m = id && materialOf(id.material);
  if (!m) return null;
  const pages = m.pages.filter((p) => p.text.trim());
  if (!pages.length) return null;
  const card = m.cards.find((c) => c.id === id.card);
  const own = card?.page === undefined ? undefined : m.pages[card.page];
  // Die gemerkte Seite zuerst: Derselbe Satz kann in einer Zusammenfassung noch einmal stehen
  const order = own && pages.includes(own) ? [own, ...pages.filter((p) => p !== own)] : pages;
  let near: Passage & { score: number } = { material: m, page: order[0], range: null, exact: false, score: 0 };
  for (const q of quotesOf(o, card))
    for (const page of order) {
      const hit = find(page.text, q);
      if (hit?.exact) return { material: m, page, range: hit.range, exact: true };
      if (hit && hit.score > near.score) near = { material: m, page, ...hit };
    }
  const { score: _, ...found } = near;
  return found;
}
