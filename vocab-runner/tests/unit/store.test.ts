import { beforeEach, describe, expect, it } from 'vitest';
import { canPlay, createQuizProvider, labelsFor } from '../../src/ui/quiz-provider';
import { memoryKv, type KV } from '../../src/vocab/kv';
import {
  addEntries,
  createList,
  deleteEntries,
  deleteList,
  exportBackup,
  findList,
  finishRun,
  flush,
  getState,
  importBackup,
  initStore,
  restoreEntries,
  swapListSides,
  updateEntry,
} from '../../src/vocab/store';
import { answerKey } from '../../src/vocab/text';

let kv: KV;
beforeEach(async () => {
  kv = memoryKv();
  await initStore(kv);
});

const run = (score: number, coins = 5) => ({ score, coins, distance: 100, durationSec: 30, correct: 1, wrong: 0, bestStreak: 1, answers: [], listId: null, endedAt: 0 });

describe('Speicher', () => {
  it('erster Start: Beispielliste ist da und aktiv', () => {
    const s = getState();
    expect(s.ready).toBe(true);
    expect(s.lists).toHaveLength(1);
    expect(s.lists[0].entries.length).toBeGreaterThanOrEqual(30);
    expect(s.profile.activeListId).toBe(s.lists[0].id);
    expect(canPlay(s.lists[0])).toBe(true);
  });

  it('Listen und Vokabeln überstehen einen Neustart', async () => {
    const l = createList('Französisch', 'fr', 'de');
    expect(addEntries(l.id, [{ term: 'la gare', translation: 'der Bahnhof' }, { term: ' le quai ', translation: 'der Bahnsteig' }])).toBe(2);
    await flush();
    await initStore(kv); // wie ein neuer Seitenaufruf
    const again = findList(l.id)!;
    expect(again.name).toBe('Französisch');
    expect(again.sourceLang).toBe('fr');
    expect(again.entries.map((e) => [e.term, e.translation])).toEqual([
      ['la gare', 'der Bahnhof'],
      ['le quai', 'der Bahnsteig'],
    ]);
  });

  it('Doppelte und leere Einträge werden übersprungen', () => {
    const l = createList('Test');
    expect(addEntries(l.id, [{ term: 'apple', translation: 'Apfel' }, { term: 'Apple', translation: 'apfel' }, { term: 'x', translation: ' ' }])).toBe(1);
    expect(findList(l.id)!.entries).toHaveLength(1);
  });

  it('Bearbeiten, Löschen und Wiederherstellen', () => {
    const l = createList('Test');
    addEntries(l.id, [{ term: 'apple', translation: 'Apfel' }, { term: 'pear', translation: 'Birne' }]);
    const [a, b] = findList(l.id)!.entries;
    updateEntry(l.id, a.id, { translation: '  der Apfel ' });
    expect(findList(l.id)!.entries[0].translation).toBe('der Apfel');
    updateEntry(l.id, a.id, { term: '' }); // leer → bleibt
    expect(findList(l.id)!.entries[0].term).toBe('apple');
    deleteEntries(l.id, [a.id]);
    expect(findList(l.id)!.entries.map((e) => e.id)).toEqual([b.id]);
    restoreEntries(l.id, [{ ...a, translation: 'der Apfel' }]);
    expect(findList(l.id)!.entries.map((e) => e.id)).toEqual([a.id, b.id]);
  });

  it('Seiten tauschen tauscht Wörter und Sprachen', () => {
    const l = createList('Test', 'en', 'de');
    addEntries(l.id, [{ term: 'apple', translation: 'Apfel' }]);
    swapListSides(l.id);
    const s = findList(l.id)!;
    expect([s.sourceLang, s.targetLang]).toEqual(['de', 'en']);
    expect([s.entries[0].term, s.entries[0].translation]).toEqual(['Apfel', 'apple']);
  });

  it('Liste löschen wechselt die aktive Liste', async () => {
    const first = getState().lists[0];
    const l = createList('Zweite');
    deleteList(first.id);
    expect(getState().profile.activeListId).toBe(l.id);
    await flush();
    await initStore(kv);
    expect(getState().lists.map((x) => x.id)).toEqual([l.id]);
  });

  it('Rekord, Münzen und Spielzähler', () => {
    expect(finishRun(run(120, 7)).newHighscore).toBe(true);
    expect(finishRun(run(80, 3)).newHighscore).toBe(false);
    const p = getState().profile;
    expect([p.highscore, p.coins, p.gamesPlayed]).toEqual([120, 10, 2]);
  });

  it('Sicherung exportieren und in einen leeren Browser importieren', async () => {
    const l = createList('Spanisch', 'es', 'de');
    addEntries(l.id, [{ term: 'el tren', translation: 'der Zug' }]);
    finishRun(run(300, 12));
    const backup = exportBackup();

    await initStore(memoryKv()); // anderes Gerät (mit frischer Beispielliste)
    expect(findList(l.id)).toBeNull();
    // eigene Liste neu, Beispielliste (gleiche ID, hier unberührt) wird durch die gesicherte ersetzt
    expect(importBackup(backup).lists).toBe(2);
    expect(findList(l.id)!.entries[0].term).toBe('el tren');
    expect(getState().lists).toHaveLength(2);
    expect(getState().profile.highscore).toBe(300);
    expect(() => importBackup('{"foo":1}')).toThrow();
    expect(() => importBackup('kein json')).toThrow();
  });
});

describe('Fragen aus einer Liste', () => {
  it('liefert gültige Fragen und speichert jede Antwort', () => {
    const list = getState().lists[0];
    let seed = 5;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const quiz = createQuizProvider(list.id, 'forward', rnd);
    const asked: string[] = [];
    for (let i = 0; i < 40; i++) {
      const q = quiz.next()!;
      expect(q.answers).toHaveLength(3);
      expect(new Set(q.answers.map(answerKey)).size).toBe(3);
      const e = list.entries.find((x) => x.term === q.prompt)!;
      expect(e).toBeTruthy();
      expect(q.caption).toMatch(/^Was bedeutet/);
      // die richtige Antwort steht (ggf. gekürzt) auf dem richtigen Tor
      expect(e.translation.startsWith(q.answers[q.correctIndex].replace(/…$/, ''))).toBe(true);
      asked.push(q.prompt);
      const right = i % 3 !== 0;
      quiz.answered(q, right ? q.correctIndex : (q.correctIndex + 1) % 3, right);
    }
    // kein Wort direkt zweimal hintereinander
    expect(asked.every((p, i) => i === 0 || p !== asked[i - 1])).toBe(true);
    expect(quiz.records).toHaveLength(40);
    const p = getState().profile;
    expect(p.correct + p.wrong).toBe(40);
    expect(p.wrong).toBe(14);
    expect(p.mistakes[0].chosen).not.toBe(p.mistakes[0].correctAnswer);
    // Lernstand wurde geschrieben
    const seen = findList(list.id)!.entries.filter((e) => e.stats?.seen);
    expect(seen.length).toBeGreaterThan(5);
  });

  it('Gegenrichtung und gemischt', () => {
    const list = getState().lists[0];
    const rev = createQuizProvider(list.id, 'reverse').next()!;
    expect(rev.caption).toMatch(/^Wie heißt das auf Englisch/);
    const mixed = createQuizProvider(list.id, 'mixed');
    const captions = Array.from({ length: 20 }, () => mixed.next()!.caption);
    expect(captions.some((c) => c.startsWith('Was bedeutet'))).toBe(true);
    expect(captions.some((c) => c.startsWith('Wie heißt'))).toBe(true);
  });

  it('zu kleine Liste → keine Frage', () => {
    const l = createList('Klein');
    addEntries(l.id, [{ term: 'a', translation: 'b' }, { term: 'c', translation: 'd' }]);
    expect(canPlay(findList(l.id))).toBe(false);
    expect(createQuizProvider(l.id, 'forward').next()).toBeNull();
  });

  it('Torbeschriftungen bleiben unterscheidbar', () => {
    expect(labelsFor(['Bahnsteig, Gleis, Plattform, Podium', 'Haus', 'Baum'])).toEqual(['Bahnsteig', 'Haus', 'Baum']);
    // gekürzt wären zwei gleich → volle Texte
    const long = ['Bahnsteig, eine sehr lange Erklärung', 'Bahnsteig; noch eine lange Erklärung', 'Haus'];
    expect(labelsFor(long)).toEqual(long);
  });
});
