// Die Stadt: Abschnitte (Chunks) zu je 24 m, vorab gebaut und beim Laufen nur verschoben (keine Ladepausen).
// Zonen: Innenstadt, Bahnhof, Tunnel, Brücke, Park. Jede Zone hat mehrere Varianten, gespiegelt doppelt so viele.
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
} from 'three';
import { CHUNK_LEN, KEEP_BEHIND, VIEW_AHEAD } from '../config';
import { chance, makeRng, pick, range, smoothstep, type Rng } from '../util';
import { GeoBuilder, at, rotX, rotZ } from './builder';
import { AWNINGS, FACADES, FACADES_DARK, GLASS, GLASS_LIGHT, GROUND, LIT_WINDOW, METAL, SKY, TREE } from './palette';
import { STATION_NAMES, glowTexture } from './textures';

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
  | 'parkIn'
  | 'park'
  | 'parkOut';

export type ZoneKind = 'city' | 'station' | 'tunnel' | 'bridge' | 'park';

/** Tunnel: Portalfront im Abschnitt „tunnelIn“ (m ab Abschnittsbeginn), offene Ausfahrt im Abschnitt „tunnelOut“ (m vor dessen Ende). */
const PORTAL_FACE = 8;
const EXIT_OPEN = 8;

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
  parkIn: 2,
  park: 4,
  parkOut: 2,
};

interface Ctx {
  lit: GeoBuilder;
  glow: GeoBuilder;
  sign: GeoBuilder;
  rng: Rng;
  /** zählt weiche Schatten, damit sich überlappende Scheiben nicht in derselben Höhe flimmern */
  shadows: number;
}

interface Variant {
  lit: BufferGeometry;
  glow: BufferGeometry | null;
  sign: BufferGeometry | null;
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
/** kleinste Form für Blüten und Blätter (8 Dreiecke) */
const OCTA = new OctahedronGeometry(1, 0);
const CONE = (() => {
  const g = new ConeGeometry(1, 1, 7, 1).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();

const WHEEL = new CylinderGeometry(0.33, 0.33, 0.04, 14).rotateX(Math.PI / 2);
const CLOCK_BODY = new CylinderGeometry(0.42, 0.42, 0.12, 24).rotateX(Math.PI / 2);
const CLOCK_FACE = new CircleGeometry(0.36, 24);
const CLOCK_FACE_BACK = new CircleGeometry(0.36, 24).rotateY(Math.PI);
const LEG = new CapsuleGeometry(0.075, 0.5, 2, 6);
const TORSO = new CapsuleGeometry(0.2, 0.42, 3, 8);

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

/** Weicher Schatten am Boden (dunkle Mitte → Bodenfarbe am Rand) – ohne Textur, im selben Draw Call. */
function softShadow(c: Ctx, x: number, y: number, t: number, rx: number, rz: number, ground: number | Color, k = 0.72) {
  const g = typeof ground === 'number' ? new Color(ground) : ground;
  const dy = 0.008 + (c.shadows++ % 5) * 0.0022;
  c.lit.disc(x, y + dy, -t, rx, rz, 12, g.clone().multiplyScalar(k), g);
}

/** Schattenkante am Fuß einer Fassade auf dem Gehweg (Fassade bei x = edge, Gehweg davor), 2·w breit. */
function facadeShadow(c: Ctx, side: number, edge: number, t0: number, t1: number, ground: number, w = 0.75) {
  const hz = (t1 - t0) / 2;
  c.lit.quad(edge - side * w, SIDEWALK_Y + 0.005, -(t0 + t1) / 2, 0, 0, side * hz, side * w, 0, 0, shade(ground, 0.8), ground);
}

/** Uhrzeiger, der sich um den Mittelpunkt (x, y) dreht. */
function clockHand(c: Ctx, x: number, y: number, z: number, len: number, width: number, angle: number) {
  const cx = x - Math.sin(angle) * len * 0.5;
  const cy = y + Math.cos(angle) * len * 0.5;
  c.lit.box(cx, cy - len / 2, z, width, len, 0.012, 0x1d1d1f, { m: rotZ(angle) });
}

const SIDEWALK_Y = 0.2;

/** Litfaßsäule mit bunten Plakatbändern. */
function adPillar(c: Ctx, x: number, t: number) {
  const r = c.rng;
  const z = -t;
  c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 0.15, z, 0.62, 0.3, 0.62), 0x4b5a52);
  c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 1.5, z, 0.55, 2.4, 0.55), 0xeee9df);
  for (let k = 0; k < 3; k++) c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 0.75 + k * 0.72, z, 0.565, 0.5, 0.565), pick(r, [0xff6a3d, 0x2f6fd0, 0x1fa39a, 0xf2b33d, 0x8a5a9e, 0xe5483b]));
  c.lit.geometry(CONE, trs(x, SIDEWALK_Y + 2.95, z, 0.7, 0.5, 0.7), 0x4b5a52);
  softShadow(c, x, SIDEWALK_Y, t, 0.95, 0.95, GROUND.pavement);
}

/** Fahrradständer mit zwei Rädern. */
function bikes(c: Ctx, side: number, x: number, t: number) {
  const z = -t;
  const r = c.rng;
  for (let k = 0; k < 2; k++) {
    const tz = z + (k - 0.5) * 0.9;
    c.lit.box(x, SIDEWALK_Y, tz, 0.05, 0.75, 0.05, METAL.mid);
    const col = pick(r, [0x2f6fd0, 0xe5483b, 0x1d1d1f, 0x3e8e6e, 0xf2b33d]);
    // das Rad steht quer zur Straße: Scheibe in der x-y-Ebene
    for (const dx of [-0.55, 0.55]) c.lit.geometry(WHEEL, trs(x + side * dx, SIDEWALK_Y + 0.34, tz, 1, 1, 1), 0x2b2b2b);
    c.lit.box(x, SIDEWALK_Y + 0.55, tz, 1.05, 0.05, 0.05, col, { m: rotZ(side * 0.08) });
    c.lit.box(x + side * 0.35, SIDEWALK_Y + 0.62, tz, 0.08, 0.26, 0.08, col);
  }
  softShadow(c, x, SIDEWALK_Y, t, 0.9, 1.2, GROUND.pavement, 0.82);
}

/** Briefkasten und Mülleimer. */
function binAndBox(c: Ctx, x: number, t: number) {
  const z = -t;
  c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 0.45, z, 0.26, 0.9, 0.26), 0x5d6b63, { ao: 0.8 });
  c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 0.92, z, 0.28, 0.06, 0.28), 0x3f4a44);
  c.lit.box(x, SIDEWALK_Y, z - 0.9, 0.42, 1.0, 0.5, 0xf2c230, { top: 0xe0b020 });
  c.lit.box(x, SIDEWALK_Y + 0.72, z - 0.9 + 0.252, 0.26, 0.04, 0.01, 0x2b2b2b);
  softShadow(c, x, SIDEWALK_Y, t + 0.45, 0.6, 1.0, GROUND.pavement, 0.8);
}

/** Wartehäuschen: Glaswände, Dach, Werbefläche (leuchtet). */
function shelter(c: Ctx, side: number, x: number, t: number) {
  const z = -t;
  c.lit.box(x, SIDEWALK_Y + 2.35, z, 1.6, 0.12, 3.4, METAL.light, { top: 0xbfc4c9 });
  for (const dz of [-1.6, 1.6]) c.lit.box(x + side * 0.7, SIDEWALK_Y, z + dz, 0.08, 2.35, 0.08, METAL.mid);
  c.lit.quad(x + side * 0.72, SIDEWALK_Y + 1.25, z, 0, 0, side * 1.55, 0, 1.0, 0, mix(GLASS_LIGHT, 0xffffff, 0.35));
  // beleuchtete Werbefläche an der Stirnseite (zur Kamera)
  c.lit.box(x + side * 0.15, SIDEWALK_Y, z + 1.64, 1.25, 2.1, 0.1, METAL.mid);
  c.glow.quad(x + side * 0.15, SIDEWALK_Y + 1.25, z + 1.695, 0.55, 0, 0, 0, 0.75, 0, 0xeef3ff);
  c.lit.box(x + side * 0.2, SIDEWALK_Y + 0.42, z, 0.4, 0.06, 2.4, 0xa8784f);
  softShadow(c, x, SIDEWALK_Y, t, 1.2, 2.0, GROUND.pavement, 0.8);
}

/** Zebrastreifen über eine Einmündung (Streifen in Richtung der Seitenstraße). */
function crosswalk(c: Ctx, side: number, t0: number, t1: number) {
  for (let zt = t0 + 0.5; zt < t1 - 0.3; zt += 0.9) c.lit.quad(side * 10.4, 0.015, -zt, 1.25, 0, 0, 0, 0, -0.22, 0xeeeae2);
}

/** Hydrant. */
function hydrant(c: Ctx, x: number, t: number) {
  const z = -t;
  c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 0.32, z, 0.13, 0.64, 0.13), 0xd8483b, { ao: 0.8 });
  c.lit.geometry(ICO, trs(x, SIDEWALK_Y + 0.66, z, 0.15, 0.12, 0.15), 0xc23d31);
  c.lit.box(x, SIDEWALK_Y + 0.38, z, 0.36, 0.08, 0.08, 0xc23d31);
}

/** Kanaldeckel auf dem Gehweg. */
function manhole(c: Ctx, x: number, t: number) {
  c.lit.disc(x, SIDEWALK_Y + 0.02, -t, 0.38, 0.38, 14, 0x8a857e, 0x77726b);
}

/** Ampel an einer Einmündung. */
function trafficLight(c: Ctx, x: number, t: number) {
  const z = -t;
  c.lit.geometry(UNIT_CYL, trs(x, SIDEWALK_Y + 1.6, z, 0.06, 3.2, 0.06), METAL.dark, { ao: 0.8 });
  c.lit.box(x, SIDEWALK_Y + 2.6, z, 0.3, 0.86, 0.22, 0x2b2f33);
  c.glow.quad(x, SIDEWALK_Y + 3.24, z + 0.115, 0.085, 0, 0, 0, 0.085, 0, 0xff4b3e);
  c.lit.quad(x, SIDEWALK_Y + 2.99, z + 0.115, 0.085, 0, 0, 0, 0.085, 0, 0x4a3b1d);
  c.glow.quad(x, SIDEWALK_Y + 2.74, z + 0.115, 0.085, 0, 0, 0, 0.085, 0, 0x45e07a);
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

function tree(c: Ctx, x: number, t: number, size: number, planter = false, y = 0, ground: number | null = null, groundY = y) {
  const z = -t;
  const r = c.rng;
  if (planter) c.lit.box(x, y, z, 1.3, 0.45, 1.3, GROUND.concrete, { ao: 0.8, top: GROUND.earth });
  if (ground !== null) softShadow(c, x + 0.35 * size, groundY, t - 0.25 * size, 1.25 * size, 1.1 * size, ground, 0.74);
  const base = y + (planter ? 0.45 : 0);
  const th = 1.6 * size;
  c.lit.geometry(UNIT_CYL6, trs(x, base + th / 2, z, 0.1 * size, th, 0.1 * size), TREE.trunk);
  const col = pick(r, TREE.crowns);
  const cr = 1.05 * size;
  c.lit.geometry(r() < 0.5 ? ICO : ICO1, trs(x, base + th + cr * 0.75, z, cr, cr * 1.15, cr, rotX(r() * 3)), col, { ao: 0.72 });
  if (r() < 0.5) c.lit.geometry(ICO, trs(x + range(r, -0.4, 0.4) * size, base + th + cr * 1.45, z + range(r, -0.3, 0.3), cr * 0.62, cr * 0.7, cr * 0.62), shade(col, 1.08));
}

function conifer(c: Ctx, x: number, t: number, size: number, ground: number | null = null) {
  const z = -t;
  if (ground !== null) softShadow(c, x + 0.3 * size, 0.05, t - 0.2 * size, 1.1 * size, 1.0 * size, ground, 0.76);
  c.lit.geometry(UNIT_CYL6, trs(x, 0.5 * size, z, 0.12 * size, size, 0.12 * size), TREE.trunk);
  c.lit.geometry(CONE, trs(x, size * 2.0, z, size * 1.0, size * 2.6, size * 1.0), 0x4f7f4a, { ao: 0.7 });
  c.lit.geometry(CONE, trs(x, size * 3.1, z, size * 0.7, size * 1.8, size * 0.7), 0x5a8c52);
}

function bench(c: Ctx, side: number, x: number, t: number, y = 0, ground: number | null = null) {
  const z = -t;
  if (ground !== null) softShadow(c, x, y, t, 0.55, 1.2, ground, 0.8);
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
  const balconies = (style === 'modern' || style === 'classic') && chance(r, 0.45);
  let doorSlot = -1;
  // Gebäudekanten (Lisenen) an Altbauten
  if (style === 'classic' || style === 'brick') {
    const edge = style === 'brick' ? shade(color, 0.86) : shade(color, 1.1);
    for (const tz of [-t0 - 0.2, -t1 + 0.2]) c.lit.quad(fz - side * 0.012, H / 2, tz, 0, 0, side * 0.2, 0, H / 2, 0, edge);
  }

  // Erdgeschoss: Ladenfront mit Tür, Schild und manchmal Markise
  const shop = style !== 'tower' && chance(r, 0.75);
  if (shop) {
    c.lit.quad(fz, 1.55, zc, 0, 0, side * hz, 0, 1.15, 0, mix(glass, 0x8fb0c4, 0.35), shade(glass, 0.8));
    if (chance(r, 0.6)) c.glow.quad(fz - side * 0.005, 1.0, zc, 0, 0, side * hz * 0.9, 0, 0.55, 0, 0xffe9c4);
    // Tür und Sockel
    const dz = zc + range(r, -hz * 0.5, hz * 0.5);
    c.lit.quad(fz - side * 0.02, 1.12, dz, 0, 0, side * 0.55, 0, 1.12, 0, 0x2a3038, 0x22272e);
    c.lit.quad(fz - side * 0.01, 0.2, zc, 0, 0, side * hz, 0, 0.2, 0, shade(color, 0.72));
    const awning = chance(r, 0.7);
    const signY = awning ? 3.18 : 2.85;
    const sw = Math.min(w - 1.4, range(r, 3.2, 6));
    const signCol = pick(r, [0x24323f, 0x2f6e8e, 0xf4f1ea, 0x8a5a9e, 0x3e8e6e, 0xd8574b]);
    c.lit.box(fx - side * 0.09, signY, zc, 0.18, 0.42, sw, signCol);
    // Schriftzug: helle Balken, bei manchen Läden leuchtend
    const neon = chance(r, 0.35);
    const letterCol = signCol === 0xf4f1ea ? 0x24323f : neon ? pick(r, [0xfff2d6, 0xffd38a, 0xbfe6ff]) : 0xf4f1ea;
    let lz = -sw / 2 + 0.35;
    while (lz < sw / 2 - 0.45) {
      const lw = range(r, 0.12, 0.3);
      const q = (x0: number) => (neon ? c.glow : c.lit).quad(fx - side * 0.185, signY + 0.21, zc + x0, 0, 0, side * lw, 0, 0.11, 0, letterCol);
      q(lz + lw);
      lz += lw * 2 + 0.08;
      if (chance(r, 0.18)) lz += 0.22;
    }
    if (awning) {
      const aw = pick(r, AWNINGS);
      c.lit.box(fx - side * 0.6, 2.85, zc, 1.25, 0.12, w - 0.8, aw, { m: rotZ(side * -0.22), top: shade(aw, 1.1) });
    }
  } else if (style !== 'tower') {
    // Hauseingang mit Vordach – bei Altbauten auf einer Fensterachse (dort entfällt das Fenster)
    const n0 = Math.max(1, Math.floor(w / 2.1));
    doorSlot = Math.floor(r() * n0);
    const dz = style === 'modern' ? zc + range(r, -hz * 0.4, hz * 0.4) : -(t0 + ((doorSlot + 0.5) * w) / n0);
    c.lit.quad(fz - side * 0.02, 1.15, dz, 0, 0, side * 0.6, 0, 1.15, 0, shade(color, 0.55), shade(color, 0.45));
    c.lit.box(fx - side * 0.45, 2.45, dz, 0.9, 0.1, 1.7, shade(color, 0.85));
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
      // durchgehende Glasbalkone an manchen Wohnhäusern
      if (style === 'modern' && balconies && f >= 1) {
        c.lit.box(fx - side * 0.55, y0 - 0.12, zc, 1.1, 0.14, w - 0.9, shade(color, 1.04), { ao: 0.85 });
        c.lit.quad(fx - side * 1.1, y0 + 0.46, zc, 0, 0, side * (w / 2 - 0.45), 0, 0.46, 0, mix(GLASS_LIGHT, 0xffffff, 0.45), mix(GLASS_LIGHT, 0xffffff, 0.2));
        c.lit.box(fx - side * 1.1, y0 + 0.92, zc, 0.06, 0.05, w - 0.9, METAL.light);
      }
    } else {
      const n = Math.max(1, Math.floor(w / 2.1));
      for (let i = 0; i < n; i++) {
        if (f === 0 && i === doorSlot) continue;
        const tz = -(t0 + ((i + 0.5) * w) / n);
        const lit = chance(r, 0.1);
        const frame = style === 'brick' ? 0xe9e2d6 : shade(color, 1.18);
        // Fensterrahmen, davor Glas und Sprosse, darunter die Fensterbank
        c.lit.quad(fz - side * 0.006, y0 + 0.85, tz, 0, 0, side * 0.58, 0, 0.88, 0, frame);
        if (lit) c.glow.quad(fz - side * 0.014, y0 + 0.85, tz, 0, 0, side * 0.5, 0, 0.8, 0, pick(r, LIT_WINDOW));
        else c.lit.quad(fz - side * 0.014, y0 + 0.85, tz, 0, 0, side * 0.5, 0, 0.8, 0, glass, shade(glass, 0.78));
        c.lit.quad(fz - side * 0.022, y0 + 0.85, tz, 0, 0, side * 0.03, 0, 0.8, 0, frame);
        c.lit.quad(fz - side * 0.02, y0 - 0.02, tz, 0, 0, side * 0.66, 0, 0.07, 0, style === 'brick' ? 0xf1ece4 : shade(color, 1.12));
        // kleine Balkone mit Gitter an Altbauten
        if (style === 'classic' && balconies && f >= 1 && chance(r, 0.45)) {
          c.lit.box(fx - side * 0.4, y0 - 0.14, tz, 0.8, 0.12, 1.5, shade(color, 1.05), { ao: 0.8 });
          c.lit.box(fx - side * 0.78, y0 - 0.02, tz, 0.04, 0.05, 1.5, 0x2e3236);
          c.lit.box(fx - side * 0.78, y0 + 0.82, tz, 0.05, 0.05, 1.5, 0x2e3236);
          for (let b = -3; b <= 3; b++) c.lit.box(fx - side * 0.78, y0 - 0.02, tz + b * 0.22, 0.025, 0.86, 0.025, 0x2e3236);
        }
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
  if (style === 'classic') c.lit.box(fx - side * 0.12, H - 0.55, zc, 0.24, 0.16, w, shade(color, 1.12), { skip: 'yz' });
  const units = Math.floor(range(r, 0, 3.2));
  for (let i = 0; i < units; i++) {
    c.lit.box(cx + range(r, -depth / 3, depth / 3), H + 0.28, zc + range(r, -w / 3, w / 3), range(r, 0.8, 2.2), range(r, 0.6, 1.6), range(r, 0.8, 2), pick(r, [0xc9c6c0, 0xb3afa8, 0x9da3a8]), { ao: 0.75, skip: 'yz' });
  }
  const roofY = H + 0.28;
  if (style === 'brick' && chance(r, 0.45)) {
    // Wassertank auf Stelzen
    const tx = cx + side * range(r, -1, 1.5);
    const tz = zc + range(r, -w / 4, w / 4);
    for (const [ox, oz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) c.lit.box(tx + ox, roofY, tz + oz, 0.12, 1.4, 0.12, 0x5a4a3c);
    c.lit.geometry(UNIT_CYL, trs(tx, roofY + 2.3, tz, 1.05, 1.9, 1.05), 0x9a6b4a, { ao: 0.8 });
    c.lit.geometry(CONE, trs(tx, roofY + 3.55, tz, 1.15, 0.7, 1.15), 0x5f4636);
  } else if (style === 'tower') {
    // Antenne mit Warnlicht
    const tx = cx + range(r, -1, 1);
    const tz = zc + range(r, -1, 1);
    c.lit.geometry(UNIT_CYL6, trs(tx, roofY + 2.5, tz, 0.08, 5, 0.08), METAL.mid);
    c.glow.geometry(ICO, trs(tx, roofY + 5.1, tz, 0.16, 0.16, 0.16), 0xff4b3e);
  } else if (style === 'modern' && chance(r, 0.5)) {
    // Solarmodule
    for (let k = 0; k < 3; k++) c.lit.box(cx + side * (k - 1) * 1.6, roofY + 0.3, zc, 1.4, 0.06, w * 0.6, 0x25364d, { m: rotZ(side * 0.32), top: 0x34507a });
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
    // Straßenmöbel: Laternen alle 12 m, dazwischen Bäume; freie Plätze bei +3, +9, +15, +21 m
    const lampT = range(r, 2, 6);
    lamp(c, side, side * 4.95, lampT);
    lamp(c, side, side * 4.95, lampT + 12);
    for (let t = lampT + 6; t < L; t += 12) if (chance(r, 0.8)) tree(c, side * 6.4, t, range(r, 0.85, 1.15), true, 0, GROUND.pavement, SIDEWALK_Y);
    const slot = (k: number) => (lampT + 3 + k * 6) % L;
    if (chance(r, 0.4)) bench(c, side, side * 7.2, slot(0), SIDEWALK_Y, GROUND.pavement);
    const pickSlot = r();
    if (pickSlot < 0.25) adPillar(c, side * 6.7, slot(1));
    else if (pickSlot < 0.5) bikes(c, side, side * 7.0, slot(1));
    else if (pickSlot < 0.8) binAndBox(c, side * 7.4, slot(1));
    const s2 = r();
    if (s2 < 0.16) shelter(c, side, side * 6.9, slot(2));
    else if (s2 < 0.5) hydrant(c, side * 4.75, slot(2));
    if (chance(r, 0.3)) bench(c, side, side * 7.2, slot(3), SIDEWALK_Y, GROUND.pavement);
    if (chance(r, 0.6)) manhole(c, side * range(r, 5.4, 6.2), range(r, 1, L - 1));
    // Häuserzeile, eventuell mit Seitenstraße
    let t = 0;
    const gapAt = chance(r, 0.35) ? range(r, 7, 15) : -1;
    while (t < L - 0.01) {
      if (gapAt > 0 && t >= gapAt && t < gapAt + 1) {
        const gw = range(r, 4, 6);
        const t1 = Math.min(L, t + gw);
        groundStrip(c, Math.min(side * 7.9, side * 30), Math.max(side * 7.9, side * 30), 0.01, GROUND.asphalt, t, t1);
        // Zebrastreifen über die Einmündung und eine Ampel an der Ecke
        crosswalk(c, side, t, t1);
        trafficLight(c, side * 7.6, t - 0.4);
        t += gw;
        continue;
      }
      const w = Math.min(L - t, range(r, 6, 12));
      if (w < 3) break;
      const tower = chance(r, 0.12);
      const style = tower ? 'tower' : pick(r, ['modern', 'classic', 'brick', 'modern', 'classic'] as const);
      const floors = tower ? Math.floor(range(r, 10, 16)) : Math.floor(range(r, 3, 8));
      building(c, side, side * (7.95 + range(r, 0, 0.8)), t, t + w, floors, range(r, 8, 12), style);
      facadeShadow(c, side, side * 7.95, t, t + w, GROUND.pavement);
      t += w;
    }
    backRow(c, side, 26, 48);
  }
}

const FLOWERS = [0xff6b6b, 0xffd166, 0xf28fb9, 0xffffff, 0xb388eb, 0xff9f43];

/** Blumenbeet: Erde, darauf bunte Blüten. */
function flowerBed(c: Ctx, x: number, t: number, rx: number, rz: number) {
  const r = c.rng;
  c.lit.disc(x, 0.062, -t, rx, rz, 12, GROUND.earth, shade(GROUND.earth, 0.92));
  const col = pick(r, FLOWERS);
  const n = Math.floor(rx * rz * 8);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.85;
    const fx = x + Math.cos(a) * rx * d;
    const ft = t + Math.sin(a) * rz * d;
    c.lit.geometry(OCTA, trs(fx, 0.2 + r() * 0.08, -ft, 0.12, 0.1, 0.12), r() < 0.75 ? col : pick(r, FLOWERS));
    if (i % 2 === 0) c.lit.geometry(OCTA, trs(fx + 0.05, 0.12, -ft - 0.04, 0.11, 0.08, 0.11), 0x5f9a48);
  }
}

/** Busch aus ein paar Kugeln. */
function bush(c: Ctx, x: number, t: number, size: number) {
  const r = c.rng;
  softShadow(c, x + 0.15, 0.05, t - 0.1, 0.9 * size, 0.8 * size, GROUND.grass, 0.76);
  for (let i = 0; i < 3; i++) c.lit.geometry(ICO, trs(x + range(r, -0.35, 0.35) * size, 0.32 * size, -(t + range(r, -0.3, 0.3) * size), 0.5 * size, 0.42 * size, 0.5 * size, rotX(r() * 3)), pick(r, [0x5f8c4c, 0x6c9a52, 0x557f45]), { ao: 0.75 });
}

/** Springbrunnen mit rundem Becken. */
function fountain(c: Ctx, x: number, t: number) {
  const z = -t;
  softShadow(c, x, 0.05, t, 2.9, 2.9, GROUND.grass, 0.8);
  c.lit.geometry(UNIT_CYL, trs(x, 0.3, z, 2.3, 0.5, 2.3), 0xd2cbbf, { ao: 0.85 });
  c.lit.disc(x, 0.56, z, 2.05, 2.05, 18, mix(GROUND.water, 0xffffff, 0.15), GROUND.waterDeep);
  c.lit.geometry(UNIT_CYL, trs(x, 1.0, z, 0.22, 1.0, 0.22), 0xd2cbbf);
  c.lit.geometry(UNIT_CYL, trs(x, 1.5, z, 0.8, 0.12, 0.8), 0xd2cbbf);
  c.glow.geometry(ICO, trs(x, 1.85, z, 0.32, 0.5, 0.32), 0xe8f6ff);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.glow.geometry(ICO, trs(x + Math.cos(a) * 0.95, 1.0, z + Math.sin(a) * 0.95, 0.07, 0.42, 0.07), 0xd8efff);
  }
}

function buildPark(c: Ctx, t0 = 0, t1 = L) {
  const r = c.rng;
  const span = t1 - t0;
  const zc = -(t0 + t1) / 2;
  for (const side of [-1, 1]) {
    c.lit.box(side * 4.15, 0, -L / 2, 0.4, 0.3, L, GROUND.curb, { skip: 'yzZ', top: 0xcfc8bd });
    groundStrip(c, Math.min(side * 4.35, side * 95), Math.max(side * 4.35, side * 95), 0.05, GROUND.grass, t0, t1);
    // Weg mit Rasenkante
    groundStrip(c, Math.min(side * 8.5, side * 10.8), Math.max(side * 8.5, side * 10.8), 0.07, GROUND.path, t0, t1);
    for (const ex of [8.5, 10.8]) c.lit.box(side * ex, 0.05, zc, 0.08, 0.05, span, 0xc9bda5, { skip: 'yzZ' });
    // Hecke mit Lücken
    let t = t0;
    while (t < t1) {
      const len = range(r, 5, 10);
      const e = Math.min(t1, t + len);
      if (e - t > 0.5) c.lit.box(side * 5.0, 0, -(t + e) / 2, 0.8, 0.75, e - t, GROUND.hedge, { ao: 0.7, skip: 'yz', top: shade(GROUND.hedge, 1.1) });
      t = e + range(r, 1.5, 4);
    }
    lamp(c, side, side * 8.2, t0 + Math.min(span - 1, range(r, 3, 10)), 4.6);
    if (chance(r, 0.6)) bench(c, side, side * 11.4, t0 + range(r, 2, Math.max(2.5, span - 3)), 0.05, GROUND.grass);
    const nTrees = Math.floor(range(r, 6, 11) * (span / L));
    for (let i = 0; i < nTrees; i++) {
      const x = side * range(r, 12, 34);
      const tt = range(r, t0 + 0.5, t1 - 0.5);
      if (chance(r, 0.3)) conifer(c, x, tt, range(r, 1.2, 2.0), GROUND.grass);
      else tree(c, x, tt, range(r, 1.1, 2.1), false, 0.05, GROUND.grass);
    }
    for (let i = 0; i < 3; i++) if (chance(r, 0.6)) tree(c, side * range(r, 6.2, 7.6), range(r, t0 + 1, t1 - 1), range(r, 0.8, 1.1), false, 0.05, GROUND.grass);
    // Blumenbeete am Weg, Büsche, manchmal ein Brunnen oder Teich
    if (chance(r, 0.7)) flowerBed(c, side * range(r, 11.8, 13.2), range(r, t0 + 3, t1 - 3), range(r, 0.8, 1.3), range(r, 1.5, 2.6));
    if (chance(r, 0.5)) flowerBed(c, side * 7.4, range(r, t0 + 3, t1 - 3), 0.55, range(r, 1.2, 2));
    for (let i = 0; i < 2; i++) if (chance(r, 0.6)) bush(c, side * range(r, 13.5, 20), range(r, t0 + 1, t1 - 1), range(r, 0.9, 1.4));
    if (span > 16 && chance(r, 0.22)) fountain(c, side * 17, range(r, t0 + 6, t1 - 6));
    else if (span > 16 && chance(r, 0.3)) {
      // Teich mit Steinen
      const pt = range(r, t0 + 6, t1 - 8);
      c.lit.disc(side * 22, 0.08, -pt, 6, 4, 20, GROUND.water, GROUND.waterDeep);
      for (let i = 0; i < 4; i++) {
        const a = r() * Math.PI * 2;
        c.lit.geometry(ICO, trs(side * 22 + Math.cos(a) * 6.1, 0.15, -pt + Math.sin(a) * 4.1, range(r, 0.35, 0.6), 0.28, range(r, 0.35, 0.6), rotX(r() * 3)), 0xa9a49c);
      }
    }
    backRow(c, side, 42, 70, 0.8);
  }
}

/** Übergang Stadt ↔ Park: Gehweg der Stadt, dann ein Tor mit Pfeilern und Zaun am Parkrand. */
function buildParkEdge(c: Ctx, entering: boolean) {
  const r = c.rng;
  const edge = entering ? 6 : L - 6;
  if (entering) buildPark(c, edge, L);
  else buildPark(c, 0, edge);
  const c0 = entering ? 0 : edge;
  const c1 = entering ? edge : L;
  for (const side of [-1, 1]) {
    // Stadtseite: Gehweg, dahinter eine Querstraße am Parkrand
    c.lit.box(side * (4.35 + 1.8), 0, -(c0 + c1) / 2, 3.6, 0.2, c1 - c0, GROUND.pavement, { skip: (side > 0 ? 'X' : 'x') + 'yz' + (entering ? 'Z' : '') });
    groundStrip(c, Math.min(side * 7.95, side * 95), Math.max(side * 7.95, side * 95), 0.0, GROUND.asphalt, c0, c1);
    lamp(c, side, side * 4.95, (c0 + c1) / 2);
    crosswalk(c, side, c0, c1);
    if (entering) trafficLight(c, side * 7.6, c0 + 0.4);
    // Parktor: zwei Pfeiler am Weg, Bogen mit Schild, Zaun bis weit nach außen
    const gz = -edge;
    for (const px of [8.15, 11.15]) {
      c.lit.box(side * px, 0, gz, 0.6, 2.5, 0.6, 0xd2cbbf, { ao: 0.82, top: 0xc4bcae });
      c.lit.box(side * px, 2.5, gz, 0.75, 0.18, 0.75, 0xbfb7a8);
      c.lit.geometry(ICO, trs(side * px, 2.86, gz, 0.22, 0.22, 0.22), 0xd8d1c4);
    }
    c.lit.box(side * 9.65, 2.35, gz, 2.4, 0.1, 0.1, 0x2e3236);
    c.lit.box(side * 9.65, 2.62, gz + 0.02, 1.7, 0.42, 0.06, 0x2f5d43);
    c.lit.quad(side * 9.65, 2.83, gz + 0.055, 0.6, 0, 0, 0, 0.06, 0, 0xf4f1ea);
    c.lit.quad(side * 9.65, 2.72, gz + 0.055, 0.4, 0, 0, 0, 0.04, 0, 0xc9e3c9);
    // Zaun (Pfosten + zwei Latten) vom Tor nach außen und zum Gleis hin
    const fence = (x0: number, x1: number) => {
      const len = Math.abs(x1 - x0);
      c.lit.box(side * ((x0 + x1) / 2), 0.55, gz, len, 0.06, 0.06, 0x2e3236);
      c.lit.box(side * ((x0 + x1) / 2), 1.05, gz, len, 0.06, 0.06, 0x2e3236);
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1.2) c.lit.box(side * x, 0, gz, 0.06, 1.25, 0.06, 0x2e3236);
    };
    fence(11.5, 34);
    fence(5.5, 7.8);
    for (let i = 0; i < 3; i++) bush(c, side * range(r, 12, 16), entering ? edge + range(r, 1.2, 3) : edge - range(r, 1.2, 3), range(r, 0.8, 1.1));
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
    // Bahnhofsuhr zwischen den Schildern
    for (let t = t0 + 12; t < t1 - 2; t += 12) {
      const ux = side * 6.0;
      const uz = -t;
      c.lit.box(ux, 4.95, uz, 0.05, 0.6, 0.05, METAL.dark);
      c.lit.geometry(CLOCK_BODY, trs(ux, 4.6, uz, 1, 1, 1), 0x2e3236);
      const hour = r() * Math.PI * 2;
      const minute = r() * Math.PI * 2;
      for (const dir of [1, -1]) {
        c.glow.geometry(dir > 0 ? CLOCK_FACE : CLOCK_FACE_BACK, trs(ux, 4.6, uz + dir * 0.065, 1, 1, 1), 0xffffff);
        clockHand(c, ux, 4.6, uz + dir * 0.075, 0.2, 0.04, dir * hour);
        clockHand(c, ux, 4.6, uz + dir * 0.079, 0.3, 0.03, dir * minute);
      }
    }
    // Reisende auf dem Bahnsteig (stehen und warten)
    const people = Math.floor(range(r, 2, 6));
    for (let i = 0; i < people; i++) {
      const px = side * range(r, 5.2, 6.3);
      const pt = range(r, t0 + 1, t1 - 1);
      if (Math.abs((((pt - t0 - 4) % 8) + 8) % 8) < 0.8) continue; // nicht in eine Stütze
      const coat = pick(r, [0x2f6fd0, 0x8a5a9e, 0x3e8e6e, 0x24323f, 0xd8574b, 0xe0a33a, 0x6f7f8c, 0xf4f1ea]);
      const skin = pick(r, [0xe9b995, 0xc68a62, 0x8d5a3c, 0xf1c7a5, 0xe2b088]);
      const pz = -pt;
      softShadow(c, px, 1.05, pt, 0.42, 0.42, 0xdcd6cc, 0.78);
      const legs = pick(r, [0x2c3e5a, 0x1d1d1f, 0x5b4a3f, 0x3b4a3f]);
      c.lit.geometry(LEG, trs(px - 0.09, 1.38, pz, 1, 1, 1), legs);
      c.lit.geometry(LEG, trs(px + 0.09, 1.38, pz, 1, 1, 1), legs);
      c.lit.geometry(TORSO, trs(px, 2.0, pz, 1, 1, 0.8), coat, { ao: 0.8 });
      c.lit.geometry(ICO1, trs(px, 2.47, pz, 0.15, 0.17, 0.15), skin);
      if (chance(r, 0.4)) c.lit.box(px + side * 0.32, 1.05, pz, 0.22, 0.5, 0.4, pick(r, [0x1d1d1f, 0x8a5a3c, 0x2f6e8e]), { ao: 0.8 }); // Koffer
    }
    // Mülleimer an den Stützen
    for (let t = t0 + 4; t < t1; t += 16) c.lit.geometry(UNIT_CYL, trs(side * 6.9, 1.4, -t - 0.45, 0.2, 0.7, 0.2), 0x5d6b63, { ao: 0.8 });
    backRow(c, side, 18, 36);
  }
  // Abfahrtstafel über dem Bahnsteig
  if (part !== 'end') {
    for (const side of [-1, 1]) {
      const bt = t0 + 2.5;
      c.lit.box(side * 6.0, 4.0, -bt, 2.4, 0.9, 0.16, 0x1b1f24);
      for (let k = 0; k < 3; k++) {
        c.glow.quad(side * 6.0 - 0.45, 4.67 - k * 0.24, -bt + 0.085, 0.65, 0, 0, 0, 0.055, 0, 0xffc75a);
        c.glow.quad(side * 6.0 + 0.72, 4.67 - k * 0.24, -bt + 0.085, 0.3, 0, 0, 0, 0.055, 0, 0xf4f1ea);
      }
      c.lit.box(side * 6.0, 4.9, -bt, 0.05, 0.65, 0.05, METAL.dark);
    }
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
  // Betonrippen alle 6 m – geben Halt fürs Auge und ein Gefühl für die Geschwindigkeit
  const rib = shade(wall, 1.08);
  for (let t = t0 + 3; t < t1 - 0.3; t += 6) {
    for (const side of [-1, 1]) {
      c.lit.box(side * 4.41, 0.5, -t, 0.18, 4.9, 0.55, rib, { ao: 0.85, skip: 'y' });
      c.lit.box(side * 3.78, 6.35 - 1.2, -t, 0.18, 2.4, 0.55, rib, { m: rotZ(side * 0.575) });
    }
    c.lit.box(0, 7.22, -t, 6.4, 0.18, 0.55, shade(wall, 0.98));
  }
  for (const side of [-1, 1]) {
    // Rückstrahler am Gehweg
    for (let t = t0 + (side > 0 ? 1.5 : 4.5); t < t1; t += 6) c.glow.quad(side * 3.92, 0.42, -t, 0, 0, side * 0.05, 0, 0.05, 0, 0xffb03a);
  }
  // Nische mit Notruftelefon und Notausgang-Schild
  if (t1 - t0 > 14) {
    const side = variant ? 1 : -1;
    const nt = t0 + 12;
    c.lit.quad(side * 4.47, 1.6, -nt, 0, 0, side * 0.7, 0, 1.1, 0, 0x45423c, 0x3a3833);
    c.lit.box(side * 4.3, 1.2, -nt, 0.25, 0.6, 0.45, 0xff7a1a, { top: 0xff9a4a });
    c.glow.quad(side * 4.46, 3.0, -nt, 0, 0, side * 0.42, 0, 0.17, 0, 0x2fd06e);
    c.glow.quad(side * 4.455, 3.0, -nt, 0, 0, side * 0.08, 0, 0.1, 0, 0xffffff);
  }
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
    portal(c, PORTAL_FACE);
    tunnelShell(c, PORTAL_FACE, L, variant);
    return;
  }
  // Ausgang bei L − 8: offen – man sieht die echte Umgebung (Tageslicht: World.updateExitGlow)
  tunnelShell(c, 0, L - EXIT_OPEN, variant);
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
    lamp(c, -1, -5.5, 15, 8.4);
    // Bojen im Fluss
    for (let i = 0; i < 2; i++) {
      const bx = (chance(r, 0.5) ? 1 : -1) * range(r, 18, 60);
      const bt = range(r, 2, L - 2);
      c.lit.geometry(UNIT_CYL, trs(bx, -6.2, -bt, 0.35, 0.7, 0.35), i ? 0xe5483b : 0x34c759);
      c.lit.geometry(CONE, trs(bx, -5.6, -bt, 0.3, 0.5, 0.3), 0xf4f1ea);
      c.lit.disc(bx, -6.47, -bt, 0.9, 0.9, 10, mix(GROUND.water, 0xffffff, 0.3), GROUND.water);
    }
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
  const c: Ctx = { lit: new GeoBuilder(), glow: new GeoBuilder(), sign: new GeoBuilder(true), rng: makeRng(1000 + variant * 7919 + kind.length * 131 + kind.charCodeAt(0)), shadows: 0 };
  switch (kind) {
    case 'city':
      buildCity(c);
      break;
    case 'park':
      buildPark(c);
      break;
    case 'parkIn':
      buildParkEdge(c, true);
      break;
    case 'parkOut':
      buildParkEdge(c, false);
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
  private quiet = true;

  constructor(seed: number) {
    this.rng = makeRng(seed ^ 0x5bd1e995);
    // Start in der Innenstadt
    for (let i = 0; i < 9; i++) this.queue.push({ kind: 'city', zone: 'city' });
  }

  /** Ruhige Kulisse (Startbildschirm, Figurenauswahl): keine Tunnel planen – im Dunkeln sieht man die Figur nicht. */
  set calm(on: boolean) {
    this.quiet = on;
    // Ein geplanter, aber noch nicht begonnener Tunnel entfällt; ein begonnener muss zu Ende gebaut werden.
    if (on && this.queue[0]?.kind === 'tunnelIn') this.queue.length = 0;
  }

  /** Steht als Nächstes noch ein Stück eines begonnenen Tunnels an? */
  get inTunnel(): boolean {
    return this.queue[0]?.zone === 'tunnel';
  }

  next(s0: number): ChunkInfo {
    if (!this.queue.length) this.plan();
    const { kind, zone } = this.queue.shift()!;
    const n = VARIANTS[kind];
    let variant = Math.floor(this.rng() * n);
    if (n > 1 && variant === this.lastVariant.get(kind)) variant = (variant + 1) % n;
    this.lastVariant.set(kind, variant);
    // Bahnhöfe nie spiegeln (Schrift auf den Schildern)
    const mirror = kind === 'city' || kind === 'park' || kind === 'parkIn' || kind === 'parkOut' ? this.rng() < 0.5 : false;
    return { s0, kind, zone, variant, mirror };
  }

  private plan() {
    const r = this.rng;
    const options = (['station', 'tunnel', 'bridge', 'park', 'city'] as ZoneKind[]).filter((z) => z !== this.last && !(this.quiet && z === 'tunnel'));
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
        push('parkIn');
        push('park', n(3, 7));
        push('parkOut');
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
  readonly exitGlow: Mesh;
  private variants = new Map<string, Variant>();
  private pool = new Map<string, Group[]>();
  private live: Live[] = [];
  /** die gerade gebauten Abschnitte (für bewegte Elemente wie Boote) – gleiche Reihenfolge wie live */
  readonly chunks: ChunkInfo[] = [];
  private seq: ZoneSequence;
  private nextS = -2 * L;
  private trackStep = 2.4;

  constructor(seed: number, trackTex: Texture, signTex: Texture) {
    this.mats = {
      lit: new MeshLambertMaterial({ vertexColors: true }),
      glow: new MeshBasicMaterial({ vertexColors: true }),
      sign: new MeshBasicMaterial({ map: signTex }),
      track: new MeshLambertMaterial({ map: trackTex }),
    };
    this.seq = new ZoneSequence(seed);
    this.sky = new Mesh(new SphereGeometry(900, 24, 12), skyMaterial());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.skyline = new Mesh(skylineGeometry(), new MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.skyline.frustumCulled = false;
    this.track = this.buildTrack(trackTex);
    // Tageslicht am Tunnelausgang: additiv und ohne Tiefenschreiben – es hellt die echte Umgebung dahinter auf,
    // verdeckt aber nichts (auch nicht die Figur) und blendet beim Näherkommen ganz aus.
    this.exitGlow = new Mesh(
      new PlaneGeometry(10.5, 8.6),
      new MeshBasicMaterial({ map: glowTexture(), color: 0xfff1dc, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }),
    );
    this.exitGlow.visible = false;
    this.exitGlow.renderOrder = 5;
    this.root.add(this.sky, this.skyline, this.track, this.exitGlow);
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
    while (this.live.length && this.live[0].info.s0 + L < min) {
      this.release(this.live.shift()!);
      this.chunks.shift();
    }
    if (!this.live.length) this.nextS = Math.floor(min / L) * L;
    while (this.nextS < playerS + VIEW_AHEAD + L) this.append();
  }

  /** Den nächsten Abschnitt an die Strecke anbauen. */
  private append() {
    const info = this.seq.next(this.nextS);
    this.live.push({ info, group: this.acquire(info) });
    this.chunks.push(info);
    this.nextS += L;
  }

  /** Ruhige Kulisse ohne neue Tunnel ein- oder ausschalten. */
  set calm(on: boolean) {
    this.seq.calm = on;
  }

  /** Ruhige Kulisse einschalten und die erste Stelle ab s liefern, ab der es keinen Tunnel mehr gibt. */
  openAir(s: number): number {
    this.seq.calm = true;
    while (this.seq.inTunnel) this.append();
    for (const l of this.live) if (l.info.zone === 'tunnel') s = Math.max(s, l.info.s0 + L + 30);
    return s;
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
      g.userData.key = key;
      // Abschnitte stehen fest: Matrizen nur beim Aufstellen berechnen, nicht in jedem Bild
      g.matrixAutoUpdate = false;
      for (const m of g.children) m.matrixAutoUpdate = false;
    }
    g.scale.x = info.mirror ? -1 : 1;
    g.position.set(0, 0, -info.s0);
    g.updateMatrix();
    this.root.add(g);
    return g;
  }

  private release(l: Live) {
    this.root.remove(l.group);
    const key = l.group.userData.key as string;
    if (!this.pool.has(key)) this.pool.set(key, []);
    this.pool.get(key)!.push(l.group);
  }

  /** Liegt bei s ein Tunnelabschnitt? */
  isTunnel(s: number): boolean {
    return this.zoneAt(s)?.zone === 'tunnel';
  }

  /** Welche Zone liegt bei s? */
  zoneAt(s: number): ChunkInfo | null {
    for (const l of this.live) if (s >= l.info.s0 && s < l.info.s0 + L) return l.info;
    return null;
  }

  /**
   * Wie stark dürfen die Antworttafeln eines Tores bei s in der Ferne wachsen, ohne in Wände, Dächer oder
   * Leuchten zu ragen? Tunnel: kaum (Wände bei ±4,5 m, ab 5,4 m Höhe schräg), Bahnhof: wenig (Bahnsteigdach ab 5,55 m),
   * Brücke: bis kurz vor das Fachwerk (±5,3 m), Stadt und Park: bis vor die Fassaden bzw. Baumkronen.
   */
  signRoom(s: number): number {
    const kinds = [this.zoneAt(s - 2)?.kind, this.zoneAt(s)?.kind, this.zoneAt(s + 2)?.kind];
    if (kinds.some((k) => k === undefined)) return 1;
    if (kinds.some((k) => k === 'tunnelIn' || k === 'tunnel' || k === 'tunnelOut')) return 1.15;
    if (kinds.some((k) => k === 'stationStart' || k === 'station' || k === 'stationEnd')) return 1.18;
    if (kinds.some((k) => k === 'bridgeIn' || k === 'bridge' || k === 'bridgeOut')) return 1.4;
    return 1.6;
  }

  /** Einfahrt (Portal) und Ausfahrt des Tunnels, in dem s liegt – null außerhalb eines Tunnels. */
  private tunnelBounds(s: number): { entry: number; exit: number } | null {
    const i = this.live.findIndex((l) => s >= l.info.s0 && s < l.info.s0 + L);
    if (i < 0) return null;
    const k = this.live[i].info.kind;
    if (k !== 'tunnelIn' && k !== 'tunnel' && k !== 'tunnelOut') return null;
    let entry = Number.NEGATIVE_INFINITY;
    for (let j = i; j >= 0; j--)
      if (this.live[j].info.kind === 'tunnelIn') {
        entry = this.live[j].info.s0 + PORTAL_FACE;
        break;
      }
    let exit = Number.POSITIVE_INFINITY;
    for (let j = i; j < this.live.length; j++)
      if (this.live[j].info.kind === 'tunnelOut') {
        exit = this.live[j].info.s0 + L - EXIT_OPEN;
        break;
      }
    return { entry, exit };
  }

  /**
   * 0 = draußen, 1 = tief im Tunnel – gemessen an der Kamera (das, was man sieht). Hinein wird es hinter dem Portal
   * dunkel, hinaus schon ab ~30 m vor der Öffnung heller (Tageslicht fällt herein), sodass beim Verlassen kein
   * Helligkeitssprung entsteht.
   */
  tunnelFactor(s: number): number {
    const b = this.tunnelBounds(s);
    if (!b) return 0;
    // Einfahrt schon abgebaut (langer Tunnel) bzw. Ausfahrt noch nicht gebaut: dort ist es ganz dunkel
    const fIn = Number.isFinite(b.entry) ? smoothstep(b.entry - 4, b.entry + 14, s) : 1;
    const fOut = Number.isFinite(b.exit) ? smoothstep(2, 30, b.exit - s) : 1;
    return Math.min(fIn, fOut);
  }

  /** Tageslicht am nächsten Tunnelausgang vor der Kamera: von Weitem hell, ab ~50 m blendet es aus (bei 10 m ganz weg). */
  updateExitGlow(camS: number) {
    let exit = Number.POSITIVE_INFINITY;
    for (const l of this.live)
      if (l.info.kind === 'tunnelOut' && l.info.s0 + L - EXIT_OPEN > camS) {
        exit = l.info.s0 + L - EXIT_OPEN;
        break;
      }
    const d = exit - camS;
    const a = Number.isFinite(d) ? 0.9 * smoothstep(10, 50, d) * (1 - smoothstep(140, 170, d)) : 0;
    this.exitGlow.visible = a > 0.004;
    if (!this.exitGlow.visible) return;
    this.exitGlow.position.set(0, 3.7, -exit + 0.05);
    (this.exitGlow.material as MeshBasicMaterial).opacity = a;
  }

  /** Alle Abschnittsvarianten einmal in die Szene hängen – für Shader und zum Hochladen vor dem ersten Lauf. */
  allVariantMeshes(): Group {
    const g = new Group();
    for (const kind of Object.keys(VARIANTS) as ChunkKind[])
      for (let i = 0; i < VARIANTS[kind]; i++) {
        const v = this.variant(kind, i);
        g.add(new Mesh(v.lit, this.mats.lit));
        if (v.glow) g.add(new Mesh(v.glow, this.mats.glow));
        if (v.sign) g.add(new Mesh(v.sign, this.mats.sign));
      }
    g.add(new Mesh(this.exitGlow.geometry, this.exitGlow.material));
    return g;
  }

  setDim(f: number) {
    (this.sky.material as ShaderMaterial).uniforms.dim.value = f;
  }
}
