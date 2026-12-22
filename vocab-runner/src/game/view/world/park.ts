// Stadtpark: Rasengleis zwischen Hecken, Lindenallee, Teich, Pavillon, Rosengarten und Brunnen.
import type { P3 } from '../mesh';
import { altbau, type AltbauOptions } from './facades';
import { part, type Kit } from './kit';
import { BLOSSOMS, bush, conifer, crown, flowerBed, hedge, linden, tufts } from './nature';
import { EDGE, GAUGE, L, LANES, WALK_Y, bench, bin, groovedRails, lamp, planter } from './street';

const GRASS = { tint: 0xcdd2a6 };

/** Boden für alle Parkabschnitte: Rasengleis, Rabatten, Wege (nie gespiegelt – Laternen!). */
export function parkBase(k: Kit, t0 = 0, t1 = L) {
  const g = k.g;
  const strip = (x0: number, x1: number, y: number, a0 = 1, a1 = 1) => g.quad([x0, y, -t0], [x1, y, -t0], [x1, y, -t1], [x0, y, -t1], [a0, a1, a1, a0]);
  // Betonbalken unter den Schienen, dazwischen Rasen
  g.use('gras', { tint: 0xbfc698 });
  let x = -EDGE;
  for (const l of LANES)
    for (const s of [-1, 1]) {
      const c = l + s * GAUGE;
      strip(x, c - 0.2, -0.006, 1, 1);
      x = c + 0.2;
    }
  strip(x, EDGE, -0.006);
  g.use('platten', { tint: 0xc4bdb2 });
  for (const l of LANES) for (const s of [-1, 1]) strip(l + s * GAUGE - 0.2, l + s * GAUGE + 0.2, 0.002);
  groovedRails(k, t0, t1);
  // Trittplatten im Gleis – geben Halt und Rhythmus
  for (const l of LANES)
    for (let t = t0 + 0.6; t < t1; t += 1.2) {
      g.use('platten', { tint: k.pick([0xc9c1b5, 0xbdb5a9, 0xd2cabd]) });
      if (k.far) g.quad([l - 0.3, 0.014, -t + 0.21], [l + 0.3, 0.014, -t + 0.21], [l + 0.3, 0.014, -t - 0.21], [l - 0.3, 0.014, -t - 0.21]);
      else g.bevel(l - 0.3, -0.02, -t - 0.21, l + 0.3, 0.014, -t + 0.21, 0.012, 'b');
    }
  for (const s of [-1, 1]) {
    // Bord, Rabatte, Kiesweg
    const q = (x0: number, x1: number, y: number, a0 = 1, a1 = 1) => (s > 0 ? strip(x0, x1, y, a0, a1) : strip(-x1, -x0, y, a1, a0));
    g.use('beton', { tint: 0xd6d1c9 });
    const e = s * EDGE;
    if (s < 0) g.quad([e, -0.05, -t0], [e, -0.05, -t1], [e, WALK_Y, -t1], [e, WALK_Y, -t0], [0.6, 0.6, 1, 1]);
    else g.quad([e, -0.05, -t1], [e, -0.05, -t0], [e, WALK_Y, -t0], [e, WALK_Y, -t1], [0.6, 0.6, 1, 1]);
    q(EDGE, EDGE + 0.18, WALK_Y);
    g.use('gras', GRASS);
    q(EDGE + 0.18, 6.4, WALK_Y - 0.01);
    g.use('kies', { tint: 0xf1e3c8 });
    q(6.4, 8.8, WALK_Y - 0.02);
    g.use('quader', { tint: 0xd8cfc0 });
    q(6.34, 6.44, WALK_Y + 0.01);
    q(8.76, 8.86, WALK_Y + 0.01);
  }
  lamp(k, -1, -(t0 <= 6 && t1 > 6 ? 6 : 1e4));
  lamp(k, 1, -(t0 <= 18 && t1 > 18 ? 18 : 1e4));
}

/** Sanft gewellte Wiese seitlich des Wegs. */
const rise = (x: number, z: number) => {
  const d = Math.max(0, Math.abs(x) - 9);
  return WALK_Y - 0.02 + Math.min(3.2, d * d * 0.006) + Math.sin(x * 0.23 + 1.3) * Math.sin(z * ((Math.PI * 2) / 24)) * 0.35 * Math.min(1, d / 6);
};

function meadow(k: Kit, side: number, hole?: (x: number, t: number) => number) {
  const g = k.g;
  g.use('gras', GRASS);
  // In beiden Fassungen dasselbe Gelände: Sonst würden Ufer, Bäume und Bänke beim Wechsel ein- oder auftauchen.
  const nu = 12;
  const nv = 10;
  g.grid(nu, nv, (u, v) => {
    const w = 8.8 + 34 * u * u;
    const x = side > 0 ? w : -(8.8 + 34 * (1 - u) * (1 - u));
    const t = L * v;
    const y = rise(x, t) - (hole ? hole(x, t) : 0);
    return [x, y, -t];
  });
}

/** Baumkulisse am Rand der Wiese. */
function backdrop(k: Kit, side: number) {
  k.simple(() => {
    for (let i = 0; i < 5; i++) {
      const t = 2.4 + i * 4.8 + k.r(-0.8, 0.8);
      const x = side * k.r(27, 36);
      if (k.chance(0.4)) conifer(k, x, rise(x, t) - 0.2, -t, k.r(9, 12), k.r(2.4, 3));
      else linden(k, x, rise(x, t) - 0.2, -t, k.r(8, 11), k.r(2.8, 3.8));
    }
  });
}

/** Holzpavillon mit Kupferdach. */
function gazebo(k: Kit, x: number, z: number) {
  const g = k.g;
  const y = WALK_Y;
  const n = 8;
  const R = 2.3;
  const at = (i: number, r: number, h: number): P3 => [x + Math.cos((i / n) * Math.PI * 2 + 0.39) * r, y + h, z - Math.sin((i / n) * Math.PI * 2 + 0.39) * r];
  g.use('quader', { tint: 0xe6dcc8 }).lathe(x, y - 0.1, z, [[2.95, 0], [2.95, 0.28], [2.65, 0.3], [2.65, 0.46], [0.001, 0.47]], 16, { smooth: 10 });
  g.use('lack', { tint: 0xf7f2e6, gloss: 0.3 });
  for (let i = 0; i < n; i++) {
    const p = at(i, R, 0.36);
    g.lathe(p[0], p[1], p[2], [[0.1, 0], [0.1, 0.12], [0.065, 0.2], [0.055, 2.3], [0.1, 2.42], [0.1, 2.5]], 8, { aoLow: 0.6 });
    const q = at(i + 1, R, 0.36);
    if (i !== 5 && i !== 6) {
      for (const h of [0.35, 0.85]) g.rod([p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.028, 5);
      for (let j = 1; j < 6; j++) {
        const f = j / 6;
        g.rod([p[0] + (q[0] - p[0]) * f, p[1] + 0.35, p[2] + (q[2] - p[2]) * f], [p[0] + (q[0] - p[0]) * f, p[1] + 0.85, p[2] + (q[2] - p[2]) * f], 0.014, 4);
      }
    }
    // Zierbögen
    const pts: P3[] = [];
    const m = k.far ? 4 : 6;
    for (let j = 0; j <= m; j++) {
      const f = j / m;
      pts.push([p[0] + (q[0] - p[0]) * f, p[1] + 2.05 + 0.32 * Math.sin(f * Math.PI), p[2] + (q[2] - p[2]) * f]);
    }
    g.tube(pts, 0.026, 5);
    const a = at(i, R + 0.1, 2.86);
    const b = at(i + 1, R + 0.1, 2.86);
    g.quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + 0.24, b[2]], [a[0], a[1] + 0.24, a[2]]);
  }
  g.use('blechdach', { tint: 0x86b5a2, metal: 0.2 });
  for (let i = 0; i < n; i++) {
    g.quad(at(i, 2.75, 3.04), at(i + 1, 2.75, 3.04), at(i + 1, 1.2, 3.86), at(i, 1.2, 3.86));
    g.quad(at(i, 1.2, 3.86), at(i + 1, 1.2, 3.86), at(i + 1, 0.12, 4.75), at(i, 0.12, 4.75));
    g.use('holz', { tint: 0xd9b98c }).quad(at(i + 1, 2.75, 3.03), at(i, 2.75, 3.03), at(i, 0.2, 3.5), at(i + 1, 0.2, 3.5), 0.55);
    g.use('blechdach', { tint: 0x86b5a2, metal: 0.2 });
  }
  g.use('metall', { metal: 1, tint: 0xf0c36a, gloss: 0.5 }).lathe(x, y + 4.7, z, [[0.1, 0], [0.05, 0.1], [0.14, 0.24], [0.14, 0.36], [0.03, 0.5], [0.001, 0.95]], 10, { smooth: 60 });
}

/** Brunnen mit zwei Schalen. */
function fountain(k: Kit, x: number, z: number) {
  const g = k.g;
  const y = WALK_Y - 0.04;
  g.use('quader', { tint: 0xe9dec8 });
  g.lathe(x, y, z, [[2.5, 0], [2.5, 0.12], [2.3, 0.16], [2.24, 0.55], [2.38, 0.6], [2.38, 0.7], [2.05, 0.7], [2.02, 0.35]], 28, { smooth: 30 });
  g.lathe(x, y, z, [[0.5, 0.3], [0.3, 0.5], [0.22, 1.3], [0.34, 1.45], [1.15, 1.72], [1.22, 1.84], [1.1, 1.86], [0.4, 1.7]], 20, { smooth: 50 });
  g.lathe(x, y + 1.6, z, [[0.2, 0], [0.13, 0.3], [0.12, 0.8], [0.55, 1.0], [0.6, 1.08], [0.5, 1.1], [0.1, 0.98], [0.06, 1.3], [0.001, 1.42]], 16, { smooth: 50 });
  k.water.raw(0, 0, 0, 0, 0x49a39c);
  k.water.lathe(x, y + 0.56, z, [[2.05, 0], [0.001, 0.001]], 20);
  k.water.lathe(x, y + 1.8, z, [[1.12, 0], [0.001, 0.001]], 14);
  // herabfallende Wasserschleier
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = (r: number, h: number, q: number): P3 => [x + Math.cos(a + q) * r, y + h, z - Math.sin(a + q) * r];
    k.sheet(p(1.42, 0.58, -0.1), p(1.42, 0.58, 0.1), p(1.2, 1.82, 0.08), p(1.2, 1.82, -0.08), 0xffffff);
    if (i % 2 === 0) k.sheet(p(0.78, 1.82, -0.14), p(0.78, 1.82, 0.14), p(0.58, 2.68, 0.12), p(0.58, 2.68, -0.12), 0xffffff);
  }
}

function urn(k: Kit, x: number, z: number, c: number) {
  const g = k.g;
  g.use('quader', { tint: 0xeadfc9 }).bevel(x - 0.32, WALK_Y - 0.05, z - 0.32, x + 0.32, WALK_Y + 0.7, z + 0.32, 0.03, 'b', 0.6);
  g.lathe(x, WALK_Y + 0.7, z, [[0.2, 0], [0.09, 0.1], [0.12, 0.2], [0.34, 0.42], [0.4, 0.5], [0.33, 0.5], [0.001, 0.44]], 14, { smooth: 60 });
  bush(k, x, WALK_Y + 1.08, z, 0.42, 0.5, undefined, c);
}

/** Rosenbogen über dem Weg. */
const roseArch = part((k: Kit, x: number, z: number, c: number) => {
  const g = k.g;
  g.use('lack', { tint: 0x2f3a36, gloss: 0.35 });
  const pts = (dz: number, n = 12): P3[] => {
    const o: P3[] = [[x - 1.15, WALK_Y, z + dz]];
    for (let i = 0; i <= n; i++) {
      const a = Math.PI - (i / n) * Math.PI;
      o.push([x + Math.cos(a) * 1.15, WALK_Y + 1.7 + Math.sin(a) * 1.0, z + dz]);
    }
    o.push([x + 1.15, WALK_Y, z + dz]);
    return o;
  };
  const m = k.far ? 7 : 12;
  g.tube(pts(-0.3, m), 0.026, 5).tube(pts(0.3, m), 0.026, 5);
  const P = pts(0);
  for (let i = 1; i < P.length - 1; i++) {
    const [px, py] = P[i];
    if (!k.far) g.rod([px, py, z - 0.3], [px, py, z + 0.3], 0.012, 4);
    k.card(i % 2 ? 'lindeA' : 'lindeB', [px, py + 0.05, z + 0.12], [0.36, 0, 0.12], [0, 0.36, 0.1], [(px - x) * 0.6, 0.6, 0.7], 0xffffff, 0.9, 0.08, 0.7);
    k.card('bluete', [px + k.r(-0.1, 0.1), py + 0.1, z + 0.36], [0.24, 0, 0], [0, 0.24, 0.05], [0, 0.4, 0.9], c, 1, 0.08, 0.6);
  }
});

/** Teich mit Schilf, Seerosen und Steg. */
const pond = part((k: Kit, side: number) => {
  const g = k.g;
  const cx = side * 15.5;
  k.water.raw(0, 0, 0, 0, 0x3f8f7d);
  k.water.quad([cx - 6.5, -0.18, -3], [cx + 8, -0.18, -3], [cx + 8, -0.18, -21], [cx - 6.5, -0.18, -21]);
  // Steg
  g.use('holz', { tint: 0xb58f68, turn: false });
  const x0 = side > 0 ? 8.6 : -14.4;
  if (k.far) g.box(x0, 0.18, -13, x0 + 5.8, 0.24, -11.6, 'bk', 0.95);
  else for (let i = 0; i < 20; i++) g.box(x0 + i * 0.29, 0.18, -13, x0 + i * 0.29 + 0.27, 0.24, -11.6, 'b');
  for (const dx of [1.6, 3.6, 5.5]) for (const z of [-12.95, -11.65]) g.lathe(side > 0 ? x0 + dx : x0 + 5.8 - dx, -0.8, z, [[0.07, 0], [0.07, 1.5], [0.001, 1.52]], 7);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996;
    const q = k.r(0.9, 1.02);
    const x = cx + 0.7 + Math.cos(a) * 6.8 * q;
    const z = -12 + Math.sin(a) * 8.4 * q;
    if (Math.abs(z + 12.3) < 1.4 && Math.abs(x) < 12) continue;
    const s = k.r(0.5, 0.85);
    k.card('gras', [x, 0.05 + s * 0.6, z], [s * 0.6, 0, k.r(-0.2, 0.2)], [0, s, 0], [0, 1, 0.3], k.pick([0xffffff, 0xf0f0c0]), [0.55, 0.55, 1, 1], 0.3, 0.8);
  }
  // Seerosen
  for (let i = 0; i < 16; i++) {
    const x = cx + k.r(-3.6, 5);
    const z = -12 + k.r(-6, 6);
    g.use('laub', { tint: 0xe9f5c9, gloss: 0.4 }).lathe(x, -0.165, z, [[0.24, 0], [0.001, 0.012]], 9);
    if (i % 3 === 0) k.card('bluete', [x, 0.0, z], [0.17, 0, 0], [0, 0.17, 0.05], [0, 0.8, 0.5], 0xffd3e2, 1, 0, 0.4);
  }
});

export function buildPark(k: Kit, v: number) {
  const g = k.g;
  const allee = (s: number, ts: readonly number[]) => ts.forEach((t) => linden(k, s * 10.4, rise(s * 10.4, t) - 0.05, -t, k.r(7.6, 8.8), k.r(2.1, 2.5)));
  const meadowTufts = (n: number, s: number) =>
    tufts(k, n, () => {
      const x = s * k.r(9.2, 19);
      const t = k.r(0.5, L - 0.5);
      return [x, rise(x, t) - 0.03, -t];
    }, [0.2, 0.4], 0.35);
  for (const s of [-1, 1]) backdrop(k, s);
  switch (v) {
    case 0:
      // Lindenallee mit Beeten
      for (const s of [-1, 1]) {
        meadow(k, s);
        allee(s, [3.5, 11.5, 19.5]);
        hedge(k, s * 5.1, WALK_Y - 0.02, -0.4, -9.6, 0.5, 0.62);
        hedge(k, s * 5.1, WALK_Y - 0.02, -14.4, -23.6, 0.5, 0.62);
        flowerBed(k, s * 5.35, WALK_Y, -12, 0.72, 1.7, s > 0 ? [0xffc857, 0xff7a59, 0xffffff] : [0xe8587a, 0xff8fa3, 0xffffff]);
        meadowTufts(26, s);
      }
      bench(k, -1, -8.3, WALK_Y - 0.02, -7.6);
      bench(k, 1, 8.3, WALK_Y - 0.02, -15.4);
      bin(k, 8.3, WALK_Y - 0.02, -13.8);
      break;
    case 1: {
      // Teich links, Wiese mit Bäumen rechts
      meadow(k, -1, (x, t) => {
        const d = Math.hypot((x + 14.8) / 7.4, (t - 12) / 9.4);
        return d < 1 ? 1.1 * (1 - d * d) * (d < 0.7 ? 1.2 : 1) : 0;
      });
      pond(k, -1);
      crown(k, -20.5, 3.4, -4.4, 2.6, 2.6, 2.6, 0xf2f7d6, 34);
      g.use('rinde', { tint: 0xb9b3a6 }).tube([[-20.8, 0.2, -4.4], [-20.6, 1.6, -4.2], [-20.4, 3.2, -4.5]], 0.24, 8, 0.14);
      meadow(k, 1);
      allee(1, [5.5, 17.5]);
      conifer(k, 14.2, rise(14.2, 11) - 0.1, -11, 9.5, 2.5);
      conifer(k, 17.4, rise(17.4, 8.4) - 0.1, -8.4, 7.2, 2);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bush(k, s * 5.2, WALK_Y - 0.02, -3 - i * 6, k.r(0.5, 0.72), k.r(0.75, 1), undefined, k.pick(BLOSSOMS));
      meadowTufts(30, 1);
      bench(k, -1, -8.4, WALK_Y - 0.02, -5.4);
      bench(k, -1, -8.4, WALK_Y - 0.02, -18.4);
      break;
    }
    case 2:
      // Musikpavillon im Rosenrondell
      for (const s of [-1, 1]) meadow(k, s);
      gazebo(k, 14, -12);
      g.use('kies', { tint: 0xf1e3c8 }).lathe(14, WALK_Y + 0.02, -12, [[4.4, 0.0], [0.001, 0.002]], 24);
      g.quad([8.6, WALK_Y + 0.01, -11], [11.8, WALK_Y + 0.02, -11], [11.8, WALK_Y + 0.02, -13], [8.6, WALK_Y + 0.01, -13]);
      for (const [x, t] of [[11.4, 6.6], [11.4, 17.4], [17.2, 5.8], [17.2, 18.2]] as const) flowerBed(k, x, rise(x, t) - 0.02, -t, 1.2, 0.9, [0xe8587a, 0xff8fa3, 0xffffff]);
      allee(-1, [4, 12, 20]);
      for (const s of [-1, 1]) {
        hedge(k, s * 5.1, WALK_Y - 0.02, -0.4, -8.8, 0.5, 0.62);
        hedge(k, s * 5.1, WALK_Y - 0.02, -15.2, -23.6, 0.5, 0.62);
        urn(k, s * 5.3, -9.7, s > 0 ? 0xff8fa3 : 0xffc857);
        urn(k, s * 5.3, -14.3, s > 0 ? 0xff8fa3 : 0xffc857);
      }
      linden(k, 11, rise(11, 1.6), -1.6, 7.8, 2.3);
      linden(k, 11, rise(11, 22.4), -22.4, 8, 2.3);
      meadowTufts(26, -1);
      meadowTufts(14, 1);
      bench(k, -1, -8.4, WALK_Y - 0.02, -8);
      break;
    default:
      // Brunnenplatz links, Rosenbögen rechts
      for (const s of [-1, 1]) meadow(k, s);
      g.use('kies', { tint: 0xf1e3c8 }).lathe(-13, WALK_Y + 0.02, -12, [[4.6, 0], [0.001, 0.002]], 26);
      g.quad([-9.6, WALK_Y + 0.02, -10.9], [-8.6, WALK_Y + 0.01, -10.9], [-8.6, WALK_Y + 0.01, -13.1], [-9.6, WALK_Y + 0.02, -13.1]);
      fountain(k, -13, -12);
      for (const [x, t] of [[-10.6, 5.6], [-10.6, 18.4], [-17.4, 6], [-17.4, 18]] as const) flowerBed(k, x, rise(x, t) - 0.02, -t, 1.3, 0.9, [0xffc857, 0xff7a59, 0xffffff]);
      linden(k, -11, rise(11, 1.4), -1.2, 8, 2.3);
      linden(k, -11, rise(11, 22.8), -22.8, 8.2, 2.3);
      for (let i = 0; i < 4; i++) roseArch(k, 7.6, -3.4 - i * 5.8, i % 2 ? 0xff8fa3 : 0xe8587a);
      allee(1, [7, 18.6]);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) planterBush(k, s * 5.2, 2.4 + i * 4.8, BLOSSOMS[(i + (s > 0 ? 2 : 0)) % BLOSSOMS.length]);
      meadowTufts(26, 1);
      meadowTufts(14, -1);
      bench(k, -1, -9.2, WALK_Y - 0.02, -8.2);
      bench(k, -1, -9.2, WALK_Y - 0.02, -15.8);
      break;
  }
}

function planterBush(k: Kit, x: number, t: number, c: number) {
  bush(k, x, WALK_Y - 0.02, -t, 0.52, 0.78, undefined, c);
}

/** Eckhäuser neben dem Parktor */
const CORNER: readonly AltbauOptions[] = [
  { floors: 3, tint: 0xefdcb8, shops: [], roof: 'mansarde', lintels: ['segment', 'gesims', 'keil'], balconies: [[0, 1], [1, 1]], quoins: true, mural: 'wandCafe' },
  { floors: 2, tint: 0xe6ab92, shops: [], roof: 'ziegel', lintels: ['gesims', 'keil'], shutter: 0x4f7563, mural: 'wandBuch' },
  { floors: 2, tint: 0xc8d0bc, shops: [], roof: 'mansarde', lintels: ['giebel', 'keil'], oriel: 2, quoins: true, mural: 'wandHallo' },
  { floors: 3, tint: 0xf0cf8e, shops: [], roof: 'ziegel', lintels: ['gesims', 'segment', 'keil'], balconies: [[1, 1]], shutter: 0x6f4a34 },
];

/** Parktor: Sandsteinpfeiler, schmiedeeisernes Gitter, Häuser am Rand. */
export function buildParkEdge(k: Kit, entering: boolean, v: number) {
  const g = k.g;
  const t = entering ? 9 : 15;
  // Stadtseite: Gehwegplatten statt Kies und Häuser
  const [c0, c1] = entering ? [0, t] : [t, L];
  for (const s of [-1, 1]) {
    g.use('platten', { tint: 0xd9d0c4 });
    const a = s > 0 ? EDGE + 0.18 : -16;
    g.quad([a, WALK_Y + 0.004, -c0], [a + 16 - EDGE - 0.18, WALK_Y + 0.004, -c0], [a + 16 - EDGE - 0.18, WALK_Y + 0.004, -c1], [a, WALK_Y + 0.004, -c1]);
    // Eckhaus am Tor
    const i = v * 2 + (s > 0 ? 1 : 0);
    k.facade(s, 9.4, c0 + (entering ? 0 : 1), c1 - (entering ? 1 : 0), WALK_Y);
    altbau(k, c1 - c0 - 1, CORNER[i % CORNER.length]);
    k.pop();
    // Pfeiler
    for (const x of [5.3, 9.3]) {
      const px = s * x;
      g.use('quader', { tint: 0xeadfc9 });
      g.bevel(px - 0.42, WALK_Y - 0.05, -t - 0.42, px + 0.42, 2.9, -t + 0.42, 0.04, 'b', 0.6);
      g.bevel(px - 0.55, 2.9, -t - 0.55, px + 0.55, 3.1, -t + 0.55, 0.04, '', 0.7);
      g.lathe(px, 3.1, -t, [[0.16, 0], [0.12, 0.1], [0.34, 0.32], [0.38, 0.55], [0.24, 0.82], [0.001, 0.92]], 14, { smooth: 80 });
    }
    // Zaun nach außen
    const n = Math.round(24 / 1.9);
    for (let i = 0; i < n; i++) {
      const x0 = 9.7 + i * 1.9;
      if (x0 > 24) break;
      const y = rise(x0 + 1, t) - 0.05;
      k.board('staebe', s > 0 ? x0 : -x0 - 1.9, y, -t, 1.9, 1.5, 0);
      if (!k.far) k.board('staebe', s > 0 ? x0 : -x0 - 1.9, y, -t - 0.01, 1.9, 1.5, 0, 0x8a8a8a, true);
    }
    // offene Torflügel
    k.at(s * 5.7, WALK_Y, -t, s > 0 ? 1.15 : Math.PI - 1.15).board('gitter', 0, 0.05, 0, 1.8, 2.2, 0).board('gitter', 0, 0.05, -0.01, 1.8, 2.2, 0, 0x8a8a8a, true).pop();
    // Parkseite
    const p0 = entering ? t : 0;
    const p1 = entering ? L : t;
    g.use('gras', GRASS);
    g.grid(k.far ? 7 : 8, k.far ? 3 : 5, (u, w) => {
      const x = s > 0 ? 8.8 + 34 * u * u : -(8.8 + 34 * (1 - u) * (1 - u));
      const tt = p0 + (p1 - p0) * w;
      return [x, rise(x, tt), -tt];
    });
    const m = (p0 + p1) / 2;
    linden(k, s * 10.8, rise(10.8, m), -m, 8, 2.4);
    linden(k, s * 13.6, rise(13.6, m + 4), -m - 4, 8.6, 2.6);
    hedge(k, s * 5.1, WALK_Y - 0.02, -p0 - 1.4, -p1 + 0.5, 0.5, 0.62);
    planter(k, s * 6.6, WALK_Y, -(entering ? t - 2.4 : t + 2.4), 0.46, BLOSSOMS[(v + (s > 0 ? 1 : 3)) % BLOSSOMS.length]);
    tufts(k, 16, () => {
      const x = s * k.r(9.2, 17);
      const tt = k.r(p0 + 0.5, p1 - 0.5);
      return [x, rise(x, tt) - 0.03, -tt];
    }, [0.2, 0.4], 0.3);
    k.simple(() => {
      for (let i = 0; i < 3; i++) {
        const tt = p0 + ((i + 0.5) / 3) * (p1 - p0);
        const x = s * k.r(24, 34);
        linden(k, x, rise(x, tt) - 0.2, -tt, k.r(8, 11), k.r(2.8, 3.6));
      }
    });
  }
}
