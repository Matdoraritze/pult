// Baut einen Weltabschnitt als reine Zahlenfelder – läuft im Worker, notfalls auch auf der Seite.
import { buildBridge } from './bridge';
import { buildCity, cityBase } from './city';
import { buildPfad, buildPfadEdge, pfadBase } from './dschungel';
import { buildGarten, buildGartenEdge, gartenBase } from './garten';
import { buildHoehle } from './hoehle';
import { Kit } from './kit';
import { PART_NAMES, baseOf, type BaseKind, type PackedParts } from './names';
import { buildPark, buildParkEdge, parkBase } from './park';
import type { ChunkKind } from './sequence';
import { buildSchlucht, buildSchluchtEdge, schluchtBase } from './schlucht';
import { buildStation } from './station';
import { L } from './street';
import { buildHof, hofBase } from './tempel';
import { buildTunnel } from './tunnel';
import { buildTempelviertel, buildViertel } from './viertel';

/** Unter diesen Abschnitten liegt Wasser */
const OPEN_BELOW = new Set<ChunkKind | BaseKind>(['bridge', 'schlucht', 'baseSchlucht', 'baseGarten']);

/**
 * Unterboden: dunkle Erde unter Gleis und Gehweg. Durch haarfeine Fugen zwischen den Bauteilen blitzte sonst der helle
 * Horizont. Zuletzt gebaut – die Grafikkarte verwirft ihn fast überall sofort, weil schon etwas davor liegt.
 */
function subsoil(k: Kit, kind: ChunkKind | BaseKind) {
  if (OPEN_BELOW.has(kind) || baseOf(kind as ChunkKind)) return;
  const w = kind === 'basePark' || kind === 'baseHof' || kind === 'basePfad' ? 8.7 : 14;
  const from = kind === 'bridgeOut' || kind === 'schluchtOut' ? 14.1 : -0.1;
  const to = kind === 'bridgeIn' || kind === 'schluchtIn' ? 9.9 : L + 0.1;
  k.g.use('erde', { tint: 0x5a5148 }).quad([-w, -0.2, -from], [w, -0.2, -from], [w, -0.2, -to], [-w, -0.2, -to], 0.6);
}

export function buildKit(key: string): Kit {
  const [kind, vs, lod] = key.split(':') as [ChunkKind | BaseKind, string, string];
  // Wissensstadt: Dort steht der Bauplan. Gärten und Bäume hängen nur an der Bauart, nicht an der Höhe der Häuser
  const town = kind === 'viertel' || kind === 'tempelviertel';
  const v = town ? [...vs.replace(/(\d)\d/g, '$1')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) : Number(vs);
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
    case 'baseHof':
      hofBase(k);
      break;
    case 'basePfad':
      pfadBase(k);
      break;
    case 'baseGarten':
      gartenBase(k);
      break;
    case 'baseSchlucht':
      schluchtBase(k);
      break;
    case 'hof':
      buildHof(k, v);
      break;
    case 'pfad':
      buildPfad(k, v);
      break;
    case 'pfadIn':
    case 'pfadOut':
      buildPfadEdge(k, kind === 'pfadIn');
      break;
    case 'schlucht':
      buildSchlucht(k, v);
      break;
    case 'schluchtIn':
    case 'schluchtOut':
      buildSchluchtEdge(k, kind === 'schluchtIn');
      break;
    case 'garten':
      buildGarten(k, v);
      break;
    case 'gartenIn':
    case 'gartenOut':
      buildGartenEdge(k, kind === 'gartenIn');
      break;
    case 'hoehleIn':
      buildHoehle(k, 'in', v);
      break;
    case 'hoehle':
      buildHoehle(k, 'mid', v);
      break;
    case 'hoehleOut':
      buildHoehle(k, 'out', v);
      break;
    case 'viertel':
      buildViertel(k, vs);
      break;
    case 'tempelviertel':
      buildTempelviertel(k, vs);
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
