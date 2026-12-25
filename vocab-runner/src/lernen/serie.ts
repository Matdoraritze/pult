// Antwortserie: wie viele richtige Antworten in Folge. Gilt gleich für Quiz und Lauf (dort heißt sie „Combo“).
// Der Bonus ist offen einsehbar und gedeckelt: Eine lange Serie lohnt sich, entscheidet aber nichts allein. Eine falsche
// Antwort beendet die Serie, zieht aber nie Punkte ab, und zwischen zwei Runden verfällt nichts.
import type { Level } from './typen';

/** Stufen, die gefeiert werden. Danach geht es in Zehnerschritten weiter. */
export const MILESTONES = [3, 5, 10, 15, 20] as const;
const LAST = MILESTONES[MILESTONES.length - 1];

/** Welche Meilensteine gefeiert werden (Einstellung). Die Punkte sind in allen Fällen gleich. */
export type StreakShow = 'alle' | 'grosse' | 'aus';
export const STREAK_SHOWS: readonly { value: StreakShow; label: string }[] = [
  { value: 'alle', label: 'Alle' },
  { value: 'grosse', label: 'Ab 10' },
  { value: 'aus', label: 'Keine' },
];

export const isMilestone = (n: number) => (MILESTONES as readonly number[]).includes(n) || (n > LAST && n % 10 === 0);
export const celebrated = (n: number, show: StreakShow) => isMilestone(n) && show !== 'aus' && (show === 'alle' || n >= 10);

export function nextMilestone(n: number): number {
  return MILESTONES.find((m) => m > n) ?? (Math.floor(n / 10) + 1) * 10;
}

/** Stufe davor – Startpunkt der Fortschrittsanzeige */
export function prevMilestone(n: number): number {
  if (n >= LAST) return Math.floor(n / 10) * 10;
  return [...MILESTONES].reverse().find((m) => m <= n) ?? 0;
}

/** Stärke der Feier: 1 (klein) bis 3 (groß) */
export const milestoneSize = (n: number): 1 | 2 | 3 => (n >= 15 ? 3 : n >= 10 ? 2 : 1);

/** Zuschlag in Prozent, je länger die Serie. Höchstens die Hälfte obendrauf. */
export const BONUS: readonly { from: number; percent: number }[] = [
  { from: 3, percent: 10 },
  { from: 5, percent: 20 },
  { from: 10, percent: 30 },
  { from: 15, percent: 40 },
  { from: 20, percent: 50 },
];
export const bonusPercent = (streak: number) => [...BONUS].reverse().find((b) => streak >= b.from)?.percent ?? 0;

export const BASE_POINTS: Record<Level, number> = { 1: 100, 2: 130, 3: 160 };

export interface Points {
  base: number;
  bonus: number;
  percent: number;
  total: number;
}

/** @param streak Serie einschließlich dieser Antwort */
export function pointsFor(level: Level | undefined, streak: number): Points {
  const base = BASE_POINTS[level ?? 1];
  const percent = bonusPercent(streak);
  const bonus = Math.round((base * percent) / 100);
  return { base, bonus, percent, total: base + bonus };
}

/** Stand einer Runde: aktuelle und längste Serie, Punkte getrennt nach Antworten und Bonus. */
export interface Run {
  streak: number;
  best: number;
  base: number;
  bonus: number;
  correct: number;
  wrong: number;
}
export const newRun = (): Run => ({ streak: 0, best: 0, base: 0, bonus: 0, correct: 0, wrong: 0 });

export function answer(run: Run, correct: boolean, level?: Level): { run: Run; points: Points | null; milestone: number | null; lost: number } {
  if (!correct) return { run: { ...run, streak: 0, wrong: run.wrong + 1 }, points: null, milestone: null, lost: run.streak };
  const streak = run.streak + 1;
  const points = pointsFor(level, streak);
  return {
    run: { ...run, streak, best: Math.max(run.best, streak), base: run.base + points.base, bonus: run.bonus + points.bonus, correct: run.correct + 1 },
    points,
    milestone: isMilestone(streak) ? streak : null,
    lost: 0,
  };
}
