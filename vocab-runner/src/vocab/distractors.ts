// Falsche Antwortmöglichkeiten aus dem eigenen Vokabelbestand – möglichst glaubwürdig:
// ähnliche Länge, gleicher Anfangsbuchstabe, gleiche Wortart-Merkmale (Artikel, „to …“, großgeschriebene Nomen),
// früher verwechselte Antworten zuerst. Nie eine zweite richtige Antwort (gleiche Bedeutung oder gleiches Wort).
import { answerKey, fold } from './text';
import type { VocabEntry } from './types';

export type Asked = 'term' | 'translation';

const ART_GROUPS: [RegExp, string][] = [
  [/^(der|die|das|den|dem|des)\s/i, 'de-def'],
  [/^(ein|eine|einen|einem|einer)\s/i, 'de-indef'],
  [/^(sich)\s/i, 'de-refl'],
  [/^to\s/i, 'en-verb'],
  [/^(the|a|an)\s/i, 'en-art'],
  [/^(le|la|les|l'|l’|un|une)\s?/i, 'fr-art'],
  [/^(el|la|los|las|un|una)\s/i, 'es-art'],
  [/^(il|lo|gli|uno|una)\s/i, 'it-art'],
];

function features(s: string) {
  const t = s.trim();
  const art = ART_GROUPS.find(([re]) => re.test(t))?.[1] ?? '';
  const words = t.split(/\s+/).filter(Boolean).length;
  const core = t.replace(/^(der|die|das|ein|eine|sich|to|the|a|an|le|la|les|un|une|el|los|las|il|lo|gli)\s+/i, '');
  const capital = /^\p{Lu}/u.test(core);
  const f = fold(core);
  return { art, words, capital, first: f.slice(0, 1), first2: f.slice(0, 2), last2: f.slice(-2), len: t.length };
}

export function similarity(a: string, b: string): number {
  const fa = features(a), fb = features(b);
  let s = 0;
  s -= Math.abs(fa.len - fb.len) / Math.max(fa.len, fb.len, 1);
  if (fa.first && fa.first === fb.first) s += 0.6;
  if (fa.first2 && fa.first2 === fb.first2) s += 0.3;
  if (fa.art && fa.art === fb.art) s += 0.5;
  else if (fa.art !== fb.art) s -= 0.25;
  if (fa.capital === fb.capital) s += 0.35;
  if ((fa.words > 1) === (fb.words > 1)) s += 0.3;
  if (fa.last2 && fa.last2 === fb.last2) s += 0.25;
  return s;
}

export interface Options {
  /** Die drei Antworten in zufälliger Reihenfolge (links, Mitte, rechts). */
  answers: string[];
  correctIndex: number;
}

/**
 * Zwei Ablenker + richtige Antwort, gemischt.
 * @param rng  Zufallszahl 0…1 (für reproduzierbare Tests austauschbar)
 */
export function buildOptions(entry: VocabEntry, pool: VocabEntry[], asked: Asked, rng: () => number = Math.random): Options | null {
  const answerOf = (e: VocabEntry) => (asked === 'term' ? e.translation : e.term);
  const promptOf = (e: VocabEntry) => (asked === 'term' ? e.term : e.translation);
  const correct = answerOf(entry).trim();
  const promptKey = answerKey(promptOf(entry));
  // Alle Bedeutungen desselben Worts (gleicher Prompt, mehrere Einträge) gelten als richtig → keine Ablenker
  const correctKeys = new Set([answerKey(correct)]);
  for (const e of pool) if (answerKey(promptOf(e)) === promptKey) correctKeys.add(answerKey(answerOf(e)));

  const seen = new Set<string>();
  const cands: { text: string; score: number }[] = [];
  const confusions = new Set((entry.stats?.confusions ?? []).map(answerKey));
  for (const e of pool) {
    if (e.id === entry.id) continue;
    const text = answerOf(e).trim();
    const key = answerKey(text);
    if (!key || correctKeys.has(key) || seen.has(key)) continue;
    // Wort, dessen Prompt gleich der richtigen Antwort ist (Paar in beide Richtungen eingetragen) → überspringen
    if (answerKey(promptOf(e)) === promptKey) continue;
    seen.add(key);
    let score = similarity(correct, text) + rng() * 0.45;
    if (confusions.has(key)) score += 1.2;
    cands.push({ text, score });
  }
  if (cands.length < 2) return null;
  cands.sort((a, b) => b.score - a.score);
  // aus den besten sechs zwei auswählen, die besseren wahrscheinlicher
  const top = cands.slice(0, Math.min(6, cands.length));
  const picked: string[] = [];
  while (picked.length < 2 && top.length) {
    const weights = top.map((_, i) => 1 / (i + 1.2));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let idx = 0;
    for (; idx < top.length - 1; idx++) {
      r -= weights[idx];
      if (r <= 0) break;
    }
    picked.push(top[idx].text);
    top.splice(idx, 1);
  }
  const answers = [correct, ...picked];
  // mischen (Fisher-Yates)
  for (let i = answers.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [answers[i], answers[j]] = [answers[j], answers[i]];
  }
  return { answers, correctIndex: answers.indexOf(correct) };
}
