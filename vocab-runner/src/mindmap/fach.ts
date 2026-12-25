// Fach vorschlagen: Welche eingebauten Themen benutzen dieselben Wörter? Jahreszahlen sprechen für Geschichte. Nur ein
// Vorschlag – gewählt wird in der Vorschau.
import type { Deck } from '../karten/karten';
import { stem, words } from '../lernen/inhalte';
import type { SubjectId } from '../lernen/typen';

const nouns = (text: string) => new Set((text.match(/\p{Lu}[\p{L}-]{3,}/gu) ?? []).flatMap((w) => words(w)).map(stem));

export function guessSubject(text: string, decks: readonly Pick<Deck, 'kind' | 'subject' | 'cards'>[]): SubjectId | null {
  const mine = nouns(text);
  if (mine.size < 4) return null;
  const known = new Map<SubjectId, Set<string>>();
  for (const d of decks) {
    if (d.kind !== 'thema') continue;
    const set = known.get(d.subject) ?? new Set<string>();
    for (const c of d.cards) for (const w of nouns(`${c.front} ${c.back} ${c.note ?? ''}`)) set.add(w);
    known.set(d.subject, set);
  }
  // Wörter, die in mehreren Fächern vorkommen, entscheiden nichts
  const count = new Map<string, number>();
  for (const set of known.values()) for (const w of set) count.set(w, (count.get(w) ?? 0) + 1);
  const score = [...known].map(([id, set]) => [id, [...mine].filter((w) => set.has(w)).reduce((n, w) => n + 1 / count.get(w)!, 0) / mine.size] as const).sort((a, b) => b[1] - a[1]);
  const years = new Set(text.match(/\b1[0-9]\d\d\b/g)).size;
  if (years >= 3 && years / mine.size > 0.02 && (score[0]?.[1] ?? 0) < 0.3) return 'geschichte';
  return score[0] && score[0][1] > 0.08 && score[0][1] > (score[1]?.[1] ?? 0) * 1.25 ? score[0][0] : years ? 'geschichte' : null;
}
