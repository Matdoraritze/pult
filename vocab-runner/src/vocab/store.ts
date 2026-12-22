// Zentraler Zustand: Vokabellisten + Profil (Statistik, Münzen, Einstellungen).
// Alles bleibt lokal im Browser (IndexedDB, notfalls localStorage). Kein Konto, kein Server.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CHARACTERS, DEFAULT_CHARACTER } from '../game/characters';
import { newlyReached, progressOf, type AchievementDef, type RunProgress } from './achievements';
import { openKv, type KV } from './kv';
import { sampleList } from './sample';
import { applyAnswer } from './srs';
import { tidy, uid } from './text';
import { DEFAULT_SETTINGS, defaultProfile } from './types';
import type { AnswerRecord, HighscoreEntry, LangCode, Profile, RunSummary, Settings, VocabEntry, VocabList } from './types';

export interface State {
  ready: boolean;
  lists: VocabList[];
  profile: Profile;
  storage: KV['kind'] | 'pending';
}

const MAX_TEXT = 160;
const MAX_MISTAKES = 150;
const MAX_HIGHSCORES = 10;

let kv: KV | null = null;
let state: State = { ready: false, lists: [], profile: defaultProfile(), storage: 'pending' };
const listeners = new Set<() => void>();
const dirty = new Set<string>();
let flushing = false;

export const getState = () => state;

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function commit(next: Partial<State>, keys: string[]) {
  state = { ...state, ...next };
  for (const k of keys) dirty.add(k);
  if (keys.length) scheduleFlush();
  for (const l of listeners) l();
}

/** Gleich nach der laufenden Aktion schreiben: Wer etwas ändert und die Seite sofort schließt, verliert nichts. */
function scheduleFlush() {
  if (flushing) return;
  flushing = true;
  queueMicrotask(() => void flush());
}

/** Ausstehende Änderungen sofort schreiben (z. B. beim Verlassen der Seite). */
export async function flush(): Promise<void> {
  flushing = false;
  if (!kv || !dirty.size) return;
  const keys = [...dirty];
  dirty.clear();
  const writes: Promise<void>[] = [];
  for (const k of keys) {
    if (k === 'profile') writes.push(kv.set('profile', state.profile));
    else if (k === 'index') writes.push(kv.set('lists', state.lists.map((l) => l.id)));
    else if (k.startsWith('list:')) {
      const id = k.slice(5);
      const list = state.lists.find((l) => l.id === id);
      writes.push(list ? kv.set(k, list) : kv.del(k));
    }
  }
  try {
    await Promise.all(writes);
  } catch (err) {
    // z. B. Speicher voll: Schlüssel wieder vormerken und später erneut versuchen
    for (const k of keys) dirty.add(k);
    console.warn('Speichern fehlgeschlagen', err);
  }
}

function sanitizeEntry(e: Partial<VocabEntry>, now: number): VocabEntry | null {
  const term = tidy(String(e.term ?? '')).slice(0, MAX_TEXT);
  const translation = tidy(String(e.translation ?? '')).slice(0, MAX_TEXT);
  if (!term || !translation) return null;
  return {
    id: typeof e.id === 'string' && e.id ? e.id : uid('e'),
    term,
    translation,
    createdAt: Number(e.createdAt) || now,
    ...(e.stats && typeof e.stats === 'object' ? { stats: e.stats } : {}),
  };
}

function sanitizeList(l: Partial<VocabList>, now: number): VocabList | null {
  if (!l || typeof l !== 'object' || !Array.isArray(l.entries)) return null;
  const entries = l.entries.map((e) => sanitizeEntry(e, now)).filter((e): e is VocabEntry => !!e);
  return {
    id: typeof l.id === 'string' && l.id ? l.id : uid('l'),
    name: tidy(String(l.name ?? 'Vokabeln')).slice(0, 60) || 'Vokabeln',
    sourceLang: (l.sourceLang as LangCode) || 'en',
    targetLang: (l.targetLang as LangCode) || 'de',
    entries,
    createdAt: Number(l.createdAt) || now,
    updatedAt: Number(l.updatedAt) || now,
    ...(l.sample ? { sample: true } : {}),
  };
}

const num0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const oneOf = <T extends string>(v: unknown, all: readonly T[], or: T): T => (all.includes(v as T) ? (v as T) : or);

/** Einstellungen aus Speicher oder Sicherung: Fehlendes und Unlesbares bekommt den Standardwert. */
function cleanSettings(s: Partial<Settings> | undefined): Settings {
  const d = DEFAULT_SETTINGS;
  const m = { ...d, ...(s && typeof s === 'object' ? s : {}) };
  const between = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
  return {
    questionInterval: between(m.questionInterval, 7, 20, d.questionInterval),
    direction: oneOf(m.direction, ['forward', 'reverse', 'mixed'], d.direction),
    tempo: oneOf(m.tempo, ['relaxed', 'normal', 'fast'], d.tempo),
    sound: m.sound !== false,
    volume: between(m.volume, 0, 1, d.volume),
    music: m.music !== false,
    haptics: m.haptics !== false,
    graphics: oneOf(m.graphics, ['auto', 'low', 'medium', 'high'], d.graphics),
  };
}

/** Gespeichertes Profil mit den Standardwerten auffüllen – ältere Spielstände bleiben gültig. */
function mergeProfile(p: Partial<Profile> | undefined): Profile {
  const d = defaultProfile();
  if (!p || typeof p !== 'object') return d;
  const known = new Set(CHARACTERS.map((c) => c.id));
  const characters = [DEFAULT_CHARACTER, ...strings(p.characters).filter((id) => known.has(id) && id !== DEFAULT_CHARACTER)];
  const character = typeof p.character === 'string' && characters.includes(p.character) ? p.character : DEFAULT_CHARACTER;
  const achievements: Record<string, number> = {};
  if (p.achievements && typeof p.achievements === 'object') for (const [k, v] of Object.entries(p.achievements)) if (num0(v)) achievements[k] = v as number;
  const highscores: HighscoreEntry[] = (Array.isArray(p.highscores) ? (p.highscores as (Partial<HighscoreEntry> | null)[]) : [])
    .filter((h): h is Partial<HighscoreEntry> => !!h && num0(h.score) > 0)
    .map((h) => ({ score: num0(h.score), distance: num0(h.distance), correct: num0(h.correct), at: num0(h.at), character: String(h.character ?? DEFAULT_CHARACTER) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_HIGHSCORES);
  // Ältere Spielstände kennen nur den Rekord selbst: Er eröffnet die Bestenliste (ohne Datum und Strecke)
  const record = num0(p.highscore);
  if (!highscores.length && record) highscores.push({ score: record, distance: 0, correct: 0, at: 0, character: DEFAULT_CHARACTER });
  return {
    ...d,
    ...p,
    settings: cleanSettings(p.settings),
    mistakes: Array.isArray(p.mistakes) ? p.mistakes : [],
    characters: [...new Set(characters)],
    character,
    achievements,
    powerups: num0(p.powerups),
    powerKinds: [...new Set(strings(p.powerKinds))],
    shieldSaves: num0(p.shieldSaves),
    combos: num0(p.combos),
    bestDistance: Math.max(num0(p.bestDistance), num0(p.lastRun?.distance)),
    highscores,
  };
}

/** Beim Start einmal aufrufen. */
export async function initStore(backend?: KV): Promise<void> {
  kv = backend ?? (await openKv());
  const now = Date.now();
  const profile = mergeProfile(await kv.get<Profile>('profile'));
  const ids = (await kv.get<string[]>('lists')) ?? [];
  const lists: VocabList[] = [];
  for (const id of ids) {
    const l = sanitizeList((await kv.get<VocabList>(`list:${id}`)) as VocabList, now);
    if (l) lists.push(l);
  }
  const keys: string[] = [];
  if (!lists.length && !profile.onboarded) {
    const s = sampleList(now);
    lists.push(s);
    profile.activeListId = s.id;
    keys.push('index', `list:${s.id}`, 'profile');
  }
  if (profile.activeListId && !lists.some((l) => l.id === profile.activeListId)) profile.activeListId = lists[0]?.id ?? null;
  commit({ ready: true, lists, profile, storage: kv.kind }, keys);

  if (typeof window !== 'undefined') {
    const bye = () => void flush();
    addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && bye());
  }
}

/** Noch nichts gespeichert, das beim Wechsel der Adresse verloren ginge: keine Runde, Liste und Einstellungen wie ab Werk. */
export function isUntouched(): boolean {
  const { profile: p, lists } = state;
  const onlySample = lists.length === 1 && !!lists[0].sample && pristine(lists[0]);
  return !p.onboarded && !p.gamesPlayed && !p.correct && !p.wrong && onlySample && JSON.stringify(p.settings) === JSON.stringify(DEFAULT_SETTINGS);
}

/** Browser bitten, die Daten nicht bei Speicherknappheit zu löschen (wirkt v. a. auf Android/Chrome). */
export function requestPersistence(): void {
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* egal */
  }
}

const touch = (l: VocabList, entries = l.entries): VocabList => ({ ...l, entries, updatedAt: Date.now() });

function replaceList(next: VocabList, extraKeys: string[] = []) {
  commit({ lists: state.lists.map((l) => (l.id === next.id ? next : l)) }, [`list:${next.id}`, ...extraKeys]);
}

export const findList = (id: string | null | undefined) => state.lists.find((l) => l.id === id) ?? null;

export function activeList(): VocabList | null {
  return findList(state.profile.activeListId) ?? state.lists[0] ?? null;
}

export function createList(name: string, sourceLang: LangCode = 'en', targetLang: LangCode = 'de'): VocabList {
  const now = Date.now();
  const list: VocabList = { id: uid('l'), name: tidy(name).slice(0, 60) || 'Neue Liste', sourceLang, targetLang, entries: [], createdAt: now, updatedAt: now };
  commit({ lists: [list, ...state.lists], profile: { ...state.profile, activeListId: state.profile.activeListId ?? list.id } }, ['index', `list:${list.id}`, 'profile']);
  requestPersistence();
  return list;
}

export function updateList(id: string, patch: Partial<Pick<VocabList, 'name' | 'sourceLang' | 'targetLang'>>) {
  const l = findList(id);
  if (!l) return;
  const name = patch.name !== undefined ? tidy(patch.name).slice(0, 60) || l.name : l.name;
  replaceList({ ...touch(l), ...patch, name, sample: undefined });
}

export function deleteList(id: string) {
  const lists = state.lists.filter((l) => l.id !== id);
  // onboarded: Eine gelöschte Beispielliste kommt beim nächsten Start nicht wieder
  const profile = { ...state.profile, onboarded: true, activeListId: state.profile.activeListId === id ? (lists[0]?.id ?? null) : state.profile.activeListId };
  commit({ lists, profile }, ['index', `list:${id}`, 'profile']);
}

export interface PairInput {
  term: string;
  translation: string;
}

/** Fügt Paare hinzu; exakte Doppelungen (gleiches Wort + gleiche Übersetzung) werden übersprungen. */
export function addEntries(listId: string, pairs: PairInput[]): number {
  const l = findList(listId);
  if (!l) return 0;
  const now = Date.now();
  const have = new Set(l.entries.map((e) => `${e.term.toLowerCase()}\u0000${e.translation.toLowerCase()}`));
  const add: VocabEntry[] = [];
  pairs.forEach((p, i) => {
    const e = sanitizeEntry({ term: p.term, translation: p.translation, createdAt: now + i }, now);
    if (!e) return;
    const k = `${e.term.toLowerCase()}\u0000${e.translation.toLowerCase()}`;
    if (have.has(k)) return;
    have.add(k);
    add.push(e);
  });
  if (add.length) {
    replaceList(touch(l, [...l.entries, ...add]));
    requestPersistence();
  }
  return add.length;
}

export function updateEntry(listId: string, entryId: string, patch: Partial<PairInput>) {
  const l = findList(listId);
  if (!l) return;
  const entries = l.entries.map((e) => {
    if (e.id !== entryId) return e;
    const term = patch.term !== undefined ? tidy(patch.term).slice(0, MAX_TEXT) : e.term;
    const translation = patch.translation !== undefined ? tidy(patch.translation).slice(0, MAX_TEXT) : e.translation;
    return { ...e, term: term || e.term, translation: translation || e.translation };
  });
  replaceList(touch(l, entries));
}

export function deleteEntries(listId: string, ids: string[]) {
  const l = findList(listId);
  if (!l) return;
  const drop = new Set(ids);
  replaceList(touch(l, l.entries.filter((e) => !drop.has(e.id))));
}

/** Einträge wiederherstellen (Rückgängig nach Löschen). */
export function restoreEntries(listId: string, entries: VocabEntry[]) {
  const l = findList(listId);
  if (!l) return;
  const have = new Set(l.entries.map((e) => e.id));
  const back = entries.filter((e) => !have.has(e.id));
  replaceList(touch(l, [...l.entries, ...back].sort((a, b) => a.createdAt - b.createdAt)));
}

export function swapListSides(listId: string) {
  const l = findList(listId);
  if (!l) return;
  const entries = l.entries.map((e) => ({ ...e, term: e.translation, translation: e.term, stats: undefined }));
  replaceList({ ...touch(l, entries), sourceLang: l.targetLang, targetLang: l.sourceLang });
}

export function setActiveList(id: string) {
  if (!findList(id)) return;
  commit({ profile: { ...state.profile, activeListId: id } }, ['profile']);
}

export function updateSettings(patch: Partial<Settings>) {
  commit({ profile: { ...state.profile, settings: { ...state.profile.settings, ...patch } } }, ['profile']);
}

/** Eine Antwort im Spiel: Lernstand der Vokabel + Gesamtzählung sofort sichern. */
export function recordAnswer(rec: AnswerRecord) {
  const l = findList(rec.listId);
  const p = state.profile;
  const profile: Profile = {
    ...p,
    correct: p.correct + (rec.correct ? 1 : 0),
    wrong: p.wrong + (rec.correct ? 0 : 1),
    mistakes: rec.correct ? p.mistakes : [rec, ...p.mistakes].slice(0, MAX_MISTAKES),
  };
  if (!l) {
    commit({ profile }, ['profile']);
    return;
  }
  const entries = l.entries.map((e) => (e.id === rec.entryId ? { ...e, stats: applyAnswer(e.stats, rec.correct, rec.correct ? null : rec.chosen, rec.at) } : e));
  commit({ profile, lists: state.lists.map((x) => (x.id === l.id ? { ...l, entries } : x)) }, ['profile', `list:${l.id}`]);
}

/** Erfolge freischalten, deren Bedingung jetzt erfüllt ist (Belohnung landet sofort im Geldbeutel). */
export function grantAchievements(run?: RunProgress): AchievementDef[] {
  const p = state.profile;
  const reached = newlyReached(p, progressOf(p, run));
  if (!reached.length) return [];
  const now = Date.now();
  const achievements = { ...p.achievements };
  let coins = 0;
  for (const a of reached) {
    achievements[a.id] = now;
    coins += a.reward;
  }
  commit({ profile: { ...p, achievements, coins: p.coins + coins } }, ['profile']);
  return reached;
}

/** Ende eines Laufs: Highscore, Münzen, Zähler, Bestenliste, Erfolge. */
export function finishRun(run: Omit<RunSummary, 'newHighscore' | 'unlocked' | 'rank'>): RunSummary {
  const p = state.profile;
  const newHighscore = run.score > p.highscore && run.score > 0;
  let highscores = p.highscores;
  let rank = 0;
  if (run.score > 0) {
    const entry: HighscoreEntry = { score: run.score, distance: run.distance, correct: run.correct, at: run.endedAt, character: p.character };
    highscores = [...p.highscores, entry].sort((a, b) => b.score - a.score).slice(0, MAX_HIGHSCORES);
    rank = highscores.indexOf(entry) + 1;
  }
  const kinds = new Set([...p.powerKinds, ...(run.powerKinds ?? [])]);
  commit(
    {
      profile: {
        ...p,
        highscore: Math.max(p.highscore, run.score),
        coins: p.coins + run.coins,
        coinsCollected: p.coinsCollected + run.coins,
        gamesPlayed: p.gamesPlayed + 1,
        bestStreak: Math.max(p.bestStreak, run.bestStreak),
        totalDistance: p.totalDistance + run.distance,
        bestDistance: Math.max(p.bestDistance, run.distance),
        powerups: p.powerups + (run.powerups ?? 0),
        powerKinds: [...kinds],
        shieldSaves: p.shieldSaves + (run.shieldSaves ?? 0),
        combos: p.combos + (run.combos ?? 0),
        highscores,
        onboarded: true,
      },
    },
    ['profile'],
  );
  const unlocked = grantAchievements().map((a) => a.id);
  const summary: RunSummary = { ...run, newHighscore, unlocked, rank };
  commit({ profile: { ...state.profile, lastRun: { ...summary, answers: summary.answers.slice(0, 60) } } }, ['profile']);
  void flush();
  return summary;
}

// ---------------------------------------------------------------- Figuren

/** Figur mit Münzen freischalten (und gleich auswählen). false: schon da, unbekannt oder zu wenig Münzen. */
export function buyCharacter(id: string): boolean {
  const p = state.profile;
  const def = CHARACTERS.find((c) => c.id === id);
  if (!def || p.characters.includes(id) || p.coins < def.price) return false;
  commit({ profile: { ...p, coins: p.coins - def.price, characters: [...p.characters, id], character: id } }, ['profile']);
  grantAchievements();
  void flush();
  return true;
}

export function selectCharacter(id: string) {
  const p = state.profile;
  if (!p.characters.includes(id) || p.character === id) return;
  commit({ profile: { ...p, character: id } }, ['profile']);
}

export function resetStats() {
  const p = state.profile;
  const fresh = defaultProfile();
  commit(
    {
      // Münzen, freigeschaltete Figuren und Erfolge bleiben – zurückgesetzt wird nur die Statistik
      profile: {
        ...fresh,
        settings: p.settings,
        activeListId: p.activeListId,
        onboarded: true,
        coins: p.coins,
        characters: p.characters,
        character: p.character,
        achievements: p.achievements,
      },
      lists: state.lists.map((l) => ({ ...l, entries: l.entries.map(({ stats: _s, ...e }) => e) })),
    },
    ['profile', ...state.lists.map((l) => `list:${l.id}`)],
  );
}

// ---------------------------------------------------------------- Sicherung

interface Backup {
  app: 'vocab-runner';
  version: 1;
  exportedAt: string;
  profile: Profile;
  lists: VocabList[];
}

export function exportBackup(): string {
  const b: Backup = { app: 'vocab-runner', version: 1, exportedAt: new Date().toISOString(), profile: state.profile, lists: state.lists };
  return JSON.stringify(b);
}

/** Seit dem Anlegen unverändert und nie gespielt (z. B. die Beispielliste auf einem neuen Gerät)? */
const pristine = (l: VocabList) => l.updatedAt === l.createdAt && !l.entries.some((e) => e.stats);

/**
 * Listen werden zusammengeführt (neuere Fassung gewinnt; eine unberührte Liste wird immer ersetzt),
 * die Statistik mit mehr Spielen wird übernommen.
 */
export function importBackup(text: string): { lists: number } {
  let data: Partial<Backup>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Die Datei ist keine gültige Sicherung.');
  }
  if (!data || data.app !== 'vocab-runner' || !Array.isArray(data.lists)) throw new Error('Die Datei ist keine Vocab-Runner-Sicherung.');
  const now = Date.now();
  const incoming = data.lists.map((l) => sanitizeList(l, now)).filter((l): l is VocabList => !!l);
  const lists = [...state.lists];
  let n = 0;
  for (const l of incoming) {
    const i = lists.findIndex((x) => x.id === l.id);
    if (i < 0) {
      lists.push(l);
      n++;
    } else if (l.updatedAt > lists[i].updatedAt || pristine(lists[i])) {
      lists[i] = l;
      n++;
    }
  }
  let profile = state.profile;
  const imported = data.profile ? mergeProfile(data.profile) : null;
  if (imported && imported.gamesPlayed > profile.gamesPlayed) profile = { ...imported, settings: profile.settings };
  if (!profile.activeListId || !lists.some((l) => l.id === profile.activeListId)) profile = { ...profile, activeListId: lists[0]?.id ?? null };
  commit({ lists, profile }, ['index', 'profile', ...incoming.map((l) => `list:${l.id}`)]);
  return { lists: n };
}

// ---------------------------------------------------------------- Preact

/** Ausschnitt des Zustands; die Komponente wird nur neu gezeichnet, wenn sich der Ausschnitt ändert. */
export function useStore<T>(select: (s: State) => T): T {
  const [, force] = useState(0);
  const sel = useRef(select);
  sel.current = select;
  const last = useRef<T>(select(state));
  last.current = select(state);
  // Anmelden noch vor dem nächsten Bild und danach einmal nachsehen: Wird der Speicher genau zwischen Zeichnen und
  // Anmelden fertig, ginge die Meldung sonst verloren – und die Seite bliebe leer.
  useLayoutEffect(() => {
    const check = () => {
      const v = sel.current(state);
      if (!Object.is(v, last.current)) {
        last.current = v;
        force((x) => x + 1);
      }
    };
    const off = subscribe(check);
    check();
    return off;
  }, []);
  return last.current;
}
