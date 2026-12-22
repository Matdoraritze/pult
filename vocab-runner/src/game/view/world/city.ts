// Innenstadt: sechs Straßenabschnitte zu je 24 m. Die Häuserzeilen stehen in „Fassadenkoordinaten“ (siehe kit.ts),
// Möbel und Bäume in Abschnittskoordinaten (z = −t).
import { altbau, loft, modern, pavilion, wall, type AltbauOptions, type ShopStyle } from './facades';
import type { Kit } from './kit';
import { bush, crown, flowerBed, hedge, ivy, linden, tufts } from './nature';
import { FRONT, WALK_Y, adPillar, bench, bikeStand, bin, bollard, cafeSet, car, crossing, hydrant, lamp, lights, mailbox, manhole, pennants, planter, shelter, sidewalk, stall, streetBed, streetTree, trafficLight } from './street';

const SHOP = {
  baecker: { sign: 'baecker', frame: 0x6b3a22, awning: true, goods: 'tafel' },
  buch: { sign: 'buch', frame: 0x1f3d36, goods: 'buch' },
  cafe: { sign: 'cafe', frame: 0x7c2f22, kind: 'cafe', awning: true },
  blumen: { sign: 'blumen', frame: 0x2f5d3a, awning: true, goods: 'blumen' },
  eis: { sign: 'eis', frame: 0xe6b9bb, kind: 'cafe', awning: true, goods: 'tafel' },
  rad: { sign: 'rad', frame: 0x20304a },
  apotheke: { sign: 'apotheke', frame: 0xe9e3d6 },
  musik: { sign: 'musik', frame: 0x3b2a4a },
  markt: { sign: 'markt', frame: 0x3c5524, awning: true, goods: 'obst' },
  mode: { sign: 'mode', frame: 0x25272a },
  optik: { sign: 'optik', frame: 0x0f4c5c },
  papier: { sign: 'papier', frame: 0x2b3a55, awning: true },
} satisfies Record<string, ShopStyle>;

/** Grundlage jedes Stadtabschnitts – für alle Varianten gleich, wird nie gespiegelt (Laternen!). */
export function cityBase(k: Kit) {
  streetBed(k);
  sidewalk(k, -1);
  sidewalk(k, 1);
  lamp(k, -1, -6);
  lamp(k, 1, -18);
  manhole(k, 1.25, 0.001, -9.5);
  manhole(k, -3.62, 0.001, -20);
}

/** Haus oder Lücke: Breite in Metern, Bauplan */
type Row = readonly [number, (k: Kit, W: number) => void, 'lücke'?];

/** Häuserzeile auf einer Seite: Breiten in Metern in Laufrichtung, zusammen 24. */
function row(k: Kit, side: number, items: readonly Row[], edge = FRONT) {
  let t = 0;
  items.forEach(([w, fn], i) => {
    // freie Seitenwände: am Anfang und Ende der Zeile und neben Lücken
    const before = !items[i - 1] || items[i - 1][2] === 'lücke';
    const after = !items[i + 1] || items[i + 1][2] === 'lücke';
    k.open = side < 0 ? [before, after] : [after, before];
    k.facade(side, edge, t, t + w, WALK_Y);
    fn(k, w);
    k.pop();
    t += w;
  });
  k.open = [true, true];
}

const house = (o: AltbauOptions) => (k: Kit, W: number) => void altbau(k, W, o);

/** Zweite Reihe hinter Lücken und Plätzen: einfache Häuser mit Fenstern. */
function backRow(k: Kit, side: number, edge: number, t0: number, t1: number, tints: readonly number[], floors = 3) {
  k.simple(() => {
    const w = (t1 - t0) / tints.length;
    tints.forEach((tint, i) => {
      k.facade(side, edge, t0 + i * w, t0 + (i + 1) * w, WALK_Y);
      k.open = side < 0 ? [!i, i === tints.length - 1] : [i === tints.length - 1, !i];
      altbau(k, w, { floors: floors - (i % 2), tint, roof: i % 2 ? 'ziegel' : 'mansarde', shops: [] });
      k.pop();
    });
    k.open = [true, true];
  });
}

/** Freie Fläche zwischen Gehweg und zweiter Reihe. */
function plaza(k: Kit, side: number, t0: number, t1: number, depth: number, layer: 'pflaster' | 'platten' | 'kies' | 'gras' = 'pflaster', tint = 0xe2d8ca) {
  const a = side > 0 ? FRONT : -FRONT - depth;
  k.g.use(layer, { tint }).quad([a, WALK_Y + 0.002, -t0], [a + depth, WALK_Y + 0.002, -t0], [a + depth, WALK_Y + 0.002, -t1], [a, WALK_Y + 0.002, -t1], 0.95);
}

export function buildCity(k: Kit, v: number) {
  switch (v) {
    case 0:
      // Bäckerei und Buchladen links, Speicher und Wohnhaus rechts
      row(k, -1, [
        [13, house({ floors: 2, tint: 0xf0cf8e, shops: [SHOP.baecker, SHOP.buch], balconies: [[1, 2], [1, 4]], quoins: true, roof: 'ziegel', mural: 'wandCafe' })],
        [11, house({ floors: 3, tint: 0xdb9b7a, trim: 0xf7ecd9, shops: [SHOP.papier], oriel: 1, lintels: ['gesims', 'segment', 'keil'] })],
      ]);
      row(k, 1, [
        [11, (q, W) => void loft(q, W, { floors: 2, shops: [SHOP.rad, SHOP.mode, SHOP.optik], tank: true })],
        [13, house({ floors: 2, tint: 0xc9d3bd, shops: [SHOP.blumen, SHOP.apotheke], shutter: 0x4f7563, roof: 'ziegel', lintels: ['keil', 'keil'] })],
      ]);
      streetTree(k, -1, -13);
      streetTree(k, -1, -21.5);
      streetTree(k, 1, -4);
      streetTree(k, 1, -11.6);
      bench(k, -1, -5.4, WALK_Y, -17.2);
      bin(k, -5.3, WALK_Y, -15.6);
      bikeStand(k, 5.4, WALK_Y, -7);
      planter(k, 5.2, WALK_Y, -22.4, 0.4, 0xff8fa3);
      mailbox(k, -1, -5.3, WALK_Y, -9.4);
      lights(k, -1.2);
      break;
    case 1:
      // Wohnbau links, Café-Pavillon im Grünen rechts
      row(k, -1, [
        [13, (q, W) => void modern(q, W, { floors: 3, shops: [SHOP.mode, SHOP.optik] })],
        [11, house({ floors: 2, tint: 0xe7b59f, shops: [SHOP.musik], balconies: [[1, 1], [1, 3]], lintels: ['segment', 'gesims'] })],
      ]);
      plaza(k, 1, 0, 24, 9, 'kies', 0xe8dcc6);
      k.facade(1, FRONT + 2.6, 2, 11, WALK_Y);
      pavilion(k, 9, 'cafe');
      k.pop();
      backRow(k, 1, FRONT + 9.5, 0, 24, [0xe9d2a6, 0xcfd6cc, 0xe0b49a]);
      for (const [x, t, c] of [[8.4, 3.4, 0xd8482f], [8.7, 6.4, 0x2f7f86], [8.4, 9.4, 0xf0b43a]] as const) cafeSet(k, x, WALK_Y, -t, c);
      linden(k, 10.4, WALK_Y, -15.5, 8.2, 2.3);
      linden(k, 13.2, WALK_Y, -20.5, 9, 2.5);
      linden(k, 15.4, WALK_Y, -13.2, 8.4, 2.3);
      hedge(k, 8.3, WALK_Y, -13, -23.6, 0.6, 0.85);
      flowerBed(k, 10.6, WALK_Y, -19.6, 1.5, 2.1, [0xffc857, 0xff8fa3, 0xffffff]);
      tufts(k, 34, () => [k.r(9.2, 15), WALK_Y, -k.r(12.5, 23.5)]);
      streetTree(k, -1, -12.2);
      streetTree(k, -1, -20.4);
      bench(k, 1, 7.2, WALK_Y, -16);
      planter(k, -5.2, WALK_Y, -2, 0.42);
      planter(k, -5.2, WALK_Y, -9.6, 0.42, 0xffffff);
      bin(k, 7.3, WALK_Y, -14.4);
      pennants(k, -22.4, [1]);
      break;
    case 2:
      row(k, -1, [
        [14, (q, W) => void loft(q, W, { floors: 2, tint: 0xf4dccb, shops: [SHOP.markt, SHOP.rad], steel: 0x24423d })],
        [10, house({ floors: 3, tint: 0xf3e2bd, shops: [SHOP.eis], balconies: [[0, 2], [1, 2], [2, 2]], lintels: ['gesims', 'gesims', 'keil'] })],
      ]);
      row(k, 1, [
        [14, house({ floors: 2, tint: 0xa9bcc6, trim: 0xf4efe4, shops: [SHOP.cafe, SHOP.buch], oriel: 4, quoins: true, mural: 'wandBuch' })],
        [10, house({ floors: 2, tint: 0xefc27f, shops: [SHOP.apotheke], roof: 'ziegel', shutter: 0x6f4a34, lintels: ['flach', 'keil'] })],
      ]);
      streetTree(k, -1, -2.2);
      streetTree(k, -1, -13.4);
      streetTree(k, 1, -9.6);
      streetTree(k, 1, -22);
      for (const t of [2.2, 4.9]) cafeSet(k, 6.2, WALK_Y, -t, t < 3 ? 0x2f7f86 : 0xf0b43a);
      bikeStand(k, -5.3, WALK_Y, -8, 4);
      hydrant(k, -5, WALK_Y, -16);
      bench(k, 1, 5.4, WALK_Y, -13.6);
      bin(k, 5.3, WALK_Y, -12.1);
      crossing(k, 19.6);
      trafficLight(k, -1, -4.7, -17.7);
      planter(k, -5.3, WALK_Y, -21.8, 0.42, 0xe8587a);
      break;
    case 3:
      // Markt: Stände und große Linden links, Bürgerhäuser rechts
      plaza(k, -1, 0, 24, 9.5, 'pflaster', 0xe6dccd);
      backRow(k, -1, FRONT + 9.5, 0, 24, [0xf0d59c, 0xd99a78, 0xc6d0c2], 4);
      stall(k, -1, -9.2, -3.4);
      stall(k, -1, -9.2, -8.2);
      stall(k, -1, -9.2, -20.4);
      linden(k, -13.6, WALK_Y, -5.6, 9, 2.7);
      linden(k, -13.8, WALK_Y, -13.6, 9.6, 2.9);
      linden(k, -13.2, WALK_Y, -21, 8.8, 2.6);
      adPillar(k, -8.6, WALK_Y, -13);
      bench(k, -1, -10.6, WALK_Y, -15.8);
      row(k, 1, [
        [12, house({ floors: 3, tint: 0xe9a98c, shops: [SHOP.blumen], oriel: 3, balconies: [[1, 1]], lintels: ['giebel', 'segment', 'keil'], mural: 'wandHallo' })],
        [12, house({ floors: 2, tint: 0xf1e4c6, shops: [SHOP.musik], roof: 'ziegel', shutter: 0x3f6b74, quoins: true, lintels: ['gesims', 'keil'] })],
      ]);
      streetTree(k, 1, -5.8);
      streetTree(k, 1, -13.4);
      for (const t of [1.5, 10.8, 16.8, 23]) bollard(k, -4.6, WALK_Y, -t);
      planter(k, 5.2, WALK_Y, -22.6, 0.42, 0xffc857);
      bin(k, -7.6, WALK_Y, -17.8);
      pennants(k, -11.8, [-1]);
      break;
    case 4:
      // Hotel links, rechts Lücke mit bemalter Brandwand, Bäumen und parkendem Wagen
      row(k, -1, [
        [16, house({ floors: 3, tint: 0xefdcb8, trim: 0xfaf4e6, shops: [{ sign: 'hotel', frame: 0x5b1f2a, awning: true }, SHOP.papier], balconies: [[0, 3], [1, 3], [1, 1], [1, 5]], lintels: ['segment', 'giebel', 'keil'], quoins: true })],
        [8, house({ floors: 2, tint: 0xb9c8a8, shops: [SHOP.optik], roof: 'ziegel', lintels: ['keil', 'keil'] })],
      ]);
      row(k, 1, [
        [8, house({ floors: 2, tint: 0xd48a63, shops: [SHOP.baecker], lintels: ['gesims', 'keil'] })],
        [7, () => gap(k), 'lücke'],
        [9, house({ floors: 3, tint: 0xf3e6cb, shops: [SHOP.mode], balconies: [[1, 1], [2, 2]], lintels: ['segment', 'gesims', 'keil'], mural: 'wandHallo' })],
      ]);
      streetTree(k, -1, -11.8);
      streetTree(k, -1, -22);
      streetTree(k, 1, -3.4);
      shelter(k, 1, 5.7, -20.6, 'st1');
      planter(k, -5.2, WALK_Y, -1.6, 0.44, 0xffffff);
      planter(k, -5.2, WALK_Y, -4.2, 0.44, 0xffffff);
      for (const t of [8.6, 11.4, 14.2]) bollard(k, 4.65, WALK_Y, -t);
      lights(k, -5.2);
      break;
    default:
      // Lichtspielhaus rechts, Wohnbau und Altbau links
      row(k, -1, [
        [11, house({ floors: 3, tint: 0xcfa7a0, trim: 0xf8efe2, shops: [SHOP.buch], oriel: 3, lintels: ['gesims', 'segment', 'keil'], mural: 'wandBuch' })],
        [13, (q, W) => void modern(q, W, { floors: 2, tint: 0xf2e9da, wood: 0xa9713f, shops: [SHOP.cafe, SHOP.papier] })],
      ]);
      row(k, 1, [
        [14, (q, W) => cinema(q, W)],
        [10, house({ floors: 3, tint: 0xf0cd86, shops: [SHOP.markt], balconies: [[1, 1], [1, 3]], lintels: ['giebel', 'gesims', 'keil'] })],
      ]);
      streetTree(k, -1, -2.4);
      streetTree(k, -1, -10.6);
      streetTree(k, 1, -14.4);
      for (const t of [14.6, 17.6]) cafeSet(k, -6.1, WALK_Y, -t, 0xb8382f);
      adPillar(k, 5.6, WALK_Y, -2.4);
      bikeStand(k, 5.4, WALK_Y, -20.4);
      crossing(k, 12.4);
      trafficLight(k, 1, 4.7, -10.6);
      planter(k, -5.2, WALK_Y, -21.8, 0.42, 0xff7a59);
      break;
  }
}

/** Baulücke (7 m breit, in Fassadenkoordinaten): Einfahrt mit Mauer, Efeu, Baum und geparktem Wagen. */
function gap(k: Kit) {
  const g = k.g;
  const W = 7;
  const D = 9;
  g.use('pflaster', { tint: 0xd8cdbf }).quad([0, 0.004, 0.4], [W, 0.004, 0.4], [W, 0.004, -D], [0, 0.004, -D], [0.8, 0.8, 0.6, 0.6]);
  k.at(0, 0, -D);
  g.use('ziegel', { tint: 0xf0ded2 });
  wall(k, 0, W, 0, 3.1);
  g.use('quader', { tint: 0xded3c2 }).box(-0.05, 3.1, -0.3, W + 0.05, 3.25, 0.1, 'b');
  k.pop();
  ivy(k, 0.3, W - 0.3, 0.2, 3.3, -D + 0.02, 1);
  k.simple(() => {
    k.at(-4, 0, -D - 5);
    altbau(k, 15, { floors: 3, tint: 0xd9c8b4, shops: [], roof: 'ziegel' });
    k.pop();
  });
  linden(k, 1.5, 0, -6.4, 7.6, 2);
  crown(k, 1.5, 0.5, -6.6, 0.9, 0.6, 0.9, 0xf2f7d6, 8, 0.1);
  bush(k, 0.8, 0, -4, 0.6, 0.9, undefined, 0xff8fa3);
  car(k, 4.8, 0, -3.9, 0);
  // Mauerpfeiler mit Kugeln
  for (const x of [0.3, W - 0.3]) {
    g.use('quader', { tint: 0xe6dccb }).bevel(x - 0.24, 0, -0.5, x + 0.24, 1.5, -0.02, 0.03, 'b', 0.6);
    g.bevel(x - 0.3, 1.5, -0.56, x + 0.3, 1.62, 0.04, 0.02).lathe(x, 1.62, -0.26, [[0.09, 0], [0.2, 0.1], [0.23, 0.24], [0.16, 0.4], [0.001, 0.46]], 12, { smooth: 90 });
  }
}

/** Lichtspielhaus: Vordach mit Glühlampen, senkrechter Schriftzug, Schaukästen. */
function cinema(k: Kit, W: number) {
  const g = k.g;
  altbau(k, W, { floors: 2, tint: 0xf4e2c2, trim: 0xfaf3e4, shops: [], roof: 'flach', lintels: ['segment', 'gesims'], quoins: true });
  const m = W / 2;
  // Vordach
  g.use('lack', { tint: 0xa3231d, gloss: 0.5 }).bevel(m - 3.4, 3.15, 0, m + 3.4, 3.95, 1.7, 0.05, 'k', 0.8);
  g.use('metall', { metal: 1, tint: 0xe8c27a, gloss: 0.4 });
  for (const y of [3.13, 3.9]) g.bevel(m - 3.46, y, 0, m + 3.46, y + 0.07, 1.76, 0.02, 'k');
  k.board('kino', m - 2.7, 3.24, 1.712, 5.4, 0.62, 0.9);
  g.use('glatt', { tint: 0xffe0a8, emit: 0.62 });
  // in der Ferne sind die Glühlampen nur noch Lichtpunkte
  const n = 19;
  for (let i = 0; i < n; i++) {
    const x = m - 3.3 + (6.6 * i) / (n - 1);
    if (k.far) g.block(x, 3.065, 1.68, 0.075, 0.07, 0.075, 'tk');
    else g.lathe(x, 3.06, 1.68, [[0.001, 0], [0.045, 0.04], [0.02, 0.08]], 6, { smooth: 90 });
  }
  if (!k.far) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) g.lathe(m - 2.75 + i * 1.1, 3.08, 0.35 + j * 0.45, [[0.001, 0], [0.05, 0.03], [0.02, 0.07]], 6, { smooth: 90 });
  // senkrechtes Leuchtschild quer zur Fassade
  g.use('lack', { tint: 0x1f3440, gloss: 0.5 }).bevel(m - 3.9, 4.6, 0.12, m - 3.62, 9.4, 1.0, 0.04);
  g.use('glatt', { tint: 0xffd694, emit: 0.55 });
  for (let i = 0; i < 14; i++) {
    const y = 4.75 + (i * 4.5) / 13;
    if (k.far) g.block(m - 3.76, y - 0.033, 1.02, 0.072, 0.066, 0.072, 'k');
    else g.lathe(m - 3.76, y, 1.02, [[0.001, -0.04], [0.045, 0], [0.001, 0.04]], 6, { smooth: 90 });
  }
  // Schaukästen
  (['p1', 'p4', 'p6', 'p2'] as const).forEach((p, i) => {
    const x = m + (i - 1.5) * 1.5 + (i < 2 ? -0.95 : 0.95) - 0.42;
    g.use('metall', { metal: 1, tint: 0xe2b867, gloss: 0.3 }).box(x - 0.05, 0.85, 0, x + 0.89, 2.2, 0.08, 'k');
    k.board(p, x, 0.9, 0.085, 0.84, 1.2, 0.35);
  });
}
