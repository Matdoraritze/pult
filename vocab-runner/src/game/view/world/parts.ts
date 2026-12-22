// Baut einen Weltabschnitt als reine Zahlenfelder – läuft im Worker, notfalls auch auf der Seite.
import type { Packed } from '../mesh';
import { buildBridge } from './bridge';
import { buildCity, cityBase } from './city';
import { Kit } from './kit';
import { buildPark, buildParkEdge, parkBase } from './park';
import { VARIANTS, type ChunkInfo, type ChunkKind } from './sequence';
import { buildStation } from './station';
import { L } from './street';
import { buildTunnel } from './tunnel';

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

/**
 * Unterboden: dunkle Erde unter Gleis und Gehweg. Durch haarfeine Fugen zwischen den Bauteilen blitzte sonst der helle
 * Horizont. Zuletzt gebaut – die Grafikkarte verwirft ihn fast überall sofort, weil schon etwas davor liegt.
 */
function subsoil(k: Kit, kind: ChunkKind | BaseKind) {
  if (kind === 'city' || kind === 'park' || kind === 'parkIn' || kind === 'parkOut' || kind === 'bridge') return;
  const w = kind === 'basePark' ? 8.7 : 14;
  const from = kind === 'bridgeOut' ? 14.1 : -0.1;
  const to = kind === 'bridgeIn' ? 9.9 : L + 0.1;
  k.g.use('erde', { tint: 0x5a5148 }).quad([-w, -0.2, -from], [w, -0.2, -from], [w, -0.2, -to], [-w, -0.2, -to], 0.6);
}

export function buildKit(key: string): Kit {
  const [kind, vs, lod] = key.split(':') as [ChunkKind | BaseKind, string, string];
  const v = Number(vs);
  const k = new Kit(1000 + v * 7919 + kind.length * 131 + kind.charCodeAt(0), lod === 'f');
  switch (kind) {
    case 'baseCity':
      cityBase(k);
      break;
    case 'basePark':
      parkBase(k);
      break;
    case 'city':
      buildCity(k, v);
      break;
    case 'park':
      buildPark(k, v);
      break;
    case 'parkIn':
    case 'parkOut':
      buildParkEdge(k, kind === 'parkIn', v);
      break;
    case 'stationStart':
      buildStation(k, 'start', v);
      break;
    case 'station':
      buildStation(k, 'mid', v);
      break;
    case 'stationEnd':
      buildStation(k, 'end', v);
      break;
    case 'tunnelIn':
      buildTunnel(k, 'in', v);
      break;
    case 'tunnel':
      buildTunnel(k, 'mid', v);
      break;
    case 'tunnelOut':
      buildTunnel(k, 'out', v);
      break;
    case 'bridgeIn':
      buildBridge(k, 'in', v);
      break;
    case 'bridge':
      buildBridge(k, 'mid', v);
      break;
    case 'bridgeOut':
      buildBridge(k, 'out', v);
      break;
  }
  subsoil(k, kind);
  return k;
}

export function buildParts(key: string): PackedParts {
  const k = buildKit(key);
  const out: PackedParts = {};
  for (const n of PART_NAMES) if (k[n].ni) out[n] = k[n].pack(-1);
  return out;
}

export function buffersOf(p: PackedParts): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const x of Object.values(p)) for (const a of [x.pos, x.nrm, x.uv, x.tint, x.mat, x.idx]) out.push(a.buffer as ArrayBuffer);
  return out;
}

export type { ChunkInfo };
