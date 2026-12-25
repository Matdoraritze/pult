// Zuletzt Gelerntes: offene Prüfungen zuerst, dann die Themen, die zuletzt dran waren. Für die Startseite.
import { recentRate, type TopicStats } from './stand';
import type { SubjectId } from './typen';

export interface Recent {
  id: string;
  name: string;
  sub: string;
  subject: SubjectId;
  last: number;
  /** Anteil der letzten Antworten, die richtig waren; null, solange es zu wenige sind */
  rate: number | null;
}

/** „heute“, „gestern“, „vor 3 Tagen“, sonst das Datum */
export function whenText(at: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const n = day(now) - day(at);
  if (n <= 0) return 'heute';
  if (n === 1) return 'gestern';
  if (n < 7) return `vor ${n} Tagen`;
  return new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
}

/** Themen nach dem Tag der letzten Antwort. Gelöschte Listen und Materialien fallen weg. */
export function recentTopics(
  topics: Readonly<Record<string, TopicStats>>,
  nameOf: (id: string) => { name: string; sub: string; subject: SubjectId } | null,
  max = 3,
): Recent[] {
  const out: Recent[] = [];
  const known = Object.entries(topics)
    .filter(([, t]) => t.last > 0)
    .sort((a, b) => b[1].last - a[1].last);
  for (const [id, t] of known) {
    const n = nameOf(id);
    if (!n) continue;
    // Mehrere Abschnitte desselben Materials stehen nur einmal da
    if (out.some((o) => o.subject === n.subject && (o.name === n.name || (id.startsWith('mat.') && o.sub === n.sub)))) continue;
    out.push({ id, ...n, last: t.last, rate: t.seen >= 4 ? recentRate(t) : null });
    if (out.length === max) break;
  }
  return out;
}

/** Begrüßung nach der Uhrzeit */
export function greeting(hour: number): string {
  if (hour < 5) return 'Noch wach?';
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Hallo';
  return 'Guten Abend';
}
