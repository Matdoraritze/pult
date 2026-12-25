// Power-ups als kleine Schmuckstücke: Emaille, Stahl und Messing, Vorderseite nach +z, Ursprung in der Mitte.
import type { PowerKind } from '../../config';
import { Geo, mat4, type P3 } from '../mesh';
import { Kit } from '../world/kit';
import { coinGeo } from './coin';
import { TURQUOISE } from './kisten';

const BRASS = { metal: 1, tint: 0xf4d38c, gloss: 0.56 };

export interface PowerParts {
  solid: Geo | null;
  gold: Geo | null;
  sign: Geo | null;
}

function magnet(k: Kit) {
  const g = k.g;
  // Hufeisen: Bogen unten, Schenkel nach oben
  const R = 0.19;
  const path = (y1: number, from: number, to: number): P3[] => {
    const p: P3[] = [];
    if (from === 0) p.push([-R, y1, 0]);
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + (i / 14) * Math.PI;
      p.push([Math.cos(a) * R, Math.sin(a) * R - 0.03, 0]);
    }
    if (to === 1) p.push([R, y1, 0]);
    return p;
  };
  g.use('glatt', { tint: 0xd8301f, gloss: 0.72, emit: 0.12 });
  g.tube(path(0.12, 0, 1), 0.083, 12);
  for (const s of [-1, 1]) {
    g.use('glatt', BRASS).lathe(s * R, 0.1, 0, [[0.083, 0], [0.097, 0.008], [0.097, 0.03], [0.083, 0.038]], 16);
    g.use('glatt', { metal: 1, tint: 0xf2f4f6, gloss: 0.62 }).lathe(s * R, 0.13, 0, [[0.084, 0], [0.084, 0.13], [0.07, 0.15], [0.001, 0.152]], 16);
  }
}

/** Halbe Breite des Schilds auf Höhe v (0 = Spitze, 1 = Oberkante). */
const shieldWidth = (v: number) => 0.275 * Math.pow(Math.sin(Math.min(1, v * 1.18 + 0.02) * (Math.PI / 2)), 0.72);
function shieldPoint(u: number, v: number, k: number, z: number, dome: number): P3 {
  const w = shieldWidth(v) * k;
  const x = (u * 2 - 1) * w;
  // Oberkante leicht geschwungen
  const top = 0.045 * Math.cos((u * 2 - 1) * Math.PI) * v;
  return [x, (-0.34 + 0.62 * v - top) * k, z + dome * (1 - (u * 2 - 1) ** 2) * (0.35 + 0.65 * v)];
}

function shield(k: Kit) {
  const g = k.g;
  const layer = (s: number, z: number, dome: number, back = false) => {
    if (back) g.grid(12, 12, (u, v) => shieldPoint(1 - u, v, s, z, dome));
    else g.grid(12, 12, (u, v) => shieldPoint(u, v, s, z, dome));
  };
  g.use('glatt', BRASS);
  layer(1, -0.012, 0.05);
  layer(1, -0.045, 0.05, true);
  // Rand schließen
  const rim: P3[] = [];
  for (let i = 0; i <= 12; i++) rim.push(shieldPoint(0, i / 12, 1, -0.028, 0));
  for (let i = 1; i <= 12; i++) rim.push(shieldPoint(i / 12, 1, 1, -0.028, 0.05));
  for (let i = 11; i >= 0; i--) rim.push(shieldPoint(1, i / 12, 1, -0.028, 0));
  g.tube(rim, 0.026, 7);
  g.use('glatt', { tint: 0x2468b8, gloss: 0.75, emit: 0.12 });
  layer(0.86, 0.008, 0.062);
  // Stern
  g.use('glatt', { metal: 1, tint: 0xfff2d2, gloss: 0.62 });
  const pts: P3[] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 ? 0.055 : 0.13;
    pts.push([Math.cos(a) * r, Math.sin(a) * r + 0.02, 0.062]);
  }
  for (let i = 0; i < 10; i++) g.tri3([0, 0.02, 0.112], pts[i], pts[(i + 1) % 10]);
}

function bolt(k: Kit) {
  const g = k.g;
  const shape: [number, number][] = [[0.09, 0.36], [-0.2, -0.03], [-0.035, -0.03], [-0.12, -0.36], [0.2, 0.07], [0.03, 0.07]];
  const grow = (d: number): [number, number][] =>
    shape.map((p, i) => {
      const a = shape[(i + shape.length - 1) % shape.length];
      const b = shape[(i + 1) % shape.length];
      const n = (q: [number, number], r: [number, number]) => {
        const l = Math.hypot(r[0] - q[0], r[1] - q[1]);
        return [(r[1] - q[1]) / l, -(r[0] - q[0]) / l];
      };
      const n0 = n(a, p);
      const n1 = n(p, b);
      const mx = n0[0] + n1[0];
      const my = n0[1] + n1[1];
      const m = Math.max(0.35, (mx * mx + my * my) / 2);
      return [p[0] + (mx / m) * d, p[1] + (my / m) * d];
    });
  // nicht konvex: Deckflächen von Hand zerlegt
  const face = (s: [number, number][], z: number) => {
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [0, 3, 5], [3, 4, 5]])
      z > 0 ? g.tri3([...s[a], z], [...s[b], z], [...s[c], z]) : g.tri3([...s[a], z], [...s[c], z], [...s[b], z]);
  };
  const band = (a: [number, number][], za: number, b: [number, number][], zb: number) =>
    a.forEach((_, i) => {
      const n = (i + 1) % a.length;
      if (zb > za) g.quad([...a[i], za], [...a[n], za], [...b[n], zb], [...b[i], zb]);
      else g.quad([...a[n], za], [...a[i], za], [...b[i], zb], [...b[n], zb]);
    });
  // Grundplatte aus violettem Emaille mit Messingrand
  const base = grow(0.05);
  g.use('glatt', { tint: 0x7a35c0, gloss: 0.75, emit: 0.14 });
  face(base, 0.018);
  face(base, -0.018);
  g.use('glatt', BRASS);
  const rim: P3[] = [...base, base[0], base[1]].map(([x, y]) => [x, y, 0]);
  g.tube(rim.slice(0, 7), 0.024, 8);
  // darauf ein geschliffener Blitz: steile Flanken, breite Fasen, blanke Vorderseite – auf beiden Seiten
  const cut = grow(-0.034);
  for (const s of [1, -1]) {
    g.use('glatt', { metal: 1, tint: 0xffce5a, gloss: 0.62, emit: 0.1 });
    band(shape, 0.016 * s, shape, 0.05 * s);
    band(shape, 0.05 * s, cut, 0.094 * s);
    g.use('glatt', { tint: 0xffc22e, gloss: 0.8, emit: 0.2 });
    face(cut, 0.094 * s);
  }
}

/** Vorschlaghammer: Stahlkopf mit türkisen Backen, Holzstiel mit Griffband. Steht schräg, damit er als Hammer zu lesen ist. */
function hammer(k: Kit) {
  const g = k.g;
  k.push(mat4.rotZ(-0.5));
  // Stiel
  g.use('holz', { tint: 0xd9a566, gloss: 0.4 }).lathe(0, -0.4, 0, [[0.001, 0], [0.032, 0.004], [0.036, 0.03], [0.029, 0.1], [0.027, 0.5], [0.03, 0.64]], 12, { smooth: 60 });
  g.use('glatt', { tint: 0x2c3a3f, gloss: 0.25 }).lathe(0, -0.36, 0, [[0.034, 0], [0.039, 0.01], [0.037, 0.2], [0.032, 0.21]], 12, { smooth: 50 });
  // Kopf: quer liegender Zylinder mit Backen
  k.push(mat4.move(0, 0.2, 0).multiply(mat4.rotZ(-Math.PI / 2)));
  g.use('glatt', { metal: 1, tint: 0xeef2f3, gloss: 0.62 }).lathe(0, -0.15, 0, [[0.1, 0], [0.108, 0.02], [0.108, 0.28], [0.1, 0.3]], 20, { smooth: 40 });
  g.use('glatt', { tint: TURQUOISE, gloss: 0.72, emit: 0.14 });
  for (const s of [-1, 1]) {
    const face: [number, number][] = [[0.1, 0.145], [0.142, 0.16], [0.15, 0.18], [0.15, 0.25], [0.128, 0.275], [0.001, 0.28]];
    if (s > 0) g.lathe(0, 0, 0, face, 22, { smooth: 45 });
    else g.lathe(0, 0, 0, face.map(([r, y]): [number, number] => [r, -y]).reverse(), 22, { smooth: 45 });
  }
  k.pop();
  g.use('glatt', BRASS).lathe(0, 0.075, 0, [[0.03, 0], [0.05, 0.006], [0.05, 0.03], [0.036, 0.04]], 14, { smooth: 50 });
  g.lathe(0, 0.3, 0, [[0.045, 0], [0.045, 0.02], [0.02, 0.036], [0.001, 0.038]], 14, { smooth: 50 });
  k.pop();
}

export function buildPower(kind: PowerKind): PowerParts {
  const k = new Kit(4, false);
  if (kind === 'magnet') magnet(k);
  if (kind === 'shield') shield(k);
  if (kind === 'boost') bolt(k);
  if (kind === 'hammer') hammer(k);
  let gold: Geo | null = null;
  if (kind === 'double') {
    gold = new Geo(4096);
    gold.push(mat4.move(-0.12, -0.09, -0.06).multiply(mat4.scale(0.66, 0.66, 0.9))).add(coinGeo(false)).pop();
    gold.push(mat4.move(0.07, 0.07, 0.02).multiply(mat4.scale(0.72, 0.72, 0.9))).add(coinGeo(false)).pop();
    k.board('mal2', 0.03, -0.3, 0.09, 0.27, 0.27, 0.35);
    k.board('mal2', 0.03, -0.3, -0.1, 0.27, 0.27, 0.35, 0xffffff, true);
  }
  return { solid: k.g.ni ? k.g : null, gold, sign: k.sign.ni ? k.sign : null };
}

/** Messingring, der sich um jedes Power-up dreht. */
export function ringGeo(): Geo {
  const g = new Geo(2048);
  g.use('glatt', BRASS);
  const p: P3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    p.push([Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56]);
  }
  g.tube(p, 0.018, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    g.lathe(Math.cos(a) * 0.56, -0.035, Math.sin(a) * 0.56, [[0.001, 0], [0.032, 0.012], [0.038, 0.035], [0.032, 0.058], [0.001, 0.07]], 8, { smooth: 80 });
  }
  return g;
}
