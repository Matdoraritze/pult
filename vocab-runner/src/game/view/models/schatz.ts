// Schatzsuche: goldener Schlüssel und Truhe (Kasten und Deckel getrennt, damit sie aufspringen kann).
import { mat4, type P3 } from '../mesh';
import type { Kit } from '../world/kit';

const GOLD = { metal: 1, tint: 0xf4cd72, gloss: 0.5 };
const WOOD = { tint: 0x9a6236, gloss: 0.3 };
const TAU = Math.PI * 2;

/** Schlüssel, 0,9 m hoch, um die Mitte; Bart nach rechts */
export function buildKey(k: Kit) {
  const g = k.g;
  const far = k.far;
  g.use('metall', GOLD);
  const ring = (r: number, t: number, y: number) => g.tube(Array.from({ length: far ? 11 : 21 }, (_, i): P3 => {
    const a = (i / (far ? 10 : 20)) * TAU;
    return [Math.cos(a) * r, y + Math.sin(a) * r, 0];
  }), t, far ? 5 : 8);
  ring(0.17, 0.045, 0.27);
  if (!far) for (const a of [Math.PI / 2, Math.PI * 1.17, Math.PI * 1.83]) g.lathe(Math.cos(a) * 0.17, 0.27 + Math.sin(a) * 0.17 - 0.05, 0, [[0.001, 0], [0.06, 0.05], [0.001, 0.1]], 8, { smooth: 80 });
  g.lathe(0, -0.46, 0, [[0.001, 0], [0.045, 0.01], [0.045, 0.52], [0.08, 0.54], [0.08, 0.59], [0.045, 0.61]], far ? 6 : 12);
  g.bevel(0.03, -0.42, -0.03, 0.2, -0.34, 0.03, 0.012).bevel(0.03, -0.28, -0.03, 0.16, -0.21, 0.03, 0.012).box(0.14, -0.38, -0.028, 0.19, -0.3, 0.028);
  // Edelstein im Ring
  k.push(mat4.move(0, 0.27, 0).multiply(mat4.rotX(Math.PI / 2)));
  g.use('glatt', { tint: 0x3fe0ff, emit: 0.4, gloss: 0.9 }).lathe(0, -0.06, 0, [[0.001, 0], [0.085, 0.045], [0.085, 0.075], [0.001, 0.12]], 6);
  k.pop();
}

export const CHEST_HINGE = { y: 0.5, z: -0.34 };
const W = 0.56;

export function buildChest(k: Kit) {
  const g = k.g;
  g.use('holz', WOOD).bevel(-W, 0.05, -0.36, W, 0.5, 0.36, 0.03, 't', 0.7);
  // Innenseite: Samt und Goldberg
  g.use('putz', { tint: 0x7a2438 }).quad([-W + 0.05, 0.47, 0.31], [W - 0.05, 0.47, 0.31], [W - 0.05, 0.47, -0.31], [-W + 0.05, 0.47, -0.31], 0.6);
  g.use('holz', { tint: 0x7a4c2a }).box(-W, 0.46, 0.31, W, 0.5, 0.36, 'bk').box(-W, 0.46, -0.36, W, 0.5, -0.31, 'bf').box(-W, 0.46, -0.31, -W + 0.05, 0.5, 0.31, 'bkfl').box(W - 0.05, 0.46, -0.31, W, 0.5, 0.31, 'bkfr');
  g.use('metall', { ...GOLD, gloss: 0.6 }).grid(k.far ? 6 : 12, k.far ? 4 : 8, (u, v): P3 => {
    const x = (u - 0.5) * (2 * W - 0.14);
    const z = (0.5 - v) * 0.58;
    const e = Math.cos((u - 0.5) * Math.PI) * Math.cos((v - 0.5) * Math.PI);
    return [x, 0.44 + 0.16 * Math.pow(Math.max(0, e), 0.6) + 0.018 * Math.sin(u * 41) * Math.cos(v * 33), z];
  });
  for (const [x, z, c] of [[-0.2, 0.1, 0xff4a5a], [0.16, 0.02, 0x46d0ff], [0.02, 0.18, 0x7dffa0]] as const) g.use('glatt', { tint: c, emit: 0.3, gloss: 0.9 }).lathe(x, 0.54, z, [[0.001, 0], [0.06, 0.05], [0.001, 0.1]], 6);
  // Beschläge
  g.use('metall', GOLD);
  for (const x of [-W + 0.02, 0, W - 0.02]) if (x) g.box(x - 0.05, 0.04, -0.375, x + 0.05, 0.5, 0.375, 't');
  g.box(-W - 0.012, 0.03, -0.372, W + 0.012, 0.11, 0.372, 't').box(-W - 0.012, 0.43, 0.3, W + 0.012, 0.505, 0.374, 'k').box(-W - 0.012, 0.43, -0.374, W + 0.012, 0.505, -0.3, 'f');
  // Schloss
  g.bevel(-0.11, 0.24, 0.35, 0.11, 0.48, 0.41, 0.02, 'k');
  g.use('glatt', { tint: 0x2a1c10 }).box(-0.022, 0.29, 0.405, 0.022, 0.39, 0.415, 'k');
}

/** Deckel; Ursprung an den Scharnieren, geschlossen nach vorn. */
export function buildLid(k: Kit) {
  const g = k.g;
  const n = k.far ? 6 : 12;
  const arc = (r: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI;
    return [0.34 + Math.cos(a) * 0.36 * r, Math.sin(a) * 0.3 * r];
  });
  g.use('holz', WOOD).strip(-W, W, arc(1), { smooth: 50, caps: true });
  g.use('holz', { tint: 0x7a4c2a }).quad([-W, 0, -0.02], [W, 0, -0.02], [W, 0, 0.7], [-W, 0, 0.7]);
  g.use('metall', GOLD);
  for (const x of [-W + 0.02, W - 0.02]) g.strip(x - 0.05, x + 0.05, arc(1.05), { smooth: 50, caps: true });
  g.box(-W - 0.012, -0.005, 0.63, W + 0.012, 0.06, 0.712).bevel(-0.07, -0.1, 0.7, 0.07, 0.08, 0.745, 0.015);
}
