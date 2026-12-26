// Wissensstadt: freistehende Häuser in Gärten, eins je gelerntem Thema. Fach = Bauart, Sicherheit = Stockwerke.
// In der Tempelstadt sind es Stufentempel, je Stockwerk eine Stufe. Die Namen auf den Schildern malt die Seite selbst
// (siehe schilder.ts), hier entstehen nur Rahmen und Pfosten.
import { mat4 } from '../mesh';
import { PLATE, PLOT_AT, PLOT_W, readPlan, type Plot } from './bauplan';
import { altbau, loft, modern, type AltbauOptions } from './facades';
import { part, type Kit } from './kit';
import { bush, flowerBed, hedge, linden, tufts } from './nature';
import { fern, ground, orchid, palm, pyramid, thicket } from './ruinen';
import { FRONT, L, WALK_Y, bench, bin, planter } from './street';

const W = PLOT_W;
/** Tiefe von Haus und Garten hinter der Gehwegkante */
const DEPTH = 8.6;
const GARDEN = 13;
/** Zufahrt zwischen den Häusern: von, bis (m im Abschnitt) */
const GAPS = [
  [0, 2.5],
  [9.5, 14.5],
  [21.5, 24],
] as const;

/** Ab diesem Obergeschoss bekommen die Häuser schlichte Fenster, sonst sprengen vier hohe das Budget eines Abschnitts */
const FINE = 3;

type Build = (k: Kit, floors: number, look: number) => void;
const old = (o: (look: number) => Omit<AltbauOptions, 'floors' | 'depth' | 'shops'>): Build => (k, floors, look) => void altbau(k, W, { floors, depth: DEPTH, shops: [], fine: FINE, ...o(look) });

/** Bauarten in der Reihenfolge der Fächer: Vokabeln, Geschichte, Mathematik, Chemie, Biologie, Geografie */
const HOUSES: readonly Build[] = [
  old((v) => ({ tint: [0xb7cbe4, 0xc9d9ec, 0xa9c0dc, 0xbfd3df][v], roof: 'mansarde', roofTint: 0x5b7690, lintels: v % 2 ? ['segment', 'gesims', 'keil'] : ['gesims', 'segment', 'keil'], frame: 0x24466e })),
  old((v) => ({ tint: [0xe2ad8d, 0xd99a78, 0xe8bd9c, 0xdca588][v], roof: 'ziegel', sash: 'sprossen', lintels: v % 2 ? ['giebel', 'keil', 'keil'] : ['giebel', 'gesims', 'keil'], frame: 0x6b2f1c })),
  (k, floors, v) => void modern(k, W, { floors, depth: DEPTH, tint: [0xe6e0f2, 0xf0ebf7, 0xdcd6ee, 0xe9e6f0][v], wood: [0x9a83c4, 0xc58d5a, 0x8f7cc0, 0xb98a63][v], shops: [{ sign: 'buch', frame: 0x4b4390 }] }),
  (k, floors, v) => void loft(k, W, { floors, depth: DEPTH, fine: FINE, tint: [0xffffff, 0xf4dccb, 0xe9d5cc, 0xfbe9da][v], steel: 0x0c5f5a, shops: [{ sign: 'papier', frame: 0x0c5f5a }], tank: v === 1 }),
  old((v) => ({ tint: [0xcdddb6, 0xdbe5c4, 0xc2d4ac, 0xd4dfc4][v], roof: 'ziegel', shutter: [0x3f7a4c, 0x2f6b4a, 0x4f7f48, 0x3b6f55][v], lintels: ['keil', 'keil', 'keil'], frame: 0x2f5d3a })),
  old((v) => ({ tint: [0xf2cd84, 0xf0c274, 0xf5d79a, 0xecc68a][v], roof: 'mansarde', roofTint: 0x7d6a58, lintels: v % 2 ? ['segment', 'segment', 'keil'] : ['gesims', 'keil', 'keil'], frame: 0x7a4a16 })),
];

/** Rahmen des Namensschilds: Pfosten an der Bordsteinkante und vor der Hauswand, dazwischen die Tafel */
function plate(k: Kit, i: number, wood: boolean) {
  const g = k.g;
  const { side, t } = PLOT_AT[i];
  const z = -(t + PLATE.t);
  const y0 = PLATE.y;
  const y1 = y0 + PLATE.h;
  const a = side < 0 ? -PLATE.x - PLATE.w : PLATE.x;
  const b = a + PLATE.w;
  g.use(wood ? 'holz' : 'lack', wood ? { tint: 0x8a6242 } : { tint: 0x2f3a38, gloss: 0.42 });
  for (const x of [a - 0.09, b + 0.09]) {
    if (wood) g.box(x - 0.08, WALK_Y, z - 0.08, x + 0.08, y1 + 0.24, z + 0.08, 'b', 0.6);
    else g.lathe(x, WALK_Y, z, k.far ? [[0.1, 0], [0.05, 0.2], [0.05, y1 - WALK_Y + 0.1], [0.001, y1 - WALK_Y + 0.24]] : [[0.12, 0], [0.12, 0.08], [0.07, 0.16], [0.05, 0.5], [0.05, y1 - WALK_Y + 0.08], [0.085, y1 - WALK_Y + 0.14], [0.07, y1 - WALK_Y + 0.22], [0.001, y1 - WALK_Y + 0.27]], 10, { aoLow: 0.5 });
  }
  g.box(a - 0.05, y0 - 0.05, z - 0.03, b + 0.05, y1 + 0.05, z + 0.03);
}

/** Freies Grundstück: abgesteckt mit Pflöcken und Schnur, dahinter Wiese */
const vacant = part((k: Kit, wood: boolean) => {
  const g = k.g;
  const at = [
    [0.4, -0.7],
    [W - 0.4, -0.7],
    [W - 0.4, -DEPTH + 0.6],
    [0.4, -DEPTH + 0.6],
  ] as const;
  g.use('holz', { tint: 0xc79a63 });
  for (const [x, z] of at) g.box(x - 0.05, 0, z - 0.05, x + 0.05, 0.85, z + 0.05, 'b', 0.6);
  g.use('glatt', { tint: wood ? 0xe9dcc0 : 0xd8482f });
  at.forEach(([x, z], i) => {
    const [u, w] = at[(i + 1) % 4];
    g.rod([x, 0.72, z], [u, 0.72, w], 0.018, 4, 0.018);
  });
  if (!wood) flowerBed(k, W / 2, 0.01, -3.4, 1.5, 0.9, [0xffc857, 0xffffff, 0xff8fa3]);
});

/** Garten zwischen den Häusern: Hecke an der Straße, dahinter ein Baum */
function garden(k: Kit, side: number, a: number, b: number) {
  hedge(k, side * (FRONT + 0.45), WALK_Y, -a - 0.1, -b + 0.1, 0.5, 0.95);
  if (b - a < 4) return;
  const mid = (a + b) / 2;
  linden(k, side * (FRONT + 5.4), WALK_Y, -mid - k.r(-0.4, 0.4), k.r(7, 8.2), 1.9);
  bush(k, side * (FRONT + 1.9), WALK_Y, -mid + 1.2, 0.62, 0.9, undefined, k.pick([0xff8fa3, 0xffc857, 0xffffff]));
}

const each = (plan: string, fn: (p: Plot | null, i: number) => void) => readPlan(plan).forEach(fn);

/** Straßenabschnitt mit vier Grundstücken */
export function buildViertel(k: Kit, plan: string) {
  for (const s of [-1, 1]) {
    const x = s > 0 ? FRONT : -FRONT - GARDEN;
    k.g.use('gras', { tint: 0xe4efc6 }).quad([x, WALK_Y - 0.004, 0], [x + GARDEN, WALK_Y - 0.004, 0], [x + GARDEN, WALK_Y - 0.004, -L], [x, WALK_Y - 0.004, -L], 0.95);
    for (const [a, b] of GAPS) k.own(() => garden(k, s, a, b));
    k.own(() => tufts(k, 16, () => [s * (FRONT + k.r(1.2, 10)), WALK_Y, -k.r(10, 14)]));
    // Abschluss nach hinten
    k.simple(() => hedge(k, s * (FRONT + GARDEN - 0.6), WALK_Y, -0.05, -L + 0.05, 0.9, 1.9));
    bench(k, s, s * 7.2, WALK_Y, s < 0 ? -11.2 : -12.6);
    planter(k, s * 5.3, WALK_Y, s < 0 ? -13.2 : -10.4, 0.42, s < 0 ? 0xffc857 : 0xe8587a);
  }
  bin(k, 7.3, WALK_Y, -10.9);
  each(plan, (p, i) => {
    const { side, t } = PLOT_AT[i];
    k.facade(side, FRONT, t, t + W, WALK_Y);
    k.open = [true, true];
    if (p) HOUSES[p.style % HOUSES.length](k, p.floors - 1, p.look);
    else vacant(k, false);
    k.pop();
    if (p) plate(k, i, false);
  });
}

/** Abschnitt des Tempelhofs mit vier Stufentempeln */
export function buildTempelviertel(k: Kit, plan: string) {
  k.second = 'lindeA';
  for (const s of [-1, 1]) {
    ground(k, s, FRONT, FRONT + 22, 'gras', WALK_Y - 0.004, 0, L, 0xe2eac0);
    k.own(() => {
      palm(k, s * (FRONT + 6.4), WALK_Y, -12 + k.r(-0.5, 0.5), k.r(6.4, 7.8), 2.7);
      for (const t of [1, 11, 13, 23]) fern(k, s * (FRONT + k.r(0.9, 2.2)), WALK_Y, -t, 0.8, 0.5);
      orchid(k, s * (FRONT + 1.4), WALK_Y, -12, 0.5);
    });
    k.facade(s, FRONT, 0, L, WALK_Y);
    k.push(mat4.move(0, 0, -19));
    thicket(k, 0, L, 0, 9);
    k.pop();
    k.pop();
  }
  each(plan, (p, i) => {
    const { side, t } = PLOT_AT[i];
    k.facade(side, FRONT, t, t + W, WALK_Y);
    if (p) {
      const h = 1.55;
      // Die Treppe steht vor dem Tempel: je höher, desto weiter hinten
      k.push(mat4.move(0, 0, -(p.floors * h * 0.4 + 1.5)));
      pyramid(k, W / 2, 9.4, 9.4, p.floors, h, 2.4 / p.floors);
      k.pop();
    } else vacant(k, true);
    k.pop();
    if (p) plate(k, i, true);
  });
}
