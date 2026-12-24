// Wassergärten: Der Weg führt als Steg durch türkise Becken – Seerosen, Säulen im Wasser, Kaskaden, Pavillons.
import { mat4, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import { tufts } from './nature';
import { GOLD, JADE, PALE, STONE, boulder, brazier, broadleaf, causeway, column, garland, giant, idol, lilies, orchid, palm, skyfire, stairs, sunDisc, thicket, undergrowth, vines, waterfall } from './ruinen';
import { EDGE, L, WALK_Y } from './street';

export const POND_Y = -0.38;

/** Steg und Wasserspiegel – nie gespiegelt. */
export function gartenBase(k: Kit) {
  const g = k.g;
  causeway(k);
  for (const s of [-1, 1]) {
    const e = s * (EDGE + 0.62);
    // Uferkante mit Mosaikband
    g.use('tempelstein', { tint: STONE, scale: 0.6 });
    const side = (y0: number, y1: number, x: number, ao: readonly number[]) => (s > 0 ? g.quad([x, y0, 0], [x, y0, -L], [x, y1, -L], [x, y1, 0], ao) : g.quad([x, y0, -L], [x, y0, 0], [x, y1, 0], [x, y1, -L], ao));
    side(-0.9, WALK_Y - 0.02, e, [0.5, 0.5, 1, 1]);
    g.use('mosaik', { scale: 0.3, gloss: 0.3 });
    side(-0.2, 0.1, e + s * 0.012, [0.9, 0.9, 1, 1]);
    // flacher Beckengrund am Rand schimmert durch: helle Stufe unter Wasser
  }
  k.water.raw(0, 0, 0, 0, 0x37c4b4);
  for (const [a, b] of [[-90, -30], [-30, -4.7], [4.7, 30], [30, 90]] as const) k.water.quad([a, POND_Y, 0], [b, POND_Y, 0], [b, POND_Y, -L], [a, POND_Y, -L]);
  for (const s of [-1, 1]) {
    // Sockel der Feuerschalen im Wasser
    const z = s < 0 ? -6 : -18;
    g.use('tempelstein', { tint: PALE, scale: 0.5 }).bevel(s * 4.72 - 0.6, -0.9, z - 0.6, s * 4.72 + 0.6, WALK_Y + 0.04, z + 0.6, 0.05, 'b', 0.5);
    skyfire(k, s, z, WALK_Y + 0.02);
  }
  lilies(k, 16, () => [(k.chance(0.5) ? 1 : -1) * k.r(5.6, 13), POND_Y, -k.r(0.6, 23.4)]);
}

const pt = (s: number, x: number, t: number, y = POND_Y): P3 => [s * x, y, -t];

/** Insel mit Palmen. */
const insel = part((k: Kit, x: number, t: number, r: number, palms: number = 2) => {
  const n = k.far ? 9 : 14;
  k.g.use('gras', { tint: 0xe2eac0 }).grid(n, 3, (u, v) => {
    const a = u * Math.PI * 2;
    const q = r * (1 - v * 0.98) * (1 + 0.12 * Math.sin(a * 3 + x));
    return [x + Math.cos(a) * q, POND_Y - 0.25 + 0.75 * Math.sin((v * Math.PI) / 2), -t - Math.sin(a) * q];
  });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + k.r(0, 0.4);
    boulder(k, x + Math.cos(a) * r * 0.95, POND_Y, -t - Math.sin(a) * r * 0.95, k.r(0.3, 0.6), k.r(0.25, 0.45), k.r(0.3, 0.5));
  }
  for (let i = 0; i < palms; i++) palm(k, x + k.r(-0.4, 0.4) * r, POND_Y + 0.35, -t + k.r(-0.4, 0.4) * r, k.r(5.6, 7.8), 2.8);
  undergrowth(k, 5, () => [x + k.r(-0.5, 0.5) * r, POND_Y + 0.4, -t + k.r(-0.5, 0.5) * r], 0.95);
});

/** Kaskadenmauer hinter dem Becken (Fassadenkoordinaten, Front bei z = 0). */
const kaskadenmauer = part((k: Kit, h: number, falls: readonly (readonly [number, number])[]) => {
  const g = k.g;
  g.use('tempelstein', { tint: STONE }).quad([0, -0.9, 0], [24, -0.9, 0], [24, h, 0], [0, h, 0], [0.6, 0.6, 1, 1]);
  g.use('tempelstein', { tint: PALE, scale: 0.6 });
  let x = 0;
  for (const [a, b] of [...falls, [24, 24] as const]) {
    if (a - x > 0.2) g.bevel(x, h, -0.7, a, h + 0.3, 0.2, 0.05, 'b' + (x ? '' : 'l') + (a < 24 ? '' : 'r'));
    x = b;
  }
  g.use('relief', { tint: PALE, scale: 0.8 });
  x = 0;
  for (const [a, b] of [...falls, [24, 24] as const]) {
    if (a - x > 2) g.quad([x + 0.5, h * 0.25, 0.03], [a - 0.5, h * 0.25, 0.03], [a - 0.5, h * 0.25 + 1.6, 0.03], [x + 0.5, h * 0.25 + 1.6, 0.03]);
    x = b;
  }
  g.use('gras', { tint: 0xe2eac0 }).quad([0, h + 0.02, -0.7], [24, h + 0.02, -0.7], [24, h + 0.4, -16], [0, h + 0.4, -16]);
  for (const [a, b] of falls) waterfall(k, a, b, -0.4, h + 0.06, 0.0, 0.7);
  vines(k, 0.5, 23.5, h + 0.1, 0.22, h * 0.6, 0.45);
  undergrowth(k, 8, () => [k.r(0.5, 23.5), h, k.r(-3, -0.9)], 1.1);
  k.push(mat4.move(0, h, -6));
  thicket(k, 0, 24, 0, 9);
  k.pop();
});

/** Pavillon auf Stelzen im Wasser. */
const pavillon = part((k: Kit, x: number, t: number) => {
  const g = k.g;
  k.at(x, 0, -t);
  g.use('tempelstein', { tint: PALE, scale: 0.7 }).bevel(-3, POND_Y - 0.4, -3, 3, 0.3, 3, 0.07, 'b', 0.5).bevel(-2.6, 0.3, -2.6, 2.6, 0.6, 2.6, 0.06, 'b', 0.8);
  for (const a of [-2, 2]) for (const b of [-2, 2]) column(k, a, 0.6, b, 3.8, 0.34);
  g.use('tempelstein', { tint: PALE });
  for (let i = 0; i < 4; i++) g.bevel(-2.9 + i * 0.7, 4.4 + i * 0.55, -2.9 + i * 0.7, 2.9 - i * 0.7, 4.95 + i * 0.55, 2.9 - i * 0.7, 0.06, i ? 'b' : '', 0.8);
  g.use('metall', GOLD).lathe(0, 6.55, 0, [[0.32, 0], [0.4, 0.16], [0.2, 0.42], [0.08, 0.5], [0.001, 1.0]], 10, { smooth: 50 });
  // Lotusbrunnen in der Mitte
  g.use('mosaik', { scale: 0.4, gloss: 0.3 }).lathe(0, 0.6, 0, [[0.9, 0], [0.9, 0.5], [0.78, 0.5], [0.74, 0.3], [0.001, 0.28]], 14);
  g.use('glatt', { tint: JADE, gloss: 0.5 }).lathe(0, 0.8, 0, [[0.16, 0], [0.1, 0.4], [0.34, 0.74], [0.3, 0.78], [0.001, 0.66]], 10, { smooth: 40 });
  k.puff('gischt', 0, 1.4, 0, 1.0, 0.9);
  vines(k, -2.8, 2.8, 4.5, 2.92, 1.3, 0.8);
  k.pop();
});

/** Säulenreihe im Wasser mit Girlanden. */
const wassersaeulen = part((k: Kit, s: number, x: number) => {
  const h = 5.2;
  for (let i = 0; i < 5; i++) {
    const t = 2.4 + i * 4.8;
    k.g.use('tempelstein', { tint: STONE, scale: 0.6 }).bevel(s * x - 0.75, POND_Y - 0.5, -t - 0.75, s * x + 0.75, 0.06, -t + 0.75, 0.05, 'b', 0.5);
    column(k, s * x, 0.06, -t, i === 3 ? 2.4 : h, 0.42, i === 3);
    if (i < 2) garland(k, [s * x, h - 0.1, -t - 0.5], [s * x, h - 0.1, -t - 4.3], 0.8, 1.2);
  }
  k.g.use('tempelstein', { tint: PALE, scale: 0.7 }).bevel(s * x - 0.6, 0.06 + h, -12.8, s * x + 0.6, 0.62 + h, -1.6, 0.06, '', 0.8);
});

export function buildGarten(k: Kit, v: number) {
  k.second = 'lindeA';
  const back = (s: number, edge: number, h: number, falls: readonly (readonly [number, number])[]) => {
    k.facade(s, edge, 0, L, 0);
    kaskadenmauer(k, h, falls);
    k.pop();
  };
  switch (v) {
    case 0:
      wassersaeulen(k, -1, 8.4);
      wassersaeulen(k, 1, 8.4);
      back(-1, 19, 4.6, [[4, 8], [16, 20]]);
      back(1, 19, 4.6, [[9, 15]]);
      insel(k, -13.6, 18, 2, 1);
      insel(k, 13.4, 5, 2.2, 2);
      break;
    case 1:
      pavillon(k, -11, 13);
      back(-1, 21, 5.4, [[2, 5.5], [18.5, 22]]);
      back(1, 15, 3.6, [[3, 6.5], [10, 14], [17.5, 21]]);
      insel(k, 9.6, 12, 2.2, 2);
      // Trittsteine zum Pavillon
      for (let i = 0; i < 4; i++) k.g.use('tempelstein', { tint: PALE, scale: 0.5 }).lathe(-5.7 - i * 0.95, POND_Y - 0.2, -13 + (i % 2) * 0.25, [[0.44, 0], [0.42, 0.3], [0.001, 0.31]], 10, { smooth: 30 });
      break;
    case 2: {
      // Götterkopf, aus dessen Sockel Wasser strömt
      back(-1, 17, 5.2, [[1.5, 5], [19, 22.5]]);
      k.facade(-1, 13.5, 0, L, 0);
      k.g.use('tempelstein', { tint: STONE }).bevel(7.4, -0.9, -3.6, 16.6, 2.0, 0, 0.08, 'b', 0.55);
      k.g.use('relief', { tint: PALE, scale: 0.75 }).quad([7.8, 0.1, 0.03], [10.4, 0.1, 0.03], [10.4, 1.6, 0.03], [7.8, 1.6, 0.03]).quad([13.6, 0.1, 0.03], [16.2, 0.1, 0.03], [16.2, 1.6, 0.03], [13.6, 1.6, 0.03]);
      idol(k, 12, 1.9, -1.7, 4.6);
      waterfall(k, 10.8, 13.2, -0.4, 1.95, 0.0, 0.5);
      for (const x of [8.4, 15.6]) brazier(k, x, 2.0, -0.8, 1.1);
      k.pop();
      wassersaeulen(k, 1, 9);
      back(1, 20, 4.6, [[5, 9], [14, 19]]);
      insel(k, 14.6, 20, 2.1, 1);
      break;
    }
    default: {
      // Terrassen mit Treppe ins Wasser
      insel(k, -9.4, 5, 2.3, 2);
      insel(k, -10.6, 18.6, 2.6, 2);
      back(-1, 20, 5.0, [[8, 16]]);
      k.facade(1, 9.4, 0, L, 0);
      const g = k.g;
      stairs(k, 6, 18, -0.9, 2.0, -4.2, 0.4, 8);
      g.use('tempelstein', { tint: STONE }).box(0, -0.9, -4.4, 6, 2.0, 0.4, 'b', 0.6).box(18, -0.9, -4.4, 24, 2.0, 0.4, 'b', 0.6);
      g.use('tempelboden', { tint: 0xf4efd8 }).quad([0, 2.0, -4.2], [24, 2.0, -4.2], [24, 2.0, -12], [0, 2.0, -12]);
      for (const x of [1.4, 4.6, 19.4, 22.6]) column(k, x, 2.0, -0.9, 4.2, 0.36);
      g.use('tempelstein', { tint: PALE, scale: 0.7 }).bevel(0.6, 6.2, -1.5, 5.4, 6.75, -0.3, 0.05, '', 0.8).bevel(18.6, 6.2, -1.5, 23.4, 6.75, -0.3, 0.05, '', 0.8);
      sunDisc(k, 3, 7.4, -0.9, 0.6, 10);
      sunDisc(k, 21, 7.4, -0.9, 0.6, 10);
      vines(k, 0.8, 5.2, 6.3, -0.28, 1.8, 1);
      vines(k, 18.8, 23.2, 6.3, -0.28, 1.8, 1);
      for (const x of [7, 17]) brazier(k, x, 2.0, -5, 1.2);
      giant(k, 12, 2.0, -9.5, 14, 5.6);
      undergrowth(k, 8, () => [k.chance(0.5) ? k.r(1, 5) : k.r(19, 23), 2.0, k.r(-6, -2.4)], 1);
      k.push(mat4.move(0, 2, -14));
      thicket(k, 0, 24, 0, 9);
      k.pop();
      k.pop();
    }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) orchidPot(k, pt(s, 5.5, 3.2 + i * 8.4 + (s > 0 ? 3 : 0)));
}

/** Pflanzstein im flachen Wasser neben dem Steg. */
const orchidPot = part((k: Kit, [x, y, z]: P3) => {
  k.g.use('tempelstein', { tint: PALE, scale: 0.4 }).lathe(x, y - 0.3, z, [[0.36, 0], [0.32, 0.5], [0.4, 0.62], [0.36, 0.68], [0.28, 0.6], [0.001, 0.58]], 10, { smooth: 40 });
  if (k.chance(0.5)) orchid(k, x, y + 0.28, z, 0.7);
  else broadleaf(k, x, y + 0.24, z, 0.62);
});

/** Ufer am Anfang (into) bzw. Ende der Wassergärten: Freitreppe ins Wasser, Wachtürmchen. */
export function buildGartenEdge(k: Kit, into: boolean) {
  k.second = 'lindeA';
  const g = k.g;
  const t = into ? 8 : 16;
  const [l0, l1] = into ? [0, t] : [t, L];
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [EDGE + 0.6, 90] : [-90, -EDGE - 0.6];
    g.use('tempelboden', { tint: 0xe2e0d2 });
    const [c, d] = s > 0 ? [a, 14] : [-14, b];
    g.quad([c, WALK_Y - 0.01, -l0], [d, WALK_Y - 0.01, -l0], [d, WALK_Y - 0.01, -l1], [c, WALK_Y - 0.01, -l1]);
    g.use('gras', { tint: 0xe2eac0 });
    const [e, f] = s > 0 ? [14, b] : [a, -14];
    g.quad([e, WALK_Y - 0.02, -l0], [f, WALK_Y - 0.02, -l0], [f, WALK_Y - 0.02, -l1], [e, WALK_Y - 0.02, -l1]);
    // Uferstufen: drei Tritte zum Wasser
    g.use('tempelstein', { tint: PALE, scale: 0.6 });
    for (let i = 0; i < 3; i++) {
      const y1 = WALK_Y - 0.01 - i * 0.22;
      const z = into ? -t - i * 0.5 : -t + i * 0.5;
      const [z0, z1] = into ? [z - 0.5, z] : [z, z + 0.5];
      g.box(a, -0.9, z0, b, y1, z1, 'blr' + (into ? 'f' : 'k'), 0.6);
    }
    // Pfeiler am Ufer
    const px = s * 6.6;
    const pz = into ? -t + 1.2 : -t - 1.2;
    g.bevel(px - 0.9, WALK_Y - 0.1, pz - 0.9, px + 0.9, 1.0, pz + 0.9, 0.06, 'b', 0.55);
    g.use('relief', { tint: PALE, scale: 0.7 }).bevel(px - 0.7, 1.0, pz - 0.7, px + 0.7, 4.4, pz + 0.7, 0.05, 'b');
    g.use('tempelstein', { tint: STONE, scale: 0.6 }).bevel(px - 0.95, 4.4, pz - 0.95, px + 0.95, 4.9, pz + 0.95, 0.06, '', 0.75);
    brazier(k, px, 4.9, pz, 0.95, 1.1);
    palm(k, s * 10.6, WALK_Y, into ? -4 : -20, 7.4, 3);
    palm(k, s * 15.4, WALK_Y, into ? -5.5 : -18.4, 8.4, 3.1);
    insel(k, s * 11, into ? 17 : 7, 2.2, 2);
    k.facade(s, 19, into ? 12 : 0, into ? L : 12, 0);
    kaskadenHalf(k, s, into);
    k.pop();
  }
  undergrowth(k, 12, () => [(k.chance(0.5) ? 1 : -1) * k.r(8, 13.5), WALK_Y, -k.r(l0 + 0.8, l1 - 0.8)], 1);
  tufts(k, 10, () => [(k.chance(0.5) ? 1 : -1) * k.r(4.9, 5.3), WALK_Y, -k.r(l0 + 0.4, l1 - 0.4)], [0.16, 0.28]);
  if (!into) {
    k.push(mat4.move(0, WALK_Y - 0.2, -L - 0.5));
    thicket(k, 17, 41, 0, 9);
    thicket(k, -41, -17, 0, 9);
    k.pop();
  }
}

/** Mauerstück mit einem Fall am Übergang (12 m). */
const kaskadenHalf = part((k: Kit, s: number, into: boolean) => {
  const g = k.g;
  const h = 4.6;
  g.use('tempelstein', { tint: STONE }).box(0, -0.9, -6, 12, h, 0, 'b', 0.6);
  g.use('tempelstein', { tint: PALE, scale: 0.6 }).bevel(0, h, -0.7, 4, h + 0.3, 0.2, 0.05, 'b').bevel(8, h, -0.7, 12, h + 0.3, 0.2, 0.05, 'b');
  waterfall(k, 4, 8, -0.4, h + 0.06, 0, 0.7);
  undergrowth(k, 5, () => [k.r(0.6, 11.4), h, k.r(-3, -0.9)], 1.1);
  vines(k, 0.4, 3.8, h + 0.1, 0.22, 2.6, 0.8);
  k.push(mat4.move(0, h, -4.5));
  thicket(k, 0, 12, 0, s > 0 === into ? 8 : 9.5);
  k.pop();
});
