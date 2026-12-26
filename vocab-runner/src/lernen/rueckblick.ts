// Wochenrückblick: eine Kalenderwoche (Montag bis Sonntag) aus den gespeicherten Tagesbilanzen, Runden, Prüfungen,
// Trophäen, gelernten Fehlern und Reisen. Es wird nur gezählt, was wirklich mit Datum gespeichert ist.
import type { PassStamp } from '../reise/reise';
import { ACHIEVEMENTS } from '../vocab/achievements';
import { MAX_RUNS, isRunnerTest, type Profile } from '../vocab/types';
import type { Mistake } from './fehler';
import { CARDS_PER_DAY, dayKey } from './stand';
import { subject } from './faecher';

export interface WeekDay {
  /** Mittag des Tages, Ortszeit */
  at: number;
  correct: number;
  wrong: number;
  cards: number;
  /** liegt noch vor uns */
  ahead: boolean;
}

export type HighlightKind = 'fehler' | 'note' | 'reise' | 'trophaee' | 'runde' | 'tag' | 'mehr' | 'karten';
export interface Highlight {
  kind: HighlightKind;
  title: string;
  text: string;
}

export interface Week {
  /** Montag 0 Uhr und der Montag danach */
  from: number;
  to: number;
  days: WeekDay[];
  correct: number;
  wrong: number;
  runs: number;
  cards: number;
  learnDays: number;
  highlights: Highlight[];
}

export interface WeekSources {
  profile: Pick<Profile, 'days' | 'runs' | 'exams' | 'achievements'>;
  mistakes: readonly Mistake[];
  stamps: readonly PassStamp[];
}

/** Auf der Karte ist Platz für so viele Höhepunkte */
export const MAX_HIGHLIGHTS = 3;

/** Montag 0 Uhr der Woche, `back` Wochen zurück. Mit Kalendertagen gerechnet: Bei der Zeitumstellung ist ein Tag 23 oder 25 Stunden lang. */
export function mondayOf(now: number, back = 0): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - back * 7);
  return d.getTime();
}

const plus = (at: number, days: number, hour = 0) => {
  const d = new Date(at);
  d.setDate(d.getDate() + days);
  d.setHours(hour);
  return d.getTime();
};
const sum = <T>(l: readonly T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0);
const n = (x: number, one: string, many: string) => `${x.toLocaleString('de-DE')} ${x === 1 ? one : many}`;

export function weekOf(src: WeekSources, now: number, back = 0): Week {
  const from = mondayOf(now, back);
  const to = plus(from, 7);
  const by = new Map(src.profile.days.map((d) => [d.day, d]));
  const daysFrom = (start: number) =>
    Array.from({ length: 7 }, (_, i): WeekDay & { runs: number } => {
      const at = plus(start, i, 12);
      const d = by.get(dayKey(at));
      return { at, correct: d?.correct ?? 0, wrong: d?.wrong ?? 0, cards: d?.cards ?? 0, runs: d?.runs ?? 0, ahead: plus(start, i) > now };
    });
  const list = daysFrom(from);
  const week: Week = {
    from,
    to,
    days: list.map(({ runs: _, ...d }) => d),
    correct: sum(list, (d) => d.correct),
    wrong: sum(list, (d) => d.wrong),
    runs: sum(list, (d) => d.runs),
    cards: sum(list, (d) => d.cards),
    learnDays: list.filter((d) => d.correct + d.wrong > 0 || d.cards >= CARDS_PER_DAY).length,
    highlights: [],
  };
  week.highlights = highlights(src, week, sum(daysFrom(plus(from, -7)), (d) => d.correct), back === 0).slice(0, MAX_HIGHLIGHTS);
  return week;
}

/** Das Schönste zuerst: gelernte Fehler und Prüfungen vor Rekorden, Zahlen ohne Anlass zuletzt */
function highlights(src: WeekSources, w: Week, before: number, running: boolean): Highlight[] {
  const inWeek = (at: number | undefined) => !!at && at >= w.from && at < w.to;
  const out: Highlight[] = [];

  const fixed = src.mistakes.filter((m) => inWeek(m.done)).length;
  if (fixed) out.push({ kind: 'fehler', title: fixed === 1 ? 'Ein alter Fehler sitzt jetzt' : `${fixed} alte Fehler sitzen jetzt`, text: 'An drei verschiedenen Tagen richtig beantwortet' });

  const exam = src.profile.exams.filter((e) => inWeek(e.at)).sort((a, b) => a.grade - b.grade || b.correct / b.total - a.correct / a.total)[0];
  if (exam && exam.grade <= 3) out.push({ kind: 'note', title: `Note ${exam.grade} ${isRunnerTest(exam) ? 'im Test' : 'in der Prüfung'}`, text: `${exam.title} · ${exam.correct} von ${exam.total} richtig` });

  const goal = src.stamps.filter((s) => inWeek(s.at)).at(-1);
  if (goal) out.push({ kind: 'reise', title: `Angekommen in ${goal.name}`, text: goal.topic ? `Unterwegs gelernt: ${goal.topic}` : 'Ein neuer Stempel im Reisepass' });

  const won = ACHIEVEMENTS.filter((a) => inWeek(src.profile.achievements[a.id]));
  if (won.length) out.push({ kind: 'trophaee', title: won.length === 1 ? 'Eine neue Trophäe' : `${won.length} neue Trophäen`, text: won.map((a) => a.name).join(', ') });

  // Gespeichert sind nur die letzten Runden: Reichen sie nicht bis Montag zurück, wäre „beste“ geraten
  const all = src.profile.runs;
  const complete = all.length < MAX_RUNS || all[0].at < w.from;
  const run = all
    .filter((r) => inWeek(r.at) && r.correct + r.wrong >= 8 && r.correct / (r.correct + r.wrong) >= 0.7)
    .sort((a, b) => b.correct / (b.correct + b.wrong) - a.correct / (a.correct + a.wrong) || b.correct - a.correct)[0];
  if (run && (complete || !run.wrong)) out.push({ kind: 'runde', title: run.wrong ? `Beste Runde: ${run.correct} von ${run.correct + run.wrong}` : `Fehlerfreie Runde: ${run.correct} richtig`, text: subject(run.subject).name });

  if (before > 0 && w.correct > before) out.push({ kind: 'mehr', title: `${n(w.correct - before, 'richtige Antwort', 'richtige Antworten')} mehr`, text: running ? 'als in der ganzen letzten Woche' : 'als in der Woche davor' });

  const top = [...w.days].sort((a, b) => b.correct - a.correct)[0];
  if (top.correct > 0) out.push({ kind: 'tag', title: `Stärkster Tag: ${new Date(top.at).toLocaleDateString('de-DE', { weekday: 'long' })}`, text: n(top.correct, 'richtige Antwort', 'richtige Antworten') });

  if (w.cards >= CARDS_PER_DAY) out.push({ kind: 'karten', title: n(w.cards, 'Lernkarte', 'Lernkarten'), text: 'wiederholt und eingeschätzt' });
  return out;
}

/** Gibt es etwas zu zeigen? */
export const hasWeek = (w: Week) => w.learnDays > 0;

/** „14. – 20. Dezember 2026“, „28. Dezember 2026 – 3. Januar 2027“ */
export function weekLabel(w: Pick<Week, 'from' | 'to'>): string {
  const a = new Date(w.from);
  const b = new Date(plus(w.from, 6));
  const month = (d: Date) => d.toLocaleDateString('de-DE', { month: 'long' });
  const end = `${b.getDate()}. ${month(b)} ${b.getFullYear()}`;
  if (a.getFullYear() !== b.getFullYear()) return `${a.getDate()}. ${month(a)} ${a.getFullYear()} – ${end}`;
  return a.getMonth() === b.getMonth() ? `${a.getDate()}. – ${end}` : `${a.getDate()}. ${month(a)} – ${end}`;
}
