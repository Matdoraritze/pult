import { describe, expect, it } from 'vitest';
import { buildOptions, similarity } from '../../src/vocab/distractors';
import { questionCaption, tesseractLangs } from '../../src/vocab/languages';
import { cleanSide, parseVocabText, splitLine } from '../../src/vocab/parse';
import { applyAnswer, emptyStats, isMastered, pickEntry, weightOf } from '../../src/vocab/srs';
import { answerKey, fold, gateLabel, sameAnswer, tidy } from '../../src/vocab/text';
import type { VocabEntry } from '../../src/vocab/types';

/** Reproduzierbarer Zufall */
function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const entry = (id: string, term: string, translation: string, extra: Partial<VocabEntry> = {}): VocabEntry => ({ id, term, translation, createdAt: 0, ...extra });

describe('Eingabe zerlegen (parseVocabText)', () => {
  it('erkennt die üblichen Schreibweisen', () => {
    const text = ['apple – Apfel', 'house - Haus', 'word = Wort', 'to go: gehen', 'cat\tKatze', 'dog; Hund', 'tree | Baum', 'sun → Sonne', 'moon ...... Mond', 'bird    Vogel', 'red, rot', 'blue blau'].join('\n');
    expect(parseVocabText(text).map((p) => [p.term, p.translation, p.ok])).toEqual([
      ['apple', 'Apfel', true],
      ['house', 'Haus', true],
      ['word', 'Wort', true],
      ['to go', 'gehen', true],
      ['cat', 'Katze', true],
      ['dog', 'Hund', true],
      ['tree', 'Baum', true],
      ['sun', 'Sonne', true],
      ['moon', 'Mond', true],
      ['bird', 'Vogel', true],
      ['red', 'rot', true],
      ['blue', 'blau', true],
    ]);
  });

  it('Bindestriche im Wort bleiben erhalten, Nummern und Lautschrift fallen weg', () => {
    expect(parseVocabText('1. underground – U-Bahn\n2) mother-in-law - Schwiegermutter\n• station [ˈsteɪʃn] – Bahnhof').map((p) => [p.term, p.translation])).toEqual([
      ['underground', 'U-Bahn'],
      ['mother-in-law', 'Schwiegermutter'],
      ['station', 'Bahnhof'],
    ]);
  });

  it('Kopfzeilen und Leerzeilen fallen weg, Zeilen ohne Übersetzung werden gemeldet', () => {
    const r = parseVocabText('Englisch – Deutsch\n\nnoun\nto whisper = flüstern');
    expect(r.map((p) => [p.term, p.translation, p.ok])).toEqual([
      ['noun', '', false],
      ['to whisper', 'flüstern', true],
    ]);
  });

  it('Uhrzeiten werden nicht am Doppelpunkt getrennt', () => {
    expect(splitLine('at 10:30 – um halb elf')).toEqual(['at 10:30', 'um halb elf']);
    expect(splitLine('half past ten: 10:30')).toEqual(['half past ten', '10:30']);
    expect(splitLine('um 10:30 Uhr', false)).toBeNull();
    expect(splitLine('to go:gehen')).toEqual(['to go', 'gehen']);
  });

  it('schwache Trenner nur, wenn erlaubt', () => {
    expect(splitLine('red, rot', false)).toBeNull();
    expect(splitLine('red, rot', true)).toEqual(['red', 'rot']);
  });

  it('cleanSide räumt Ränder auf, behält Abkürzungen', () => {
    expect(cleanSide('  „to give sth. to sb.“ – ')).toBe('to give sth. to sb.');
    expect(cleanSide('Name: ______')).toBe('Name');
    expect(cleanSide('[ˈæpl] apple')).toBe('apple');
  });
});

describe('Text-Hilfen', () => {
  it('fold/answerKey vergleichen ohne Akzente, Artikel und Satzzeichen', () => {
    expect(fold('Élève!')).toBe('eleve');
    expect(fold('Straße')).toBe('strasse');
    expect(answerKey('to go')).toBe('go');
    expect(answerKey('der Apfel')).toBe('apfel');
    expect(sameAnswer('the house', 'House')).toBe(true);
    expect(sameAnswer('Haus', 'Maus')).toBe(false);
    expect(sameAnswer('', '')).toBe(false);
  });

  it('tidy entfernt Leerraum und Anführungszeichen am Rand', () => {
    expect(tidy('  „Apfel“  ')).toBe('Apfel');
    expect(tidy('a\u00adb   c')).toBe('ab c');
  });

  it('gateLabel kürzt lange Übersetzungen auf die erste Bedeutung', () => {
    expect(gateLabel('Haus')).toBe('Haus');
    expect(gateLabel('Bahnsteig, Gleis, Plattform, Podium')).toBe('Bahnsteig');
    expect(gateLabel('eine sehr lange Übersetzung ohne jedes Trennzeichen darin').endsWith('…')).toBe(true);
  });
});

describe('Ablenker (buildOptions)', () => {
  const pool = [
    entry('1', 'apple', 'der Apfel'),
    entry('2', 'pear', 'die Birne'),
    entry('3', 'to run', 'rennen'),
    entry('4', 'to read', 'lesen'),
    entry('5', 'the house', 'das Haus'),
    entry('6', 'beautiful', 'schön'),
    entry('7', 'to rest', 'sich ausruhen'),
  ];

  it('drei verschiedene Antworten, genau eine richtig', () => {
    for (let seed = 1; seed < 40; seed++) {
      const o = buildOptions(pool[2], pool, 'term', rng(seed))!;
      expect(o.answers).toHaveLength(3);
      expect(new Set(o.answers.map(answerKey)).size).toBe(3);
      expect(o.answers[o.correctIndex]).toBe('rennen');
      expect(o.answers.filter((a) => a === 'rennen')).toHaveLength(1);
    }
  });

  it('richtige Antwort steht nicht immer an derselben Stelle', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 40; seed++) seen.add(buildOptions(pool[0], pool, 'term', rng(seed))!.correctIndex);
    expect(seen.size).toBe(3);
  });

  it('nie eine zweite richtige Bedeutung als Ablenker', () => {
    const p = [...pool, entry('8', 'apple', 'Apfelbaum'), entry('9', 'apple', 'APFEL')];
    for (let seed = 1; seed < 40; seed++) {
      const o = buildOptions(p[0], p, 'term', rng(seed))!;
      const wrong = o.answers.filter((_, i) => i !== o.correctIndex);
      expect(wrong).not.toContain('Apfelbaum');
      expect(wrong.map(answerKey)).not.toContain('apfel');
    }
  });

  it('in Gegenrichtung werden Fremdwörter angeboten', () => {
    const o = buildOptions(pool[0], pool, 'translation', rng(3))!;
    expect(o.answers[o.correctIndex]).toBe('apple');
    expect(o.answers.every((a) => pool.some((e) => e.term === a))).toBe(true);
  });

  it('ähnliche Wörter (gleiche Wortart) werden bevorzugt', () => {
    expect(similarity('to run', 'to read')).toBeGreaterThan(similarity('to run', 'beautiful'));
    expect(similarity('der Apfel', 'die Birne')).toBeGreaterThan(similarity('der Apfel', 'rennen'));
  });

  it('früher verwechselte Antworten kommen bevorzugt dran', () => {
    const count = (e: VocabEntry) => {
      let hits = 0;
      for (let seed = 1; seed <= 300; seed++) if (buildOptions(e, pool, 'term', rng(seed))!.answers.includes('das Haus')) hits++;
      return hits;
    };
    const before = count(pool[2]);
    const after = count(entry('3', 'to run', 'rennen', { stats: { ...emptyStats(), confusions: ['das Haus'] } }));
    expect(after).toBeGreaterThan(before * 1.5);
    expect(after).toBeGreaterThan(150);
  });

  it('Kopfzeilen erkennen, ohne echte Vokabeln wie „word – Wort“ zu verlieren', () => {
    expect(parseVocabText('Englisch | Deutsch\nWort – Übersetzung\nword – Wort\nGerman – Deutsch').map((p) => [p.term, p.translation])).toEqual([
      ['word', 'Wort'],
      ['German', 'Deutsch'],
    ]);
  });

  it('zu kleiner Bestand → keine Frage', () => {
    expect(buildOptions(pool[0], pool.slice(0, 2), 'term', rng(1))).toBeNull();
  });
});

describe('Lernstand (Leitner)', () => {
  it('richtig: Fach hoch, falsch: zurück auf 0 und Verwechslung merken', () => {
    let s = applyAnswer(undefined, true, null, 1);
    s = applyAnswer(s, true, null, 2);
    expect(s).toMatchObject({ box: 2, seen: 2, correct: 2, streak: 2 });
    s = applyAnswer(s, false, 'Birne', 3);
    expect(s).toMatchObject({ box: 0, wrong: 1, streak: 0, confusions: ['Birne'] });
    for (let i = 0; i < 9; i++) s = applyAnswer(s, true, null, 4 + i);
    expect(s.box).toBe(5);
    expect(isMastered(entry('x', 'a', 'b', { stats: s }))).toBe(true);
  });

  it('gerade gefragte Wörter kommen nicht sofort wieder, falsche nach ein paar Fragen erneut', () => {
    const e = entry('a', 'apple', 'Apfel');
    expect(weightOf(e, { recent: ['a'], wrongThisRun: new Map(), questionIndex: 1 })).toBe(0);
    const base = weightOf(e, { recent: [], wrongThisRun: new Map(), questionIndex: 5 });
    expect(weightOf(e, { recent: [], wrongThisRun: new Map([['a', 2]]), questionIndex: 5 })).toBeGreaterThan(base * 3);
  });

  it('pickEntry verteilt nach Gewicht und überspringt leere Einträge', () => {
    const list = [entry('a', 'apple', 'Apfel', { stats: { ...emptyStats(), box: 5, seen: 9 } }), entry('b', 'pear', 'Birne'), entry('c', '', 'leer')];
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    const r = rng(7);
    for (let i = 0; i < 2000; i++) counts[pickEntry(list, { recent: [], wrongThisRun: new Map(), questionIndex: i, rng: r })!.id]++;
    expect(counts.c).toBe(0);
    expect(counts.b).toBeGreaterThan(counts.a * 5);
  });

  it('kleine Liste: nie zweimal hintereinander dasselbe Wort', () => {
    const list = [entry('a', 'one', 'eins'), entry('b', 'two', 'zwei'), entry('c', 'three', 'drei')];
    const recent: string[] = [];
    const r = rng(11);
    for (let i = 0; i < 200; i++) {
      const e = pickEntry(list, { recent, wrongThisRun: new Map(), questionIndex: i, rng: r })!;
      expect(e.id).not.toBe(recent[recent.length - 1]);
      recent.push(e.id);
    }
  });
});

describe('Sprachen', () => {
  it('Fragetext passt zu Wort oder Ausdruck', () => {
    expect(questionCaption('en', 'term', 'knowledge')).toBe('Was bedeutet das englische Wort');
    expect(questionCaption('en', 'term', 'to forget')).toBe('Was bedeutet das englische Wort');
    expect(questionCaption('en', 'term', 'to catch a train')).toMatch(/Ausdruck/);
    expect(questionCaption('en', 'translation', 'Wissen')).toMatch(/Englisch/);
  });

  it('Tesseract-Sprachen für den Ersatzweg', () => {
    expect(tesseractLangs('en', 'de')).toEqual(expect.arrayContaining(['eng', 'deu']));
    expect(tesseractLangs('fr', 'de')).toEqual(expect.arrayContaining(['fra', 'deu']));
  });
});
