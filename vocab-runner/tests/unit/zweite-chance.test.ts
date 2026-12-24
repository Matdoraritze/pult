// Zweite Chance: Falsch beantwortete Fragen kommen in derselben Runde noch einmal – genau einmal und nicht sofort.
import { describe, expect, it } from 'vitest';
import type { Question } from '../../src/game/quiz';
import { withRetry, type QuestionMeta, type QuizSession } from '../../src/lernen/quelle';

/** Fragen q1, q2, … oder die vorgegebenen Kennungen */
function source(ids?: string[]): QuizSession {
  let n = 0;
  return {
    records: [],
    next: (): Question => {
      const id = ids ? ids[n % ids.length] : `q${n + 1}`;
      n++;
      return { caption: '', prompt: id, answers: ['a', 'b', 'c'], correctIndex: 0, meta: { entryId: id, asked: 'term' } as QuestionMeta };
    },
    answered() {},
  };
}

/** Beantwortet `count` Fragen; `wrong` nennt die falschen Stellen (ab 1) */
function play(s: QuizSession, count: number, wrong: number[]) {
  return Array.from({ length: count }, (_, i) => {
    const q = s.next()!;
    s.answered(q, 0, !wrong.includes(i + 1));
    return `${q.prompt}${q.again ? '!' : ''}`;
  });
}

describe('Zweite Chance', () => {
  it('kommt nach zwei anderen Fragen wieder', () => {
    expect(play(withRetry(source()), 7, [2])).toEqual(['q1', 'q2', 'q3', 'q4', 'q2!', 'q5', 'q6']);
  });

  it('mehrere Fehler kommen der Reihe nach wieder', () => {
    const got = play(withRetry(source()), 9, [1, 2]);
    expect(got.filter((x) => x.endsWith('!'))).toEqual(['q1!', 'q2!']);
    expect(new Set(got.map((x) => x.replace('!', ''))).size).toBe(7);
  });

  it('nur eine zweite Chance je Fehler', () => {
    expect(play(withRetry(source()), 12, [1, 4]).filter((x) => x.startsWith('q1') && x.length <= 3 && x.replace('!', '') === 'q1')).toEqual(['q1', 'q1!']);
  });

  it('kommt der Fragenwähler früher darauf zurück, wartet sie trotzdem', () => {
    expect(play(withRetry(source(['a', 'b', 'a', 'c', 'd', 'e'])), 5, [1])).toEqual(['a', 'b', 'c', 'a!', 'd']);
  });

  it('gibt es nur zwei Fragen, kommt die zweite Chance eben früher', () => {
    expect(play(withRetry(source(['a', 'b'])), 4, [1]).slice(0, 2)).toEqual(['a', 'b']);
    expect(play(withRetry(source(['a', 'b'])), 5, [1]).filter((x) => x.endsWith('!'))).toEqual(['a!']);
  });

  it('nach der zweiten Chance kommt dieselbe Frage nicht gleich noch einmal', () => {
    const got = play(withRetry(source(['a', 'b', 'c', 'a', 'd', 'e', 'f'])), 7, [1]);
    expect(got.slice(0, 5)).toEqual(['a', 'b', 'c', 'a!', 'd']);
  });

  it('gibt es nur eine einzige Frage, geht es trotzdem weiter', () => {
    expect(play(withRetry(source(['a'])), 5, [1]).map((x) => x.replace('!', ''))).toEqual(['a', 'a', 'a', 'a', 'a']);
  });

  it('die Antworten werden vor dem zweiten Mal neu gemischt', () => {
    let mixed = 0;
    const s = withRetry(source(), (q) => (mixed++, { ...q, prompt: `${q.prompt}*` }));
    play(s, 6, [1]);
    expect(mixed).toBe(6);
  });
});
