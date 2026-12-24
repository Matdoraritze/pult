// Bauteile der Tempelstadt: Mauerwerk, Säulen, Stelen, Götterköpfe, Feuerschalen, Stufenpyramiden, Wasserfälle, Fels –
// und die Pflanzen des Dschungels. Alle Maße in Metern; „Front“ zeigt wie bei den Fassaden nach +z.
import { STREET_LAMP } from '../../config';
import { mat4, type P2, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import { crown, each, facing, norm } from './nature';
import { EDGE, FRONT, L, WALK_Y } from './street';

export const STONE = 0xf3eddd;
export const PALE = 0xfff6e2;
export const MOSSY = 0xcfdcb4;
export const JADE = 0x2fa88c;
export const GOLD = { metal: 1, tint: 0xf2c25c, gloss: 0.45 } as const;
const JUNGLE = [0xffffff, 0xeaf2cf, 0xd6e8c0, 0xf4efc4];
export const ORCHIDS = [0xff7fb0, 0xffb34d, 0xffffff, 0xc58bff, 0xff6a5a];

/** Weiches Rauschen −1…1, ohne Zufall (beide Fassungen gleich). */
export const wobble = (x: number, y: number, s = 0) => Math.sin(x * 1.31 + s * 7.1 + 1.7 * Math.sin(y * 0.83 + s)) * 0.5 + Math.sin(y * 1.73 - s * 3.3 + 1.3 * Math.sin(x * 0.71 + s * 2.1)) * 0.35 + Math.sin(x * 3.1 + y * 2.7 + s * 5.0) * 0.15;

// ---------------------------------------------------------------- Pflanzen

/** Gebogener Wedel aus drei Stücken: Ansatz p, Richtung a, Länge len, Anstieg rise, Durchhang drop. */
function frond(k: Kit, p: P3, a: number, len: number, rise: number, drop: number, w: number, tint: number, ao: number, sway: number) {
  const g = k.leaf;
  const [u0, v0, u1, v1] = [0, 0.5, 0.5, 1];
  const e = 0.004;
  g.raw(0, sway, 0.8, k.rng(), tint);
  const ca = Math.cos(a);
  const sa = -Math.sin(a);
  const n = 3;
  const at = (i: number, s: number) => {
    const t = i / n;
    const r = len * t * (1 - 0.12 * t);
    const y = rise * t - drop * t * t;
    const slope = (rise - 2 * drop * t) / len;
    // die Fiedern hängen seitlich etwas herab
    const side = s * w * 0.5;
    return g.vert(p[0] + ca * r - sa * side, p[1] + y - Math.abs(side) * 0.22, p[2] + sa * r + ca * side, -ca * slope + -sa * s * 0.3, 1, -sa * slope + ca * s * 0.3, ca, slope, sa, u0 + e + (u1 - u0 - 2 * e) * t, (v0 + v1) / 2 + s * ((v1 - v0) / 2 - e), ao * (0.55 + 0.45 * Math.min(1, t * 2)));
  };
  for (let i = 0; i < n; i++) {
    const [a0, b0, c0] = [at(i, -1), at(i, 0), at(i, 1)];
    const [a1, b1, c1] = [at(i + 1, -1), at(i + 1, 0), at(i + 1, 1)];
    g.tri(a0, a1, b1).tri(a0, b1, b0).tri(b0, b1, c1).tri(b0, c1, c0);
  }
}

/** Palme: gebogener Stamm mit Ringen, Krone aus Wedeln, Kokosnüsse. */
export const palm = part((k: Kit, x: number, y: number, z: number, h: number, w: number, lean: number = 0.9) => {
  const g = k.g;
  const a = k.r(0, 6.28);
  const lx = Math.cos(a) * lean;
  const lz = Math.sin(a) * lean;
  const tint = k.pick(JUNGLE);
  const path: P3[] = [];
  const n = k.plain ? 2 : k.far ? 4 : 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    path.push([x + lx * t * t, y - 0.1 + (h + 0.1) * t, z + lz * t * t]);
  }
  const top = path[n];
  g.use('rinde', { tint: 0xd8c8a6, scale: 0.7 }).tube(path, 0.09 + h * 0.014, k.plain ? 5 : 8, 0.075 + h * 0.004);
  if (!k.far) for (let i = 1; i < 9; i++) {
    const t = i / 9;
    g.lathe(x + lx * t * t, y + h * t, z + lz * t * t, [[0.09 + h * 0.014 * (1 - t) + 0.012, -0.04], [0.115 + h * 0.014 * (1 - t), 0.0], [0.08 + h * 0.013 * (1 - t), 0.05]], 8, { smooth: 60 });
  }
  const m = k.plain ? 7 : 11;
  for (let i = 0; i < m; i++) {
    const up = i % 3;
    frond(k, [top[0], top[1] + 0.05, top[2]], i * 2.39996 + k.r(-0.15, 0.15), w * k.r(0.9, 1.1), w * [0.62, 0.3, 0.05][up], w * [0.62, 0.72, 0.66][up], w * 0.62, tint, [1, 0.86, 0.7][up], 0.5);
  }
  if (k.plain) return;
  g.use('lack', { tint: 0x7a5a2c, gloss: 0.1 });
  for (let i = 0; i < 4; i++) g.lathe(top[0] + Math.cos(i * 1.6) * 0.17, top[1] - 0.32, top[2] + Math.sin(i * 1.6) * 0.17, [[0.001, 0], [0.1, 0.05], [0.12, 0.14], [0.06, 0.24], [0.001, 0.26]], 6, { smooth: 90 });
});

/** Baumfarn oder junger Palmbusch: kurzer Stamm, Wedel dicht über dem Boden. */
export const fern = part((k: Kit, x: number, y: number, z: number, w: number, h: number = 0.3, tint: number = k.pick(JUNGLE)) => {
  if (h > 0.5) k.g.use('rinde', { tint: 0x9a8a68 }).rod([x, y - 0.05, z], [x, y + h, z], 0.09, k.far ? 5 : 7, 0.07);
  const m = k.plain ? 6 : 9;
  for (let i = 0; i < m; i++) frond(k, [x, y + h, z], i * 2.39996 + k.r(-0.2, 0.2), w * k.r(0.85, 1.1), w * [0.95, 0.6, 0.3][i % 3], w * [0.8, 0.8, 0.55][i % 3], w * 0.5, tint, [1, 0.88, 0.72][i % 3], 0.4);
});

/** Staude mit eingeschnittenen Riesenblättern. */
export const broadleaf = part((k: Kit, x: number, y: number, z: number, s: number, tint: number = k.pick(JUNGLE)) => {
  const m = k.plain ? 2 : 3;
  for (let i = 0; i < m; i++) {
    const a = (i / m) * Math.PI + k.r(-0.3, 0.3);
    const c = Math.cos(a) * s;
    const q = Math.sin(a) * s;
    const t = k.r(-0.12, 0.12) * s;
    k.card('riesen', [x + t, y + s * 0.74, z - 0.12 * s * i], [c, 0, q], [q * 0.18, s * 0.86, -c * 0.18], norm(-q * 0.3, 0.8, Math.abs(c) * 0.5), tint, [0.4, 0.4, 1, 1], 0.32, 0.9);
  }
});

/** Hängende Lianen an einer Kante (Oberkante yTop, Länge len). */
export const vines = part((k: Kit, x0: number, x1: number, yTop: number, z: number, len: number, dense: number = 1) => {
  const n = Math.max(1, Math.round((x1 - x0) * 0.85 * dense));
  each(k, n, (i) => i % 2 === 0, (i) => {
    const x = x0 + ((i + k.r(0.2, 0.8)) / n) * (x1 - x0);
    const h = len * k.r(0.55, 1);
    const w = Math.min(0.75, h * 0.5) * k.r(0.8, 1.2);
    k.card('liane', [x, yTop - h / 2, z + k.r(0.02, 0.12)], [w, 0, k.r(-0.15, 0.15)], [0, h / 2, 0], [k.r(-0.2, 0.2), 0.3, 0.94], k.pick(JUNGLE), [0.75, 0.75, 1, 1], 0.12, 0.7);
  });
});

/** Schwebende Lianengirlande zwischen zwei Punkten mit herabhängenden Ranken. */
export const garland = part((k: Kit, a: P3, b: P3, sag: number, len: number = 1.4) => {
  const pts: P3[] = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
  }
  k.g.use('rinde', { tint: 0x7f8a4e }).tube(pts, 0.055, 6, 0.045);
  for (let i = 1; i < n; i++) {
    const h = len * k.r(0.5, 1.1);
    const p = pts[i];
    k.card('liane', [p[0], p[1] - h / 2 + 0.06, p[2] + 0.02], [k.r(0.42, 0.6), 0, k.r(-0.2, 0.2)], [0, h / 2, 0], [0, 0.35, 0.94], k.pick(JUNGLE), [0.75, 0.75, 1, 1], 0.2, 0.9);
  }
});

/** Urwaldriese: Brettwurzeln, hoher Stamm, breite Schirmkrone mit Lianen. */
export const giant = part((k: Kit, x: number, y: number, z: number, h: number, w: number, tint: number = k.pick(JUNGLE)) => {
  const g = k.g;
  const r = h * 0.034 + 0.12;
  const bend = k.r(-0.5, 0.5);
  g.use('rinde', { tint: 0xc9bda0, scale: 1.6 });
  const n = k.plain ? 5 : k.far ? 7 : 11;
  g.lathe(x, y - 0.1, z, [[r * 1.7, 0], [r * 1.15, h * 0.07], [r, h * 0.16]], n, { smooth: 90, aoLow: 0.5 });
  g.tube([[x, y + h * 0.13, z], [x + bend * 0.3, y + h * 0.4, z], [x + bend, y + h * 0.72, z + bend * 0.3]], r * 1.03, n, r * 0.62);
  // Brettwurzeln: zwei Seiten und ein schmaler Rücken
  const m = k.plain ? 3 : 6;
  for (let i = 0; i < m; i++) {
    const a = (i / m) * 6.283 + 0.4 + k.r(-0.2, 0.2);
    const out = r * k.r(3.1, 4.3);
    const up = h * k.r(0.13, 0.2);
    k.push(mat4.move(x, y - 0.06, z).multiply(mat4.rotY(a)));
    const t = 0.055 + r * 0.05;
    const P: P2[] = [[r * 0.8, up], [r * 1.5, up * 0.42], [out * 0.7, up * 0.12], [out, 0]];
    for (let j = 0; j < P.length - 1; j++) {
      const [x0, y0] = P[j];
      const [x1, y1] = P[j + 1];
      const [t0, t1] = [t * (1 - j * 0.12), t * (1 - (j + 1) * 0.12)];
      g.quad([x0, 0, t0 * 1.6], [x1, 0, t1 * 1.6], [x1, y1, t1], [x0, y0, t0], [0.45, 0.6, 1, 1]);
      g.quad([x1, 0, -t1 * 1.6], [x0, 0, -t0 * 1.6], [x0, y0, -t0], [x1, y1, -t1], [0.6, 0.45, 1, 1]);
      g.quad([x0, y0, t0], [x1, y1, t1], [x1, y1, -t1], [x0, y0, -t0]);
    }
    k.pop();
  }
  // Äste und Krone
  const cy = y + h * 0.84;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + k.r(-0.3, 0.3);
    const e = w * k.r(0.55, 0.7);
    const to: P3 = [x + bend + Math.cos(a) * e, cy + k.r(-0.3, 0.5), z + Math.sin(a) * e];
    if (i % 2 === 0 || !k.plain) g.rod([x + bend * 0.86, y + h * k.r(0.58, 0.68), z + bend * 0.2], to, r * 0.42, k.far ? 5 : 7, 0.05);
    crown(k, to[0], to[1] + h * 0.03, to[2], w * 0.5, h * 0.085, w * 0.5, tint, 15, 0.35);
    if (!k.plain) {
      const l = h * k.r(0.16, 0.34);
      k.card('liane', [to[0], to[1] - l / 2, to[2]], [0.6, 0, k.r(-0.3, 0.3)], [0, l / 2, 0], [0, 0.4, 0.9], tint, [0.7, 0.7, 1, 1], 0.35, 0.9);
    }
  }
  crown(k, x + bend, cy + h * 0.075, z, w * 0.72, h * 0.12, w * 0.72, tint, 26, 0.35);
});

/** Blühender Busch aus Orchideen. */
export const orchid = part((k: Kit, x: number, y: number, z: number, s: number, color: number = k.pick(ORCHIDS)) => {
  each(k, 5, (i) => i % 2 === 0, (i) => {
    const a = i * 2.4;
    const q = s * 0.42;
    facing(k, 'bluete', [x + Math.cos(a) * q, y + s * 0.42, z + Math.sin(a) * q], norm(Math.cos(a) * 0.6, 0.35, Math.sin(a) * 0.4 + 0.5), s * 0.5, k.r(-0.2, 0.2), norm(Math.cos(a) * 0.4, 0.9, 0.4), color, [0.5, 0.5, 1, 1], 0.12, 0.6);
  });
});

/** Dichte Dschungelwand im Hintergrund (schlicht): Front bei z = 0 der Fassade, x0–x1. */
export const thicket = part((k: Kit, x0: number, x1: number, z: number, h: number) => {
  k.simple(() => {
    const n = Math.round((x1 - x0) / 4.2);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) / n) * (x1 - x0) + k.r(-0.7, 0.7);
      const q = h * k.r(0.8, 1.15);
      crown(k, x, q * 0.62, z - k.r(1, 3), 3.4, q * 0.4, 2.6, [0xa9c48a, 0xc2d49a, 0x8fb07a][i % 3], 22, 0.25);
      crown(k, x + k.r(-1.5, 1.5), q * 0.22, z + k.r(-0.4, 0.6), 2.6, q * 0.26, 1.7, 0x86a070, 13, 0.15);
      if (i % 2) k.g.use('rinde', { tint: 0x8d836a }).rod([x, -0.2, z - 1.6], [x, q * 0.6, z - 1.6], 0.22, 5, 0.14);
    }
    for (let i = 0; i < n / 2; i++) palm(k, x0 + ((i + k.r(0.2, 0.8)) / (n / 2)) * (x1 - x0), -0.2, z - k.r(0, 2.4), h * k.r(0.95, 1.3), 2.6);
  });
});

/** Bewuchs am Boden: Farne, Riesenblätter, Orchideen, Gras – Stellen kommen aus place. */
export const undergrowth = part((k: Kit, n: number, place: () => P3, s: number = 1) => {
  for (let i = 0; i < n; i++) {
    const [x, y, z] = place();
    const q = k.rng();
    if (q < 0.34) fern(k, x, y, z, s * k.r(0.6, 1));
    else if (q < 0.62) broadleaf(k, x, y - 0.04, z, s * k.r(0.55, 0.9));
    else if (q < 0.78) orchid(k, x, y, z, s * k.r(0.6, 0.9));
    else k.card('gras', [x, y + s * 0.42, z], [s * 0.55, 0, k.r(-0.2, 0.2)], [0, s * 0.46, 0], [0, 1, 0.25], k.pick(JUNGLE), [0.5, 0.5, 1, 1], 0.2, 0.8);
  }
});

// ---------------------------------------------------------------- Fels und Wasser

/** Findling mit Moos. */
export const boulder = part((k: Kit, x: number, y: number, z: number, rx: number, ry: number, rz: number, tint: number = 0xf4f0e4) => {
  const s = k.r(0, 40);
  const [nu, nv] = k.plain ? [7, 4] : k.far ? [9, 5] : [14, 8];
  k.g.use('fels', { tint, scale: 0.55 }).grid(
    nu,
    nv,
    (u, v) => {
      const a = u * Math.PI * 2;
      const t = -0.42 + v * (Math.PI / 2 + 0.42);
      const c = Math.cos(t);
      const q = 1 + 0.16 * wobble(Math.cos(a) * 2.2 + s, Math.sin(a) * 2.2 + t * 2.4, s) * (v < 1 ? 1 : 0);
      return [x + Math.cos(a) * c * rx * q, y + Math.sin(t) * ry * q, z - Math.sin(a) * c * rz * q];
    },
    (_u, v) => 0.5 + 0.5 * Math.min(1, v * 2.2),
  );
});

/**
 * Felswand entlang x (Front +z) mit Bändern und Vorsprüngen. depth(x, y) schiebt sie zusätzlich vor. Die Ränder
 * bei x0 und x1 bleiben gleichmäßig, damit Abschnitte aneinanderpassen.
 */
export function cliff(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, seed: number, amp = 1.2, back = 1.4, tint = 0xf6f1e6) {
  const w = x1 - x0;
  const h = y1 - y0;
  const nu = Math.max(4, Math.round(w / (k.far ? 3 : 1.6)));
  const nv = Math.max(3, Math.round(h / (k.far ? 3 : 1.5)));
  k.g.use('fels', { tint }).grid(
    nu,
    nv,
    (u, v) => {
      const x = x0 + w * u;
      const y = y0 + h * v;
      const edge = Math.min(1, Math.min(u, 1 - u) * w * 0.4);
      const bank = 0.35 * Math.sin(y * 1.15 + 0.6 * Math.sin(x * 0.4 + seed));
      return [x, y, z - back * v + amp * (edge * wobble(x * 0.42, y * 0.55, seed) + bank * 0.6)];
    },
    (_u, v) => 0.62 + 0.38 * Math.min(1, v * 2.5),
  );
}

/** Wasserfall: Vorderseite +z, oben über die Kante gebogen. */
export function waterfall(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, lip = 0.5, spray = true) {
  const g = k.water;
  const h = y1 - y0;
  const nx = Math.max(2, Math.round((x1 - x0) / 1.2));
  // Bahn: Kante, Bogen, freier Fall
  const path: P2[] = [[-lip * 1.6, 0.03], [-lip * 0.4, 0.0], [lip * 0.35, -0.18], [lip * 0.8, -0.8], [lip * 1.05, -h * 0.5], [lip * 1.2, -h]];
  const rows: number[][] = [];
  let len = 0;
  path.forEach(([dz, dy], j) => {
    if (j) len += Math.hypot(dz - path[j - 1][0], dy - path[j - 1][1]);
    g.raw(0, 1, Math.max(0, 1 + dy / h), 0, 0x6fd0c8);
    const [pz, py] = path[Math.max(0, j - 1)];
    const [qz, qy] = path[Math.min(path.length - 1, j + 1)];
    const l = Math.hypot(qz - pz, qy - py) || 1;
    const row: number[] = [];
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      const bulge = 0.12 * Math.sin(x * 2.3 + j) * Math.min(1, j / 2);
      row.push(g.vert(x, y1 + dy, z + dz + bulge, 0, (qz - pz) / l, -(qy - py) / l, 1, 0, 0, x - x0, len, 1));
    }
    rows.push(row);
  });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) g.tri(rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]).tri(rows[j + 1][i], rows[j][i + 1], rows[j][i]);
  if (spray) {
    const w = x1 - x0;
    k.puff('gischt', (x0 + x1) / 2, y0 - 0.1, z + lip * 1.6, w * 1.3 + 1, Math.min(2.6, 0.7 + h * 0.3));
    k.puff('gischt', (x0 + x1) / 2 + w * 0.2, y0 - 0.1, z + lip * 2.6, w * 1.1 + 0.8, Math.min(1.8, 0.5 + h * 0.2));
  }
}

/** Wasserspiegel zwischen x0–x1 und z0 (hinten) – z1 (vorn). */
export function pool(k: Kit, x0: number, x1: number, y: number, z0: number, z1: number, tint = 0x3fb7a6) {
  k.water.raw(0, 0, 0, 0, tint).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
}

/** Seerosen: flache Blätter, einzelne Blüten. */
export const lilies = part((k: Kit, n: number, place: () => P3) => {
  const g = k.g;
  for (let i = 0; i < n; i++) {
    const [x, y, z] = place();
    const r = k.r(0.28, 0.55);
    const a = k.r(0, 6.28);
    const seg = k.far ? 6 : 10;
    g.use('laub', { tint: k.pick([0x9fc46a, 0x86b45c, 0xb4cc78]), gloss: 0.3, scale: 0.8 });
    for (let j = 0; j < seg - 1; j++) {
      const p = (q: number): P3 => [x + Math.cos(a + (q / seg) * 6.283) * r, y + 0.03 + 0.015 * (q % 2), z - Math.sin(a + (q / seg) * 6.283) * r];
      g.tri3([x, y + 0.02, z], p(j), p(j + 1));
    }
    if (i % 3 === 0) {
      const c = k.pick([0xffc7dd, 0xffffff, 0xffd37a]);
      g.use('glatt', { tint: c });
      const m = k.far ? 5 : 8;
      for (let ring = 0; ring < (k.far ? 1 : 2); ring++)
        for (let j = 0; j < m; j++) {
          const b = ((j + ring * 0.5) / m) * 6.283;
          const [q, h] = ring ? [0.09, 0.2] : [0.17, 0.13];
          const wide = 0.075;
          const tip: P3 = [x + Math.cos(b) * q, y + 0.05 + h, z + Math.sin(b) * q];
          const l: P3 = [x + Math.cos(b - 0.5) * wide, y + 0.05, z + Math.sin(b - 0.5) * wide];
          const o: P3 = [x + Math.cos(b + 0.5) * wide, y + 0.05, z + Math.sin(b + 0.5) * wide];
          g.tri3(l, tip, o).tri3(o, tip, l);
        }
    }
  }
});

// ---------------------------------------------------------------- Mauerwerk

/** Feuer: Flamme aus dem Shader über glühender Kohle. */
export function fire(k: Kit, x: number, y: number, z: number, s = 1) {
  k.g.use('glatt', { tint: 0xff8a34, emit: 0.55 }).lathe(x, y - 0.03 * s, z, [[0.2 * s, 0], [0.12 * s, 0.07 * s], [0.001, 0.1 * s]], 8, { smooth: 90 });
  k.puff('flamme', x, y - 0.02 * s, z, 0.72 * s, 1.05 * s);
}

/** Schale mit Feuer auf einem Sockel. */
export const brazier = part((k: Kit, x: number, y: number, z: number, h: number = 1.1, s: number = 1) => {
  const g = k.g;
  g.use('tempelstein', { tint: PALE, scale: 0.5 });
  g.bevel(x - 0.36 * s, y, z - 0.36 * s, x + 0.36 * s, y + 0.2, z + 0.36 * s, 0.03, 'b', 0.55);
  g.lathe(x, y + 0.2, z, [[0.24 * s, 0], [0.15 * s, 0.1], [0.13 * s, h - 0.5], [0.2 * s, h - 0.36]], 10, { smooth: 40, aoLow: 0.7 });
  g.lathe(x, y + h - 0.2, z, [[0.18 * s, -0.02], [0.42 * s, 0.14], [0.47 * s, 0.26], [0.4 * s, 0.27], [0.34 * s, 0.16], [0.001, 0.12]], 12, { smooth: 40 });
  if (!k.far) g.use('metall', GOLD).lathe(x, y + h - 0.02, z, [[0.45 * s, 0], [0.475 * s, 0.03], [0.48 * s, 0.07]], 12);
  fire(k, x, y + h + 0.0, z, s * 0.95);
});

/**
 * Feuerschale über der Straße (Lage wie STREET_LAMP: Das Licht dazu rechnet der Shader). Ein Steinpfeiler mit
 * Kragsteinen, daran hängt die Schale an Ketten.
 */
export function skyfire(k: Kit, side: number, z: number, y = WALK_Y) {
  const g = k.g;
  const px = side * 4.72;
  const hx = side * STREET_LAMP.x;
  const lo = (a: number, b: number) => [Math.min(side * a, side * b), Math.max(side * a, side * b)] as const;
  g.use('tempelstein', { tint: STONE, scale: 0.55 });
  g.bevel(px - 0.42, y - 0.1, z - 0.42, px + 0.42, y + 0.42, z + 0.42, 0.04, 'b', 0.5);
  g.bevel(px - 0.33, y + 0.42, z - 0.33, px + 0.33, y + 0.6, z + 0.33, 0.04, 'b');
  // Schaft: vorn und hinten Reliefs
  g.use('relief', { tint: PALE, scale: 0.44 });
  g.bevel(px - 0.24, y + 0.6, z - 0.24, px + 0.24, y + 6.5, z + 0.24, 0.035, 'bt');
  g.use('metall', GOLD);
  for (const h of [2.3, 4.6]) g.box(px - 0.262, y + h, z - 0.262, px + 0.262, y + h + 0.07, z + 0.262, 'b');
  g.use('tempelstein', { tint: STONE, scale: 0.55 });
  g.bevel(px - 0.34, y + 6.5, z - 0.34, px + 0.34, y + 6.8, z + 0.34, 0.04, '', 0.8);
  let [a, b] = lo(5.05, 4.2);
  g.bevel(a, y + 6.8, z - 0.26, b, y + 7.12, z + 0.26, 0.04, '', 0.85);
  [a, b] = lo(5.05, 3.42);
  g.bevel(a, y + 7.12, z - 0.22, b, y + 7.42, z + 0.22, 0.04, '', 0.85);
  // Kopf der Auskragung
  g.use('metall', GOLD).bevel(Math.min(side * 3.36, side * 3.46), y + 7.08, z - 0.24, Math.max(side * 3.36, side * 3.46), y + 7.46, z + 0.24, 0.03);
  const by = STREET_LAMP.y - 0.36;
  g.use('lack', { tint: 0x33302a, gloss: 0.4 });
  for (let i = 0; i < 3; i++) {
    const w = (i / 3) * 6.283 + 0.5;
    g.rod([hx + Math.cos(w) * 0.3, by + 0.18, z + Math.sin(w) * 0.3], [hx, y + 7.13, z], 0.014, 4);
  }
  g.use('metall', { metal: 1, tint: 0xc9893a, gloss: 0.25 });
  g.lathe(hx, by, z, [[0.001, -0.1], [0.16, -0.06], [0.3, 0.08], [0.34, 0.2], [0.29, 0.2], [0.001, 0.1]], 12, { smooth: 50 });
  fire(k, hx, by + 0.2, z, 0.62);
}

/** Säule aus Trommeln: Sockel, Schaft mit Reliefband, Kapitell. broken: abgebrochen in dieser Höhe. */
export const column = part((k: Kit, x: number, y: number, z: number, h: number, r: number = 0.42, broken: boolean = false) => {
  const g = k.g;
  const s = r / 0.42;
  g.use('tempelstein', { tint: STONE, scale: 0.6 });
  g.bevel(x - r * 1.5, y, z - r * 1.5, x + r * 1.5, y + 0.3 * s, z + r * 1.5, 0.04, 'b', 0.55);
  g.lathe(x, y + 0.3 * s, z, [[r * 1.3, 0], [r * 1.3, 0.12 * s], [r, 0.24 * s]], 12, { smooth: 30 });
  const y0 = y + 0.54 * s;
  const y1 = broken ? y + h : y + h - 0.62 * s;
  const band = Math.min(1.1 * s, (y1 - y0) * 0.4);
  g.lathe(x, y0, z, [[r, 0], [r * 0.97, (y1 - y0 - band) * 0.55]], 12);
  g.use('relief', { tint: PALE, scale: (band / 2) * 0.98 });
  g.lathe(x, y0 + (y1 - y0 - band) * 0.55, z, [[r * 1.04, 0], [r * 1.04, band]], 12);
  g.use('tempelstein', { tint: STONE, scale: 0.6 });
  g.lathe(x, y0 + (y1 - y0 - band) * 0.55 + band, z, [[r * 1.04, 0], [r * 0.96, 0.02], [r * 0.93, (y1 - y0 - band) * 0.45]], 12);
  if (broken) {
    // schräger Bruch
    const seg = 10;
    const p = (i: number): P3 => {
      const a = (i / seg) * 6.283;
      return [x + Math.cos(a) * r * 0.93, y1 + 0.16 * Math.sin(a + 1) + 0.05 * Math.sin(a * 3), z - Math.sin(a) * r * 0.93];
    };
    for (let i = 0; i < seg; i++) {
      const [a, b] = [p(i), p(i + 1)];
      g.quad([a[0], y1 - 0.24, a[2]], [b[0], y1 - 0.24, b[2]], b, a);
      g.tri3([x, y1 + 0.03, z], a, b);
    }
    return;
  }
  g.lathe(x, y1, z, [[r * 0.93, 0], [r * 1.25, 0.18 * s], [r * 1.32, 0.3 * s]], 12, { smooth: 40 });
  g.bevel(x - r * 1.45, y1 + 0.3 * s, z - r * 1.45, x + r * 1.45, y + h, z + r * 1.45, 0.04, '', 0.75);
});

/** Umgestürzte Säulentrommel. */
export function drum(k: Kit, x: number, y: number, z: number, r: number, len: number, rot: number) {
  k.push(mat4.move(x, y + r * 0.94, z).multiply(mat4.rotY(rot)).multiply(mat4.rotZ(Math.PI / 2)));
  k.g.use('tempelstein', { tint: MOSSY, scale: 0.6 }).lathe(0, -len / 2, 0, [[0.001, 0], [r * 0.96, 0.0], [r, 0.05], [r, len - 0.05], [r * 0.96, len], [0.001, len]], 12, { smooth: 30 });
  k.pop();
}

/** Stele: aufrechte Platte mit Relief und gerundetem Kopf, Front +z. */
export const stela = part((k: Kit, x: number, y: number, z: number, h: number, w: number = 1.1, lean: number = 0) => {
  const g = k.g;
  k.push(mat4.move(x, y, z).multiply(mat4.rotZ(lean)));
  g.use('tempelstein', { tint: STONE, scale: 0.6 }).bevel(-w * 0.72, -0.15, -0.36, w * 0.72, 0.26, 0.36, 0.05, 'b', 0.5);
  const d = 0.17;
  const top: P2[] = [[-w / 2, h * 0.84], [-w * 0.4, h * 0.94], [-w * 0.18, h], [w * 0.18, h], [w * 0.4, h * 0.94], [w / 2, h * 0.84]];
  g.box(-w / 2, 0.2, -d, w / 2, h * 0.84, d, 'btf', 0.6);
  for (let i = 0; i < 5; i++) g.quad([top[i + 1][0], top[i + 1][1], d], [top[i + 1][0], top[i + 1][1], -d], [top[i][0], top[i][1], -d], [top[i][0], top[i][1], d]);
  g.poly([[w / 2, h * 0.84, -d], [-w / 2, h * 0.84, -d], ...top.slice(1, 5).map((p) => [p[0], p[1], -d] as P3)]);
  g.use('relief', { tint: PALE, scale: w / 2 }).quad([-w / 2, 0.2, d], [w / 2, 0.2, d], [w / 2, h * 0.84, d], [-w / 2, h * 0.84, d], [0.6, 0.6, 1, 1]);
  g.poly([[-w / 2, h * 0.84, d], [w / 2, h * 0.84, d], ...[...top].reverse().slice(1, 5).map((p) => [p[0], p[1], d] as P3)]);
  k.pop();
});

/** Riesiger Steinkopf (Front +z): Stirnband, Augen mit Glut, breite Nase, Ohrscheiben. s = Höhe in m. */
export const idol = part((k: Kit, x: number, y: number, z: number, s: number, rot: number = 0, eye: number = 0x3ff0dc) => {
  const g = k.g;
  k.at(x, y, z, rot, s / 3);
  g.use('tempelstein', { tint: 0xe9e4d2, scale: 0.8 });
  const nu = k.far ? 10 : 20;
  const nv = k.far ? 8 : 14;
  // Schädel: gerundeter Block
  const box = (a: number, e: number) => Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), e);
  const boz = (a: number, e: number) => Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), e);
  g.grid(
    nu,
    nv,
    (u, v) => {
      const a = u * Math.PI * 2;
      const t = -0.5 + v * (Math.PI / 2 + 0.5);
      const c = Math.pow(Math.max(0, Math.cos(t)), 0.45);
      const jaw = 1 - 0.13 * Math.max(0, 0.35 - v) / 0.35;
      return [box(a, 0.62) * c * 1.18 * jaw, 1.15 + (Math.sin(t) < 0 ? Math.sin(t) * 2.4 : Math.pow(Math.sin(t), 0.8) * 1.85), -boz(a, 0.62) * c * 1.12];
    },
    (_u, v) => 0.5 + 0.5 * Math.min(1, v * 2),
  );
  // Stirnband mit Goldscheibe
  g.use('relief', { tint: PALE, scale: 0.3 });
  g.bevel(-1.27, 2.02, -0.9, 1.27, 2.52, 1.24, 0.08, '', 0.8);
  g.use('metall', GOLD);
  k.push(mat4.move(0, 2.28, 1.24).multiply(mat4.rotX(Math.PI / 2)));
  g.lathe(0, 0, 0, [[0.3, 0], [0.3, 0.05], [0.24, 0.08], [0.2, 0.05], [0.001, 0.09]], k.far ? 8 : 16);
  k.pop();
  g.use('tempelstein', { tint: STONE, scale: 0.7 });
  // Brauen, Nase, Lippen, Kinn
  for (const q of [-1, 1]) {
    g.bevel(Math.min(q * 0.16, q * 1.0), 1.74, 1.0, Math.max(q * 0.16, q * 1.0), 1.96, 1.3, 0.07, 'k');
    g.bevel(Math.min(q * 0.98, q * 1.36), 0.95, -0.12, Math.max(q * 0.98, q * 1.36), 1.95, 0.5, 0.08);
    g.bevel(Math.min(q * 0.34, q * 0.98), 0.62, 0.98, Math.max(q * 0.34, q * 0.98), 1.16, 1.2, 0.1, 'k');
  }
  g.strip(-0.27, 0.27, [[1.02, 0.86], [1.52, 0.92], [1.48, 1.12], [1.26, 1.74], [1.0, 1.8]], { smooth: 40, caps: true });
  g.bevel(-0.36, 0.84, 1.04, 0.36, 1.08, 1.36, 0.07, 'k');
  g.bevel(-0.56, 0.5, 1.0, 0.56, 0.68, 1.3, 0.07, 'k').bevel(-0.5, 0.26, 1.0, 0.5, 0.46, 1.27, 0.07, 'k');
  // Augen: dunkle Höhle, glühende Iris
  g.use('glatt', { tint: 0x2a2f2a });
  for (const q of [-1, 1]) g.box(q * 0.58 - 0.33, 1.3, 1.0, q * 0.58 + 0.33, 1.72, 1.09, 'k');
  g.use('glatt', { tint: eye, emit: 0.55, gloss: 0.5 });
  for (const q of [-1, 1]) {
    k.push(mat4.move(q * 0.56, 1.5, 1.08).multiply(mat4.rotX(Math.PI / 2)));
    g.lathe(0, 0, 0, [[0.19, 0], [0.13, 0.07], [0.001, 0.1]], k.far ? 6 : 12, { smooth: 80 });
    k.pop();
  }
  k.pop();
});

/** Sonnenscheibe mit Strahlen, Front +z. */
export function sunDisc(k: Kit, x: number, y: number, z: number, r: number, rays = 12) {
  const g = k.g;
  k.push(mat4.move(x, y, z).multiply(mat4.rotX(Math.PI / 2)));
  g.use('metall', GOLD).lathe(0, 0, 0, [[r, 0], [r, 0.07], [r * 0.86, 0.12], [r * 0.8, 0.07], [r * 0.5, 0.07], [r * 0.42, 0.14], [0.001, 0.2]], k.far ? 12 : 24, { smooth: 35 });
  k.pop();
  g.use('metall', { ...GOLD, tint: 0xe0a844 });
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * 6.283;
    const w = 0.42 * ((Math.PI * r) / rays) * 1.6;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const o = r * (i % 2 ? 1.28 : 1.44);
    const p = (q: number, d: number, h: number): P3 => [x + c * q - s * d, y + s * q + c * d, z + h];
    g.tri3(p(r * 0.96, -w, 0.03), p(o, 0, 0.03), p(r * 0.96, 0, 0.09)).tri3(p(r * 0.96, 0, 0.09), p(o, 0, 0.03), p(r * 0.96, w, 0.03));
  }
}

/** Freitreppe, Front +z, steigt nach hinten: Breite x0–x1, Höhe y0–y1, vorn bei z1, oben endet sie bei z0. */
export function stairs(k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, n: number) {
  const g = k.g;
  if (k.far) n = Math.max(4, Math.round(n / 2));
  g.use('tempelstein', { tint: PALE, scale: 0.7 });
  const p: P2[] = [];
  for (let i = 0; i < n; i++) {
    const z = z1 + ((z0 - z1) * i) / n;
    // in der Ferne liegen die groben Stufen im Mittel auf derselben Schräge und ragen nicht über die Wangen
    const o = k.far && i < n - 1 ? 0.55 : 1;
    p.push([z, y0 + ((y1 - y0) * Math.max(0, i - 1 + (k.far ? 0.55 : 1))) / n], [z, y0 + ((y1 - y0) * (i + o)) / n]);
  }
  p.push([z0, y1]);
  g.strip(x0, x1, p, { ao: p.map((_, i) => (i % 2 ? 1 : 0.62)) });
}

/**
 * Stufenpyramide, Front +z, Mitte bei cx, Vorderkante bei z = 0. levels Stufen zu h m, unten w breit und d tief,
 * mittlere Treppe mit Wangen, oben ein Tempelhaus mit Dachkamm.
 */
export const pyramid = part((k: Kit, cx: number, w: number, d: number, levels: number, h: number, step: number = 1.5) => {
  const g = k.g;
  const sw = Math.min(2.6, w * 0.16);
  for (let i = 0; i < levels; i++) {
    const y = i * h;
    const x0 = cx - w / 2 + i * step;
    const x1 = cx + w / 2 - i * step;
    const z1 = -i * step;
    const z0 = -d + i * step;
    g.use('tempelstein', { tint: i % 2 ? STONE : 0xe6e2cc });
    g.box(x0, y, z0, x1, y + h - 0.4, z1, 'bt', 0.7);
    g.use('tempelstein', { tint: PALE, scale: 0.5 });
    g.bevel(x0 - 0.14, y + h - 0.4, z0 - 0.14, x1 + 0.14, y + h, z1 + 0.14, 0.05);
    // Reliefband auf der Front
    g.use('relief', { tint: PALE, scale: (h - 0.75) / 2 });
    for (const [a, b] of [[x0 + 0.4, cx - sw - 0.7], [cx + sw + 0.7, x1 - 0.4]]) if (b - a > 1) g.quad([a, y + 0.2, z1 + 0.03], [b, y + 0.2, z1 + 0.03], [b, y + h - 0.55, z1 + 0.03], [a, y + h - 0.55, z1 + 0.03]);
  }
  const top = levels * h;
  const zt = -(levels - 1) * step - 0.4;
  const front = levels * h * 0.72;
  stairs(k, cx - sw, cx + sw, 0, top, zt, front * 0.55, levels * 5);
  // Treppenwangen mit Schlangenköpfen
  for (const s of [-1, 1]) {
    const a = cx + s * (sw + 0.32) - 0.32;
    g.use('tempelstein', { tint: STONE, scale: 0.6 });
    const zf = front * 0.55 + 0.25;
    g.quad([a, 0, zf], [a + 0.64, 0, zf], [a + 0.64, 0.5, zf], [a, 0.5, zf], [0.6, 0.6, 1, 1]);
    g.quad([a, 0.5, zf], [a + 0.64, 0.5, zf], [a + 0.64, top + 0.45, zt], [a, top + 0.45, zt]);
    g.quad([a + 0.64, 0, zf], [a + 0.64, 0, zt], [a + 0.64, top + 0.45, zt], [a + 0.64, 0.5, zf], [0.7, 0.7, 1, 1]);
    g.quad([a, 0, zt], [a, 0, zf], [a, 0.5, zf], [a, top + 0.45, zt], [0.7, 0.7, 1, 1]);
    g.quad([a + 0.64, top - 0.1, zt], [a, top - 0.1, zt], [a, top + 0.45, zt], [a + 0.64, top + 0.45, zt]);
    g.bevel(a - 0.12, 0, zf - 0.1, a + 0.76, 0.85, zf + 0.7, 0.12, 'b', 0.6);
    g.use('glatt', { tint: 0x3ff0dc, emit: 0.5 }).box(a + 0.02, 0.52, zf + 0.69, a + 0.2, 0.68, zf + 0.72, 'k').box(a + 0.44, 0.52, zf + 0.69, a + 0.62, 0.68, zf + 0.72, 'k');
  }
  // Tempelhaus
  const hw = Math.max(2.2, w / 2 - levels * step - 0.2);
  const z1 = zt - 0.7;
  const z0 = Math.min(z1 - 2.2, -d + levels * step + 0.3);
  const H = 2.6;
  g.use('tempelstein', { tint: PALE });
  g.box(cx - hw, top, z0, cx - 0.75, top + H, z1, 'b', 0.7).box(cx + 0.75, top, z0, cx + hw, top + H, z1, 'b', 0.7).box(cx - 0.75, top + 1.9, z0, cx + 0.75, top + H, z1, '');
  g.use('glatt', { tint: 0xffb45a, emit: 0.36 }).quad([cx - 0.75, top, z1 - 0.9], [cx + 0.75, top, z1 - 0.9], [cx + 0.75, top + 1.9, z1 - 0.9], [cx - 0.75, top + 1.9, z1 - 0.9]);
  g.use('relief', { tint: PALE, scale: 0.5 }).bevel(cx - hw - 0.25, top + H, z0 - 0.2, cx + hw + 0.25, top + H + 1.0, z1 + 0.28, 0.06);
  // Dachkamm
  g.use('tempelstein', { tint: STONE, scale: 0.6 });
  for (let i = 0; i < 3; i++) g.box(cx - hw * (0.8 - i * 0.2), top + H + 1 + i * 0.75, (z0 + z1) / 2 - 0.25, cx + hw * (0.8 - i * 0.2), top + H + 1.75 + i * 0.75, (z0 + z1) / 2 + 0.25, 'b');
  sunDisc(k, cx, top + H + 1.75, (z0 + z1) / 2 + 0.26, 0.62, 10);
});

/** Mauer mit Gesims und Reliefband (Front +z), unregelmäßig abgebrochene Krone. */
export const ruinWall = part((k: Kit, x0: number, x1: number, h: number, th: number = 0.9, seed: number = 1) => {
  const g = k.g;
  const n = Math.max(2, Math.round((x1 - x0) / 1.6));
  const top = (i: number) => (i <= 0 || i >= n ? h * 0.72 : h * (0.86 + 0.14 * Math.round(wobble(i * 1.7, seed, seed) * 2) * 0.5));
  g.use('tempelstein', { tint: STONE });
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const y = Math.min(top(i), top(i + 1));
    g.box(a, 0, -th, b, y, 0, 'bk' + (i ? 'l' : '') + (i < n - 1 ? 'r' : ''), 0.6);
    g.quad([b, 0, -th], [a, 0, -th], [a, y, -th], [b, y, -th]);
    if (i && top(i) !== y) continue;
  }
  // Seiten der höheren Stücke
  for (let i = 1; i < n; i++) {
    const l = Math.min(top(i - 1), top(i));
    const r = Math.min(top(i), top(i + 1));
    const x = x0 + ((x1 - x0) * i) / n;
    if (r > l) g.quad([x, l, -th], [x, l, 0], [x, r, 0], [x, r, -th]);
    else if (l > r) g.quad([x, r, 0], [x, r, -th], [x, l, -th], [x, l, 0]);
  }
  g.use('tempelstein', { tint: PALE, scale: 0.5 }).strip(x0, x1, [[0, 0], [0.24, 0], [0.24, 0.34], [0.1, 0.46], [0, 0.46]], { caps: true, ao: [0.5, 0.5, 1, 1, 1] });
  g.use('relief', { tint: PALE, scale: 0.55 }).quad([x0 + 0.3, h * 0.3, 0.03], [x1 - 0.3, h * 0.3, 0.03], [x1 - 0.3, h * 0.3 + 1.1, 0.03], [x0 + 0.3, h * 0.3 + 1.1, 0.03]);
});

/** Bodenfläche neben der Straße. */
export function ground(k: Kit, side: number, x0: number, x1: number, layer: 'gras' | 'tempelboden' | 'dschungelboden', y = WALK_Y, t0 = 0, t1 = L, tint = 0xe6ecc8, ao0 = 1, ao1 = 1) {
  const [a, b] = side > 0 ? [x0, x1] : [-x1, -x0];
  const o = side > 0 ? [ao0, ao1, ao1, ao0] : [ao1, ao0, ao0, ao1];
  k.g.use(layer, { tint }).quad([a, y, -t0], [b, y, -t0], [b, y, -t1], [a, y, -t1], o);
}

/**
 * Prozessionsweg: große Steinplatten, Mosaikstreifen zwischen den Spuren, Reliefbänder quer. Dazu Randsteine.
 */
export function causeway(k: Kit, t0 = 0, t1 = L, kerb = true) {
  const g = k.g;
  const strip = (x0: number, x1: number, y: number, a0 = 1, a1 = 1) => g.quad([x0, y, -t0], [x1, y, -t0], [x1, y, -t1], [x0, y, -t1], [a0, a1, a1, a0]);
  g.use('tempelboden', { tint: 0xd9d6d2 });
  strip(-EDGE, 0, 0, 0.62, 1);
  strip(0, EDGE, 0, 1, 0.62);
  // Mosaikbänder zwischen den Spuren
  for (const x of [-1.25, 1.25]) {
    g.use('tempelstein', { tint: PALE, scale: 0.25 });
    strip(x - 0.19, x + 0.19, 0.006);
    g.use('mosaik', { tint: 0xffffff, scale: 0.24, gloss: 0.25 });
    strip(x - 0.115, x + 0.115, 0.012);
  }
  for (let t = Math.ceil(t0 / 6) * 6; t < t1 - 0.4; t += 6) {
    if (t < t0 + 0.01 && t0 > 0) continue;
    g.use('relief', { tint: 0xf6ecd2, scale: 0.42 });
    for (const [a, b] of [[-EDGE + 0.3, -1.46], [-1.04, 1.04], [1.46, EDGE - 0.3]] as const) g.quad([a, 0.009, -t - 0.02], [b, 0.009, -t - 0.02], [b, 0.009, -t - 0.86], [a, 0.009, -t - 0.86]);
  }
  if (!kerb) return;
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [EDGE, EDGE + 0.62] : [-EDGE - 0.62, -EDGE];
    const n = k.far ? 4 : 10;
    for (let i = 0; i < n; i++) {
      const z0 = -(t0 + ((t1 - t0) * (i + 1)) / n);
      const z1 = -(t0 + ((t1 - t0) * i) / n);
      const y = WALK_Y + (k.far ? 0.035 : 0.035 + 0.03 * wobble(i * 2.1, s, 3));
      g.use('tempelstein', { tint: i % 3 ? STONE : MOSSY, scale: 0.42 });
      g.bevel(a, -0.05, z0, b, y, z1, 0.035, 'b' + (k.far ? 'kf' : ''), 0.6);
    }
  }
}

/** Steinplatten am Rand mit Grasbüscheln dazwischen (Gehwegstreifen der Tempelstadt). */
export function verge(k: Kit, t0 = 0, t1 = L, to = FRONT + 0.6, layer: 'gras' | 'tempelboden' | 'dschungelboden' = 'tempelboden', tint = 0xe2e0d2) {
  for (const s of [-1, 1]) {
    ground(k, s, EDGE + 0.6, to, layer, WALK_Y, t0, t1, tint, 0.8, 1);
    // Stirnseite: Der Abschnitt davor kann tiefer liegen
    const [a, b] = s > 0 ? [EDGE + 0.6, to] : [-to, -EDGE - 0.6];
    k.g.use('tempelstein', { tint: STONE, scale: 0.5 }).quad([a, -0.05, -t0], [b, -0.05, -t0], [b, WALK_Y, -t0], [a, WALK_Y, -t0], [0.6, 0.6, 1, 1]);
  }
}
