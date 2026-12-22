// Das Antworttor: ein eisernes Portal wie an einem alten Bahnhof – Säulen auf Steinsockeln, genieteter Querträger,
// darüber ein Bogen mit Ringen und Lampen und in der Mitte das Stadtwappen (Buch und Stern).
import { mat4, type P3 } from '../mesh';
import type { Kit } from '../world/kit';

const IRON = { tint: 0x3a5850, gloss: 0.42 };
const BRASS = { metal: 1, tint: 0xf0cf88, gloss: 0.45 };
/** Mitte der Außensäulen */
export const GATE_X = 4.12;
const BEAM_Y = 3.42;
const BACK = -0.2;

const low = (x: number) => 5.44 + 0.34 * (1 - (x / GATE_X) ** 2);
const high = (x: number) => 5.66 + 0.7 * (1 - (x / GATE_X) ** 2);

function ring(k: Kit, x: number, y: number, z: number, r: number, t: number, seg: number, side = 5) {
  const p: P3[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    p.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
  }
  k.g.tube(p, t, side);
}

function column(k: Kit, x: number) {
  const g = k.g;
  g.use('quader', { tint: 0xd6c8b0 });
  g.bevel(x - 0.31, 0, -0.31, x + 0.31, 0.32, 0.31, 0.035, 'b', 0.8);
  g.use('lack', IRON);
  g.lathe(x, 0.32, 0, [[0.25, 0], [0.25, 0.07], [0.2, 0.12], [0.2, 0.3], [0.23, 0.34], [0.23, 0.38], [0.15, 0.46], [0.13, 0.62]], 16);
  g.lathe(x, 0.94, 0, [[0.125, 0], [0.11, 1.1], [0.105, 2.1]], 16);
  g.use('metall', BRASS);
  for (const y of [0.92, 2.94]) g.lathe(x, y, 0, [[0.13, 0], [0.155, 0.02], [0.155, 0.05], [0.13, 0.07]], 16);
  g.use('lack', IRON);
  g.lathe(x, 3.0, 0, [[0.11, 0], [0.12, 0.12], [0.18, 0.28], [0.25, 0.36], [0.25, 0.42]], 16);
  // Säule über dem Träger, oben die Kugellampe
  g.lathe(x, 3.76, BACK, [[0.1, 0], [0.075, 0.12], [0.065, 1.55], [0.11, 1.66], [0.11, 1.74], [0.06, 1.8], [0.05, 1.9], [0.12, 1.96], [0.12, 2.0]], 12);
  g.use('glatt', { tint: 0xffe2b0, emit: 0.46, gloss: 0.6 });
  g.lathe(x, 5.74, BACK, [[0.08, 0], [0.17, 0.08], [0.2, 0.2], [0.17, 0.32], [0.08, 0.39], [0.001, 0.4]], 16, { smooth: 80 });
  g.use('metall', BRASS).lathe(x, 6.13, BACK, [[0.05, 0], [0.07, 0.03], [0.02, 0.06], [0.025, 0.12], [0.001, 0.16]], 8);
  // Konsole unter dem Träger
  const s = Math.sign(x);
  g.use('lack', IRON);
  const arm: P3[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    arm.push([x - s * (0.1 + 0.62 * (1 - Math.cos(a))), BEAM_Y - 0.72 + 0.68 * Math.sin(a), 0]);
  }
  g.tube(arm, 0.035, 6);
  ring(k, x - s * 0.24, BEAM_Y - 0.2, 0, 0.12, 0.02, 14);
}

export function buildGate(k: Kit) {
  const g = k.g;
  for (const s of [-1, 1]) column(k, s * GATE_X);

  // Mittelpfosten zwischen den Spuren
  for (const x of [-1.25, 1.25]) {
    g.use('lack', IRON);
    g.lathe(x, 0, 0, [[0.14, 0], [0.14, 0.05], [0.07, 0.12], [0.045, 0.3], [0.04, 2.9], [0.055, 3.1], [0.12, 3.3], [0.12, 3.42]], 12, { aoLow: 0.7 });
    g.use('metall', BRASS);
    for (const y of [0.3, 1.12, 2.9]) g.lathe(x, y, 0, [[0.045, 0], [0.068, 0.015], [0.068, 0.05], [0.045, 0.065]], 12);
    g.use('lack', IRON);
    g.rod([x, 3.74, BACK], [x, high(x), BACK], 0.03, 6);
  }

  // Querträger: Ober- und Untergurt, Steg mit Feldern und Nieten
  g.use('lack', IRON);
  g.bevel(-4.42, BEAM_Y, -0.24, 4.42, BEAM_Y + 0.055, 0.24, 0.012);
  g.bevel(-4.42, BEAM_Y + 0.275, -0.24, 4.42, BEAM_Y + 0.33, 0.24, 0.012);
  g.box(-4.36, BEAM_Y + 0.05, -0.06, 4.36, BEAM_Y + 0.28, 0.06, 'tb', 0.8);
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.585;
    g.box(x - 0.025, BEAM_Y + 0.05, 0.05, x + 0.025, BEAM_Y + 0.28, 0.2, 'tbk');
  }
  g.use('metall', BRASS);
  g.box(-4.36, BEAM_Y + 0.15, 0.058, 4.36, BEAM_Y + 0.18, 0.072, 'k');
  for (const s of [-1, 1]) for (const x of [0, 2.5]) ring(k, s * x, BEAM_Y + 0.165, 0.09, 0.075, 0.014, 14, 4);
  // Leuchtband an der Unterkante
  g.use('glatt', { tint: 0xfff2d8, emit: 0.5 });
  g.box(-4.0, BEAM_Y - 0.03, 0.1, 4.0, BEAM_Y + 0.002, 0.16, 't');

  // Bogen: zwei Gurte, dazwischen Ringe, darauf kleine Lampen
  g.use('lack', IRON);
  const N = 28;
  const curve = (f: (x: number) => number) => Array.from({ length: N + 1 }, (_, i): P3 => {
    const x = -GATE_X + (2 * GATE_X * i) / N;
    return [x, f(x), BACK];
  });
  g.tube(curve(low), 0.035, 6).tube(curve(high), 0.048, 6);
  for (let i = -8; i <= 8; i++) {
    if (Math.abs(i) < 1) continue;
    const x = i * 0.47;
    const r = (high(x) - low(x)) / 2;
    if (r < 0.06) continue;
    ring(k, x, (low(x) + high(x)) / 2, BACK, r, 0.018, r > 0.2 ? 18 : 12, 4);
  }
  g.use('glatt', { tint: 0xffe6b8, emit: 0.55 });
  for (let i = -6; i <= 6; i++) {
    if (!i) continue;
    const x = i * 0.6;
    g.lathe(x, high(x) + 0.03, BACK, [[0.03, 0], [0.055, 0.04], [0.05, 0.085], [0.001, 0.11]], 8, { smooth: 80 });
  }

  // Wappen
  const cy = 6.22;
  g.use('lack', { tint: 0x2f4d63, gloss: 0.5 });
  k.push(mat4.move(0, cy, BACK).multiply(mat4.rotX(Math.PI / 2)));
  g.lathe(0, 0, 0, [[0.42, -0.06], [0.42, 0.05], [0.001, 0.05]], 28);
  g.use('metall', BRASS).lathe(0, 0, 0, [[0.47, -0.07], [0.47, 0.06], [0.44, 0.09], [0.39, 0.09], [0.37, 0.05]], 28);
  k.pop();
  // aufgeschlagenes Buch
  const z = BACK + 0.075;
  for (const s of [-1, 1]) {
    const page = (u: number, v: number): P3 => {
      const q = s < 0 ? 1 - u : u;
      return [s * q * 0.27, cy - 0.17 + v * 0.23 + 0.035 * Math.sin(q * Math.PI), z + 0.05 * Math.sin(q * Math.PI * 0.9)];
    };
    g.use('metall', { metal: 1, tint: 0xfff0c8, gloss: 0.5 }).grid(5, 1, page);
  }
  const star: P3[] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 ? 0.055 : 0.13;
    star.push([Math.cos(a) * r, cy + 0.2 + Math.sin(a) * r, z]);
  }
  g.use('metall', BRASS);
  for (let i = 0; i < 10; i++) g.tri3([0, cy + 0.2, z + 0.05], star[i], star[(i + 1) % 10]);
}

/** Gehäuse der drei Tafeln (Ursprung: Mitte der Unterkante; wächst mit den Tafeln). */
export function buildPanels(k: Kit, lanes: readonly number[], w: number, h: number) {
  const g = k.g;
  for (const x of lanes) {
    const a = x - w / 2;
    const b = x + w / 2;
    g.use('lack', { tint: 0x33413f, gloss: 0.4 });
    g.bevel(a - 0.035, -0.045, -0.19, b + 0.035, h + 0.045, -0.012, 0.03);
    g.use('metall', BRASS);
    const t = 0.034;
    g.box(a - t, -t, -0.02, b + t, 0.004, 0.03, 'k').box(a - t, h - 0.004, -0.02, b + t, h + t, 0.03, 'k');
    g.box(a - t, 0, -0.02, a + 0.004, h, 0.03, 'ktb').box(b - 0.004, 0, -0.02, b + t, h, 0.03, 'ktb');
  }
}
