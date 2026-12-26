// Verblassende Wörter: Was lange nicht geübt wurde, vergilbt in der Liste. Je sicherer ein Wort sitzt, desto später.
// Nur Anzeige: Lernstand und Auswahl der Fragen bleiben davon unberührt.
import type { VocabEntry, WordStats } from './types';

const DAY = 86_400_000;
/** So viele Tage bleibt ein Wort frisch, je nach Lernfach 0–5 */
export const FRESH_DAYS = [3, 4, 7, 14, 21, 35] as const;
/** Danach dauert es noch dreimal so lange, bis es ganz verblichen ist */
const SPAN = 3;

/** 0 = frisch, 1 = ganz verblichen. Nie gefragte Wörter sind neu, nicht verblasst. */
export function fading(st: WordStats | undefined, now: number): number {
  if (!st || !st.seen || !st.lastSeen) return 0;
  const fresh = FRESH_DAYS[Math.max(0, Math.min(5, st.box))];
  return Math.max(0, Math.min(1, ((now - st.lastSeen) / DAY - fresh) / (fresh * SPAN)));
}

/** Alle verblassten Wörter, das blasseste zuerst */
export const faded = (entries: readonly VocabEntry[], now: number): VocabEntry[] =>
  entries
    .map((e) => ({ e, k: fading(e.stats, now) }))
    .filter((x) => x.k > 0)
    .sort((a, b) => b.k - a.k)
    .map((x) => x.e);

/** „vor 23 Tagen“, „vor 5 Monaten“ – seit der letzten Übung */
export function agoText(at: number, now: number): string {
  const n = Math.floor((now - at) / DAY);
  if (n < 1) return 'heute';
  if (n === 1) return 'gestern';
  if (n < 60) return `vor ${n} Tagen`;
  const m = Math.round(n / 30.4);
  if (m < 24) return `vor ${m} Monaten`;
  return `vor ${Math.floor(n / 365)} Jahren`;
}
