// Lernfortschritt: Erfahrungspunkte, Level, Tagesbilanz und Themenstand. Reine Rechenregeln, gespeichert wird im Store.
import type { Level } from './typen';

/** Lernstand eines Themas. */
export interface TopicStats {
  seen: number;
  correct: number;
  /** gleitender Könnensstand 0–1 (neuere Antworten zählen mehr) */
  skill: number;
  /** die letzten Antworten als „1“ und „0“, neueste zuletzt (höchstens 30) */
  recent: string;
  last: number;
}

/** Bilanz eines Tages. */
export interface DayStats {
  /** „2026-12-23“ in Ortszeit */
  day: string;
  correct: number;
  wrong: number;
  xp: number;
  runs: number;
}

export const MAX_DAYS = 120;

export function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Tagesbilanz fortschreiben (ältester Tag zuerst). */
export function addToDay(days: readonly DayStats[], at: number, add: Partial<Omit<DayStats, 'day'>>): DayStats[] {
  const day = dayKey(at);
  const last = days[days.length - 1];
  const cur = last?.day === day ? last : { day, correct: 0, wrong: 0, xp: 0, runs: 0 };
  const next = { day, correct: cur.correct + (add.correct ?? 0), wrong: cur.wrong + (add.wrong ?? 0), xp: cur.xp + (add.xp ?? 0), runs: cur.runs + (add.runs ?? 0) };
  return [...(cur === last ? days.slice(0, -1) : days), next].slice(-MAX_DAYS);
}

/** Ein Balken der Entwicklung: ein Tag oder eine Woche. */
export interface Span {
  /** erster Tag (Mittag, Ortszeit) */
  from: number;
  to: number;
  correct: number;
  wrong: number;
  xp: number;
}

/** Bilanz der letzten Tage oder Wochen (Montag bis Sonntag), ältester Abschnitt zuerst, Lücken als 0. */
export function spans(days: readonly DayStats[], now: number, unit: 'day' | 'week', count: number): Span[] {
  const by = new Map(days.map((d) => [d.day, d]));
  const at = new Date(now);
  at.setHours(12, 0, 0, 0);
  const size = unit === 'day' ? 1 : 7;
  // Wochen enden am Sonntag dieser Woche
  if (unit === 'week') at.setDate(at.getDate() + ((7 - at.getDay()) % 7));
  at.setDate(at.getDate() - size * count + 1);
  const out: Span[] = [];
  for (let i = 0; i < count; i++) {
    const s: Span = { from: at.getTime(), to: at.getTime(), correct: 0, wrong: 0, xp: 0 };
    for (let k = 0; k < size; k++) {
      const d = by.get(dayKey(at.getTime()));
      s.to = at.getTime();
      s.correct += d?.correct ?? 0;
      s.wrong += d?.wrong ?? 0;
      s.xp += d?.xp ?? 0;
      at.setDate(at.getDate() + 1);
    }
    out.push(s);
  }
  return out;
}

/** Tage in Folge mit mindestens einer Antwort (heute oder gestern endend). */
export function dayStreak(days: readonly DayStats[], now: number): number {
  const have = new Set(days.filter((d) => d.correct + d.wrong > 0).map((d) => d.day));
  const at = new Date(now);
  at.setHours(12, 0, 0, 0);
  if (!have.has(dayKey(at.getTime()))) at.setDate(at.getDate() - 1);
  let n = 0;
  while (have.has(dayKey(at.getTime()))) {
    n++;
    at.setDate(at.getDate() - 1);
  }
  return n;
}

export function updateTopic(prev: TopicStats | undefined, correct: boolean, level: Level, now: number): TopicStats {
  const p = prev ?? { seen: 0, correct: 0, skill: 0.4, recent: '', last: 0 };
  // Eine schwere richtige Antwort hebt den Stand stärker, eine leichte falsche senkt ihn stärker
  const goal = correct ? [0.78, 0.92, 1][level - 1] : [0, 0.12, 0.3][level - 1];
  return { seen: p.seen + 1, correct: p.correct + (correct ? 1 : 0), skill: p.skill + (goal - p.skill) * 0.14, recent: (p.recent + (correct ? '1' : '0')).slice(-30), last: now };
}

/** Themen, die noch Übung brauchen: genug Antworten und trotzdem oft daneben; schwächste zuerst. */
export function weakTopics(topics: Readonly<Record<string, TopicStats>>, max = 5): { id: string; stats: TopicStats }[] {
  return Object.entries(topics)
    .map(([id, stats]) => ({ id, stats }))
    .filter(({ stats }) => stats.seen >= 4 && recentRate(stats) < 0.75)
    .sort((a, b) => recentRate(a.stats) - recentRate(b.stats) || b.stats.seen - a.stats.seen)
    .slice(0, max);
}

/** Trefferquote der letzten Antworten zu einem Thema, 0–1. */
export function recentRate(t: TopicStats): number {
  return t.recent ? [...t.recent].filter((c) => c === '1').length / t.recent.length : 0;
}

// ---------------------------------------------------------------- Erfahrung und Level

export const XP_BY_LEVEL: Record<Level, number> = { 1: 10, 2: 13, 3: 17 };
/** Auch eine falsche Antwort ist Übung. */
export const XP_WRONG = 2;

/** Erfahrung für eine Antwort; Serien geben bis zu 10 Punkte extra. */
export function xpForAnswer(correct: boolean, level: Level, streak: number): number {
  return correct ? XP_BY_LEVEL[level] + Math.min(10, Math.max(0, streak - 1)) : XP_WRONG;
}

/** Erfahrung, die für ein Level insgesamt nötig ist (Level 1 = 0). */
export const xpNeeded = (level: number) => 60 * (level - 1) + 20 * (level - 1) ** 2;

export function levelOf(xp: number): number {
  let n = 1;
  while (xpNeeded(n + 1) <= xp) n++;
  return n;
}

export interface LevelInfo {
  level: number;
  /** Punkte seit Beginn des Levels und Punkte bis zum nächsten */
  into: number;
  span: number;
  fraction: number;
  title: string;
}

const TITLES: readonly [number, string][] = [
  [30, 'Legende'],
  [22, 'Großmeister'],
  [16, 'Meister'],
  [11, 'Könner'],
  [7, 'Kenner'],
  [4, 'Entdecker'],
  [2, 'Läufer'],
  [1, 'Neuling'],
];

export function levelInfo(xp: number): LevelInfo {
  const level = levelOf(xp);
  const from = xpNeeded(level);
  const span = xpNeeded(level + 1) - from;
  return { level, into: xp - from, span, fraction: (xp - from) / span, title: TITLES.find(([n]) => level >= n)![1] };
}

/** Münzen als Belohnung fürs Erreichen eines Levels; jedes fünfte ist etwas Besonderes. */
export const levelReward = (level: number) => (level % 5 === 0 ? 100 + level * 20 : 30 + level * 5);

/** Erfahrung für ältere Spielstände, die noch keine kannten. */
export const xpFromHistory = (p: { correct: number; wrong: number; gamesPlayed: number }) => Math.round(p.correct * XP_BY_LEVEL[1] + p.wrong * XP_WRONG + p.gamesPlayed * 8);
