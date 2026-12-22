// Stahlbrücke über den Fluss: genietetes Fachwerk, Bohlendeck, Gehwege mit Geländer, Türme am Ufer.
import type { P3 } from '../mesh';
import { altbau } from './facades';
import { part, type Kit } from './kit';
import { bush, linden, tufts } from './nature';
import { FRONT, L, LANES, WALK_Y, ballast, bench, openRails, sidewalk, sleepers } from './street';

export const WATER_Y = -6.5;
const TX = 5.55;
const TOP = 9.3;
const PAINT = { tint: 0x7c3a30, gloss: 0.3 };
const PAINT2 = { tint: 0x693029, gloss: 0.25 };

/** Doppel-T-Träger zwischen zwei Punkten in der y-z-Ebene bei x. */
function beam(k: Kit, x: number, a: readonly [number, number], b: readonly [number, number], w: number, h: number, look = PAINT, end = false) {
  const g = k.g;
  const dy = b[0] - a[0];
  const dz = b[1] - a[1];
  const l = Math.hypot(dy, dz);
  const ny = -dz / l;
  const nz = dy / l;
  g.use('lack', look);
  const P = (p: readonly [number, number], q: number, xx: number): P3 => [xx, p[0] + ny * q, p[1] + nz * q];
  const slab = (q0: number, q1: number, hw: number) => {
    const c: P3[][] = [a, b].map((p) => [P(p, q0, x - hw), P(p, q0, x + hw), P(p, q1, x + hw), P(p, q1, x - hw)]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      g.quad(c[0][i], c[1][i], c[1][j], c[0][j], i === 0 ? 0.7 : 1);
    }
    if (end) g.poly(c[0]);
  };
  if (k.far) {
    slab(-h / 2, h / 2, w / 2);
    return;
  }
  const f = 0.045;
  slab(-h / 2, -h / 2 + f, w / 2);
  slab(h / 2 - f, h / 2, w / 2);
  slab(-h / 2 + f, h / 2 - f, 0.03);
}

/** Knotenblech mit Nieten. */
function gusset(k: Kit, x: number, y: number, z: number, s: number) {
  const g = k.g;
  for (const q of [-1, 1]) {
    // in der Ferne genügt die dem Gleis zugewandte Seite ohne Nieten; sie sitzt dort außen auf dem vollen Träger
    if (k.far && Math.sign(q) === Math.sign(x)) continue;
    const xx = x + q * (k.far ? 0.155 : 0.1);
    g.use('lack', PAINT2);
    const c: P3[] = [[xx, y - s * 0.6, z + s], [xx, y - s, z + s * 0.4], [xx, y - s, z - s * 0.4], [xx, y - s * 0.6, z - s], [xx, y + s * 0.6, z - s], [xx, y + s, z - s * 0.4], [xx, y + s, z + s * 0.4], [xx, y + s * 0.6, z + s]];
    // beide Bleche zeigen zum Gleis: Von außen sieht sie niemand, zwischen ihnen hindurch schon
    if (x < 0) g.poly(c);
    else g.poly([...c].reverse());
    if (!k.far && Math.sign(q) === -Math.sign(x)) {
      // Nieten nur auf der sichtbaren Innenseite
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const cy = y + Math.sin(a) * s * 0.7;
        const cz = z + Math.cos(a) * s * 0.7;
        const r = 0.028;
        const e = xx + q * 0.02;
        const p: P3[] = [[xx, cy - r, cz], [xx, cy, cz - r * q], [xx, cy + r, cz], [xx, cy, cz + r * q]];
        for (let j = 0; j < 4; j++) g.tri3(p[j], p[(j + 1) % 4], [e, cy, cz]);
      }
    }
  }
}

function truss(k: Kit, t0: number, t1: number) {
  const g = k.g;
  for (const s of [-1, 1]) {
    const x = s * TX;
    beam(k, x, [0.25, -t0], [0.25, -t1], 0.3, 0.42, PAINT, true);
    beam(k, x, [TOP, -t0], [TOP, -t1], 0.34, 0.4, PAINT, true);
    for (let t = Math.ceil(t0 / 6) * 6; t < t1 - 0.01; t += 6) {
      beam(k, x, [0.4, -t], [TOP - 0.2, -t], 0.24, 0.26, PAINT2);
      gusset(k, x, TOP - 0.12, -t, 0.52);
      gusset(k, x, 0.4, -t, 0.5);
      if (t + 6 <= t1 + 0.01) {
        beam(k, x + s * 0.02, [0.45, -t], [TOP - 0.25, -t - 6], 0.16, 0.2);
        beam(k, x - s * 0.02, [TOP - 0.25, -t], [0.45, -t - 6], 0.12, 0.14, PAINT2);
        gusset(k, x, (TOP + 0.2) / 2, -t - 3, 0.34);
      }
    }
  }
  // Querriegel oben mit Eckstreben und Kreuzverband
  for (let t = Math.ceil(t0 / 12) * 12; t < t1 - 0.01; t += 12) {
    g.use('lack', PAINT);
    // Gitterträger: zwei Gurte mit Streben, zu den Pfosten hin gevoutet
    g.box(-TX, TOP + 0.02, -t - 0.12, TX, TOP + 0.14, -t + 0.12, 'lr', 0.8);
    const low: P3[] = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      low.push([u * TX, TOP - 0.42 - 1.05 * Math.pow(Math.abs(u), 5), -t]);
    }
    // Der Untergurt ist in der Mitte fast gerade, nur die Vouten außen brauchen alle Punkte.
    g.tube(k.far ? low.filter((_, i) => i < 4 || i > n - 4 || i === n / 2) : low, 0.05, 5);
    g.use('lack', PAINT2);
    for (let i = 0; i < n; i++) g.rod(i % 2 ? low[i] : [low[i][0], TOP + 0.04, -t], i % 2 ? [low[i + 1][0], TOP + 0.04, -t] : low[i + 1], 0.024, 4);
    if (t + 12 <= t1 + 0.01) g.rod([-TX, TOP + 0.05, -t], [TX, TOP + 0.05, -t - 12], 0.035, 4).rod([TX, TOP + 0.05, -t], [-TX, TOP + 0.05, -t - 12], 0.035, 4);
  }
}

const deck = part((k: Kit, t0: number, t1: number) => {
  const g = k.g;
  // Bohlen quer, Riffelblech zwischen den Gleisen
  g.use('holz', { tint: 0x8c8b86, turn: false });
  for (const l of LANES) {
    if (k.far) g.quad([l - 1.1, 0, -t0], [l + 1.1, 0, -t0], [l + 1.1, 0, -t1], [l - 1.1, 0, -t1], 0.95);
    else
      for (let t = t0; t < t1 - 0.01; t += 0.3) {
        g.use('holz', { tint: k.pick([0x8f8f8a, 0x84827c, 0x9c9a94, 0x7b7872]) });
        g.box(l - 1.1, -0.06, -t - 0.285, l + 1.1, 0, -t - 0.015, 'bklr', 0.5);
      }
  }
  const plate = { metal: 0.55, tint: 0x9b9f9c };
  g.use('riffel', plate);
  for (const x of [-1.25, 1.25]) g.quad([x - 0.17, 0.008, -t0], [x + 0.17, 0.008, -t0], [x + 0.17, 0.008, -t1], [x - 0.17, 0.008, -t1]);
  for (const s of [-1, 1]) {
    const a = Math.min(s * 3.58, s * 4.3);
    g.use('riffel', plate);
    g.quad([a, 0.008, -t0], [a + 0.72, 0.008, -t0], [a + 0.72, 0.008, -t1], [a, 0.008, -t1]);
    // Kantenträger, Gehweg, Geländer
    g.use('lack', PAINT);
    g.box(Math.min(s * 4.3, s * 4.62), -0.9, -t1, Math.max(s * 4.3, s * 4.62), 0.34, -t0, 'bk', 0.6);
    g.use('holz', { tint: 0xa8a296, turn: true });
    const b = Math.min(s * 5.8, s * 7.4);
    g.quad([b, 0.16, -t0], [b + 1.6, 0.16, -t0], [b + 1.6, 0.16, -t1], [b, 0.16, -t1]);
    g.use('lack', PAINT2).box(Math.min(s * 7.36, s * 7.5), -0.4, -t1, Math.max(s * 7.36, s * 7.5), 0.2, -t0, 'bk');
    g.use('lack', { tint: 0x33403e, gloss: 0.4 });
    for (const y of [0.55, 0.88, 1.24]) g.box(s * 7.43 - 0.02, y - 0.02, -t1, s * 7.43 + 0.02, y + 0.02, -t0, 'kf');
    for (let t = t0; t < t1 - 0.01; t += 2) {
      if (k.far) g.rod([s * 7.43, 0.16, -t], [s * 7.43, 1.34, -t], 0.041, 4);
      else g.lathe(s * 7.43, 0.16, -t, [[0.05, 0], [0.035, 0.06], [0.035, 1.06], [0.06, 1.1], [0.06, 1.16], [0.001, 1.22]], 7, { smooth: 60 });
    }
  }
  g.use('lack', { tint: 0x3a3f3d });
  g.quad([-4.4, -0.08, -t0], [4.4, -0.08, -t0], [4.4, -0.08, -t1], [-4.4, -0.08, -t1], 0.35);
  openRails(k, t0, t1, 0);
});

function river(k: Kit, t0: number, t1: number) {
  k.water.raw(0, 0, 0, 0, 0x2f7f7a);
  // zur Seite hin drei Streifen genügen: die Wellen entstehen im Material
  for (const [a, b] of [[-320, -40], [-40, 40], [40, 320]] as const) k.water.quad([a, WATER_Y, -t0], [b, WATER_Y, -t0], [b, WATER_Y, -t1], [a, WATER_Y, -t1]);
}

function pier(k: Kit, t: number) {
  const g = k.g;
  g.use('quader', { tint: 0xd9cdb8 });
  g.bevel(-7.6, WATER_Y - 0.5, -t - 1.3, 7.6, -1.15, -t + 1.3, 0.08, 'b', 0.6);
  g.bevel(-8, WATER_Y - 0.5, -t - 1.7, 8, WATER_Y + 0.9, -t + 1.7, 0.1, 'b', 0.6);
  for (const s of [-1, 1]) g.lathe(s * 8, WATER_Y - 0.5, -t, [[1.7, 0], [1.7, 1.4], [1.2, 1.7], [1.2, 5.35]], 12, { smooth: 30 });
}

/** Uferturm aus Sandstein mit Kupferhaube und Laterne. */
function tower(k: Kit, x: number, z: number) {
  const g = k.g;
  const y = WALK_Y;
  g.use('quader', { tint: 0xeadcc2 });
  g.bevel(x - 1.05, y - 1, z - 1.05, x + 1.05, y + 1.1, z + 1.05, 0.06, 'b', 0.6);
  g.bevel(x - 0.88, y + 1.1, z - 0.88, x + 0.88, y + 7.4, z + 0.88, 0.05, 'bt');
  g.bevel(x - 1.1, y + 7.4, z - 1.1, x + 1.1, y + 7.75, z + 1.1, 0.06, '', 0.6);
  g.bevel(x - 0.75, y + 7.75, z - 0.75, x + 0.75, y + 9.3, z + 0.75, 0.05, 'bt');
  g.bevel(x - 0.95, y + 9.3, z - 0.95, x + 0.95, y + 9.55, z + 0.95, 0.05, '', 0.6);
  g.use('blechdach', { tint: 0x86b5a2, metal: 0.2 });
  const p = (sx: number, sz: number, w: number, h: number): P3 => [x + sx * w, y + h, z + sz * w];
  for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const) {
    g.quad(p(ax, az, 0.9, 9.55), p(bx, bz, 0.9, 9.55), p(bx, bz, 0.46, 10.7), p(ax, az, 0.46, 10.7));
    g.tri3(p(ax, az, 0.46, 10.7), p(bx, bz, 0.46, 10.7), [x, y + 12.3, z]);
  }
  g.use('metall', { metal: 1, tint: 0xf0c36a, gloss: 0.5 }).lathe(x, y + 12.2, z, [[0.02, 0], [0.03, 0.2], [0.14, 0.3], [0.14, 0.42], [0.03, 0.54], [0.012, 1.1]], 8, { smooth: 60 });
  const flat = k.far ? 'kblrt' : 'k';
  for (const f of [0, 1]) {
    k.at(x, y, z + 0.9);
    k.pane(-0.3, 4.6 + f * 3.6, 0, 0.6, f ? 0.9 : 1.6, 'wohnung', 0xf2ece0, 1);
    g.use('quader', { tint: 0xf6ebd6 }).box(-0.44, 4.46 + f * 3.6, -0.05, -0.3, 6.3 + f * 2.9, 0.06, flat).box(0.3, 4.46 + f * 3.6, -0.05, 0.44, 6.3 + f * 2.9, 0.06, flat).box(-0.44, 6.2 + f * 2.9, -0.05, 0.44, 6.38 + f * 2.9, 0.08, flat);
    k.pop();
  }
}

/** Kaimauer quer zur Strecke mit Blick zum Wasser; facing +1 = Wasser liegt vor uns (Einfahrt). */
function quay(k: Kit, t: number, toward: number) {
  const g = k.g;
  const z = -t;
  g.use('quader', { tint: 0xcfc3ae });
  for (const [a, b] of [[-200, -90], [-90, -30], [-30, -4.2], [4.2, 30], [30, 90], [90, 200]] as const) {
    if (toward > 0) g.quad([b, WATER_Y - 0.4, z], [a, WATER_Y - 0.4, z], [a, WALK_Y - 0.02, z], [b, WALK_Y - 0.02, z], [0.5, 0.5, 1, 1]);
    else g.quad([a, WATER_Y - 0.4, z], [b, WATER_Y - 0.4, z], [b, WALK_Y, z], [a, WALK_Y, z], [0.5, 0.5, 1, 1]);
  }
  g.quad([-4.2, WATER_Y - 0.4, z], [4.2, WATER_Y - 0.4, z], [4.2, -0.03, z], [-4.2, -0.03, z], [0.5, 0.5, 0.8, 0.8]);
  g.use('quader', { tint: 0xe6dac4 });
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? 7.6 : -90;
    g.box(x0, WALK_Y, z - 0.25, x0 + 82.4, WALK_Y + 0.85, z + 0.25, 'b', 0.7).box(x0, WALK_Y + 0.85, z - 0.33, x0 + 82.4, WALK_Y + 0.98, z + 0.33, '', 0.8);
  }
}

const ROW = [0xf0cd86, 0xd8876a, 0xb7c6b0, 0xf3e4c4, 0xe2a48c, 0x9fb7c4, 0xe9b066, 0xd9c6b2, 0xc97a5a, 0xefd9a8];

/** Häuserzeile am Fluss, Front zum Betrachter. */
function riverRow(k: Kit, z: number) {
  k.simple(() => {
    for (const s of [-1, 1]) {
      let x = 13;
      for (let i = 0; i < 6; i++) {
        const w = 8 + ((i * 5) % 4);
        k.at(s > 0 ? x : -x - w, WALK_Y, z);
        altbau(k, w, { floors: 2 + ((i + (s > 0 ? 1 : 0)) % 2), tint: ROW[(i * 3 + (s > 0 ? 4 : 0)) % ROW.length], shops: [], roof: i % 2 ? 'mansarde' : 'ziegel', depth: 7 });
        k.pop();
        x += w;
      }
    }
  });
}

export function buildBridge(k: Kit, where: 'in' | 'mid' | 'out', v: number) {
  const g = k.g;
  if (where === 'mid') {
    deck(k, 0, L);
    truss(k, 0, L);
    river(k, 0, L);
    pier(k, v % 2 ? 6 : 18);
    // Rettungsring am Geländer
    const x = v % 2 ? 7.36 : -7.36;
    const ring: P3[] = [];
    const m = k.far ? 8 : 14;
    for (let i = 0; i <= m; i++) ring.push([x, 0.82 + Math.sin((i / m) * Math.PI * 2) * 0.26, -9 + Math.cos((i / m) * Math.PI * 2) * 0.26]);
    g.use('lack', { tint: 0xe7492f, gloss: 0.4 }).tube(ring, 0.06, 6);
    return;
  }
  const t = where === 'in' ? 10 : 14;
  const land = where === 'in' ? [0, t] : [t, L];
  const water = where === 'in' ? [t, L] : [0, t];
  river(k, water[0], water[1]);
  deck(k, water[0], water[1]);
  truss(k, where === 'in' ? 12 : 0, where === 'in' ? L : 12);
  ballast(k, land[0], land[1]);
  sleepers(k, land[0], land[1], 0.005);
  openRails(k, land[0], land[1], 0.005);
  quay(k, t, where === 'in' ? 1 : -1);
  for (const s of [-1, 1]) {
    sidewalk(k, s, land[0], land[1], 11);
    g.use('platten', { tint: 0xddd4c6 });
    const x0 = s > 0 ? 11.4 : -90;
    g.quad([x0, WALK_Y - 0.005, -land[0]], [x0 + 78.6, WALK_Y - 0.005, -land[0]], [x0 + 78.6, WALK_Y - 0.005, -land[1]], [x0, WALK_Y - 0.005, -land[1]]);
    tower(k, s * 6.9, where === 'in' ? -t + 1.4 : -t - 1.4);
  }
  if (where === 'in') {
    for (const s of [-1, 1]) {
      k.facade(s, FRONT + 3.6, 0, 7, WALK_Y);
      altbau(k, 7, { floors: 2, tint: s > 0 ? 0xc3d0c6 : 0xf0cf8e, shops: [], roof: 'ziegel', lintels: ['gesims', 'keil'], shutter: s > 0 ? 0x4f6f86 : undefined, balconies: s < 0 ? [[0, 1]] : undefined });
      k.pop();
    }
    linden(k, -9.6, WALK_Y, -8.2, 6.4, 1.8);
    linden(k, 9.6, WALK_Y, -8.2, 6.8, 1.8);
  } else {
    riverRow(k, -20.5);
    k.simple(() => {
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) linden(k, s * (12 + i * 9.5), WALK_Y, -t - 2.6, 5.6, 1.9);
    });
    for (const s of [-1, 1]) {
      bench(k, s, s * 9.4, WALK_Y, -t - 4.4);
      bush(k, s * 5.5, WALK_Y, -t - 6.4, 0.7, 0.9, undefined, s > 0 ? 0xffc857 : 0xe8587a);
    }
  }
  tufts(k, 10, () => [k.r(-1, 1) > 0 ? k.r(4.4, 4.9) : -k.r(4.4, 4.9), WALK_Y, -k.r(land[0] + 0.5, land[1] - 0.5)]);
}
