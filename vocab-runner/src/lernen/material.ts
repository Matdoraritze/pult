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
}

export type CardKind = 'jahr' | 'person' | 'ort' | 'begriff' | 'zusammenhang' | 'zahl' | 'luecke' | 'eigene';

export const KIND_NAMES: Record<CardKind, string> = {
  jahr: 'Jahreszahlen',
  person: 'Personen',
  ort: 'Orte',
  begriff: 'Begriffe',
  zusammenhang: 'Ursachen und Folgen',
  zahl: 'Zahlen',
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
  /** von Hand geändert – bleibt beim erneuten Erstellen erhalten */
  edited?: boolean;
}

export interface Material {
  id: string;
  name: string;
  subject: SubjectId;
  pages: Page[];
  cards: Card[];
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

export const topicOfCard = (m: Material, c: Card) => `mat.${m.id}.${c.kind}`;
/** „mat.<id>.<art>“ zerlegen */
export function parseMaterialTopic(topic: string): { id: string; kind: CardKind } | null {
  const m = /^mat\.(.+)\.([a-z]+)$/.exec(topic);
  return m ? { id: m[1], kind: m[2] as CardKind } : null;
}
