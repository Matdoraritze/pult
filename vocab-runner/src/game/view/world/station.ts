// Bahnhofshalle: genietete Stahlbögen mit Glasdach, gusseiserne Säulen, zwei Bahnsteige mit Läden in Ziegelarkaden.
import { mat4, type P2, type P3 } from '../mesh';
import { altbau, shopfront, wall, windowUnit, type Hole } from './facades';
import { part, type Kit } from './kit';
import { HALL_FROM, HALL_TO } from './names';
import { L, WALK_Y, ballast, bin, openRails, planter, sleepers } from './street';

const ROT = mat4.rotX(Math.PI / 2);

/** Bahnsteig: Höhe, Kante, Säulenreihe, Rückwand */
export const DECK = 1.05;
const DE = 4.2;
const COL = 6.95;
const BACK = 9.6;
const SPRING = 6.35;
const APEX = 10.3;

const STEEL = { tint: 0x3f6460, gloss: 0.35 };
const IRON = { tint: 0x35544f, gloss: 0.4 };

function platform(k: Kit, side: number, t0: number, t1: number, back = BACK) {
  const g = k.g;
  const s = side;
  const strip = (x0: number, x1: number, y: number, a0 = 1, a1 = 1) => {
    const lo = Math.min(s * x0, s * x1);
    const hi = Math.max(s * x0, s * x1);
    const [l, r] = s > 0 ? [a0, a1] : [a1, a0];
    g.quad([lo, y, -t0], [hi, y, -t0], [hi, y, -t1], [lo, y, -t1], [l, r, r, l]);
  };
  // Kante: vorspringender Granit, darunter Klinkersockel
  g.use('beton', { tint: 0xcdc6ba });
  if (s > 0) g.extrude([[DE, DECK], [DE, DECK - 0.14], [DE + 0.12, DECK - 0.17]], -t1, -t0, { ao: [1, 0.9, 0.5] });
  else g.extrude([[-DE - 0.12, DECK - 0.17], [-DE, DECK - 0.14], [-DE, DECK]], -t1, -t0, { ao: [0.5, 0.9, 1] });
  strip(DE, DE + 0.34, DECK);
  g.use('ziegel', { tint: 0xd9c3b4 });
  const f = s * (DE + 0.12);
  if (s < 0) g.quad([f, -0.05, -t0], [f, -0.05, -t1], [f, DECK - 0.17, -t1], [f, DECK - 0.17, -t0], [0.5, 0.5, 0.8, 0.8]);
  else g.quad([f, -0.05, -t1], [f, -0.05, -t0], [f, DECK - 0.17, -t0], [f, DECK - 0.17, -t1], [0.5, 0.5, 0.8, 0.8]);
  // Leitstreifen, Belag
  g.use('riffel', { tint: 0xe3bd5e });
  strip(DE + 0.34, DE + 0.62, DECK + 0.004);
  g.use('bahnsteig', { tint: 0xcfc6b8 });
  strip(DE + 0.62, back, DECK, 1, 0.8);
}

/** Gusseiserne Säule mit Kapitell und Bogenkonsolen. */
function column(k: Kit, x: number, z: number, y = DECK) {
  const g = k.g;
  g.use('lack', IRON);
  if (k.far) g.lathe(x, y, z, [[0.27, 0], [0.2, 0.2], [0.21, 0.8], [0.14, 0.94], [0.12, 4.8], [0.22, 5.08], [0.24, 5.2]], 14, { aoLow: 0.5 });
  else {
    g.lathe(x, y, z, [[0.27, 0], [0.27, 0.12], [0.21, 0.18], [0.19, 0.72], [0.23, 0.78], [0.23, 0.86], [0.145, 0.94]], 14, { aoLow: 0.5 });
    g.lathe(x, y + 0.94, z, [[0.14, 0], [0.115, 3.7], [0.155, 3.75], [0.155, 3.82], [0.12, 3.88], [0.2, 4.12], [0.24, 4.16], [0.24, 4.26]], 14, { smooth: 36 });
  }
  g.block(x, y + 5.2, z, 0.36, SPRING - y - 5.2, 0.36, 'bt');
  // Konsolen längs und quer mit Ring
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const pts: P3[] = [];
    const m = k.far ? 3 : 5;
    for (let i = 0; i <= m; i++) {
      const a = (i / m) * Math.PI * 0.5;
      const e = 0.1 + (1 - Math.cos(a)) * 0.85;
      pts.push([x + dx * e, y + 4.35 + Math.sin(a) * 0.9, z + dz * e]);
    }
    g.tube(pts, 0.035, 5);
  }
}

const arcAt = (u: number): P2 => {
  // u von −1 (links) bis +1 (rechts)
  const a = (u * Math.PI) / 2;
  return [Math.sin(a) * COL, SPRING + Math.cos(a) * (APEX - SPRING)];
};

/** Fachwerkbogen aus zwei Gurten und Streben. */
function arch(k: Kit, z: number) {
  const g = k.g;
  g.use('lack', STEEL);
  const n = 18;
  const outer: P3[] = [];
  const inner: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    const [x, y] = arcAt(u);
    outer.push([x, y, z]);
    const d = 0.42 + 0.2 * Math.abs(u);
    const l = Math.hypot(x / COL, (y - SPRING) / (APEX - SPRING)) || 1;
    inner.push([x - ((x / COL) * d) / l, y - ((y - SPRING + 0.4) / (APEX - SPRING) / l) * d, z]);
  }
  g.tube(outer, 0.07, 5);
  g.tube(inner, 0.05, 5);
  for (let i = 0; i < n; i++) {
    const a = i % 2 ? outer[i] : inner[i];
    const b = i % 2 ? inner[i + 1] : outer[i + 1];
    g.rod(a, b, 0.022, 4);
  }
}

/** Dach: Glas in der Mitte, Holz und Blech zu den Seiten hin. */
function roof(k: Kit, t0: number, t1: number) {
  const g = k.g;
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const [x, y] = arcAt((i / n) * 2 - 1);
    g.use('lack', STEEL);
    const w = i === 0 || i === n ? 0.12 : 0.035;
    g.box(x - w, y - 0.09, -t1, x + w, y + 0.03, -t0, 'kft');
  }
  for (let i = 0; i < n; i++) {
    const [xa, ya] = arcAt((i / n) * 2 - 1);
    const [xb, yb] = arcAt(((i + 1) / n) * 2 - 1);
    const glass = i > 1 && i < n - 2;
    if (glass) k.sheet([xb, yb + 0.02, -t0], [xa, ya + 0.02, -t0], [xa, ya + 0.02, -t1], [xb, yb + 0.02, -t1], 0xd6e6e4);
    else {
      g.use('holz', { tint: 0xc79a6c }).quad([xb, yb + 0.02, -t0], [xa, ya + 0.02, -t0], [xa, ya + 0.02, -t1], [xb, yb + 0.02, -t1], 0.7);
      g.use('blechdach', { tint: 0x7f948f, metal: 0.3 }).quad([xa, ya + 0.09, -t0], [xb, yb + 0.09, -t0], [xb, yb + 0.09, -t1], [xa, ya + 0.09, -t1]);
      // Kante des Blechs: vorn an der Halle und oben neben dem Glas, durch das man sie sieht
      g.quad([xa, ya + 0.02, -t0], [xb, yb + 0.02, -t0], [xb, yb + 0.09, -t0], [xa, ya + 0.09, -t0]);
      if (i === 1) g.quad([xb, yb + 0.02, -t0], [xb, yb + 0.02, -t1], [xb, yb + 0.09, -t1], [xb, yb + 0.09, -t0]);
      if (i === n - 2) g.quad([xa, ya + 0.02, -t1], [xa, ya + 0.02, -t0], [xa, ya + 0.09, -t0], [xa, ya + 0.09, -t1]);
    }
  }
  // Sprossen des Glasdachs
  g.use('lack', STEEL);
  for (let t = t0 + 1; t < t1; t += 2) {
    if (Math.abs(((t + 100) % 8) - 4) < 0.6) continue;
    const pts: P3[] = [];
    for (let i = 2; i <= n - 2; i++) {
      const [x, y] = arcAt((i / n) * 2 - 1);
      pts.push([x, y - 0.01, -t]);
    }
    if (!k.far) g.tube(pts, 0.018, 3);
    // in der Ferne ein schmales Band, dem Betrachter zugewandt
    else for (let i = 0; i < pts.length - 1; i++) g.quad([pts[i][0], pts[i][1] - 0.02, -t], [pts[i + 1][0], pts[i + 1][1] - 0.02, -t], [pts[i + 1][0], pts[i + 1][1] + 0.015, -t], [pts[i][0], pts[i][1] + 0.015, -t], 0.7);
  }
  // Seitenschiffe
  for (const s of [-1, 1]) {
    const a: P3 = [s * COL, SPRING - 0.05, 0];
    const b: P3 = [s * (BACK + 0.4), SPRING - 0.95, 0];
    const q = (p: P3, r: P3, y: number, up: boolean) => {
      const P: P3[] = [[p[0], p[1] + y, -t0], [r[0], r[1] + y, -t0], [r[0], r[1] + y, -t1], [p[0], p[1] + y, -t1]];
      if (s > 0 === up) g.quad(P[0], P[1], P[2], P[3], up ? 1 : 0.62);
      else g.quad(P[1], P[0], P[3], P[2], up ? 1 : 0.62);
    };
    g.use('holz', { tint: 0xc79a6c });
    q(a, b, 0, false);
    g.use('blechdach', { tint: 0x7f948f, metal: 0.3 });
    q(a, b, 0.12, true);
    g.use('lack', STEEL).box(s * COL - 0.13, SPRING - 0.42, -t1, s * COL + 0.13, SPRING + 0.04, -t0, 'kft', 0.8);
    for (let t = t0 + 2; t < t1; t += 4) g.rod([s * COL, SPRING - 0.2, -t], [s * BACK, SPRING - 1.05, -t], 0.05, 5);
  }
}

/** Rückwand: Ziegelbögen mit Läden, Fenstern und Plakaten. */
const backWall = part((k: Kit, side: number, t0: number, t1: number, v: number) => {
  const len = t1 - t0;
  k.facade(side, BACK, t0, t1, DECK);
  const g = k.g;
  const H = 4.6;
  const bays = Math.round(len / 4);
  const bw = len / bays;
  const holes: Hole[] = [];
  const shops: [number, number][] = [];
  for (let i = 0; i < bays; i++) {
    const x = i * bw + bw / 2;
    const kind = (i + v * 2 + (side > 0 ? 1 : 0)) % 3;
    if (kind === 0) {
      shops.push([x - 1.35, i]);
      holes.push({ x: x - 1.35, y: 0, w: 2.7, h: 3.1 });
    } else if (kind === 1) holes.push({ x: x - 0.95, y: 1.5, w: 1.9, h: 1.7 });
  }
  g.use('ziegel', { tint: 0xf4ded0 });
  wall(k, 0, len, 0, H, holes);
  const names = side > 0 ? (['cafe', 'baecker', 'papier'] as const) : (['buch', 'blumen', 'eis'] as const);
  for (const [x, i] of shops) shopfront(k, x, 2.7, 3.1, { sign: names[(i + v) % 3], frame: [0x7c2f22, 0x1f3d36, 0x20304a][(i + v) % 3], kind: 'cafe' });
  for (const h of holes) if (h.y > 0) windowUnit(k, h, { wall: 'ziegel', wallTint: 0xf4ded0, frame: 0x35544f, sash: 'gitter', kind: 'buero', trim: undefined, sill: true });
  for (let i = 0; i <= bays; i++) {
    const x = i * bw;
    g.use('quader', { tint: 0xeee2cc });
    g.box(Math.max(0, x - 0.24), 0, 0, Math.min(len, x + 0.24), H, 0.14, 'kbt', 0.6);
    if (i < bays) {
      // Segmentbogen über jedem Feld
      const seg = k.far ? 5 : 7;
      for (let j = 0; j < seg; j++) {
        const p = (q: number): P2 => [x + 0.24 + (bw - 0.48) * q, 3.35 + 0.75 * Math.sin(Math.PI * q)];
        const [xa, ya] = p(j / seg);
        const [xb, yb] = p((j + 1) / seg);
        g.quad([xa, ya, 0.1], [xb, yb, 0.1], [xb, yb + 0.24, 0.1], [xa, ya + 0.24, 0.1]);
        g.quad([xb, yb, 0.1], [xa, ya, 0.1], [xa, ya, 0], [xb, yb, 0], 0.6);
        g.quad([xa, ya + 0.24, 0.1], [xb, yb + 0.24, 0.1], [xb, yb + 0.24, 0], [xa, ya + 0.24, 0]);
      }
    }
  }
  g.use('beton', { tint: 0x9a9186 });
  if (k.far) g.box(0, 0, 0, len, 0.24, 0.05, 'kbtlr', 0.8);
  else g.strip(0, len, [[0.05, 0], [0.05, 0.22], [0, 0.26]], { ao: [0.5, 0.9, 1] });
  for (let i = 0; i < bays; i++) if ((i + v * 2 + (side > 0 ? 1 : 0)) % 3 === 2) {
    const x = i * bw + bw / 2;
    (['p1', 'p3', 'p5', 'p6'] as const).slice((i + v) % 3, ((i + v) % 3) + 2).forEach((p, j) => {
      g.use('metall', { metal: 1, tint: 0xd9b36a, gloss: 0.3 }).box(x - 1.22 + j * 1.28, 1.02, 0, x - 0.06 + j * 1.28, 2.72, 0.05, k.far ? 'ktb' : 'k');
      k.board(p, x - 1.17 + j * 1.28, 1.08, k.far ? 0.062 : 0.056, 1.06, 1.52, 0.3);
    });
  }
  k.pop();
});

function hangingSign(k: Kit, x: number, z: number, name: 'gleis1' | 'gleis2' | 'ausgang' | 'st0', w = 1.9) {
  const g = k.g;
  const h = w / (name === 'st0' ? 384 / 56 : 256 / 48);
  const y = 4.55;
  g.use('lack', { tint: 0x26333a, gloss: 0.4 }).bevel(x - w / 2 - 0.05, y - 0.05, z - 0.07, x + w / 2 + 0.05, y + h + 0.05, z + 0.07, 0.015);
  k.board(name, x - w / 2, y, z + 0.072, w, h, 0.55);
  for (const s of [-0.38, 0.38]) g.rod([x + s * w, y + h, z], [x + s * w, 5.9, z], 0.014, 4);
}

function clock(k: Kit, x: number, y: number, z: number, r = 0.42) {
  const g = k.g;
  k.at(x, y, z).push(ROT);
  g.use('lack', IRON).lathe(0, -0.11, 0, [[r, 0], [r + 0.05, 0.03], [r + 0.05, 0.19], [r, 0.22]], 24);
  k.pop();
  for (const back of [false, true]) k.board('uhr', -r, -r, back ? -0.115 : 0.115, r * 2, r * 2, 0.45, 0xffffff, back);
  g.rod([0, r, 0], [0, 1.1, 0], 0.025, 5);
  k.pop();
}

/** Kiosk-Automat. */
const vending = part((k: Kit, side: number, x: number, z: number, tint: number) => {
  const g = k.g;
  k.at(x, DECK, z, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  g.use('lack', { tint, gloss: 0.5 }).bevel(-0.45, 0.04, -0.36, 0.45, 1.86, 0.36, 0.03, 'k', 0.6);
  g.use('glatt', { tint: 0xfff2d8, emit: 0.26 }).quad([-0.34, 0.62, 0.362], [0.16, 0.62, 0.362], [0.16, 1.7, 0.362], [-0.34, 1.7, 0.362]);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) g.use('glatt', { tint: k.pick([0xd8482f, 0x2f7f86, 0xf0b43a, 0x3c7a3f, 0xf4efe2]), emit: 0.12 }).box(-0.31 + i * 0.12, 0.68 + j * 0.26, 0.362, -0.23 + i * 0.12, 0.86 + j * 0.26, 0.39, k.far ? 'ktb' : 'k');
  g.use('metall', { metal: 1, tint: 0xd0d3d6 }).box(0.22, 0.9, 0.36, 0.38, 1.3, 0.375, 'k');
  k.pop();
});

/** Gepäckwagen mit Koffern. */
function luggage(k: Kit, x: number, z: number) {
  const g = k.g;
  const y = DECK;
  const box = (dx: number, dy: number, dz: number, sx: number, sy: number, sz: number, tint: number) => {
    g.use('lack', { tint, gloss: 0.25 }).bevel(x + dx - sx / 2, y + dy, z + dz - sz / 2, x + dx + sx / 2, y + dy + sy, z + dz + sz / 2, 0.03);
    if (!k.far) g.use('metall', { metal: 1, tint: 0xd9b36a }).tube([[x + dx - 0.08, y + dy + sy, z + dz], [x + dx - 0.07, y + dy + sy + 0.06, z + dz], [x + dx + 0.07, y + dy + sy + 0.06, z + dz], [x + dx + 0.08, y + dy + sy, z + dz]], 0.012, 4);
  };
  box(0, 0.02, 0, 0.28, 0.5, 0.72, 0x7a4a2c);
  box(0, 0.6, 0.04, 0.26, 0.3, 0.52, 0x2f5a60);
  box(0.02, 0.02, 0.78, 0.26, 0.64, 0.44, 0xb8482f);
}

function platformBench(k: Kit, x: number, z: number) {
  const g = k.g;
  g.use('holz', { tint: 0xcf9a63, gloss: 0.2 });
  for (const s of [-1, 1]) {
    const board = (a: number, b: number, y0: number, y1: number) => g.bevel(x + Math.min(s * a, s * b), DECK + y0, z - 0.95, x + Math.max(s * a, s * b), DECK + y1, z + 0.95, 0.012);
    board(0.06, 0.5, 0.44, 0.49);
    board(0.02, 0.07, 0.55, 0.95);
  }
  g.use('lack', IRON);
  for (const dz of [-0.75, 0.75]) g.box(x - 0.44, DECK, z + dz - 0.03, x + 0.44, DECK + 0.44, z + dz + 0.03, 'b', 0.6);
}

/** Empfangsgebäude quer über den Gleisen: großer Bogen, Uhr, Schriftzug. Vorderseite bei z = −t. */
function gable(k: Kit, t: number) {
  const g = k.g;
  const z = -t;
  const W = 12.5;
  const R = 5.6;
  const cy = 4.5;
  const H = 13.2;
  const n = 20;
  g.use('ziegel', { tint: 0xf6e2d4 });
  // Wandfläche mit Bogenöffnung
  const ring: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI;
    ring.push([Math.cos(a) * R, cy + Math.sin(a) * R]);
  }
  k.at(0, 0, z);
  wall(k, -W, -R, 0, cy);
  wall(k, R, W, 0, cy);
  g.axis = [1, 0, 0];
  for (let i = 0; i < n; i++) {
    const [xa, ya] = ring[i];
    const [xb, yb] = ring[i + 1];
    g.quad([xa, ya, 0], [xb, yb, 0], [xb, H, 0], [xa, H, 0]);
  }
  g.axis = null;
  g.quad([-W, cy, 0], [-R, cy, 0], [-R, H, 0], [-W, H, 0]).quad([R, cy, 0], [W, cy, 0], [W, H, 0], [R, H, 0]);
  // Bogen aus Sandstein mit Laibung
  g.use('quader', { tint: 0xf1e6d0 });
  const d = 1.1;
  for (let i = 0; i < n; i++) {
    const [xa, ya] = ring[i];
    const [xb, yb] = ring[i + 1];
    const q = 1.11;
    const oa: P2 = [xa * q, cy + (ya - cy) * q];
    const ob: P2 = [xb * q, cy + (yb - cy) * q];
    g.quad([xa, ya, 0.18], [xb, yb, 0.18], [ob[0], ob[1], 0.18], [oa[0], oa[1], 0.18]);
    g.quad([oa[0], oa[1], 0.18], [ob[0], ob[1], 0.18], [ob[0], ob[1], 0], [oa[0], oa[1], 0]);
    g.quad([xb, yb, 0.18], [xa, ya, 0.18], [xa, ya, -d], [xb, yb, -d], 0.62);
  }
  for (const s of [-1, 1]) {
    g.box(Math.min(s * R, s * R * 1.11), 0, 0, Math.max(s * R, s * R * 1.11), cy, 0.18, 'kbt', 0.6);
    // Laibung unter dem Bogen, zum Durchgang hin
    if (s > 0) g.quad([R, 0, -d], [R, 0, 0.18], [R, cy, 0.18], [R, cy, -d], 0.6);
    else g.quad([-R, 0, 0.18], [-R, 0, -d], [-R, cy, -d], [-R, cy, 0.18], 0.6);
    // Eckpfeiler mit Haube
    const c = s * 8.6;
    g.bevel(c - 0.7, 0, 0, c + 0.7, H - 0.6, 0.42, 0.04, 'kb', 0.6);
    g.bevel(c - 0.85, H - 0.6, -0.9, c + 0.85, H - 0.25, 0.56, 0.04);
    g.use('blechdach', { tint: 0x86b5a2, metal: 0.2 }).lathe(c, H - 0.25, -0.2, [[0.75, 0], [0.72, 0.3], [0.5, 0.95], [0.12, 1.5], [0.06, 2.1], [0.001, 2.2]], 12, { smooth: 60 });
    g.use('quader', { tint: 0xf1e6d0 });
    for (const y of [2.1, 6.6]) {
      const h: Hole = { x: s > 0 ? 10 : -11.4, y, w: 1.4, h: 2.4 };
      windowUnit(k, { ...h }, { wall: 'ziegel', wallTint: 0xf6e2d4, frame: 0x35544f, sash: 'gitter', kind: 'buero', trim: 0xf1e6d0, trimLayer: 'quader', lintel: 'segment', depth: -0.02 });
    }
  }
  // Schlussstein, Gesims, Uhr
  g.use('quader', { tint: 0xf6ecd8 }).bevel(-0.42, cy + R - 0.25, 0, 0.42, cy + R + 0.95, 0.42, 0.05, 'k');
  g.strip(-W, W, [[0, H - 0.5], [0.16, H - 0.44], [0.24, H - 0.2], [0.5, H - 0.08], [0.52, H + 0.1], [0, H + 0.18]], { smooth: 40, ao: [0.6, 0.6, 0.8, 1, 1, 1] });
  g.box(-W, H + 0.1, -0.8, W, H + 0.9, 0.1, 'b');
  // Giebelfeld mit Uhr
  g.use('ziegel', { tint: 0xf6e2d4 }).tri3([-4.6, H + 0.9, 0.06], [4.6, H + 0.9, 0.06], [0, H + 3.4, 0.06]);
  g.use('quader', { tint: 0xf1e6d0 });
  for (const s of [-1, 1]) {
    const a: P3 = [s * 4.9, H + 0.86, 0.3];
    const b: P3 = [0, H + 3.52, 0.3];
    const [l, r] = s < 0 ? [a, b] : [b, a];
    g.quad(r, l, [l[0], l[1], 0.06], [r[0], r[1], 0.06], 0.6);
    if (s < 0) g.quad(a, b, [b[0], b[1] + 0.26, 0.34], [a[0], a[1] + 0.26, 0.34]).quad([a[0], a[1] + 0.26, 0.34], [b[0], b[1] + 0.26, 0.34], [b[0], b[1] + 0.3, -0.6], [a[0], a[1] + 0.3, -0.6]);
    else g.quad(b, a, [a[0], a[1] + 0.26, 0.34], [b[0], b[1] + 0.26, 0.34]).quad([b[0], b[1] + 0.26, 0.34], [a[0], a[1] + 0.26, 0.34], [a[0], a[1] + 0.3, -0.6], [b[0], b[1] + 0.3, -0.6]);
  }
  k.board('uhr', -0.85, H + 1.05, 0.12, 1.7, 1.7, 0.55);
  k.board('st0', -3.1, H - 1.75, 0.03, 6.2, 0.9, 0.5);
  // Glas im Bogenfeld mit Sprossen (oben), unten bleibt der Weg frei
  g.use('lack', STEEL);
  const yb = cy + 2.9;
  const xb = Math.sqrt(R * R - 2.9 * 2.9);
  g.box(-xb, yb - 0.09, -0.62, xb, yb + 0.09, -0.42);
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.2;
    const y = cy + Math.sqrt(Math.max(0, R * R - x * x));
    if (Math.abs(x) < xb) g.box(x - 0.04, yb, -0.57, x + 0.04, y, -0.47, 'bt');
  }
  const m = 10;
  for (let i = 0; i < m; i++) {
    const xa = -xb + (2 * xb * i) / m;
    const xc = -xb + (2 * xb * (i + 1)) / m;
    const yy = (q: number) => cy + Math.sqrt(Math.max(0, R * R - q * q));
    k.sheet([xa, yb, -0.52], [xc, yb, -0.52], [xc, yy(xc), -0.52], [xa, yy(xa), -0.52]);
  }
  k.pop();
}

function hall(k: Kit, t0: number, t1: number, v: number) {
  roof(k, t0, t1);
  for (let t = Math.ceil((t0 - 4) / 8) * 8 + 4; t < t1; t += 8) {
    arch(k, -t);
    for (const s of [-1, 1]) column(k, s * COL, -t);
  }
  for (const s of [-1, 1]) backWall(k, s, t0, t1, v);
}

export function buildStation(k: Kit, part: 'start' | 'mid' | 'end', v: number) {
  const g = k.g;
  ballast(k, 0, L, -DE - 0.12, DE + 0.12);
  sleepers(k, 0, L, 0.005);
  openRails(k, 0, L, 0.005);
  if (part === 'mid') {
    for (const s of [-1, 1]) platform(k, s, 0, L);
    hall(k, 0, L, v);
    platformBench(k, -6.95, -8 - (v % 2) * 8);
    platformBench(k, 6.95, -16 + (v % 2) * 8);
    hangingSign(k, -5.75, -2 - v * 3, 'gleis1');
    hangingSign(k, 5.75, -8 - v * 2, v % 2 ? 'ausgang' : 'gleis2');
    hangingSign(k, v % 2 ? 5.8 : -5.8, -15, 'st0', 2.5);
    clock(k, v % 2 ? -5.4 : 5.4, 4.85, -20);
    vending(k, -1, -9.1, -11.6 + v, 0xb8382f);
    vending(k, 1, 9.1, -5 - v, 0x27496d);
    luggage(k, v % 2 ? 6 : -6.1, -11.5);
    for (const [x, t] of [[-6.95, 13.4], [6.95, 9.6]] as const) planter2(k, x, t);
    bin(k, 7.1, DECK, -13.4);
    return;
  }
  const start = part === 'start';
  // Rampe des Bahnsteigs und Vorplatz
  const a = start ? HALL_FROM : 0;
  const b = start ? L : HALL_TO;
  for (const s of [-1, 1]) {
    platform(k, s, a, b, start ? BACK : BACK + 1.2);
    // Stirn des Bahnsteigs
    const e = start ? -a : -b;
    g.use('ziegel', { tint: 0xd9c3b4 });
    const x0 = Math.min(s * DE, s * BACK);
    const x1 = Math.max(s * DE, s * BACK);
    if (start) g.quad([x0, -0.05, e], [x1, -0.05, e], [x1, DECK, e], [x0, DECK, e], [0.5, 0.5, 1, 1]);
  }
  hall(k, start ? HALL_FROM : 0, start ? L : HALL_TO, v);
  if (start) {
    gable(k, 9);
    // Vorplatz mit Pflanzkübeln und Fahrgastinfo
    for (const s of [-1, 1]) {
      g.use('platten', { tint: 0xddd4c6 });
      const x0 = s > 0 ? DE + 0.1 : -14;
      const x1 = s > 0 ? 14 : -DE - 0.1;
      g.quad([x0, WALK_Y, 0], [x1, WALK_Y, 0], [x1, WALK_Y, -9], [x0, WALK_Y, -9]);
      g.use('beton', { tint: 0xd6d1c9 });
      const q = s * (DE + 0.1);
      if (s < 0) g.quad([q, -0.05, 0], [q, -0.05, -9], [q, WALK_Y, -9], [q, WALK_Y, 0], [0.5, 0.5, 1, 1]);
      else g.quad([q, -0.05, -9], [q, -0.05, 0], [q, WALK_Y, 0], [q, WALK_Y, -9], [0.5, 0.5, 1, 1]);
      planter(k, s * 5.3, WALK_Y, -2.4, 0.5, s > 0 ? 0xff8fa3 : 0xffc857);
      planter(k, s * 5.3, WALK_Y, -5.6, 0.5, s > 0 ? 0xffffff : 0xe8587a);
      k.facade(s, 13, 0, 9, WALK_Y);
      altbau(k, 9, { floors: 2, tint: s > 0 ? 0xe9b49a : 0xe3d3ae, shops: [], lintels: ['giebel', 'keil'], balconies: [[0, 2]], quoins: s < 0 });
      k.pop();
    }
  } else {
    hangingSign(k, 5.75, -6, 'ausgang');
    hangingSign(k, -5.75, -3, 'gleis1');
    clock(k, -5.4, 4.85, -10);
    luggage(k, 6.1, -9);
    platformBench(k, -6.95, -8);
    // hinter der Halle: Zaun, Bäume, Übergang zur Straße
    for (const s of [-1, 1]) {
      g.use('kies', { tint: 0xd8cdbd });
      const x0 = s > 0 ? DE + 0.1 : -16;
      const x1 = s > 0 ? 16 : -DE - 0.1;
      g.quad([x0, WALK_Y - 0.1, -15], [x1, WALK_Y - 0.1, -15], [x1, WALK_Y - 0.1, -L], [x0, WALK_Y - 0.1, -L]);
      // Einfassung zum Gleis hin und Bordstein vor dem Gehweg des nächsten Abschnitts
      g.use('beton', { tint: 0xd6d1c9 });
      g.box(Math.min(s * (DE + 0.02), s * (DE + 0.2)), -0.08, -L, Math.max(s * (DE + 0.02), s * (DE + 0.2)), WALK_Y - 0.06, -15, 'bk', 0.6);
      g.box(x0, -0.08, -L, x1, WALK_Y, -L + 0.18, 'bklr', 0.6);
      k.facade(s, 10.5, 15, L, WALK_Y);
      altbau(k, 9, { floors: 2, tint: s > 0 ? 0xc8d0bc : 0xeac07e, shops: [], roof: 'ziegel', lintels: ['segment', 'keil'], shutter: s > 0 ? 0x4f7563 : 0x6f4a34, mural: s > 0 ? 'wandBuch' : undefined });
      k.pop();
      planter(k, s * 5.6, WALK_Y - 0.1, -18, 0.5, 0xffc857);
      planter(k, s * 5.6, WALK_Y - 0.1, -21.5, 0.5, 0xff8fa3);
    }
  }
}

function planter2(k: Kit, x: number, t: number) {
  planter(k, x, DECK, -t, 0.4, k.pick([0xff8fa3, 0xffffff, 0xffc857]));
}
