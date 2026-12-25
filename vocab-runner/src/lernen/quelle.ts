// Fragenquelle für alle Fächer außer Vokabeln: wählt Thema, Schwierigkeit und Aufgabe nach dem Lernstand
// und baut daraus drei Antworten für die Tore.
import type { Question, QuizProvider } from '../game/quiz';
import type { AnswerRecord, WordStats } from '../vocab/types';
import type { TopicStats } from './stand';
import type { Level, LevelChoice, SubjectId, Task, TaskSource } from './typen';

/** Angaben zu einer Frage, die Anzeige, Auswertung und Lernstand brauchen. */
export interface QuestionMeta {
  subject: SubjectId;
  topic: string;
  /** Vokabel oder Aufgabe */
  entryId: string;
  listId: string;
  asked: 'term' | 'translation';
  index: number;
  /** vollständige Antworten (auf den Toren steht notfalls eine kürzere Fassung) */
  full: string[];
  explain?: string;
  source?: string;
  where?: string;
  level?: Level;
}

export interface QuizSession extends QuizProvider {
  /** alle Antworten dieses Laufs (älteste zuerst) */
  readonly records: AnswerRecord[];
  /** Falsches kommt in derselben Runde noch einmal (zweite Chance) */
  readonly retry?: boolean;
}

const BOX_WEIGHT = [6, 4, 2.6, 1.6, 1, 0.55];

/** Schwierigkeit bei „Automatisch“: wächst mit dem Können, ab und zu eine leichtere zum Durchatmen. */
export function autoLevel(st: TopicStats | undefined, rng: () => number): Level {
  const skill = st && st.seen >= 3 ? st.skill : 0.35;
  const top: Level = skill < 0.5 ? 1 : skill < 0.78 ? 2 : 3;
  const r = rng();
  if (top > 1 && r < 0.25) return (top - 1) as Level;
  // auch auf der ersten Stufe gelegentlich schon eine mittlere, damit der Aufstieg sichtbar wird
  if (top === 1 && st && st.seen >= 6 && r > 0.85) return 2;
  return top;
}

/** Zwei falsche Antworten auswählen und alle drei mischen. Früher Verwechseltes kommt bevorzugt wieder. */
export function mixAnswers(answer: string, wrong: readonly string[], rng: () => number, confusions: readonly string[] = []): { answers: string[]; correctIndex: number } {
  const pool = [...new Set(wrong)].filter((w) => w !== answer);
  const chosen: string[] = [];
  while (chosen.length < 2 && pool.length) {
    const w = pool.map((x, i) => (confusions.includes(x) ? 3 : 1) / (1 + i * 0.35));
    let r = rng() * w.reduce((a, b) => a + b, 0);
    let i = 0;
    for (; i < pool.length - 1; i++) if ((r -= w[i]) <= 0) break;
    chosen.push(...pool.splice(i, 1));
  }
  const answers = [answer, ...chosen];
  for (let i = answers.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [answers[i], answers[j]] = [answers[j], answers[i]];
  }
  return { answers, correctIndex: answers.indexOf(answer) };
}

export interface TaskPickerOptions {
  subject: SubjectId;
  sources: readonly TaskSource[];
  /** gewählte Themen (leer = alle) */
  topics: readonly string[];
  level: LevelChoice;
  rng?: () => number;
  /** aktueller Lernstand (wird bei jeder Frage frisch gelesen) */
  topicStats(topic: string): TopicStats | undefined;
  taskStats(id: string): WordStats | undefined;
}

/** Wählt Aufgaben aus, ohne sie zu stellen – auch für Prüfung und Duell, die ihre Fragen vorher festlegen. */
export function createPicker(o: TaskPickerOptions) {
  const rng = o.rng ?? Math.random;
  const all = o.sources.filter((s) => (!o.topics.length || o.topics.includes(s.topic)) && (s.make || s.tasks?.length));
  const asked = new Map<string, number>();
  const recent: string[] = [];
  const recentPrompts: string[] = [];
  const wrongAt = new Map<string, number>();
  let index = 0;

  const lastAsked = (t: Task) => recent.lastIndexOf(t.id);
  /** Aufgabe, die am längsten zurückliegt */
  const oldest = (tasks: readonly Task[]) => tasks.reduce((a, b) => (lastAsked(b) < lastAsked(a) ? b : a));

  const pickSource = (): TaskSource | null => {
    // Themen mit wenigen Aufgaben setzen aus, solange dort alles gerade erst dran war (eigenes Material hat oft nur eine Karte je Art)
    const sources = all.filter((s) => s.make || s.tasks!.some((t) => weight(t) > 0));
    if (!sources.length) return all.length ? all.reduce((a, b) => (lastAsked(oldest(b.tasks!)) < lastAsked(oldest(a.tasks!)) ? b : a)) : null;
    const least = Math.min(...sources.map((s) => asked.get(s.topic) ?? 0));
    const w = sources.map((s) => {
      const st = o.topicStats(s.topic);
      const weak = st && st.seen >= 4 ? 1.7 - st.skill : 1.2;
      // alle Themen kommen dran, schwache öfter
      return weak / (1 + 1.4 * ((asked.get(s.topic) ?? 0) - least));
    });
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < sources.length; i++) if ((r -= w[i]) <= 0) return sources[i];
    return sources[sources.length - 1];
  };

  const weight = (t: Task): number => {
    const st = o.taskStats(t.id);
    let w = BOX_WEIGHT[Math.max(0, Math.min(5, st?.box ?? 0))];
    if (!st?.seen) w *= 1.4;
    const k = recent.lastIndexOf(t.id);
    if (k >= 0) w *= recent.length - k <= 6 ? 0 : 0.15;
    const at = wrongAt.get(t.id);
    // Falsches kommt nach einigen anderen Fragen noch einmal
    if (at !== undefined && index - at >= 3 && index - at <= 8) w = 18;
    return w;
  };

  const pickTask = (s: TaskSource, level: Level): Task | null => {
    if (s.make) {
      let t = s.make(level, rng);
      for (let i = 0; i < 8 && (recentPrompts.includes(t.prompt + t.caption) || t.wrong.length < 2); i++) t = s.make(level, rng);
      return t;
    }
    const tasks = s.tasks!;
    // gewünschte Stufe; ist sie erschöpft, die nächstgelegene
    for (const lv of ([level, level - 1, level + 1, level - 2, level + 2] as number[]).filter((x) => x >= 1 && x <= 3)) {
      const list = tasks.filter((t) => t.level === lv);
      const ws = list.map(weight);
      const total = ws.reduce((a, b) => a + b, 0);
      if (total <= 0) continue;
      let r = rng() * total;
      for (let i = 0; i < list.length; i++) if ((r -= ws[i]) <= 0) return list[i];
      return list[list.length - 1];
    }
    // alles war eben erst dran
    return oldest(tasks);
  };

  return {
    next(): Task | null {
      const s = pickSource();
      if (!s) return null;
      const t = pickTask(s, o.level === 'auto' ? autoLevel(o.topicStats(s.topic), rng) : o.level);
      if (!t) return null;
      asked.set(s.topic, (asked.get(s.topic) ?? 0) + 1);
      recent.push(t.id);
      if (recent.length > 24) recent.shift();
      recentPrompts.push(t.prompt + t.caption);
      if (recentPrompts.length > 12) recentPrompts.shift();
      index++;
      return t;
    },
    /** Rückmeldung: Falsches kommt in derselben Runde noch einmal. */
    answered(id: string, correct: boolean) {
      if (correct) wrongAt.delete(id);
      else wrongAt.set(id, index);
    },
  };
}

/** Aufgabe als Frage für die Tore. */
export function toQuestion(t: Task, subject: SubjectId, index: number, rng: () => number, confusions?: readonly string[], label: (answers: string[]) => string[] = (a) => a): Question {
  const { answers, correctIndex } = mixAnswers(t.answer, t.wrong, rng, confusions);
  const meta: QuestionMeta = { subject, topic: t.topic, entryId: t.id, listId: '', asked: 'term', index, full: answers, explain: t.explain, level: t.level, ...(t.source ? { source: t.source } : {}), ...(t.where ? { where: t.where } : {}) };
  return { caption: t.caption, prompt: t.prompt, answers: label(answers), correctIndex, lang: 'de', promptLang: 'de', meta };
}

export function recordOf(q: Question, chosenIndex: number, correct: boolean, at: number): AnswerRecord {
  const m = q.meta as QuestionMeta;
  return {
    listId: m.listId,
    entryId: m.entryId,
    prompt: q.prompt,
    correctAnswer: m.full[q.correctIndex],
    chosen: m.full[chosenIndex] ?? '',
    correct,
    asked: m.asked,
    at,
    subject: m.subject,
    topic: m.topic,
    ...(m.subject === 'vokabeln' ? {} : { caption: q.caption }),
    ...(m.explain ? { explain: m.explain } : {}),
    ...(m.source && m.source !== m.explain ? { source: m.source } : {}),
    ...(m.where ? { where: m.where } : {}),
    ...(m.level ? { level: m.level } : {}),
    ...(q.again ? { again: true } : {}),
    ...(correct ? {} : { options: [...m.full] }),
  };
}

/** Zweite Chance: Eine falsch beantwortete Frage kommt nach zwei bis drei anderen noch einmal, neu gemischt. */
export function withRetry(s: QuizSession, place: (q: Question) => Question = (q) => q): QuizSession {
  const queue: { q: Question; due: number }[] = [];
  const idOf = (q: Question) => (q.meta as QuestionMeta).entryId + (q.meta as QuestionMeta).asked;
  let n = 0;
  /** zuletzt als zweite Chance gestellt – der Fragenwähler soll sie nicht gleich noch einmal bringen */
  let rest = { id: '', until: 0 };
  const pick = (): Question | null => {
    const due = queue.findIndex((x) => x.due <= n);
    if (due >= 0) {
      const { q } = queue.splice(due, 1)[0];
      rest = { id: idOf(q), until: n + 3 };
      return { ...q, again: true };
    }
    let q = s.next();
    const wait = (q: Question) => (n <= rest.until && idOf(q) === rest.id) || queue.some((x) => idOf(x.q) === idOf(q));
    for (let i = 0; i < 4 && q && wait(q); i++) q = s.next();
    // Gibt es kaum andere Fragen, kommt sie eben früher
    const known = q ? queue.findIndex((x) => idOf(x.q) === idOf(q)) : -1;
    if (known < 0) return q;
    queue.splice(known, 1);
    return { ...q!, again: true };
  };
  return {
    retry: true,
    get records() {
      return s.records;
    },
    next() {
      const q = pick();
      n++;
      return q && place(q);
    },
    answered(q, chosen, correct) {
      s.answered(q, chosen, correct);
      if (!correct && !q.again) queue.push({ q, due: n + 2 });
    },
  };
}
