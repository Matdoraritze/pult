// Was beim Speichern schiefgehen kann: voller Speicher, zwei offene Tabs, fremde Sicherungen, versehentliches Löschen.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card, Page } from '../../src/lernen/material';
import { saveGhost } from '../../src/modi/geister';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { addEntries, addExam, adopt, buyCharacter, createList, createMaterial, deleteMaterial, exportBackup, findList, findMaterial, finishRun, flush, getState, deleteList, importBackup, initStore, recordAnswer, restoreList, restoreMaterial, updateSettings } from '../../src/vocab/store';
import { begin, exams, submit } from '../../src/pruefung/versuch';
import { beginTalk, finishTalk, judge, reveal, talks } from '../../src/pruefung/muendlich';
import { mistakes } from '../../src/lernen/fehler';
import { asPlace, addLearning, endTrip, startTrip, travel } from '../../src/reise/reise';
import { CITIES } from '../../src/reise/orte';
import { isRunnerTest, type AnswerRecord } from '../../src/vocab/types';

let kv: KV;
beforeEach(async () => {
  kv = memoryKv();
  await initStore(kv);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const run = (score: number, coins = 5) => ({ score, coins, distance: 100, durationSec: 30, correct: 1, wrong: 0, bestStreak: 1, answers: [], listId: null, endedAt: score });
const page: Page = { id: 'p1', name: 'Seite 1', text: 'Humus ist die abgestorbene organische Substanz des Bodens.', source: 'text' };
const card = (id: string): Card => ({ id, kind: 'eigene', level: 2, prompt: `Frage ${id}?`, answer: `Antwort ${id}`, wrong: ['Nein', 'Vielleicht'], on: true, topic: 't1' });
const answer = (patch: Partial<AnswerRecord>): AnswerRecord => ({ entryId: 'x', prompt: 'p', correctAnswer: 'a', chosen: 'a', correct: true, at: Date.now(), ...patch }) as AnswerRecord;

describe('Speicher voll', () => {
  it('sagt Bescheid, versucht es von selbst weiter und verliert nichts', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let full = false;
    await initStore({ ...kv, set: (k, v) => (full ? Promise.reject(new DOMException('voll', 'QuotaExceededError')) : kv.set(k, v)) });
    await flush();
    vi.useFakeTimers();
    full = true;
    const l = createList('Unit 7');
    addEntries(l.id, [{ term: 'tree', translation: 'Baum' }]);
    await flush();
    expect(getState().unsaved).toBe(true);
    expect(await kv.get(`list:${l.id}`)).toBeUndefined();
    // Platz geschaffen: ohne Zutun wird nachgeholt
    full = false;
    await vi.advanceTimersByTimeAsync(4000);
    expect(getState().unsaved).toBe(false);
    vi.useRealTimers();
    await initStore(kv);
    expect(findList(l.id)?.entries.map((e) => e.term)).toEqual(['tree']);
  });

  it('meldet auch, wenn nur eine der kleinen Ablagen nicht zu speichern ist', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let full = true;
    await initStore({ ...kv, set: (k, v) => (full && k === 'ghosts' ? Promise.reject(new Error('voll')) : kv.set(k, v)) });
    saveGhost({ at: 1, seed: 7, tempo: 'normal', interval: 10, think: 7, world: 'stadt', character: 'fuchs', score: 1, correct: 1, tape: { way: Array.from({ length: 40 }, () => 100), marks: [], time: 10, distance: 40 } });
    await flush();
    await Promise.resolve();
    expect(getState().unsaved).toBe(true);
    full = false;
    await flush();
    expect(getState().unsaved).toBe(false);
  });
});

describe('Zwei Tabs', () => {
  /** Was ein anderer Tab speichert, steht im selben Speicher, aber nicht in diesem Zustand */
  const elsewhere = async (key: string, change: (v: never) => unknown) => kv.set(key, change((await kv.get(key)) as never));

  it('der Fortschritt aus dem anderen Tab überlebt, wenn hier weitergespielt wird', async () => {
    finishRun(run(100, 10));
    await flush();
    await elsewhere('profile', (p: { coins: number; gamesPlayed: number }) => ({ ...p, coins: p.coins + 500, gamesPlayed: p.gamesPlayed + 3 }));
    const before = getState().profile.coins;
    await adopt(['profile']);
    expect(getState().profile.coins).toBe(before + 500);
    finishRun(run(200, 7));
    await flush();
    await initStore(kv);
    expect(getState().profile.gamesPlayed).toBe(5);
    expect(getState().profile.coins).toBeGreaterThanOrEqual(before + 507);
  });

  it('neue, geänderte und gelöschte Listen und Materialien kommen an', async () => {
    const a = createList('A');
    const m = createMaterial('Boden', 'geo', [page], [card('1'), card('2'), card('3')], []);
    await flush();
    const own = getState().lists.map((l) => l.id);
    await kv.set('list:neu', { ...a, id: 'neu', name: 'Neu', entries: [{ id: 'e', term: 'sea', translation: 'Meer', createdAt: 1 }] });
    await kv.set('lists', ['neu', ...own.filter((id) => id !== a.id)]);
    await kv.set(`material:${m.id}`, { ...m, name: 'Der Boden' });
    await adopt(['index', 'list:neu', `list:${a.id}`, `material:${m.id}`]);
    expect(findList('neu')?.entries).toHaveLength(1);
    expect(findList(a.id)).toBeNull();
    expect(findMaterial(m.id)?.name).toBe('Der Boden');
  });

  it('was hier noch ungesichert ist, wird nicht überschrieben', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let full = false;
    await initStore({ ...kv, set: (k, v) => (full ? Promise.reject(new Error('voll')) : kv.set(k, v)) });
    await flush();
    full = true;
    updateSettings({ tempo: 'fast' });
    await flush();
    await adopt(['profile']);
    expect(getState().profile.settings.tempo).toBe('fast');
  });
});

describe('Sicherung einspielen', () => {
  const backupOf = async (fill: () => void) => {
    await initStore(memoryKv());
    fill();
    const text = exportBackup();
    await initStore(kv);
    return text;
  };
  const exam = (at: number) => addExam({ at, subject: 'bio', title: 'Zelle', total: 10, correct: 8, grade: 2, topics: [] });

  it('ergänzt nur: Münzen, Figuren, Rekorde und Prüfungen beider Geräte bleiben', async () => {
    const text = await backupOf(() => {
      for (let i = 1; i <= 4; i++) finishRun(run(100 * i, 1));
      exam(5000);
    });
    for (let i = 0; i < 2; i++) finishRun(run(9000 + i, 3000));
    exam(7000);
    const bought = ['fuchs', 'eule', 'robo', 'mika', 'panda'].find((id) => buyCharacter(id)) ?? getState().profile.characters.at(-1)!;
    const here = getState().profile;
    importBackup(text);
    const p = getState().profile;
    expect(p.gamesPlayed).toBe(4);
    expect(p.coins).toBe(here.coins);
    expect(p.highscore).toBe(9001);
    expect(p.characters).toContain(bought);
    expect(p.character).toBe(here.character);
    expect(Object.keys(p.achievements)).toEqual(expect.arrayContaining(Object.keys(here.achievements)));
    expect(p.exams.map((e) => e.at)).toEqual([7000, 5000]);
    expect(p.highscores.map((h) => h.score)).toEqual([9001, 9000, 400, 300, 200, 100]);
  });

  it('dieselbe Liste auf zwei Geräten erweitert: Die Wörter und Lernstände beider bleiben', async () => {
    const l = createList('Unit 7');
    addEntries(l.id, [{ term: 'tree', translation: 'Baum' }]);
    const file = JSON.parse(exportBackup());
    // Hier kommt „sea“ dazu, und „tree“ ist geübt; das andere Gerät hat später „sky“ ergänzt
    addEntries(l.id, [{ term: 'sea', translation: 'Meer' }]);
    const tree = findList(l.id)!.entries[0];
    recordAnswer(answer({ listId: l.id, entryId: tree.id, asked: 'term' }));
    const other = file.lists.find((x: { id: string }) => x.id === l.id);
    other.updatedAt = Date.now() + 60_000;
    other.entries.push({ id: 'anderes', term: 'sky', translation: 'Himmel', createdAt: 5 }, { id: 'doppelt', term: 'Sea', translation: 'meer', createdAt: 6 });
    importBackup(JSON.stringify(file));
    const { entries } = findList(l.id)!;
    expect(entries.map((e) => e.term)).toEqual(['tree', 'sky', 'Sea']);
    expect(entries[0].stats?.seen).toBe(1);
    // Und mit einer älteren Datei bleibt hier alles, wie es ist
    other.updatedAt = 1;
    other.entries = [];
    importBackup(JSON.stringify(file));
    expect(findList(l.id)!.entries).toHaveLength(3);
  });

  it('eigene Fragen in einem Material bleiben, wenn die Datei eine neuere Fassung davon hat', () => {
    const m = createMaterial('Boden', 'geo', [page], [card('1'), card('2'), card('3')], []);
    const file = JSON.parse(exportBackup());
    const other = file.materials.find((x: { id: string }) => x.id === m.id);
    Object.assign(other, { updatedAt: Date.now() + 60_000, name: 'Der Boden', cards: other.cards.slice(1) });
    importBackup(JSON.stringify(file));
    expect(findMaterial(m.id)?.name).toBe('Der Boden');
    expect(findMaterial(m.id)?.cards.map((c) => c.id)).toEqual(['2', '3', '1']);
  });

  it('auch ein Stand mit weniger Runden trägt bei, zweimal einspielen ändert nichts mehr', async () => {
    const text = await backupOf(() => {
      finishRun(run(50, 1));
      recordAnswer(answer({ subject: 'geo', topic: 'geo.staedte', entryId: 'g1' }));
      exam(5000);
    });
    for (let i = 1; i <= 3; i++) finishRun(run(100 * i, 1));
    importBackup(text);
    const once = JSON.stringify(getState().profile);
    expect(getState().profile.gamesPlayed).toBe(3);
    expect(getState().profile.exams).toHaveLength(1);
    expect(getState().profile.topics['geo.staedte']?.seen).toBe(1);
    importBackup(text);
    expect(JSON.stringify(getState().profile)).toBe(once);
  });
});

describe('Eine ältere Sicherung öffnet nichts wieder, was längst abgeschlossen ist', () => {
  const item = { id: 'a1', kind: 'einfach' as const, topic: 'bio.zellen', level: 1 as const, points: 1, caption: '', prompt: 'Kraftwerk der Zelle?', answers: ['Mitochondrium', 'Zellkern', 'Ribosom'], correct: 0, parts: [{ id: 'x', topic: 'bio.zellen', level: 1 as const, prompt: 'Kraftwerk der Zelle?', answer: 'Mitochondrium', wrong: ['Zellkern', 'Ribosom'] }] };
  const question = { id: 'offen:1', kind: 'definieren' as const, topic: 'bio.zellen', level: 1 as const, prompt: 'Erkläre den Begriff „Zelle“.', model: 'Kleinster Baustein.', points: ['Kleinster Baustein.'], terms: ['Baustein'], covers: ['zelle'] };

  it('Prüfung, mündliche Prüfung und Lernreise', () => {
    begin({ subject: 'bio', title: 'Zelle', level: 'gemischt', kinds: ['einfach'], limit: 0, items: [item] });
    beginTalk({ subject: 'bio', title: 'Zelle', questions: [question] });
    startTrip(asPlace(CITIES[0]), asPlace(CITIES[1]), 60, 30);
    addLearning(600, 'runde', 'Zelle');
    const old = exportBackup();
    submit();
    reveal();
    judge('unsicher');
    finishTalk();
    endTrip();
    importBackup(old);
    expect(exams.get()).toMatchObject({ running: null, done: [{ title: 'Zelle' }] });
    expect(talks.get()).toMatchObject({ running: null, done: [{ title: 'Zelle' }] });
    expect(travel.get().trip).toBeNull();
    expect(travel.get().past).toHaveLength(1);
  });

  it('wer die mündliche Prüfung gleich nach der Einschätzung beendet, findet die Frage in der Fehlerliste', () => {
    beginTalk({ subject: 'bio', title: 'Zelle', questions: [question, { ...question, id: 'offen:2' }] });
    reveal();
    judge('unsicher');
    finishTalk();
    expect(mistakes.get().items.map((m) => m.entryId)).toEqual(['offen:1']);
  });
});

describe('Vokabelliste löschen', () => {
  it('„Widerrufen“ bringt Vokabeln, Lernstand und Auswahl zurück', async () => {
    const l = createList('Unit 7');
    addEntries(l.id, [{ term: 'tree', translation: 'Baum' }]);
    const entry = findList(l.id)!.entries[0];
    recordAnswer(answer({ listId: l.id, entryId: entry.id, asked: 'term' }));
    const before = findList(l.id);
    const gone = deleteList(l.id)!;
    expect(findList(l.id)).toBeNull();
    restoreList(gone);
    await flush();
    await initStore(kv);
    expect(findList(l.id)).toEqual(before);
    expect(deleteList('gibt-es-nicht')).toBeNull();
  });
});

describe('Material löschen', () => {
  it('„Widerrufen“ bringt auch Lernstand und Auswahl zurück', async () => {
    const m = createMaterial('Boden', 'geo', [page], [card('1'), card('2'), card('3')], [{ id: 't1', title: 'Boden' }]);
    recordAnswer(answer({ subject: 'geo', topic: `mat.${m.id}.t1`, entryId: `m:${m.id}:1` }));
    const { topics, choice } = getState().profile;
    const tasks = getState().tasks;
    const gone = deleteMaterial(m.id)!;
    expect(findMaterial(m.id)).toBeNull();
    expect(getState().profile.topics[`mat.${m.id}.t1`]).toBeUndefined();
    restoreMaterial(gone);
    await flush();
    await initStore(kv);
    expect(findMaterial(m.id)?.cards).toHaveLength(3);
    expect(getState().profile.topics).toEqual(topics);
    expect(getState().tasks).toEqual(tasks);
    expect(getState().profile.choice.materials.geo).toBe(choice.materials.geo);
  });
});

it('Tests im Lauf und geschriebene Prüfungen sind zu unterscheiden, auch in alten Spielständen', () => {
  const base = { at: 1, subject: 'bio' as const, title: 'Zelle', total: 10, correct: 8, grade: 2, topics: [] };
  expect(isRunnerTest(base)).toBe(true);
  expect(isRunnerTest({ ...base, length: 'simulation', points: 8, maxPoints: 12 })).toBe(true);
  expect(isRunnerTest({ ...base, points: 8, maxPoints: 12 })).toBe(false);
});
