// Kristallhöhle: Einfahrt durch das Maul einer riesigen Maske, drinnen Fels mit leuchtenden Kristallen, Tropfsteinen,
// Leuchtpilzen und stillen Wasserbecken. Lage der Einfahrt und Ausfahrt wie beim Tunnel (PORTAL_FACE, EXIT_OPEN).
import { mat4, type P2, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import { GOLD, MOSSY, PALE, STONE, boulder, brazier, causeway, cliff, column, fern, fire, giant, palm, stela, sunDisc, thicket, undergrowth, verge, vines, waterfall, wobble } from './ruinen';
import { EDGE, L, WALK_Y } from './street';
import { EXIT_OPEN, PORTAL_FACE } from './tunnel';

const TAU = Math.PI * 2;
/** halbe Breite am Boden, größte Höhe */
const HW = 6.4;
const TOP = 9.6;

/** Querschnitt: u = 0 links am Boden, 0,5 im Scheitel, 1 rechts am Boden. */
function profile(u: number): P2 {
  const a = Math.PI * (1 - u);
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [Math.sign(c) * Math.pow(Math.abs(c), 0.8) * HW, -0.3 + Math.pow(s, 0.72) * (TOP + 0.3)];
}

/** Buckel im Fels, periodisch über die Abschnittslänge – so passen alle Abschnitte aneinander. */
function bumps(u: number, t: number) {
  const w = (t / L) * TAU;
  return 0.46 * Math.sin(3 * w + u * 9.0) * Math.sin(u * 17 + 0.7) + 0.32 * Math.sin(5 * w - u * 21.0 + 1.3) + 0.2 * Math.sin(9 * w + u * 33.0 + 0.4);
}

const wallPoint = (u: number, t: number, swell = 1): P3 => {
  const [x, y] = profile(u);
  // nach innen (zur Mitte in 3 m Höhe) schieben; am Boden und um die Lampen herum weniger
  const cy = 3.2;
  const l = Math.hypot(x, y - cy) || 1;
  const q = (0.25 + bumps(u, t)) * swell * Math.min(1, Math.min(u, 1 - u) * 7);
  return [x - (x / l) * q, y - ((y - cy) / l) * q, -t];
};

/** Ecken der Öffnung in Portal und Ausfahrt; an den Stößen der Abschnitte liegt der Fels genau auf diesen Kanten. */
const RING = 15;

/** Fels von t0 bis t1. in/out: Hier ist ein Portal – dorthin läuft der Fels glatt aus, sonst klaffte dahinter ein Spalt. */
function shell(k: Kit, t0: number, t1: number, portal: { in?: boolean; out?: boolean } = {}) {
  const g = k.g;
  const nu = k.far ? RING : RING * 2;
  const wall = (u: number, t: number): P3 => {
    const swell = Math.min(1, portal.in ? (t - t0) / 3.2 : 1, portal.out ? (t1 - t) / 3.2 : 1);
    return wallPoint(u, t, Math.max(0, swell));
  };
  const nv = Math.max(2, Math.round((t1 - t0) / (k.far ? 3 : 1.2)));
  g.use('fels', { tint: 0xa9b3c4 }).grid(nu, nv, (u, v) => {
    const t = t1 + (t0 - t1) * v;
    const i = Math.round(u * nu);
    if (nu === RING || i % 2 === 0 || (v > 0 && v < 1)) return wall(u, t);
    const [a, b] = [wall((i - 1) / nu, t), wall((i + 1) / nu, t)];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -t];
  }, (u) => 0.55 + 0.45 * Math.sin(Math.PI * u));
  causeway(k, t0, t1, false);
  // Randschwellen und Geröll am Fuß der Wand
  for (const s of [-1, 1]) {
    g.use('fels', { tint: 0x9aa3b2, scale: 0.7 }).grid(3, nv, (u, v) => {
      const t = t0 + (t1 - t0) * v;
      const w = (t / L) * TAU;
      const q = s > 0 ? u : 1 - u;
      const x = EDGE - 0.05 + q * 2.6;
      return [s * x, q < 0.05 ? -0.02 : 0.1 + 0.3 * q + 0.14 * Math.sin(4 * w + q * 5 + s) * q, -t];
    }, (u) => 0.5 + 0.4 * (s > 0 ? 1 - u : u));
  }
  // hängende Kristalle genau dort, wo der Shader die Lampen annimmt (x ±2,55, alle 6 m)
  for (let t = Math.floor(t0 / 6) * 6 + 3; t < t1 - 0.8; t += 6) if (t > t0 + 0.8) for (const s of [-1, 1]) cluster(k, s * 2.55, 8.9, -t, -1, 1, (t / 6 + (s > 0 ? 1 : 0)) % 3 < 1 ? VIOLET : CYAN);
}

const CYAN = 0x52f0ff;
const VIOLET = 0xb98cff;
const AMBER = 0xffc05a;

/** Sechskantiger Kristall von p aus in Richtung d. */
function crystal(k: Kit, p: P3, d: P3, len: number, r: number, tint: number, emit: number) {
  const g = k.g;
  const l = Math.hypot(...d) || 1;
  const [dx, dy, dz] = [d[0] / l, d[1] / l, d[2] / l];
  // y-Achse auf d drehen
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.acos(Math.max(-1, Math.min(1, dy)));
  k.push(mat4.move(...p).multiply(mat4.rotY(yaw)).multiply(mat4.rotX(pitch)));
  const seg = k.far ? 5 : 6;
  g.use('glatt', { tint, emit: emit * 0.5, gloss: 0.75 }).lathe(0, 0, 0, [[r * 0.72, 0], [r, len * 0.34]], seg, { smooth: 0, aoLow: 0.5 });
  g.use('glatt', { tint, emit: emit * 0.64, gloss: 0.8 }).lathe(0, len * 0.34, 0, [[r, 0], [r * 0.82, len * 0.42]], seg, { smooth: 0 });
  g.use('glatt', { tint, emit: emit * 0.8, gloss: 0.8 }).lathe(0, len * 0.76, 0, [[r * 0.82, 0], [0.001, len * 0.24]], seg, { smooth: 0 });
  k.pop();
}

/** Kristallgruppe; dir −1 hängt von der Decke, +1 wächst aus dem Boden. */
const cluster = part((k: Kit, x: number, y: number, z: number, dir: 1 | -1, s: number, tint: number = CYAN) => {
  crystal(k, [x, y, z], [k.r(-0.08, 0.08), dir, k.r(-0.08, 0.08)], 2.55 * s, 0.24 * s, tint, 0.72);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + k.r(-0.3, 0.3);
    const w = k.r(0.3, 0.62);
    const len = k.r(1.0, 1.9) * s;
    const r = k.r(0.1, 0.18) * s;
    if (k.far && i > 2) continue;
    crystal(k, [x + Math.cos(a) * 0.16 * s, y, z + Math.sin(a) * 0.3 * s], [Math.cos(a) * w, dir, Math.sin(a) * w * 1.3], len, r, tint, 0.6);
  }
});

/** Tropfstein: hängend oder stehend. */
function drip(k: Kit, x: number, y: number, z: number, h: number, r: number, dir: 1 | -1) {
  const n = k.far ? 6 : 9;
  const p: [number, number][] = [[r, 0], [r * 0.62, h * 0.22], [r * 0.5, h * 0.4], [r * 0.26, h * 0.7], [0.001, h]];
  const g = k.g.use('fels', { tint: 0xb9c0cc, scale: 0.4 });
  if (dir > 0) g.lathe(x, y, z, p, n, { smooth: 80, aoLow: 0.6 });
  else g.lathe(x, y - h, z, [...p].reverse().map(([a, b]) => [a, h - b] as const), n, { smooth: 80 });
}

const drips = part((k: Kit, t0: number, t1: number, n: number) => {
  for (let i = 0; i < n; i++) {
    const t = t0 + ((i + k.r(0.1, 0.9)) / n) * (t1 - t0);
    const u = k.pick([k.r(0.2, 0.33), k.r(0.67, 0.8), k.r(0.46, 0.54)]);
    const [x, y] = wallPoint(u, t);
    drip(k, x, y + 0.25, -t, k.r(0.7, 1.7), k.r(0.16, 0.3), -1);
  }
});

const mushrooms = part((k: Kit, x: number, y: number, z: number, s: number, tint: number) => {
  for (let i = 0; i < 5; i++) {
    const [px, pz] = [x + k.r(-0.45, 0.45) * s, z + k.r(-0.6, 0.6) * s];
    const h = k.r(0.3, 0.85) * s;
    const r = h * k.r(0.42, 0.58);
    k.g.use('glatt', { tint: 0xd8dbe6 }).rod([px, y - 0.1, pz], [px, y + h, pz], r * 0.22, 6, r * 0.16);
    k.g.use('glatt', { tint, emit: 0.46, gloss: 0.4 }).lathe(px, y + h - 0.03, pz, [[0.001, 0], [r * 0.9, -0.02], [r, 0.05 * s], [r * 0.7, 0.22 * s], [0.001, 0.32 * s]], k.far ? 7 : 11, { smooth: 60 });
  }
});

/** Portal: Felswand mit einer Maske, durch deren Maul der Weg führt. */
function mask(k: Kit, t: number) {
  const g = k.g;
  k.at(0, 0, -t);
  // Mauer um die Öffnung (Öffnung: Querschnitt der Höhle)
  const ring: P2[] = Array.from({ length: RING + 1 }, (_, i) => profile(i / RING));
  const H = 16.5;
  const W = 13;
  g.use('tempelstein', { tint: STONE });
  g.axis = [1, 0, 0];
  for (let i = 0; i < RING; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    if (b[0] - a[0] < 0.02) continue;
    g.quad([a[0], a[1], 0], [b[0], b[1], 0], [b[0], H, 0], [a[0], H, 0], 0.9);
  }
  g.axis = null;
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [HW, W] : [-W, -HW];
    g.quad([a, -0.3, 0], [b, -0.3, 0], [b, H, 0], [a, H, 0], [0.6, 0.6, 1, 1]);
  }
  // Maulrand: Lippen als dicker Wulst
  const lip = (d: number): P3[] => Array.from({ length: 21 }, (_, i) => {
    const [x, y] = profile(0.03 + (i / 20) * 0.94);
    const l = Math.hypot(x, y - 3.2) || 1;
    return [x + (x / l) * d, y + ((y - 3.2) / l) * d, 0.12];
  });
  g.use('tempelstein', { tint: PALE, scale: 0.8 }).tube(lip(0.34), 0.62, k.far ? 7 : 11);
  g.use('metall', GOLD).tube(lip(1.08), 0.13, k.far ? 5 : 8);
  // Reißzähne: oben zwei große, dazwischen kleine
  g.use('glatt', { tint: 0xfff3da, gloss: 0.35 });
  const tooth = (x: number, y: number, len: number, r: number) => g.lathe(x, y - len, 0.3, [[0.001, 0], [r * 0.55, len * 0.35], [r, len * 0.8], [r * 0.9, len]], k.far ? 6 : 9, { smooth: 70 });
  for (const s of [-1, 1]) {
    tooth(s * 4.0, 8.5, 2.5, 0.46);
    tooth(s * 2.4, 9.5, 1.3, 0.32);
    tooth(s * 0.85, 9.8, 1.1, 0.28);
  }
  // Nase, Brauen, Augen
  g.use('tempelstein', { tint: PALE });
  g.strip(-1.5, 1.5, [[0.1, 10.6], [1.5, 10.8], [1.4, 11.7], [0.8, 13.4], [0, 13.6]], { smooth: 30, caps: true });
  for (const s of [-1, 1]) {
    g.use('glatt', { tint: 0x2f332c }).lathe(s * 0.72, 10.78, 0.95, [[0.001, 0.0], [0.3, 0.02], [0.32, 0.3]], 8);
    g.use('tempelstein', { tint: PALE });
    k.push(mat4.move(s * 4.1, 12.9, 0.25).multiply(mat4.rotZ(s * -0.2)));
    g.bevel(-2.3, 0.75, -0.3, 2.3, 1.55, 1.05, 0.12, 'k');
    g.bevel(-2.0, -1.1, -0.3, 2.0, 0.75, 0.32, 0.12, 'k');
    g.use('glatt', { tint: 0x20302e }).box(-1.55, -0.72, 0.3, 1.55, 0.66, 0.36, 'k');
    k.push(mat4.move(0, 0, 0.36).multiply(mat4.rotX(Math.PI / 2)));
    g.use('glatt', { tint: 0x46ffe0, emit: 0.62, gloss: 0.6 }).lathe(0, 0, 0, [[0.62, 0], [0.46, 0.16], [0.001, 0.26]], k.far ? 9 : 18, { smooth: 80 });
    g.use('metall', GOLD).lathe(0, 0, 0, [[0.82, 0], [0.82, 0.12], [0.64, 0.14], [0.62, 0]], k.far ? 9 : 18);
    k.pop();
    k.pop();
    // Ohrscheiben und Seitenpfeiler
    g.use('relief', { tint: PALE, scale: 1.1 });
    g.bevel(s > 0 ? 8.6 : -12.0, 0, -0.4, s > 0 ? 12.0 : -8.6, 10.4, 0.9, 0.08, 'bk', 0.6);
    g.use('tempelstein', { tint: STONE, scale: 0.7 }).bevel(s > 0 ? 8.3 : -12.3, 10.4, -0.6, s > 0 ? 12.3 : -8.3, 11.3, 1.2, 0.08, 'k', 0.75);
    k.push(mat4.move(s * 10.3, 13.1, 0.1).multiply(mat4.rotX(Math.PI / 2)));
    g.use('metall', GOLD).lathe(0, 0, 0, [[1.35, 0], [1.35, 0.3], [1.1, 0.42], [0.9, 0.3], [0.4, 0.3], [0.001, 0.62]], k.far ? 12 : 24, { smooth: 35 });
    k.pop();
    brazier(k, s * 7.9, WALK_Y, 1.6, 1.6, 1.35);
  }
  // Stirnband und Federkrone
  g.use('relief', { tint: PALE, scale: 0.75 }).bevel(-9, 14.9, -0.3, 9, 16.5, 1.0, 0.08, 'k');
  sunDisc(k, 0, 15.7, 1.05, 0.95, 14);
  const feathers = 11;
  for (let i = 0; i < feathers; i++) {
    const a = (i / (feathers - 1) - 0.5) * 1.9;
    const x = a * 7.6;
    const h = 4.4 - Math.abs(a) * 1.3;
    g.use('glatt', { tint: [0x2fb59a, 0xf0b545, 0xd9543f][i % 3], gloss: 0.3 });
    k.push(mat4.move(x, 16.3, -0.1).multiply(mat4.rotZ(-a * 0.55)));
    g.bevel(-0.52, 0, -0.18, 0.52, h * 0.72, 0.18, 0.1, 'b');
    // Die Spitze beginnt unter der Fase, sonst sieht man von unten in sie hinein
    const q = h * 0.72 - 0.1;
    g.tri3([-0.52, q, 0.18], [0.52, q, 0.18], [0, h, 0.0]).tri3([0.52, q, -0.18], [-0.52, q, -0.18], [0, h, 0.0]);
    g.tri3([0.52, q, 0.18], [0.52, q, -0.18], [0, h, 0]).tri3([-0.52, q, -0.18], [-0.52, q, 0.18], [0, h, 0]);
    k.pop();
  }
  vines(k, -12.6, -8, 16.2, 0.95, 4.6, 0.8);
  vines(k, 8, 12.6, 16.2, 0.95, 4.2, 0.8);
  k.pop();
}

/** Berg hinter und neben dem Portal. */
function berg(k: Kit, t: number) {
  const g = k.g;
  const top = (x: number, z: number) => 15.2 + 5.5 * Math.min(1, z / 16) + 1.6 * wobble(x * 0.22, z * 0.2, 4) * Math.min(1, z / 5) - Math.max(0, Math.abs(x) - 12) * 0.16;
  g.use('gras', { tint: 0xd7e2b4 }).grid(k.far ? 12 : 20, 5, (u, v) => {
    const x = -44 + 88 * u;
    const z = 0.2 + 16 * v;
    return [x, top(x, z), -t - z];
  });
  for (const s of [-1, 1]) {
    k.push(mat4.move(0, 0, -t));
    cliff(k, s > 0 ? 12.6 : -44, s > 0 ? 44 : -12.6, -0.6, 15.3, 1.0, 51 + s, 1.6, 1.4);
    for (let i = 0; i < 4; i++) {
      const x = s * (15 + i * 5.4 + k.r(-1, 1));
      palm(k, x, WALK_Y, k.r(3.2, 5), k.r(6, 9), 3);
      fern(k, x + 2, WALK_Y, 2.6, 1.8, 0.6);
    }
    boulder(k, s * 14.5, 0.1, 3.0, 1.8, 1.4, 1.5);
    k.pop();
    giant(k, s * 13, top(s * 13, 5) - 0.3, -t - 5, 12, 4.6);
    palm(k, s * 5.5, top(s * 5.5, 4) - 0.2, -t - 4, 6.5, 2.8);
  }
  waterfall(k, 17.5, 21.5, 0.2, 15, -t + 1.4, 1.2);
  k.push(mat4.move(-44, 18.5, -t - 13));
  thicket(k, 0, 88, 0, 8);
  k.pop();
}

function forecourt(k: Kit, t0: number, t1: number) {
  causeway(k, t0, t1);
  verge(k, t0, t1, 16);
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [15.9, 60] : [-60, -15.9];
    k.g.use('gras', { tint: 0xe2eac0 }).quad([a, WALK_Y - 0.01, -t0], [b, WALK_Y - 0.01, -t0], [b, WALK_Y - 0.01, -t1], [a, WALK_Y - 0.01, -t1]);
  }
}

export function buildHoehle(k: Kit, where: 'in' | 'mid' | 'out', v: number) {
  k.second = 'lindeA';
  const g = k.g;
  if (where === 'in') {
    forecourt(k, 0, PORTAL_FACE);
    mask(k, PORTAL_FACE);
    berg(k, PORTAL_FACE);
    shell(k, PORTAL_FACE, L, { in: true });
    drips(k, PORTAL_FACE + 4, L, 5);
    for (const s of [-1, 1]) stela(k, s * 11.4, WALK_Y, -3.4, 3.4, 1.3, s * 0.05);
    undergrowth(k, 10, () => [(k.chance(0.5) ? 1 : -1) * k.r(9.6, 15), WALK_Y, -k.r(0.8, 6)], 1.1);
    return;
  }
  if (where === 'mid') {
    shell(k, 0, L);
    drips(k, 1, L - 1, 13);
    const spot = (s: number, t: number, x = 5.35): P3 => [s * x, 0.22, -t];
    if (v === 0) {
      // Kristallhain links, Pilze rechts
      for (const [t, q] of [[4, 0.8], [6.4, 1.2], [9.2, 0.75]] as const) cluster(k, ...spot(-1, t), 1, q, t > 6 && t < 7 ? VIOLET : CYAN);
      cluster(k, ...spot(1, 20.4), 1, 0.95, VIOLET);
      mushrooms(k, ...spot(1, 9), 1.2, 0x7dffb8);
      mushrooms(k, ...spot(1, 13.4, 5.6), 0.9, AMBER);
      for (const t of [15, 17]) drip(k, -5.4, 0.1, -t, k.r(1.2, 2.2), 0.42, 1);
    } else if (v === 1) {
      // Wasserfall in ein leuchtendes Becken
      k.facade(1, 5.75, 6, 18, 0);
      waterfall(k, 4, 7.4, 0.25, 6.6, -0.5, 0.5);
      // Felsnase, über die das Wasser kommt
      for (const [x, y, q] of [[3.3, 5.7, 0.9], [4.5, 6.2, 1.05], [5.8, 6.35, 1.1], [7.0, 6.1, 1.0], [8.1, 5.6, 0.8]] as const) boulder(k, x, y, 0.35, q * 0.95, q * 0.62, q * 0.7);
      k.water.raw(0, 0, 0, 0, 0x2fe0d8).quad([1.2, 0.24, 1.35], [10.8, 0.24, 1.35], [10.8, 0.24, -0.6], [1.2, 0.24, -0.6]);
      g.use('tempelstein', { tint: MOSSY, scale: 0.5 }).bevel(1.0, 0, 1.3, 11, 0.4, 1.58, 0.05, 'b', 0.6).bevel(1.0, 0, -0.6, 1.3, 0.4, 1.3, 0.05, 'bf', 0.6).bevel(10.7, 0, -0.6, 11, 0.4, 1.3, 0.05, 'bf', 0.6);
      k.pop();
      cluster(k, ...spot(1, 3.4), 1, 1.0, CYAN);
      cluster(k, ...spot(1, 21), 1, 0.8, CYAN);
      cluster(k, ...spot(-1, 12), 1, 1.1, VIOLET);
      mushrooms(k, ...spot(-1, 17.4), 1.1, 0x7dffb8);
      drip(k, -5.3, 0.1, -5, 2.1, 0.45, 1);
    } else {
      // verschütteter Tempel: Säulen und Kopf im Fels
      for (const t of [4.5, 19.5]) for (const s of [-1, 1]) column(k, s * 5.2, 0.1, -t, 4.6, 0.36);
      for (const s of [-1, 1]) {
        k.facade(s, 5.4, 6.4, 17.6, 0.1);
        g.use('relief', { tint: 0xd8dce4, scale: 1.0 }).bevel(1.2, 0, -1.4, 10, 2.9, 0, 0.06, 'b', 0.6);
        g.use('metall', GOLD).box(1.15, 2.9, -1.4, 10.05, 3.02, 0.05, 'b');
        fire(k, 5.6, 3.1, -0.5, 0.8);
        k.pop();
      }
      cluster(k, ...spot(1, 22), 1, 0.7, AMBER);
      cluster(k, ...spot(-1, 1.8), 1, 0.7, CYAN);
    }
    return;
  }
  const e = L - EXIT_OPEN;
  shell(k, 0, e, { out: true });
  drips(k, 1, e - 4, 6);
  mushrooms(k, -5.4, 0.2, -7, 1.1, 0x7dffb8);
  // Felsrahmen an der Ausfahrt und Rückseite des Bergs (für den Schattenwurf)
  k.simple(() => {
    g.use('fels', { tint: 0xe6e0d0 });
    const ring = Array.from({ length: RING + 1 }, (_, i) => profile(i / RING));
    for (let i = 0; i < RING; i++) {
      const [a, b] = [ring[i], ring[i + 1]];
      if (b[0] - a[0] < 0.02) continue;
      g.quad([b[0], b[1], -e], [a[0], a[1], -e], [a[0], 15, -e], [b[0], 15, -e]);
    }
    g.box(-16, -0.3, -e - 0.05, -HW, 15, -e + 0.8, 'b').box(HW, -0.3, -e - 0.05, 16, 15, -e + 0.8, 'b');
  });
  forecourt(k, e, L);
  for (const s of [-1, 1]) {
    column(k, s * 7.4, WALK_Y, -e - 2.2, 5.4, 0.5);
    brazier(k, s * 7.2, WALK_Y, -e - 5, 1.3, 1.1);
    palm(k, s * 9.4, WALK_Y, -e - 5.4, 7.4, 3);
    k.facade(s, 17, e, L, 0);
    thicket(k, 0, EXIT_OPEN, 0, 9.5);
    k.pop();
  }
  undergrowth(k, 9, () => [(k.chance(0.5) ? 1 : -1) * k.r(9, 15), WALK_Y, -k.r(e + 0.8, L - 0.6)], 1.1);
}
