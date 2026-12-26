import type { TrailId } from '../game/spuren';
import type { DayStats, TopicStats } from '../lernen/stand';
import type { StreakShow } from '../lernen/serie';
import type { Level, LevelChoice, SubjectId } from '../lernen/typen';
import type { TestLength, TestLevel } from '../lernen/testarten';
import type { ModeId } from '../modi/modi';
import type { WorldId } from '../modi/welten';

export type LangCode = 'en' | 'de' | 'fr' | 'es' | 'it' | 'la' | 'pt' | 'nl' | 'sv' | 'pl' | 'tr' | 'ru' | 'other';

/** Lernstand einer Vokabel (Leitner-Fächer 0–5). */
export interface WordStats {
  box: number;
  seen: number;
  correct: number;
  wrong: number;
  streak: number;
  lastSeen: number;
  /** Antworten, die stattdessen gewählt wurden (neueste zuerst) – gute Ablenker für später. */
  confusions?: string[];
}

export interface VocabEntry {
  id: string;
  /** Wort in der Fremdsprache (sourceLang). */
  term: string;
  /** Übersetzung (targetLang, meist Deutsch). */
  translation: string;
  createdAt: number;
  stats?: WordStats;
}

export interface VocabList {
  id: string;
  name: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  entries: VocabEntry[];
  createdAt: number;
  updatedAt: number;
  sample?: boolean;
}

/** forward: Fremdwort wird gefragt, Übersetzung gewählt · reverse: umgekehrt · mixed: abwechselnd. */
export type Direction = 'forward' | 'reverse' | 'mixed';
export type Tempo = 'relaxed' | 'normal' | 'fast';
/** auto: nach Gerät und gemessener Bildrate */
export type Graphics = 'auto' | 'low' | 'medium' | 'high';
/** Licht der Welt: nach der Uhrzeit oder fest */
export type Season = 'auto' | 'winter' | 'none' | 'rain';
export type Daytime = 'auto' | 'morning' | 'day' | 'evening' | 'night';

/** Bewegung der Oberfläche und der Kamera: wie am Gerät eingestellt oder immer reduziert */
export type MotionChoice = 'auto' | 'less';
export type GlassChoice = 'auto' | 'full' | 'light';

/** Üblich sind sieben Sekunden; zwölf geben mehr Zeit zum Lesen. */
export type ThinkTime = 0 | 7 | 12;

export interface Settings {
  /** Sekunden zwischen zwei Fragen (Erscheinen bis Erscheinen). */
  questionInterval: number;
  direction: Direction;
  tempo: Tempo;
  sound: boolean;
  /** Gesamtlautstärke 0…1 */
  volume: number;
  music: boolean;
  haptics: boolean;
  graphics: Graphics;
  /** Überlegungsphase: so viele Sekunden hält die Figur vor den Toren an (0 = gar nicht) */
  think: ThinkTime;
  /** Hörmodus: Das Fremdwort wird vorgelesen statt angezeigt */
  listen: boolean;
  /** auch Stimmen benutzen, die den Text an einen Server schicken */
  onlineVoices: boolean;
  /** Englisch mit der eingebauten Stimme (sonst mit einer Stimme des Geräts) */
  builtin: boolean;
  /** von Hand gewählte Stimme je Sprache */
  voices: Partial<Record<LangCode, string>>;
  daytime: Daytime;
  /** Schnee in der Wortstadt: nach Kalender, immer oder nie */
  season: Season;
  motion: MotionChoice;
  /** Kamera geht bei Sprung, Rutschen, Spurwechsel und Turbo mit */
  camera: boolean;
  /** kurze Zeitlupe, wenn ein Ausweichen knapp gelingt */
  dodge: boolean;
  /** nach einem Fehler läuft das Bild kurz zurück und zeigt die Lösung */
  rewind: boolean;
  /** Splitter, Funken und Staub: volle oder halbe Menge */
  effects: 'full' | 'less';
  /** Glasflächen der Oberfläche: nach Gerät, immer mit Unschärfe oder dichter und ohne */
  glass: GlassChoice;
  /** Antwortserie: welche Meilensteine gefeiert werden. Punkte und Zählung bleiben gleich. */
  streak: StreakShow;
  /** eigener Klang bei Meilensteinen und Antworten im Quiz (zusätzlich zum Schalter „Ton“) */
  streakSound: boolean;
}

/** Zuletzt gewähltes Fach, Thema und Spielmodus (Startseite). */
export interface Choice {
  subject: SubjectId;
  /** gewählte Themen je Fach (fehlt oder leer = alle) */
  topics: Partial<Record<SubjectId, string[]>>;
  /** eigenes Material je Fach (statt der eingebauten Themen) */
  materials: Partial<Record<SubjectId, string>>;
  level: LevelChoice;
  mode: ModeId;
  world: WorldId;
  /** Zeitrennen: Dauer in Sekunden */
  seconds: number;
  /** Prüfung: Länge und Schwierigkeit des Tests */
  test: TestLength;
  testLevel: TestLevel;
}

export interface AnswerRecord {
  /** Vokabelliste, aus der gefragt wurde (sonst leer) */
  listId: string;
  entryId: string;
  prompt: string;
  correctAnswer: string;
  chosen: string;
  correct: boolean;
  asked: 'term' | 'translation';
  at: number;
  /** Fach und Thema (ältere Einträge: Vokabeln) */
  subject?: SubjectId;
  topic?: string;
  caption?: string;
  explain?: string;
  /** eigenes Material: Satz im Text (falls er nicht schon die Erklärung ist) und Fundstelle */
  source?: string;
  where?: string;
  level?: Level;
  /** zweite Chance: dieselbe Frage zum zweiten Mal in dieser Runde */
  again?: boolean;
  /** beim letzten Mal falsch, jetzt richtig */
  fixed?: boolean;
  /** falsche Antworten: was sonst noch zur Wahl stand (damit die Frage später noch einmal kommen kann) */
  options?: string[];
}

/** So viele Runden merkt sich der Spielstand */
export const MAX_RUNS = 30;

/** Kurznotiz zu einer gespielten Runde (für die Entwicklung) */
export interface RunNote {
  at: number;
  mode: ModeId;
  subject: SubjectId;
  correct: number;
  wrong: number;
}

/** Ergebnis, das nur ein bestimmter Spielmodus kennt. */
export interface ModeResult {
  /** Ziel erreicht: Wächter besiegt, Etappe geschafft … */
  won?: boolean;
  /** Boss: verbliebene Lebenskraft 0–1 */
  bossLeft?: number;
  /** Schatzsuche: gefundene Schätze (ids) und davon neue */
  treasures?: string[];
  newTreasures?: string[];
  /** Abenteuer */
  stage?: string;
  stars?: number;
  starsBefore?: number;
  /** Zeitrennen */
  seconds?: number;
  best?: number;
  newBest?: boolean;
}

/** Ergebnis einer Prüfung. */
export interface ExamResult {
  at: number;
  subject: SubjectId;
  title: string;
  total: number;
  correct: number;
  /** Schulnote 1–6 */
  grade: number;
  /** je Thema: gefragt und richtig */
  topics: { id: string; name: string; total: number; correct: number }[];
  /** Prüfungssimulation: erreichte und mögliche Punkte (danach richtet sich die Note) */
  points?: number;
  maxPoints?: number;
  /** Länge des Tests (ältere Prüfungen: fehlt) */
  length?: TestLength;
}
/** Test im Runner? Geschriebene Prüfungen haben immer Punkte, aber keine Testlänge. */
export const isRunnerTest = (e: ExamResult) => !!e.length || !e.maxPoints;

export interface RunSummary {
  score: number;
  coins: number;
  distance: number;
  correct: number;
  wrong: number;
  bestStreak: number;
  durationSec: number;
  newHighscore: boolean;
  answers: AnswerRecord[];
  listId: string | null;
  endedAt: number;
  /** Power-ups, Schild-Rettungen, Combo-Stufen und Bonus-Münzen dieser Runde (ältere Runden: fehlt). */
  powerups?: number;
  powerKinds?: string[];
  shieldSaves?: number;
  combos?: number;
  comboCoins?: number;
  /** davon in `score`: Punkte aus Serien (ältere Runden: fehlt) */
  comboPoints?: number;
  /** Beim Rundenende freigeschaltete Erfolge (ids). */
  unlocked?: string[];
  /** Platz in der Bestenliste (1 = bester Lauf, 0 = nicht drin). */
  rank?: number;
  mode?: ModeId;
  subject?: SubjectId;
  world?: WorldId;
  /** Erfahrung dieser Runde und Level davor */
  xp?: number;
  levelBefore?: number;
  /** davon fürs Dranbleiben */
  stay?: number;
  /** Fokus-Modus: so oft erreicht */
  focusRuns?: number;
  result?: ModeResult;
}

export interface HighscoreEntry {
  score: number;
  distance: number;
  correct: number;
  at: number;
  character: string;
}

export interface Profile {
  highscore: number;
  /** Münzen im Geldbeutel (Spielwährung – damit schaltet man Figuren frei). */
  coins: number;
  coinsCollected: number;
  gamesPlayed: number;
  correct: number;
  wrong: number;
  bestStreak: number;
  totalDistance: number;
  activeListId: string | null;
  settings: Settings;
  /** Letzte falsche Antworten (neueste zuerst, höchstens 150). */
  mistakes: AnswerRecord[];
  onboarded: boolean;
  lastRun: RunSummary | null;
  /** Freigeschaltete Figuren (die Standardfigur ist immer dabei) und die gewählte. */
  characters: string[];
  character: string;
  /** Erfolge: id → Zeitpunkt der Freischaltung. */
  achievements: Record<string, number>;
  /** Gesamtzählung für Erfolge und Statistik. */
  powerups: number;
  powerKinds: string[];
  shieldSaves: number;
  combos: number;
  bestDistance: number;
  /** Beste Läufe (höchstens 10, bester zuerst). */
  highscores: HighscoreEntry[];
  /** Erfahrungspunkte über alle Fächer */
  xp: number;
  choice: Choice;
  /** Lernstand je Thema: „mathe.brueche“, „liste.<id>“, „mat.<id>.jahr“ */
  topics: Record<string, TopicStats>;
  /** Tagesbilanzen, ältester Tag zuerst */
  days: DayStats[];
  worlds: WorldId[];
  /** gefundene Schätze: id → Anzahl */
  treasures: Record<string, number>;
  /** Abenteuer: Etappe → Sterne */
  adventure: Record<string, number>;
  /** Bestwerte einzelner Modi, z. B. „zeit.60“ */
  bests: Record<string, number>;
  exams: ExamResult[];
  bossWins: number;
  duels: number;
  chests: number;
  /** schon gespielte Modi und Fächer (für Erfolge) */
  modes: ModeId[];
  subjects: SubjectId[];
  /** früher falsche Fragen, die inzwischen richtig waren, und schwere Fragen, die richtig waren */
  fixed: number;
  hard: number;
  focusRuns: number;
  /** eingeschätzte Lernkarten, angelegte Mindmaps, übertroffene eigene Rekorde */
  cards: number;
  maps: number;
  records: number;
  /** Wann der Trophäenraum zuletzt offen war: Neuere Trophäen werden dort enthüllt */
  trophiesSeen: number;
  /** freigeschaltete Laufspuren und die gewählte */
  trails: TrailId[];
  trail: TrailId;
  /** die letzten Runden, neueste zuletzt */
  runs: RunNote[];
}

export const DEFAULT_SETTINGS: Settings = {
  questionInterval: 10,
  direction: 'forward',
  tempo: 'normal',
  sound: true,
  volume: 0.8,
  music: true,
  haptics: true,
  graphics: 'auto',
  think: 7,
  listen: false,
  onlineVoices: false,
  builtin: true,
  voices: {},
  daytime: 'auto',
  season: 'auto',
  motion: 'auto',
  camera: true,
  dodge: true,
  rewind: true,
  effects: 'full',
  glass: 'auto',
  streak: 'alle',
  streakSound: true,
};

export const DEFAULT_CHOICE: Choice = { subject: 'vokabeln', topics: {}, materials: {}, level: 'auto', mode: 'lauf', world: 'stadt', seconds: 60, test: 'normal', testLevel: 'gemischt' };

export function defaultProfile(): Profile {
  return {
    highscore: 0,
    coins: 0,
    coinsCollected: 0,
    gamesPlayed: 0,
    correct: 0,
    wrong: 0,
    bestStreak: 0,
    totalDistance: 0,
    activeListId: null,
    settings: { ...DEFAULT_SETTINGS },
    mistakes: [],
    onboarded: false,
    lastRun: null,
    characters: ['juna'],
    character: 'juna',
    achievements: {},
    powerups: 0,
    powerKinds: [],
    shieldSaves: 0,
    combos: 0,
    bestDistance: 0,
    highscores: [],
    xp: 0,
    choice: { ...DEFAULT_CHOICE, topics: {}, materials: {} },
    topics: {},
    days: [],
    worlds: ['stadt'],
    treasures: {},
    adventure: {},
    bests: {},
    exams: [],
    bossWins: 0,
    duels: 0,
    chests: 0,
    modes: [],
    subjects: [],
    fixed: 0,
    hard: 0,
    focusRuns: 0,
    cards: 0,
    maps: 0,
    records: 0,
    trophiesSeen: 0,
    trails: ['keine'],
    trail: 'keine',
    runs: [],
  };
}
