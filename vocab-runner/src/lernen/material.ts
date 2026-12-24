// Eigene Lernmaterialien: hochgeladene Seiten (nur ihr Text) und die Fragen, die daraus entstanden sind.
// Alles bleibt im Browser; die Bilder selbst werden nach dem Lesen nicht aufbewahrt.
import type { Level, SubjectId } from './typen';

export interface Page {
  id: string;
  /** Dateiname oder „Seite 3“ */
  name: string;
  text: string;
  /** Herkunft: Foto mit Texterkennung, PDF mit eingebettetem Text, gescanntes PDF oder eingefügter Text */
  source: 'foto' | 'pdf' | 'scan' | 'text';
  /** Anteil unsicher gelesener Zeilen, 0–1 */
  unsure?: number;
  /** die Zeilen, bei denen sich die Texterkennung nicht sicher war */
  doubt?: string[];
  /** Abbildungen auf der Seite (nur bei PDF bekannt) – ihr Inhalt wird nicht ausgewertet */
  pictures?: number;
}

export type CardKind = 'begriff' | 'merkmal' | 'zusammenhang' | 'jahr' | 'person' | 'ort' | 'zahl' | 'ablauf' | 'vergleich' | 'anwendung' | 'aussage' | 'luecke' | 'eigene';

export const KIND_NAMES: Record<CardKind, string> = {
  begriff: 'Begriffe',
  merkmal: 'Merkmale',
  zusammenhang: 'Zusammenhänge',
  jahr: 'Jahreszahlen',
  person: 'Personen',
  ort: 'Orte',
  zahl: 'Zahlen',
  ablauf: 'Reihenfolge',
  vergleich: 'Vergleiche',
  anwendung: 'Anwendung',
  aussage: 'Aussagen beurteilen',
  luecke: 'Lückentext',
  eigene: 'Eigene Fragen',
};

export interface Card {
  id: string;
  kind: CardKind;
  level: Level;
  prompt: string;
  answer: string;
  wrong: string[];
  /** Satz aus dem Material, auf den sich die Frage stützt */
  source?: string;
  /** Nummer der Seite (ab 0) */
  page?: number;
  /** wird gespielt */
  on: boolean;
  /** die Regel war sich nicht sicher (z. B. aufgelöstes „er“) – in der Vorschau markiert */
  weak?: boolean;
  /** Thema: Kennung des Abschnitts, aus dem die Frage stammt */
  topic?: string;
  /** Lerninhalte, die diese Frage abfragt */
  facts?: string[];
  /** Begründung, wenn der Ursprungssatz allein sie nicht liefert */
  explain?: string;
  /** Bauart der Frage – ein Test mischt sie */
  form?: string;
  /** von Hand geändert – bleibt beim erneuten Erstellen erhalten */
  edited?: boolean;
}

export interface MaterialTopic {
  id: string;
  title: string;
  /** Zahl der gefundenen Lerninhalte (danach richtet sich die Testlänge) */
  facts?: number;
}

export interface Material {
  id: string;
  name: string;
  subject: SubjectId;
  pages: Page[];
  cards: Card[];
  /** Überschriften der gefundenen Themen (Anzeigenamen für den Lernstand) */
  topics?: MaterialTopic[];
  createdAt: number;
  updatedAt: number;
  sample?: boolean;
}

/** Fächer, denen man eigenes Material zuordnen kann. */
export const MATERIAL_SUBJECTS: readonly SubjectId[] = ['geschichte', 'bio', 'chemie', 'geo'];

export const playable = (c: Card) => c.on && !!c.prompt.trim() && !!c.answer.trim() && c.wrong.filter((w) => w.trim() && w.trim() !== c.answer.trim()).length >= 2;
/** So viele Fragen braucht ein Material mindestens für einen Lauf. */
export const MIN_CARDS = 3;
export const canPlayMaterial = (m: Material | null | undefined) => !!m && m.cards.filter(playable).length >= MIN_CARDS;

/** Lernstand wird je Thema des Materials geführt, bei Fragen ohne Thema (ältere Materialien) je Art. */
export const topicOfCard = (m: Material, c: Card) => `mat.${m.id}.${c.topic ? `t-${c.topic}` : c.kind}`;
/** „mat.<id>.<art>“ oder „mat.<id>.t-<thema>“ zerlegen */
export function parseMaterialTopic(topic: string): { id: string; kind?: CardKind; section?: string } | null {
  const m = /^mat\.(.+)\.(?:t-([a-z0-9]+)|([a-z]+))$/.exec(topic);
  return !m ? null : m[2] ? { id: m[1], section: m[2] } : { id: m[1], kind: m[3] as CardKind };
}
