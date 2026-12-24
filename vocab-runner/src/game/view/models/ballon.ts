// Heißluftballon: gestreifte Hülle aus Bahnen, Schürze, Seile und Korb. Der Korbboden liegt bei y = 0.
import type { P3 } from '../mesh';
import type { Kit } from '../world/kit';

/** Umriss der Hülle: Radius und Höhe von unten nach oben */
const SKIN: [number, number][] = [
  [0.95, 3.1],
  [2.05, 4.7],
  [3.3, 6.6],
  [4.15, 8.8],
  [4.4, 10.6],
  [4.1, 12.4],
  [3.2, 14.0],
  [1.8, 15.1],
  [0.02, 15.5],
];

export function buildBalloon(k: Kit, a: number, b: number, c: number) {
  const g = k.g;
  const GORES = 12;
  for (let i = 0; i < GORES; i++) {
    g.use('lack', { tint: i % 3 === 0 ? a : i % 3 === 1 ? b : c, gloss: -0.2 });
    g.lathe(0, 0, 0, SKIN, 2, { smooth: 80, a0: (i / GORES) * Math.PI * 2, a1: ((i + 1) / GORES) * Math.PI * 2 });
  }
  g.use('lack', { tint: a, gloss: -0.2 }).lathe(0, 0, 0, [[0.8, 2.5], [0.97, 3.12]], 12, { smooth: 60 });
  g.use('holz', { tint: 0x8a6238, turn: true });
  g.bevel(-0.62, 0, -0.62, 0.62, 0.95, 0.62, 0.06);
  g.use('lack', { tint: 0x5a3b22, gloss: -0.2 }).bevel(-0.67, 0.92, -0.67, 0.67, 1.04, 0.67, 0.04);
  g.use('metall', { metal: 0.6, tint: 0x4a4a4a });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.rod([x * 0.58, 1, z * 0.58], [x * 0.56, 2.6, z * 0.56] as P3, 0.025, 4);
}
