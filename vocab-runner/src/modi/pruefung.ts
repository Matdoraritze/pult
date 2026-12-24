// Prüfung: Notenschlüssel und Auswertung.
import type { Question } from '../game/quiz';
import type { QuestionMeta } from '../lernen/quelle';
import { POINTS, type TestLength } from '../lernen/testarten';
import type { Level, SubjectId } from '../lernen/typen';
import type { AnswerRecord, ExamResult } from '../vocab/types';

/** Untergrenzen in Prozent für die Noten 1 bis 5 (üblicher Schlüssel deutscher Prüfungen) */
export const GRADE_FROM = [92, 81, 67, 50, 30] as const;
export const GRADE_NAMES = ['', 'sehr gut', 'gut', 'befriedigend', 'ausreichend', 'mangelhaft', 'ungenügend'] as const;

export function gradeOf(correct: number, total: number): number {
  const pct = total ? (correct / total) * 100 : 0;
  const i = GRADE_FROM.findIndex((from) => pct >= from - 1e-9);
  return i < 0 ? 6 : i + 1;
}

/** Ab diesem Anteil gilt ein Thema als sicher. */
export const SAFE = 0.8;

/** @param topicName Anzeigename eines Themas */
export function evaluate(subject: SubjectId, title: string, total: number, records: readonly AnswerRecord[], topicName: (id: string) => string, at: number, length?: TestLength): ExamResult {
  const by = new Map<string, { id: string; name: string; total: number; correct: number }>();
  for (const r of records) {
    const id = r.topic ?? '';
    const t = by.get(id) ?? { id, name: topicName(id), total: 0, correct: 0 };
    t.total++;
    if (r.correct) t.correct++;
    by.set(id, t);
  }
  const correct = records.filter((r) => r.correct).length;
  const topics = [...by.values()].sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total);
  const result: ExamResult = { at, subject, title, total, correct, grade: gradeOf(correct, total), topics, ...(length ? { length } : {}) };
  if (length !== 'simulation') return result;
  // Prüfungssimulation: Schwere Fragen zählen mehr
  const worth = (l: Level | undefined) => POINTS[l ?? 1];
  const points = records.reduce((n, r) => n + (r.correct ? worth(r.level) : 0), 0);
  const maxPoints = records.reduce((n, r) => n + worth(r.level), 0) + (total - records.length);
  return { ...result, points, maxPoints, grade: gradeOf(points, maxPoints) };
}

/** Fragen, die danebengingen – zum Üben. */
export function missedOf(questions: readonly Question[], records: readonly AnswerRecord[]): Question[] {
  const wrong = new Set(records.filter((r) => !r.correct).map((r) => `${r.entryId}|${r.prompt}`));
  const seen = new Set<string>();
  return questions.filter((q) => {
    const k = `${(q.meta as QuestionMeta).entryId}|${q.prompt}`;
    if (!wrong.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
