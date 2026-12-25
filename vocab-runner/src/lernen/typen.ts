// Gemeinsame Begriffe für alle Lernmodi: Fächer, Themen, Aufgaben. Vokabeln haben ihre eigenen Listen (src/vocab),
// alle anderen Fächer liefern Aufgaben mit einer richtigen und mehreren falschen Antworten.

export type SubjectId = 'vokabeln' | 'geschichte' | 'mathe' | 'chemie' | 'bio' | 'geo';
/** 1 = leicht, 2 = mittel, 3 = schwer */
export type Level = 1 | 2 | 3;
/** Gewählte Schwierigkeit; „auto“ richtet sich nach den letzten Antworten zum Thema */
export type LevelChoice = 'auto' | Level;

export interface Topic {
  /** eindeutig, z. B. „chemie.formeln“ */
  id: string;
  name: string;
  /** ein Satzteil, was drankommt */
  hint: string;
}

export interface Subject {
  id: SubjectId;
  /** Name des Fachs und des Spielmodus („Mathematik“, „Mathe-Runner“) */
  name: string;
  runner: string;
  tagline: string;
  color: string;
  topics: readonly Topic[];
}

/** Eine fertige Aufgabe. */
export interface Task {
  /** gleiche Aufgabe = gleiche id (daran hängt der Lernstand) */
  id: string;
  topic: string;
  level: Level;
  /** kleine Zeile über der Frage */
  caption: string;
  prompt: string;
  answer: string;
  /** falsche Antworten, mindestens zwei */
  wrong: readonly string[];
  /** Merksatz für Lernmoment und Auswertung */
  explain?: string;
  /** eigenes Material: Satz, auf den sich die Frage stützt, und wo er steht („Seite 2 · Der Magen“) */
  source?: string;
  where?: string;
  /** eigenes Material: Bauart der Frage und abgefragte Lerninhalte (damit eine Prüfung nichts doppelt fragt) */
  form?: string;
  facts?: readonly string[];
}

/** Aufgabenquelle eines Themas: fester Vorrat oder laufend neu gestellte Aufgaben (Mathematik). */
export interface TaskSource {
  topic: string;
  tasks?: readonly Task[];
  make?: (level: Level, rng: () => number) => Task;
}

export const LEVEL_NAMES: Record<Level, string> = { 1: 'Leicht', 2: 'Mittel', 3: 'Schwer' };
