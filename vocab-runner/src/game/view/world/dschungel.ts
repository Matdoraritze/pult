// Dschungelpfad: ausgetretene Platten im Laub, Urwaldriesen, Hängebrücke, Bachlauf, überwucherte Ruinen. Statt Feuer
// leuchten Laternenblumen über dem Weg.
import { STREET_LAMP } from '../../config';
import { mat4, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import { facing, norm } from './nature';
import { MOSSY, PALE, STONE, boulder, broadleaf, cliff, column, drum, fern, garland, giant, idol, lilies, orchid, palm, pool, stela, thicket, undergrowth, vines, waterfall, wobble } from './ruinen';
import { EDGE, L, LANES, WALK_Y } from './street';

/** Gelände neben dem Pfad: am Weg flach, dann sanfte Hügel. An den Abschnittsgrenzen gleich hoch. */
const land = (x: number, t: number) => {
  const d = Math.max(0, Math.abs(x) - 6.5);
  return WALK_Y - 0.03 + Math.min(4.6, d * d * 0.018) + Math.sin(x * 0.4) * Math.sin((t / L) * Math.PI * 2) * 0.3 * Math.min(1, d / 5);
};

/** Boden des Pfads – für alle Varianten gleich, nie gespiegelt. */
export function pfadBase(k: Kit) {
  const g = k.g;
  g.use('dschungelboden', { tint: 0xcfc3a4 });
  for (const [a, b, l, r] of [[-EDGE, 0, 0.6, 1], [0, EDGE, 1, 0.6]] as const) g.quad([a, -0.03, 0], [b, -0.03, 0], [b, -0.03, -L], [a, -0.03, -L], [l, r, r, l]);
  // Trittplatten: drei Reihen, jede Platte liegt ein wenig anders
  for (const l of LANES)
    for (let i = 0; i < 14; i++) {
      const w = 0.92 + 0.12 * wobble(i * 3.1, l, 1);
      const x = l + 0.1 * wobble(i * 2.3, l, 2);
      const z = -(i + 0.5) * (L / 14);
      const d = 0.74 + 0.06 * wobble(i, l * 2, 3);
      const y = 0.018 + 0.012 * wobble(i * 1.7, l, 4);
      g.use('tempelboden', { tint: [0xe2ddd2, 0xd4d6c4, 0xdcd2c4][(i + (l > 0 ? 1 : l < 0 ? 2 : 0)) % 3], scale: 0.9 });
      if (k.far) g.quad([x - w, y, z + d], [x + w, y, z + d], [x + w, y, z - d], [x - w, y, z - d]);
      else g.bevel(x - w, -0.06, z - d, x + w, y, z + d, 0.04, 'b', 0.7);
    }
  // bewachsene Böschung an beiden Rändern
  for (const s of [-1, 1]) {
    const m = k.far ? 6 : 12;
    g.use('dschungelboden', { tint: 0xf2f2dc });
    const p = (i: number, q: number): P3 => {
      const t = (i / m) * L;
      const x = EDGE - 0.12 + 0.1 * Math.sin((t / L) * Math.PI * 6 + s) + [0, 0.24, 0.7][q];
      return [s * x, [-0.06, WALK_Y * 0.8, WALK_Y - 0.01][q], -t];
    };
    for (let i = 0; i < m; i++) for (let q = 0; q < 2; q++) {
      const [a, b, c, d] = [p(i, q), p(i, q + 1), p(i + 1, q + 1), p(i + 1, q)];
      if (s > 0) g.quad(a, b, c, d, [0.6 + q * 0.2, 0.8 + q * 0.2, 0.8 + q * 0.2, 0.6 + q * 0.2]);
      else g.quad(b, a, d, c, [0.8 + q * 0.2, 0.6 + q * 0.2, 0.6 + q * 0.2, 0.8 + q * 0.2]);
    }
    // Gelände
    const nu = k.far ? 7 : 12;
    const nv = k.far ? 4 : 8;
    g.use('dschungelboden', { tint: 0xffffff }).grid(nu, nv, (u, v) => {
      const x = s > 0 ? EDGE + 0.5 + 30 * u * u + 1.5 * u : -(EDGE + 0.5 + 30 * (1 - u) * (1 - u) + 1.5 * (1 - u));
      return [x, land(x, v * L), -v * L];
    });
  }
  lampFlower(k, -1, -6);
  lampFlower(k, 1, -18);
  k.own(() => {
    for (let i = 0; i < 22; i++) {
      const s = k.chance(0.5) ? 1 : -1;
      const z = -k.r(0.6, 23.4);
      if (k.chance(0.6)) k.card('gras', [s * k.r(4.5, 5.2), WALK_Y + 0.2, z], [0.32, 0, k.r(-0.12, 0.12)], [0, 0.26, 0], [0, 1, 0.25], 0xe4f0c4, [0.5, 0.5, 1, 1], 0.18, 0.8);
      else fern(k, s * k.r(4.9, 5.6), WALK_Y, z, k.r(0.35, 0.6), 0.1);
    }
  });
}

/** Laternenblume: Ranke mit leuchtender Blüte über dem Weg (Lage wie STREET_LAMP). */
function lampFlower(k: Kit, side: number, z: number) {
  const g = k.g;
  const hx = side * STREET_LAMP.x;
  const y0 = WALK_Y - 0.1;
  const top = STREET_LAMP.y + 0.55;
  const stem: P3[] = [[side * 5.0, y0, z], [side * 4.95, 1.8, z + 0.1], [side * 5.15, 4.2, z], [side * 5.0, 6.4, z - 0.06], [side * 4.5, top + 0.18, z], [side * 3.95, top + 0.1, z], [hx, top - 0.28, z]];
  g.use('rinde', { tint: 0x86a05a, scale: 0.8 }).tube(stem, 0.13, k.far ? 6 : 9, 0.035);
  if (!k.far) {
    const twist: P3[] = Array.from({ length: 19 }, (_, i) => {
      const t = (i / 18) * 5;
      const j = Math.min(4, Math.floor(t));
      const f = t - j;
      const [a, b] = [stem[j], stem[j + 1]];
      const r = 0.17 - i * 0.004;
      return [a[0] + (b[0] - a[0]) * f + Math.cos(i * 1.25) * r, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + Math.sin(i * 1.25) * r];
    });
    g.use('rinde', { tint: 0xa9b36c }).tube(twist, 0.035, 5, 0.02);
  }
  for (const [y, s] of [[1.3, 0.8], [2.9, 0.6], [4.9, 0.55]] as const) broadleaf(k, side * 5.05, y - 0.35, z + 0.05, s);
  // Kelch und Blüte
  const by = STREET_LAMP.y - 0.3;
  g.use('laub', { tint: 0x9cc060 }).lathe(hx, by + 0.38, z, [[0.24, 0], [0.2, 0.14], [0.09, 0.26], [0.03, 0.4]], 8, { smooth: 70 });
  g.use('glatt', { tint: 0xffc46a, emit: 0.5 }).lathe(hx, by, z, [[0.001, -0.16], [0.14, -0.1], [0.25, 0.08], [0.28, 0.24], [0.23, 0.4]], 10, { smooth: 90 });
  g.use('glatt', { tint: 0xff9a4a, emit: 0.36 });
  const m = k.far ? 5 : 8;
  for (let i = 0; i < m; i++) {
    const a = (i / m) * 6.2832;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const w = 0.13;
    const l: P3 = [hx + c * 0.24 - s * w, by + 0.3, z + s * 0.24 + c * w];
    const r: P3 = [hx + c * 0.24 + s * w, by + 0.3, z + s * 0.24 - c * w];
    const tip: P3 = [hx + c * 0.52, by - 0.02, z + s * 0.52];
    g.tri3(l, r, tip).tri3(r, l, tip);
  }
}

/** Leuchtpilze. */
const mushrooms = part((k: Kit, x: number, y: number, z: number, s: number, tint: number = 0x62ffe0) => {
  const g = k.g;
  for (let i = 0; i < 4; i++) {
    const [px, pz] = [x + k.r(-0.5, 0.5) * s, z + k.r(-0.5, 0.5) * s];
    const h = k.r(0.35, 0.8) * s;
    const r = h * k.r(0.42, 0.6);
    g.use('glatt', { tint: 0xe9e0c8 }).rod([px, y - 0.05, pz], [px, y + h, pz], r * 0.24, 6, r * 0.17);
    g.use('glatt', { tint, emit: 0.36, gloss: 0.4 }).lathe(px, y + h - 0.03 * s, pz, [[0.001, 0.0], [r * 0.9, -0.02 * s], [r, 0.05 * s], [r * 0.7, 0.22 * s], [0.001, 0.32 * s]], k.far ? 7 : 11, { smooth: 60 });
  }
});

/** Dichter Rand auf beiden Seiten: Unterholz, dann Riesen und Dickicht. */
const wild = part((k: Kit, side: number, clear: readonly [number, number] | null = null) => {
  const free = (t: number) => !clear || t < clear[0] || t > clear[1];
  for (let i = 0; i < 13; i++) {
    const t = ((i + k.r(0.1, 0.9)) / 13) * L;
    const x = side * k.r(5.7, 8.6);
    const q = k.rng();
    if (!free(t)) continue;
    if (q < 0.42) fern(k, x, land(x, t), -t, k.r(0.9, 1.5), k.r(0.2, 0.9));
    else if (q < 0.75) broadleaf(k, x, land(x, t) - 0.05, -t, k.r(0.8, 1.35));
    else orchid(k, x, land(x, t), -t, k.r(0.8, 1.1));
  }
  k.facade(side, 13.5, 0, L, land(13.5, 0) - 0.4);
  thicket(k, 0, 24, -4, 9.5);
  k.pop();
});

const tree = (k: Kit, x: number, t: number, h: number, w: number) => giant(k, x, land(x, t) - 0.1, -t, h, w);

/** Hängebrücke zwischen zwei Riesen, weit über dem Weg. */
function hangbridge(k: Kit, t: number) {
  const g = k.g;
  const y = (x: number) => 10.2 - 1.15 * (1 - (x / 9.4) ** 2);
  const n = k.far ? 14 : 34;
  g.use('holz', { tint: 0xc49a6a });
  for (let i = 0; i < n; i++) {
    const x = -9.2 + (18.4 * (i + 0.5)) / n;
    const w = (18.4 / n) * 0.42;
    g.box(x - w, y(x) - 0.05, -t - 0.6, x + w, y(x), -t + 0.6, '');
  }
  g.use('rinde', { tint: 0xb59a68 });
  for (const z of [-0.62, 0.62])
    for (const [dy, r] of [[-0.05, 0.05], [0.95, 0.045]] as const) {
      const pts: P3[] = [];
      for (let i = 0; i <= 10; i++) {
        const x = -9.4 + 1.88 * i;
        pts.push([x, y(x) + dy, -t + z]);
      }
      g.tube(pts, r, 6);
    }
  if (!k.far) for (const z of [-0.62, 0.62]) for (let x = -8.4; x < 9; x += 1.4) g.rod([x, y(x), -t + z], [x, y(x) + 0.95, -t + z], 0.018, 4);
  vines(k, -6.5, -3, 9.8, -t + 0.66, 1.6, 0.8);
  vines(k, 3, 6.5, 9.8, -t + 0.66, 1.6, 0.8);
}

/** Bach, der über einen Felsen in ein Becken am Weg fällt. */
const quelle = part((k: Kit, side: number) => {
  k.facade(side, 5.6, 3, 21, 0);
  const g = k.g;
  // Becken, in den Boden gelassen
  g.use('tempelstein', { tint: MOSSY, scale: 0.6 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    boulder(k, 9 + Math.cos(a) * 5.2, 0.12, -2.9 + Math.sin(a) * 2.1, k.r(0.5, 0.85), k.r(0.32, 0.5), k.r(0.4, 0.6));
  }
  pool(k, 4.2, 13.8, 0.27, -5.4, -1.0, 0x3cc0a8);
  lilies(k, 5, () => [k.r(5.4, 12.6), 0.28, k.r(-2.4, -1.4)]);
  k.pop();
  k.facade(side, 10.6, 3, 21, 0);
  cliff(k, 2.2, 6.6, -0.4, 6.6, 0.2, 2, 0.7, 0.8);
  cliff(k, 11.4, 16, -0.4, 6.2, 0.2, 5, 0.7, 0.8);
  cliff(k, 5.4, 12.6, -0.4, 5.6, -0.9, 7, 0.4, 0.3);
  k.g.use('fels', { tint: 0xf6f1e6 }).quad([1.6, 5.6, -0.6], [16.4, 5.6, -0.6], [16.4, 6.4, -6], [1.6, 6.4, -6]);
  waterfall(k, 6.6, 11.4, 0.3, 5.75, -0.4, 0.6);
  fern(k, 4.2, 6.4, -0.8, 1.3, 0.3);
  fern(k, 13.4, 6.1, -0.8, 1.4, 0.4);
  broadleaf(k, 14.6, 5.9, -1, 1.4);
  vines(k, 2.4, 6.2, 6.4, 0.7, 2.4, 0.9);
  vines(k, 11.8, 15.6, 6.0, 0.7, 2.2, 0.9);
  k.pop();
});

export function buildPfad(k: Kit, v: number) {
  k.second = 'lindeA';
  switch (v) {
    case 0:
      // zwei Riesen mit Hängebrücke
      wild(k, -1);
      wild(k, 1);
      tree(k, -10.4, 12, 19, 6.4);
      tree(k, 10.4, 12, 20, 6.6);
      hangbridge(k, 12.6);
      mushrooms(k, -5.7, WALK_Y, -3.2, 1);
      mushrooms(k, 5.9, WALK_Y, -20.6, 1.1, 0xffa0ff);
      palm(k, 7.6, land(7.6, 3), -3, 7.4, 2.8);
      palm(k, -7.8, land(-7.8, 21), -21, 8, 3);
      break;
    case 1:
      quelle(k, -1);
      wild(k, -1, [2, 22]);
      wild(k, 1);
      tree(k, 9.6, 8, 18, 6);
      stela(k, 6.8, WALK_Y - 0.05, -17, 2.9, 1.1, 0.09);
      palm(k, 7.8, land(7.8, 14), -14, 6.8, 2.8);
      break;
    case 2: {
      // überwucherte Ruine mit Götterkopf
      wild(k, -1, [6, 18]);
      wild(k, 1);
      k.facade(-1, 6.6, 0, L, WALK_Y);
      const g = k.g;
      g.use('tempelstein', { tint: MOSSY }).bevel(6.8, -0.2, -5, 17.2, 0.6, -0.3, 0.07, 'b', 0.6);
      idol(k, 12, 0.5, -2.9, 4.2, 0.08, 0x62ffe0);
      column(k, 8, 0.6, -1.4, 3.6, 0.38);
      column(k, 16, 0.6, -1.4, 1.7, 0.38, true);
      drum(k, 14.4, 0.55, -0.9, 0.36, 1.3, 0.5);
      vines(k, 10.4, 13.6, 4.7, -1.1, 1.6, 1);
      k.pop();
      tree(k, -13, 19, 18, 6);
      tree(k, 9.8, 15, 19, 6.2);
      mushrooms(k, 6.2, WALK_Y, -4.6, 1.2);
      mushrooms(k, -5.5, WALK_Y, -20.4, 0.9, 0xffc27a);
      break;
    }
    default:
      // Felsen, umgestürzter Stamm, Palmen
      wild(k, -1);
      wild(k, 1);
      boulder(k, 8.4, land(8.4, 9), -9, 2.3, 1.9, 2.0);
      boulder(k, 6.6, land(6.6, 11), -11.4, 0.9, 0.7, 0.8);
      boulder(k, -7.4, land(-7.4, 18), -18, 1.7, 1.4, 1.5);
      k.push(mat4.move(-8.6, 0.85, -8).multiply(mat4.rotY(0.5)).multiply(mat4.rotZ(Math.PI / 2)));
      k.g.use('rinde', { tint: 0xb6ab88, scale: 1.4 }).lathe(0, -4.6, 0, [[0.001, 0.12], [0.5, 0.0], [0.62, 0.06], [0.56, 4], [0.5, 9.2], [0.36, 9.3], [0.001, 9.0]], k.far ? 8 : 12, { smooth: 60 });
      k.pop();
      mushrooms(k, -6.4, 0.9, -6.6, 0.9);
      palm(k, -7.2, land(-7.2, 14), -14, 7.6, 3);
      palm(k, 7.4, land(7.4, 18), -18, 8.4, 3.1);
      palm(k, 8.8, land(8.8, 4), -4, 6.4, 2.7);
      tree(k, -11, 3, 18, 6);
  }
}

/** Übergang Hof ↔ Pfad: zwei verwitterte Torpfeiler, dahinter wird es grün. */
export function buildPfadEdge(k: Kit, into: boolean) {
  k.second = 'lindeA';
  const t = into ? 7 : 17;
  for (const s of [-1, 1]) {
    wild(k, s);
    const g = k.g;
    const [a, b] = s > 0 ? [5.2, 7.0] : [-7.0, -5.2];
    g.use('tempelstein', { tint: MOSSY });
    g.bevel(a - 0.2, 0, -t - 1.1, b + 0.2, 0.8, -t + 1.1, 0.07, 'b', 0.55).bevel(a, 0.8, -t - 0.9, b, 6.6, -t + 0.9, 0.07, 'b');
    g.use('relief', { tint: PALE, scale: 0.8 });
    g.quad([a + 0.15, 1.2, -t + 0.93], [b - 0.15, 1.2, -t + 0.93], [b - 0.15, 5.6, -t + 0.93], [a + 0.15, 5.6, -t + 0.93]);
    g.quad([b - 0.15, 1.2, -t - 0.93], [a + 0.15, 1.2, -t - 0.93], [a + 0.15, 5.6, -t - 0.93], [b - 0.15, 5.6, -t - 0.93]);
    g.use('tempelstein', { tint: STONE, scale: 0.7 }).bevel(a - 0.3, 6.6, -t - 1.2, b + 0.3, 7.2, -t + 1.2, 0.07, '', 0.75).bevel(a + 0.1, 7.2, -t - 0.8, b - 0.1, 8.0, -t + 0.8, 0.07, 'b');
    vines(k, a, b, 6.7, -t + 1.0, 2.8, 1.3);
    tree(k, s * 11, into ? 17 : 6, 17, 5.8);
    palm(k, s * 8.2, land(8.2, 12), -12 - s * 2, 7.2, 2.9);
  }
  garland(k, [-6, 8.0, -t], [6, 8.0, -t], 0.35, 0.8);
  undergrowth(k, 8, () => {
    const s = k.chance(0.5) ? 1 : -1;
    const x = s * k.r(5.6, 7.6);
    const u = k.r(1, 23);
    return [x, land(x, u), -u];
  }, 0.9);
  facing(k, 'bluete', [5.6, WALK_Y + 0.4, -t + 1.6], norm(0, 0.3, 1), 0.4, 0, [0, 0.8, 0.5], 0xff7fb0, [0.5, 0.5, 1, 1], 0.1, 0.6);
}
