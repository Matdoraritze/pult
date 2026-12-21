// Die Stadt: Abschnitte (Chunks) zu je 24 m, vorab gebaut und beim Laufen nur verschoben (keine Ladepausen).
// Zonen: Innenstadt, Bahnhof, Tunnel, Brücke, Park. Jede Zone hat mehrere Varianten, gespiegelt doppelt so viele.
import {
  BackSide,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
} from 'three';
import { CHUNK_LEN, KEEP_BEHIND, VIEW_AHEAD } from '../config';
import { chance, makeRng, pick, range, type Rng } from '../util';
import { GeoBuilder, at, rotX, rotZ } from './builder';
import { AWNINGS, FACADES, FACADES_DARK, GLASS, GLASS_LIGHT, GROUND, LIT_WINDOW, METAL, SKY, TREE } from './palette';
import { STATION_NAMES } from './textures';

export type ChunkKind =
  | 'city'
  | 'stationStart'
  | 'station'
  | 'stationEnd'
  | 'tunnelIn'
  | 'tunnel'
  | 'tunnelOut'
  | 'bridgeIn'
  | 'bridge'
  | 'bridgeOut'
  | 'park';

export type ZoneKind = 'city' | 'station' | 'tunnel' | 'bridge' | 'park';

const L = CHUNK_LEN;
const VARIANTS: Record<ChunkKind, number> = {
  city: 6,
  stationStart: 1,
  station: 3,
  stationEnd: 1,
  tunnelIn: 1,
  tunnel: 2,
  tunnelOut: 1,
  bridgeIn: 1,
  bridge: 2,
  bridgeOut: 1,
  park: 4,
};

interface Ctx {
  lit: GeoBuilder;
  glow: GeoBuilder;
  sign: GeoBuilder;
  flare: GeoBuilder;
  rng: Rng;
}

interface Variant {
  lit: BufferGeometry;
  glow: BufferGeometry | null;
  sign: BufferGeometry | null;
  flare: BufferGeometry | null;
}

// --------------------------------------------------------------------------- Grundformen

const UNIT_CYL = new CylinderGeometry(1, 1, 1, 10, 1);
const UNIT_CYL6 = new CylinderGeometry(1, 1, 1, 6, 1);
const ICO = (() => {
  const g = new IcosahedronGeometry(1, 0).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();
const ICO1 = (() => {
  const g = new IcosahedronGeometry(1, 1).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();
const CONE = (() => {
  const g = new ConeGeometry(1, 1, 7, 1).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();

const M = new Matrix4();
const S = new Vector3();
function trs(x: number, y: number, z: number, sx: number, sy: number, sz: number, rot?: Matrix4) {
  M.makeTranslation(x, y, z);
  if (rot) M.multiply(rot);
  return M.clone().scale(S.set(sx, sy, sz));
}

const shade = (hex: number, f: number) => new Color(hex).multiplyScalar(f);
const mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t);

// --------------------------------------------------------------------------- Bausteine

function groundStrip(c: Ctx, x0: number, x1: number, y: number, color: number | Color, t0 = 0, t1 = L) {
  const hw = (x1 - x0) / 2;
  const hd = (t1 - t0) / 2;
  c.lit.quad((x0 + x1) / 2, y, -(t0 + t1) / 2, hw, 0, 0, 0, 0, -hd, color);
}

function lamp(c: Ctx, side: number, x: number, t: number, h = 5.6) {
  const z = -t;
  c.lit.geometry(UNIT_CYL, trs(x, h / 2, z, 0.07, h, 0.07), METAL.dark, { ao: 0.8 });
  c.lit.box(x, 0, z, 0.3, 0.25, 0.3, METAL.darker);
  const armLen = 1.2;
  const ax = x - side * armLen / 2;
  c.lit.box(ax, h - 0.05, z, armLen, 0.06, 0.06, METAL.dark);
  const hx = x - side * armLen;
  c.lit.box(hx, h - 0.16, z, 0.62, 0.14, 0.26, METAL.darker);
  c.glow.quad(hx, h - 0.165, z, 0.27, 0, 0, 0, 0, 0.1, 0xfff0d0);
}

function tree(c: Ctx, x: number, t: number, size: number, planter = false, y = 0) {
  const z = -t;
  const r = c.rng;
  if (planter) c.lit.box(x, y, z, 1.3, 0.45, 1.3, GROUND.concrete, { ao: 0.8, top: GROUND.earth });
  const base = y + (planter ? 0.45 : 0);
  const th = 1.6 * size;
  c.lit.geometry(UNIT_CYL6, trs(x, base + th / 2, z, 0.1 * size, th, 0.1 * size), TREE.trunk);
  const col = pick(r, TREE.crowns);
  const cr = 1.05 * size;
  c.lit.geometry(r() < 0.5 ? ICO : ICO1, trs(x, base + th + cr * 0.75, z, cr, cr * 1.15, cr, rotX(r() * 3)), col, { ao: 0.72 });
  if (r() < 0.5) c.lit.geometry(ICO, trs(x + range(r, -0.4, 0.4) * size, base + th + cr * 1.45, z + range(r, -0.3, 0.3), cr * 0.62, cr * 0.7, cr * 0.62), shade(col, 1.08));
}

function conifer(c: Ctx, x: number, t: number, size: number) {
  const z = -t;
  c.lit.geometry(UNIT_CYL6, trs(x, 0.5 * size, z, 0.12 * size, size, 0.12 * size), TREE.trunk);
  c.lit.geometry(CONE, trs(x, size * 2.0, z, size * 1.0, size * 2.6, size * 1.0), 0x4f7f4a, { ao: 0.7 });
  c.lit.geometry(CONE, trs(x, size * 3.1, z, size * 0.7, size * 1.8, size * 0.7), 0x5a8c52);
}

function bench(c: Ctx, side: number, x: number, t: number, y = 0) {
  const z = -t;
  c.lit.box(x, y + 0.42, z, 0.5, 0.06, 1.7, 0xa8784f);
  c.lit.box(x + side * 0.22, y + 0.5, z, 0.06, 0.45, 1.7, 0xa8784f);
  for (const dz of [-0.7, 0.7]) c.lit.box(x, y, z + dz, 0.45, 0.42, 0.06, METAL.dark);
}

/** Gebäude mit Fassade zur Strecke. side: −1 links, +1 rechts. fx = x der Fassade. */
function building(c: Ctx, side: number, fx: number, t0: number, t1: number, floors: number, depth: number, style: 'modern' | 'classic' | 'brick' | 'tower') {
  const r = c.rng;
  const H = floors * 3.1 + 1.0;
  const w = t1 - t0;
  const zc = -(t0 + t1) / 2;
  const cx = fx + (side * depth) / 2;
  const color = style === 'brick' ? pick(r, [0xb87458, 0xa9654d, 0xc0805f]) : style === 'tower' ? pick(r, [...FACADES_DARK, 0xdfe4e8]) : pick(r, FACADES);
  // sichtbare Flächen: Fassade zur Strecke, Front (zur Kamera), Dach
  c.lit.box(cx, 0, zc, depth, H, w, color, { ao: 0.7, top: shade(color, 0.92), skip: (side > 0 ? 'X' : 'x') + 'yz' });
  const fz = fx - side * 0.03; // knapp vor der Fassade
  const glass = pick(r, GLASS);
  const hz = w / 2 - 0.35;

  // Erdgeschoss: Ladenfront
  const shop = style !== 'tower' && chance(r, 0.75);
  if (shop) {
    c.lit.quad(fz, 1.55, zc, 0, 0, side * hz, 0, 1.15, 0, mix(glass, 0x8fb0c4, 0.35), shade(glass, 0.8));
    if (chance(r, 0.6)) c.glow.quad(fz - side * 0.005, 1.0, zc, 0, 0, side * hz * 0.9, 0, 0.55, 0, 0xffe9c4);
    if (chance(r, 0.7)) {
      const aw = pick(r, AWNINGS);
      c.lit.box(fx - side * 0.6, 2.85, zc, 1.25, 0.12, w - 0.8, aw, { m: rotZ(side * -0.22), top: shade(aw, 1.1) });
    }
  }
  const startFloor = shop ? 1 : 0;
  for (let f = startFloor; f < floors; f++) {
    const y0 = f * 3.1 + (shop ? 0.9 : 0.7);
    if (style === 'modern' || style === 'tower') {
      c.lit.quad(fz, y0 + 0.9, zc, 0, 0, side * hz, 0, 0.85, 0, glass, shade(glass, 0.85));
      const n = Math.max(2, Math.floor(w / 1.6));
      for (let i = 1; i < n; i++) {
        const tz = -(t0 + 0.35 + (i * (w - 0.7)) / n);
        c.lit.quad(fz - side * 0.01, y0 + 0.9, tz, 0, 0, side * 0.04, 0, 0.85, 0, GLASS_LIGHT);
      }
      if (chance(r, 0.15)) {
        const k = Math.floor(r() * n);
        const tz = -(t0 + 0.35 + ((k + 0.5) * (w - 0.7)) / n);
        c.glow.quad(fz - side * 0.012, y0 + 0.9, tz, 0, 0, side * ((w - 0.7) / n / 2 - 0.06), 0, 0.8, 0, pick(r, LIT_WINDOW));
      }
    } else {
      const n = Math.max(1, Math.floor(w / 2.1));
      for (let i = 0; i < n; i++) {
        const tz = -(t0 + ((i + 0.5) * w) / n);
        const lit = chance(r, 0.1);
        if (lit) c.glow.quad(fz, y0 + 0.85, tz, 0, 0, side * 0.5, 0, 0.8, 0, pick(r, LIT_WINDOW));
        else c.lit.quad(fz, y0 + 0.85, tz, 0, 0, side * 0.5, 0, 0.8, 0, glass, shade(glass, 0.78));
        c.lit.quad(fz - side * 0.01, y0 - 0.02, tz, 0, 0, side * 0.6, 0, 0.06, 0, style === 'brick' ? 0xf1ece4 : shade(color, 1.12));
      }
    }
  }
  // Fenster auch auf der Front (Richtung Kamera), damit Gebäude von vorn nicht leer wirken
  const frontZ = -t0 + 0.03;
  const nfx = Math.max(1, Math.floor(depth / 2.4));
  for (let f = 1; f < floors; f++) {
    const y0 = f * 3.1 + 0.8;
    if (style === 'modern' || style === 'tower') c.lit.quad(cx, y0 + 0.9, frontZ, depth / 2 - 0.4, 0, 0, 0, 0.85, 0, glass, shade(glass, 0.85));
    else for (let i = 0; i < nfx; i++) c.lit.quad(fx + side * ((i + 0.5) * depth) / nfx, y0 + 0.85, frontZ, 0.48, 0, 0, 0, 0.78, 0, glass, shade(glass, 0.8));
  }
  // Gesims und Dachaufbauten
  c.lit.box(cx, H, zc, depth + 0.3, 0.28, w + 0.3, shade(color, 1.06), { skip: 'yz' });
  const units = Math.floor(range(r, 0, 3.2));
  for (let i = 0; i < units; i++) {
    c.lit.box(cx + range(r, -depth / 3, depth / 3), H + 0.28, zc + range(r, -w / 3, w / 3), range(r, 0.8, 2.2), range(r, 0.6, 1.6), range(r, 0.8, 2), pick(r, [0xc9c6c0, 0xb3afa8, 0x9da3a8]), { ao: 0.75, skip: 'yz' });
  }
}

function backRow(c: Ctx, side: number, xMin: number, xMax: number, tall = 1) {
  const r = c.rng;
  let t = range(r, 0, 4);
  while (t < L - 4) {
    const w = range(r, 6, 11);
    const d = range(r, 8, 14);
    const x = side * range(r, xMin, xMax);
    const h = range(r, 14, 46) * tall;
    const col = pick(r, [...FACADES_DARK, 0xd8d2c8, 0xc8bba8, 0xe0d9cf]);
    c.lit.box(x, 0, -(t + w / 2), d, h, w, col, { ao: 0.68, skip: 'yz', top: shade(col, 0.95) });
    // senkrechte Glasbänder für Hochhäuser
    if (h > 26) {
      const g = pick(r, GLASS);
      const fxx = x - side * (d / 2 + 0.03);
      for (let k = 0; k < 3; k++) c.lit.quad(fxx, h / 2, -(t + w * (0.22 + k * 0.28)), 0, 0, side * w * 0.09, 0, h / 2 - 1.5, 0, g, shade(g, 0.8));
    }
    t += w + range(r, 1, 5);
  }
}

function curbAndSidewalk(c: Ctx, side: number, width = 3.6) {
  c.lit.box(side * 4.15, 0, -L / 2, 0.4, 0.3, L, GROUND.curb, { skip: 'yzZ', top: 0xcfc8bd });
  c.lit.box(side * (4.35 + width / 2), 0, -L / 2, width, 0.2, L, GROUND.pavement, { skip: (side > 0 ? 'X' : 'x') + 'yzZ' });
  for (let k = 1; k < 8; k++) c.lit.quad(side * (4.35 + width / 2), 0.202, -k * 3, width / 2, 0, 0, 0, 0, -0.025, GROUND.pavementJoint);
}

// --------------------------------------------------------------------------- Zonen

function buildCity(c: Ctx) {
  const r = c.rng;
  groundStrip(c, -95, -7.95, 0.0, GROUND.asphalt);
  groundStrip(c, 7.95, 95, 0.0, GROUND.asphalt);
  for (const side of [-1, 1]) {
    curbAndSidewalk(c, side);
    // Straßenmöbel
    const lampT = range(r, 2, 6);
    lamp(c, side, side * 4.95, lampT);
    lamp(c, side, side * 4.95, lampT + 12);
    for (let t = lampT + 6; t < L; t += 12) if (chance(r, 0.8)) tree(c, side * 6.4, t, range(r, 0.85, 1.15), true);
    if (chance(r, 0.4)) bench(c, side, side * 7.2, lampT + 3);
    // Häuserzeile, eventuell mit Seitenstraße
    let t = 0;
    const gapAt = chance(r, 0.35) ? range(r, 7, 15) : -1;
    while (t < L - 0.01) {
      if (gapAt > 0 && t >= gapAt && t < gapAt + 1) {
        const gw = range(r, 4, 6);
        groundStrip(c, Math.min(side * 7.9, side * 30), Math.max(side * 7.9, side * 30), 0.01, GROUND.asphalt, t, Math.min(L, t + gw));
        t += gw;
        continue;
      }
      const w = Math.min(L - t, range(r, 6, 12));
      if (w < 3) break;
      const tower = chance(r, 0.12);
      const style = tower ? 'tower' : pick(r, ['modern', 'classic', 'brick', 'modern', 'classic'] as const);
      const floors = tower ? Math.floor(range(r, 10, 16)) : Math.floor(range(r, 3, 8));
      building(c, side, side * (7.95 + range(r, 0, 0.8)), t, t + w, floors, range(r, 8, 12), style);
      t += w;
    }
    backRow(c, side, 26, 48);
  }
}

function buildPark(c: Ctx) {
  const r = c.rng;
  for (const side of [-1, 1]) {
    c.lit.box(side * 4.15, 0, -L / 2, 0.4, 0.3, L, GROUND.curb, { skip: 'yzZ', top: 0xcfc8bd });
    groundStrip(c, Math.min(side * 4.35, side * 95), Math.max(side * 4.35, side * 95), 0.05, GROUND.grass);
    // Weg
    groundStrip(c, Math.min(side * 8.5, side * 10.8), Math.max(side * 8.5, side * 10.8), 0.07, GROUND.path);
    // Hecke mit Lücken
    let t = 0;
    while (t < L) {
      const len = range(r, 5, 10);
      const e = Math.min(L, t + len);
      c.lit.box(side * 5.0, 0, -(t + e) / 2, 0.8, 0.75, e - t, GROUND.hedge, { ao: 0.7, skip: 'yz', top: shade(GROUND.hedge, 1.1) });
      t = e + range(r, 1.5, 4);
    }
    lamp(c, side, side * 8.2, range(r, 3, 10), 4.6);
    if (chance(r, 0.6)) bench(c, side, side * 11.4, range(r, 4, 20), 0.05);
    const nTrees = Math.floor(range(r, 6, 11));
    for (let i = 0; i < nTrees; i++) {
      const x = side * range(r, 12, 34);
      const tt = range(r, 0.5, L - 0.5);
      if (chance(r, 0.3)) conifer(c, x, tt, range(r, 1.2, 2.0));
      else tree(c, x, tt, range(r, 1.1, 2.1));
    }
    for (let i = 0; i < 3; i++) if (chance(r, 0.6)) tree(c, side * range(r, 6.2, 7.6), range(r, 1, L - 1), range(r, 0.8, 1.1));
    if (chance(r, 0.3)) {
      // Teich
      const pt = range(r, 6, 16);
      c.lit.quad(side * 22, 0.08, -pt, 6, 0, 0, 0, 0, -4, GROUND.water);
    }
    backRow(c, side, 42, 70, 0.8);
  }
}

function platform(c: Ctx, side: number, t0: number, t1: number) {
  const zc = -(t0 + t1) / 2;
  const len = t1 - t0;
  c.lit.box(side * 6.4, 0, zc, 4.9, 1.05, len, GROUND.concrete, { top: 0xdcd6cc, ao: 0.75, skip: 'y' + (side > 0 ? 'X' : 'x') });
  c.lit.quad(side * 4.22, 1.052, zc, 0.16, 0, 0, 0, 0, -len / 2, 0xf2c230);
  c.lit.quad(side * 4.62, 1.052, zc, 0.12, 0, 0, 0, 0, -len / 2, 0xf4f1ea);
}

function buildStation(c: Ctx, part: 'start' | 'mid' | 'end', variant: number) {
  const r = c.rng;
  groundStrip(c, -95, -8.8, 0.0, GROUND.asphalt);
  groundStrip(c, 8.8, 95, 0.0, GROUND.asphalt);
  const t0 = part === 'start' ? 6 : 0;
  const t1 = part === 'end' ? L - 6 : L;
  for (const side of [-1, 1]) {
    if (part === 'start') {
      c.lit.box(side * 4.15, 0, -3, 0.4, 0.3, 6, GROUND.curb, { skip: 'yzZ' });
      groundStrip(c, Math.min(side * 4.35, side * 8.8), Math.max(side * 4.35, side * 8.8), 0.02, GROUND.pavement, 0, 6);
    }
    if (part === 'end') {
      c.lit.box(side * 4.15, 0, -(L - 3), 0.4, 0.3, 6, GROUND.curb, { skip: 'yzZ' });
      groundStrip(c, Math.min(side * 4.35, side * 8.8), Math.max(side * 4.35, side * 8.8), 0.02, GROUND.pavement, L - 6, L);
    }
    platform(c, side, t0, t1);
    const len = t1 - t0;
    const zc = -(t0 + t1) / 2;
    // Rückwand mit Plakaten
    c.lit.box(side * 9.0, 0, zc, 0.4, 6.2, len, 0xe7e1d7, { ao: 0.8, skip: 'yz' + (side > 0 ? 'X' : 'x') });
    for (let t = t0 + 2; t < t1 - 3; t += 6) {
      const col = pick(r, [0xff6a3d, 0x2f6fd0, 0x1fa39a, 0xf2b33d, 0x8a5a9e, 0x24323f]);
      c.lit.quad(side * 8.78, 2.6, -(t + 1.5), 0, 0, side * 1.3, 0, 0.9, 0, col, shade(col, 0.85));
      c.lit.quad(side * 8.77, 2.9, -(t + 1.5), 0, 0, side * 0.8, 0, 0.18, 0, 0xffffff);
    }
    // Stützen und Dach
    for (let t = t0 + 4; t < t1; t += 8) {
      c.lit.box(side * 6.9, 1.05, -t, 0.32, 4.6, 0.32, METAL.light, { ao: 0.85 });
      if (variant !== 1) c.lit.box(side * 6.9, 5.6, -t, 0.25, 2.2, 0.25, METAL.mid);
    }
    c.lit.box(side * 6.5, 5.55, zc, 5.8, 0.32, len, 0xe9e6e1, { top: 0xbfc4c9 });
    c.glow.quad(side * 5.1, 5.54, zc, 0.13, 0, 0, 0, 0, len / 2 - 0.5, 0xfff7e6);
    c.glow.quad(side * 8.0, 5.54, zc, 0.13, 0, 0, 0, 0, len / 2 - 0.5, 0xfff7e6);
    // Schilder, Bänke, Automaten
    for (let t = t0 + 6; t < t1 - 2; t += 12) {
      const name = Math.floor(r() * STATION_NAMES.length);
      const sx = side * 6.0;
      c.lit.box(sx, 4.35, -t, 3.0, 0.75, 0.12, 0x173b6b);
      c.lit.box(sx, 5.1, -t, 0.05, 0.45, 0.05, METAL.dark);
      const v0 = 1 - (name + 1) / STATION_NAMES.length;
      const v1 = 1 - name / STATION_NAMES.length;
      c.sign.quadUV(sx, 4.725, -t + 0.065, 1.42, 0, 0, 0, 0.33, 0, 0xffffff, undefined, [0, v0, 1, v1]);
      bench(c, side, side * 7.6, t - 4, 1.05);
      if (chance(r, 0.5)) {
        c.lit.box(side * 8.4, 1.05, -(t + 3), 0.6, 1.6, 0.7, 0x3a4a5c);
        c.glow.quad(side * 8.09, 2.1, -(t + 3), 0, 0, side * 0.22, 0, 0.2, 0, 0x9fd8ff);
      }
    }
    if (part === 'start') c.lit.quad(side * 6.4, 0.53, -t0 + 0.01, 2.45, 0, 0, 0, 0.53, 0, GROUND.concreteDark);
    backRow(c, side, 18, 36);
  }
  // Dach über den Gleisen: Stahlbögen + Glasdach
  const len = t1 - t0;
  const zc = -(t0 + t1) / 2;
  for (let t = t0 + 4; t < t1; t += 8) {
    c.lit.box(0, 7.3, -t, 13.8, 0.35, 0.3, METAL.mid, { top: METAL.light });
    for (const side of [-1, 1]) c.lit.box(side * 6.9, 6.7, -t, 0.3, 0.6, 0.3, METAL.mid);
  }
  c.lit.quad(0, 7.25, zc, 6.9, 0, 0, 0, 0, len / 2, mix(GLASS_LIGHT, 0xffffff, 0.45));
  c.lit.quad(0, 7.66, zc, 6.9, 0, 0, 0, 0, -len / 2, mix(GLASS_LIGHT, 0xffffff, 0.25));
  if (part === 'start') {
    // Giebel mit großer Öffnung über den Gleisen
    c.lit.box(0, 7.3, -t0, 18.4, 2.4, 0.5, 0xe9e6e1, { ao: 0.9, skip: 'y' });
    c.lit.box(0, 9.7, -t0, 10, 0.6, 0.5, METAL.mid);
  }
}

function tunnelShell(c: Ctx, t0: number, t1: number, variant: number) {
  const zc = -(t0 + t1) / 2;
  const hd = (t1 - t0) / 2;
  const wall = variant ? 0x8e8a82 : 0x9a958c;
  for (const side of [-1, 1]) {
    // Wand (Normale zur Mitte)
    c.lit.quad(side * 4.5, 2.7, zc, 0, 0, side * hd, 0, 2.7, 0, shade(wall, 0.95), shade(wall, 0.6));
    // Schräge zur Decke
    const a = new Vector3(side * 4.5, 5.4, 0), b = new Vector3(side * 3.2, 7.4, 0);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const half = b.clone().sub(a).multiplyScalar(0.5);
    c.lit.quad(mid.x, mid.y, zc, 0, 0, side * hd, half.x, half.y, 0, shade(wall, 0.85), shade(wall, 0.95));
    // Gehweg
    c.lit.box(side * 4.2, 0, zc, 0.6, 0.5, t1 - t0, GROUND.tunnelDark, { skip: 'yzZ' });
    // Kabel
    for (let k = 0; k < 3; k++) c.lit.box(side * 4.46, 2.6 + k * 0.16, zc, 0.06, 0.07, t1 - t0, 0x2c2c2c, { skip: 'yzZ' });
    // Wandfelder (Tempo-Gefühl) und Leuchten
    for (let t = t0 + 1.5; t < t1; t += 3) c.lit.quad(side * 4.48, 1.7, -t, 0, 0, side * 0.9, 0, 1.2, 0, shade(wall, 1.12), shade(wall, 0.75));
    for (let t = t0 + 4; t < t1; t += 8) {
      c.lit.box(side * 4.42, 3.4, -t, 0.12, 0.22, 0.6, 0x2f2f2f);
      c.glow.quad(side * 4.35, 3.51, -t, 0, 0, side * 0.26, 0, 0.08, 0, 0xffd9a0);
    }
  }
  c.lit.quad(0, 7.4, zc, 3.2, 0, 0, 0, 0, hd, shade(wall, 0.8));
  for (let t = t0 + 1.5; t < t1; t += 6) c.glow.quad(0, 7.38, -(t + 1.2), 0.18, 0, 0, 0, 0, 1.2, 0xfff2d8);
  if (variant === 1) for (let t = t0 + 10; t < t1; t += 24) c.glow.quad(-4.47, 2.2, -t, 0, 0, -0.3, 0, 0.15, 0, 0x44d17a);
}

/**
 * Tunnelportal in der Stadt: Stützmauer aus Betonplatten mit Öffnung (9 × 7,4 m), darüber ein Bürogebäude,
 * das über die Gleise gebaut ist, daneben begrünte Pflanzkästen auf der Mauerkrone.
 */
function portal(c: Ctx, tFace: number) {
  const r = c.rng;
  const z = -tFace;
  const wall = 0xc2bbb0;
  const trim = 0xdcd6cc;
  const joint = shade(wall, 0.86);
  const top = 11;
  // Mauer links/rechts und Sturz über der Öffnung
  c.lit.box(-17.25, 0, z - 1, 25.5, top, 2, wall, { ao: 0.8, skip: 'yz' });
  c.lit.box(17.25, 0, z - 1, 25.5, top, 2, wall, { ao: 0.8, skip: 'yz' });
  c.lit.box(0, 7.4, z - 1, 9.0, top - 7.4, 2, wall, { skip: 'yz' });
  // Plattenfugen (senkrecht und waagerecht)
  for (let x = 7; x <= 29; x += 3.6) for (const side of [-1, 1]) c.lit.quad(side * x, top / 2, z + 0.012, 0.035, 0, 0, 0, top / 2, 0, joint);
  for (const y of [3.7, 7.4]) for (const side of [-1, 1]) c.lit.quad(side * 17.25, y, z + 0.012, 12.2, 0, 0, 0, 0.035, 0, joint);
  // Portalrahmen und Mauerkrone
  c.lit.box(0, 7.4, z + 0.1, 10.6, 0.7, 0.4, trim, { skip: 'yz' });
  for (const side of [-1, 1]) c.lit.box(side * 5.0, 0, z + 0.1, 0.8, 7.8, 0.4, trim, { skip: 'yz' });
  c.lit.box(0, top, z - 1, 62, 0.4, 2.6, trim, { skip: 'y' });
  // Gebäude über den Gleisen (Front zur Kamera)
  const floors = 4 + Math.floor(r() * 3);
  const fh = 3.3;
  const y0 = top + 0.4;
  const H = floors * fh + 0.6;
  const bw = 30;
  const depth = 22;
  const back = z - 4.5;
  const color = pick(r, [0xe9e4da, 0xd9d2c6, 0xc9cfd3, 0xb9c3c8]);
  const glass = pick(r, GLASS);
  c.lit.box(0, y0, back - depth / 2, bw, H, depth, color, { ao: 0.74, skip: 'yz', top: shade(color, 0.92) });
  const fz = back + 0.03;
  for (let f = 0; f < floors; f++) {
    const wy = y0 + 0.5 + f * fh + 1.15;
    c.lit.quad(0, wy, fz, bw / 2 - 1.0, 0, 0, 0, 1.05, 0, glass, shade(glass, 0.82));
    for (let x = -bw / 2 + 1.0 + 2.5; x < bw / 2 - 1.0; x += 2.5) c.lit.quad(x, wy, fz + 0.01, 0.05, 0, 0, 0, 1.05, 0, GLASS_LIGHT);
    // ein paar Fenster mit Licht
    for (let k = 0; k < 2; k++)
      if (chance(r, 0.35)) {
        const x = -bw / 2 + 1.0 + (Math.floor(r() * 11) + 0.5) * 2.5;
        c.glow.quad(x, wy, fz + 0.015, 1.18, 0, 0, 0, 1.0, 0, pick(r, LIT_WINDOW));
      }
    // Brüstungsband
    c.lit.quad(0, y0 + 0.25 + f * fh, fz, bw / 2, 0, 0, 0, 0.25, 0, shade(color, 1.06));
  }
  // Gesims, Dachaufbauten
  c.lit.box(0, y0 + H, back - depth / 2, bw + 0.4, 0.3, depth + 0.4, shade(color, 1.05), { skip: 'y' });
  for (let i = 0; i < 3; i++) c.lit.box(range(r, -10, 10), y0 + H + 0.3, back - range(r, 4, depth - 4), range(r, 2, 5), range(r, 0.8, 1.8), range(r, 2, 4), pick(r, [0xc9c6c0, 0xb3afa8, 0x9da3a8]), { ao: 0.75, skip: 'y' });
  // Pflanzkästen mit Bäumen auf der Mauerkrone neben dem Gebäude
  for (const side of [-1, 1]) {
    c.lit.box(side * 23.5, top + 0.4, z - 1.2, 15, 0.7, 1.8, 0x9e978c, { ao: 0.85, skip: 'y', top: GROUND.earth });
    for (let x = 18; x <= 29; x += 3.7) tree(c, side * (x + range(r, -0.5, 0.5)), tFace + 1.2, range(r, 0.85, 1.15), false, top + 1.1);
  }
}

function buildTunnel(c: Ctx, part: 'in' | 'mid' | 'out', variant: number) {
  if (part === 'mid') {
    tunnelShell(c, 0, L, variant);
    return;
  }
  if (part === 'in') {
    // vor dem Portal: Böschung und Wiese
    for (const side of [-1, 1]) {
      c.lit.box(side * 4.15, 0, -4, 0.4, 0.3, 8, GROUND.curb, { skip: 'yzZ' });
      groundStrip(c, Math.min(side * 4.35, side * 95), Math.max(side * 4.35, side * 95), 0.04, GROUND.grass, 0, 8);
      c.lit.box(side * 7.5, 0, -6, 6, 1.2, 4, 0xa9a297, { ao: 0.8, skip: 'yz' });
    }
    portal(c, 8);
    tunnelShell(c, 8, L, variant);
    return;
  }
  tunnelShell(c, 0, L - 8, variant);
  // Ausgang: helle Öffnung (ohne Nebel, damit sie leuchtet)
  c.flare.quad(0, 3.7, -(L - 8) + 0.2, 4.5, 0, 0, 0, 3.7, 0, 0xfff6e8, 0xfff0dc);
  for (const side of [-1, 1]) {
    c.lit.box(side * 4.15, 0, -(L - 4), 0.4, 0.3, 8, GROUND.curb, { skip: 'yzZ' });
    groundStrip(c, Math.min(side * 4.35, side * 95), Math.max(side * 4.35, side * 95), 0.04, GROUND.grass, L - 8, L);
  }
}

function truss(c: Ctx, t0: number, t1: number, color: number) {
  for (const side of [-1, 1]) {
    const x = side * 5.5;
    const zc = -(t0 + t1) / 2;
    const len = t1 - t0;
    c.lit.box(x, -0.1, zc, 0.45, 0.55, len, color, { skip: 'zZ' });
    c.lit.box(x, 7.6, zc, 0.45, 0.5, len, color, { skip: 'zZ', top: shade(color, 1.1) });
    for (let t = t0; t < t1 - 0.01; t += 6) {
      c.lit.box(x, 0.4, -t, 0.35, 7.2, 0.35, color);
      const ang = Math.atan2(6.0, 7.2);
      const diagLen = Math.hypot(6, 7.2);
      const flip = (Math.round(t / 6) % 2 === 0 ? 1 : -1) * side;
      c.lit.box(x, 4.0 - diagLen / 2, -(t + 3), 0.22, diagLen, 0.22, shade(color, 0.92), { m: rotX(flip * ang) });
    }
  }
  for (let t = t0; t < t1 - 0.01; t += 6) {
    c.lit.box(0, 7.7, -t, 11.0, 0.35, 0.3, color, { top: shade(color, 1.1) });
  }
}

function buildBridge(c: Ctx, part: 'in' | 'mid' | 'out', variant: number) {
  const r = c.rng;
  const color = variant ? 0x4f6f7a : 0xb5533c;
  const deck0 = part === 'in' ? 10 : 0;
  const deck1 = part === 'out' ? L - 10 : L;
  // Wasser
  c.lit.quad(0, -6.5, -L / 2, 260, 0, 0, 0, 0, -L / 2, GROUND.water);
  for (let i = 0; i < 10; i++) {
    const x = range(r, -120, 120);
    if (Math.abs(x) < 7) continue;
    c.lit.quad(x, -6.48, -range(r, 1, L - 1), range(r, 1.5, 5), 0, 0, 0, 0, -0.06, mix(GROUND.water, 0xffffff, 0.35));
  }
  // Fahrbahnplatte
  const zc = -(deck0 + deck1) / 2;
  const len = deck1 - deck0;
  c.lit.box(0, -1.3, zc, 10.4, 1.3, len, GROUND.concrete, { ao: 0.8, skip: 'zZ', top: GROUND.concrete });
  for (const side of [-1, 1]) {
    c.lit.box(side * 4.45, 0, zc, 0.9, 0.28, len, GROUND.concreteDark, { skip: 'zZ', top: 0xc9c3b9 });
    // Geländer
    c.lit.box(side * 4.85, 1.1, zc, 0.06, 0.06, len, METAL.light, { skip: 'zZ' });
    c.lit.box(side * 4.85, 0.6, zc, 0.04, 0.04, len, METAL.mid, { skip: 'zZ' });
    for (let t = deck0 + 1; t < deck1; t += 2) c.lit.box(side * 4.85, 0.28, -t, 0.05, 0.85, 0.05, METAL.mid);
  }
  if (part === 'mid') {
    truss(c, 0, L, color);
    // Pfeiler
    c.lit.box(0, -6.5, -12, 6, 5.2, 3, GROUND.concreteDark, { ao: 0.7, skip: 'y' });
    lamp(c, 1, 5.5, 3, 8.4);
  } else {
    // Ufer mit Böschung und Widerlager
    const bank0 = part === 'in' ? 0 : L - 10;
    const bank1 = part === 'in' ? 10 : L;
    const face = part === 'in' ? -10 : -(L - 10);
    for (const side of [-1, 1]) {
      c.lit.box(side * 4.15, 0, -(bank0 + bank1) / 2, 0.4, 0.3, 10, GROUND.curb, { skip: 'yzZ' });
      groundStrip(c, Math.min(side * 4.35, side * 95), Math.max(side * 4.35, side * 95), 0.04, GROUND.grass, bank0, bank1);
      for (let i = 0; i < 3; i++) tree(c, side * range(r, 7, 30), range(r, bank0 + 1, bank1 - 1), range(r, 1, 1.8));
    }
    c.lit.box(0, -6.5, face - (part === 'in' ? 0.5 : -0.5), 200, 6.5, 1, GROUND.concreteDark, { ao: 0.6, skip: 'y' });
    truss(c, part === 'in' ? 12 : 0, part === 'in' ? L : L - 12, color);
  }
}

// --------------------------------------------------------------------------- Varianten bauen

function buildVariant(kind: ChunkKind, variant: number): Variant {
  const c: Ctx = { lit: new GeoBuilder(), glow: new GeoBuilder(), sign: new GeoBuilder(true), flare: new GeoBuilder(), rng: makeRng(1000 + variant * 7919 + kind.length * 131 + kind.charCodeAt(0)) };
  switch (kind) {
    case 'city':
      buildCity(c);
      break;
    case 'park':
      buildPark(c);
      break;
    case 'stationStart':
      buildStation(c, 'start', variant);
      break;
    case 'station':
      buildStation(c, 'mid', variant);
      break;
    case 'stationEnd':
      buildStation(c, 'end', variant);
      break;
    case 'tunnelIn':
      buildTunnel(c, 'in', variant);
      break;
    case 'tunnel':
      buildTunnel(c, 'mid', variant);
      break;
    case 'tunnelOut':
      buildTunnel(c, 'out', variant);
      break;
    case 'bridgeIn':
      buildBridge(c, 'in', variant);
      break;
    case 'bridge':
      buildBridge(c, 'mid', variant);
      break;
    case 'bridgeOut':
      buildBridge(c, 'out', variant);
      break;
  }
  return {
    lit: c.lit.build(),
    glow: c.glow.count ? c.glow.build() : null,
    sign: c.sign.count ? c.sign.build() : null,
    flare: c.flare.count ? c.flare.build() : null,
  };
}

// --------------------------------------------------------------------------- Zonenfolge

export interface ChunkInfo {
  s0: number;
  kind: ChunkKind;
  zone: ZoneKind;
  variant: number;
  mirror: boolean;
}

/** Erzeugt eine endlose, abwechslungsreiche Folge von Abschnitten. */
export class ZoneSequence {
  private queue: { kind: ChunkKind; zone: ZoneKind }[] = [];
  private last: ZoneKind = 'city';
  private rng: Rng;
  private lastVariant = new Map<ChunkKind, number>();

  constructor(seed: number) {
    this.rng = makeRng(seed ^ 0x5bd1e995);
    // Start in der Innenstadt
    for (let i = 0; i < 9; i++) this.queue.push({ kind: 'city', zone: 'city' });
  }

  next(s0: number): ChunkInfo {
    if (!this.queue.length) this.plan();
    const { kind, zone } = this.queue.shift()!;
    const n = VARIANTS[kind];
    let variant = Math.floor(this.rng() * n);
    if (n > 1 && variant === this.lastVariant.get(kind)) variant = (variant + 1) % n;
    this.lastVariant.set(kind, variant);
    // Bahnhöfe nie spiegeln (Schrift auf den Schildern)
    const mirror = kind === 'city' || kind === 'park' ? this.rng() < 0.5 : false;
    return { s0, kind, zone, variant, mirror };
  }

  private plan() {
    const r = this.rng;
    const options: ZoneKind[] = (['station', 'tunnel', 'bridge', 'park', 'city'] as ZoneKind[]).filter((z) => z !== this.last);
    const zone = this.last !== 'city' && r() < 0.45 ? 'city' : pick(r, options);
    const n = (a: number, b: number) => Math.floor(range(r, a, b + 1));
    const push = (kind: ChunkKind, count = 1) => {
      for (let i = 0; i < count; i++) this.queue.push({ kind, zone });
    };
    switch (zone) {
      case 'city':
        push('city', n(5, 10));
        break;
      case 'park':
        push('park', n(5, 9));
        break;
      case 'station':
        push('stationStart');
        push('station', n(2, 4));
        push('stationEnd');
        break;
      case 'tunnel':
        push('tunnelIn');
        push('tunnel', n(3, 7));
        push('tunnelOut');
        break;
      case 'bridge':
        push('bridgeIn');
        push('bridge', n(3, 6));
        push('bridgeOut');
        break;
    }
    this.last = zone;
  }
}

// --------------------------------------------------------------------------- Himmel, Skyline, Gleise

function skyMaterial() {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new Color(SKY.top) },
      mid: { value: new Color(SKY.mid) },
      horizon: { value: new Color(SKY.horizon) },
      bottom: { value: new Color(SKY.ground) },
      dim: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 bottom; uniform float dim;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        c = mix(c, top, smoothstep(0.18, 0.75, h));
        c = mix(c, bottom, smoothstep(0.0, -0.12, h));
        gl_FragColor = vec4(c * dim, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function skylineGeometry(): BufferGeometry {
  const b = new GeoBuilder();
  const r = makeRng(77);
  const horizon = new Color(SKY.horizon);
  for (let i = 0; i < 150; i++) {
    const a = (i / 150) * Math.PI * 2 + r() * 0.03;
    const rad = range(r, 360, 470);
    const h = range(r, 18, 85) * (r() < 0.12 ? 1.8 : 1);
    const w = range(r, 12, 30);
    const base = new Color(pick(r, [0x8b9bb0, 0x9aa6b5, 0xa7a6a8, 0x8f9aa8]));
    const near = base.clone().lerp(horizon, 0.55);
    const far = base.clone().lerp(horizon, 0.78);
    const m = new Matrix4().makeRotationY(-a);
    const x = Math.sin(a) * rad;
    const z = -Math.cos(a) * rad;
    b.box(0, -2, 0, w, h, w * 0.8, near, { m: at(x, 0, z).multiply(m), top: far, ao: 1.12 });
  }
  return b.build();
}

export interface WorldMaterials {
  lit: MeshLambertMaterial;
  glow: MeshBasicMaterial;
  sign: MeshBasicMaterial;
  flare: MeshBasicMaterial;
  track: MeshLambertMaterial;
}

interface Live {
  info: ChunkInfo;
  group: Group;
}

export class World {
  readonly root = new Group();
  readonly sky: Mesh;
  readonly skyline: Mesh;
  readonly track: Group;
  readonly mats: WorldMaterials;
  private variants = new Map<string, Variant>();
  private pool = new Map<string, Group[]>();
  private live: Live[] = [];
  private seq: ZoneSequence;
  private nextS = -2 * L;
  private trackStep = 2.4;

  constructor(seed: number, trackTex: Texture, signTex: Texture) {
    this.mats = {
      lit: new MeshLambertMaterial({ vertexColors: true }),
      glow: new MeshBasicMaterial({ vertexColors: true }),
      sign: new MeshBasicMaterial({ map: signTex }),
      flare: new MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }),
      track: new MeshLambertMaterial({ map: trackTex }),
    };
    this.seq = new ZoneSequence(seed);
    this.sky = new Mesh(new SphereGeometry(900, 24, 12), skyMaterial());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.skyline = new Mesh(skylineGeometry(), new MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.skyline.frustumCulled = false;
    this.track = this.buildTrack(trackTex);
    this.root.add(this.sky, this.skyline, this.track);
  }

  /** Alle Varianten vorab bauen (einmalig, ~100–300 ms) – danach keine Bauarbeit mehr während des Spiels. */
  prebuild() {
    for (const kind of Object.keys(VARIANTS) as ChunkKind[]) for (let v = 0; v < VARIANTS[kind]; v++) this.variant(kind, v);
  }

  private variant(kind: ChunkKind, v: number): Variant {
    const key = `${kind}:${v}`;
    let out = this.variants.get(key);
    if (!out) {
      out = buildVariant(kind, v);
      this.variants.set(key, out);
    }
    return out;
  }

  private buildTrack(tex: Texture): Group {
    const g = new Group();
    const length = VIEW_AHEAD + KEEP_BEHIND + 60;
    const bed = new PlaneGeometry(7.5, length, 1, 1);
    bed.rotateX(-Math.PI / 2);
    // UV: 1 Kachel = 1 Spur (2,5 m) × 2,4 m
    const uv = bed.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * (length / this.trackStep));
    tex.repeat.set(1, 1);
    const bedMesh = new Mesh(bed, this.mats.track);
    bedMesh.position.set(0, 0.02, -length / 2 + KEEP_BEHIND + 30);
    g.add(bedMesh);
    // Schienen
    const rails = new GeoBuilder();
    for (const lx of [-2.5, 0, 2.5]) {
      for (const dx of [-0.72, 0.72]) rails.box(lx + dx, 0.03, -length / 2 + KEEP_BEHIND + 30, 0.09, 0.15, length, METAL.railSide, { top: METAL.rail, skip: 'yzZ' });
    }
    // seitlicher Schotterrand unter den Bordsteinen
    const railMesh = new Mesh(rails.build(), this.mats.lit);
    g.add(railMesh);
    return g;
  }

  /** Welt so verschieben, dass um die Figur herum alles vorhanden ist. */
  update(playerS: number, camX: number, camZ: number) {
    // Gleise: in ganzen Kacheln mitführen (unsichtbar)
    this.track.position.z = -Math.floor(playerS / this.trackStep) * this.trackStep;
    this.sky.position.set(camX, 0, camZ);
    this.skyline.position.set(camX * 0.9, 0, camZ);

    const min = playerS - KEEP_BEHIND - L;
    while (this.live.length && this.live[0].info.s0 + L < min) this.release(this.live.shift()!);
    if (!this.live.length) this.nextS = Math.floor(min / L) * L;
    while (this.nextS < playerS + VIEW_AHEAD + L) {
      const info = this.seq.next(this.nextS);
      this.live.push({ info, group: this.acquire(info) });
      this.nextS += L;
    }
  }

  private acquire(info: ChunkInfo): Group {
    const key = `${info.kind}:${info.variant}`;
    let g = this.pool.get(key)?.pop();
    if (!g) {
      const v = this.variant(info.kind, info.variant);
      g = new Group();
      g.add(new Mesh(v.lit, this.mats.lit));
      if (v.glow) g.add(new Mesh(v.glow, this.mats.glow));
      if (v.sign) g.add(new Mesh(v.sign, this.mats.sign));
      if (v.flare) g.add(new Mesh(v.flare, this.mats.flare));
      g.userData.key = key;
    }
    g.scale.x = info.mirror ? -1 : 1;
    g.position.set(0, 0, -info.s0);
    this.root.add(g);
    return g;
  }

  private release(l: Live) {
    this.root.remove(l.group);
    const key = l.group.userData.key as string;
    if (!this.pool.has(key)) this.pool.set(key, []);
    this.pool.get(key)!.push(l.group);
  }

  /** Welche Zone liegt bei s? */
  zoneAt(s: number): ChunkInfo | null {
    for (const l of this.live) if (s >= l.info.s0 && s < l.info.s0 + L) return l.info;
    return null;
  }

  /** 0 = draußen, 1 = mitten im Tunnel (weicher Übergang an den Portalen). */
  tunnelFactor(s: number): number {
    const z = this.zoneAt(s);
    if (!z) return 0;
    const local = s - z.s0;
    if (z.kind === 'tunnel') return 1;
    if (z.kind === 'tunnelIn') return Math.min(1, Math.max(0, (local - 6) / 8));
    if (z.kind === 'tunnelOut') return Math.min(1, Math.max(0, (L - 6 - local) / 8));
    return 0;
  }

  /** Für die Vorab-Übersetzung der Shader: alle Abschnittsarten einmal in die Szene hängen. */
  allVariantMeshes(): Group {
    const g = new Group();
    for (const kind of Object.keys(VARIANTS) as ChunkKind[]) {
      const v = this.variant(kind, 0);
      g.add(new Mesh(v.lit, this.mats.lit));
      if (v.glow) g.add(new Mesh(v.glow, this.mats.glow));
      if (v.sign) g.add(new Mesh(v.sign, this.mats.sign));
      if (v.flare) g.add(new Mesh(v.flare, this.mats.flare));
    }
    return g;
  }

  setDim(f: number) {
    (this.sky.material as ShaderMaterial).uniforms.dim.value = f;
  }
}
