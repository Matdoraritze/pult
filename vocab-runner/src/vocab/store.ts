// Zentraler Zustand: Vokabellisten + Profil (Statistik, Münzen, Einstellungen).
// Alles bleibt lokal im Browser (IndexedDB, notfalls localStorage). Kein Konto, kein Server.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CHARACTERS, DEFAULT_CHARACTER } from '../game/characters';
import { TRAIL_IDS, newTrails, type TrailDef, type TrailId } from '../game/spuren';
import { SUBJECTS, topicById } from '../lernen/faecher';
import { noteAnswer, seedMistakes } from '../lernen/fehler';
import { KIND_NAMES, type Card, type CardKind, type Material, type MaterialTopic, type Page } from '../lernen/material';
import { XP_FIXED, addToDay, goalCoins, levelOf, levelReward, stayXp, updateTopic, xpForAnswer, xpFromHistory, type DayStats, type TopicStats } from '../lernen/stand';
import { TEST_LENGTHS, TEST_LEVELS } from '../lernen/testarten';
import type { LevelChoice, SubjectId } from '../lernen/typen';
import { isOpen, reached, stageById, starReward } from '../modi/abenteuer';
import { MODES, type ModeId } from '../modi/modi';
import { duplicateCoins, treasureById } from '../modi/schaetze';
import { WORLDS, type WorldId } from '../modi/welten';
import { exportShelves, flushShelves, importShelves, loadShelves, noteSave, noteWritten, readChecked, reloadShelf, setAside, shelvesEmpty, watchSaves, watchWrites } from './ablage';
import { newlyReached, progressOf, type AchievementDef, type RunProgress } from './achievements';
import { openKv, type KV } from './kv';
import { sampleList } from './sample';
import { applyAnswer } from './srs';
import { tidy, uid } from './text';
import { DEFAULT_CHOICE, DEFAULT_SETTINGS, MAX_RUNS, defaultProfile } from './types';
import type { AnswerRecord, Choice, ExamResult, HighscoreEntry, LangCode, ModeResult, Profile, RunNote, RunSummary, Settings, VocabEntry, VocabList, WordStats } from './types';

export interface State {
  ready: boolean;
  lists: VocabList[];
  materials: Material[];
  /** Lernstand einzelner Aufgaben (Fächer und eigene Materialien) */
  tasks: Record<string, WordStats>;
  profile: Profile;
  storage: KV['kind'] | 'pending';
  /** Einträge, die beim Start nicht zu lesen waren (das Original liegt unter „<schlüssel>.defekt“) */
  damaged: string[];
  /** Die letzten Änderungen ließen sich nicht speichern (Speicher voll oder gesperrt) */
  unsaved: boolean;
}

/** Stand des Speichers. Wird er höher, legt der erste Start eine Sicherung des alten Stands an. */
const SCHEMA = 5;
const MAX_TEXT = 160;
const MAX_MISTAKES = 150;
const MAX_HIGHSCORES = 10;
const MAX_EXAMS = 30;
/** Mehr Aufgaben behält der Lernstand nicht (die am längsten nicht gesehenen fallen heraus). */
const MAX_TASKS = 3000;

let kv: KV | null = null;
let state: State = { ready: false, lists: [], materials: [], tasks: {}, profile: defaultProfile(), storage: 'pending', damaged: [], unsaved: false };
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

/** Speichern fehlgeschlagen: Bescheid geben und in wachsenden Abständen erneut versuchen */
const RETRY = [3000, 60_000] as const;
let retryIn: number = RETRY[0];
let retryTimer: ReturnType<typeof setTimeout> | undefined;
watchSaves((bad) => {
  if (bad !== state.unsaved) commit({ unsaved: bad }, []);
  clearTimeout(retryTimer);
  if (!bad) {
    retryIn = RETRY[0];
    return;
  }
  retryTimer = setTimeout(() => void flush(), retryIn);
  retryIn = Math.min(RETRY[1], retryIn * 2);
});

/** Ausstehende Änderungen sofort schreiben (z. B. beim Verlassen der Seite). */
export async function flush(): Promise<void> {
  flushing = false;
  const shelves = flushShelves();
  if (!kv || !dirty.size) return shelves;
  const keys = [...dirty];
  dirty.clear();
  const writes: Promise<void>[] = [];
  for (const k of keys) {
    if (k === 'profile') writes.push(kv.set('profile', state.profile));
    else if (k === 'index') writes.push(kv.set('lists', state.lists.map((l) => l.id)));
    else if (k === 'materials') writes.push(kv.set('materials', state.materials.map((m) => m.id)));
    else if (k === 'tasks') writes.push(kv.set('tasks', state.tasks));
    else if (k.startsWith('material:')) {
      const m = state.materials.find((x) => x.id === k.slice(9));
      writes.push(m ? kv.set(k, m) : kv.del(k));
    } else if (k.startsWith('list:')) {
      const id = k.slice(5);
      const list = state.lists.find((l) => l.id === id);
      writes.push(list ? kv.set(k, list) : kv.del(k));
    }
  }
  try {
    await Promise.all([...writes, shelves]);
    noteSave('stand', true);
    noteWritten(keys);
  } catch (err) {
    // z. B. Speicher voll: Schlüssel wieder vormerken und später erneut versuchen
    for (const k of keys) dirty.add(k);
    noteSave('stand', false);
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
  const entries = l.entries.filter(isObject).map((e) => sanitizeEntry(e, now)).filter((e): e is VocabEntry => !!e);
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
    think: ([0, 7, 12] as unknown[]).includes(m.think) ? m.think : d.think,
    listen: m.listen === true,
    onlineVoices: m.onlineVoices === true,
    builtin: m.builtin !== false,
    voices: Object.fromEntries(Object.entries(m.voices && typeof m.voices === 'object' ? m.voices : {}).filter(([, v]) => typeof v === 'string')),
    daytime: oneOf(m.daytime, ['auto', 'morning', 'day', 'evening', 'night'], d.daytime),
    season: oneOf(m.season, ['auto', 'winter', 'none', 'rain'], d.season),
    motion: oneOf(m.motion, ['auto', 'less'], d.motion),
    camera: m.camera !== false,
    dodge: m.dodge !== false,
    rewind: m.rewind !== false,
    effects: oneOf(m.effects, ['full', 'less'], d.effects),
    glass: oneOf(m.glass, ['auto', 'full', 'light'], d.glass),
    streak: oneOf(m.streak, ['alle', 'grosse', 'aus'], d.streak),
    streakSound: m.streakSound !== false,
  };
}

const record = (v: unknown): [string, unknown][] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : []);
const counts = (v: unknown): Record<string, number> => Object.fromEntries(record(v).filter((e): e is [string, number] => num0(e[1]) > 0));

const SUBJECT_IDS = SUBJECTS.map((s) => s.id);
const MODE_IDS = MODES.map((m) => m.id);
const WORLD_IDS = WORLDS.map((w) => w.id);

/** Auswahl der Startseite: Unbekanntes fällt auf den Standard zurück. */
function cleanChoice(c: Partial<Choice> | undefined, worlds: readonly WorldId[]): Choice {
  const d = DEFAULT_CHOICE;
  const m = { ...d, ...(c && typeof c === 'object' ? c : {}) };
  const old = num0((c as { questions?: number } | undefined)?.questions);
  const topics: Choice['topics'] = {};
  for (const [k, v] of record(m.topics)) if (SUBJECT_IDS.includes(k as SubjectId)) topics[k as SubjectId] = strings(v).filter((id) => !!topicById(id));
  const materials: Choice['materials'] = {};
  for (const [k, v] of record(m.materials)) if (SUBJECT_IDS.includes(k as SubjectId) && typeof v === 'string') materials[k as SubjectId] = v;
  return {
    subject: oneOf(m.subject, SUBJECT_IDS, d.subject),
    topics,
    materials,
    level: ([1, 2, 3] as LevelChoice[]).includes(m.level) ? m.level : 'auto',
    mode: oneOf(m.mode, MODE_IDS, d.mode),
    world: worlds.includes(m.world) ? m.world : d.world,
    seconds: [60, 120, 180].includes(m.seconds) ? m.seconds : d.seconds,
    // Bis Fassung 4 stand hier eine feste Fragenzahl, und die Schwierigkeit galt auch für Prüfungen
    test: oneOf(c?.test, TEST_LENGTHS.map((t) => t.id), old === 10 ? 'kurz' : old === 30 ? 'lang' : d.test),
    testLevel: oneOf(c?.testLevel, TEST_LEVELS.map((t) => t.id), old && m.level !== 'auto' ? TEST_LEVELS[m.level - 1].id : d.testLevel),
  };
}

function cleanTopics(v: unknown): Record<string, TopicStats> {
  const out: Record<string, TopicStats> = {};
  for (const [id, x] of record(v)) {
    const t = x as Partial<TopicStats> | null;
    if (!t || !num0(t.seen)) continue;
    out[id] = { seen: num0(t.seen), correct: num0(t.correct), skill: Math.min(1, num0(t.skill)), recent: String(t.recent ?? '').replace(/[^01]/g, '').slice(-30), last: num0(t.last), ...(num0(t.days) ? { days: num0(t.days) } : {}), ...(t.goal === 1 || t.goal === 2 || t.goal === 3 ? { goal: t.goal } : {}) };
  }
  return out;
}

const cleanDays = (v: unknown): DayStats[] =>
  (Array.isArray(v) ? (v as (Partial<DayStats> | null)[]) : [])
    .filter((d): d is Partial<DayStats> => !!d && /^\d{4}-\d\d-\d\d$/.test(String(d.day)))
    .map((d) => ({ day: String(d.day), correct: num0(d.correct), wrong: num0(d.wrong), xp: num0(d.xp), runs: num0(d.runs), ...(num0(d.cards) ? { cards: num0(d.cards) } : {}) }))
    .sort((a, b) => (a.day < b.day ? -1 : 1));

const cleanExams = (v: unknown): ExamResult[] =>
  (Array.isArray(v) ? (v as (Partial<ExamResult> | null)[]) : [])
    .filter((e): e is Partial<ExamResult> => !!e && num0(e.total) > 0 && num0(e.grade) > 0)
    .map((e) => ({
      at: num0(e.at),
      subject: oneOf(e.subject, SUBJECT_IDS, 'vokabeln'),
      title: String(e.title ?? ''),
      total: num0(e.total),
      correct: num0(e.correct),
      grade: num0(e.grade),
      topics: (Array.isArray(e.topics) ? e.topics : []).map((t) => ({ id: String(t?.id ?? ''), name: String(t?.name ?? ''), total: num0(t?.total), correct: num0(t?.correct) })),
      ...(num0(e.maxPoints) ? { points: num0(e.points), maxPoints: num0(e.maxPoints) } : {}),
      ...(TEST_LENGTHS.some((t) => t.id === e.length) ? { length: e.length } : {}),
    }))
    .slice(0, MAX_EXAMS);

const isAnswer = (a: AnswerRecord | null): a is AnswerRecord => !!a && typeof a.prompt === 'string' && typeof a.correctAnswer === 'string';

const cleanRuns = (v: unknown): RunNote[] =>
  (Array.isArray(v) ? (v as (Partial<RunNote> | null)[]) : [])
    .filter((r): r is Partial<RunNote> => !!r && num0(r.correct) + num0(r.wrong) > 0)
    .map((r) => ({ at: num0(r.at), mode: oneOf(r.mode, MODE_IDS, 'lauf'), subject: oneOf(r.subject, SUBJECT_IDS, 'vokabeln'), correct: num0(r.correct), wrong: num0(r.wrong) }))
    .slice(-MAX_RUNS);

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
  const top = num0(p.highscore);
  if (!highscores.length && top) highscores.push({ score: top, distance: 0, correct: 0, at: 0, character: DEFAULT_CHARACTER });
  const worlds = WORLD_IDS.filter((w) => w === 'stadt' || strings(p.worlds).includes(w));
  const trails: TrailId[] = ['keine', ...TRAIL_IDS.filter((t) => t !== 'keine' && strings(p.trails).includes(t))];
  return {
    ...d,
    ...p,
    fixed: num0(p.fixed),
    hard: num0(p.hard),
    focusRuns: num0(p.focusRuns),
    cards: num0(p.cards),
    maps: num0(p.maps),
    records: num0(p.records),
    trophiesSeen: num0(p.trophiesSeen),
    trails,
    trail: oneOf(p.trail, trails, 'keine'),
    runs: cleanRuns(p.runs),
    // Ältere Spielstände kannten keine Erfahrung: Sie ergibt sich aus dem, was schon geschafft ist
    xp: typeof p.xp === 'number' && Number.isFinite(p.xp) ? Math.max(0, p.xp) : xpFromHistory({ correct: num0(p.correct), wrong: num0(p.wrong), gamesPlayed: num0(p.gamesPlayed) }),
    choice: cleanChoice(p.choice, worlds),
    topics: cleanTopics(p.topics),
    days: cleanDays(p.days),
    worlds,
    treasures: counts(p.treasures),
    adventure: counts(p.adventure),
    bests: counts(p.bests),
    exams: cleanExams(p.exams),
    bossWins: num0(p.bossWins),
    duels: num0(p.duels),
    chests: num0(p.chests),
    modes: MODE_IDS.filter((m) => strings(p.modes).includes(m)),
    subjects: SUBJECT_IDS.filter((m) => strings(p.subjects).includes(m)),
    settings: cleanSettings(p.settings),
    mistakes: (Array.isArray(p.mistakes) ? p.mistakes : []).filter(isAnswer),
    lastRun: p.lastRun && typeof p.lastRun === 'object' && Array.isArray(p.lastRun.answers) ? { ...p.lastRun, answers: p.lastRun.answers.filter(isAnswer) } : null,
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

const KINDS = Object.keys(KIND_NAMES) as CardKind[];

function cleanCard(c: Partial<Card> | null): Card | null {
  if (!c || typeof c !== 'object') return null;
  const prompt = tidy(String(c.prompt ?? '')).slice(0, MAX_TEXT);
  const answer = tidy(String(c.answer ?? '')).slice(0, 90);
  return {
    id: typeof c.id === 'string' && c.id ? c.id : uid('f'),
    kind: oneOf(c.kind, KINDS, 'eigene'),
    level: c.level === 1 || c.level === 3 ? c.level : 2,
    prompt,
    answer,
    wrong: strings(c.wrong).map((w) => tidy(w).slice(0, 90)).slice(0, 6),
    ...(typeof c.source === 'string' ? { source: c.source.slice(0, 400) } : {}),
    ...(typeof c.page === 'number' ? { page: c.page } : {}),
    ...(typeof c.topic === 'string' && /^[a-z0-9]+$/.test(c.topic) ? { topic: c.topic } : {}),
    ...(strings(c.facts).length ? { facts: strings(c.facts).slice(0, 12) } : {}),
    ...(typeof c.explain === 'string' && c.explain.trim() ? { explain: tidy(c.explain).slice(0, 300) } : {}),
    ...(typeof c.form === 'string' ? { form: c.form.slice(0, 20) } : {}),
    on: c.on !== false,
    ...(c.weak ? { weak: true } : {}),
    ...(c.edited ? { edited: true } : {}),
  };
}

function cleanMaterial(m: Partial<Material> | undefined, now: number): Material | null {
  if (!m || typeof m !== 'object' || !Array.isArray(m.pages) || !Array.isArray(m.cards)) return null;
  return {
    id: typeof m.id === 'string' && m.id ? m.id : uid('m'),
    name: tidy(String(m.name ?? '')).slice(0, 60) || 'Lernmaterial',
    subject: oneOf(m.subject, SUBJECT_IDS, 'geschichte'),
    pages: m.pages.map((p, i): Page => ({ id: String(p?.id ?? uid('p')), name: String(p?.name ?? `Seite ${i + 1}`).slice(0, 80), text: String(p?.text ?? ''), source: oneOf(p?.source, ['foto', 'pdf', 'scan', 'text'], 'text'), ...(num0(p?.unsure) ? { unsure: num0(p.unsure) } : {}), ...(strings(p?.doubt).length ? { doubt: strings(p.doubt).slice(0, 40) } : {}), ...(num0(p?.pictures) ? { pictures: num0(p.pictures) } : {}) })),
    cards: m.cards.map(cleanCard).filter((c): c is Card => !!c),
    ...(Array.isArray(m.topics) ? { topics: m.topics.filter((t) => !!t && typeof t.id === 'string').map((t): MaterialTopic => ({ id: t.id, title: String(t.title ?? '').slice(0, 120), ...(num0(t.facts) ? { facts: num0(t.facts) } : {}) })) } : {}),
    createdAt: Number(m.createdAt) || now,
    updatedAt: Number(m.updatedAt) || now,
    ...(m.sample ? { sample: true } : {}),
  };
}

function cleanTasks(v: unknown): Record<string, WordStats> {
  const out: Record<string, WordStats> = {};
  for (const [id, x] of record(v)) {
    const t = x as Partial<WordStats> | null;
    if (t && num0(t.seen)) out[id] = { box: Math.min(5, num0(t.box)), seen: num0(t.seen), correct: num0(t.correct), wrong: num0(t.wrong), streak: num0(t.streak), lastSeen: num0(t.lastSeen), ...(t.confusions ? { confusions: strings(t.confusions).slice(0, 3) } : {}) };
  }
  return out;
}

const isObject = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);

// ---------------------------------------------------------------- Mehrere Tabs

/**
 * Ein anderer Tab hat diese Einträge geschrieben: neu lesen. Sonst würde dieser Tab beim nächsten Speichern dessen
 * Fortschritt mit seinem alten Stand überschreiben. Was hier selbst noch ungesichert ist, bleibt unangetastet.
 */
export async function adopt(keys: readonly string[]): Promise<void> {
  const db = kv;
  if (!db) return;
  const now = Date.now();
  const fresh = (k: string) => !dirty.has(k);
  const next: Partial<State> = {};
  try {
    for (const k of keys) if (!['profile', 'index', 'materials', 'tasks'].includes(k) && !/^(list|material):/.test(k)) await reloadShelf(k);
    if (keys.some((k) => k === 'index' || k.startsWith('list:')) && fresh('index')) {
      const ids = strings(await db.get('lists'));
      next.lists = (await Promise.all(ids.map(async (id) => (keys.includes(`list:${id}`) || !findList(id)) && fresh(`list:${id}`) ? sanitizeList((await db.get<VocabList>(`list:${id}`)) ?? {}, now) : findList(id)))).filter((l): l is VocabList => !!l);
    }
    if (keys.some((k) => k === 'materials' || k.startsWith('material:')) && fresh('materials')) {
      const ids = strings(await db.get('materials'));
      next.materials = (await Promise.all(ids.map(async (id) => (keys.includes(`material:${id}`) || !findMaterial(id)) && fresh(`material:${id}`) ? cleanMaterial(await db.get<Material>(`material:${id}`), now) : findMaterial(id)))).filter((m): m is Material => !!m);
    }
    if (keys.includes('tasks') && fresh('tasks')) next.tasks = cleanTasks(await db.get('tasks'));
    if (keys.includes('profile') && fresh('profile')) {
      const raw = await db.get<Profile>('profile');
      if (isObject(raw)) next.profile = mergeProfile(raw);
    }
  } catch (err) {
    console.warn('Änderungen aus einem anderen Tab nicht lesbar', err);
    return;
  }
  // Während des Lesens hier geändert? Dann gilt der eigene Stand.
  if (!fresh('profile')) delete next.profile;
  if (!fresh('tasks')) delete next.tasks;
  if (!fresh('index')) delete next.lists;
  if (!fresh('materials')) delete next.materials;
  if (Object.keys(next).length) commit(next, []);
}

/** Tabs derselben Adresse sagen einander, was sie gespeichert haben. */
function linkTabs() {
  if (typeof document === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel('vocab-runner');
  let waiting: string[] = [];
  let running = false;
  const work = async () => {
    if (running) return;
    running = true;
    while (waiting.length) {
      const keys = [...new Set(waiting)];
      waiting = [];
      await adopt(keys);
    }
    running = false;
  };
  channel.onmessage = (e: MessageEvent<unknown>) => {
    waiting.push(...strings(e.data));
    void work();
  };
  watchWrites((keys) => channel.postMessage(keys));
}

/** Beim Start einmal aufrufen. */
export async function initStore(backend?: KV): Promise<void> {
  const db = backend ?? (await openKv());
  kv = null;
  clearTimeout(retryTimer);
  retryIn = RETRY[0];
  const now = Date.now();
  const damaged: string[] = [];
  const read = <T>(key: string, ok: (v: unknown) => boolean = isObject) => readChecked<T>(db, key, ok, damaged);
  /** Verzeichnis lesen. Ist es hin, verrät der Speicher selbst, was da ist. */
  const index = async (key: string, prefix: string) => {
    const ids = await read<string[]>(key, Array.isArray);
    if (ids || !damaged.includes(key)) return strings(ids);
    return (await db.keys()).filter((k) => k.startsWith(prefix) && !k.endsWith('.defekt')).map((k) => k.slice(prefix.length));
  };
  const rawProfile = await read<Profile>('profile');
  const profile = mergeProfile(rawProfile);
  const rawLists: VocabList[] = [];
  const lists: VocabList[] = [];
  for (const id of await index('lists', 'list:')) {
    const raw = await read<VocabList>(`list:${id}`, (v) => isObject(v) && Array.isArray((v as VocabList).entries));
    const l = raw && sanitizeList(raw, now);
    if (!l) continue;
    rawLists.push(raw);
    lists.push(l);
  }
  const rawMaterials: Material[] = [];
  const materials: Material[] = [];
  for (const id of await index('materials', 'material:')) {
    const raw = await read<Material>(`material:${id}`);
    const m = cleanMaterial(raw, now);
    if (!m) {
      if (raw) await setAside(db, `material:${id}`, raw);
      continue;
    }
    rawMaterials.push(raw!);
    materials.push(m);
  }
  const rawTasks = await read<Record<string, WordStats>>('tasks');
  const tasks = cleanTasks(rawTasks);
  damaged.push(...(await loadShelves(db)));
  if (rawProfile) await keepOld(db, { profile: rawProfile, lists: rawLists, materials: rawMaterials, tasks: rawTasks });
  kv = db;
  const boxOf = (r: AnswerRecord) => (r.listId ? lists.find((l) => l.id === r.listId)?.entries.find((e) => e.id === r.entryId)?.stats : tasks[r.entryId])?.box ?? 0;
  seedMistakes(profile.mistakes, (r) => boxOf(r) === 0);
  const keys: string[] = damaged.length ? ['profile', 'index', 'materials', 'tasks'] : [];
  if (!lists.length && !profile.onboarded) {
    const s = sampleList(now);
    lists.push(s);
    profile.activeListId = s.id;
    keys.push('index', `list:${s.id}`, 'profile');
  }
  if (profile.activeListId && !lists.some((l) => l.id === profile.activeListId)) profile.activeListId = lists[0]?.id ?? null;
  commit({ ready: true, lists, materials, tasks, profile, storage: db.kind, damaged, unsaved: false }, keys);
  if (!backend && db.kind !== 'memory') linkTabs();

  if (typeof window !== 'undefined') {
    const bye = () => void flush();
    addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && bye());
  }
}

/** Vor dem ersten Start einer neuen Fassung den alten Stand unverändert aufheben (herunterladbar in den Einstellungen). */
async function keepOld(db: KV, old: Pick<Backup, 'profile' | 'lists' | 'materials' | 'tasks'>): Promise<void> {
  try {
    const was = await db.get<number>('fassung');
    if (was === SCHEMA) return;
    const from = typeof was === 'number' ? was : 4;
    await db.set(`sicherung:${from}`, { app: 'vocab-runner', version: 1, exportedAt: new Date().toISOString(), ...old } satisfies Backup);
    await db.set('fassung', SCHEMA);
  } catch (err) {
    // z. B. Speicher voll: Der Spielstand selbst bleibt unberührt, beim nächsten Start noch einmal
    console.warn('Sicherung vor dem Update nicht möglich', err);
  }
}

/** Die Sicherung, die vor dem Update angelegt wurde, als Dateiinhalt. null: Es gab keinen alten Stand. */
export async function backupBeforeUpdate(): Promise<string | null> {
  const old = await kv?.get<Backup>(`sicherung:${SCHEMA - 1}`);
  return old ? JSON.stringify(old) : null;
}

/** Alles Unlesbare als Text, damit es sich aufheben oder weitergeben lässt. */
export async function damagedData(): Promise<string> {
  const out: Record<string, unknown> = {};
  for (const k of (await kv?.keys()) ?? []) if (k.endsWith('.defekt')) out[k] = await kv!.get(k);
  return JSON.stringify(out, null, 1);
}

export function dismissDamage() {
  commit({ damaged: [] }, []);
}

/** Noch nichts gespeichert, das beim Wechsel der Adresse verloren ginge: keine Runde, Liste und Einstellungen wie ab Werk. */
export function isUntouched(): boolean {
  const { profile: p, lists } = state;
  const onlySample = lists.length === 1 && !!lists[0].sample && pristine(lists[0]);
  return !p.onboarded && !p.gamesPlayed && !p.correct && !p.wrong && onlySample && !state.materials.length && shelvesEmpty() && JSON.stringify(p.settings) === JSON.stringify(DEFAULT_SETTINGS);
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

export function deleteList(id: string): { list: VocabList; active: boolean } | null {
  const list = findList(id);
  if (!list) return null;
  const active = state.profile.activeListId === id;
  const lists = state.lists.filter((l) => l.id !== id);
  // onboarded: Eine gelöschte Beispielliste kommt beim nächsten Start nicht wieder
  const profile = { ...state.profile, onboarded: true, activeListId: state.profile.activeListId === id ? (lists[0]?.id ?? null) : state.profile.activeListId };
  commit({ lists, profile }, ['index', `list:${id}`, 'profile']);
  return { list, active };
}

/** Gelöschte Liste mit ihrem Lernstand zurückholen (Rückgängig). */
export function restoreList({ list, active }: { list: VocabList; active: boolean }) {
  if (findList(list.id)) return;
  commit({ lists: [list, ...state.lists], profile: active ? { ...state.profile, activeListId: list.id } : state.profile }, ['index', `list:${list.id}`, 'profile']);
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

/** Schwächste Vokabelstufe ergibt die Schwierigkeit: Neues zählt leicht, sicher Gelerntes schwerer. */
const wordLevel = (st: WordStats | undefined) => ((st?.box ?? 0) >= 4 ? 3 : (st?.box ?? 0) >= 2 ? 2 : 1);

/** Richtige Antworten in Folge in der laufenden Runde (für die Erfahrungspunkte) */
let answerStreak = 0;

/** Eine Antwort im Spiel: Lernstand von Vokabel oder Aufgabe, Thema, Tag, Erfahrung und Gesamtzählung sofort sichern. */
export function recordAnswer(rec: AnswerRecord): number {
  const l = findList(rec.listId);
  const p = state.profile;
  const entry = l?.entries.find((e) => e.id === rec.entryId);
  const level = rec.level ?? wordLevel(entry?.stats);
  answerStreak = rec.correct ? answerStreak + 1 : 0;
  const subject = rec.subject ?? 'vokabeln';
  const topic = rec.topic ?? (rec.listId ? `liste.${rec.listId}` : '');
  const known = entry ? entry.stats : state.tasks[rec.entryId];
  // Box 0 mit Fehlern heißt: Beim letzten Mal war es falsch
  const fixed = rec.correct && !!known && known.wrong > 0 && known.box === 0;
  if (fixed) rec.fixed = true;
  const xp = xpForAnswer(rec.correct, level, answerStreak) + (fixed ? XP_FIXED : 0);
  const at = rec.at || Date.now();
  const stats = topic ? updateTopic(p.topics[topic], rec.correct, level, at) : null;
  const profile: Profile = {
    ...p,
    correct: p.correct + (rec.correct ? 1 : 0),
    wrong: p.wrong + (rec.correct ? 0 : 1),
    mistakes: rec.correct ? p.mistakes : [rec, ...p.mistakes].slice(0, MAX_MISTAKES),
    fixed: p.fixed + (fixed ? 1 : 0),
    hard: p.hard + (rec.correct && level === 3 ? 1 : 0),
    xp: p.xp + xp,
    days: addToDay(p.days, at, { correct: rec.correct ? 1 : 0, wrong: rec.correct ? 0 : 1, xp }),
    ...(topic ? { topics: { ...p.topics, [topic]: stats! }, coins: p.coins + goalCoins(p.topics[topic]?.goal ?? 0, stats!.goal ?? 0) } : {}),
    ...(p.subjects.includes(subject) ? {} : { subjects: [...p.subjects, subject] }),
  };
  if (l) {
    const entries = l.entries.map((e) => (e.id === rec.entryId ? { ...e, stats: applyAnswer(e.stats, rec.correct, rec.correct ? null : rec.chosen, rec.at) } : e));
    commit({ profile, lists: state.lists.map((x) => (x.id === l.id ? { ...l, entries } : x)) }, ['profile', `list:${l.id}`]);
  } else if (subject !== 'vokabeln' && rec.entryId) {
    let tasks: Record<string, WordStats> = { ...state.tasks, [rec.entryId]: applyAnswer(state.tasks[rec.entryId], rec.correct, rec.correct ? null : rec.chosen, at) };
    const ids = Object.keys(tasks);
    if (ids.length > MAX_TASKS) tasks = Object.fromEntries(Object.entries(tasks).sort((a, b) => b[1].lastSeen - a[1].lastSeen).slice(0, MAX_TASKS * 0.9));
    commit({ profile, tasks }, ['profile', 'tasks']);
  } else commit({ profile }, ['profile']);
  noteAnswer(rec);
  return xp;
}

/**
 * Lernkarte eingeschätzt (src/karten): setzt den Lernstand einer Vokabel oder Aufgabe, ohne sie als beantwortete Frage zu
 * zählen – dafür gibt es weder Münzen noch Erfahrung. Mit dem alten Stand aufgerufen macht es die Einschätzung rückgängig.
 */
export function setKnown(target: { listId?: string; id: string }, stats: WordStats | undefined) {
  if (target.listId) {
    const l = findList(target.listId);
    if (l) replaceList({ ...l, entries: l.entries.map((e) => (e.id === target.id ? { ...e, stats } : e)) });
    return;
  }
  const { [target.id]: _old, ...rest } = state.tasks;
  commit({ tasks: stats ? { ...rest, [target.id]: stats } : rest }, ['tasks']);
}

/** Eingeschätzte Lernkarten zählen (−1: zurückgenommen) – ein paar davon machen einen Tag zum Lerntag */
export function noteCards(by: number, at = Date.now()) {
  const p = state.profile;
  commit({ profile: { ...p, cards: Math.max(0, p.cards + by), days: addToDay(p.days, at, { cards: by }) } }, ['profile']);
}

/** Eine Mindmap ist entstanden */
export function noteMap() {
  commit({ profile: { ...state.profile, maps: state.profile.maps + 1 } }, ['profile']);
  grantAchievements();
}

/** Der Trophäenraum war offen: Ab jetzt gelten alle Trophäen als gesehen */
export function trophiesSeen(at = Date.now()) {
  commit({ profile: { ...state.profile, trophiesSeen: at } }, ['profile']);
}

/** Zu Beginn einer Runde aufrufen: Die Serie für die Erfahrungspunkte beginnt neu. */
export function startAnswers() {
  answerStreak = 0;
}

/** Längste Antwortserie festhalten (Quiz; der Runner tut es am Rundenende). true: neuer Rekord. */
export function noteStreak(streak: number): boolean {
  const p = state.profile;
  if (streak <= p.bestStreak) return false;
  commit({ profile: { ...p, bestStreak: streak } }, ['profile']);
  return true;
}

/** Eigene Lernmaterialien, aus denen man spielen kann (ohne Beispiele) */
export const ownMaterials = () => state.materials.filter((m) => !m.sample && m.cards.length > 0).length;

/** Erfolge freischalten, deren Bedingung jetzt erfüllt ist (Belohnung landet sofort im Geldbeutel). */
export function grantAchievements(run?: RunProgress): AchievementDef[] {
  const p = state.profile;
  const reached = newlyReached(p, progressOf(p, run, ownMaterials()));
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

/** Laufspuren freischalten, deren Bedingung jetzt erfüllt ist. bestStreak: Serie der laufenden Runde */
export function grantTrails(bestStreak = 0): TrailDef[] {
  const p = state.profile;
  const got = newTrails(bestStreak > p.bestStreak ? { ...p, bestStreak } : p);
  if (got.length) commit({ profile: { ...p, trails: [...p.trails, ...got.map((t) => t.id)] } }, ['profile']);
  return got;
}

export function chooseTrail(id: TrailId) {
  const p = state.profile;
  if (p.trails.includes(id)) commit({ profile: { ...p, trail: id } }, ['profile']);
}

/** Ergebnis eines Spielmodus verbuchen: Schätze, Sterne, Bestwerte. Gibt die Ergänzungen fürs Profil und Münzen zurück. */
function bookResult(p: Profile, mode: ModeId, r: ModeResult | undefined): { patch: Partial<Profile>; coins: number; result?: ModeResult } {
  if (!r) return { patch: {}, coins: 0 };
  const patch: Partial<Profile> = {};
  let coins = 0;
  const result: ModeResult = { ...r };
  if (r.treasures?.length) {
    const treasures = { ...p.treasures };
    const fresh: string[] = [];
    for (const id of r.treasures) {
      const t = treasureById(id);
      if (!t) continue;
      if (treasures[id]) coins += duplicateCoins(t);
      else {
        fresh.push(id);
        coins += t.coins;
      }
      treasures[id] = (treasures[id] ?? 0) + 1;
    }
    patch.treasures = treasures;
    patch.chests = p.chests + r.treasures.length;
    result.newTreasures = fresh;
  }
  if (r.won && (mode === 'boss' || stageById(r.stage)?.kind === 'boss')) patch.bossWins = p.bossWins + 1;
  const stage = stageById(r.stage);
  if (stage && isOpen(stage.id, p.adventure)) {
    const before = p.adventure[stage.id] ?? 0;
    const after = Math.max(before, r.stars ?? 0);
    result.starsBefore = before;
    if (after > before) {
      patch.adventure = { ...p.adventure, [stage.id]: after };
      coins += starReward(stage, before, after);
    }
  }
  if (mode === 'zeit' && r.seconds && !stage) {
    const key = `zeit.${r.seconds}`;
    const best = p.bests[key] ?? 0;
    result.newBest = (r.best ?? 0) > best;
    if (result.newBest) patch.bests = { ...p.bests, [key]: r.best! };
    result.best = Math.max(best, r.best ?? 0);
  }
  if (mode === 'duell') patch.duels = p.duels + 1;
  return { patch, coins, result };
}

/** Belohnung für jedes neu erreichte Level und die Welten, die Level oder Abenteuer jetzt öffnen. */
function levelUps(p: Profile, before: number, stars: Profile['adventure']): { coins: number; worlds: WorldId[] } {
  const now = levelOf(p.xp);
  let coins = 0;
  for (let n = before + 1; n <= now; n++) coins += levelReward(n);
  const worlds = WORLDS.filter((w) => p.worlds.includes(w.id) || now >= w.level || reached(w.id, stars)).map((w) => w.id);
  return { coins, worlds };
}

/** Nach Quiz, Prüfung oder Fehlerübung: Levelbelohnung, offene Welten, Laufspuren und Erfolge – wie am Ende eines Laufs. */
export function settleLearning(levelBefore: number): { level: number; coins: number; unlocked: AchievementDef[] } {
  const p = state.profile;
  const up = levelUps(p, levelBefore, p.adventure);
  if (up.coins || up.worlds.length > p.worlds.length) commit({ profile: { ...p, coins: p.coins + up.coins, worlds: up.worlds } }, ['profile']);
  grantTrails();
  const unlocked = grantAchievements();
  void flush();
  return { level: levelOf(state.profile.xp), coins: up.coins, unlocked };
}

/** Ende eines Laufs: Highscore, Münzen, Zähler, Bestenliste, Erfolge. */
export function finishRun(run: Omit<RunSummary, 'newHighscore' | 'unlocked' | 'rank'>): RunSummary {
  const stay = stayXp(run.answers.length);
  const p = { ...state.profile, xp: state.profile.xp + stay };
  const at = run.endedAt || Date.now();
  const mode = run.mode ?? 'lauf';
  // Punkte vergleichen lassen sich nur Läufe mit denselben Regeln: In die Bestenliste kommt der freie Lauf
  const ranked = mode === 'lauf';
  const newHighscore = ranked && run.score > p.highscore && run.score > 0;
  let highscores = p.highscores;
  let rank = 0;
  if (ranked && run.score > 0) {
    const entry: HighscoreEntry = { score: run.score, distance: run.distance, correct: run.correct, at: run.endedAt, character: p.character };
    highscores = [...p.highscores, entry].sort((a, b) => b.score - a.score).slice(0, MAX_HIGHSCORES);
    rank = highscores.indexOf(entry) + 1;
  }
  const kinds = new Set([...p.powerKinds, ...(run.powerKinds ?? [])]);
  const { patch, coins, result } = bookResult(p, mode, run.result);
  const levelBefore = run.levelBefore ?? levelOf(state.profile.xp);
  const up = levelUps(p, levelBefore, patch.adventure ?? p.adventure);
  commit(
    {
      profile: {
        ...p,
        ...patch,
        highscore: ranked ? Math.max(p.highscore, run.score) : p.highscore,
        coins: p.coins + run.coins + coins + up.coins,
        coinsCollected: p.coinsCollected + run.coins,
        worlds: up.worlds,
        gamesPlayed: p.gamesPlayed + 1,
        bestStreak: Math.max(p.bestStreak, run.bestStreak),
        totalDistance: p.totalDistance + run.distance,
        bestDistance: Math.max(p.bestDistance, run.distance),
        powerups: p.powerups + (run.powerups ?? 0),
        powerKinds: [...kinds],
        shieldSaves: p.shieldSaves + (run.shieldSaves ?? 0),
        combos: p.combos + (run.combos ?? 0),
        focusRuns: p.focusRuns + (run.focusRuns ?? 0),
        // Ein Rekord ist erst einer, wenn es schon einen Wert zu übertreffen gab
        records: p.records + (newHighscore && p.highscore > 0 ? 1 : 0),
        days: addToDay(p.days, at, { runs: 1, xp: stay }),
        runs: run.correct + run.wrong ? [...p.runs, { at, mode, subject: run.subject ?? 'vokabeln', correct: run.correct, wrong: run.wrong }].slice(-MAX_RUNS) : p.runs,
        modes: p.modes.includes(mode) ? p.modes : [...p.modes, mode],
        highscores,
        onboarded: true,
      },
    },
    ['profile'],
  );
  grantTrails();
  const unlocked = grantAchievements().map((a) => a.id);
  const summary: RunSummary = { ...run, ...(stay ? { stay, xp: (run.xp ?? 0) + stay } : {}), newHighscore, unlocked, rank, levelBefore, ...(result ? { result } : {}) };
  commit({ profile: { ...state.profile, lastRun: { ...summary, answers: summary.answers.slice(0, 60) } } }, ['profile']);
  void flush();
  return summary;
}

/** Prüfungsergebnis sichern (neueste zuerst). Vor finishRun aufrufen: Dort werden die Erfolge geprüft. */
export function addExam(e: ExamResult) {
  commit({ profile: { ...state.profile, exams: [e, ...state.profile.exams].slice(0, MAX_EXAMS) } }, ['profile']);
}

/** Auswahl auf der Startseite (Fach, Themen, Modus, Welt). */
export function setChoice(patch: Partial<Choice>) {
  const p = state.profile;
  commit({ profile: { ...p, choice: { ...p.choice, ...patch } } }, ['profile']);
}

/** Welt vorzeitig mit Münzen öffnen. */
export function buyWorld(id: WorldId): boolean {
  const p = state.profile;
  const def = WORLDS.find((w) => w.id === id);
  if (!def || p.worlds.includes(id) || p.coins < def.price) return false;
  commit({ profile: { ...p, coins: p.coins - def.price, worlds: [...p.worlds, id], choice: { ...p.choice, world: id } } }, ['profile']);
  grantAchievements();
  void flush();
  return true;
}

/** Nach dem Start: Welten, die der erreichte Level schon öffnet (z. B. bei Spielständen aus älteren Fassungen). */
export function openWorlds(): WorldId[] {
  const p = state.profile;
  const fresh = WORLDS.filter((w) => !p.worlds.includes(w.id) && (levelOf(p.xp) >= w.level || reached(w.id, p.adventure))).map((w) => w.id);
  if (fresh.length) commit({ profile: { ...p, worlds: [...p.worlds, ...fresh] } }, ['profile']);
  return fresh;
}

// ---------------------------------------------------------------- Eigene Lernmaterialien

export const findMaterial = (id: string | null | undefined) => state.materials.find((m) => m.id === id) ?? null;

function putMaterial(m: Material, extra: string[] = []) {
  const known = state.materials.some((x) => x.id === m.id);
  commit({ materials: known ? state.materials.map((x) => (x.id === m.id ? m : x)) : [m, ...state.materials] }, [`material:${m.id}`, ...(known ? [] : ['materials']), ...extra]);
}

export function createMaterial(name: string, subject: SubjectId, pages: Page[], cards: Card[], topics: MaterialTopic[], sample = false): Material {
  const now = Date.now();
  const m: Material = { id: uid('m'), name: tidy(name).slice(0, 60) || 'Lernmaterial', subject, pages, cards, topics, createdAt: now, updatedAt: now, ...(sample ? { sample: true } : {}) };
  putMaterial(m);
  setChoice({ subject, materials: { ...state.profile.choice.materials, [subject]: m.id } });
  requestPersistence();
  return m;
}

export function updateMaterial(id: string, patch: Partial<Pick<Material, 'name' | 'subject' | 'pages' | 'cards' | 'topics'>>) {
  const m = findMaterial(id);
  if (!m) return;
  const name = patch.name !== undefined ? tidy(patch.name).slice(0, 60) || m.name : m.name;
  putMaterial({ ...m, ...patch, name, updatedAt: Date.now() });
}

/** Was zu einem gelöschten Material gehört, damit „Widerrufen“ auch den Lernstand zurückbringt */
export interface DeletedMaterial {
  material: Material;
  topics: Profile['topics'];
  tasks: Record<string, WordStats>;
  chosen: boolean;
}

export function deleteMaterial(id: string): DeletedMaterial | null {
  const material = findMaterial(id);
  if (!material) return null;
  const c = state.profile.choice;
  const mine = <T>(all: Record<string, T>, prefix: string) => Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(prefix)));
  const gone: DeletedMaterial = { material, topics: mine(state.profile.topics, `mat.${id}.`), tasks: mine(state.tasks, `m:${id}:`), chosen: c.materials[material.subject] === id };
  const materials = Object.fromEntries(Object.entries(c.materials).filter(([, v]) => v !== id));
  const topics = Object.fromEntries(Object.entries(state.profile.topics).filter(([k]) => !k.startsWith(`mat.${id}.`)));
  const tasks = Object.fromEntries(Object.entries(state.tasks).filter(([k]) => !k.startsWith(`m:${id}:`)));
  commit({ materials: state.materials.filter((m) => m.id !== id), tasks, profile: { ...state.profile, topics, choice: { ...c, materials } } }, ['materials', `material:${id}`, 'profile', 'tasks']);
  return gone;
}

/** Gelöschtes Material mit seinem Lernstand zurückholen (Rückgängig). */
export function restoreMaterial({ material: m, topics, tasks, chosen }: DeletedMaterial) {
  if (findMaterial(m.id)) return;
  putMaterial(m);
  const p = state.profile;
  commit(
    { tasks: { ...tasks, ...state.tasks }, profile: { ...p, topics: { ...topics, ...p.topics }, choice: chosen && !p.choice.materials[m.subject] ? { ...p.choice, materials: { ...p.choice.materials, [m.subject]: m.id } } : p.choice } },
    ['profile', 'tasks'],
  );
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
        xp: p.xp,
        choice: p.choice,
        worlds: p.worlds,
        treasures: p.treasures,
        adventure: p.adventure,
        modes: p.modes,
        subjects: p.subjects,
        trails: p.trails,
        trail: p.trail,
        maps: p.maps,
        trophiesSeen: p.trophiesSeen,
      },
      tasks: {},
      lists: state.lists.map((l) => ({ ...l, entries: l.entries.map(({ stats: _s, ...e }) => e) })),
    },
    ['profile', 'tasks', ...state.lists.map((l) => `list:${l.id}`)],
  );
}

// ---------------------------------------------------------------- Sicherung

interface Backup {
  app: 'vocab-runner';
  version: 1;
  exportedAt: string;
  profile: Profile;
  lists: VocabList[];
  /** ab Fassung 4 dabei */
  materials?: Material[];
  tasks?: Record<string, WordStats>;
  /** ab Fassung 5: Ghosts, Lernreise, Würfeltimer */
  extras?: ReturnType<typeof exportShelves>;
}

export function exportBackup(): string {
  const b: Backup = { app: 'vocab-runner', version: 1, exportedAt: new Date().toISOString(), profile: state.profile, lists: state.lists, materials: state.materials, tasks: state.tasks, extras: exportShelves() };
  return JSON.stringify(b);
}

/** Seit dem Anlegen unverändert und nie gespielt (z. B. die Beispielliste auf einem neuen Gerät)? */
const pristine = (l: VocabList) => l.updatedAt === l.createdAt && !l.entries.some((e) => e.stats);

/** Für jeden Schlüssel den größeren Wert */
function larger(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}
const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];

/**
 * Zwei Spielstände zusammenführen. Zähler wie „Runden“ stammen vom Stand mit mehr Runden: Addieren würde doppelt zählen,
 * wenn beide denselben Ursprung haben. Alles Erspielte bleibt von beiden erhalten.
 */
function joinProfiles(base: Profile, other: Profile): Profile {
  const earliest = { ...other.achievements };
  for (const [k, v] of Object.entries(base.achievements)) earliest[k] = Math.min(v, earliest[k] ?? v);
  const topics = { ...other.topics };
  for (const [k, v] of Object.entries(base.topics)) if (!topics[k] || v.seen >= topics[k].seen) topics[k] = v;
  const byDay = new Map(other.days.map((d) => [d.day, d]));
  for (const d of base.days) {
    const o = byDay.get(d.day);
    if (!o || d.correct + d.wrong + (d.cards ?? 0) >= o.correct + o.wrong + (o.cards ?? 0)) byDay.set(d.day, d);
  }
  const unique = <T>(rows: readonly T[], key: (x: T) => string) => [...new Map(rows.map((x) => [key(x), x])).values()];
  return {
    ...base,
    xp: Math.max(base.xp, other.xp),
    coins: Math.max(base.coins, other.coins),
    coinsCollected: Math.max(base.coinsCollected, other.coinsCollected),
    highscore: Math.max(base.highscore, other.highscore),
    bestStreak: Math.max(base.bestStreak, other.bestStreak),
    bestDistance: Math.max(base.bestDistance, other.bestDistance),
    characters: union(base.characters, other.characters),
    worlds: WORLD_IDS.filter((w) => base.worlds.includes(w) || other.worlds.includes(w)),
    trails: TRAIL_IDS.filter((t) => base.trails.includes(t) || other.trails.includes(t)),
    modes: union(base.modes, other.modes),
    subjects: union(base.subjects, other.subjects),
    powerKinds: union(base.powerKinds, other.powerKinds),
    achievements: earliest,
    treasures: larger(base.treasures, other.treasures),
    adventure: larger(base.adventure, other.adventure),
    bests: larger(base.bests, other.bests),
    topics,
    days: [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)),
    exams: unique([...base.exams, ...other.exams], (e) => `${e.at}|${e.title}`).sort((a, b) => b.at - a.at).slice(0, MAX_EXAMS),
    runs: unique([...base.runs, ...other.runs], (r) => `${r.at}|${r.mode}`).sort((a, b) => a.at - b.at).slice(-MAX_RUNS),
    highscores: unique([...base.highscores, ...other.highscores], (h) => `${h.at}|${h.score}`).sort((a, b) => b.score - a.score).slice(0, MAX_HIGHSCORES),
  };
}

const pairKey = (e: VocabEntry) => `${e.term.toLowerCase()}\u0000${e.translation.toLowerCase()}`;

/** Dieselbe Liste aus zwei Ständen: Die neuere Fassung gilt. Wörter und Lernstände von diesem Gerät gehen dabei nicht verloren. */
function joinLists(mine: VocabList, theirs: VocabList): VocabList {
  const newer = theirs.updatedAt > mine.updatedAt;
  const [base, other] = newer ? [theirs, mine] : [mine, theirs];
  const known = new Map(other.entries.map((e) => [e.id, e.stats]));
  const entries = base.entries.map((e) => {
    const st = known.get(e.id);
    return st && st.seen > (e.stats?.seen ?? 0) ? { ...e, stats: st } : e;
  });
  const ids = new Set(entries.map((e) => e.id));
  const pairs = new Set(entries.map(pairKey));
  return { ...base, entries: newer ? [...entries, ...mine.entries.filter((e) => !ids.has(e.id) && !pairs.has(pairKey(e)))] : entries };
}

/** Dasselbe Material aus zwei Ständen: Selbst geschriebene und geänderte Fragen von diesem Gerät bleiben, wenn die neuere Fassung sie nicht kennt. */
function joinMaterials(mine: Material, theirs: Material): Material {
  const ids = new Set(theirs.cards.map((c) => c.id));
  const own = mine.cards.filter((c) => !ids.has(c.id) && (c.kind === 'eigene' || c.edited));
  return own.length ? { ...theirs, cards: [...theirs.cards, ...own.map(({ page: _p, ...c }) => c)] } : theirs;
}

/**
 * Listen werden zusammengeführt (neuere Fassung gewinnt; eine unberührte Liste wird immer ersetzt), ebenso der Spielstand.
 */
export function importBackup(text: string): { lists: number; materials: number } {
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
    } else if (pristine(lists[i])) {
      lists[i] = l;
      n++;
    } else {
      if (l.updatedAt > lists[i].updatedAt) n++;
      lists[i] = joinLists(lists[i], l);
    }
  }
  const materials = [...state.materials];
  const arrived: Material[] = [];
  for (const raw of Array.isArray(data.materials) ? data.materials : []) {
    const m = cleanMaterial(raw, now);
    if (!m) continue;
    const i = materials.findIndex((x) => x.id === m.id);
    if (i >= 0 && materials[i].updatedAt >= m.updatedAt) continue;
    if (i < 0) materials.push(m);
    else materials[i] = joinMaterials(materials[i], m);
    arrived.push(m);
  }
  const tasks = { ...state.tasks };
  for (const [id, st] of Object.entries(cleanTasks(data.tasks))) if (st.seen > (tasks[id]?.seen ?? 0)) tasks[id] = st;
  let profile = state.profile;
  const imported = data.profile ? mergeProfile(data.profile) : null;
  // Mehr Runden gewinnen; ohne Unterschied zählt, wer mehr mit Karten und Mindmaps gelernt hat
  const more = imported && (imported.gamesPlayed - profile.gamesPlayed || imported.cards + imported.maps - profile.cards - profile.maps);
  // Auswahl, Figur und Einstellungen bleiben, wie sie hier sind, außer dieses Gerät ist noch unbenutzt
  if (imported) profile = more! > 0 ? { ...joinProfiles(imported, profile), settings: profile.settings, ...(profile.gamesPlayed || profile.correct ? { choice: profile.choice, character: profile.character, trail: profile.trail } : {}) } : joinProfiles(profile, imported);
  if (!profile.activeListId || !lists.some((l) => l.id === profile.activeListId)) profile = { ...profile, activeListId: lists[0]?.id ?? null };
  commit({ lists, materials, tasks, profile }, ['index', 'profile', 'materials', 'tasks', ...incoming.map((l) => `list:${l.id}`), ...arrived.map((m) => `material:${m.id}`)]);
  importShelves(data.extras);
  return { lists: n, materials: arrived.length };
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
