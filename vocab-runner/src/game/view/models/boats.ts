// Boote auf dem Fluss: Ausflugsdampfer und Segelboot. Bug zeigt nach +z, Wasserlinie bei y = 0.
import type { Geo, P2, P3 } from '../mesh';
import type { Kit } from '../world/kit';

/** Rumpf aus Spanten: halbe Breite je Länge t (0 = Heck, 1 = Bug). */
function hull(g: Geo, len: number, beam: number, deck: number, keel: number, nu = 10) {
  const w = (t: number) => beam * Math.pow(Math.sin(Math.min(1, 0.28 + t * 0.9) * Math.PI) * 0.98 + 0.02, 0.6) * (t > 0.99 ? 0.02 : 1);
  const y = (t: number) => deck + 0.35 * Math.pow(Math.max(0, t - 0.55) / 0.45, 2) * deck;
  for (const s of [-1, 1])
    g.grid(nu, 3, (u, v) => {
      const t = s > 0 ? 1 - u : u;
      const k = Math.pow(v, 0.5);
      return [s * w(t) * (0.35 + 0.65 * k), -keel + (y(t) + keel) * v, (t - 0.5) * len] as P3;
    }, (_u, v) => 0.6 + 0.4 * v);
  return { w, y };
}

export function buildSteamer(k: Kit) {
  const g = k.g;
  const len = 11;
  g.use('lack', { tint: 0x2d4b57, gloss: 0.5 });
  const { w, y } = hull(g, len, 1.7, 0.95, 0.3, 14);
  g.use('holz', { tint: 0xc9a274, turn: true });
  g.grid(4, 12, (u, v) => [(u * 2 - 1) * w(v) * 0.97, y(v) - 0.06, (0.5 - (1 - v)) * len] as P3);
  // Messingleiste
  g.use('metall', { metal: 1, tint: 0xf0cf88, gloss: 0.4 });
  for (const s of [-1, 1]) g.tube(Array.from({ length: 13 }, (_, i): P3 => [s * w(i / 12) * 1.01, y(i / 12), (i / 12 - 0.5) * len]), 0.045, 5);
  // Salon mit Fenstern und Dach
  g.use('glatt', { tint: 0xf2ead8, gloss: 0.4 });
  g.bevel(-1.15, 0.9, -3.6, 1.15, 2.25, 2.2, 0.08, 'b');
  for (const s of [-1, 1]) {
    k.facade(s, -1.155, -2.2, 3.6);
    for (let i = 0; i < 5; i++) k.pane(0.25 + i * 1.1, 1.3, 0.012, 0.85, 0.62, 'zug', 0xffffff, 1, false);
    k.pop();
  }
  g.use('lack', { tint: 0x9e3c30, gloss: 0.4 }).bevel(-1.35, 2.25, -3.9, 1.35, 2.36, 2.6, 0.04);
  g.use('glatt', { tint: 0xf2ead8, gloss: 0.4 }).bevel(-0.7, 2.36, 0.6, 0.7, 3.3, 2.0, 0.06, 'b');
  k.at(0, 0, 2.0).pane(-0.55, 2.7, 0.01, 1.1, 0.42, 'zug').pop();
  // Schornstein
  g.use('lack', { tint: 0x23292c, gloss: 0.4 }).lathe(0, 2.36, -1.2, [[0.3, 0], [0.27, 1.7], [0.33, 1.72], [0.33, 1.82], [0.2, 1.82]], 14);
  g.use('lack', { tint: 0xc4964a, gloss: 0.5 }).lathe(0, 3.2, -1.2, [[0.292, 0], [0.285, 0.32]], 14);
  // Mast mit Wimpel
  g.use('holz', { tint: 0x9a7048, turn: true }).rod([0, 0.9, 4.2], [0, 4.0, 4.0], 0.05, 6);
  g.use('lack', { tint: 0xe3b23a, gloss: 0 }).tri3([0.01, 3.9, 4.0], [0.01, 3.5, 4.03], [0.01, 3.7, 3.0]).tri3([-0.01, 3.9, 4.0], [-0.01, 3.7, 3.0], [-0.01, 3.5, 4.03]);
}

export function buildSail(k: Kit) {
  const g = k.g;
  const len = 5.6;
  g.use('holz', { tint: 0xa8703c, gloss: 0.4, turn: true });
  const { w, y } = hull(g, len, 0.95, 0.5, 0.25);
  g.use('holz', { tint: 0xdcb583, turn: true });
  g.grid(3, 8, (u, v) => [(u * 2 - 1) * w(v) * 0.95, y(v) - 0.05, (v - 0.5) * len] as P3);
  g.use('lack', { tint: 0xf3ede0, gloss: 0.3 });
  for (const s of [-1, 1]) g.tube(Array.from({ length: 9 }, (_, i): P3 => [s * w(i / 8), y(i / 8), (i / 8 - 0.5) * len]), 0.035, 5);
  g.use('holz', { tint: 0xb98a58, turn: true });
  g.rod([0, 0.3, 0.6], [0, 5.0, 0.45], 0.05, 6).rod([0, 0.95, 0.55], [0, 0.95, -2.4], 0.035, 5);
  // Segel, vom Wind gebläht (beidseitig)
  const sail = (luff: P2[], foot: number, tint: number, z: number, fwd: number) => {
    g.use('putz', { tint, gloss: 0 });
    for (const s of [1, -1])
      g.grid(5, 6, (u, v) => {
        const a = luff[0][1] + (luff[1][1] - luff[0][1]) * v;
        const q = s > 0 ? u : 1 - u;
        const len2 = foot * (1 - v);
        return [0.38 * Math.sin(q * Math.PI) * (1 - v * 0.7) + s * 0.004, a, z + fwd * q * len2] as P3;
      });
  };
  sail([[0, 1.02], [0, 4.85]], 2.85, 0xf6f0e2, 0.5, -1);
  sail([[0, 0.9], [0, 4.3]], 1.9, 0xd9604a, 0.68, 1);
}
