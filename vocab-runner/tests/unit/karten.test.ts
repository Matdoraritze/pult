// Lernkarten: Stapel aus vorhandenen Inhalten, Einschätzungen, Durchgang, eigene Stapel, Speichern.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  COMES_BACK, addCards, addImage, arrange, cardBook, cardImages, createDeck, deckId, deleteDeck, dropImages, findOwn, fitSession, fitsCard, isHard, listDeck, mark, materialDeck, ownDeck, parseDeckId,
  progressOfSession, rateOwn, rateStats, removeCards, resetOwnStats, restoreCards, restoreDeck, setUse, startSession, statusOf, tally, topicDeck, updateCard, useOf,
  type FlashCard, type Session,
} from '../../src/karten/karten';
import { loadTasks } from '../../src/lernen/faecher';
import type { Card, Material } from '../../src/lernen/material';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { emptyStats } from '../../src/vocab/srs';
import { exportBackup, flush, getState, importBackup, initStore, noteCards, resetStats, setKnown } from '../../src/vocab/store';

const NOW = Date.UTC(2026, 11, 25, 12);
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const flash = (n: number, box?: number): FlashCard[] => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, front: `f${i}`, back: `b${i}`, ...(box === undefined ? {} : { stats: { ...emptyStats(), box, seen: 1 } }) }));

let kv: KV;
beforeEach(async () => {
  kv = memoryKv();
  await initStore(kv);
});
const reload = async () => {
  await flush();
  await initStore(kv);
};

describe('Status und Einschätzung', () => {
  it('derselbe Lernstand wie im Runner: Fach → Status', () => {
    expect(statusOf(undefined)).toBe('neu');
    expect(statusOf(emptyStats())).toBe('neu');
    expect([0, 1, 2, 3, 4, 5].map((box) => statusOf({ ...emptyStats(), seen: 1, box }))).toEqual(['wiederholen', 'unsicher', 'unsicher', 'unsicher', 'sicher', 'sicher']);
  });

  it('jede Einschätzung führt zum gleichnamigen Status und zählt nicht als Antwort', () => {
    for (const box of [0, 1, 3, 5])
      for (const r of ['wiederholen', 'unsicher', 'sicher'] as const) {
        const next = rateStats({ ...emptyStats(), box, seen: 4, correct: 3, wrong: 1 }, r, NOW);
        expect(statusOf(next)).toBe(r);
        expect(next).toMatchObject({ seen: 5, correct: 3, wrong: 1, lastSeen: NOW });
      }
    expect(rateStats(undefined, 'sicher', NOW).box).toBe(4);
  });
});

describe('Durchgang', () => {
  it('Schwieriges zuerst, Sicheres zuletzt, jede Karte genau einmal', () => {
    const cards = [...flash(3, 5).map((c) => ({ ...c, id: `s${c.id}` })), ...flash(3, 0).map((c) => ({ ...c, id: `w${c.id}` })), ...flash(3).map((c) => ({ ...c, id: `n${c.id}` }))];
    const s = startSession(cards, false, rng(3))!;
    expect(s.queue.map((id) => id[0]).join('')).toBe('wwwnnnsss');
    expect(new Set(s.queue).size).toBe(9);
    expect(startSession(cards, true, rng(3))!.queue).toHaveLength(3);
    expect(startSession(flash(3, 5), true)).toBeNull();
    expect(startSession([], false)).toBeNull();
  });

  it('„Wiederholen“ kommt nach vier anderen noch einmal, erst dann ist die Karte geschafft', () => {
    let s = startSession(flash(8), false, rng(1))!;
    const first = s.queue[0];
    s = mark(s, 'wiederholen');
    expect(s.queue.indexOf(first)).toBe(COMES_BACK);
    expect(progressOfSession(s)).toMatchObject({ done: 0, total: 8 });
    for (let i = 0; i < 8; i++) s = mark(s, 'sicher');
    expect(s.queue).toEqual([]);
    expect(progressOfSession(s)).toEqual({ done: 8, total: 8, marks: { wiederholen: 0, unsicher: 0, sicher: 8 } });
  });

  it('die letzte Karte darf beliebig oft wiederholt werden', () => {
    let s: Session = startSession(flash(1), false)!;
    for (let i = 0; i < 5; i++) s = mark(s, 'wiederholen');
    expect(s.queue).toEqual(['c0']);
    expect(mark(mark(s, 'unsicher'), 'sicher').queue).toEqual([]);
  });

  it('gelöschte Karten fallen heraus, neue stören nicht', () => {
    let s = startSession(flash(4), false, rng(2))!;
    s = mark(s, 'sicher');
    const gone = s.queue[0];
    const left = flash(6).filter((c) => c.id !== gone);
    expect(fitSession(s, left)).toMatchObject({ queue: s.queue.slice(1), total: 3 });
    expect(fitSession(s, [])).toBeNull();
    expect(fitSession(s, flash(4))).toBe(s);
  });
});

describe('Stapel aus vorhandenen Inhalten', () => {
  it('eine Vokabelliste ist sofort ein Stapel, Einschätzungen landen bei der Vokabel', async () => {
    const l = getState().lists[0];
    const d = listDeck(l);
    expect(d.id).toBe(deckId('liste', l.id));
    expect(d.cards).toHaveLength(l.entries.length);
    expect(d.cards[0]).toMatchObject({ front: l.entries[0].term, back: l.entries[0].translation, frontLang: 'en', backLang: 'de' });
    setKnown({ listId: l.id, id: d.cards[0].id }, rateStats(undefined, 'unsicher', NOW));
    await reload();
    expect(tally(listDeck(getState().lists[0]).cards)).toMatchObject({ unsicher: 1, neu: l.entries.length - 1 });
    // Zurücknehmen: wieder unberührt
    setKnown({ listId: l.id, id: d.cards[0].id }, undefined);
    expect(tally(listDeck(getState().lists[0]).cards).neu).toBe(l.entries.length);
  });

  it('jedes feste Thema ergibt einen Stapel ohne leere Seiten', async () => {
    for (const s of ['chemie', 'bio', 'geo'] as const) {
      const sources = await loadTasks(s);
      for (const src of sources) {
        const d = topicDeck(src.topic, sources, {})!;
        expect(d.subject).toBe(s);
        expect(d.cards.length).toBeGreaterThan(5);
        expect(new Set(d.cards.map((c) => c.id)).size).toBe(d.cards.length);
        for (const c of d.cards) expect(c.front.trim() && c.back.trim(), c.id).toBeTruthy();
      }
    }
  });

  it('eigenes Material: nur Fragen, die auch ohne Auswahl eine Karte ergeben', () => {
    const card = (id: string, over: Partial<Card> = {}): Card => ({ id, kind: 'begriff', prompt: `Frage ${id}`, answer: `Antwort ${id}`, wrong: [], on: true, level: 1, ...over }) as Card;
    const m = { id: 'm1', name: 'Weimar', subject: 'geschichte', pages: [{ id: 'p', name: 'Seite 12', text: 'x', source: 'text' }], topics: [], cards: [card('a', { page: 0 }), card('b', { kind: 'aussage' }), card('c', { on: false }), card('d', { answer: ' ' })] } as unknown as Material;
    expect(m.cards.map(fitsCard)).toEqual([true, false, false, false]);
    const d = materialDeck(m, { 'm:m1:a': { ...emptyStats(), seen: 1, box: 4 } });
    expect(d.cards).toHaveLength(1);
    expect(d.cards[0]).toMatchObject({ id: 'm:m1:a', source: 'Seite 12' });
    expect(statusOf(d.cards[0].stats)).toBe('sicher');
  });

  it('Kennungen lassen sich zurücklesen, Unsinn nicht', () => {
    expect(parseDeckId('liste:l_1')).toEqual({ kind: 'liste', ref: 'l_1' });
    for (const bad of ['', 'liste:', 'x:1', 'liste']) expect(parseDeckId(bad)).toBeNull();
  });

  it('ordnen nach letzter Nutzung, Fach und Quelle', () => {
    const a = listDeck(getState().lists[0]);
    const b = ownDeck(createDeck('Zellatmung', 'bio', 'Stoffwechsel'));
    const use = { [b.id]: { at: 5, flip: false, session: null } };
    expect(arrange([a, b], use, 'zuletzt').map((g) => [g.title, g.decks.length])).toEqual([['Zuletzt gelernt', 1], ['Noch nicht gelernt', 1]]);
    expect(arrange([a, b], use, 'fach').map((g) => g.title)).toEqual(['Vokabeln', 'Biologie']);
    expect(arrange([a, b], use, 'quelle').map((g) => g.title)).toEqual(['Eigene Stapel', 'Vokabellisten']);
  });
});

describe('Eigene Stapel', () => {
  it('anlegen, ergänzen, ändern, löschen, widerrufen – und nach dem Neuladen noch da', async () => {
    const d = createDeck('  Weimar  ', 'geschichte', 'Krisenjahr 1923');
    expect(addCards(d.id, [{ front: 'Inflation', back: 'Geldentwertung' }, { front: 'Ruhr', back: 'Besetzung 1923', note: 'durch Frankreich und Belgien' }, { front: '', back: 'leer' }])).toEqual({ added: 2, updated: 0 });
    expect(addCards(d.id, [{ front: ' inflation', back: 'Geldentwertung' }]).added).toBe(0);
    const [first, second] = findOwn(d.id)!.cards;
    updateCard(d.id, first.id, { front: 'Hyperinflation', back: 'Extreme Geldentwertung' });
    removeCards(d.id, [second.id]);
    await reload();
    expect(findOwn(d.id)).toMatchObject({ name: 'Weimar', topic: 'Krisenjahr 1923', cards: [{ front: 'Hyperinflation' }] });
    restoreCards(d.id, [second]);
    expect(findOwn(d.id)!.cards.map((c) => c.front)).toEqual(['Hyperinflation', 'Ruhr']);
    setUse(deckId('eigen', d.id), { at: 9 });
    const gone = deleteDeck(d.id)!;
    expect(findOwn(d.id)).toBeNull();
    expect(useOf(deckId('eigen', d.id)).at).toBe(0);
    restoreDeck(gone);
    restoreDeck(gone);
    expect(cardBook.get().own).toHaveLength(1);
  });

  it('Karten aus einer Mindmap entstehen nur einmal und wandern bei Änderungen mit', () => {
    const d = createDeck('Aus der Mindmap', 'bio');
    addCards(d.id, [{ front: 'Mitochondrium', back: 'Kraftwerk', from: 'map:a:1' }]);
    rateOwn(d.id, findOwn(d.id)!.cards[0].id, rateStats(undefined, 'sicher', NOW));
    expect(addCards(d.id, [{ front: 'Mitochondrium', back: 'Kraftwerk der Zelle', from: 'map:a:1' }])).toEqual({ added: 0, updated: 1 });
    expect(findOwn(d.id)!.cards).toHaveLength(1);
    expect(findOwn(d.id)!.cards[0].back).toBe('Kraftwerk der Zelle');
    expect(isHard(findOwn(d.id)!.cards[0])).toBe(false);
    expect(statusOf(findOwn(d.id)!.cards[0].stats)).toBe('sicher');
  });

  it('Sicherung nimmt Stapel, Lernstand und Durchgang mit', async () => {
    const d = createDeck('Zellen', 'bio');
    addCards(d.id, [{ front: 'Zellkern', back: 'steuert die Zelle' }, { front: 'Membran', back: 'Grenze' }]);
    rateOwn(d.id, findOwn(d.id)!.cards[0].id, rateStats(undefined, 'unsicher', NOW));
    noteCards(3);
    setUse(deckId('eigen', d.id), { at: 7, session: startSession(findOwn(d.id)!.cards, false) });
    const text = exportBackup();
    kv = memoryKv();
    await initStore(kv);
    expect(cardBook.get().own).toEqual([]);
    importBackup(text);
    await reload();
    expect(findOwn(d.id)!.cards).toHaveLength(2);
    expect(getState().profile.cards).toBe(3);
    expect(tally(findOwn(d.id)!.cards)).toMatchObject({ unsicher: 1, neu: 1 });
    expect(useOf(deckId('eigen', d.id)).session!.queue).toHaveLength(2);
  });

  it('Zurücksetzen löscht nur den Lernstand', () => {
    const d = createDeck('Zellen', 'bio');
    addCards(d.id, [{ front: 'Zellkern', back: 'steuert die Zelle' }]);
    rateOwn(d.id, findOwn(d.id)!.cards[0].id, rateStats(undefined, 'sicher', NOW));
    noteCards(1);
    resetStats();
    resetOwnStats();
    expect(findOwn(d.id)!.cards).toHaveLength(1);
    expect(tally(findOwn(d.id)!.cards).neu).toBe(1);
    expect(getState().profile.cards).toBe(0);
  });

  it('beschädigte Einträge fallen weg, der Rest bleibt', async () => {
    await kv.set('karten', { v: 1, data: { own: [{ id: 'k1', name: 'Gut', subject: 'gibtsnicht', cards: [{ id: 'a', front: 'x', back: 'y', stats: { seen: 'z' } }, { front: 'ohne Rückseite' }, null] }, 7], use: { a: null, b: { at: 'x', session: { queue: [] } } } } });
    await initStore(kv);
    const b = cardBook.get();
    expect(b.own).toHaveLength(1);
    expect(b.own[0]).toMatchObject({ name: 'Gut', subject: 'vokabeln' });
    expect(b.own[0].cards).toHaveLength(1);
    expect(b.own[0].cards[0].stats).toBeUndefined();
    expect(b.use).toEqual({ b: { at: 0, flip: false, session: null } });
  });
});

describe('Bilder auf Karten', () => {
  it('verschwinden erst nach dem nächsten Öffnen und nur, wenn keine Karte sie mehr zeigt', () => {
    const d = createDeck('Bilder', 'bio');
    const [a, b] = [addImage('data:image/png;base64,AAAA'), addImage('data:image/png;base64,BBBB')];
    addCards(d.id, [{ front: 'eins', back: '1', image: a }, { front: 'zwei', back: '2', image: b }]);
    dropImages();
    expect(Object.keys(cardImages.get()).sort()).toEqual([a, b].sort());
    const gone = findOwn(d.id)!.cards.find((c) => c.image === a)!;
    removeCards(d.id, [gone.id]);
    // Widerrufen holt die Karte samt Bild zurück
    restoreCards(d.id, [gone]);
    dropImages();
    expect(cardImages.get()[a]).toBeTruthy();
    removeCards(d.id, [gone.id]);
    dropImages();
    expect(Object.keys(cardImages.get())).toEqual([b]);
  });

  it('bleiben liegen, wenn die Stapel nicht lesbar waren', () => {
    const id = addImage('data:image/png;base64,AAAA');
    dropImages();
    expect(cardImages.get()[id]).toBeTruthy();
  });
});
