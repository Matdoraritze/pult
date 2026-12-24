// Fragen für eine Runde: verbindet Fach, Themen und eigenes Material mit dem Lernstand im Speicher.
import { canSpeakLang } from '../vocab/speech';
import type { Question } from '../game/quiz';
import { canPlay, createQuizProvider } from '../ui/quiz-provider';
import { findList, findMaterial, getState, recordAnswer, setActiveList, setChoice, startAnswers } from '../vocab/store';
import type { AnswerRecord, Choice, VocabList, Direction } from '../vocab/types';
import { loadTasks, subject as subjectDef, topicById } from './faecher';
import { canPlayMaterial, KIND_NAMES, parseMaterialTopic, playable, topicOfCard, type Material } from './material';
import { createPicker, recordOf, toQuestion, type QuestionMeta, type QuizSession } from './quelle';
import type { Level, LevelChoice, SubjectId, Task, TaskSource } from './typen';

/** Karten eines Materials als Aufgaben, nach Themen getrennt (Fragen ohne Thema nach ihrer Art). */
export function materialSources(m: Material): TaskSource[] {
  const by = new Map<string, Task[]>();
  for (const c of m.cards) {
    if (!playable(c)) continue;
    const t: Task = {
      id: `m:${m.id}:${c.id}`,
      topic: topicOfCard(m, c),
      level: c.level,
      caption: m.name,
      prompt: c.prompt,
      answer: c.answer,
      wrong: c.wrong.filter((w) => w.trim() && w.trim() !== c.answer.trim()),
      ...(c.source ? { explain: c.source } : {}),
    };
    by.set(t.topic, [...(by.get(t.topic) ?? []), t]);
  }
  return [...by].map(([topic, tasks]) => ({ topic, tasks }));
}

/** Woraus gefragt wird, wenn man jetzt losläuft. */
export interface Content {
  subject: SubjectId;
  /** Name des Inhalts („Beispiel: Reisen & Alltag“, „Brüche, Prozentrechnung“) */
  title: string;
  list?: VocabList;
  material?: Material;
  topics: string[];
  ready: boolean;
  /** warum es noch nicht losgehen kann */
  missing?: string;
}

/** Inhalt aus der Auswahl der Startseite ermitteln. */
export function contentOf(choice: Choice): Content {
  const s = subjectDef(choice.subject);
  if (choice.subject === 'vokabeln') {
    const list = findList(getState().profile.activeListId) ?? getState().lists[0];
    return { subject: 'vokabeln', title: list?.name ?? 'Keine Liste', list, topics: [], ready: canPlay(list ?? null), ...(canPlay(list ?? null) ? {} : { missing: 'Drei Vokabeln fehlen noch' }) };
  }
  const m = findMaterial(choice.materials[choice.subject]);
  if (m) {
    const ok = canPlayMaterial(m);
    return { subject: choice.subject, title: m.name, material: m, topics: [], ready: ok, ...(ok ? {} : { missing: 'Zu wenige spielbare Fragen' }) };
  }
  if (!s.topics.length) return { subject: choice.subject, title: 'Eigenes Material', topics: [], ready: false, missing: 'Zuerst Seiten hinzufügen' };
  const topics = (choice.topics[choice.subject] ?? []).filter((id) => s.topics.some((t) => t.id === id));
  const all = !topics.length || topics.length === s.topics.length;
  const title = all ? 'Alle Themen' : topics.map((id) => topicById(id)!.name).join(', ');
  return { subject: choice.subject, title, topics: all ? [] : topics, ready: true };
}

/** Anzeigename eines Themas aus dem Lernstand („liste.…“, „mat.…“ oder eingebautes Thema); null = gibt es nicht mehr. */
export function topicName(id: string): { name: string; sub: string; subject: SubjectId } | null {
  if (id.startsWith('liste.')) {
    const l = findList(id.slice(6));
    return l && { name: l.name, sub: 'Vokabeln', subject: 'vokabeln' };
  }
  const mat = parseMaterialTopic(id);
  if (mat) {
    const m = findMaterial(mat.id);
    return m && { name: mat.section ? (m.topics?.find((s) => s.id === mat.section)?.title ?? 'Früheres Thema') : KIND_NAMES[mat.kind!], sub: m.name, subject: m.subject };
  }
  const t = topicById(id);
  return t ? { name: t.name, sub: subjectDef(id.split('.')[0] as SubjectId).name, subject: id.split('.')[0] as SubjectId } : null;
}

/** Auswahl so einstellen, dass genau dieses Thema drankommt (für „Üben“). */
export function chooseTopic(id: string): boolean {
  const t = topicName(id);
  if (!t) return false;
  const c = getState().profile.choice;
  const mat = parseMaterialTopic(id);
  if (t.subject === 'vokabeln') setActiveList(id.slice(6));
  setChoice({
    subject: t.subject,
    mode: 'lauf',
    materials: { ...c.materials, [t.subject]: mat?.id },
    ...(mat || t.subject === 'vokabeln' ? {} : { topics: { ...c.topics, [t.subject]: [id] } }),
  });
  return true;
}

export const lookups = {
  topicStats: (id: string) => getState().profile.topics[id],
  taskStats: (id: string) => getState().tasks[id],
};

/** Aufgabenquellen eines Inhalts laden (eingebaute Fächer kommen als eigene Datei nach). */
export async function sourcesOf(c: Content): Promise<readonly TaskSource[]> {
  if (c.material) return materialSources(c.material);
  if (c.subject === 'vokabeln') return [];
  return loadTasks(c.subject);
}

/** Tafeltext: Lange Antworten kürzt die Tafel an einer Wortgrenze; vollständig stehen sie in der Fragekarte. */
export const BOARD_MAX = 44;
export function boardLabels(answers: readonly string[]): string[] {
  const short = answers.map((a) => {
    if (a.length <= BOARD_MAX) return a;
    const cut = a.slice(0, BOARD_MAX - 1);
    return `${cut.slice(0, Math.max(24, cut.lastIndexOf(' '))).replace(/[,;:]$/, '')} …`;
  });
  return new Set(short).size === answers.length ? short : [...answers];
}

/** Im Hörmodus wird immer das Fremdwort gefragt – sonst gilt die eingestellte Richtung. */
function askDirection(list: VocabList): Direction {
  const { listen, direction } = getState().profile.settings;
  return listen && canSpeakLang(list.sourceLang) ? 'forward' : direction;
}

/** Laufend neue Fragen, die sich nach dem Lernstand richten (freier Lauf, Zeitrennen, Boss …). */
export async function createSession(c: Content, level: LevelChoice, rng: () => number = Math.random): Promise<QuizSession> {
  startAnswers();
  if (c.list) return createQuizProvider(c.list.id, askDirection(c.list), rng);
  const picker = createPicker({ subject: c.subject, sources: await sourcesOf(c), topics: c.topics, level, rng, ...lookups });
  const records: AnswerRecord[] = [];
  let index = 0;
  return {
    records,
    next() {
      const t = picker.next();
      return t && toQuestion(t, c.subject, index++, rng, getState().tasks[t.id]?.confusions, boardLabels);
    },
    answered(q, chosen, correct) {
      const rec = recordOf(q, chosen, correct, Date.now());
      picker.answered(rec.entryId, correct);
      records.push(rec);
      recordAnswer(rec);
    },
  };
}

/** Feste Zahl verschiedener Fragen im Voraus (Prüfung, Duell). */
export async function drawQuestions(c: Content, count: number, level: LevelChoice, rng: () => number = Math.random): Promise<Question[]> {
  const out: Question[] = [];
  const seen = new Set<string>();
  const add = (q: Question | null) => {
    if (!q) return false;
    const key = `${q.caption}|${q.prompt}`;
    if (seen.has(key)) return true;
    seen.add(key);
    out.push(q);
    return true;
  };
  if (c.list) {
    const provider = createQuizProvider(c.list.id, askDirection(c.list), rng);
    for (let i = 0; i < count * 6 && out.length < count; i++) if (!add(provider.next())) break;
  } else {
    const picker = createPicker({ subject: c.subject, sources: await sourcesOf(c), topics: c.topics, level, rng, ...lookups });
    for (let i = 0; i < count * 8 && out.length < count; i++) {
      const t = picker.next();
      if (!add(t && toQuestion(t, c.subject, out.length, rng, getState().tasks[t.id]?.confusions, boardLabels))) break;
    }
  }
  return out;
}

/** Prüfungsbogen: Alle Themen kommen gleich oft dran, von leicht bis schwer gemischt (oder auf der gewählten Stufe). */
export async function drawExam(c: Content, count: number, level: LevelChoice, rng: () => number = Math.random): Promise<Question[]> {
  if (c.list) return drawQuestions(c, count, level, rng);
  const sources = (await sourcesOf(c)).filter((s) => !c.topics.length || c.topics.includes(s.topic));
  const order = shuffled(sources, rng);
  // Der Lernstand einzelner Aufgaben zählt hier nicht mit: Geprüft wird, was dran war – nicht, was gerade schwerfällt
  const pickers = order.map((s) => ({ s, at: (lv: Level) => createPicker({ subject: c.subject, sources: [s], topics: [], level: lv, rng, topicStats: () => undefined, taskStats: () => undefined }), by: new Map<Level, ReturnType<typeof createPicker>>() }));
  const out: Question[] = [];
  const seen = new Set<string>();
  for (let i = 0, misses = 0; out.length < count && pickers.length && misses < pickers.length * 6; i++) {
    const p = pickers[i % pickers.length];
    const lv: Level = level === 'auto' ? EXAM_LEVELS[(i + Math.floor(i / pickers.length)) % EXAM_LEVELS.length] : level;
    if (!p.by.has(lv)) p.by.set(lv, p.at(lv));
    let added = false;
    for (let k = 0; k < 10 && !added; k++) {
      const t = p.by.get(lv)!.next();
      if (!t || seen.has(`${t.caption}|${t.prompt}`)) continue;
      seen.add(`${t.caption}|${t.prompt}`);
      out.push(toQuestion(t, c.subject, out.length, rng, undefined, boardLabels));
      added = true;
    }
    misses = added ? 0 : misses + 1;
  }
  return out;
}
const EXAM_LEVELS: readonly Level[] = [1, 2, 2, 1, 3];

export function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Fehler üben: jede Frage so oft, bis sie einmal richtig war. */
export function practiceSession(questions: readonly Question[], rng: () => number = Math.random): QuizSession {
  startAnswers();
  const records: AnswerRecord[] = [];
  const queue = shuffled(questions, rng);
  return {
    records,
    next: () => {
      const q = queue.shift();
      return q ? remix(q, rng) : null;
    },
    answered(q, chosen, correct) {
      const rec = recordOf(q, chosen, correct, Date.now());
      records.push(rec);
      recordAnswer(rec);
      if (!correct) queue.push(q);
    },
  };
}

/** Dieselbe Frage mit neu verteilten Antworten. */
export function remix(q: Question, rng: () => number): Question {
  const order = shuffled([0, 1, 2], rng);
  const meta = q.meta as QuestionMeta;
  return { ...q, answers: order.map((i) => q.answers[i]), correctIndex: order.indexOf(q.correctIndex), meta: { ...meta, full: order.map((i) => meta.full[i]) } };
}

/** Vorher festgelegte Fragen der Reihe nach stellen. @param learn  Antworten im Lernstand verbuchen */
export function fixedSession(questions: readonly Question[], learn = true): QuizSession {
  startAnswers();
  const records: AnswerRecord[] = [];
  let i = 0;
  return {
    records,
    next: () => questions[i++] ?? null,
    answered(q, chosen, correct) {
      const rec = recordOf(q, chosen, correct, Date.now());
      records.push(rec);
      if (learn) recordAnswer(rec);
    },
  };
}
