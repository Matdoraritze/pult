// Wissensstadt: Jedes geübte Thema ist ein Haus – je sicherer man es kann, desto höher. Die Häuser stehen in der
// Reihenfolge, in der die Themen dazugekommen sind; gezählt wird nur, was ohnehin im Lernstand steht.
import { FLOORS, PLOTS, writePlan, type TownBlock } from '../game/view/world/bauplan';
import { SUBJECTS } from './faecher';
import { updateTopic, type TopicStats } from './stand';
import type { SubjectId } from './typen';

export { FLOORS };

export interface House {
  /** Kennung des Themas im Lernstand */
  id: string;
  name: string;
  /** Fach, Liste oder Material, zu dem das Thema gehört */
  sub: string;
  subject: SubjectId;
  stats: TopicStats;
  /** 1–7 */
  floors: number;
}

/** Ab dieser Sicherheit steht ein Haus in voller Höhe. Wer nur leichte Fragen richtig hat, erreicht höchstens 0,78 */
const SURE = 0.72;
/** So viel bleibt auch dem, der auf mittlere Fragen nur falsch antwortet: Das zählt noch nicht */
const NONE = 0.15;
/** So viele Antworten braucht es dafür mindestens: Drei richtige allein sagen noch nicht viel */
const ENOUGH = 24;

/** Stockwerke eines Themas: Sicherheit, gebremst durch wenige Antworten. */
export const floorsOf = (t: TopicStats): number => 1 + Math.min(FLOORS - 1, Math.floor((Math.max(0, t.skill - NONE) / (SURE - NONE)) * Math.min(1, t.seen / ENOUGH) * (FLOORS - 1) + 1e-6));

/** So viele richtige Antworten auf mittlere Fragen fehlen etwa bis zum nächsten Stockwerk (null: Das Haus ist fertig). */
export function toNextFloor(t: TopicStats): number | null {
  const now = floorsOf(t);
  if (now >= FLOORS) return null;
  let next = t;
  for (let n = 1; n <= 60; n++) {
    next = updateTopic(next, true, 2, t.last);
    if (floorsOf(next) > now) return n;
  }
  return null;
}

/** Häuser aller geübten Themen, die es noch gibt. */
export function housesOf(topics: Readonly<Record<string, TopicStats>>, nameOf: (id: string) => { name: string; sub: string; subject: SubjectId } | null): House[] {
  return Object.entries(topics).flatMap(([id, stats]) => {
    const t = stats.seen ? nameOf(id) : null;
    return t ? [{ id, ...t, stats, floors: floorsOf(stats) }] : [];
  });
}

/** Feste Zahl aus der Kennung: Ein Haus sieht immer gleich aus */
export const lookOf = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 4;

/** Bauart: je Fach eine */
export const styleOf = (s: SubjectId) => Math.max(0, SUBJECTS.findIndex((x) => x.id === s));

/** So viele Abschnitte zu je vier Häusern stehen höchstens an der Strecke – mehr bräuchten zu viel Speicher */
export const MAX_BLOCKS = 6;

const short = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/[\s,;:–-]+$/, '')}…`);

/** Straßenabschnitte für die Laufstrecke. first: Womit man gerade lernt – dessen Nachbarschaft kommt zuerst. */
export function townBlocks(houses: readonly House[], first: (h: House) => boolean = () => false): TownBlock[] {
  const blocks: House[][] = [];
  for (let i = 0; i < houses.length; i += PLOTS) blocks.push(houses.slice(i, i + PLOTS));
  const at = Math.max(0, blocks.findIndex((b) => b.some(first)));
  return [...blocks.slice(at), ...blocks.slice(0, at)].slice(0, MAX_BLOCKS).map((b) => ({
    plan: writePlan(b.map((h) => ({ style: styleOf(h.subject), floors: h.floors, look: lookOf(h.id) }))),
    plates: Array.from({ length: PLOTS }, (_, i) => (b[i] ? { title: short(b[i].name, 48), sub: short(b[i].sub, 40), color: SUBJECTS[styleOf(b[i].subject)].color } : null)),
  }));
}
