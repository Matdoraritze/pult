// Straßenbahn der „Wortstadt“: abgerundeter Wagenkasten, geteilte Frontscheibe mit Fahrgastraum dahinter, Türen,
// Zielschild, Dachaufbauten mit Stromabnehmer. Vorderkante bei z = 0, der Wagen reicht nach −z.
// Die einfache Fassung hat dieselben Teile an denselben Stellen, nur mit weniger Ecken: Beim Näherkommen soll nichts
// auftauchen oder die Form wechseln.
import { GLASS } from '../atlas';
import { mat4, type P3 } from '../mesh';
import { smoothstep } from '../../util';
import type { Kit } from '../world/kit';
import type { SignName } from '../world/signs';

export const TRAM_LEN = 10.35;
const HW = 1.06;
/** Tiefe der Frontrundung */
const RZ = 0.95;

export interface Livery {
  main: number;
  upper: number;
  roof: number;
  sign: SignName;
}
export const LIVERIES: readonly Livery[] = [
  { main: 0x97453a, upper: 0xeee0c4, roof: 0xb7b2a6, sign: 'ziel1' },
  { main: 0x44756d, upper: 0xeee0c4, roof: 0xaeb1a8, sign: 'ziel2' },
  { main: 0xc4964a, upper: 0xece6d6, roof: 0x9aa0a0, sign: 'ziel3' },
];

type O = [x: number, z: number, nx: number, nz: number, front: number];

/** Stützpunkte der Front, 0 = linke, 1 = rechte Ecke. Die Holme der Frontscheibe liegen in beiden Listen. */
const FINE = Array.from({ length: 25 }, (_, i) => i / 24);
const COARSE = [0, 1 / 24, 1 / 8, 5.5 / 24, 1 / 3, 1 / 2, 2 / 3, 18.5 / 24, 7 / 8, 23 / 24, 1];

/** Umriss von links hinten über die Front nach rechts hinten. */
function outline(stops: readonly number[]): O[] {
  const fine: [number, number][] = [];
  for (let i = 0; i <= 240; i++) {
    const th = (i / 240 - 0.5) * Math.PI;
    const c = Math.pow(Math.abs(Math.cos(th)), 0.5);
    const s = Math.pow(Math.abs(Math.sin(th)), 0.5) * Math.sign(Math.sin(th));
    fine.push([HW * s, -RZ * (1 - c)]);
  }
  const acc = [0];
  for (let i = 1; i < fine.length; i++) acc.push(acc[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = acc[acc.length - 1];
  const pts: [number, number][] = [[-HW, -TRAM_LEN], [-HW, -5.6]];
  let j = 0;
  for (const q of stops) {
    const w = q * total;
    while (j < acc.length - 2 && acc[j + 1] < w) j++;
    const f = (w - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
    pts.push([fine[j][0] + (fine[j + 1][0] - fine[j][0]) * f, fine[j][1] + (fine[j + 1][1] - fine[j][1]) * f]);
  }
  pts.push([HW, -5.6], [HW, -TRAM_LEN]);
  return pts.map(([x, z], i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [x, z, -dz / l, dx / l, Math.pow(Math.max(0, (z + RZ) / RZ), 0.6)];
  });
}

/** Die Front neigt sich über der Brüstung nach hinten. */
const lean = (y: number) => 0.36 * Math.pow(smoothstep(1.35, 3.15, y), 1.15);
/** Wände ziehen über der Brüstung leicht ein. */
const tuck = (y: number) => 0.05 * smoothstep(1.4, 2.9, y);

function shell(o: O, y: number, out = 0): P3 {
  const q = tuck(y) - out;
  return [o[0] - o[2] * q, y, o[1] - o[3] * q - lean(y) * o[4]];
}

export function buildTram(k: Kit, l: Livery) {
  const g = k.g;
  const far = k.far;
  const fine = outline(FINE);
  const line = far ? outline(COARSE) : fine;
  const n = line.length - 1;
  const at = (u: number) => line[Math.round(u * n)];
  const band = (y0: number, y1: number, steps: number, out = 0, ao0 = 1, ao1 = 1) =>
    g.grid(n, steps, (u, v) => shell(at(u), y0 + (y1 - y0) * v, out), (_u, v) => ao0 + (ao1 - ao0) * v);

  // Wagenkasten in Bändern
  g.use('glatt', { tint: l.main, gloss: 0.62 });
  band(0.26, 0.9, 1, 0, 0.6, 1);
  band(0.95, 1.44, 1);
  g.use('metall', { metal: 1, tint: 0xf0cf88, gloss: 0.4 });
  band(0.9, 0.95, 1, 0.012);
  band(1.44, 1.5, 1, 0.014);
  g.use('lack', { tint: 0x3a3a38, gloss: 0.3 });
  band(1.5, 2.66, far ? 1 : 3, -0.004);
  g.use('glatt', { tint: l.upper, gloss: 0.55 });
  band(2.66, 2.92, 1);
  // Dachrundung
  g.use('glatt', { tint: l.roof, gloss: 0.2 });
  const steps = far ? 2 : 4;
  g.grid(n, steps, (u, v) => {
    const a = (v * Math.PI) / 2;
    const p = shell(at(u), 2.92, -0.34 * (1 - Math.cos(a)));
    return [p[0], 2.92 + 0.34 * Math.sin(a), p[2]];
  });
  const half = Math.floor(n / 2);
  g.grid(far ? 2 : 4, half, (u, v) => {
    const i = half - Math.round(v * half);
    const a = shell(line[i], 2.92, -0.34);
    const b = shell(line[n - i], 2.92, -0.34);
    // vorn läuft die Wölbung flach aus, sonst stünde dort ein dunkler Grat
    return [a[0] + (b[0] - a[0]) * u, 3.26 + 0.05 * (1 - (2 * u - 1) ** 2) * Math.min(1, v * half), (a[2] + b[2]) / 2];
  });
  // Rückwand
  g.use('glatt', { tint: l.main });
  g.quad([HW, 0.26, -TRAM_LEN], [-HW, 0.26, -TRAM_LEN], [-HW + 0.05, 2.92, -TRAM_LEN], [HW - 0.05, 2.92, -TRAM_LEN], 0.6);
  // Unterbau
  g.use('lack', { tint: 0x3b3a39 });
  g.box(-0.92, 0.06, -TRAM_LEN + 0.3, 0.92, 0.3, -0.42, 't', 0.45);

  // Frontscheibe in drei Feldern
  const glass = k.glass;
  const seed = 0.37 + l.main * 1e-9;
  const pane = (i0: number, i1: number, y0: number, y1: number, nv: number) => {
    const m = i1 - i0;
    glass.raw(GLASS.zug, seed, 1.9 / 8, (y1 - y0) / 8, 0xffffff);
    glass.grid(m, nv, (u, v) => shell(line[i0 + Math.round(u * m)], y0 + (y1 - y0) * v, 0.006));
  };
  const posts = far ? [4, 6, 8, 10] : [5, 10, 18, 23];
  for (let i = 0; i < 3; i++) pane(posts[i], posts[i + 1], 1.56, 2.6, far ? 1 : 3);
  // Holme und Wischer
  const c = 14;
  g.use('glatt', { tint: l.upper, gloss: 0.55 });
  for (const i of [5, 10, 18, 23]) g.tube((far ? [1.52, 2.65] : [1.52, 1.9, 2.28, 2.65]).map((y) => shell(fine[i], y, 0.008)), i === 10 || i === 18 ? 0.022 : 0.045, 5);
  g.use('lack', { tint: 0x26282a });
  for (const s of [-1, 1]) {
    const a = shell(fine[c + s * 2], 1.55, 0.03);
    const b = shell(fine[c + s * 5], 2.05, 0.03);
    g.rod(a, b, 0.012, 4).rod([b[0] - 0.1, b[1] + 0.22, b[2] - 0.03], [b[0] + 0.06, b[1] - 0.24, b[2] + 0.045], 0.014, 4);
  }

  // Zielschild über der Scheibe
  g.use('lack', { tint: 0x30322f, gloss: 0.4 });
  g.bevel(-0.7, 2.63, -0.6, 0.7, 2.98, -0.19, 0.035, 'k');
  k.board(l.sign, -0.64, 2.68, -0.185, 1.28, 0.24, 0.85);

  // Scheinwerfer
  const lamp = (x: number, y: number, z: number, r: number, e: number) => {
    k.push(mat4.move(x, y, z).multiply(mat4.rotX(Math.PI / 2)));
    g.use('metall', { metal: 1, tint: 0xf4efe4, gloss: 0.55 }).lathe(0, 0, 0, [[r * 1.3, -0.06], [r * 1.3, 0.03], [r * 1.16, 0.055], [r, 0.05]], 18);
    g.use('glatt', { tint: 0xfff0d0, emit: e }).lathe(0, 0, 0, [[r, 0.045], [r * 0.7, 0.075], [0.001, 0.09]], 16, { smooth: 80 });
    k.pop();
  };
  lamp(0, 1.16, 0.0, 0.15, 0.62);
  for (const s of [-1, 1]) lamp(s * 0.72, 0.72, -0.05, 0.085, 0.5);
  g.use('glatt', { tint: 0xff6a4a, emit: 0.4 });
  for (const s of [-1, 1]) g.box(s * 0.84 - 0.05, 2.74, -0.5, s * 0.84 + 0.05, 2.82, -0.36, 'kb');

  // Stoßleiste und Bahnräumer
  g.use('lack', { tint: 0x37383a });
  g.tube(line.slice(2, n - 1).map((o) => [o[0] + o[2] * 0.02, 0.47, o[1] + o[3] * 0.02] as P3), 0.07, far ? 4 : 7);
  g.grid(n - 6, 1, (u, v) => {
    const o = line[3 + Math.round(u * (n - 6))];
    return [o[0] * 0.9, 0.05 + v * 0.22, o[1] - 0.1 - 0.12 * v];
  }, (_u, v) => 0.7 - 0.3 * v);
  // Wappen: Buch im Messingring
  k.push(mat4.move(0, 0.72, 0.012).multiply(mat4.rotX(Math.PI / 2)));
  g.use('metall', { metal: 1, tint: 0xf0cf88, gloss: 0.4 }).lathe(0, 0, 0, [[0.17, 0], [0.17, 0.02], [0.14, 0.03], [0.13, 0.012], [0.001, 0.012]], 20);
  k.pop();
  g.use('metall', { metal: 1, tint: 0xfff0c8, gloss: 0.5 });
  g.quad([-0.09, 0.67, 0.034], [0, 0.65, 0.028], [0, 0.77, 0.028], [-0.09, 0.79, 0.034]).quad([0, 0.65, 0.028], [0.09, 0.67, 0.034], [0.09, 0.79, 0.034], [0, 0.77, 0.028]);
  // Spiegel
  for (const s of [-1, 1]) {
    g.use('lack', { tint: 0x2c2e30 });
    g.tube([[s * 0.98, 2.5, -0.62], [s * 1.12, 2.52, -0.48], [s * 1.16, 2.4, -0.45]], 0.014, 5);
    g.bevel(s * 1.16 - 0.07, 2.08, -0.49, s * 1.16 + 0.07, 2.4, -0.43, 0.02);
  }

  // Seiten: Fenster, Türen, Pfosten
  for (const s of [1, -1]) {
    // örtlich: x läuft beim Blick auf die Wand nach rechts, z zeigt nach außen
    k.facade(s, -HW, 0, TRAM_LEN);
    const X = (d0: number, d1: number): [number, number] => (s > 0 ? [TRAM_LEN - d1, d1 - d0] : [d0, d1 - d0]);
    // Fensterband: Scheiben und Pfosten folgen der leicht nach innen geneigten Wand (Unterkante bei y = 1,5)
    k.push(mat4.move(0, 1.5, -tuck(1.5)).multiply(mat4.rotX(-Math.atan((tuck(2.66) - tuck(1.5)) / 1.16))));
    const roomA = { x: X(1.1, 5.5)[0], y: 0.05, w: 4.4, h: 1.05, seed };
    const roomB = { x: X(5.5, 10.2)[0], y: 0.05, w: 4.7, h: 1.05, seed: seed + 0.11 };
    for (const [a, b, room] of [[2.52, 3.92, roomA], [4.02, 5.42, roomA], [7.12, 8.52, roomB], [8.62, 10.02, roomB]] as const) {
      const [x, w] = X(a, b);
      k.pane(x, 0.07, 0.012, w, 1.04, 'zug', 0xffffff, 1, 0, room);
      // Klappfenster-Steg
      g.use('metall', { metal: 1, tint: 0xe6e2d8 }).box(x, 0.74, 0, x + w, 0.77, 0.026, far ? 'ktblr' : 'klr');
    }
    // Pfosten zwischen den Fenstern
    g.use('glatt', { tint: l.upper, gloss: 0.55 });
    for (const d of [1.06, 2.46, 3.97, 5.48, 7.06, 8.57, 10.08]) {
      const [x] = X(d - 0.05, d + 0.05);
      g.box(x, 0, 0, x + 0.1, 1.17, 0.034, 'ktb');
    }
    k.pop();
    // Türen: zwei Flügel mit hohem Glas
    for (const [a, b, room] of [[1.14, 2.4, roomA], [5.54, 7.0, roomB]] as const) {
      const [x, w] = X(a, b);
      g.use('lack', { tint: 0x2b2d2e }).box(x - 0.02, 0.4, -0.06, x + w + 0.02, 2.66, 0.012, 'kb');
      g.use('glatt', { tint: l.upper, gloss: 0.55 });
      for (const i of [0, 1]) {
        const x0 = x + (i * w) / 2 + 0.02;
        const ww = w / 2 - 0.04;
        g.box(x0, 0.42, 0, x0 + ww, 0.95, 0.024, far ? 'ktb' : 'kb').box(x0, 2.58, -0.03, x0 + ww, 2.64, 0.024, far ? 'kblr' : 'k');
        g.box(x0, 0.95, -0.03, x0 + 0.06, 2.58, 0.024, 'ktb').box(x0 + ww - 0.06, 0.95, -0.03, x0 + ww, 2.58, 0.024, 'ktb');
        k.pane(x0 + 0.06, 0.95, 0.016, ww - 0.12, 1.63, 'zug', 0xffffff, 1, 0, { ...room, y: 1.55 });
      }
      g.use('metall', { metal: 1, tint: 0xf0cf88, gloss: 0.4 });
      if (!far) for (const q of [-0.07, 0.07]) g.rod([x + w / 2 + q, 1.05, 0.05], [x + w / 2 + q, 1.75, 0.05], 0.014, 5);
      g.use('riffel', { metal: 0.6 }).box(x, 0.33, -0.05, x + w, 0.4, 0.05, far ? 'kb' : 'k');
    }
    // Fugen im Blech
    g.use('lack', { tint: 0x2b2320 });
    for (const d of [2.46, 3.97, 5.48, 7.06, 8.57]) {
      const [x] = X(d - 0.006, d + 0.006);
      g.box(x, 0.3, -0.01, x + 0.012, 0.89, 0.002, 'ktblr');
    }
    k.board('nummer', X(3.1, 3.5)[0], 0.98, 0.006, 0.4, 0.4, 0);
    k.pop();
  }

  // Drehgestelle, aus der Ferne im Schatten unter dem Wagen
  if (!far)
    for (const z of [-2.1, -8.2]) {
      g.use('lack', { tint: 0x4a4845 });
      for (const s of [-1, 1]) g.bevel(s * 0.86 - 0.05, 0.14, z - 0.95, s * 0.86 + 0.05, 0.34, z + 0.95, 0.03, 't', 0.6);
      for (const q of [-0.62, 0.62])
        for (const s of [-1, 1]) {
          k.push(mat4.move(s * 0.72, 0.31, z + q).multiply(mat4.rotZ(-s * Math.PI / 2)));
          g.use('metall', { metal: 1, tint: 0x9a948c }).lathe(0, -0.06, 0, [[0.34, 0], [0.34, 0.03], [0.3, 0.04], [0.3, 0.11], [0.24, 0.12], [0.1, 0.09], [0.08, 0.15], [0.001, 0.15]], 16);
          k.pop();
        }
    }

  // Dachaufbauten
  for (const [z0, z1] of [[-3.2, -1.7], [-8.7, -7.2]] as const) {
    g.use('lack', { tint: 0x9a9c96, gloss: 0.1 }).bevel(-0.52, 3.27, z0, 0.52, 3.52, z1, 0.05, 'b', 0.8);
    g.use('lack', { tint: 0x4b4d4b });
    for (let i = 0; i < 5; i++) g.box(-0.36, 3.33 + i * 0.034, z1 - 0.002, 0.36, 3.345 + i * 0.034, z1 + 0.012, far ? 'kblrt' : 'k');
    g.use('riffel', { metal: 0.4 }).quad([-0.38, 3.523, z1 - 0.2], [0.38, 3.523, z1 - 0.2], [0.38, 3.523, z0 + 0.2], [-0.38, 3.523, z0 + 0.2]);
  }
  g.use('holz', { tint: 0x9a8a76, turn: true });
  for (const s of [-1, 1]) g.box(s * 0.62 - 0.09, 3.3, -9.6, s * 0.62 + 0.09, 3.33, -1.2, far ? 'bk' : 'b');
  // Stromabnehmer auf Isolatoren
  const m = -5.3;
  g.use('lack', { tint: far ? 0x9a4634 : 0xb4553f, gloss: 0.6 });
  for (const s of [-1, 1])
    for (const q of [-0.7, 0.7]) {
      if (far) g.block(s * 0.42, 3.29, m + q, 0.11, 0.16, 0.11, 'b');
      else g.lathe(s * 0.42, 3.29, m + q, [[0.05, 0], [0.05, 0.03], [0.08, 0.05], [0.05, 0.07], [0.08, 0.1], [0.05, 0.12], [0.05, 0.16]], 8);
    }
  g.use('metall', { metal: 1, tint: 0xc7c9c8 });
  for (const s of [-1, 1]) {
    g.rod([s * 0.42, 3.46, m - 0.75], [s * 0.42, 3.46, m + 0.75], 0.025, 5);
    g.rod([s * 0.42, 3.46, m + 0.5], [s * 0.2, 4.02, m - 0.7], 0.022, 5).rod([s * 0.2, 4.02, m - 0.7], [s * 0.42, 4.56, m + 0.3], 0.018, 5);
  }
  g.rod([-0.42, 3.46, m - 0.75], [0.42, 3.46, m - 0.75], 0.02, 5).rod([-0.42, 3.46, m + 0.75], [0.42, 3.46, m + 0.75], 0.02, 5).rod([-0.2, 4.02, m - 0.7], [0.2, 4.02, m - 0.7], 0.018, 5);
  const bow: P3[] = [[-0.86, 4.42, m + 0.3], [-0.68, 4.56, m + 0.3], [0, 4.58, m + 0.3], [0.68, 4.56, m + 0.3], [0.86, 4.42, m + 0.3]];
  g.tube(bow, 0.026, 6).tube(bow.map((p) => [p[0], p[1], p[2] + 0.18] as P3), 0.026, 6);
}
