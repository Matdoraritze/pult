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
  /** an so vielen verschiedenen Tagen geübt (ältere Stände: fehlt) */
  days?: number;
  /** höchstes erreichtes Lernziel – bleibt, auch wenn es später einmal hakt */
  goal?: GoalStage;
}

/** Lernziele je Thema */
export type GoalStage = 0 | 1 | 2 | 3;
export interface GoalDef {
  stage: 1 | 2 | 3;
  name: string;
  /** Bedingung in einem Satz */
  how: string;
  seen: number;
  /** nötiger Anteil der letzten zwölf Antworten */
  rate: number;
  days: number;
  coins: number;
}
export const GOALS: readonly GoalDef[] = [
  { stage: 1, name: 'Geübt', how: '8 Fragen beantwortet', seen: 8, rate: 0, days: 1, coins: 20 },
  { stage: 2, name: 'Sicher', how: '12 Fragen beantwortet, von den letzten 12 mindestens 9 richtig', seen: 12, rate: 0.75, days: 1, coins: 50 },
  { stage: 3, name: 'Gemeistert', how: '24 Fragen an mindestens 2 Tagen, von den letzten 12 mindestens 11 richtig', seen: 24, rate: 0.9, days: 2, coins: 100 },
];

/** Bilanz eines Tages. */
export interface DayStats {
  /** „2026-12-23“ in Ortszeit */
  day: string;
  correct: number;
  wrong: number;
  xp: number;
  runs: number;
  /** eingeschätzte Lernkarten (ältere Tage: fehlt) */
  cards?: number;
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
  const cur: DayStats = last?.day === day ? last : { day, correct: 0, wrong: 0, xp: 0, runs: 0 };
  const next = { day, correct: cur.correct + (add.correct ?? 0), wrong: cur.wrong + (add.wrong ?? 0), xp: cur.xp + (add.xp ?? 0), runs: cur.runs + (add.runs ?? 0), ...(cur.cards || add.cards ? { cards: Math.max(0, (cur.cards ?? 0) + (add.cards ?? 0)) } : {}) };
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

/** So viele Lernkarten machen aus einem Tag ohne Runde einen Lerntag */
export const CARDS_PER_DAY = 5;
const learned = (d: DayStats) => d.correct + d.wrong > 0 || (d.cards ?? 0) >= CARDS_PER_DAY;

/** Lerntage: Tage mit mindestens einer Antwort oder ein paar Lernkarten. Es zählt jeder Tag, nicht die Folge – eine Pause kostet nichts. */
export const learnDays = (days: readonly DayStats[]) => days.filter(learned).length;

/** Welche der letzten sieben Tage Lerntage waren (heute zuletzt) */
export const lastWeek = (days: readonly DayStats[], now: number) => {
  const by = new Set(days.filter(learned).map((d) => d.day));
  return spans(days, now, 'day', 7).map((d) => by.has(dayKey(d.from)));
};

export function updateTopic(prev: TopicStats | undefined, correct: boolean, level: Level, now: number): TopicStats {
  const p = prev ?? { seen: 0, correct: 0, skill: 0.4, recent: '', last: 0 };
  // Eine schwere richtige Antwort hebt den Stand stärker, eine leichte falsche senkt ihn stärker
  const goal = correct ? [0.78, 0.92, 1][level - 1] : [0, 0.12, 0.3][level - 1];
  const next: TopicStats = {
    seen: p.seen + 1,
    correct: p.correct + (correct ? 1 : 0),
    skill: p.skill + (goal - p.skill) * 0.14,
    recent: (p.recent + (correct ? '1' : '0')).slice(-30),
    last: now,
    days: !p.seen ? 1 : (p.days ?? 1) + (dayKey(p.last) === dayKey(now) ? 0 : 1),
  };
  const reached = Math.max(p.goal ?? 0, ...GOALS.filter((g) => meets(next, g)).map((g) => g.stage)) as GoalStage;
  return reached ? { ...next, goal: reached } : next;
}

/** Trefferquote der letzten zwölf Antworten – danach richten sich die Lernziele. */
export const latestRate = (t: TopicStats) => recentRate({ ...t, recent: t.recent.slice(-12) });

const meets = (t: TopicStats, g: GoalDef) => t.seen >= g.seen && (t.days ?? 1) >= g.days && latestRate(t) >= g.rate;

/** Nächstes Lernziel eines Themas: was noch fehlt, in Worten, und der Fortschritt 0–1 (null = alles erreicht). */
export function nextGoal(t: TopicStats): { goal: GoalDef; left: string; fraction: number } | null {
  const goal = GOALS.find((g) => g.stage > (t.goal ?? 0));
  if (!goal) return null;
  const answers = goal.seen - t.seen;
  const right = Math.ceil(goal.rate * 12) - [...t.recent.slice(-12)].filter((c) => c === '1').length;
  const parts = [goal.seen ? Math.min(1, t.seen / goal.seen) : 1, goal.rate ? Math.min(1, latestRate(t) / goal.rate) : 1, Math.min(1, (t.days ?? 1) / goal.days)];
  const left = answers > 0 ? `noch ${answers} ${answers === 1 ? 'Frage' : 'Fragen'}` : right > 0 && latestRate(t) < goal.rate ? `zuletzt ${12 - Math.ceil(goal.rate * 12) + right} von 12 falsch, höchstens ${12 - Math.ceil(goal.rate * 12)} dürfen es sein` : (t.days ?? 1) < goal.days ? 'an einem anderen Tag noch einmal üben' : 'fast geschafft';
  return { goal, left, fraction: parts.reduce((a, b) => a * b, 1) };
}

/** Lernziele, die zwischen zwei Ständen dazugekommen sind */
export function goalsBetween(before: Readonly<Record<string, TopicStats>>, after: Readonly<Record<string, TopicStats>>): { id: string; goal: GoalDef; coins: number }[] {
  return Object.entries(after).flatMap(([id, t]) => {
    const from = before[id]?.goal ?? 0;
    const to = t.goal ?? 0;
    return to > from ? [{ id, goal: GOALS[to - 1], coins: goalCoins(from, to) }] : [];
  });
}
/** Münzen für alle Ziele oberhalb von `from` bis einschließlich `to` */
export const goalCoins = (from: number, to: number) => GOALS.filter((g) => g.stage > from && g.stage <= to).reduce((n, g) => n + g.coins, 0);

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

/** Etwas richtig, das beim letzten Mal noch falsch war: Das ist der wichtigste Schritt beim Lernen. */
export const XP_FIXED = 8;
/** Dranbleiben: für zehn und für zwanzig Antworten in einer Runde – mehr gibt es dafür bewusst nicht. */
export const stayXp = (answers: number) => (answers >= 20 ? 30 : answers >= 10 ? 15 : 0);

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
