// Prüfungsmodus: ein Versuch vom Start bis zur Auswertung. Alles liegt als eigene Ablage im Browser – die laufende Prüfung
// übersteht Neuladen und Schließen, abgeschlossene bleiben unverändert stehen. Ein neuer Versuch bekommt immer einen
// eigenen Eintrag.
import { shelf } from '../vocab/ablage';
import { uid } from '../vocab/text';
import { addExam, getState, recordAnswer, settleLearning, startAnswers } from '../vocab/store';
import { noteOpen, setOrigin } from '../lernen/fehler';
import { levelOf } from '../lernen/stand';
import type { AnswerRecord } from '../vocab/types';
import type { SubjectId } from '../lernen/typen';
import type { TestLevel } from '../lernen/testarten';
import { KIND_IDS, mark, saidIn, stateOf, type Item, type Kind, type Mark, type Reply } from './aufgaben';
import { cleanKey, EXAMPLES, gradeFor, gradeKey, percentOf, type GradeKey } from './schluessel';

export interface Attempt {
  id: string;
  subject: SubjectId;
  title: string;
  /** Einstellungen, mit denen die Prüfung entstand */
  level: TestLevel;
  kinds: Kind[];
  /** Zeitlimit in Sekunden, 0 = ohne */
  limit: number;
  items: Item[];
  replies: Record<string, Reply>;
  /** gemerkte Aufgaben („noch einmal ansehen“) */
  marked: string[];
  /** Nummer der Aufgabe, die zuletzt offen war */
  at: number;
  startedAt: number;
  /** verbrauchte Zeit in Sekunden – läuft nur, solange die Prüfung offen ist */
  used: number;
  /** abgegeben am … */
  endedAt?: number;
  /** von selbst abgegeben, weil die Zeit um war */
  timeUp?: boolean;
  /** Schlüssel, der bei der Abgabe galt. Spätere Änderungen verschieben alte Noten nicht. */
  key: GradeKey;
  /** 1 = erster Versuch mit diesen Aufgaben */
  no: number;
  /** alle Versuche mit denselben Aufgaben tragen dieselbe Kennung */
  series: string;
  /** Lernstand und Fehlerliste sind verbucht */
  booked?: boolean;
  /** steht auch bei den Prüfungen im Fortschritt */
  listed?: boolean;
}

/** Zuletzt gewählte Einstellungen – beim nächsten Mal stehen sie wieder so da */
export interface Wish {
  count: number;
  level: TestLevel;
  /** Zeitlimit in Minuten, 0 = ohne */
  minutes: number;
  kinds: Kind[];
}
export const COUNTS = [5, 10, 15, 20] as const;
export const MAX_MINUTES = 120;
export const WISH: Wish = { count: 10, level: 'gemischt', minutes: 0, kinds: KIND_IDS };

export interface ExamBook {
  running: Attempt | null;
  done: Attempt[];
  wish: Wish;
}
export const MAX_DONE = 30;

const num = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : or);
const isItem = (v: unknown): v is Item => {
  const i = v as Partial<Item> | null;
  return !!i && typeof i === 'object' && typeof i.id === 'string' && KIND_IDS.includes(i.kind as Kind) && Array.isArray(i.parts) && num(i.points) > 0 && typeof i.prompt === 'string';
};

function cleanAttempt(raw: unknown): Attempt | null {
  const a = raw as Partial<Attempt> | null;
  if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !Array.isArray(a.items)) return null;
  const items = a.items.filter(isItem);
  if (!items.length) return null;
  return {
    id: a.id,
    subject: (['vokabeln', 'geschichte', 'mathe', 'chemie', 'bio', 'geo'] as const).find((s) => s === a.subject) ?? 'vokabeln',
    title: String(a.title ?? ''),
    level: (['leicht', 'mittel', 'schwer', 'gemischt'] as const).find((l) => l === a.level) ?? 'gemischt',
    kinds: KIND_IDS.filter((k) => a.kinds?.includes(k)),
    limit: num(a.limit),
    items,
    replies: a.replies && typeof a.replies === 'object' ? (Object.fromEntries(Object.entries(a.replies).filter(([k, r]) => !!r && typeof r === 'object' && items.some((i) => i.id === k))) as Attempt['replies']) : {},
    marked: Array.isArray(a.marked) ? a.marked.filter((x) => typeof x === 'string') : [],
    at: Math.min(items.length - 1, Math.floor(num(a.at))),
    startedAt: num(a.startedAt),
    used: num(a.used),
    ...(num(a.endedAt) ? { endedAt: num(a.endedAt) } : {}),
    ...(a.timeUp ? { timeUp: true } : {}),
    key: cleanKey(a.key) ?? EXAMPLES[0],
    no: Math.max(1, Math.floor(num(a.no, 1))),
    series: typeof a.series === 'string' && a.series ? a.series : a.id,
    ...(a.booked ? { booked: true } : {}),
    ...(a.listed ? { listed: true } : {}),
  };
}

function cleanWish(raw: unknown): Wish {
  const w = (raw && typeof raw === 'object' ? raw : {}) as Partial<Wish>;
  const kinds = KIND_IDS.filter((k) => Array.isArray(w.kinds) && w.kinds.includes(k));
  return {
    count: (COUNTS as readonly number[]).includes(w.count as number) ? w.count! : WISH.count,
    level: (['leicht', 'mittel', 'schwer', 'gemischt'] as const).find((l) => l === w.level) ?? WISH.level,
    minutes: Math.min(MAX_MINUTES, Math.floor(num(w.minutes))),
    kinds: kinds.length ? kinds : WISH.kinds,
  };
}
const newest = (list: Attempt[]) => list.sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0)).slice(0, MAX_DONE);

export const exams = shelf<ExamBook>({
  key: 'pruefungen',
  version: 1,
  empty: () => ({ running: null, done: [], wish: WISH }),
  clean(raw) {
    const b = raw as Partial<ExamBook> | null;
    if (!b || typeof b !== 'object') return null;
    const running = cleanAttempt(b.running);
    return { running: running && !running.endedAt ? running : null, done: newest((Array.isArray(b.done) ? b.done : []).map(cleanAttempt).filter((a): a is Attempt => !!a?.endedAt)), wish: cleanWish(b.wish) };
  },
  merge(mine, theirs) {
    const by = new Map([...theirs.done, ...mine.done].map((a) => [a.id, a]));
    // Eine ältere Sicherung kann eine Prüfung noch offen zeigen, die hier längst abgegeben ist
    const open = theirs.running && !by.has(theirs.running.id) ? theirs.running : null;
    return { running: mine.running ?? open, done: newest([...by.values()]), wish: mine.wish };
  },
  isEmpty: (b) => !b.running && !b.done.length,
});

// ---------------------------------------------------------------- Ablauf

const running = () => exams.get().running;
function patch(next: Partial<Attempt>) {
  const a = running();
  if (a) exams.set({ ...exams.get(), running: { ...a, ...next } });
}

export const setWish = (w: Partial<Wish>) => exams.set({ ...exams.get(), wish: { ...exams.get().wish, ...w } });

export function begin(o: Pick<Attempt, 'subject' | 'title' | 'level' | 'kinds' | 'limit' | 'items'>, now = Date.now()): Attempt {
  const id = uid('pr');
  const a: Attempt = { ...o, id, series: id, no: 1, replies: {}, marked: [], at: 0, startedAt: now, used: 0, key: gradeKey.get() };
  exams.set({ ...exams.get(), running: a });
  return a;
}

/** Dieselben Aufgaben noch einmal. Das frühere Ergebnis bleibt, der neue Versuch steht daneben. */
export function again(old: Attempt, now = Date.now()): Attempt {
  const no = Math.max(old.no, ...exams.get().done.filter((a) => a.series === old.series).map((a) => a.no)) + 1;
  const a: Attempt = { id: uid('pr'), series: old.series, no, subject: old.subject, title: old.title, level: old.level, kinds: old.kinds, limit: old.limit, items: old.items, replies: {}, marked: [], at: 0, startedAt: now, used: 0, key: gradeKey.get() };
  exams.set({ ...exams.get(), running: a });
  return a;
}

export const reply = (id: string, r: Reply) => patch({ replies: { ...running()?.replies, [id]: r } });
export const goTo = (at: number) => patch({ at });
export function toggleMark(id: string) {
  const m = running()?.marked ?? [];
  patch({ marked: m.includes(id) ? m.filter((x) => x !== id) : [...m, id] });
}
export const addTime = (sec: number) => patch({ used: Math.round(((running()?.used ?? 0) + sec) * 10) / 10 });
/** Alle Ergebnisse und die offene Prüfung löschen („Statistik zurücksetzen“). Die Wünsche fürs Einrichten bleiben. */
export const clearExams = () => exams.set({ ...exams.get(), running: null, done: [] });
export const discard = () => exams.set({ ...exams.get(), running: null });

export const leftOf = (a: Attempt) => (a.limit ? Math.max(0, a.limit - a.used) : null);

export function counts(a: Attempt) {
  const states = a.items.map((i) => stateOf(i, a.replies[i.id]));
  return { total: states.length, done: states.filter((s) => s === 'fertig').length, partial: states.filter((s) => s === 'angefangen').length, open: states.filter((s) => s === 'leer').length, states };
}

/** Abgeben: Was beantwortet ist, zählt. Danach lässt sich an den Antworten nichts mehr ändern. */
export function submit(timeUp = false, now = Date.now()): Attempt | null {
  const a = running();
  if (!a) return null;
  const done: Attempt = { ...a, endedAt: now, ...(timeUp ? { timeUp: true, used: a.limit } : {}), key: gradeKey.get() };
  exams.set({ ...exams.get(), running: null, done: newest([done, ...exams.get().done]) });
  const level = levelOf(getState().profile.xp);
  book(done);
  settle(done.id);
  // Level, Welten, Laufspuren und Trophäen gleich gutschreiben, nicht erst nach dem nächsten Lauf
  settleLearning(level);
  return find(done.id);
}

export const find = (id: string) => exams.get().done.find((a) => a.id === id) ?? null;
function put(a: Attempt) {
  const b = exams.get();
  exams.set({ ...b, done: b.done.map((x) => (x.id === a.id ? a : x)) });
}
export function remove(id: string): Attempt | null {
  const a = find(id);
  if (a) exams.set({ ...exams.get(), done: exams.get().done.filter((x) => x.id !== id) });
  return a;
}
export const restore = (a: Attempt) => exams.set({ ...exams.get(), done: newest([a, ...exams.get().done.filter((x) => x.id !== a.id)]) });

/** Nach der Abgabe: offene Frage selbst einschätzen oder eine Kurzantwort von Hand anerkennen. */
export function review(id: string, item: string, change: Pick<Reply, 'self' | 'accepted'>) {
  const a = find(id);
  const it = a?.items.find((i) => i.id === item);
  if (!a || !it) return;
  const was = a.replies[item]?.self;
  const r: Reply = { ...a.replies[item], ...change };
  put({ ...a, replies: { ...a.replies, [item]: r } });
  // Umentschieden zählt nur, wenn sich dadurch etwas ändert: Hin- und Hertippen macht aus einem Fehler nicht drei
  if (it.kind === 'offen' && change.self && (!was || (was === 'sicher') !== (change.self === 'sicher'))) {
    const p = it.parts[0];
    noteOpen({ id: p.id, subject: a.subject, topic: it.topic, prompt: it.prompt, model: it.model, terms: it.terms, level: it.level, ...(p.where ? { where: p.where } : {}) }, r.text ?? '', change.self === 'sicher', 'pruefung');
  }
  settle(id);
  settleLearning(levelOf(getState().profile.xp));
}

// ---------------------------------------------------------------- Auswertung

export interface TopicResult {
  id: string;
  points: number;
  max: number;
}
export interface Result {
  marks: Mark[];
  points: number;
  max: number;
  percent: number;
  grade: number;
  /** offene Fragen, die noch auf die eigene Einschätzung warten */
  pending: number;
  right: number;
  topics: TopicResult[];
}

export function resultOf(a: Attempt, key: GradeKey = a.key): Result {
  const marks = a.items.map((i) => mark(i, a.replies[i.id]));
  const points = marks.reduce((n, m) => n + m.points, 0);
  const max = marks.reduce((n, m) => n + m.max, 0);
  const percent = percentOf(points, max);
  const by = new Map<string, TopicResult>();
  a.items.forEach((it, i) => {
    const t = by.get(it.topic) ?? { id: it.topic, points: 0, max: 0 };
    t.points += marks[i].points;
    t.max += marks[i].max;
    by.set(it.topic, t);
  });
  return {
    marks,
    points,
    max,
    percent,
    grade: gradeFor(percent, key),
    pending: marks.filter((m) => m.pending).length,
    right: marks.filter((m) => m.points >= m.max).length,
    topics: [...by.values()].sort((x, y) => x.points / x.max - y.points / y.max || y.max - x.max),
  };
}

/** Antworten im Lernstand und in der Fehlerliste verbuchen – einmal je Versuch, erst nach der Abgabe. */
function book(a: Attempt) {
  if (a.booked) return;
  put({ ...a, booked: true });
  startAnswers();
  setOrigin('pruefung');
  const at = a.endedAt ?? Date.now();
  for (const it of a.items) {
    if (it.kind === 'offen') continue;
    const m = mark(it, a.replies[it.id]);
    const said = saidIn(it, a.replies[it.id]);
    it.parts.forEach((p, i) => {
      const ok = m.parts[i];
      // Nicht beantwortet heißt nicht falsch gelernt: Es zählt keine Punkte, steht aber nicht als Fehler da
      if (ok === null || ok === undefined) return;
      const r: AnswerRecord = {
        listId: p.listId ?? '',
        entryId: p.id,
        prompt: p.prompt,
        correctAnswer: p.answer,
        chosen: ok ? p.answer : said[i],
        correct: ok,
        asked: p.asked ?? 'term',
        at,
        subject: a.subject,
        topic: p.topic,
        level: p.level,
        ...(p.caption && !p.listId ? { caption: p.caption } : {}),
        ...(p.explain ? { explain: p.explain } : {}),
        ...(p.source ? { source: p.source } : {}),
        ...(p.where ? { where: p.where } : {}),
        ...(ok ? {} : { options: [p.answer, ...p.wrong] }),
      };
      recordAnswer(r);
    });
  }
  setOrigin('lauf');
}

let nameOf: (id: string) => string = (id) => id;
/** Anzeigenamen der Themen (kommt von der Oberfläche, die Listen und Material kennt) */
export const useNames = (fn: (id: string) => string) => void (nameOf = fn);

/** Sobald nichts mehr aussteht, kommt das Ergebnis auch zu den Prüfungen im Fortschritt. */
function settle(id: string) {
  const a = find(id);
  if (!a || a.listed) return;
  const r = resultOf(a);
  if (r.pending) return;
  put({ ...a, listed: true });
  addExam({ at: a.endedAt ?? Date.now(), subject: a.subject, title: a.title, total: a.items.length, correct: r.right, grade: r.grade, topics: r.topics.map((t) => ({ id: t.id, name: nameOf(t.id), total: t.max, correct: t.points })), points: r.points, maxPoints: r.max });
}
