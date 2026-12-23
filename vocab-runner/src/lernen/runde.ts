// Fragen für eine Runde: verbindet Fach, Themen und eigenes Material mit dem Lernstand im Speicher.
import type { Question } from '../game/quiz';
import { canPlay, createQuizProvider } from '../ui/quiz-provider';
import { findList, findMaterial, getState, recordAnswer, startAnswers } from '../vocab/store';
import type { AnswerRecord, Choice, VocabList } from '../vocab/types';
import { loadTasks, subject as subjectDef, topicById } from './faecher';
import { canPlayMaterial, KIND_NAMES, parseMaterialTopic, playable, topicOfCard, type CardKind, type Material } from './material';
import { createPicker, recordOf, toQuestion, type QuizSession } from './quelle';
import type { LevelChoice, SubjectId, Task, TaskSource } from './typen';

/** Karten eines Materials als Aufgaben, nach Art getrennt (jede Art ist ein eigenes Thema im Lernstand). */
export function materialSources(m: Material): TaskSource[] {
  const by = new Map<CardKind, Task[]>();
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
    by.set(c.kind, [...(by.get(c.kind) ?? []), t]);
  }
  return [...by].map(([kind, tasks]) => ({ topic: `mat.${m.id}.${kind}`, tasks }));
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
    return m && { name: KIND_NAMES[mat.kind] ?? mat.kind, sub: m.name, subject: m.subject };
  }
  const t = topicById(id);
  return t ? { name: t.name, sub: subjectDef(id.split('.')[0] as SubjectId).name, subject: id.split('.')[0] as SubjectId } : null;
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

/** Laufend neue Fragen, die sich nach dem Lernstand richten (freier Lauf, Zeitrennen, Boss …). */
export async function createSession(c: Content, level: LevelChoice, rng: () => number = Math.random): Promise<QuizSession> {
  startAnswers();
  if (c.list) return createQuizProvider(c.list.id, getState().profile.settings.direction, rng);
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
    const provider = createQuizProvider(c.list.id, getState().profile.settings.direction, rng);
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
