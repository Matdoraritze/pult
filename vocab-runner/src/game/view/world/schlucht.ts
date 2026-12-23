// Schlucht: ein steinerner Viadukt über dem reißenden Fluss, links und rechts Felswände mit Wasserfällen.
import { mat4, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import { GOLD, MOSSY, PALE, STONE, boulder, brazier, causeway, cliff, column, fern, palm, pyramid, skyfire, stela, thicket, undergrowth, verge, vines, waterfall, wobble } from './ruinen';
import { EDGE, L, WALK_Y } from './street';

export const RIVER_Y = -13;
const WALL = 25;

function river(k: Kit, t0: number, t1: number) {
  k.water.raw(0, 0, 0, 0, 0x2c9c94);
  for (const [a, b] of [[-90, -30], [-30, 30], [30, 90]] as const) k.water.quad([a, RIVER_Y, -t0], [b, RIVER_Y, -t0], [b, RIVER_Y, -t1], [a, RIVER_Y, -t1]);
}

/** Fahrbahn des Viadukts mit Brüstung – auch in der Mitte der Schlucht nie gespiegelt (Feuerschalen). */
function deck(k: Kit, t0: number, t1: number) {
  const g = k.g;
  causeway(k, t0, t1, false);
  for (const s of [-1, 1]) {
    const lo = (a: number, b: number) => [Math.min(s * a, s * b), Math.max(s * a, s * b)] as const;
    let [a, b] = lo(EDGE, 5.25);
    g.use('tempelstein', { tint: STONE, scale: 0.7 });
    // Kante, Gesims und Unterseite
    g.box(a, -1.9, -t1, b, WALK_Y, -t0, 'bkf', 0.7);
    [a, b] = lo(5.25, 5.5);
    g.box(a, -0.5, -t1, b, WALK_Y + 0.02, -t0, 'kf' + (s > 0 ? 'l' : 'r'), 0.8);
    // Brüstung: Pfosten mit Reliefplatten dazwischen
    for (let t = t0; t < t1 - 0.01; t += 3) {
      [a, b] = lo(4.82, 5.3);
      if (Math.abs(((t % 24) + 24) % 24 - (s < 0 ? 6 : 18)) > 0.1) g.use('tempelstein', { tint: PALE, scale: 0.5 }).bevel(a, WALK_Y, -t - 0.26, b, 1.35, -t + 0.26, 0.04, 'b', 0.6);
      [a, b] = lo(4.92, 5.18);
      g.use('relief', { tint: PALE, scale: 0.36 }).box(a, WALK_Y, -t - 2.74, b, 0.98, -t - 0.26, 'b', 0.7);
      [a, b] = lo(4.86, 5.24);
      g.use('tempelstein', { tint: PALE, scale: 0.5 }).box(a, 0.98, -t - 2.74, b, 1.1, -t - 0.26);
    }
  }
  g.use('tempelstein', { tint: 0x8c8a78 }).quad([-5.25, -1.9, -t1], [5.25, -1.9, -t1], [5.25, -1.9, -t0], [-5.25, -1.9, -t0], 0.4);
}

function pier(k: Kit, t: number) {
  const g = k.g;
  g.use('tempelstein', { tint: MOSSY });
  g.bevel(-5.6, RIVER_Y - 0.6, -t - 2, 5.6, -5.4, -t + 2, 0.1, 'b', 0.5).bevel(-5.0, -5.4, -t - 1.5, 5.0, -1.9, -t + 1.5, 0.1, 'bt', 0.7);
  for (const s of [-1, 1]) g.bevel(Math.min(s * 5.0, s * 6.4), RIVER_Y - 0.6, -t - 1.1, Math.max(s * 5.0, s * 6.4), -7.4, -t + 1.1, 0.12, 'b', 0.5);
  // Bogenansätze
  for (const q of [-1, 1]) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const p = (j: number): [number, number] => {
        const a = (j / n) * (Math.PI / 2);
        return [1.5 + (1 - Math.cos(a)) * 5.2, -5.4 + Math.sin(a) * 3.5];
      };
      const [d0, y0] = p(i);
      const [d1, y1] = p(i + 1);
      if (q > 0) g.quad([-5, y0, -t + d0], [5, y0, -t + d0], [5, y1, -t + d1], [-5, y1, -t + d1], 0.6);
      else g.quad([5, y0, -t - d0], [-5, y0, -t - d0], [-5, y1, -t - d1], [5, y1, -t - d1], 0.6);
      for (const s of [-1, 1]) {
        const pts: P3[] = [[s * 5, y0, -t + q * d0], [s * 5, y1, -t + q * d1], [s * 5, -1.9, -t + q * d1], [s * 5, -1.9, -t + q * d0]];
        g.quad(...((s * q > 0 ? pts : [pts[1], pts[0], pts[3], pts[2]]) as [P3, P3, P3, P3]), 0.8);
      }
    }
  }
}

export function schluchtBase(k: Kit) {
  deck(k, 0, L);
  pier(k, 12);
  river(k, 0, L);
  skyfire(k, -1, -6);
  skyfire(k, 1, -18);
}

/** Felswand entlang der Strecke: zwei Staffeln mit bewachsenen Absätzen. */
const wand = part((k: Kit, side: number, falls: readonly [number, number] | null, seed: number) => {
  k.facade(side, WALL, 0, L, 0);
  const g = k.g;
  cliff(k, 0, 24, RIVER_Y - 0.8, -2, 0, seed, 1.5, 2.2);
  g.use('gras', { tint: 0xdfe8bc }).quad([0, -2, -1.6], [24, -2, -1.6], [24, -1.6, -6.4], [0, -1.6, -6.4]);
  cliff(k, 0, 24, -2, 9.4, -5.4, seed + 3, 1.7, 3);
  g.use('gras', { tint: 0xdfe8bc }).quad([0, 9.4, -7.8], [24, 9.4, -7.8], [24, 10.6, -24], [0, 10.6, -24]);
  if (falls) {
    waterfall(k, falls[0], falls[1], -1.8, 9.5, -6.0, 1.5);
    waterfall(k, falls[0] - 0.5, falls[1] + 0.5, RIVER_Y, -1.8, -0.9, 1.9);
    k.puff('gischt', (falls[0] + falls[1]) / 2, RIVER_Y, 3.2, 9, 5);
  }
  undergrowth(k, 9, () => {
    const x = k.r(0.5, 23.5);
    return [x, -1.95, k.r(-4, -2.2)];
  }, 1.5);
  for (let i = 0; i < 3; i++) palm(k, 3 + i * 8 + k.r(-1.5, 1.5), -1.9, k.r(-4.4, -3), k.r(5, 7), 2.8);
  vines(k, 0.5, 23.5, 9.2, -7.2, 4, 0.5);
  boulder(k, k.r(4, 20), RIVER_Y + 0.1, 3.4, 2.2, 1.4, 1.8);
  boulder(k, k.r(2, 22), RIVER_Y, 5.6, 1.3, 0.9, 1.1);
  k.push(mat4.move(0, 10.2, -13));
  thicket(k, 0, 24, 0, 8.5);
  k.pop();
  k.pop();
});

/** Felsnadel mit Baum mitten im Fluss. */
const nadel = part((k: Kit, x: number, z: number, h: number, r: number) => {
  const s = k.r(0, 30);
  k.g.use('fels', { tint: 0xf4efe2, scale: 0.9 }).grid(k.far ? 9 : 15, k.far ? 6 : 12, (u, v) => {
    const a = u * Math.PI * 2;
    const q = r * (1 - 0.45 * v) * (1 + 0.16 * wobble(Math.cos(a) * 2 + s, Math.sin(a) * 2 + v * 5, s)) * (v > 0.99 ? 0.02 : 1);
    return [x + Math.cos(a) * q, RIVER_Y - 0.5 + h * Math.min(1, v * 1.09), z - Math.sin(a) * q];
  }, (_u, v) => 0.55 + 0.45 * Math.min(1, v * 2));
  const y = RIVER_Y - 0.5 + h;
  palm(k, x, y - 0.1, z, 5, 2.5);
  fern(k, x + r * 0.3, y - 0.1, z + r * 0.2, 1.4);
  fern(k, x - r * 0.3, y - 0.1, z + r * 0.1, 1.2);
});

export function buildSchlucht(k: Kit, v: number) {
  k.second = 'lindeA';
  wand(k, -1, v ? [9, 14] : [14, 19.5], 11);
  wand(k, 1, v ? null : [4, 8], 23);
  if (v) {
    nadel(k, 14.5, -9, 15.5, 2.6);
    nadel(k, -13.5, -20, 11, 2.0);
  } else {
    nadel(k, -14, -5, 13.5, 2.3);
    // alter Brückenpfeiler
    k.push(mat4.move(15, RIVER_Y - 0.4, -17));
    k.g.use('tempelstein', { tint: MOSSY }).bevel(-1.6, 0, -1.6, 1.6, 9, 1.6, 0.1, 'b', 0.5).bevel(-2, 9, -2, 2, 9.8, 2, 0.1);
    column(k, 0, 9.8, 0, 2.6, 0.5, true);
    vines(k, -1.6, 1.6, 9.2, 1.66, 3.4, 1);
    k.pop();
  }
}

/** Kopf der Brücke: Klippenkante mit Torpfeilern; into: Die Schlucht liegt vor uns. */
export function buildSchluchtEdge(k: Kit, into: boolean) {
  k.second = 'lindeA';
  const g = k.g;
  const t = into ? 10 : 14;
  const [l0, l1] = into ? [0, t] : [t, L];
  const [w0, w1] = into ? [t, L] : [0, t];
  causeway(k, l0, l1);
  verge(k, l0, l1, 9);
  deck(k, w0 + (into ? 0 : 0), w1);
  river(k, into ? t - 2 : 0, into ? L : t + 2);
  for (const s of [-1, 1]) {
    // Ufer
    const [a, b] = s > 0 ? [8.9, 90] : [-90, -8.9];
    g.use('gras', { tint: 0xe2eac0 }).quad([a, WALK_Y - 0.01, -l0], [b, WALK_Y - 0.01, -l0], [b, WALK_Y - 0.01, -l1], [a, WALK_Y - 0.01, -l1]);
    // Klippe quer zur Strecke
    if (into) {
      k.push(mat4.move(0, 0, -t).multiply(mat4.rotY(Math.PI)));
      cliff(k, s > 0 ? -60 : 4.4, s > 0 ? -4.4 : 60, RIVER_Y - 0.8, WALK_Y, 1.3, 31 + s, 0.9, 1.3);
      k.pop();
    } else {
      cliff(k, s > 0 ? 4.4 : -60, s > 0 ? 60 : -4.4, RIVER_Y - 0.8, WALK_Y, -t + 1.3, 41 + s, 0.9, 1.3);
      if (s < 0) waterfall(k, -17, -12.5, RIVER_Y, WALK_Y - 0.05, -t + 0.2, 1.6);
    }
    // Torpfeiler mit Goldkranz
    const px = s * 7.1;
    const pz = into ? -t + 1.6 : -t - 1.6;
    g.use('tempelstein', { tint: PALE });
    g.bevel(px - 1.25, WALK_Y - 0.2, pz - 1.25, px + 1.25, 1.2, pz + 1.25, 0.07, 'b', 0.55).bevel(px - 1.0, 1.2, pz - 1.0, px + 1.0, 7.0, pz + 1.0, 0.06, 'bt');
    g.use('relief', { tint: PALE, scale: 0.9 });
    for (const q of [-1, 1]) {
      const z = pz + q * 1.03;
      if (q > 0) g.quad([px - 0.85, 1.6, z], [px + 0.85, 1.6, z], [px + 0.85, 6.4, z], [px - 0.85, 6.4, z]);
      else g.quad([px + 0.85, 1.6, z], [px - 0.85, 1.6, z], [px - 0.85, 6.4, z], [px + 0.85, 6.4, z]);
    }
    g.use('tempelstein', { tint: STONE, scale: 0.7 }).bevel(px - 1.35, 7.0, pz - 1.35, px + 1.35, 7.7, pz + 1.35, 0.07, '', 0.75);
    g.use('metall', GOLD).box(px - 1.02, 6.7, pz - 1.02, px + 1.02, 6.85, pz + 1.02, 'b');
    brazier(k, px, 7.7, pz, 1.0, 1.2);
    vines(k, px - 1.2, px + 1.2, 7.1, pz + 1.38, 2.8, 1);
    stela(k, s * 10.6, WALK_Y, into ? -3.4 : -21, 3, 1.15, s * 0.05);
    palm(k, s * 12.4, WALK_Y, into ? -6.4 : -18.4, 7.6, 3);
    // hinter dem Ufer: Dickicht
    k.push(mat4.move(0, WALK_Y - 0.2, into ? -1.4 : -L - 1));
    if (!into) thicket(k, s > 0 ? 15 : -39, s > 0 ? 39 : -15, 0, 9);
    k.pop();
  }
  undergrowth(k, 12, () => [(k.chance(0.5) ? 1 : -1) * k.r(9.2, 15), WALK_Y, -k.r(l0 + 0.8, l1 - 1.4)], 1);
  if (!into) {
    k.simple(() => {
      k.push(mat4.move(26, WALK_Y - 0.3, -t - 6));
      pyramid(k, 0, 16, 14, 4, 2.4, 1.7);
      k.pop();
    });
  }
}
