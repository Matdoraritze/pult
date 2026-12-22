// Namen der Weltabschnitte und ihrer Netze. Getrennt vom Baucode, denn den braucht normalerweise nur der Worker.
import type { Packed } from '../mesh';
import { VARIANTS, type ChunkKind } from './sequence';

export const PART_NAMES = ['g', 'glass', 'clear', 'water', 'leaf', 'sign', 'signMirrored'] as const;
export type PartName = (typeof PART_NAMES)[number];
export type PackedParts = Partial<Record<PartName, Packed>>;

/** Boden mit Gleisen und Laternen: wird nie gespiegelt, weil das Laternenlicht im Shader an festen Stellen sitzt. */
export type BaseKind = 'baseCity' | 'basePark';

export const baseOf = (kind: ChunkKind): BaseKind | null =>
  kind === 'city' ? 'baseCity' : kind === 'park' || kind === 'parkIn' || kind === 'parkOut' ? 'basePark' : null;

/** Schlüssel eines Netzes: Art, Variante, Detailstufe (n = nah, f = fern). */
export const keyOf = (kind: ChunkKind | BaseKind, variant: number, far: boolean) => `${kind}:${variant}:${far ? 'f' : 'n'}`;

/** Alles, was es gibt – das Wichtigste (Innenstadt, ferne Fassungen) zuerst. */
export function allKeys(): string[] {
  const out: string[] = [];
  const kinds = Object.keys(VARIANTS) as ChunkKind[];
  for (const far of [true, false]) {
    out.push(keyOf('baseCity', 0, far), keyOf('basePark', 0, far));
    for (const k of kinds) for (let v = 0; v < VARIANTS[k]; v++) out.push(keyOf(k, v, far));
  }
  return out;
}
