import { describe, expect, it } from 'vitest';
import { questionsFor } from '../../src/ui/quiz-provider';
import type { QuestionMeta } from '../../src/lernen/quelle';
import type { VocabEntry, VocabList, WordStats } from '../../src/vocab/types';
import { FRESH_DAYS, agoText, faded, fading } from '../../src/vocab/verblassen';

const DAY = 86_400_000;
const NOW = 1_760_000_000_000;
const st = (box: number, days: number, more: Partial<WordStats> = {}): WordStats => ({ box, seen: 3, correct: 2, wrong: 1, streak: 1, lastSeen: NOW - days * DAY, ...more });

describe('Verblassende Wörter', () => {
  it('neue Wörter und solche ohne bekannten Zeitpunkt verblassen nicht', () => {
    expect(fading(undefined, NOW)).toBe(0);
    expect(fading(st(0, 900, { seen: 0 }), NOW)).toBe(0);
    expect(fading(st(2, 0, { lastSeen: 0 }), NOW)).toBe(0);
    // Uhr des Geräts verstellt: Zeitpunkt in der Zukunft
    expect(fading(st(2, -5), NOW)).toBe(0);
  });

  it('bleibt je nach Lernstand länger frisch und verblasst dann stetig bis zum Ende', () => {
    FRESH_DAYS.forEach((d, box) => {
      expect(fading(st(box, d), NOW)).toBe(0);
      const mid = fading(st(box, d * 2.5), NOW);
      expect(mid).toBeCloseTo(0.5, 5);
      expect(fading(st(box, d * 4), NOW)).toBeCloseTo(1, 5);
      expect(fading(st(box, d * 90), NOW)).toBe(1);
    });
    expect(fading(st(5, 20), NOW)).toBe(0);
    expect(fading(st(1, 20), NOW)).toBe(1);
  });

  it('nach der Übung ist ein Wort wieder frisch', () => {
    expect(fading(st(3, 0), NOW)).toBe(0);
  });

  it('sortiert das blasseste zuerst und lässt frische weg', () => {
    const e = (id: string, s?: WordStats): VocabEntry => ({ id, term: id, translation: id, createdAt: 0, stats: s });
    expect(faded([e('frisch', st(1, 1)), e('etwas', st(1, 6)), e('neu'), e('ganz', st(1, 60))], NOW).map((x) => x.id)).toEqual(['ganz', 'etwas']);
  });

  it('sagt, wie lange es her ist', () => {
    expect([0.2, 1.5, 23, 70, 800].map((d) => agoText(NOW - d * DAY, NOW))).toEqual(['heute', 'gestern', 'vor 23 Tagen', 'vor 2 Monaten', 'vor 2 Jahren']);
  });
});

describe('Auffrischen', () => {
  const words = [['apple', 'Apfel'], ['house', 'Haus'], ['tree', 'Baum'], ['river', 'Fluss'], ['cloud', 'Wolke']];
  const list: VocabList = { id: 'l', name: 'Test', sourceLang: 'en', targetLang: 'de', createdAt: 0, updatedAt: 0, entries: words.map(([term, translation], i) => ({ id: `${i}`, term, translation, createdAt: 0 })) };

  it('fragt genau diese Wörter in der eingestellten Richtung', () => {
    const pick = [list.entries[3], list.entries[1]];
    const forward = questionsFor(list, pick, 'forward');
    expect(forward.map((q) => [q.prompt, q.answers[q.correctIndex]])).toEqual([['river', 'Fluss'], ['house', 'Haus']]);
    expect(forward.map((q) => (q.meta as QuestionMeta).entryId)).toEqual(['3', '1']);
    expect(questionsFor(list, pick, 'reverse').map((q) => q.prompt)).toEqual(['Fluss', 'Haus']);
    expect(questionsFor(list, pick, 'mixed').map((q) => q.prompt)).toEqual(['river', 'Haus']);
    for (const q of forward) expect(new Set(q.answers).size).toBe(3);
  });
});
