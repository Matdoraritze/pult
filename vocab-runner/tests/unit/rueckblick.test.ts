import { describe, expect, it } from 'vitest';
import type { Mistake } from '../../src/lernen/fehler';
import { hasWeek, mondayOf, weekLabel, weekOf, type WeekSources } from '../../src/lernen/rueckblick';
import { dayKey, type DayStats } from '../../src/lernen/stand';
import { ACHIEVEMENTS } from '../../src/vocab/achievements';
import type { ExamResult, RunNote } from '../../src/vocab/types';

// Mittwoch, 23. Dezember 2026, 15 Uhr Ortszeit
const NOW = new Date(2026, 11, 23, 15).getTime();
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const day = (d: number, more: Partial<DayStats> = {}): DayStats => ({ day: dayKey(at(d)), correct: 0, wrong: 0, xp: 0, runs: 0, ...more });
const src = (more: Partial<WeekSources['profile']> = {}, rest: Partial<WeekSources> = {}): WeekSources => ({ profile: { days: [], runs: [], exams: [], achievements: {}, ...more }, mistakes: [], stamps: [], ...rest });
const run = (d: number, correct: number, wrong: number): RunNote => ({ at: at(d), mode: 'lauf', subject: 'bio', correct, wrong });

describe('Wochenrückblick', () => {
  it('die Woche geht von Montag bis Sonntag', () => {
    expect(new Date(mondayOf(NOW)).toDateString()).toBe(new Date(2026, 11, 21).toDateString());
    expect(mondayOf(at(27, 23))).toBe(mondayOf(NOW));
    expect(mondayOf(at(28, 0))).not.toBe(mondayOf(NOW));
    expect(new Date(mondayOf(NOW, 1)).getDate()).toBe(14);
    // über beide Zeitumstellungen hinweg immer Montag 0 Uhr
    for (let k = 0; k < 60; k++) expect([new Date(mondayOf(NOW, k)).getDay(), new Date(mondayOf(NOW, k)).getHours()]).toEqual([1, 0]);
  });

  it('zählt nur Tage dieser Woche und kennzeichnet die kommenden', () => {
    const w = weekOf(src({ days: [day(20, { correct: 50 }), day(21, { correct: 12, wrong: 3, runs: 1 }), day(23, { correct: 30, wrong: 5, runs: 2, cards: 4 })] }), NOW);
    expect(w).toMatchObject({ correct: 42, wrong: 8, runs: 3, cards: 4, learnDays: 2 });
    expect(w.days.map((d) => d.correct)).toEqual([12, 0, 30, 0, 0, 0, 0]);
    expect(w.days.map((d) => d.ahead)).toEqual([false, false, false, true, true, true, true]);
    expect(weekOf(src({ days: [day(20, { correct: 50 })] }), NOW, 1)).toMatchObject({ correct: 50, learnDays: 1 });
    expect(hasWeek(weekOf(src(), NOW))).toBe(false);
    expect(hasWeek(weekOf(src({ days: [day(22, { cards: 9 })] }), NOW))).toBe(true);
  });

  it('nennt nur Höhepunkte, die es in dieser Woche gab', () => {
    const [first, second] = ACHIEVEMENTS;
    const exam = (d: number, grade: number): ExamResult => ({ at: at(d), subject: 'bio', title: 'Zellen', total: 20, correct: 17, grade, topics: [] });
    const w = weekOf(
      src(
        { days: [day(16, { correct: 5 }), day(22, { correct: 40 })], runs: [run(15, 20, 0), run(22, 18, 2)], exams: [exam(22, 2), exam(16, 1)], achievements: { [first.id]: at(22), [second.id]: at(10) } },
        { mistakes: [{ done: at(22) }, { done: at(14) }, {}] as Mistake[], stamps: [{ id: 'r', name: 'Tokio', at: at(21), sec: 9, km: 9 }] },
      ),
      NOW,
    );
    expect(w.highlights.map((h) => h.title)).toEqual(['Ein alter Fehler sitzt jetzt', 'Note 2 im Test', 'Angekommen in Tokio']);
    const less = weekOf(src({ days: [day(16, { correct: 5 }), day(22, { correct: 40 })], runs: [run(15, 20, 0), run(22, 18, 2)], achievements: { [first.id]: at(22), [second.id]: at(10) } }), NOW);
    expect(less.highlights).toEqual([
      { kind: 'trophaee', title: 'Eine neue Trophäe', text: first.name },
      { kind: 'runde', title: 'Beste Runde: 18 von 20', text: 'Biologie' },
      { kind: 'mehr', title: '35 richtige Antworten mehr', text: 'als in der ganzen letzten Woche' },
    ]);
  });

  it('nennt keine „beste“ Runde, wenn ältere der Woche schon vergessen sind, und lobt keine schwache', () => {
    const many = Array.from({ length: 30 }, () => run(22, 15, 5));
    expect(weekOf(src({ days: [day(22, { correct: 450, runs: 41 })], runs: many }), NOW).highlights.map((h) => h.kind)).toEqual(['tag']);
    expect(weekOf(src({ days: [day(22, { correct: 5 })], runs: [run(22, 5, 9)] }), NOW).highlights.map((h) => h.kind)).toEqual(['tag']);
  });

  it('beschriftet Wochen über Monats- und Jahresgrenzen', () => {
    const label = (y: number, m: number, d: number) => weekLabel(weekOf(src(), new Date(y, m, d, 12).getTime()));
    expect(label(2026, 11, 16)).toBe('14. – 20. Dezember 2026');
    expect(label(2026, 10, 30)).toBe('30. November – 6. Dezember 2026');
    expect(label(2026, 11, 30)).toBe('28. Dezember 2026 – 3. Januar 2027');
  });
});
