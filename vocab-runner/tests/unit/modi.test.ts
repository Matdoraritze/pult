// Spielmodi: Pläne je Modus, Prüfungsbogen und Noten, Duell-Link, Abenteuer, Freischaltungen, Entwicklung, Adressen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '../../src/game/quiz';
import { makeCards, topicsOf } from '../../src/lernen/fragen';
import type { QuestionMeta } from '../../src/lernen/quelle';
import { chooseTopic, contentOf, drawQuestions, drawTest, testSize, topicPractice, practiceSession, topicName } from '../../src/lernen/runde';
import { restHint } from '../../src/lernen/pause';
import { dayKey, goalsBetween, lastWeek, latestRate, learnDays, levelOf, nextGoal, spans, updateTopic, xpNeeded, type DayStats, type TopicStats } from '../../src/lernen/stand';
import { CHAPTERS, STAGES, isOpen, nextStage, reached, starsFor } from '../../src/modi/abenteuer';
import { decodeDuel, encodeDuel, winner, type Duel } from '../../src/modi/duell';
import { MODES } from '../../src/modi/modi';
import { makePlan, setDuel, setPractice } from '../../src/modi/plan';
import { evaluate, gradeOf, missedOf } from '../../src/modi/pruefung';
import { memoryKv } from '../../src/vocab/kv';
import { addExam, buyWorld, createMaterial, finishRun, getState, initStore, openWorlds, recordAnswer, setChoice } from '../../src/vocab/store';
import type { ModeResult } from '../../src/vocab/types';
import type { Route } from '../../src/ui/router';

// Der Router liest beim Laden die Adresse des Fensters
vi.stubGlobal('location', { hash: '' });
vi.stubGlobal('addEventListener', () => {});
const { href, parse } = await import('../../src/ui/router');

beforeEach(() => initStore(memoryKv()));
const profile = () => getState().profile;
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const run = (mode: 'lauf' | 'boss' | 'schatz' | 'abenteuer' | 'zeit' | 'duell', result?: ModeResult) =>
  finishRun({ score: 500, coins: 0, distance: 100, durationSec: 30, correct: 1, wrong: 0, bestStreak: 1, answers: [], listId: null, endedAt: Date.now(), mode, ...(result ? { result } : {}) });
const full = (q: Question) => (q.meta as QuestionMeta).full[q.correctIndex];

describe('Pläne', () => {
  it('jeder Modus ergibt einen spielbaren Lauf mit eigenen Regeln', async () => {
    setChoice({ subject: 'mathe' });
    for (const m of MODES) {
      setChoice({ mode: m.id });
      const p = await makePlan({ kind: 'mode' });
      expect(p, m.id).not.toBeNull();
      const q = p!.session.next()!;
      expect(q.answers, m.id).toHaveLength(3);
      expect(q.answers[q.correctIndex]).toBe(full(q));
    }
    setChoice({ mode: 'pruefung', test: 'lang' });
    expect((await makePlan({ kind: 'mode' }))!.rules).toMatchObject({ questions: 25, secret: true, quiet: true });
    setChoice({ mode: 'zeit', seconds: 120 });
    expect((await makePlan({ kind: 'mode' }))!.rules).toMatchObject({ seconds: 120, penalty: 5 });
    setChoice({ mode: 'boss' });
    expect((await makePlan({ kind: 'mode' }))!.guardian).toBeTruthy();
  });

  it('jede Etappe lässt sich spielen, in ihrer Welt und mit ihrem Ziel', async () => {
    setChoice({ subject: 'geo' });
    for (const s of STAGES) {
      const p = (await makePlan({ kind: 'stage', id: s.id }))!;
      expect(p.world, s.id).toBe(s.world);
      expect(p.rules.boss ?? p.rules.chests ?? p.rules.goal, s.id).toBe(s.goal);
      expect(p.session.next()).toBeTruthy();
    }
    expect(await makePlan({ kind: 'stage', id: 'gibt-es-nicht' })).toBeNull();
  });

  it('ohne Fragen gibt es keinen Lauf (Geschichte ohne Material)', async () => {
    setChoice({ subject: 'geschichte', mode: 'lauf' });
    expect(contentOf(profile().choice).ready).toBe(false);
    expect(await makePlan({ kind: 'mode' })).toBeNull();
    expect(await makePlan({ kind: 'duel' })).toBeNull();
  });

  it('eigenes Material trägt alle Modi, auch die Prüfung', async () => {
    const pages = [
      { id: 'p1', name: 'Seite 1', source: 'text' as const, text: 'Napoleon Bonaparte wurde 1769 in Ajaccio geboren. Im Jahr 1804 krönte sich Napoleon in Paris zum Kaiser. Der Code civil war ein Gesetzbuch. 1815 verlor Napoleon die Schlacht bei Waterloo.' },
      { id: 'p2', name: 'Seite 2', source: 'text' as const, text: 'Otto von Bismarck wurde 1815 in Schönhausen geboren. Das Deutsche Reich wurde 1871 in Versailles gegründet. Die Krankenversicherung wurde 1883 eingeführt, weil Bismarck die Arbeiter gewinnen wollte.' },
    ];
    const m = createMaterial('Napoleon und Bismarck', 'geschichte', pages, makeCards(pages), topicsOf(pages));
    expect(m.cards.length).toBeGreaterThan(9);
    for (const mode of MODES) {
      setChoice({ subject: 'geschichte', mode: mode.id, test: 'normal' });
      expect((await makePlan({ kind: 'mode' }))!.session.next(), mode.id).toBeTruthy();
    }
    const c = contentOf(profile().choice);
    const exam = await drawTest(c, 'normal', 'gemischt', rng(3));
    expect(exam.length).toBeGreaterThanOrEqual(7);
    expect(exam.length).toBeLessThanOrEqual(testSize(c, 'normal'));
    // Fragen von beiden Seiten
    const text = exam.map((q) => q.prompt + full(q)).join(' ');
    expect(text).toMatch(/Napoleon/);
    expect(text).toMatch(/Bismarck|Deutsche Reich|Krankenversicherung/);
  });
});

describe('Prüfung', () => {
  it('Notenschlüssel', () => {
    expect([100, 92, 91, 81, 80, 67, 66, 50, 49, 30, 29, 0].map((p) => gradeOf(p, 100))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    expect(gradeOf(0, 0)).toBe(6);
  });

  it('zieht verschiedene Fragen aus allen gewählten Themen, die Stufe wird eingehalten', async () => {
    for (const subject of ['mathe', 'chemie', 'bio', 'geo'] as const) {
      setChoice({ subject, topics: {} });
      const c = contentOf(profile().choice);
      const exam = await drawTest(c, 'simulation', 'gemischt', rng(5));
      expect(exam, subject).toHaveLength(30);
      expect(new Set(exam.map((q) => `${q.caption}|${q.prompt}`)).size).toBe(30);
      const topics = new Map<string, number>();
      for (const q of exam) topics.set((q.meta as QuestionMeta).topic, (topics.get((q.meta as QuestionMeta).topic) ?? 0) + 1);
      expect(topics.size, subject).toBeGreaterThanOrEqual(5);
      expect(Math.max(...topics.values()) - Math.min(...topics.values()), subject).toBeLessThanOrEqual(2);
      const levels = exam.map((q) => (q.meta as QuestionMeta).level!);
      expect(new Set(levels).size, subject).toBe(3);
      expect(levels, subject).toEqual([...levels].sort());
    }
    setChoice({ subject: 'mathe', topics: { mathe: ['mathe.brueche'] } });
    const brueche = contentOf(profile().choice);
    const hard = await drawTest(brueche, 'normal', 'schwer', rng(9));
    expect(hard.every((q) => (q.meta as QuestionMeta).topic === 'mathe.brueche' && (q.meta as QuestionMeta).level! >= 2)).toBe(true);
    const easy = await drawTest(brueche, 'normal', 'leicht', rng(9));
    expect(easy.filter((q) => (q.meta as QuestionMeta).level === 1).length).toBeGreaterThanOrEqual(11);
    // Übung nach dem Test: nur die schwachen Themen
    const drill = await topicPractice(contentOf({ ...profile().choice, topics: {} }), ['mathe.prozent'], 8);
    expect(drill).toHaveLength(8);
    expect(drill.every((q) => (q.meta as QuestionMeta).topic === 'mathe.prozent')).toBe(true);
  });

  it('Auswertung nennt Note, Themen (schwächstes zuerst) und verpasste Fragen', () => {
    const rec = (topic: string, i: number, correct: boolean) => ({ listId: '', asked: 'term' as const, entryId: `${topic}${i}`, prompt: `Frage ${i}`, correctAnswer: 'a', chosen: correct ? 'a' : 'b', correct, at: 1, topic });
    const records = [rec('mathe.brueche', 1, false), rec('mathe.brueche', 2, true), rec('mathe.grund', 3, true), rec('mathe.grund', 4, true)];
    const e = evaluate('mathe', 'Alle Themen', 5, records, (id) => topicName(id)!.name, 1);
    expect(e).toMatchObject({ total: 5, correct: 3, grade: 4 });
    expect(e.topics.map((t) => [t.name, t.correct, t.total])).toEqual([['Brüche', 1, 2], ['Grundrechenarten', 2, 2]]);
    const qs = records.map((r) => ({ caption: '', prompt: r.prompt, answers: ['a', 'b', 'c'], correctIndex: 0, meta: { entryId: r.entryId, full: ['a', 'b', 'c'] } }) as unknown as Question);
    expect(missedOf([...qs, qs[0]], records)).toEqual([qs[0]]);
  });
});

describe('Prüfungssimulation', () => {
  it('benotet nach Punkten: Schwere Fragen zählen dreifach, fehlende gehen als falsch ein', () => {
    const rec = (i: number, level: 1 | 2 | 3, correct: boolean) => ({ listId: '', asked: 'term' as const, entryId: `${i}`, prompt: `Frage ${i}`, correctAnswer: 'a', chosen: 'a', correct, at: 1, topic: 'mathe.grund', level });
    const records = [rec(1, 1, true), rec(2, 1, true), rec(3, 2, true), rec(4, 3, false)];
    expect(evaluate('mathe', 'x', 4, records, () => 'x', 1, 'normal')).toMatchObject({ correct: 3, grade: 3 });
    expect(evaluate('mathe', 'x', 4, records, () => 'x', 1, 'normal').maxPoints).toBeUndefined();
    expect(evaluate('mathe', 'x', 4, records, () => 'x', 1, 'simulation')).toMatchObject({ points: 4, maxPoints: 7, grade: 4 });
    expect(evaluate('mathe', 'x', 6, records, () => 'x', 1, 'simulation')).toMatchObject({ points: 4, maxPoints: 9, grade: 5 });
  });
});

describe('Fehler üben', () => {
  it('fragt jede Frage, bis sie einmal richtig war', async () => {
    setChoice({ subject: 'chemie' });
    const c = contentOf(profile().choice);
    const qs = await drawQuestions(c, 3, 'auto', rng(1));
    const s = practiceSession(qs, rng(2));
    let asked = 0, wrong = 2;
    for (let q = s.next(); q; q = s.next()) {
      asked++;
      const ok = wrong-- <= 0;
      expect(q.answers[q.correctIndex]).toBe(qs.find((x) => x.prompt === q!.prompt)!.answers[qs.find((x) => x.prompt === q!.prompt)!.correctIndex]);
      s.answered(q, ok ? q.correctIndex : (q.correctIndex + 1) % 3, ok);
    }
    expect(asked).toBe(5);
    setPractice(c, qs);
    expect((await makePlan({ kind: 'practice' }))!.rules.goal).toBe(3);
  });
});

describe('Duell', () => {
  const make = async (subject: 'mathe' | 'vokabeln' | 'geschichte'): Promise<Duel> => {
    setChoice({ subject });
    const c = contentOf(profile().choice);
    return { subject, title: c.title, world: 'tempel', seed: 123456, questions: await drawQuestions(c, 10, 'auto', rng(4)), names: ['Älex 🙂', ''], runs: [{ name: 'Älex 🙂', correct: 7, score: 4210, coins: 33, chosen: '0120120-11' }, null], remote: true, mine: true, turn: 1 };
  };

  it('Link enthält alles und kommt unverändert wieder an', async () => {
    for (const subject of ['mathe', 'vokabeln'] as const) {
      const d = await make(subject);
      const code = encodeDuel(d);
      // Der Code steht in der Adresse: keine Zeichen, die dort umgeschrieben werden
      expect(code).toMatch(/^[\w+$-]+$/);
      expect(code.length, subject).toBeLessThan(3500);
      const back = decodeDuel(code)!;
      expect(back.questions.map((q) => [q.caption, q.prompt, q.answers, q.correctIndex])).toEqual(d.questions.map((q) => [q.caption, q.prompt, q.answers, q.correctIndex]));
      expect(back).toMatchObject({ subject, title: d.title, world: 'tempel', seed: 123456, runs: d.runs, turn: 1, mine: false, remote: true });
      const r = parse(href({ name: 'duel', code }));
      expect(r).toEqual({ name: 'duel', code });
      setDuel(back);
      const p = (await makePlan({ kind: 'duel' }))!;
      expect(p).toMatchObject({ seed: 123456, world: 'tempel', think: 7, tempo: 'normal' });
      expect(p.session.next()!.prompt).toBe(d.questions[0].prompt);
      setDuel(null);
    }
  });

  it('fremde Vokabeln landen nicht im eigenen Lernstand', async () => {
    const back = decodeDuel(encodeDuel(await make('vokabeln')))!;
    expect((back.questions[0].meta as QuestionMeta).listId).toBe('');
    expect((back.questions[0].meta as QuestionMeta).topic).toBe('');
  });

  it('kaputte, gekürzte und veränderte Links ergeben nichts statt eines Absturzes', async () => {
    const code = encodeDuel(await make('mathe'));
    for (const bad of ['', 'x', 'Unsinn', code.slice(0, 40), code.slice(0, -30), code.slice(20), '%%%', 'a'.repeat(5000)]) expect(decodeDuel(bad), bad.slice(0, 12)).toBeNull();
  });

  it('Sieger: mehr Richtige, dann Punkte, sonst unentschieden', () => {
    const r = (correct: number, score: number) => ({ name: '', correct, score, coins: 0, chosen: '' });
    expect(winner(r(5, 10), r(4, 999))).toBe(0);
    expect(winner(r(5, 10), r(5, 11))).toBe(1);
    expect(winner(r(5, 10), r(5, 10))).toBeNull();
  });
});

describe('Abenteuer und Freischaltungen', () => {
  it('Etappen öffnen sich der Reihe nach', () => {
    expect(STAGES).toHaveLength(CHAPTERS.length * 4);
    expect(CHAPTERS.every((c) => c.stages[3].kind === 'boss')).toBe(true);
    expect(isOpen('k1-1', {})).toBe(true);
    expect(isOpen('k1-2', {})).toBe(false);
    expect(isOpen('k1-2', { 'k1-1': 1 })).toBe(true);
    expect(nextStage({ 'k1-1': 1 }).id).toBe('k1-2');
    expect([starsFor(false, 0), starsFor(true, 0), starsFor(true, 2), starsFor(true, 3)]).toEqual([0, 3, 2, 1]);
  });

  it('Sterne zählen nur aufwärts und nur auf offenen Etappen', () => {
    const coins = () => profile().coins;
    run('abenteuer', { stage: 'k1-3', stars: 3 });
    expect(profile().adventure).toEqual({});
    run('abenteuer', { stage: 'k1-1', stars: 2 });
    expect(profile().adventure).toEqual({ 'k1-1': 2 });
    const before = coins();
    run('abenteuer', { stage: 'k1-1', stars: 1 });
    expect(profile().adventure).toEqual({ 'k1-1': 2 });
    expect(coins()).toBe(before);
    run('abenteuer', { stage: 'k1-1', stars: 3 });
    expect(coins()).toBe(before + 30);
  });

  it('wer den ersten Wächter schafft, hat auch die Tempelstadt offen', () => {
    expect(profile().worlds).toEqual(['stadt']);
    for (const id of ['k1-1', 'k1-2', 'k1-3']) run('abenteuer', { stage: id, stars: 1 });
    expect(profile().worlds).toEqual(['stadt']);
    run('abenteuer', { stage: 'k1-4', stars: 1, won: true });
    expect(reached('tempel', profile().adventure)).toBe(true);
    expect(profile().worlds).toEqual(['stadt', 'tempel']);
    expect(profile().bossWins).toBe(1);
  });

  it('Level 2 öffnet die Tempelstadt, sonst geht es für Münzen', () => {
    expect(buyWorld('tempel')).toBe(false);
    for (let i = 0; levelOf(profile().xp) < 2; i++) recordAnswer({ listId: '', asked: 'term', entryId: `t${i}`, prompt: 'p', correctAnswer: 'a', chosen: 'a', correct: true, at: Date.now(), subject: 'mathe', topic: 'mathe.grund', level: 1 });
    expect(openWorlds()).toEqual(['tempel']);
    expect(openWorlds()).toEqual([]);
  });

  it('Bestwerte im Zeitrennen gelten je Dauer, Schätze zählen einzeln', () => {
    expect(run('zeit', { seconds: 60, best: 7 }).result).toMatchObject({ newBest: true, best: 7 });
    expect(run('zeit', { seconds: 60, best: 5 }).result).toMatchObject({ newBest: false, best: 7 });
    expect(run('zeit', { seconds: 120, best: 5 }).result).toMatchObject({ newBest: true, best: 5 });
    expect(run('schatz', { treasures: ['kompass', 'kompass', 'unbekannt'] }).result!.newTreasures).toEqual(['kompass']);
    expect(profile().treasures).toEqual({ kompass: 2 });
  });

  it('Prüfungserfolge stehen in der Auswertung der Runde', () => {
    addExam({ at: Date.now(), subject: 'mathe', title: 'Alle Themen', total: 10, correct: 10, grade: 1, topics: [] });
    expect(run('lauf').unlocked).toEqual(expect.arrayContaining(['exam-1', 'exam-top']));
  });
});

describe('Entwicklung', () => {
  const now = new Date(2026, 11, 23, 9).getTime(); // Mittwoch
  const d = (back: number, correct: number): DayStats => ({ day: dayKey(now - back * 864e5), correct, wrong: 1, xp: correct * 10, runs: 1 });
  const days = [d(16, 9), d(8, 4), d(2, 3), d(1, 5), d(0, 6)];

  it('Tage und Wochen mit Lücken', () => {
    const t = spans(days, now, 'day', 14);
    expect(t).toHaveLength(14);
    expect(t.map((s) => s.correct)).toEqual([0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 3, 5, 6]);
    const w = spans(days, now, 'week', 3);
    expect(w.map((s) => s.correct)).toEqual([9, 4, 14]);
    expect(new Date(w[2].from).getDay()).toBe(1);
    expect(new Date(w[2].to).getDay()).toBe(0);
    expect(learnDays(days)).toBe(5);
    expect(lastWeek(days, now)).toEqual([false, false, false, false, true, true, true]);
  });

  it('Umstellung auf Sommerzeit verschiebt keinen Tag', () => {
    const spring = new Date(2027, 3, 2, 23, 30).getTime();
    const keys = spans([], spring, 'day', 14).map((s) => dayKey(s.from));
    expect(new Set(keys).size).toBe(14);
    expect(keys[13]).toBe('2027-04-02');
  });

  it('Lernziele: üben, sicher werden, meistern – und einmal erreicht bleiben sie', () => {
    const day = 864e5;
    let t: TopicStats | undefined;
    const answer = (correct: boolean, at: number) => (t = updateTopic(t, correct, 2, at));
    for (let i = 0; i < 7; i++) answer(false, now);
    expect(t!.goal).toBeUndefined();
    expect(nextGoal(t!)).toMatchObject({ goal: { name: 'Geübt' }, left: 'noch 1 Frage' });
    answer(false, now);
    expect(t!.goal).toBe(1); // Üben zählt auch mit Fehlern
    for (let i = 0; i < 8; i++) answer(true, now);
    expect(t!.goal).toBe(1);
    expect(nextGoal(t!)!.left).toBe('zuletzt 4 von 12 falsch, höchstens 3 dürfen es sein');
    answer(true, now);
    expect(t!.goal).toBe(2);
    for (let i = 0; i < 10; i++) answer(true, now);
    expect(t!.goal).toBe(2); // 24 Fragen und alles richtig, aber nur an einem Tag
    expect(nextGoal(t!)!.left).toBe('an einem anderen Tag noch einmal üben');
    answer(true, now + day);
    expect(t!.days).toBe(2);
    expect(t!.goal).toBe(3);
    expect(nextGoal(t!)).toBeNull();
    for (let i = 0; i < 12; i++) answer(false, now + day);
    expect(t!.goal).toBe(3);
    expect(latestRate(t!)).toBe(0);
  });

  it('Fortschritt zum nächsten Lernziel liegt immer zwischen 0 und 1', () => {
    let t: TopicStats | undefined;
    for (let i = 0; i < 60; i++) {
      t = updateTopic(t, i % 3 !== 0, 1, now);
      const n = nextGoal(t);
      if (n) {
        expect(n.fraction).toBeGreaterThanOrEqual(0);
        expect(n.fraction).toBeLessThan(1);
        expect(n.left.length).toBeGreaterThan(5);
      }
    }
  });

  it('neu erreichte Ziele samt Münzen', () => {
    const t = (goal?: 1 | 2 | 3): TopicStats => ({ seen: 30, correct: 20, skill: 0.6, recent: '1', last: now, ...(goal ? { goal } : {}) });
    expect(goalsBetween({ a: t(1), b: t(2) }, { a: t(3), b: t(2), c: t(1), d: t() }).map((g) => [g.id, g.goal.name, g.coins])).toEqual([
      ['a', 'Gemeistert', 150],
      ['c', 'Geübt', 20],
    ]);
  });

  it('Pausenhinweis erst nach langer Zeit am Stück und danach nicht gleich wieder', () => {
    const min = 60_000;
    let at = now;
    const play = (sec: number, pause = 0) => restHint(sec, (at += sec * 1000 + pause));
    expect(play(600)).toBe(0);
    expect(play(590, min)).toBe(0);
    expect(play(120, min)).toBe(22);
    expect(play(300, min)).toBe(0);
    // Nach einer längeren Pause fängt die Zählung neu an
    expect(play(1000, 30 * min)).toBe(0);
  });

  it('Level steigen gleichmäßig an', () => {
    for (let n = 1; n < 40; n++) {
      expect(levelOf(xpNeeded(n))).toBe(n);
      expect(xpNeeded(n + 1)).toBeGreaterThan(xpNeeded(n));
    }
  });

  it('„Üben“ stellt genau dieses Thema ein', () => {
    const list = getState().lists[0];
    expect(chooseTopic(`liste.${list.id}`)).toBe(true);
    expect(contentOf(profile().choice)).toMatchObject({ subject: 'vokabeln', ready: true });
    setChoice({ mode: 'pruefung' });
    expect(chooseTopic('mathe.brueche')).toBe(true);
    expect(profile().choice.mode).toBe('lauf');
    expect(contentOf(profile().choice)).toMatchObject({ subject: 'mathe', topics: ['mathe.brueche'], title: 'Brüche' });
    expect(chooseTopic('liste.geloescht')).toBe(false);
  });
});

describe('Adressen', () => {
  it('jede Seite kommt über ihre Adresse wieder an', () => {
    const routes: Route[] = [
      { name: 'home' }, { name: 'learn', subject: 'chemie' }, { name: 'learn' }, { name: 'modes' }, { name: 'adventure' }, { name: 'duel' }, { name: 'treasures' }, { name: 'material', id: 'm1' }, { name: 'upload', subject: 'geschichte' }, { name: 'upload', subject: 'bio', id: 'm1' },
      { name: 'lists' }, { name: 'list', id: 'l1' }, { name: 'import', id: 'l1' }, { name: 'stats' }, { name: 'settings' }, { name: 'characters' }, { name: 'trophies' },
      { name: 'play', what: { kind: 'mode' } }, { name: 'play', what: { kind: 'stage', id: 'k2-3' } }, { name: 'play', what: { kind: 'duel' } }, { name: 'play', what: { kind: 'practice' } },
    ];
    for (const r of routes) expect(parse(href(r)), href(r)).toEqual(r);
    expect(parse('#/gibt/es/nicht')).toEqual({ name: 'home' });
    expect(parse('#/duell/%E0%A4%A')).toEqual({ name: 'duel', code: '%E0%A4%A' });
  });
});
