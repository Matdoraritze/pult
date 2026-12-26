import { beforeEach, describe, expect, it } from 'vitest';
import { canPlay, createQuizProvider, labelsFor } from '../../src/ui/quiz-provider';
import { CHARACTERS, DEFAULT_CHARACTER } from '../../src/game/characters';
import { clearMistakes, mistakes } from '../../src/lernen/fehler';
import { dayKey, levelOf, levelReward } from '../../src/lernen/stand';
import { STAGES } from '../../src/modi/abenteuer';
import { MODES } from '../../src/modi/modi';
import { TREASURES } from '../../src/modi/schaetze';
import { clearTalks, talks } from '../../src/pruefung/muendlich';
import { clearExams, exams } from '../../src/pruefung/versuch';
import { ACHIEVEMENTS, achievementById, fraction, newlyReached, progressOf, type RunProgress } from '../../src/vocab/achievements';
import { memoryKv, type KV } from '../../src/vocab/kv';
import {
  addEntries,
  addExam,
  buyCharacter,
  chooseTrail,
  createList,
  deleteEntries,
  deleteList,
  exportBackup,
  findList,
  finishRun,
  flush,
  getState,
  grantAchievements,
  grantTrails,
  importBackup,
  initStore,
  isUntouched,
  noteCards,
  noteMap,
  recordAnswer,
  resetStats,
  restoreEntries,
  selectCharacter,
  settleLearning,
  swapListSides,
  updateEntry,
  updateSettings,
} from '../../src/vocab/store';
import { answerKey } from '../../src/vocab/text';
import { DEFAULT_SETTINGS, defaultProfile, type AnswerRecord, type Profile } from '../../src/vocab/types';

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

  it('gelöschte Beispielliste kommt nach dem Neuladen nicht zurück, auch wenn noch nie gespielt wurde', async () => {
    deleteList(getState().lists[0].id);
    await flush();
    await initStore(kv);
    expect(getState().lists).toHaveLength(0);
    expect(getState().profile.activeListId).toBeNull();
  });

  it('Rekord, Münzen und Spielzähler', () => {
    expect(finishRun(run(120, 7)).newHighscore).toBe(true);
    expect(finishRun(run(80, 3)).newHighscore).toBe(false);
    const p = getState().profile;
    expect([p.highscore, p.coins, p.gamesPlayed]).toEqual([120, 10 + achievementById('games-1')!.reward, 2]);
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

/** Browser mit einem bestimmten gespeicherten Profil öffnen. */
async function open(profile: unknown) {
  kv = memoryKv();
  await kv.set('profile', profile);
  await initStore(kv);
}
/** Seite neu laden: alles aus dem Speicher lesen. */
async function reload() {
  await flush();
  await initStore(kv);
}
const profile = () => getState().profile;

/** So sah das Profil in Version 1 aus (vor Figuren, Erfolgen, Power-ups und Bestenliste). */
const V1 = {
  highscore: 8420,
  coins: 640,
  coinsCollected: 640,
  gamesPlayed: 9,
  correct: 61,
  wrong: 14,
  bestStreak: 8,
  totalDistance: 9100,
  activeListId: null,
  settings: { questionInterval: 12, direction: 'reverse', tempo: 'fast', sound: false, haptics: true },
  mistakes: [],
  onboarded: true,
  lastRun: { score: 3100, coins: 40, distance: 1210, correct: 6, wrong: 1, bestStreak: 4, durationSec: 80, newHighscore: false, answers: [], listId: null, endedAt: 1 },
};

describe('Unberührter Speicher (Voraussetzung für den Wechsel auf https://)', () => {
  it('nur beim allerersten Besuch, auch nach dem Neuladen', async () => {
    expect(isUntouched()).toBe(true);
    await flush();
    await initStore(kv);
    expect(isUntouched()).toBe(true);
  });

  const changes: [string, () => unknown][] = [
    ['gespielte Runde', () => finishRun(run(100))],
    ['einzelne Antwort in einer abgebrochenen Runde', () => {
      const l = getState().lists[0];
      const e = l.entries[0];
      recordAnswer({ listId: l.id, entryId: e.id, prompt: e.term, correctAnswer: e.translation, chosen: e.translation, correct: true, asked: 'term', at: 1 });
    }],
    ['eigene Liste', () => createList('Meine Liste')],
    ['neue Vokabel', async () => {
      await new Promise((r) => setTimeout(r, 5));
      addEntries(getState().lists[0].id, [{ term: 'harbour', translation: 'Hafen' }]);
    }],
    ['gelöschte Beispielliste', () => deleteList(getState().lists[0].id)],
    ['geänderte Einstellung', () => updateSettings({ questionInterval: 12 })],
    ['geänderte Lautstärke', () => updateSettings({ volume: 0.4 })],
  ];
  it.each(changes)('nicht mehr nach: %s', async (_, change) => {
    await change();
    expect(isUntouched()).toBe(false);
    await flush();
    await initStore(kv);
    expect(isUntouched()).toBe(false);
  });
});

describe('Spielstände aus Version 1', () => {
  it('bleiben vollständig erhalten und bekommen die neuen Felder', async () => {
    await open(V1);
    const p = profile();
    for (const k of ['highscore', 'coins', 'coinsCollected', 'gamesPlayed', 'correct', 'wrong', 'bestStreak', 'totalDistance', 'onboarded'] as const) expect(p[k], k).toEqual(V1[k]);
    // Einstellungen bleiben, wie sie waren; was es damals noch nicht gab, hat den Standardwert
    expect(p.settings).toEqual({ ...V1.settings, volume: 0.8, music: true, graphics: 'auto', think: 7, listen: false, onlineVoices: false, builtin: true, voices: {}, daytime: 'auto', season: 'auto', motion: 'auto', camera: true, dodge: true, rewind: true, effects: 'full', glass: 'auto', streak: 'alle', streakSound: true });
    expect(p.characters).toEqual([DEFAULT_CHARACTER]);
    expect(p.character).toBe(DEFAULT_CHARACTER);
    expect(p.achievements).toEqual({});
    expect([p.powerups, p.shieldSaves, p.combos]).toEqual([0, 0, 0]);
    expect(p.bestDistance).toBe(1210);
    // der alte Rekord eröffnet die Bestenliste
    expect(p.highscores).toEqual([{ score: 8420, distance: 0, correct: 0, at: 0, character: DEFAULT_CHARACTER }]);
    // gesparte Münzen lassen sich gleich ausgeben
    expect(buyCharacter('ben')).toBe(true);
    // schon Geleistetes zählt beim nächsten Prüfen mit
    expect(Object.keys(profile().achievements)).toEqual(expect.arrayContaining(['correct-10', 'correct-50', 'streak-3', 'distance-1000', 'character-1']));
  });

  it('gewähltes Wetter bleibt, auch aus Fassungen, die nur den Winter kannten', async () => {
    for (const season of ['auto', 'winter', 'none', 'rain'] as const) {
      await open({ ...V1, settings: { ...V1.settings, season } });
      expect(profile().settings.season).toBe(season);
    }
  });

  it('beschädigte oder fremde Werte führen nie zu einem kaputten Profil', async () => {
    await open({ ...V1, characters: ['ben', 'ben', 'gibt-es-nicht', 7], character: 'nova', achievements: { 'streak-3': 5, x: 'y' }, powerKinds: 'magnet', highscores: [null, { score: 5 }, { score: 'viel' }, { score: 90, at: 3 }], combos: -4, powerups: 'x' });
    const p = profile();
    expect(p.characters).toEqual([DEFAULT_CHARACTER, 'ben']);
    expect(p.character).toBe(DEFAULT_CHARACTER); // „nova“ gehört dem Spieler nicht
    expect(p.achievements).toEqual({ 'streak-3': 5 });
    expect(p.powerKinds).toEqual([]);
    expect(p.highscores.map((h) => h.score)).toEqual([90, 5]);
    expect(p.highscores[1]).toEqual({ score: 5, distance: 0, correct: 0, at: 0, character: DEFAULT_CHARACTER });
    expect([p.combos, p.powerups]).toEqual([0, 0]);
    await open({ ...V1, settings: { questionInterval: 'oft', direction: 'quer', tempo: 'fast', sound: false, volume: 7, music: 'ja', graphics: 'ultra', fremd: 1 } });
    expect(profile().settings).toEqual({ questionInterval: 10, direction: 'forward', tempo: 'fast', sound: false, volume: 1, music: true, haptics: true, graphics: 'auto', think: 7, listen: false, onlineVoices: false, builtin: true, voices: {}, daytime: 'auto', season: 'auto', motion: 'auto', camera: true, dodge: true, rewind: true, effects: 'full', glass: 'auto', streak: 'alle', streakSound: true });
    await open({ ...V1, settings: { listen: 'ja', onlineVoices: 1, voices: { en: 'daniel', fr: 4 }, daytime: 'mitternacht', builtin: 0, season: 'sommer', motion: 'wild', camera: 'an', dodge: 0, effects: 3 } });
    expect(profile().settings).toEqual({ ...DEFAULT_SETTINGS, voices: { en: 'daniel' } });
    await open({ ...V1, settings: null });
    expect(profile().settings).toEqual(DEFAULT_SETTINGS);
    await open(null);
    expect(profile().coins).toBe(0);
    await open('unsinn');
    expect(profile().characters).toEqual([DEFAULT_CHARACTER]);
  });
});

describe('Figuren', () => {
  const ben = CHARACTERS.find((c) => c.id === 'ben')!;

  it('kosten Münzen, werden ausgewählt und bleiben nach dem Neuladen', async () => {
    expect(buyCharacter('ben')).toBe(false); // noch keine Münzen
    expect(profile().characters).toEqual([DEFAULT_CHARACTER]);
    finishRun(run(50, ben.price + 30));
    expect(buyCharacter('ben')).toBe(true);
    // Preis abgezogen, Belohnungen für „Erster Lauf“ und „Neuer Look“ gutgeschrieben
    expect(profile().coins).toBe(30 + achievementById('games-1')!.reward + achievementById('character-1')!.reward);
    expect(profile().character).toBe('ben');
    await reload();
    expect(profile().characters).toEqual([DEFAULT_CHARACTER, 'ben']);
    expect(profile().character).toBe('ben');
    // kein zweites Mal bezahlen
    const coins = profile().coins;
    expect(buyCharacter('ben')).toBe(false);
    expect(profile().coins).toBe(coins);
  });

  it('nur freigeschaltete lassen sich auswählen', async () => {
    selectCharacter('nova');
    expect(profile().character).toBe(DEFAULT_CHARACTER);
    finishRun(run(50, 1000));
    buyCharacter('lia');
    selectCharacter(DEFAULT_CHARACTER);
    expect(profile().character).toBe(DEFAULT_CHARACTER);
    selectCharacter('lia');
    await reload();
    expect(profile().character).toBe('lia');
    expect(buyCharacter('gibt-es-nicht')).toBe(false);
  });
});

describe('Lernfortschritt und Laufspuren', () => {
  const ask = (e: { id: string; term: string; translation: string }, correct: boolean, at: number, level?: 1 | 2 | 3) => {
    const rec: AnswerRecord = { listId: getState().lists[0].id, entryId: e.id, prompt: e.term, correctAnswer: e.translation, chosen: correct ? e.translation : 'x', correct, asked: 'term', at, topic: 'vok.test', ...(level ? { level } : {}) };
    recordAnswer(rec);
    return rec;
  };

  it('Umgelerntes bringt zusätzliche Erfahrung und wird gezählt', () => {
    const e = getState().lists[0].entries[0];
    expect(ask(e, true, 1).fixed).toBeUndefined();
    ask(e, false, 2);
    const before = profile().xp;
    expect(ask(e, true, 3).fixed).toBe(true);
    const gain = profile().xp - before;
    expect(profile().fixed).toBe(1);
    const mid = profile().xp;
    expect(ask(e, true, 4).fixed).toBeUndefined();
    expect(gain).toBeGreaterThan(profile().xp - mid);
  });

  it('Lernziele bringen ihre Münzen genau einmal', () => {
    const e = getState().lists[0].entries[0];
    for (let i = 0; i < 7; i++) ask(e, false, i);
    expect(profile().coins).toBe(0);
    ask(e, false, 8);
    expect(profile().topics['vok.test'].goal).toBe(1);
    expect(profile().coins).toBe(20);
    ask(e, false, 9);
    expect(profile().coins).toBe(20);
  });

  it('Laufspuren gibt es für Lernfortschritt, wählen kann man nur verdiente', async () => {
    chooseTrail('gold');
    expect(profile().trail).toBe('keine');
    expect(grantTrails(14)).toEqual([]);
    expect(grantTrails(15).map((t) => t.id)).toEqual(['gold']);
    expect(grantTrails(15)).toEqual([]);
    chooseTrail('gold');
    await reload();
    expect(profile().trail).toBe('gold');
    resetStats();
    expect(profile().trails).toContain('gold');
  });

  it('jede Runde kommt in die Entwicklung, Ausdauer zählt auch mit Fehlern', async () => {
    const e = getState().lists[0].entries[0];
    const answers = Array.from({ length: 10 }, (_, i) => ask(e, false, i + 1));
    const before = profile().xp;
    const s = finishRun({ ...run(100, 0), correct: 0, wrong: 10, answers, endedAt: 5000, focusRuns: 2 });
    expect(s.stay).toBe(15);
    expect(profile().xp).toBe(before + 15);
    expect(profile().focusRuns).toBe(2);
    for (let i = 0; i < 40; i++) finishRun({ ...run(100, 0), endedAt: 6000 + i });
    await reload();
    expect(profile().runs).toHaveLength(30);
    expect(profile().runs.at(-1)).toMatchObject({ correct: 1, wrong: 0, at: 6039 });
  });

  it('Spielstände der Vorversion laufen weiter und behalten alles', async () => {
    const old = JSON.parse(JSON.stringify({ ...defaultProfile(), coins: 321, xp: 900, bestStreak: 17, topics: { 'mathe.brueche': { seen: 40, correct: 33, skill: 0.7, recent: '1'.repeat(30), last: 5 } } })) as Record<string, unknown>;
    for (const k of ['fixed', 'hard', 'focusRuns', 'trails', 'trail', 'runs']) delete old[k];
    kv = memoryKv();
    await kv.set('profile', old);
    await initStore(kv);
    expect(profile()).toMatchObject({ coins: 321, xp: 900, bestStreak: 17, fixed: 0, hard: 0, focusRuns: 0, trails: ['keine'], trail: 'keine', runs: [] });
    expect(profile().topics['mathe.brueche']).toMatchObject({ seen: 40, correct: 33 });
    expect(grantTrails().map((t) => t.id)).toEqual(['gold']);
  });
});

describe('Erfolge', () => {
  const during = (over: Partial<RunProgress>): RunProgress => ({ coins: 0, distance: 0, score: 0, bestStreak: 0, powerups: 0, powerKinds: [], shieldSaves: 0, combos: 0, focusRuns: 0, ...over });

  it('vollständig beschrieben, eindeutig und alle erreichbar', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(ACHIEVEMENTS.map((a) => a.icon)).size).toBe(ACHIEVEMENTS.length);
    const champion: Profile = {
      ...defaultProfile(),
      correct: 9999, coinsCollected: 99999, gamesPlayed: 999, bestStreak: 99, highscore: 999999, bestDistance: 99999, totalDistance: 999999,
      powerups: 99, powerKinds: ['magnet', 'shield', 'double', 'boost'], shieldSaves: 9, combos: 99, characters: ['juna', 'ben'],
      xp: 999999, subjects: ['vokabeln', 'geschichte', 'mathe', 'chemie', 'bio', 'geo'], bossWins: 99, chests: 99, duels: 9, worlds: ['stadt', 'tempel'], modes: MODES.map((m) => m.id),
      treasures: Object.fromEntries(TREASURES.map((t) => [t.id, 1])), adventure: Object.fromEntries(STAGES.map((s) => [s.id, 3])), bests: { 'zeit.60': 12 },
      exams: [{ at: 1, subject: 'mathe', title: 'Alle Themen', total: 15, correct: 15, grade: 1, topics: [] }],
      fixed: 99, hard: 99, focusRuns: 9, cards: 999, maps: 3, records: 2,
      topics: Object.fromEntries(['a', 'b', 'c'].map((id) => [id, { seen: 99, correct: 90, skill: 1, recent: '1'.repeat(30), last: 1, days: 9, goal: 3 as const }])),
      days: Array.from({ length: 9 }, (_, i) => ({ day: dayKey(Date.now() - (8 - i) * 864e5), correct: 3, wrong: 1, xp: 30, runs: 1 })),
    };
    const fresh = progressOf(defaultProfile());
    const done = progressOf(champion, undefined, 1);
    for (const a of ACHIEVEMENTS) {
      expect(a.name.length, a.id).toBeGreaterThan(2);
      expect(a.desc.length, a.id).toBeGreaterThan(8);
      expect(a.reward, a.id).toBeGreaterThan(0);
      expect(fraction(a, fresh), a.id).toBeLessThan(1);
      expect(fraction(a, done), a.id).toBe(1);
    }
    expect(newlyReached(defaultProfile(), fresh)).toEqual([]);
    expect(newlyReached(champion, done)).toHaveLength(ACHIEVEMENTS.length);
  });

  it('werden schon während der Runde freigeschaltet, belohnt und nur einmal vergeben', async () => {
    const first = grantAchievements(during({ bestStreak: 3, powerups: 1, powerKinds: ['magnet'] })).map((a) => a.id);
    expect(first.sort()).toEqual(['power-1', 'streak-3']);
    const reward = achievementById('power-1')!.reward + achievementById('streak-3')!.reward;
    expect(profile().coins).toBe(reward);
    expect(grantAchievements(during({ bestStreak: 4, powerups: 2 }))).toEqual([]);
    const s = finishRun({ ...run(400, 10), bestStreak: 4, powerups: 2, powerKinds: ['magnet'], combos: 1 });
    expect(s.unlocked).toEqual(['games-1']);
    const after = reward + achievementById('games-1')!.reward + 10;
    expect(profile().coins).toBe(after);
    await reload();
    expect(Object.keys(profile().achievements).sort()).toEqual(['games-1', 'power-1', 'streak-3']);
    expect(profile().achievements['streak-3']).toBeGreaterThan(1.6e12); // Zeitpunkt
    expect(grantAchievements()).toEqual([]);
    expect(profile().coins).toBe(after);
  });

  it('ein Rekord zählt erst, wenn ein eigener Wert übertroffen ist', () => {
    expect(finishRun(run(100)).unlocked).not.toContain('record-1');
    expect(finishRun(run(90)).unlocked).not.toContain('record-1');
    expect(finishRun(run(130)).unlocked).toContain('record-1');
    expect(finishRun(run(150)).unlocked).not.toContain('record-1');
    expect(profile().records).toBe(2);
  });

  it('Lernen ohne Runner wird genauso belohnt: Karten, Mindmap und alle vier Wege', async () => {
    noteCards(24);
    expect(grantAchievements()).toEqual([]);
    noteCards(1);
    expect(grantAchievements().map((a) => a.id)).toEqual(['cards-25']);
    noteMap();
    noteMap();
    expect(profile().maps).toBe(2);
    expect(profile().achievements['map-1']).toBeGreaterThan(0);
    finishRun(run(50));
    expect(profile().achievements['ways-4']).toBeUndefined();
    addExam({ at: 1, subject: 'mathe', title: 'Alle Themen', total: 15, correct: 9, grade: 3, topics: [] });
    expect(grantAchievements().map((a) => a.id)).toEqual(expect.arrayContaining(['ways-4', 'exam-1']));
    await reload();
    expect(grantAchievements()).toEqual([]);
    expect(profile()).toMatchObject({ cards: 25, maps: 2 });
  });

  it('am Rundenende: Zähler, Belohnungen und Zusammenfassung stimmen', async () => {
    const s = finishRun({ ...run(12000, 40), distance: 1500, bestStreak: 10, powerups: 4, powerKinds: ['magnet', 'shield', 'double', 'boost'], shieldSaves: 1, combos: 3, comboCoins: 40 });
    expect([...s.unlocked!].sort()).toEqual(['distance-1000', 'games-1', 'power-1', 'power-all', 'score-10000', 'shield-1', 'streak-10', 'streak-3']);
    const rewards = s.unlocked!.reduce((n, id) => n + achievementById(id)!.reward, 0);
    await reload();
    const p = profile();
    expect(p.coins).toBe(40 + rewards);
    expect(p.coinsCollected).toBe(40); // Belohnungen zählen nicht als gesammelt
    expect([p.bestDistance, p.powerups, p.shieldSaves, p.combos]).toEqual([1500, 4, 1, 3]);
    expect(p.lastRun!.unlocked).toEqual(s.unlocked);
  });

  it('richtige Antworten zählen über alle Runden', () => {
    const list = getState().lists[0];
    const e = list.entries[0];
    for (let i = 0; i < 9; i++) recordAnswer({ listId: list.id, entryId: e.id, prompt: e.term, correctAnswer: e.translation, chosen: e.translation, correct: true, asked: 'term', at: i });
    // acht Antworten zu einem Thema: das erste Lernziel, aber noch keine zehn Richtigen
    expect(grantAchievements().map((a) => a.id)).toEqual(['goal-1']);
    recordAnswer({ listId: list.id, entryId: e.id, prompt: e.term, correctAnswer: e.translation, chosen: e.translation, correct: true, asked: 'term', at: 10 });
    expect(grantAchievements().map((a) => a.id)).toEqual(['correct-10']);
  });
});

describe('Bestenliste und Zurücksetzen', () => {
  it('zeigt die zehn besten Läufe mit Figur und Platzierung', async () => {
    for (let i = 1; i <= 12; i++) finishRun({ ...run(i * 100), endedAt: i });
    expect(profile().highscores.map((h) => h.score)).toEqual([1200, 1100, 1000, 900, 800, 700, 600, 500, 400, 300]);
    expect(finishRun({ ...run(1150), endedAt: 99 }).rank).toBe(2);
    expect(finishRun({ ...run(50), endedAt: 100 }).rank).toBe(0);
    await reload();
    expect(profile().highscores).toHaveLength(10);
    expect(profile().highscores[1]).toEqual({ score: 1150, distance: 100, correct: 1, at: 99, character: DEFAULT_CHARACTER });
  });

  it('Statistik zurücksetzen lässt Münzen, Figuren, Erfolge, Einstellungen und Listen stehen', async () => {
    updateSettings({ questionInterval: 14 });
    finishRun({ ...run(900, 600), distance: 1200, bestStreak: 5 });
    buyCharacter('ben');
    const before = profile();
    const words = getState().lists[0].entries.length;
    resetStats();
    await reload();
    const p = profile();
    expect([p.highscore, p.gamesPlayed, p.bestStreak, p.bestDistance, p.combos]).toEqual([0, 0, 0, 0, 0]);
    expect(p.highscores).toEqual([]);
    expect([p.coins, p.characters, p.character, p.achievements]).toEqual([before.coins, before.characters, before.character, before.achievements]);
    expect(p.settings.questionInterval).toBe(14);
    expect(getState().lists[0].entries).toHaveLength(words);
  });

  it('Sicherung nimmt Figuren und Erfolge auf ein anderes Gerät mit', async () => {
    finishRun({ ...run(900, 600), distance: 1200, bestStreak: 5 });
    buyCharacter('ben');
    const before = profile();
    const backup = exportBackup();
    await initStore(memoryKv());
    expect(profile().characters).toEqual([DEFAULT_CHARACTER]);
    importBackup(backup);
    expect(profile().characters).toEqual(before.characters);
    expect(profile().character).toBe('ben');
    expect(profile().achievements).toEqual(before.achievements);
    expect(profile().highscores).toEqual(before.highscores);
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

describe('Lernen ohne Lauf', () => {
  const right = (n: number, at = Date.now()): AnswerRecord => ({ listId: '', entryId: `bio.zellen:${n}`, prompt: `Frage ${n}`, correctAnswer: 'a', chosen: 'a', correct: true, asked: 'term', at, subject: 'bio', topic: 'bio.zellen' });

  it('ein Levelaufstieg im Quiz bringt dieselbe Belohnung wie nach einem Lauf, aber nur einmal', async () => {
    const before = levelOf(getState().profile.xp);
    for (let n = 0; levelOf(getState().profile.xp) === before; n++) recordAnswer(right(n));
    const coins = getState().profile.coins;
    const got = settleLearning(before);
    expect(got.level).toBe(before + 1);
    expect(got.coins).toBe(levelReward(before + 1));
    expect(getState().profile.coins).toBeGreaterThanOrEqual(coins + got.coins);
    const after = getState().profile.coins;
    expect(settleLearning(got.level).coins).toBe(0);
    expect(getState().profile.coins).toBe(after);
    await flush();
    await initStore(kv);
    expect(getState().profile.coins).toBe(after);
  });

  it('ohne Aufstieg ändert sich an den Münzen nichts', () => {
    const { xp, coins } = getState().profile;
    expect(settleLearning(levelOf(xp)).coins).toBe(0);
    expect(getState().profile.coins).toBe(coins);
  });

  it('Lernverlauf löschen: Prüfungen, Gespräche und Fehler gehen, Zustimmung und Wünsche bleiben', () => {
    talks.set({ ...talks.get(), dictation: true, done: [{ id: 't', subject: 'bio', title: 'Biologie', startedAt: 1, endedAt: 2, at: 0, turns: [] }] });
    recordAnswer({ ...right(1), chosen: 'b', correct: false });
    expect(mistakes.get().items).toHaveLength(1);
    const { wish } = exams.get();
    clearTalks();
    clearExams();
    clearMistakes();
    expect(talks.get()).toMatchObject({ running: null, done: [], dictation: true });
    expect(exams.get()).toEqual({ running: null, done: [], wish });
    expect(mistakes.get()).toEqual({ items: [], seeded: true });
  });
});
