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

export interface Settings {
  /** Sekunden zwischen zwei Fragen (Erscheinen bis Erscheinen). */
  questionInterval: number;
  direction: Direction;
  tempo: Tempo;
  sound: boolean;
  haptics: boolean;
}

export interface AnswerRecord {
  listId: string;
  entryId: string;
  prompt: string;
  correctAnswer: string;
  chosen: string;
  correct: boolean;
  asked: 'term' | 'translation';
  at: number;
}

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
}

export interface Profile {
  highscore: number;
  /** Münzen im Geldbeutel (Spielwährung, für einen späteren Shop). */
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
}

export const DEFAULT_SETTINGS: Settings = {
  questionInterval: 10,
  direction: 'forward',
  tempo: 'normal',
  sound: true,
  haptics: true,
};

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
  };
}
