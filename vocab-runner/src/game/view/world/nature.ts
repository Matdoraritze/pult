// Bäume, Büsche, Hecken, Beete. Kronen bestehen aus Blattkarten, deren Normalen vom Kronenmittelpunkt nach außen
// zeigen – so nimmt die ganze Krone das Licht wie ein weicher Körper an, statt wie ein Kartenstapel zu wirken.
import type { P3 } from '../mesh';
import type { Kit } from './kit';

const GREENS = [0xe6e8d4, 0xdde3c2, 0xd0dcb4, 0xe9e0bd];
export const BLOSSOMS = [0xff8fa3, 0xffffff, 0xffc857, 0xe8587a, 0xd98be0, 0xff7a59];

const norm = (x: number, y: number, z: number): P3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a: P3, s: number): P3 => [a[0] * s, a[1] * s, a[2] * s];

/** Karte mit Blickrichtung f, um den Winkel roll gedreht. */
function facing(k: Kit, part: 'lindeA' | 'lindeB' | 'efeu' | 'bluete' | 'farn', c: P3, f: P3, size: number, roll: number, n: P3, tint: number, ao: number | readonly number[], sway: number, through: number) {
  const up: P3 = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const x = cross(up, f);
  const l = Math.hypot(...x) || 1;
  const X: P3 = [x[0] / l, x[1] / l, x[2] / l];
  const Y = cross(f, X);
  const cr = Math.cos(roll) * size;
  const sr = Math.sin(roll) * size;
  const a: P3 = [X[0] * cr + Y[0] * sr, X[1] * cr + Y[1] * sr, X[2] * cr + Y[2] * sr];
  const b: P3 = [-X[0] * sr + Y[0] * cr, -X[1] * sr + Y[1] * cr, -X[2] * sr + Y[2] * cr];
  k.card(part, c, a, b, n, tint, ao, sway, through);
}

/** Laubkrone um (x, y, z) mit den Halbachsen rx, ry, rz. */
export function crown(k: Kit, x: number, y: number, z: number, rx: number, ry: number, rz: number, tint: number, cards: number, sway = 0.4) {
  const n = k.far ? Math.max(6, Math.round(cards * 0.3)) : cards;
  const size = (k.far ? 1.62 : 1) * Math.cbrt(rx * ry * rz) * 0.56;
  for (let i = 0; i < n; i++) {
    // gleichmäßig verteilte Richtungen (Goldener Winkel), leicht verwackelt
    const h = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996 + k.r(-0.25, 0.25);
    const r = Math.sqrt(Math.max(0, 1 - h * h));
    const d: P3 = [Math.cos(a) * r, h, Math.sin(a) * r];
    const inner = !k.far && i % 3 === 0;
    const q = inner ? 0.42 : k.r(0.68, 0.82);
    const c: P3 = [x + d[0] * rx * q, y + d[1] * ry * q, z + d[2] * rz * q];
    const f = norm(d[0] + k.r(-0.5, 0.5), d[1] * 0.7 + k.r(-0.4, 0.4), d[2] + k.r(-0.5, 0.5));
    const nn = norm(d[0] / rx, d[1] / ry + 0.22, d[2] / rz);
    const light = (inner ? 0.42 : 0.74) + 0.26 * d[1];
    facing(k, i % 2 ? 'lindeA' : 'lindeB', c, f, size * k.r(0.86, 1.14) * (inner ? 1.1 : 1), k.r(-3.14, 3.14), nn, tint, Math.max(0.25, light), sway, 1);
  }
}

/** Straßenlinde: Stamm mit Wurzelanlauf, Astgabeln, Krone aus drei bis vier Ballen. */
export function linden(k: Kit, x: number, y: number, z: number, h: number, w: number, tint = k.pick(GREENS)) {
  const g = k.g;
  const trunk = h * 0.42;
  const r = 0.045 + h * 0.018;
  const lean = k.r(-0.12, 0.12);
  const lz = k.r(-0.12, 0.12);
  g.use('rinde', { tint: 0xb9b3a6 });
  const top: P3 = [x + lean, y + trunk, z + lz];
  if (k.far) g.rod([x, y, z], [x + lean * 1.4, y + h * 0.62, z + lz * 1.4], r, 5, r * 0.5);
  else {
    g.lathe(x, y - 0.02, z, [[r * 1.9, 0], [r * 1.35, 0.09], [r * 1.08, 0.3]], 9, { smooth: 90, aoLow: 0.5 });
    g.tube([[x, y + 0.2, z], [x + lean * 0.3, y + trunk * 0.4, z + lz * 0.3], top, [x + lean * 1.6, y + h * 0.62, z + lz * 1.6], [x + lean * 2, y + h * 0.8, z + lz * 2]], r, 8, r * 0.36);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + k.r(-0.3, 0.3);
      const y0 = y + trunk * k.r(0.9, 1.25);
      const e = w * k.r(0.5, 0.72);
      g.tube([[x + lean, y0, z + lz], [x + lean + Math.cos(a) * e * 0.5, y0 + h * 0.12, z + lz + Math.sin(a) * e * 0.5], [x + lean + Math.cos(a) * e, y0 + h * 0.27, z + lz + Math.sin(a) * e]], r * 0.5, 5, r * 0.18);
    }
  }
  const cy = y + h * 0.68;
  crown(k, x + lean * 1.5, cy + h * 0.1, z + lz * 1.5, w * 0.86, h * 0.24, w * 0.86, tint, 30);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + k.r(-0.4, 0.4);
    crown(k, x + lean + Math.cos(a) * w * 0.44, cy - h * k.r(0.03, 0.1), z + lz + Math.sin(a) * w * 0.44, w * 0.6, h * 0.17, w * 0.6, tint, 17);
  }
}

/** Baumscheibe im Gehweg: Einfassung, Erde, Gitterrost, Gräser. */
export function treePit(k: Kit, x: number, y: number, z: number, s = 0.72) {
  const g = k.g;
  g.use('erde').quad([x - s, y + 0.012, z + s], [x + s, y + 0.012, z + s], [x + s, y + 0.012, z - s], [x - s, y + 0.012, z - s], 0.7);
  if (k.far) return;
  g.use('quader', { tint: 0xcfc7ba });
  const e = 0.09;
  g.box(x - s - e, y - 0.02, z + s, x + s + e, y + 0.05, z + s + e, 'b').box(x - s - e, y - 0.02, z - s - e, x + s + e, y + 0.05, z - s, 'b');
  g.box(x - s - e, y - 0.02, z - s, x - s, y + 0.05, z + s, 'bkf').box(x + s, y - 0.02, z - s, x + s + e, y + 0.05, z + s, 'bkf');
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + k.r(0, 0.5);
    const q = s * k.r(0.55, 0.85);
    k.card('gras', [x + Math.cos(a) * q, y + 0.17, z + Math.sin(a) * q], [0.2, 0, k.r(-0.12, 0.12)], [0, 0.17, 0], [0, 1, 0.2], k.pick(GREENS), [0.55, 0.55, 1, 1], 0.12, 0.7);
  }
}

export function bush(k: Kit, x: number, y: number, z: number, r: number, h: number, tint = k.pick(GREENS), blossom?: number) {
  const n = k.far ? 4 : 11;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + k.r(-0.3, 0.3);
    const v = (i + 0.5) / n;
    const q = Math.sqrt(1 - v * v * 0.7) * 0.62;
    const d: P3 = [Math.cos(a) * q, v, Math.sin(a) * q];
    const n0 = norm(d[0], d[1] * 0.8 + 0.25, d[2]);
    facing(k, i % 2 ? 'lindeA' : 'lindeB', [x + d[0] * r, y + h * (0.28 + v * 0.42), z + d[2] * r], norm(d[0] + k.r(-0.3, 0.3), 0.25 + k.r(-0.2, 0.3), d[2] + k.r(-0.3, 0.3)), r * (k.far ? 0.95 : 0.66), k.r(-3, 3), n0, tint, 0.5 + v * 0.5, 0.18, 0.9);
  }
  if (blossom !== undefined && !k.far)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.39996;
      const v = 0.25 + (0.7 * i) / 6;
      facing(k, 'bluete', [x + Math.cos(a) * r * 0.72, y + h * (0.35 + v * 0.5), z + Math.sin(a) * r * 0.72], norm(Math.cos(a), 0.5, Math.sin(a)), r * 0.36, k.r(-1, 1), norm(Math.cos(a), 0.7, Math.sin(a)), blossom, 1, 0.15, 0.6);
    }
}

/** Geschnittene Hecke entlang z mit lockerem Laub auf den Kanten. */
export function hedge(k: Kit, x: number, y: number, z0: number, z1: number, w: number, h: number) {
  const g = k.g;
  const a = Math.min(z0, z1);
  const b = Math.max(z0, z1);
  g.use('laub').bevel(x - w / 2, y, a, x + w / 2, y + h, b, 0.07, 'b', 0.45);
  if (k.far) return;
  const n = Math.round((b - a) / 0.52);
  for (let i = 0; i < n; i++) {
    const z = a + ((i + 0.5) / n) * (b - a);
    for (const s of [-1, 1]) facing(k, i % 2 ? 'lindeA' : 'lindeB', [x + s * w * 0.34, y + h - 0.02 + k.r(-0.03, 0.05), z + k.r(-0.1, 0.1)], norm(s * 0.5, 0.86, k.r(-0.2, 0.2)), 0.34, k.r(-3, 3), norm(s * 0.35, 1, 0), 0xffffff, 0.95, 0.06, 0.8);
  }
}

/** Fichte oder Tanne: Stamm mit Astquirlen aus Nadelkarten. */
export function conifer(k: Kit, x: number, y: number, z: number, h: number, w: number, tint = 0xffffff) {
  const g = k.g;
  g.use('rinde', { tint: 0xb0a596 }).rod([x, y, z], [x, y + h * 0.92, z], 0.05 + h * 0.012, k.far ? 4 : 7, 0.02);
  const rows = k.far ? 5 : 9;
  for (let j = 0; j < rows; j++) {
    const v = j / (rows - 1);
    const cy = y + h * (0.16 + 0.8 * v);
    const len = w * (1 - v * 0.86) * k.r(0.92, 1.06);
    const m = k.far ? 4 : Math.max(4, 7 - Math.floor(v * 3));
    const drop = 0.34 * (1 - v) - 0.22 * v;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2 + j * 1.1 + k.r(-0.12, 0.12);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const hx = len * 0.5;
      const wide = (k.far ? 0.72 : 0.5) * len + 0.12;
      const out: P3 = norm(ca, 0.75, sa);
      k.card('nadel', [x + ca * hx, cy - drop * hx, z + sa * hx], [ca * hx, -drop * hx, sa * hx], [-sa * wide * 0.92, wide * 0.32, ca * wide * 0.92], out, tint, [0.4, 0.95, 1, 0.5], 0.22 * (1 - v * 0.5), 0.55);
    }
  }
  // Spitze
  for (let i = 0; i < 2; i++) {
    const a = i * 1.57;
    k.card('nadel', [x, y + h * 0.95, z], [0, h * 0.07, 0], [Math.cos(a) * w * 0.12, 0, Math.sin(a) * w * 0.12], [0, 1, 0], tint, 1, 0.1, 0.5);
  }
}

/** Grasbüschel und Blumen lose verteilt. */
export function tufts(k: Kit, n: number, place: () => P3, size: readonly [number, number] = [0.22, 0.42], flowers = 0) {
  if (k.far) n = Math.round(n * 0.12);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = place();
    const s = k.r(size[0], size[1]) * (k.far ? 1.5 : 1);
    const a = k.r(-0.7, 0.7);
    if (!k.far && k.rng() < flowers) k.card('bluete', [x, y + s * 0.95, z], [Math.cos(a) * s, 0, Math.sin(a) * s], [0, s * 0.8, 0], [0, 0.85, 0.5], k.pick(BLOSSOMS), [0.55, 0.55, 1, 1], 0.14, 0.6);
    else k.card('gras', [x, y + s * 0.86, z], [Math.cos(a) * s, 0, Math.sin(a) * s], [0, s * 0.9, 0], [0, 1, 0.25], k.pick(GREENS), [0.5, 0.5, 1, 1], 0.16, 0.8);
  }
}

/** Blumenbeet: Erde mit Einfassung und dichtem Flor in Bändern. */
export function flowerBed(k: Kit, cx: number, y: number, cz: number, rx: number, rz: number, colors: readonly number[]) {
  const g = k.g;
  const seg = k.far ? 10 : 22;
  const ring = (q: number, yy: number, i: number): P3 => [cx + Math.cos((i / seg) * Math.PI * 2) * rx * q, yy, cz - Math.sin((i / seg) * Math.PI * 2) * rz * q];
  g.use('erde');
  for (let i = 0; i < seg; i += 2) g.quad([cx, y + 0.13, cz], ring(1, y + 0.02, i), ring(1, y + 0.02, i + 1), ring(1, y + 0.02, i + 2), 0.75);
  if (!k.far) {
    g.use('quader', { tint: 0xd8cfc0 });
    for (let i = 0; i < seg; i++) {
      g.quad(ring(1.08, y - 0.01, i), ring(1.08, y - 0.01, i + 1), ring(1.06, y + 0.09, i + 1), ring(1.06, y + 0.09, i));
      g.quad(ring(1.06, y + 0.09, i), ring(1.06, y + 0.09, i + 1), ring(0.97, y + 0.07, i + 1), ring(0.97, y + 0.07, i));
    }
  }
  const n = k.far ? 7 : Math.round(rx * rz * 26);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const q = Math.sqrt((i + 0.5) / n) * 0.9;
    const px = cx + Math.cos(a) * rx * q;
    const pz = cz + Math.sin(a) * rz * q;
    const s = (k.far ? 0.5 : 0.2) * k.r(0.85, 1.2);
    const r = k.r(-0.6, 0.6);
    const c = colors[Math.min(colors.length - 1, Math.floor(q * colors.length))];
    k.card('bluete', [px, y + 0.1 + s * 0.8 + (1 - q) * 0.12, pz], [Math.cos(r) * s, 0, Math.sin(r) * s], [0, s, 0], norm((px - cx) * 0.3, 1, 0.45), c, [0.5, 0.5, 1, 1], 0.08, 0.6);
  }
}

/** Efeu, der an einer Fläche (x-y-Ebene, Blick nach +z) hochrankt. */
export function ivy(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, dense = 1) {
  const n = Math.round((x1 - x0) * (y1 - y0) * (k.far ? 0.5 : 2.4) * dense);
  for (let i = 0; i < n; i++) {
    const x = k.r(x0, x1);
    // nach oben hin ausdünnen
    const y = y0 + (y1 - y0) * (1 - Math.sqrt(k.rng())) * 1.0;
    const s = k.r(0.3, 0.48) * (k.far ? 1.7 : 1);
    const a = k.r(-0.7, 0.7);
    k.card('efeu', [x, y, z + k.r(0.03, 0.1)], mul([Math.cos(a), Math.sin(a), k.r(-0.12, 0.12)], s), mul([-Math.sin(a), Math.cos(a), k.r(-0.1, 0.15)], s), [k.r(-0.2, 0.2), 0.25, 0.95], 0xffffff, 0.92, 0.05, 0.5);
  }
}
