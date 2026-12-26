// Liefert dem Spiel die Fragen: wählt die nächste Vokabel (Lernstand), baut drei Antworten und speichert jede Antwort.
import type { Question } from '../game/quiz';
import { buildOptions, type Asked } from '../vocab/distractors';
import { questionCaption } from '../vocab/languages';
import { pickEntry } from '../vocab/srs';
import { findList, recordAnswer } from '../vocab/store';
import { answerKey, gateLabel } from '../vocab/text';
import { recordOf, type QuestionMeta, type QuizSession } from '../lernen/quelle';
import type { AnswerRecord, Direction, VocabEntry, VocabList } from '../vocab/types';

export type { QuestionMeta, QuizSession };

/** Wie viele Vokabeln mit unterschiedlicher Bedeutung hat die Liste? Für eine Frage braucht es mindestens drei. */
export function distinctAnswers(list: VocabList | null, side: 'translation' | 'term' = 'translation'): number {
  if (!list) return 0;
  const keys = new Set<string>();
  for (const e of list.entries) {
    const k = answerKey(side === 'translation' ? e.translation : e.term);
    if (k) keys.add(k);
  }
  return keys.size;
}

export const MIN_ENTRIES = 3;

export function canPlay(list: VocabList | null): boolean {
  return distinctAnswers(list, 'translation') >= MIN_ENTRIES && distinctAnswers(list, 'term') >= MIN_ENTRIES;
}

/** Tor-Beschriftungen: gekürzt, solange sie unterscheidbar bleiben – sonst die vollen Texte. */
export function labelsFor(answers: string[]): string[] {
  const short = answers.map((a) => gateLabel(a));
  const keys = new Set(short.map(answerKey));
  return keys.size === answers.length ? short : answers.map((a) => a.trim());
}

/** Frage zu einem bestimmten Wort; null, wenn die Liste dafür keine passenden falschen Antworten hergibt */
function questionFor(list: VocabList, entry: VocabEntry, asked: Asked, index: number, rng: () => number): Question | null {
  const opts = buildOptions(entry, list.entries, asked, rng);
  if (!opts) return null;
  const prompt = asked === 'term' ? entry.term : entry.translation;
  const meta: QuestionMeta = { subject: 'vokabeln', topic: `liste.${list.id}`, listId: list.id, entryId: entry.id, asked, index, full: opts.answers };
  return {
    caption: questionCaption(list.sourceLang, asked, prompt),
    prompt,
    answers: labelsFor(opts.answers),
    correctIndex: opts.correctIndex,
    lang: asked === 'term' ? list.targetLang : list.sourceLang,
    promptLang: asked === 'term' ? list.sourceLang : list.targetLang,
    meta,
  };
}

/** Übungsfragen zu genau diesen Wörtern, in der eingestellten Richtung (gemischt: abwechselnd) */
export function questionsFor(list: VocabList, entries: readonly VocabEntry[], direction: Direction, rng: () => number = Math.random): Question[] {
  const sideOf = (i: number): Asked => (direction === 'forward' ? 'term' : direction === 'reverse' ? 'translation' : i % 2 ? 'translation' : 'term');
  return entries.map((e, i) => questionFor(list, e, sideOf(i), i, rng)).filter((q): q is Question => !!q);
}

export function createQuizProvider(listId: string, direction: Direction, rng: () => number = Math.random): QuizSession {
  const recent: string[] = [];
  const wrongThisRun = new Map<string, number>();
  const records: AnswerRecord[] = [];
  let index = 0;
  let lastAsked: Asked = 'translation';

  const nextAsked = (): Asked => {
    if (direction === 'forward') return 'term';
    if (direction === 'reverse') return 'translation';
    // gemischt: meist abwechselnd, gelegentlich zweimal dieselbe Richtung
    lastAsked = rng() < 0.75 ? (lastAsked === 'term' ? 'translation' : 'term') : lastAsked;
    return lastAsked;
  };

  return {
    records,
    next(): Question | null {
      const list = findList(listId);
      if (!list || list.entries.length < MIN_ENTRIES) return null;
      const asked = nextAsked();
      // einige Versuche: manche Wörter haben keine passenden Ablenker (z. B. alle Bedeutungen gleich)
      const exclude = new Set<string>();
      for (let attempt = 0; attempt < 6; attempt++) {
        const pool = exclude.size ? list.entries.filter((e) => !exclude.has(e.id)) : list.entries;
        const entry = pickEntry(pool, { recent, wrongThisRun, questionIndex: index, rng });
        if (!entry) return null;
        const q = questionFor(list, entry, asked, index, rng);
        if (!q) {
          exclude.add(entry.id);
          continue;
        }
        recent.push(entry.id);
        if (recent.length > 12) recent.shift();
        index++;
        return q;
      }
      return null;
    },
    answered(q, chosenIndex, correct) {
      const m = q.meta as QuestionMeta;
      if (!m) return;
      if (!correct) wrongThisRun.set(m.entryId, m.index);
      else wrongThisRun.delete(m.entryId);
      const rec = recordOf(q, chosenIndex, correct, Date.now());
      records.push(rec);
      recordAnswer(rec);
    },
  };
}
