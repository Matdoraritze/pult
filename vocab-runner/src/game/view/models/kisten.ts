// Zerbrechliches für den Hammer: Kistenstapel (Wortstadt) und Tonkrüge (Tempelstadt). Türkis ist die Farbe des Hammers
// und kommt sonst an keinem Hindernis vor – wer sie sieht, weiß: Das geht mit dem Hammer kaputt.
import { mat4 } from '../mesh';
import type { Kit } from '../world/kit';

export const TURQUOISE = 0x14b8a6;
const CREAM = 0xfff6e2;

/** Runde Plakette mit Hammer, Mitte bei x, y; Vorderseite nach +z. */
function emblem(k: Kit, x: number, y: number, z: number, r: number) {
  const g = k.g;
  const n = k.far ? 14 : 26;
  k.push(mat4.move(x, y, z).multiply(mat4.rotX(Math.PI / 2)));
  g.use('glatt', { tint: CREAM, gloss: 0.3 }).lathe(0, 0, 0, [[r, 0], [r, 0.03], [r - 0.045, 0.042]], n, { smooth: 40 });
  g.use('glatt', { tint: TURQUOISE, gloss: 0.5, emit: 0.16 }).lathe(0, 0, 0, [[r - 0.045, 0.042], [r - 0.06, 0.034], [0.001, 0.034]], n, { smooth: 20 });
  k.pop();
  k.push(mat4.move(x, y, z + 0.034).multiply(mat4.rotZ(-0.62)));
  const s = r / 0.34;
  g.use('glatt', { tint: CREAM, gloss: 0.3, emit: 0.08 });
  g.box(-0.028 * s, -0.24 * s, 0, 0.028 * s, 0.08 * s, 0.022, 'k');
  g.box(-0.15 * s, 0.05 * s, 0, 0.15 * s, 0.2 * s, 0.03, 'k');
  k.pop();
}

/** Eine Holzkiste mit Rahmen und Schrägbrett, Unterkante y, Mitte bei x, z. */
function crate(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, turn: number, tint: number, lean: 1 | -1) {
  const g = k.g;
  const far = k.far;
  k.at(x, y, z, turn);
  const a = w / 2;
  const b = d / 2;
  const t = 0.085;
  // Bretter innen, etwas zurückgesetzt
  g.use('holz', { tint, gloss: 0.12, turn: true }).box(-a + 0.02, 0.02, -b + 0.02, a - 0.02, h - 0.02, b - 0.022, far ? 'kb' : 'b', 0.82);
  // Rahmen: Ecken und Leisten vorn und oben
  const frame = tint === 0xc99a63 ? 0xe0b57f : 0xd6a76f;
  g.use('holz', { tint: frame, gloss: 0.16 });
  const post = (s: number) => g.bevel(s < 0 ? -a : a - t, 0, b - 0.05, s < 0 ? -a + t : a, h, b, 0.012, far ? 'kb' : 'k');
  post(-1);
  post(1);
  g.use('holz', { tint: frame, gloss: 0.16, turn: true });
  for (const y0 of [0, h - t]) g.bevel(-a + t, y0, b - 0.05, a - t, y0 + t, b - 0.004, 0.012, 'klr');
  // Seiten- und Deckelleisten, damit der Stapel auch schräg von oben wie Kisten aussieht
  g.use('holz', { tint: frame, gloss: 0.16 });
  for (const s of [-1, 1]) {
    g.box(s < 0 ? -a : a - 0.03, h - t, -b, s < 0 ? -a + 0.03 : a, h, b - 0.05, 'bf');
    g.box(s < 0 ? -a : a - 0.03, 0, -b, s < 0 ? -a + 0.03 : a, t, b - 0.05, 'bf');
  }
  for (const z0 of [-b, 0 - t / 2, b - 0.05 - t]) g.box(-a + 0.03, h - 0.02, z0, a - 0.03, h, z0 + t, 'blr');
  // Schrägbrett
  const len = Math.hypot(w - 2 * t, h - 2 * t);
  k.push(mat4.move(0, h / 2, b - 0.03).multiply(mat4.rotZ(lean * Math.atan2(h - 2 * t, w - 2 * t))));
  g.use('holz', { tint: frame, gloss: 0.16, turn: true }).box(-len / 2 + 0.02, -0.045, -0.01, len / 2 - 0.02, 0.045, 0.014, 'k');
  k.pop();
  if (!far) {
    // Nägel in den Ecken
    g.use('metall', { metal: 1, tint: 0x9aa0a2 });
    for (const sx of [-1, 1]) for (const y0 of [t / 2, h - t / 2]) g.box(sx * (a - t / 2) - 0.012, y0 - 0.012, b, sx * (a - t / 2) + 0.012, y0 + 0.012, b + 0.006, 'k');
  }
  k.pop();
}

/** Kistenstapel: zwei unten, zwei oben, mit türkisen Spanngurten und der Hammerplakette. */
export function buildCrates(k: Kit) {
  const g = k.g;
  crate(k, -0.475, 0, -0.55, 0.93, 1.02, 1.04, 0.02, 0xc99a63, 1);
  crate(k, 0.475, 0, -0.55, 0.93, 1.02, 1.04, -0.015, 0xb98a56, -1);
  crate(k, -0.47, 1.02, -0.56, 0.9, 1.0, 1.0, -0.03, 0xb98a56, -1);
  crate(k, 0.47, 1.02, -0.55, 0.9, 1.0, 1.0, 0.025, 0xc99a63, 1);
  // Spanngurte um den ganzen Stapel
  g.use('lack', { tint: TURQUOISE, gloss: 0.35, emit: 0.05 });
  for (const y of [0.46, 1.5]) g.box(-0.975, y, -1.09, 0.975, y + 0.12, 0.022, 'btk');
  emblem(k, 0, 1.03, 0.024, 0.36);
}

/** Tonkrüge: zwei hohe Vorratskrüge mit türkisen Bändern, davor die Plakette. */
export function buildJars(k: Kit) {
  const g = k.g;
  const n = k.far ? 11 : 28;
  const body: [number, number][] = [[0.24, 0], [0.27, 0.03], [0.4, 0.42], [0.465, 0.92], [0.44, 1.28], [0.32, 1.56], [0.2, 1.68], [0.18, 1.78], [0.25, 1.94], [0.255, 1.99], [0.19, 1.99], [0.15, 1.86], [0.001, 1.84]];
  /** Halbmesser des Krugs auf der Höhe y */
  const at = (y: number) => {
    for (let i = 1; i < body.length; i++) if (y <= body[i][1]) return body[i - 1][0] + ((body[i][0] - body[i - 1][0]) * (y - body[i - 1][1])) / (body[i][1] - body[i - 1][1]);
    return body[body.length - 1][0];
  };
  for (const [s, tint, high] of [[-1, 0xcf7a4a, 1.04], [1, 0xb9683f, 1]] as const) {
    k.push(mat4.move(s * 0.48, 0, -0.55).multiply(mat4.scale(1, high, 1)));
    g.use('putz', { tint, gloss: 0.18, scale: 0.6 }).lathe(0, 0, 0, body, n, { smooth: 60, aoLow: 0.6 });
    for (const [y0, y1, c] of [[0.52, 0.66, TURQUOISE], [1.3, 1.4, TURQUOISE], [0.72, 0.76, CREAM], [1.45, 1.48, CREAM]] as const) {
      g.use('glatt', { tint: c, gloss: 0.3, emit: c === TURQUOISE ? 0.06 : 0 });
      const m = (y0 + y1) / 2;
      if (k.far) g.lathe(0, 0, 0, [[at(y0) + 0.014, y0], [at(y1) + 0.014, y1]], n);
      else g.lathe(0, 0, 0, [[at(y0) + 0.002, y0], [at(y0) + 0.014, y0 + 0.004], [at(m) + 0.014, m], [at(y1) + 0.014, y1 - 0.004], [at(y1) + 0.002, y1]], n, { smooth: 60 });
    }
    // Henkel
    g.use('putz', { tint, gloss: 0.18, scale: 0.6 });
    for (const h of [-1, 1]) g.tube([[h * 0.2, 1.8, 0], [h * 0.36, 1.82, 0], [h * 0.42, 1.68, 0], [h * 0.35, 1.5, 0]], 0.035, k.far ? 5 : 8);
    k.pop();
  }
  // Strohballen darunter und dazwischen halten sie fest
  g.use('rinde', { tint: 0xe6cf8e, scale: 0.5 });
  for (const s of [-1, 0, 1]) g.bevel(s * 0.72 - 0.24, 0, -0.98, s * 0.72 + 0.24, 0.2, -0.12, 0.05, 'b', 0.7);
  emblem(k, 0, 1.0, -0.115, 0.34);
}
