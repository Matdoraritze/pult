// Tunnel: Sandsteinportal im Hang, gekachelte Wände, Ziegelgewölbe mit Gurtbögen, Leuchten, Kabel, Nischen.
import { mat4, type P2, type P3 } from '../mesh';
import { altbau, wall } from './facades';
import type { Kit } from './kit';
import { bush, conifer, ivy, linden, tufts } from './nature';
import { FRONT, GAUGE, L, LANES, WALK_Y, ballast, openRails, planter, sidewalk, sleepers } from './street';

/** Portalfront im Abschnitt „tunnelIn“ (m ab Beginn), Ausfahrt im Abschnitt „tunnelOut“ (m vor dem Ende). */
export const PORTAL_FACE = 8;
export const EXIT_OPEN = 8;

const ROT = mat4.rotX(Math.PI / 2);

const HW = 4.6;
/** rechte Hälfte des Querschnitts von unten nach oben */
const HALF: readonly P2[] = [
  [HW, 5.0],
  [4.46, 5.8],
  [4.08, 6.6],
  [3.42, 7.26],
  [2.5, 7.76],
  [1.3, 8.05],
  [0, 8.14],
];
const TILE = 2.75;

const VAULT: readonly P2[] = [...HALF.map((p) => [-p[0], p[1]] as P2), ...[...HALF].reverse().slice(1)];

function shell(k: Kit, t0: number, t1: number) {
  const g = k.g;
  // Gewölbe innen: links hoch, über den Scheitel, rechts herunter
  g.use('ziegel', { tint: 0xb9b4b2 });
  g.extrude(VAULT, -t1, -t0, { smooth: 60 });
  // Wände: Kacheln mit dunklem Band, darüber Putz
  for (const s of [-1, 1]) {
    const w = (x: number, y0: number, y1: number, a0 = 1, a1 = 1) => {
      if (s < 0) g.quad([-x, y0, -t0], [-x, y0, -t1], [-x, y1, -t1], [-x, y1, -t0], [a0, a0, a1, a1]);
      else g.quad([x, y0, -t1], [x, y0, -t0], [x, y1, -t0], [x, y1, -t1], [a0, a0, a1, a1]);
    };
    g.use('putz', { tint: 0xe9dcc6 });
    w(HW, TILE + 0.34, 5.0);
    g.use('kacheln', { tint: 0xfaf5ea });
    w(HW - 0.05, 0.36, TILE, 0.72, 1);
    g.use('kacheln', { tint: 0x2f6f68 });
    w(HW - 0.06, TILE, TILE + 0.3);
    g.use('quader', { tint: 0xe9dfcc });
    g.box(s > 0 ? HW - 0.1 : -HW, TILE + 0.28, -t1, s > 0 ? HW : -HW + 0.1, TILE + 0.38, -t0, s > 0 ? 'rk' : 'lk');
    // Randweg mit Kabelkanal
    g.use('beton', { tint: 0xb9b2a7 });
    g.box(s > 0 ? 3.9 : -HW, -0.05, -t1, s > 0 ? HW : -3.9, 0.36, -t0, 'bk', 0.5);
    // Kabel hängen zwischen den Haltern leicht durch; auf die Entfernung laufen sie gerade
    g.use('lack', { tint: 0x1f2224 });
    for (const [y, r] of [[3.55, 0.03], [3.68, 0.022], [3.8, 0.026]] as const) {
      const pts: P3[] = [];
      for (let t = t0; t <= t1 + 0.01; t += k.far ? (t1 - t0) / 3 : 1.5) pts.push([s * (HW - 0.09), y - (k.far ? 0.029 : 0.045 * Math.sin(((t % 3) / 3) * Math.PI)), -Math.min(t, t1)]);
      g.tube(pts, r, 4);
    }
    g.use('metall', { metal: 1, tint: 0xa9adb0 });
    for (let t = t0 + (3 - (t0 % 3)) % 3; t < t1; t += 3) g.box(s > 0 ? HW - 0.13 : -HW, 3.48, -t - 0.03, s > 0 ? HW : -HW + 0.13, 3.86, -t + 0.03, (s > 0 ? 'r' : 'l') + (k.far ? 'ktb' : ''));
  }
  // Fahrbahn: Betonplatte mit Rinne
  g.use('beton', { tint: 0xa59e94 });
  g.quad([-3.95, 0, -t0], [3.95, 0, -t0], [3.95, 0, -t1], [-3.95, 0, -t1], 0.9);
  g.use('platten', { tint: 0xb6aea3 });
  for (const l of LANES) g.quad([l - GAUGE + 0.12, 0.006, -t0], [l + GAUGE - 0.12, 0.006, -t0], [l + GAUGE - 0.12, 0.006, -t1], [l - GAUGE + 0.12, 0.006, -t1]);
  openRails(k, t0, t1, 0);
  // Gurtbögen alle 6 m, Leuchten dazwischen
  for (let t = Math.ceil(t0 / 6) * 6; t <= t1 - 0.4; t += 6) if (t >= t0 + 0.3) rib(k, -t);
  for (let t = Math.floor(t0 / 6) * 6 + 3; t < t1 - 0.8; t += 6) if (t > t0 + 0.8) for (const s of [-1, 1]) lampAt(k, s, -t);
}

/** Gurtbogen aus Sandstein. */
function rib(k: Kit, z: number, w = 0.55, d = 0.16) {
  const g = k.g;
  g.use('quader', { tint: 0xd8d0c2 });
  const full: P2[] = [[-HW, 0.3], ...VAULT, [HW, 0.3]];
  const inner = full.map(([x, y]): P2 => {
    const cy = 3.4;
    const l = Math.hypot(x, Math.max(0, y - cy)) || 1;
    return y < 5 ? [x - Math.sign(x) * d, y] : [x - (x / l) * d, y - ((y - cy) / l) * d];
  });
  g.extrude(inner, z - w / 2, z + w / 2, { smooth: 50 });
  for (const q of [1, -1])
    for (let i = 0; i < full.length - 1; i++) {
      const zz = z + (q * w) / 2;
      const a: P3 = [full[i][0], full[i][1], zz];
      const b: P3 = [full[i + 1][0], full[i + 1][1], zz];
      const c: P3 = [inner[i + 1][0], inner[i + 1][1], zz];
      const e: P3 = [inner[i][0], inner[i][1], zz];
      if (q > 0) g.quad(e, c, b, a, 0.75);
      else g.quad(c, e, a, b, 0.75);
    }
  for (const s of [-1, 1]) g.bevel(Math.min(s * (HW - 0.34), s * HW), 0.3, z - w / 2 - 0.08, Math.max(s * (HW - 0.34), s * HW), 0.95, z + w / 2 + 0.08, 0.04, 'b' + (s > 0 ? 'r' : 'l'), 0.6);
}

/** Hängeleuchte: Röhre in einem Blechtrog, an zwei Stangen (Lage muss zu tunnelLamps() im Shader passen). */
function lampAt(k: Kit, s: number, z: number) {
  const g = k.g;
  const x = s * 2.55;
  g.use('lack', { tint: 0x3d4a48, gloss: 0.4 });
  g.extrude([[x + 0.17, 6.34], [x + 0.06, 6.5], [x - 0.06, 6.5], [x - 0.17, 6.34]], z - 0.8, z + 0.8);
  for (const q of [-0.6, 0.6]) g.rod([x, 6.5, z + q], [x, 7.72, z + q], 0.014, 4);
  for (const q of [-0.8, 0.8]) g.box(x - 0.17, 6.3, z + q - 0.02, x + 0.17, 6.5, z + q + 0.02, k.far ? 'klrt' : '');
  // Reflektor, davor die Röhre
  g.use('glatt', { tint: 0xf3e2c2, emit: 0.3 }).quad([x - 0.17, 6.34, z - 0.8], [x + 0.17, 6.34, z - 0.8], [x + 0.17, 6.34, z + 0.8], [x - 0.17, 6.34, z + 0.8]);
  g.use('glatt', { tint: 0xffe3b0, emit: 0.74 });
  g.extrude([[x - 0.1, 6.36], [x - 0.05, 6.31], [x + 0.05, 6.31], [x + 0.1, 6.36]], z - 0.76, z + 0.76, { smooth: 60 });
}

/** Nische mit Stahltür und Fluchtwegleuchte. */
function niche(k: Kit, s: number, t: number) {
  const g = k.g;
  k.facade(s, HW - 0.05, t - 1, t + 1, 0.36);
  g.use('quader', { tint: 0xd8d0c2 });
  g.box(0.25, 0, 0, 0.45, 2.3, 0.1, 'kb').box(1.55, 0, 0, 1.75, 2.3, 0.1, 'kb').box(0.25, 2.3, 0, 1.75, 2.5, 0.1, 'k');
  g.use('lack', { tint: 0x2f6f68, gloss: 0.3 }).box(0.45, 0, 0, 1.55, 2.3, 0.03, 'kb', 0.6);
  if (!k.far) {
    g.bevel(0.55, 0.2, 0.03, 1.45, 1.0, 0.05, 0.02, 'k').bevel(0.55, 1.15, 0.03, 1.45, 2.1, 0.05, 0.02, 'k');
    g.use('metall', { metal: 1, tint: 0xe2b867 }).rod([1.35, 1.0, 0.1], [1.15, 1.0, 0.1], 0.018, 5);
  }
  k.board('flucht', 0.6, 2.62, 0.09, 0.8, 0.3, 0.9);
  k.pop();
}

function pipes(k: Kit, s: number, t0: number, t1: number) {
  const g = k.g;
  for (const [y, r, c] of [[0.62, 0.09, 0xb8453a], [0.86, 0.06, 0x51626a]] as const) {
    g.use('lack', { tint: c, gloss: 0.35 }).tube([[s * (HW - 0.2), y, -t0], [s * (HW - 0.2), y, -(t0 + t1) / 2], [s * (HW - 0.2), y, -t1]], r, 8, r, true);
    if (!k.far) for (let t = t0 + 1; t < t1; t += 2.4) g.at(s * (HW - 0.2), y, -t).push(ROT).lathe(0, -0.05, 0, [[r * 1.3, 0], [r * 1.3, 0.1], [r * 0.98, 0.1]], 8).pop().pop();
  }
}

/** Docke der Balustrade für die Ferne: nur der Umriss von vorn, die Normalen gewölbt wie beim gedrehten Stein. */
function baluster(k: Kit, x: number, y: number, z: number) {
  const L: P3 = [-0.8, 0, 0.6];
  const R: P3 = [0.8, 0, 0.6];
  const p = [[0.1, 0], [0.055, 0.14], [0.115, 0.42], [0.062, 0.72], [0.1, 0.88]];
  for (let i = 0; i < p.length - 1; i++) k.g.quad([x - p[i][0], y + p[i][1], z], [x + p[i][0], y + p[i][1], z], [x + p[i + 1][0], y + p[i + 1][1], z], [x - p[i + 1][0], y + p[i + 1][1], z], 1, [L, R, R, L]);
}

/** Portal: Wandscheibe mit Bogenöffnung, Keilsteinkranz, Gesims, Balustrade. */
function portal(k: Kit, t: number) {
  const g = k.g;
  const W = 15;
  const H = 10.6;
  const ring: P2[] = [[-HW, 0], ...VAULT, [HW, 0]];
  k.at(0, 0, -t);
  g.use('quader', { tint: 0xcfc6b8 });
  wall(k, -W, -HW, 0, H);
  wall(k, HW, W, 0, H);
  g.axis = [1, 0, 0];
  for (let i = 1; i < ring.length - 2; i++) {
    const [xa, ya] = ring[i];
    const [xb, yb] = ring[i + 1];
    g.quad([xa, ya, 0], [xb, yb, 0], [xb, H, 0], [xa, H, 0]);
  }
  g.axis = null;
  // Keilsteine: abwechselnd lange und kurze Steine
  const c: P2 = [0, 4.2];
  const steps = 19;
  const path: P2[] = [];
  const total = ring.length - 1;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * total;
    const j = Math.min(total - 1, Math.floor(u));
    const f = u - j;
    path.push([ring[j][0] + (ring[j + 1][0] - ring[j][0]) * f, ring[j][1] + (ring[j + 1][1] - ring[j][1]) * f]);
  }
  for (let i = 0; i < steps; i++) {
    const mid = i === Math.floor(steps / 2);
    const len = mid ? 1.35 : i % 2 ? 0.72 : 0.95;
    const z = mid ? 0.34 : i % 2 ? 0.16 : 0.22;
    g.use('quader', { tint: i % 2 ? 0xe2dacb : 0xc9bda9 });
    const a = path[i];
    const b = path[i + 1];
    const out = (p: P2): P2 => {
      if (p[1] < 4.6) return [p[0] + Math.sign(p[0]) * len, p[1]];
      const l = Math.hypot(p[0] - c[0], p[1] - c[1]);
      return [p[0] + ((p[0] - c[0]) / l) * len, p[1] + ((p[1] - c[1]) / l) * len];
    };
    const oa = out(a);
    const ob = out(b);
    g.quad([a[0], a[1], z], [b[0], b[1], z], [ob[0], ob[1], z], [oa[0], oa[1], z], [0.92, 0.92, 1, 1]);
    g.quad([oa[0], oa[1], z], [ob[0], ob[1], z], [ob[0], ob[1], 0], [oa[0], oa[1], 0]);
    g.quad([b[0], b[1], z], [a[0], a[1], z], [a[0], a[1], -0.6], [b[0], b[1], -0.6], 0.6);
    if (!k.far) {
      g.quad([a[0], a[1], z], [oa[0], oa[1], z], [oa[0], oa[1], 0], [a[0], a[1], 0], 0.8);
      g.quad([ob[0], ob[1], z], [b[0], b[1], z], [b[0], b[1], 0], [ob[0], ob[1], 0], 0.8);
    }
  }
  g.use('quader', { tint: 0xddd5c6 });
  // Pfeilervorlagen, Gesims, Brüstung
  for (const s of [-1, 1])
    for (const x of [6.7, 12.6]) {
      const cx = s * x;
      g.bevel(cx - 0.62, 0, 0, cx + 0.62, H - 0.5, 0.5, 0.05, 'kb', 0.55);
      g.bevel(cx - 0.75, 0, 0, cx + 0.75, 0.9, 0.64, 0.05, 'kb', 0.55);
      g.bevel(cx - 0.75, H - 0.95, 0, cx + 0.75, H - 0.5, 0.62, 0.05, 'k');
    }
  g.strip(-W, W, [[0, H - 0.55], [0.18, H - 0.48], [0.26, H - 0.22], [0.62, H - 0.08], [0.64, H + 0.14], [0, H + 0.2]], { smooth: 40, ao: [0.6, 0.6, 0.8, 1, 1, 1] });
  g.box(-W, H + 1.05, -0.12, W, H + 1.25, 0.36, '');
  for (let x = -W + 0.4; x < W; x += 0.62) {
    if (k.far) baluster(k, x, H + 0.18, 0.16);
    else g.lathe(x, H + 0.18, 0.14, [[0.1, 0], [0.1, 0.06], [0.05, 0.14], [0.12, 0.42], [0.06, 0.72], [0.1, 0.8], [0.1, 0.88]], 7, { smooth: 60 });
  }
  for (const x of [-12.6, -6.7, 0, 6.7, 12.6]) g.bevel(x - 0.34, H + 0.16, -0.16, x + 0.34, H + 1.45, 0.44, 0.04, 'b');
  // Tafel (sie sitzt vorn auf dem Schlussstein) und Wandlaternen
  g.use('metall', { metal: 1, tint: 0xd9b36a, gloss: 0.3 }).bevel(-1.7, H - 1.6, 0.02, 1.7, H - 0.9, 0.42, 0.02, 'k');
  k.board('tunnel', -1.6, H - 1.55, 0.425, 3.2, 0.6, 0.25);
  for (const s of [-1, 1]) {
    const x = s * 6.7;
    g.use('lack', { tint: 0x2b302f, gloss: 0.4 });
    g.tube([[x, 4.3, 0.5], [x, 4.15, 0.75], [x, 4.35, 0.92], [x, 4.55, 0.92]], 0.03, 6);
    g.lathe(x, 5.12, 0.92, [[0.26, 0], [0.18, 0.14], [0.05, 0.24], [0.03, 0.36], [0.001, 0.38]], 8, { smooth: 30 }).lathe(x, 4.5, 0.92, [[0.05, 0], [0.13, 0.05], [0.15, 0.08]], 8);
    g.use('glatt', { tint: 0xffdc9c, emit: 0.5 }).lathe(x, 4.58, 0.92, [[0.13, 0], [0.2, 0.54]], 8);
  }
  ivy(k, -14.6, -8, 3.6, H + 0.4, 0.05, 1.1);
  ivy(k, 8, 14.6, 2.6, H + 0.2, 0.05, 0.9);
  k.pop();
}

/** Hang über dem Portal mit Wiese, Bäumen und kleinen Häusern. */
function hill(k: Kit, t: number) {
  const g = k.g;
  const H = 10.7;
  g.use('gras', { tint: 0xc9cfa2 });
  // vorn liegt die Wiese auf ganzer Breite an der Brüstung an, dahinter steigt sie unregelmäßig
  const top = (x: number, z: number) => H + 5.2 * Math.min(1, z / 15) + (Math.sin(x * 0.31) * 0.5 + Math.abs(x) * 0.06) * Math.min(1, z / 4);
  g.grid(16, 6, (u, v) => {
    const x = -34 + 68 * u;
    const z = 15 * v;
    return [x, top(x, z), -t - z];
  });
  // seitliche Böschungen neben der Wand
  for (const s of [-1, 1]) {
    g.grid(4, 2, (u, v) => {
      const x = s > 0 ? 15 + 19 * u : -34 + 19 * u;
      return [x, (WALK_Y + (top(x, 0) - WALK_Y) * v), -t + 3.5 * (1 - v)];
    });
  }
  const tree = (x: number, z: number, h: number, w: number, fir: boolean) => (fir ? conifer(k, x, top(x, z) - 0.1, -t - z, h, w) : linden(k, x, top(x, z) - 0.1, -t - z, h, w));
  tree(-11.5, 3, 8, 2.1, true);
  tree(-8.4, 7.5, 9, 2.4, true);
  tree(-14.5, 6, 6.6, 2.2, false);
  tree(-19, 4, 9, 2.4, true);
  tree(9.6, 3.4, 6.4, 2.1, false);
  tree(12.6, 8, 9.4, 2.4, true);
  tree(16.4, 4.4, 7.6, 2.1, true);
  tree(21, 6, 7, 2.4, false);
  tree(-1.6, 9.5, 6.8, 2.3, false);
  bush(k, -5.4, top(-5.4, 1.6), -t - 1.6, 0.9, 1.2);
  bush(k, 4.6, top(4.6, 1.4), -t - 1.4, 0.8, 1.1);
  bush(k, 1.2, top(1.2, 1.8), -t - 1.8, 0.7, 0.9, undefined, 0xff8fa3);
  tufts(k, 40, () => {
    const x = k.r(-14, 14);
    return [x, top(x, 1.0), -t - k.r(0.5, 1.4)];
  }, [0.25, 0.45], 0.3);
  k.simple(() => {
    k.at(-7, top(-4, 14) - 0.4, -t - 13.5);
    altbau(k, 9, { floors: 1, tint: 0xf3e2bd, shops: [], roof: 'ziegel', depth: 6 });
    k.pop();
    k.at(5, top(8, 14) - 0.4, -t - 13.5);
    altbau(k, 8, { floors: 1, tint: 0xe3a58a, shops: [], roof: 'mansarde', depth: 6 });
    k.pop();
  });
}

/** Straßenraum vor dem Portal bzw. hinter der Ausfahrt. */
function forecourt(k: Kit, t0: number, t1: number) {
  ballast(k, t0, t1);
  sleepers(k, t0, t1, 0.005);
  openRails(k, t0, t1, 0.005);
  for (const s of [-1, 1]) {
    sidewalk(k, s, t0, t1, 15);
    planter(k, s * 5.6, WALK_Y, -(t0 + t1) / 2, 0.55, s > 0 ? 0xffc857 : 0xff8fa3);
  }
}

export function buildTunnel(k: Kit, part: 'in' | 'mid' | 'out', v: number) {
  if (part === 'in') {
    forecourt(k, 0, PORTAL_FACE);
    portal(k, PORTAL_FACE);
    // Schwelle: Stirn der Fahrbahnplatte, Prellsteine vor den Randwegen
    k.g.use('quader', { tint: 0xc9bda9 }).box(-3.95, -0.12, -PORTAL_FACE - 0.4, 3.95, 0.001, -PORTAL_FACE + 0.02, 'lrbk');
    for (const s of [-1, 1]) k.g.bevel(Math.min(s * 3.86, s * HW), -0.08, -PORTAL_FACE - 0.5, Math.max(s * 3.86, s * HW), 0.42, -PORTAL_FACE + 0.04, 0.03, 'b', 0.6);
    hill(k, PORTAL_FACE);
    shell(k, PORTAL_FACE, L);
    for (const s of [-1, 1]) {
      k.facade(s, FRONT + 4.6, 0, 7.4, WALK_Y);
      altbau(k, 7.4, { floors: 2, tint: s > 0 ? 0xe9b98e : 0xcdd6c4, shops: [], roof: 'ziegel', lintels: ['segment', 'keil'], shutter: s > 0 ? 0x6f4a34 : 0x3f6b74 });
      k.pop();
    }
    return;
  }
  if (part === 'mid') {
    shell(k, 0, L);
    niche(k, v % 2 ? 1 : -1, v % 2 ? 15 : 9);
    pipes(k, v % 2 ? -1 : 1, 0, L);
    // Plakate in Messingrahmen
    for (const [s, t] of (v % 2 ? [[1, 3.2], [-1, 9.4], [-1, 21]] : [[-1, 3], [1, 14.6], [-1, 21.2]]) as [number, number][]) {
      k.facade(s, HW - 0.05, t - 1.2, t + 1.2, 1.0);
      k.g.use('metall', { metal: 1, tint: 0xd9b36a, gloss: 0.3 }).bevel(0.05, -0.05, 0, 1.15, 1.55, 0.05, 0.015, 'k').bevel(1.25, -0.05, 0, 2.35, 1.55, 0.05, 0.015, 'k');
      k.board(k.pick(['p1', 'p2', 'p3'] as const), 0.1, 0, 0.056, 1.0, 1.5, 0.12);
      k.board(k.pick(['p4', 'p5', 'p6'] as const), 1.3, 0, 0.056, 1.0, 1.5, 0.12);
      k.pop();
    }
    return;
  }
  const e = L - EXIT_OPEN;
  shell(k, 0, e);
  rib(k, -e + 0.35, 0.7, 0.3);
  // Rückseite des Portals: von innen nicht zu sehen, aber für den Schattenwurf nötig
  k.simple(() => {
    const g = k.g;
    g.use('quader', { tint: 0xeadcc4 });
    g.box(-15, 0, -e - 0.05, -HW, 11, -e + 0.6, 'b').box(HW, 0, -e - 0.05, 15, 11, -e + 0.6, 'b').box(-HW, 8.14, -e - 0.05, HW, 11, -e + 0.6);
  });
  forecourt(k, e, L);
  for (const s of [-1, 1]) {
    k.facade(s, FRONT + 4.2, e + 0.8, L, WALK_Y);
    altbau(k, 7.2, { floors: 2, tint: s > 0 ? 0xf0cf93 : 0xe6ab92, shops: [], roof: s > 0 ? 'mansarde' : 'ziegel', lintels: ['gesims', 'keil'], balconies: [[0, 1]], quoins: s < 0 });
    k.pop();
  }
  linden(k, -7.4, WALK_Y, -e - 5.4, 6.4, 1.6);
  linden(k, 7.6, WALK_Y, -e - 3.2, 6, 1.5);
}
