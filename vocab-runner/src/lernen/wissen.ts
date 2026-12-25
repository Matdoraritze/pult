// Lädt, woraus sich Erklärungen ableiten lassen: Aufgaben des Fachs, das eigene Material oder die Vokabelliste einer Frage.
import { findList, findMaterial } from '../vocab/store';
import { explain, knowledgeOf, type Asked, type Explanation, type Knowledge } from './erklaeren';
import { loadTasks } from './faecher';
import { parseMaterialTopic } from './material';
import { materialSources } from './runde';
import type { SubjectId } from './typen';

export interface Place {
  subject: SubjectId;
  topic: string;
  listId?: string;
}

/** Fragen mit derselben Quelle teilen sich das Wissen */
export const placeKey = (p: Place) => (p.listId ? `liste.${p.listId}` : (parseMaterialTopic(p.topic)?.id ?? p.subject));

export async function knowledgeFor(p: Place): Promise<Knowledge> {
  const list = findList(p.listId || (p.topic.startsWith('liste.') ? p.topic.slice(6) : null));
  if (list) return knowledgeOf('vokabeln', [], list);
  const m = findMaterial(parseMaterialTopic(p.topic)?.id);
  if (m) return knowledgeOf(m.subject, materialSources(m));
  if (p.subject === 'vokabeln') return knowledgeOf('vokabeln', []);
  return knowledgeOf(p.subject, await loadTasks(p.subject));
}

export type Explainer = (asked: Asked, place: Place) => Explanation | null;

/** Wissen für mehrere Fragen auf einmal laden. Was nicht ankommt, wird ohne Zusammenhang erklärt. */
export async function explainerFor(places: readonly Place[]): Promise<Explainer> {
  const by = new Map<string, Knowledge>();
  await Promise.all(
    [...new Map(places.map((p) => [placeKey(p), p]))].map(async ([k, p]) => {
      by.set(k, await knowledgeFor(p).catch(() => knowledgeOf(p.subject, [])));
    }),
  );
  return (asked, place) => explain(asked, by.get(placeKey(place)) ?? knowledgeOf(place.subject, []));
}
