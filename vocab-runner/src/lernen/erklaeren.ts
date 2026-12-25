// Erklärungen nach Fehlern. Alles stammt aus dem, was schon da ist: Merksatz der Aufgabe, Satz aus dem eigenen Material,
// andere Aufgaben desselben Themas, die eigene Vokabelliste, die Begriffsliste des Fachs. Gibt das nichts her, wird es so
// gesagt – ausgedacht wird nichts.
import { answerKey, fold } from '../vocab/text';
import { lang } from '../vocab/languages';
import type { AnswerRecord, VocabList } from '../vocab/types';
import { inGlossary, keyTerms, termOf, typos } from './begriffe';
import { stem, stems, words } from './inhalte';
import type { SubjectId, Task, TaskSource } from './typen';
import { valueOf } from './zahl';

/** Woraus sich eine Erklärung ableiten lässt. */
export interface Knowledge {
  subject: SubjectId;
  tasks: readonly Task[];
  list?: VocabList;
}

export interface Explanation {
  /** Warum die richtige Antwort stimmt. null: Das Material sagt dazu nichts. */
  why: string | null;
  /** Der Text wiederholt im Grunde nur die Lösung – mehr ist nicht vorhanden */
  thin: boolean;
  /** Fundstelle im eigenen Material */
  where?: string;
  /** Was es mit der gewählten Antwort auf sich hat */
  chosen: string | null;
  /** Merkhilfe oder Gegenüberstellung */
  hook: string | null;
  /** Dasselbe kürzer gesagt */
  simple: string | null;
  /** Wörter, die hervorgehoben werden */
  terms: string[];
  /** Was offen bleibt, als Satz für die Oberfläche */
  gap: string | null;
}

/** Steht als „gewählte Antwort“ bei Aussagen, die richtig waren, aber nicht angekreuzt wurden. Dafür gibt es nichts zu erklären. */
export const LEFT_OUT = 'nicht angekreuzt';

export type Asked = Pick<AnswerRecord, 'prompt' | 'correctAnswer' | 'chosen'> & Partial<AnswerRecord>;

export const knowledgeOf = (subject: SubjectId, sources: readonly TaskSource[], list?: VocabList): Knowledge => ({ subject, tasks: sources.flatMap((s) => s.tasks ?? []), ...(list ? { list } : {}) });

const quote = (s: string) => `„${s}“`;
const isQuestion = (s: string) => /\?$/.test(s.trim());
const sentence = (s: string) => (/[.!?…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

export function explain(asked: Asked, k: Knowledge): Explanation {
  const r = asked.chosen === LEFT_OUT ? { ...asked, chosen: '' } : asked;
  const why = reason(r);
  const thin = !!why && repeats(why, r);
  const chosen = r.chosen && r.chosen !== r.correctAnswer ? aboutChosen(r, k) : null;
  const hook = memory(r, k);
  const simple = why ? shorter(why, r, k) : null;
  return {
    why,
    thin,
    ...(r.where ? { where: r.where } : {}),
    chosen,
    hook,
    simple,
    terms: [...new Set([...keyTerms(r.correctAnswer, '', 4), ...keyTerms(r.prompt, '', 4)])],
    gap: gapOf(r, why, thin, chosen),
  };
}

/** Merksatz der Aufgabe, sonst der Satz im Material. Beides zusammen, wenn sie Verschiedenes sagen. */
function reason(r: Asked): string | null {
  const a = r.explain?.trim() ?? '';
  const b = r.source?.trim() ?? '';
  if (!a && !b) return null;
  if (!b || fold(a).includes(fold(b))) return sentence(a);
  if (!a || fold(b).includes(fold(a))) return sentence(b);
  return `${sentence(a)} ${sentence(b)}`;
}

/** Steht in der Begründung mehr als Frage und Antwort zusammen? */
function repeats(why: string, r: Asked): boolean {
  const known = stems(`${r.caption ?? ''} ${r.prompt} ${r.correctAnswer}`);
  const fresh = [...stems(why)].filter((s) => !known.has(s) && ![...known].some((x) => x.length > 3 && (x.includes(s) || s.includes(x))));
  return fresh.length === 0;
}

function gapOf(r: Asked, why: string | null, thin: boolean, chosen: string | null): string | null {
  if (!why) return r.subject === 'vokabeln' || (!r.subject && r.listId) ? 'Deine Liste enthält nur das Wortpaar, keine Erklärung dazu.' : 'Das Material enthält dazu keine ausreichende Erklärung.';
  if (thin) return 'Mehr als diese Aussage steht dazu nicht im Material.';
  if (r.chosen && r.chosen !== r.correctAnswer && !chosen) return `Warum ${quote(r.chosen)} nicht passt, geht aus dem Material nicht hervor.`;
  return null;
}

// ---------------------------------------------------------------- Die gewählte Antwort

function aboutChosen(r: Asked, k: Knowledge): string | null {
  if (k.list) return aboutWord(r, k.list);
  if (k.subject === 'mathe') return aboutNumber(r);
  const key = answerKey(r.chosen);
  const others = k.tasks.filter((t) => answerKey(t.answer) === key && t.prompt !== r.prompt);
  // Dieselbe Frageart zuerst: „Kraftwerk der Zelle“ sagt mehr über das Mitochondrium als eine Zahlenfrage
  const near = others.filter((t) => t.caption === r.caption && t.topic === r.topic);
  const best = near.length ? near : others.filter((t) => t.topic === r.topic);
  if (best.length > 1 && r.caption?.endsWith('…')) {
    const names = [...new Set(best.map((t) => t.prompt))].slice(0, 3);
    return `Zu ${quote(r.chosen)} gehören zum Beispiel ${listed(names)}.`;
  }
  const t = best[0] ?? others[0];
  if (t) {
    const term = termOf(t);
    if (term && answerKey(term.term) === key) return `${quote(r.chosen)} bedeutet etwas anderes: ${sentence(term.meaning)}`;
    if (term) return `Das ist die Erklärung zu ${quote(term.term)}.`;
    if (isQuestion(t.prompt)) return `${quote(r.chosen)} ist die Antwort auf eine andere Frage: ${t.prompt}`;
    return `${quote(r.chosen)} gehört zu ${quote(t.prompt)}.`;
  }
  const word = inGlossary(k.subject, r.chosen);
  if (word) return `${quote(word.term)} bedeutet etwas anderes: ${sentence(word.meaning)}`;
  // Eigenes Material: Satz, in dem die gewählte Antwort vorkommt
  const quoteOf = k.tasks.find((x) => x.source && x.source !== r.source && key.length > 3 && fold(x.source).includes(key));
  return quoteOf ? `Zu ${quote(r.chosen)} steht im Material: ${sentence(quoteOf.source!)}` : null;
}

function aboutWord(r: Asked, list: VocabList): string | null {
  const key = answerKey(r.chosen);
  const forward = r.asked !== 'translation';
  const e = list.entries.find((x) => answerKey(forward ? x.translation : x.term) === key);
  if (!e) return null;
  const name = list.sourceLang === 'other' ? 'in der Fremdsprache' : `auf ${lang(list.sourceLang).name}`;
  return forward ? `${quote(e.translation)} heißt ${name} ${quote(e.term)}.` : `${quote(e.term)} bedeutet ${quote(e.translation)}.`;
}

/** Rechnung: Wie weit lag das Ergebnis daneben? */
function aboutNumber(r: Asked): string | null {
  const a = valueOf(r.chosen);
  const b = valueOf(r.correctAnswer);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;
  if (r.chosen.includes('/') || r.correctAnswer.includes('/')) return `${r.chosen} ist ${a > b ? 'größer' : 'kleiner'} als das richtige Ergebnis.`;
  const diff = Math.round(Math.abs(a - b) * 1000) / 1000;
  return `Dein Ergebnis ist um ${diff.toLocaleString('de-DE', { maximumFractionDigits: 3 })} zu ${a > b ? 'groß' : 'klein'}.`;
}

const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`);

// ---------------------------------------------------------------- Merkhilfe

function memory(r: Asked, k: Knowledge): string | null {
  if (k.list) return wordHook(r, k.list);
  if (k.subject === 'mathe') return null;
  return hidden(r) ?? contrast(r, k);
}

/** Klingen beide Wörter ähnlich? Sonst die zwei verwechselten Paare nebeneinander. */
function wordHook(r: Asked, list: VocabList): string | null {
  const a = answerKey(r.prompt);
  const b = answerKey(r.correctAnswer);
  const long = Math.max(a.length, b.length);
  if (long >= 4 && !a.includes(' ') && !b.includes(' ') && typos(a, b, 3) <= Math.floor(long / 3)) return `${quote(r.prompt)} und ${quote(r.correctAnswer)} klingen ähnlich – das hilft beim Merken.`;
  const key = answerKey(r.chosen);
  const e = r.chosen ? list.entries.find((x) => answerKey(r.asked === 'translation' ? x.term : x.translation) === key) : null;
  if (!e || r.chosen === r.correctAnswer) return null;
  return r.asked === 'translation' ? `Nebeneinander: ${r.prompt} = ${r.correctAnswer}, ${e.translation} = ${e.term}.` : `Nebeneinander: ${r.prompt} = ${r.correctAnswer}, ${e.term} = ${e.translation}.`;
}

/** Steckt ein Wort der Frage in der Antwort? „Ordnungszahl“ – „geordnet“ */
function hidden(r: Asked): string | null {
  if (/\s/.test(r.correctAnswer.trim()) || r.correctAnswer.length < 7) return null;
  const answer = stem(r.correctAnswer);
  for (const w of words(`${r.prompt} ${r.explain ?? ''}`)) {
    const s = stem(w);
    if (s.length < 4 || !stems(w).size || s === answer || !answer.includes(s) || answer.length - s.length < 3) continue;
    return `Im Wort ${quote(r.correctAnswer)} steckt ${quote(w)} – danach kannst du dich richten.`;
  }
  return null;
}

/** Zwei verwechselte Begriffe mit ihren Umschreibungen nebeneinander */
function contrast(r: Asked, k: Knowledge): string | null {
  if (!r.chosen || r.chosen === r.correctAnswer) return null;
  const meaning = (name: string) => k.tasks.map(termOf).find((t) => t && answerKey(t.term) === answerKey(name))?.meaning ?? inGlossary(k.subject, name)?.meaning;
  const a = meaning(r.correctAnswer);
  const b = meaning(r.chosen);
  return a && b ? `Zum Unterscheiden: ${r.correctAnswer} – ${sentence(a)} ${r.chosen} – ${sentence(b)}` : null;
}

// ---------------------------------------------------------------- Kürzer gesagt

/** Der Kern der Begründung ohne Klammern und Nebensätze – nur, wenn er wirklich kürzer ist und die Antwort noch enthält. */
function shorter(why: string, r: Asked, k: Knowledge): string | null {
  if (k.subject === 'mathe') return null;
  const goal = [...stems(r.correctAnswer)];
  const fits = (s: string) => goal.length > 0 && goal.some((g) => stems(s).has(g));
  const plain = why.replace(/\s*\([^)]*\)/g, '');
  const parts = plain.split(/[.!?]\s+/).map((s) => s.trim()).filter(Boolean);
  for (const part of parts.filter(fits)) {
    const core = part.replace(/, (?:weil|da|während|obwohl|wobei|sodass|nachdem|bevor|der|die|das|den|dem) .*$/, '').replace(/ [–-] .*$/, '');
    const s = sentence(core);
    if (fits(core) && core.split(' ').length >= 3 && s.length <= why.length * 0.75) return s;
  }
  const g = inGlossary(k.subject, r.correctAnswer);
  return g && !fold(why).includes(fold(g.meaning)) ? `${g.term}: ${sentence(g.meaning)}` : null;
}
