// Duell: zwei Läufe mit denselben Fragen auf derselben Strecke – nacheinander an einem Gerät oder über einen Link.
// Der Link enthält alles (Fragen, Strecke, Ergebnis der ersten Person); es gibt keinen Server.
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { Question } from '../game/quiz';
import { SUBJECTS, topicById } from '../lernen/faecher';
import type { QuestionMeta } from '../lernen/quelle';
import type { SubjectId } from '../lernen/typen';
import { WORLDS, type WorldId } from './welten';

export interface DuelRun {
  name: string;
  correct: number;
  score: number;
  coins: number;
  /** gewählte Antwort je Frage (0–2, – = nicht beantwortet) */
  chosen: string;
}

export interface Duel {
  subject: SubjectId;
  title: string;
  world: WorldId;
  seed: number;
  questions: Question[];
  names: [string, string];
  runs: [DuelRun | null, DuelRun | null];
  /** per Link: Die andere Person läuft auf ihrem eigenen Gerät */
  remote: boolean;
  /** auf diesem Gerät eröffnet oder schon entschieden (sonst kam die Herausforderung über einen Link) */
  mine: boolean;
  /** wer auf diesem Gerät als Nächstes läuft */
  turn: 0 | 1;
}

/** Mehr richtige Antworten gewinnen; bei Gleichstand entscheiden die Punkte des Laufs. */
export function winner(a: DuelRun, b: DuelRun): 0 | 1 | null {
  if (a.correct !== b.correct) return a.correct > b.correct ? 0 : 1;
  if (a.score !== b.score) return a.score > b.score ? 0 : 1;
  return null;
}

const VERSION = 1;
const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);
const int = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);

const packRun = (r: DuelRun | null) => (r ? [r.name, r.correct, r.score, r.coins, r.chosen] : 0);
function unpackRun(v: unknown, count: number): DuelRun | null {
  if (!Array.isArray(v)) return null;
  const chosen = clip(v[4], count);
  if (!/^[012-]*$/.test(chosen)) return null;
  return { name: clip(v[0], 20) || 'Spieler', correct: int(v[1], count), score: int(v[2], 1e7), coins: int(v[3], 1e6), chosen };
}

/** Duell als Text für die Adresse */
export function encodeDuel(d: Duel): string {
  const texts: string[] = [];
  // Gleiches („Berechne“, „Hauptstadt von“) steht nur einmal im Link
  const ref = (t: string) => {
    const i = texts.indexOf(t);
    return i >= 0 ? i : texts.push(t) - 1;
  };
  const questions = d.questions.map((q) => {
    const m = q.meta as QuestionMeta;
    const builtin = !!topicById(m.topic);
    return [ref(q.caption), q.prompt, q.answers, m.full.join('\n') === q.answers.join('\n') ? 0 : m.full, q.correctIndex, ref(q.promptLang ?? ''), ref(q.lang ?? ''), builtin ? ref(m.topic) : -1, builtin ? m.entryId : '', m.level ?? 0, m.explain ?? ''];
  });
  const data = [VERSION, SUBJECTS.findIndex((s) => s.id === d.subject), d.title, WORLDS.findIndex((w) => w.id === d.world), d.seed, questions, packRun(d.runs[0]), packRun(d.runs[1]), texts];
  return compressToEncodedURIComponent(JSON.stringify(data));
}

/** Link lesen. Unvollständiges oder Unbekanntes ergibt null (z. B. ein abgeschnittener Link). */
export function decodeDuel(code: string): Duel | null {
  try {
    const data = JSON.parse(decompressFromEncodedURIComponent(code.trim()) ?? '') as unknown[];
    if (!Array.isArray(data) || data[0] !== VERSION) return null;
    const subject = SUBJECTS[data[1] as number]?.id;
    const world = WORLDS[data[3] as number]?.id;
    const texts = data[8] as unknown[];
    const list = data[5] as unknown[][];
    if (!subject || !world || !Array.isArray(texts) || !Array.isArray(list) || list.length < 3 || list.length > 30) return null;
    const text = (i: unknown, n = 160) => clip(texts[i as number], n);
    const questions = list.map((q, index): Question => {
      const answers = (q[2] as unknown[]).map((a) => clip(a, 160));
      const full = Array.isArray(q[3]) ? q[3].map((a) => clip(a, 200)) : answers;
      const correctIndex = int(q[4], 2);
      if (answers.length !== 3 || full.length !== 3 || new Set(answers).size !== 3 || !clip(q[1], 1)) throw new Error('Frage unvollständig');
      const topic = (q[7] as number) >= 0 ? text(q[7], 60) : '';
      const level = int(q[9], 3);
      const meta: QuestionMeta = {
        subject,
        topic: topicById(topic) ? topic : '',
        entryId: topicById(topic) ? clip(q[8], 80) : '',
        listId: '',
        asked: 'term',
        index,
        full,
        ...(level ? { level: level as 1 | 2 | 3 } : {}),
        ...(q[10] ? { explain: clip(q[10], 400) } : {}),
      };
      return { caption: text(q[0]), prompt: clip(q[1], 200), answers, correctIndex, promptLang: text(q[5], 5) || undefined, lang: text(q[6], 5) || undefined, meta };
    });
    const a = unpackRun(data[6], questions.length);
    const b = unpackRun(data[7], questions.length);
    if (!a) return null;
    return { subject, title: clip(data[2], 60), world, seed: int(data[4], 2 ** 32), questions, names: [a.name, b?.name ?? ''], runs: [a, b], remote: true, mine: !!b, turn: 1 };
  } catch {
    return null;
  }
}
