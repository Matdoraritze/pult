// Namen der Weltabschnitte und ihrer Netze. Getrennt vom Baucode, denn den braucht normalerweise nur der Worker.
import type { Packed } from '../mesh';
import type { WorldId } from '../../../modi/welten';
import { VARIANTS, kindsOf, type ChunkKind } from './sequence';

export const PART_NAMES = ['g', 'glass', 'clear', 'water', 'leaf', 'sign', 'signMirrored'] as const;
export type PartName = (typeof PART_NAMES)[number];
export type PackedParts = Partial<Record<PartName, Packed>>;

/** Boden mit Gleisen und Laternen: wird nie gespiegelt, weil das Laternenlicht im Shader an festen Stellen sitzt. */
export type BaseKind = 'baseCity' | 'basePark' | 'baseHof' | 'basePfad' | 'baseGarten' | 'baseSchlucht';

const BASES: Partial<Record<ChunkKind, BaseKind>> = {
  city: 'baseCity',
  park: 'basePark',
  parkIn: 'basePark',
  parkOut: 'basePark',
  hof: 'baseHof',
  pfad: 'basePfad',
  pfadIn: 'basePfad',
  pfadOut: 'basePfad',
  garten: 'baseGarten',
  gartenIn: 'baseGarten',
  gartenOut: 'baseGarten',
  schlucht: 'baseSchlucht',
  viertel: 'baseCity',
  tempelviertel: 'baseHof',
};
export const baseOf = (kind: ChunkKind): BaseKind | null => BASES[kind] ?? null;

/** Schlüssel eines Netzes: Art, Variante, Detailstufe (n = nah, f = fern). */
export const keyOf = (kind: ChunkKind | BaseKind, variant: number, far: boolean) => `${kind}:${variant}:${far ? 'f' : 'n'}`;

/** Schlüssel eines Abschnitts der Wissensstadt: Statt der Variante steht darin der Bauplan. */
export const townKey = (kind: ChunkKind, plan: string, far: boolean) => `${kind}:${plan}:${far ? 'f' : 'n'}`;
export const isTownKey = (key: string) => key.startsWith('viertel:') || key.startsWith('tempelviertel:');

/** Alles, was es in einer Welt gibt – das Wichtigste (Startplatz, ferne Fassungen) zuerst. */
export function allKeys(world: WorldId = 'stadt'): string[] {
  const out: string[] = [];
  const kinds = kindsOf(world);
  const bases = [...new Set(kinds.map(baseOf))].filter((b): b is BaseKind => !!b);
  for (const far of [true, false]) {
    for (const b of bases) out.push(keyOf(b, 0, far));
    for (const k of kinds) for (let v = 0; v < VARIANTS[k]; v++) out.push(keyOf(k, v, far));
  }
  return out;
}

/** Die Bahnhofshalle beginnt so weit im ersten und endet so weit im letzten Abschnitt des Bahnhofs (m). */
export const HALL_FROM = 9;
export const HALL_TO = 15;
