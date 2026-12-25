import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TAPE_STEP, type Tape } from '../../src/game/ghost';
import { MAX_GHOSTS, deleteGhost, findGhost, ghostBook, ghostUsable, noteTimes, raceTime, restoreGhost, rival, saveGhost, setRival } from '../../src/modi/geister';
import { makePlan } from '../../src/modi/plan';
import { travel } from '../../src/reise/reise';
import { exportShelves, flushShelves, loadShelves, shelf } from '../../src/vocab/ablage';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { addEntries, backupBeforeUpdate, createList, damagedData, dismissDamage, exportBackup, findList, flush, getState, importBackup, initStore, isUntouched } from '../../src/vocab/store';

const tape = (metres: number, seconds: number): Tape => {
  const n = Math.round(seconds / TAPE_STEP);
  return { way: Array.from({ length: n }, () => Math.floor((metres * 100) / n)), marks: [], time: seconds, distance: metres };
};
const ghost = (metres = 500, seconds = 50) => ({ at: 1, seed: 7, tempo: 'normal' as const, interval: 10, think: 7, world: 'stadt' as const, character: 'fuchs', score: 100, correct: 5, tape: tape(metres, seconds) });

let kv: KV;
beforeEach(async () => {
  vi.restoreAllMocks();
  kv = memoryKv();
  await initStore(kv);
});
const reload = async () => {
  await flush();
  await flushShelves();
  await initStore(kv);
};

describe('Ghosts aufheben', () => {
  it('speichern, wählen, neu laden', async () => {
    const g = saveGhost(ghost())!;
    setRival(g.id);
    await reload();
    expect(rival(['stadt'])?.id).toBe(g.id);
    expect(findGhost(g.id)?.tape.distance).toBe(500);
  });

  it('höchstens sechs; danach nur noch ersetzen, der gewählte Gegner zieht mit um', () => {
    const all = Array.from({ length: MAX_GHOSTS }, () => saveGhost(ghost())!);
    expect(all.every(Boolean)).toBe(true);
    expect(saveGhost(ghost())).toBeNull();
    setRival(all[2].id);
    const next = saveGhost(ghost(900, 80), all[2].id)!;
    expect(ghostBook.get().ghosts).toHaveLength(MAX_GHOSTS);
    expect(ghostBook.get().rival).toBe(next.id);
    expect(findGhost(all[2].id)).toBeNull();
  });

  it('löschen und rückgängig machen', () => {
    const [a, b] = [saveGhost(ghost())!, saveGhost(ghost())!];
    setRival(a.id);
    deleteGhost(a.id);
    expect(ghostBook.get()).toMatchObject({ rival: null, ghosts: [{ id: b.id }] });
    restoreGhost(a, 1, true);
    expect(ghostBook.get().ghosts.map((g) => g.id)).toEqual([b.id, a.id]);
    expect(ghostBook.get().rival).toBe(a.id);
  });

  it('nach einem Umbau der Strecke oder ohne die Welt tritt er nicht an', () => {
    const g = saveGhost(ghost())!;
    expect(ghostUsable(g, ['stadt'])).toBe(true);
    expect(ghostUsable({ ...g, track: 0 }, ['stadt'])).toBe(false);
    expect(ghostUsable({ ...g, world: 'schloss' as never }, ['stadt'])).toBe(false);
  });

  it('Bestzeiten je Tempo, nur Besseres zählt', () => {
    expect(noteTimes(tape(600, 60), 'normal')).toMatchObject({ metres: 500 });
    const t = ghostBook.get().times['normal.500'];
    expect(t).toBeCloseTo(50, 0);
    expect(noteTimes(tape(600, 70), 'normal')).toBeNull();
    expect(noteTimes(tape(600, 55), 'normal')).toMatchObject({ before: t });
    expect(noteTimes(tape(600, 70), 'fast')).not.toBeNull();
    expect(raceTime(151.42)).toBe('2:31,4');
  });

  it('der nächste freie Lauf bekommt Strecke und Tempo des Ghosts', async () => {
    const g = saveGhost({ ...ghost(), seed: 4711, tempo: 'fast', interval: 8, think: 5 })!;
    expect(await makePlan({ kind: 'mode' })).toMatchObject({ record: true });
    setRival(g.id);
    expect(await makePlan({ kind: 'mode' })).toMatchObject({ seed: 4711, tempo: 'fast', interval: 8, think: 5, world: 'stadt', ghost: { id: g.id } });
  });
});

describe('Beschädigte und fremde Daten', () => {
  it('kaputte Ablage: leer beginnen, Original aufheben, Bescheid geben', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await kv.set('ghosts', { v: 1, data: { ghosts: 'kaputt' } });
    await initStore(kv);
    expect(ghostBook.get().ghosts).toEqual([]);
    expect(getState().damaged).toEqual(['ghosts']);
    expect(await kv.get('ghosts.defekt')).toEqual({ v: 1, data: { ghosts: 'kaputt' } });
    expect(await damagedData()).toContain('kaputt');
    dismissDamage();
    expect(getState().damaged).toEqual([]);
  });

  it('ein zweiter Schaden überschreibt den ersten Fund nicht', async () => {
    await kv.set('ghosts', { v: 1, data: { ghosts: 'erst' } });
    await initStore(kv);
    await kv.set('ghosts', { v: 1, data: { ghosts: 'zweit' } });
    await initStore(kv);
    expect(await kv.get('ghosts.defekt')).toEqual({ v: 1, data: { ghosts: 'erst' } });
    expect(await kv.get('ghosts.2.defekt')).toEqual({ v: 1, data: { ghosts: 'zweit' } });
    expect(JSON.parse(await damagedData())).toHaveProperty(['ghosts.2.defekt']);
  });

  it('gewarnt wird einmal, beim nächsten Start ist wieder alles in Ordnung', async () => {
    await kv.set('reise', 'zerstört');
    await initStore(kv);
    expect(getState().damaged).toEqual(['reise']);
    await flush();
    await initStore(kv);
    expect(getState().damaged).toEqual([]);
    expect(await kv.get('reise.defekt')).toBe('zerstört');
  });

  it('lässt sich nichts beiseitelegen, bleibt das Original unangetastet', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await kv.set('reise', 'zerstört');
    const full: KV = { ...kv, get: kv.get.bind(kv), keys: kv.keys.bind(kv), set: async (k, v) => (k.endsWith('.defekt') ? Promise.reject(new Error('voll')) : kv.set(k, v)) };
    await loadShelves(full);
    await flushShelves();
    expect(await kv.get('reise')).toBe('zerstört');
  });

  it('Daten einer neueren Fassung werden nicht geraten, sondern aufgehoben', async () => {
    await kv.set('reise', { v: 99, data: { trip: null } });
    await initStore(kv);
    expect(getState().damaged).toEqual(['reise']);
    expect(travel.get().trip).toBeNull();
    expect(await kv.get('reise.defekt')).toEqual({ v: 99, data: { trip: null } });
  });

  it('eine unlesbare Aufnahme nimmt die anderen nicht mit', async () => {
    saveGhost(ghost());
    await flushShelves();
    const box = (await kv.get<{ v: number; data: { ghosts: unknown[] } }>('ghosts'))!;
    box.data.ghosts.push(null, { tape: 5 });
    await kv.set('ghosts', box);
    await initStore(kv);
    expect(ghostBook.get().ghosts).toHaveLength(1);
    expect(getState().damaged).toEqual([]);
  });

  it('Spielstand mit Müll: Listen bleiben, nichts stürzt ab', async () => {
    const l = createList('Meine', 'en', 'de');
    addEntries(l.id, [{ term: 'dog', translation: 'Hund' }]);
    await flush();
    const raw = (await kv.get<{ entries: unknown[] }>(`list:${l.id}`))!;
    await kv.set(`list:${l.id}`, { ...raw, entries: [null, 7, ...raw.entries] });
    await kv.set('profile', 'zerstört');
    await kv.set('lists', { nicht: 'da' });
    await initStore(kv);
    expect(findList(l.id)!.entries.map((e) => e.term)).toEqual(['dog']);
    expect(getState().damaged).toEqual(expect.arrayContaining(['profile', 'lists']));
    expect(await kv.get('profile.defekt')).toBe('zerstört');
  });

  it('Lesefehler der Datenbank werden gemeldet, statt mit leerem Stand zu überschreiben', async () => {
    const broken: KV = { ...kv, get: async () => Promise.reject(new Error('Platte')) };
    await expect(loadShelves(broken)).rejects.toThrow('Platte');
    await loadShelves(kv);
  });
});

describe('Sicherungen', () => {
  it('hebt den Stand vor dem Update einmal unverändert auf', async () => {
    const old = memoryKv();
    const profile = { onboarded: true, coins: 321, highscore: 999, settings: { tempo: 'fast' } };
    await old.set('profile', profile);
    await old.set('lists', ['x1']);
    await old.set('list:x1', { id: 'x1', name: 'Alt', sourceLang: 'en', targetLang: 'de', entries: [{ id: 'a', term: 'cat', translation: 'Katze' }], createdAt: 1, updatedAt: 1 });
    await initStore(old);
    // Alles ist noch da, neue Einstellungen haben ihren Standard
    expect(getState().profile).toMatchObject({ coins: 321, highscore: 999, settings: { tempo: 'fast', camera: true, dodge: true, motion: 'auto', effects: 'full' } });
    expect(getState().lists[0].entries[0].term).toBe('cat');
    const text = (await backupBeforeUpdate())!;
    expect(JSON.parse(text)).toMatchObject({ app: 'vocab-runner', profile, lists: [{ id: 'x1' }] });
    // beim zweiten Start wird sie nicht überschrieben
    await flush();
    await initStore(old);
    expect(await backupBeforeUpdate()).toBe(text);
    // und sie lässt sich wieder einspielen
    await initStore(memoryKv());
    importBackup(text);
    expect(getState().lists.some((l) => l.name === 'Alt')).toBe(true);
  });

  it('ganz neu: keine Sicherung nötig', async () => {
    expect(await backupBeforeUpdate()).toBeNull();
    expect(isUntouched()).toBe(true);
  });

  it('Sicherungsdatei nimmt Ghosts mit und führt sie zusammen, Doppelte nicht', async () => {
    const g = saveGhost(ghost())!;
    noteTimes(tape(600, 60), 'normal');
    expect(isUntouched()).toBe(false);
    const file = exportBackup();
    await initStore(memoryKv());
    const mine = saveGhost(ghost(300, 30))!;
    importBackup(file);
    importBackup(file);
    expect(ghostBook.get().ghosts.map((x) => x.id)).toEqual([mine.id, g.id]);
    expect(ghostBook.get().times['normal.500']).toBeGreaterThan(0);
  });

  it('Zusammenführen verliert bei einer kaputten Datei nichts', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    saveGhost(ghost());
    const before = exportShelves();
    const file = JSON.parse(exportBackup());
    file.extras = { ghosts: { v: 1, data: { ghosts: [1, 2] } }, reise: 5 };
    importBackup(JSON.stringify(file));
    expect(exportShelves()).toEqual(before);
  });
});

describe('Baustein Ablage', () => {
  it('fehlgeschlagenes Speichern wird nachgeholt', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = shelf<{ n: number }>({ key: 'probe', version: 1, empty: () => ({ n: 0 }), clean: (r) => r as { n: number }, merge: (m) => m, isEmpty: (v) => !v.n });
    let full = true;
    const flaky: KV = { ...kv, set: async (k, v) => (full ? Promise.reject(new Error('voll')) : kv.set(k, v)) };
    await loadShelves(flaky);
    s.set({ n: 5 });
    await flushShelves();
    full = false;
    await flushShelves();
    expect(await kv.get('probe')).toEqual({ v: 1, data: { n: 5 } });
  });
});
