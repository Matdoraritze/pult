import { beforeEach, describe, expect, it } from 'vitest';
import { dueMistakes, dueText, isDue, mistakeKey, mistakes, noteOpen, openMistakes, questionOfMistake, removeMistakes, restoreMistakes, RIGHT_TO_LEARN, setOrigin, withMistake, withSuccess, type Mistake } from '../../src/lernen/fehler';
import type { QuestionMeta } from '../../src/lernen/quelle';
import { flushShelves } from '../../src/vocab/ablage';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { exportBackup, flush, getState, importBackup, initStore, recordAnswer } from '../../src/vocab/store';
import type { AnswerRecord } from '../../src/vocab/types';

const DAY = 86_400_000;
const T = new Date(2026, 4, 11, 15).getTime();
const rec = (o: Partial<AnswerRecord> = {}): AnswerRecord => ({
  listId: '',
  entryId: 'bio.zellen:kern',
  prompt: 'Steuert die Zelle',
  correctAnswer: 'Zellkern',
  chosen: 'Ribosom',
  correct: false,
  asked: 'term',
  at: T,
  subject: 'bio',
  topic: 'bio.zellen',
  caption: 'Welcher Zellbestandteil ist gemeint?',
  explain: 'Im Zellkern liegt die DNA.',
  options: ['Ribosom', 'Zellkern', 'Zellwand'],
  ...o,
});

let kv: KV;
beforeEach(async () => {
  kv = memoryKv();
  await initStore(kv);
  setOrigin('lauf');
});
const reload = async () => {
  await flush();
  await flushShelves();
  await initStore(kv);
};

describe('Fehlerliste', () => {
  it('eine falsche Antwort landet einmal in der Liste, der zweite Fehler zählt nur hoch', () => {
    recordAnswer(rec());
    recordAnswer(rec({ chosen: 'Zellwand', at: T + 1000 }));
    const { items } = mistakes.get();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ prompt: 'Steuert die Zelle', answer: 'Zellkern', chosen: 'Zellwand', count: 2, from: 'lauf', right: 0 });
    expect(items[0].wrong).toEqual(['Ribosom', 'Zellwand']);
    expect(isDue(items[0], T + 1000)).toBe(true);
  });

  it('richtige Antworten auf andere Fragen ändern nichts', () => {
    recordAnswer(rec({ correct: true, chosen: 'Zellkern' }));
    expect(mistakes.get().items).toHaveLength(0);
  });

  it('abends geübt: am nächsten Tag ist die Frage schon mittags dran, nicht erst zur selben Uhrzeit', () => {
    const evening = new Date(2026, 4, 4, 20).getTime();
    const items = withSuccess(withMistake([], rec({ at: evening }), 'lauf'), mistakeKey(rec()), evening + 60_000)!;
    expect(dueText(items[0], new Date(2026, 4, 4, 23, 59).getTime())).toBe('morgen wieder');
    const noon = new Date(2026, 4, 5, 12).getTime();
    expect(isDue(items[0], noon)).toBe(true);
    expect(dueText(items[0], noon)).toBe('jetzt dran');
    expect(dueMistakes(items, noon)).toHaveLength(1);
  });

  it('nach drei richtigen Wiederholungen an verschiedenen Tagen ist die Frage gelernt', () => {
    let items = withMistake([], rec(), 'lauf');
    const key = items[0].key;
    items = withSuccess(items, key, T + 60_000)!;
    expect(items[0]).toMatchObject({ right: 1 });
    expect(isDue(items[0], T + 120_000)).toBe(false);
    expect(dueText(items[0], T + 120_000)).toBe('morgen wieder');
    // Am selben Tag zählt es nicht noch einmal
    expect(withSuccess(items, key, T + 3_600_000)).toBeNull();
    items = withSuccess(items, key, T + DAY + 60_000)!;
    expect(items[0].right).toBe(2);
    expect(dueText(items[0], T + DAY + 60_000)).toBe('in 3 Tagen');
    items = withSuccess(items, key, T + 4 * DAY + 120_000)!;
    expect(items[0].right).toBe(RIGHT_TO_LEARN);
    expect(items[0].done).toBeTruthy();
    expect(openMistakes(items)).toHaveLength(0);
    expect(dueText(items[0], T)).toBe('gelernt');
  });

  it('geht sie später wieder daneben, steht sie wieder an', () => {
    let items = withMistake([], rec(), 'lauf');
    for (const d of [0, 1, 4]) items = withSuccess(items, items[0].key, T + d * DAY + 1)!;
    items = withMistake(items, rec({ at: T + 9 * DAY }), 'quiz');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ count: 2, right: 0, from: 'quiz' });
    expect(items[0].done).toBeUndefined();
    expect(isDue(items[0], T + 9 * DAY)).toBe(true);
  });

  it('Pausen kosten nichts: Eine fällige Frage bleibt fällig, der Stand bleibt', () => {
    let items = withMistake([], rec(), 'lauf');
    items = withSuccess(items, items[0].key, T)!;
    expect(items[0].right).toBe(1);
    expect(isDue(items[0], T + 90 * DAY)).toBe(true);
    expect(dueMistakes(items, T + 90 * DAY)[0].right).toBe(1);
  });

  it('Rechenaufgaben derselben Art sind verschiedene Fragen', () => {
    const a = rec({ entryId: 'mathe.grund:plus', subject: 'mathe', topic: 'mathe.grund', prompt: '3 + 4', correctAnswer: '7' });
    expect(mistakeKey(a)).not.toBe(mistakeKey({ ...a, prompt: '5 + 6' }));
    expect(mistakeKey(rec())).toBe(mistakeKey(rec({ prompt: 'anders' })));
  });

  it('offene Fragen: Die eigene Einschätzung entscheidet', () => {
    const q = { id: 'offen:1', subject: 'bio' as const, topic: 'bio.zellen', prompt: 'Erkläre „Osmose“.', model: 'Wasser wandert durch eine Membran.', terms: ['Wasser', 'Membran'], level: 1 as const };
    noteOpen(q, 'Weiß ich nicht genau', false, 'muendlich', T);
    const m = mistakes.get().items[0];
    expect(m).toMatchObject({ open: ['Wasser', 'Membran'], from: 'muendlich', answer: 'Wasser wandert durch eine Membran.' });
    expect(questionOfMistake(m, 0)).toBeNull();
    noteOpen(q, 'Wasser geht durch die Membran', true, 'muendlich', T + 1);
    expect(mistakes.get().items[0].right).toBe(1);
  });

  it('wird wieder zur Frage mit drei Antworten – ohne falsche Antworten nicht', () => {
    const m = withMistake([], rec(), 'lauf')[0];
    const q = questionOfMistake(m, 4)!;
    expect(q.answers).toEqual(['Zellkern', 'Ribosom', 'Zellwand']);
    expect(q.correctIndex).toBe(0);
    expect(q.meta as QuestionMeta).toMatchObject({ entryId: 'bio.zellen:kern', index: 4, explain: 'Im Zellkern liegt die DNA.' });
    expect(questionOfMistake({ ...m, wrong: ['Ribosom'] }, 0)).toBeNull();
  });

  it('Vokabelfehler fragen wie im Lauf: Einleitung und Sprachen kommen aus der Liste', () => {
    const word = { ...withMistake([], rec(), 'lauf')[0], subject: 'vokabeln' as const, caption: undefined, prompt: 'to learn' };
    const list = { sourceLang: 'en' as const, targetLang: 'de' as const };
    expect(questionOfMistake({ ...word, asked: 'term' }, 0, list)).toMatchObject({ caption: 'Was bedeutet das englische Wort', promptLang: 'en', lang: 'de' });
    expect(questionOfMistake({ ...word, asked: 'translation' }, 0, list)).toMatchObject({ caption: 'Wie heißt das auf Englisch?', promptLang: 'de', lang: 'en' });
    // Liste gelöscht: neutral statt gar nichts
    expect(questionOfMistake({ ...word, asked: 'term' }, 0)!.caption).toBe('Was bedeutet das Wort');
  });

  it('entfernen und zurückholen', () => {
    recordAnswer(rec());
    recordAnswer(rec({ entryId: 'x', prompt: 'Andere', at: T + 5 }));
    const gone = removeMistakes([mistakes.get().items[0].key]);
    expect(gone).toHaveLength(1);
    expect(mistakes.get().items).toHaveLength(1);
    restoreMistakes(gone);
    expect(mistakes.get().items.map((m) => m.last)).toEqual([T + 5, T]);
  });

  it('bleibt nach dem Neuladen und steckt in der Sicherung', async () => {
    recordAnswer(rec());
    await reload();
    expect(mistakes.get().items[0].prompt).toBe('Steuert die Zelle');
    const text = exportBackup();
    await initStore(memoryKv());
    expect(mistakes.get().items).toHaveLength(0);
    importBackup(text);
    expect(mistakes.get().items).toHaveLength(1);
  });

  it('übernimmt beim ersten Start die bisherigen Fehler, aber nur, was noch nicht sitzt', async () => {
    recordAnswer(rec());
    recordAnswer(rec({ entryId: 'bio.zellen:wand', prompt: 'Gibt der Pflanzenzelle feste Form', correctAnswer: 'Zellwand' }));
    recordAnswer(rec({ entryId: 'bio.zellen:wand', prompt: 'Gibt der Pflanzenzelle feste Form', correctAnswer: 'Zellwand', chosen: 'Zellwand', correct: true }));
    await flush();
    await flushShelves();
    // Stand einer älteren Fassung: Fehler im Spielstand, aber noch keine Liste
    const old = memoryKv();
    for (const k of await kv.keys()) if (!k.includes('fehlerliste')) await old.set(k, await kv.get(k));
    await initStore(old);
    expect(getState().profile.mistakes).toHaveLength(2);
    expect(mistakes.get().items.map((m) => m.answer)).toEqual(['Zellkern']);
    expect(mistakes.get().seeded).toBe(true);
  });

  it('unlesbare Einträge fallen heraus, der Rest bleibt', () => {
    const good = withMistake([], rec(), 'lauf')[0];
    mistakes.set({ items: [good], seeded: true });
    expect(mistakes.get().items[0] as Mistake).toEqual(good);
  });
});
