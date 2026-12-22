// Stadtsilhouette am Horizont: drei Staffeln aus Hügeln, Dächern, Türmen und Bäumen, die im Dunst versinken.
// Sie folgt der Kamera – so hat die Straße immer ein Ziel, und der Rand der gebauten Welt bleibt unsichtbar.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { makeRng, pick, range } from '../../util';
import { LIGHT_GLSL, VIEW_GLSL, register, shared } from '../shading';

/** Was die Fläche zeigt: 0 glatt, 1 Fassade mit Fenstern, 2 Laub */
type Look = 0 | 1 | 2;

/** Fensterachse und Geschosshöhe der fernen Häuser (m) – das Raster zeichnet der Shader */
const BAY = 2.6;
const FLOOR = 3.3;

class Sil {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  u: number[] = [];
  i: number[] = [];
  /** Viereck; haze 0–1 steckt im vierten Farbwert, die Höhe über Grund macht unten dunstiger */
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], col: Color, haze: number, look: Look = 0, uv?: number[]) {
    const o = this.p.length / 3;
    [a, b, c, d].forEach((v, k) => {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(n[0], n[1], n[2]);
      this.c.push(col.r, col.g, col.b, Math.min(1, haze + Math.max(0, 0.3 - v[1] * 0.012)));
      this.u.push(uv ? uv[k * 2] : 0, uv ? uv[k * 2 + 1] : 0, look);
    });
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}

/** Örtliches Achsenkreuz an einer Stelle des Rundblicks: u quer, y hoch, v vom Betrachter weg. */
class Spot {
  readonly out: readonly [number, number];
  readonly side: readonly [number, number];
  constructor(
    private s: Sil,
    a: number,
    private rad: number,
    private haze: number,
  ) {
    this.out = [Math.sin(a), -Math.cos(a)];
    this.side = [Math.cos(a), Math.sin(a)];
  }
  at(u: number, y: number, v = 0): number[] {
    const { out, side } = this;
    return [out[0] * (this.rad + v) + side[0] * u, y, out[1] * (this.rad + v) + side[1] * u];
  }
  dir(u: number, y: number, v: number): number[] {
    const { out, side } = this;
    return [out[0] * v + side[0] * u, y, out[1] * v + side[1] * u];
  }
  face(pts: [number, number, number][], n: [number, number, number], col: Color, look: Look = 0, uv?: number[]) {
    const [a, b, c, d] = pts;
    this.s.quad(this.at(...a), this.at(...b), this.at(...c), this.at(...(d ?? c)), this.dir(...n), col, this.haze, look, uv);
  }
  /** Quader: Vorderseite und beide Seiten */
  box(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, col: Color, look: Look = 0, id = 0) {
    const k = id * 37;
    const uv = (len: number, shift: number) => [shift * BAY, y0, shift * BAY + len, y0, shift * BAY + len, y1, shift * BAY, y1];
    this.face([[u0, y0, v0], [u1, y0, v0], [u1, y1, v0], [u0, y1, v0]], [0, 0, -1], col, look, uv(u1 - u0, k));
    this.face([[u1, y0, v0], [u1, y0, v1], [u1, y1, v1], [u1, y1, v0]], [1, 0, 0], col, look, uv(v1 - v0, k + 11));
    this.face([[u0, y0, v1], [u0, y0, v0], [u0, y1, v0], [u0, y1, v1]], [-1, 0, 0], col, look, uv(v1 - v0, k + 23));
  }
  /** Drehkörper aus Ringen [Radius, Höhe] – Türme, Kuppeln, Helme */
  lathe(profile: readonly (readonly [number, number])[], col: Color | ((i: number) => Color), m = 10, v = 0, u = 0) {
    for (let k = 1; k < profile.length; k++) {
      const [r0, y0] = profile[k - 1];
      const [r1, y1] = profile[k];
      const c = typeof col === 'function' ? col(k) : col;
      const slope = (r0 - r1) / Math.max(0.01, Math.hypot(y1 - y0, r1 - r0));
      for (let i = 0; i < m; i++) {
        const w0 = (i / m) * Math.PI * 2;
        const w1 = ((i + 1) / m) * Math.PI * 2;
        const mid = (w0 + w1) / 2;
        // Rückseite sieht niemand
        if (-Math.cos(mid) > 0.35) continue;
        const q = (w: number, r: number, y: number): [number, number, number] => [u + Math.sin(w) * r, y, v - Math.cos(w) * r];
        this.face([q(w0, r0, y0), q(w1, r0, y0), q(w1, r1, y1), q(w0, r1, y1)], [Math.sin(mid), slope, -Math.cos(mid)], c);
      }
    }
  }
}

/** Richtungen: Winkel 0 = voraus (−z), im Uhrzeigersinn. */
function build(): BufferGeometry {
  const s = new Sil();
  const r = makeRng(4711);
  const tone = (list: number[], k: number) => list.map((h) => new Color(h).multiplyScalar(k));
  const walls = tone([0xead2a8, 0xdba98a, 0xcfcabb, 0xf0e2c6, 0xbfc7c6, 0xe3bd92, 0xd9d2c2], 0.78);
  const roofs = tone([0xa85d45, 0x7d858b, 0x96523d, 0x6d787f, 0x8d6a58], 0.78);
  const stone = new Color(0xe4d6ba).multiplyScalar(0.78);
  const copper = new Color(0x7fb09e).multiplyScalar(0.8);
  const slate = new Color(0x67747d).multiplyScalar(0.8);
  const brick = new Color(0x9c5b47).multiplyScalar(0.75);
  const dark = new Color(0x554f48);
  const tree = new Color(0x5d7f43).multiplyScalar(0.75);
  const hill = new Color(0x6f8f5e).multiplyScalar(0.8);
  const dirs = (a: number) => [Math.sin(a), -Math.cos(a)] as const;

  // Hügelketten
  for (const [rad, h, haze, seed] of [
    [900, 62, 0.8, 1],
    [640, 38, 0.68, 2],
  ] as const) {
    const m = 128;
    const top = (a: number) => h * (0.55 + 0.3 * Math.sin(a * 3 + seed) + 0.22 * Math.sin(a * 7 + seed * 2.3) + 0.08 * Math.sin(a * 17 + seed) + 0.03 * Math.sin(a * 53 + seed));
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2;
      const b = ((i + 1) / m) * Math.PI * 2;
      const [ax, az] = dirs(a);
      const [bx, bz] = dirs(b);
      s.quad([ax * rad, -12, az * rad], [bx * rad, -12, bz * rad], [bx * rad, top(b), bz * rad], [ax * rad, top(a), az * rad], [-ax * 0.6, 0.8, -az * 0.6], hill, haze, 2, [a * rad, -12, b * rad, -12, b * rad, top(b), a * rad, top(a)]);
    }
  }

  // Häuserzeilen: Haus an Haus, mit wechselnden Dachformen, Gauben und Schornsteinen
  let id = 0;
  const house = (a: number, rad: number, bays: number, floors: number, haze: number) => {
    id++;
    const q = new Spot(s, a, rad, haze);
    const w = bays * BAY;
    const h = floors * FLOOR + 1.2;
    const x0 = -w / 2;
    const x1 = w / 2;
    const deep = 10;
    const wall = pick(r, walls);
    const roof = pick(r, roofs);
    q.box(x0, x1, -10, h, 0, deep, wall, 1, id);
    const chimney = (u: number, v: number, y: number) => q.box(u - 0.55, u + 0.55, y - 2, y + 1.7, v, v + 0.8, brick);
    const kind = r();
    if (kind < 0.26 && bays <= 5) {
      // Giebel zur Straße
      const gh = w * range(r, 0.5, 0.72);
      const uv = [id * 37 * BAY, h, id * 37 * BAY + w, h, id * 37 * BAY + w / 2, h + gh, id * 37 * BAY + w / 2, h + gh];
      q.face([[x0, h, 0], [x1, h, 0], [0, h + gh, 0]], [0, 0, -1], wall, 1, uv);
      q.face([[x1, h, 0], [x1, h, deep], [0, h + gh, deep], [0, h + gh, 0]], [0.75, 0.66, 0], roof);
      q.face([[x0, h, deep], [x0, h, 0], [0, h + gh, 0], [0, h + gh, deep]], [-0.75, 0.66, 0], roof);
      chimney(w * 0.22, 4, h + gh * 0.72);
    } else if (kind < 0.62) {
      // Satteldach, Traufe zur Straße
      const rh = range(r, 3.6, 5.6);
      q.face([[x0, h, -0.4], [x1, h, -0.4], [x1, h + rh, deep / 2], [x0, h + rh, deep / 2]], [0, 0.75, -0.66], roof);
      for (const x of [x0, x1]) q.face([[x, h, 0], [x, h, deep], [x, h + rh, deep / 2]], [Math.sign(x), 0, 0], wall);
      if (bays > 3) for (const u of [-0.24, 0.24]) q.box(u * w - 1, u * w + 1, h + 0.8, h + 2.9, 0.4, 3, wall);
      chimney(range(r, -0.36, -0.1) * w, deep / 2 - 0.4, h + rh);
      if (r() < 0.6) chimney(range(r, 0.12, 0.4) * w, deep / 2 - 0.4, h + rh);
    } else if (kind < 0.9) {
      // Mansarddach mit Gauben
      const m1 = 3.2;
      q.face([[x0, h, -0.3], [x1, h, -0.3], [x1 - 0.3, h + m1, 1.3], [x0 + 0.3, h + m1, 1.3]], [0, 0.34, -0.94], roof);
      q.face([[x0 + 0.3, h + m1, 1.3], [x1 - 0.3, h + m1, 1.3], [x1 - 1.4, h + m1 + 1.8, deep / 2], [x0 + 1.4, h + m1 + 1.8, deep / 2]], [0, 0.9, -0.44], roof);
      for (const x of [x0, x1]) q.face([[x, h, 0], [x, h, deep], [x * 0.96, h + m1, deep - 1.3], [x * 0.96, h + m1, 1.3]], [Math.sign(x), 0.3, 0], roof);
      for (let b = 0; b < bays; b += 2) q.box(x0 + (b + 0.5) * BAY - 0.75, x0 + (b + 0.5) * BAY + 0.75, h + 0.5, h + 2.6, -0.2, 1.2, wall);
      chimney(range(r, -0.3, 0.3) * w, deep / 2, h + m1 + 1.8);
    } else {
      // Flachdach mit zurückgesetztem Geschoss
      q.box(x0 + 1.6, x1 - 1.6, h, h + 3, 2, deep, walls[4], 1, id + 5);
      q.face([[x0 + 1.2, h + 3, 1.6], [x1 - 1.2, h + 3, 1.6], [x1 - 1.2, h + 3.3, 1.6], [x0 + 1.2, h + 3.3, 1.6]], [0, 0, -1], slate);
    }
    return w;
  };
  for (const [rad, haze, lo, hi, gap] of [
    [500, 0.62, 5, 9, 0.1],
    [405, 0.5, 4, 7, 0.14],
    [325, 0.38, 3, 5, 0.22],
  ] as const) {
    let a = 0;
    let row = 0;
    while (a < Math.PI * 2 - 0.02) {
      const ahead = Math.min(a, Math.PI * 2 - a);
      const bays = 3 + Math.floor(r() * 4);
      const half = (bays * BAY) / 2 / rad;
      // geradeaus bleibt die Sicht auf Kirche und Rathaus frei
      if (r() < gap || (rad < 420 && ahead < 0.07 && rad < 340)) {
        a += half * 2 * range(r, 0.6, 1.4);
        continue;
      }
      if (row-- <= 0) row = 3 + Math.floor(r() * 5);
      const floors = lo + Math.floor(r() * (hi - lo + 1));
      house(a + half, rad + range(r, -3, 3), bays, floors, haze + range(r, -0.02, 0.02));
      a += half * 2;
    }
  }

  // Wahrzeichen ------------------------------------------------------------
  /** Kirche mit Doppelturm und Langhaus */
  const minster = (a: number, rad: number, haze: number) => {
    const q = new Spot(s, a, rad, haze);
    for (const u of [-9.5, 9.5]) {
      q.box(u - 5, u + 5, -10, 46, 0, 10, stone);
      // Gesimse, Schallöffnungen, Uhr
      for (const y of [16, 31, 45.2]) q.box(u - 5.5, u + 5.5, y, y + 1, -0.5, 10.5, stone);
      for (const k of [-2, 2]) q.face([[u + k - 1, 34, -0.2], [u + k + 1, 34, -0.2], [u + k + 1, 42, -0.2], [u + k - 1, 42, -0.2]], [0, 0, -1], dark);
      q.face([[u - 1, 19, -0.2], [u + 1, 19, -0.2], [u + 1, 27, -0.2], [u - 1, 27, -0.2]], [0, 0, -1], dark);
      // spitzer Kupferhelm auf achteckigem Ansatz, Ecktürmchen
      q.lathe([[5.9, 46], [4.4, 52], [2.6, 64], [1.0, 76], [0.12, 86]], copper, 8, 5, u);
      q.lathe([[0.5, 85], [0.5, 86.5], [0.05, 87]], new Color(0xc79a3a), 6, 5, u);
      for (const k of [-4.4, 4.4]) q.lathe([[0.9, 46], [0.8, 49], [0.05, 54]], copper, 6, 0.8, u + k);
    }
    q.box(-4.6, 4.6, -10, 30, 2, 12, stone);
    q.face([[-4.6, 30, 2], [4.6, 30, 2], [0, 38, 2]], [0, 0, -1], stone);
    q.lathe([[2.6, 22], [2.6, 22.01]], dark, 12, 1.6);
    q.face([[-1.9, 19.5, 1.7], [1.9, 19.5, 1.7], [1.9, 25.5, 1.7], [-1.9, 25.5, 1.7]], [0, 0, -1], dark);
    // Langhaus dahinter
    q.box(-15, 15, -10, 22, 12, 60, stone, 1, 900);
    q.face([[-15, 22, 11], [15, 22, 11], [0, 38, 11]], [0, 0, -1], stone);
  };
  minster(-0.105, 400, 0.44);

  /** Rathaus mit Uhrturm: Ziel am Ende der Straße */
  const townHall = (a: number, rad: number, haze: number) => {
    const q = new Spot(s, a, rad, haze);
    const w = 11 * BAY;
    q.box(-w / 2, w / 2, -10, 17.7, 0, 14, stone, 1, 950);
    q.box(-w / 2 - 0.5, w / 2 + 0.5, 17.7, 18.7, -0.5, 14, stone);
    q.face([[-w / 2, 18.7, 0], [w / 2, 18.7, 0], [w / 2 - 2.5, 25, 7], [-w / 2 + 2.5, 25, 7]], [0, 0.75, -0.66], copper);
    for (const u of [-10.4, -5.2, 5.2, 10.4]) q.face([[u - 1.9, 18.7, -0.2], [u + 1.9, 18.7, -0.2], [u, 23.4, -0.2]], [0, 0, -1], stone);
    q.box(-3.6, 3.6, -10, 36, -2, 6, stone);
    for (const y of [22, 35]) q.box(-4.1, 4.1, y, y + 1, -2.5, 6.5, stone);
    // Zifferblatt
    q.lathe([[2.3, 28.4], [2.3, 28.41]], stone, 12);
    q.face([[-2, 26.4, -2.2], [2, 26.4, -2.2], [2, 30.4, -2.2], [-2, 30.4, -2.2]], [0, 0, -1], new Color(0xf6eed8));
    q.face([[-0.16, 28.2, -2.3], [0.16, 28.2, -2.3], [0.16, 30, -2.3], [-0.16, 30, -2.3]], [0, 0, -1], dark);
    q.face([[-0.1, 28.2, -2.3], [1.2, 28.2, -2.3], [1.2, 28.5, -2.3], [-0.1, 28.5, -2.3]], [0, 0, -1], dark);
    // Haube mit Laterne
    q.lathe([[4.6, 36], [4.4, 38], [3.2, 41], [1.7, 42.6], [1.5, 46], [2.1, 46.4], [1.6, 48.4], [0.4, 50], [0.1, 56]], (i) => (i === 4 ? dark : copper), 10, 2);
  };
  townHall(0.018, 440, 0.5);

  /** Barockkirche: Zwiebelhaube */
  const onion = (a: number, rad: number, haze: number, roof: Color) => {
    const q = new Spot(s, a, rad, haze);
    q.box(-4.4, 4.4, -10, 34, 0, 9, walls[3]);
    for (const y of [20, 33.4]) q.box(-4.9, 4.9, y, y + 0.9, -0.5, 9, stone);
    q.face([[-1.1, 24, -0.2], [1.1, 24, -0.2], [1.1, 30.5, -0.2], [-1.1, 30.5, -0.2]], [0, 0, -1], dark);
    q.lathe([[4.9, 34.2], [5.4, 36.6], [4.6, 39.6], [2.2, 42], [1.7, 45], [2.3, 46.6], [1.6, 48.6], [0.4, 50], [0.1, 55]], roof, 10, 4.5);
    q.box(-8, 8, -10, 15, 9, 40, walls[3], 1, 970);
    q.face([[-8, 15, 8.6], [8, 15, 8.6], [0, 24, 8.6]], [0, 0, -1], walls[3]);
  };
  onion(0.27, 440, 0.54, slate);
  onion(-0.52, 410, 0.46, copper);
  onion(1.9, 420, 0.5, slate);
  minster(0.78, 430, 0.48);
  minster(-1.7, 430, 0.5);
  minster(3.0, 430, 0.5);

  /** Kuppelbau (Oper) */
  {
    const q = new Spot(s, -0.27, 455, 0.55);
    q.box(-22, 22, -10, 18, 0, 24, stone, 1, 990);
    q.box(-12, 12, 18, 24, 3, 22, stone, 1, 991);
    q.lathe([[11, 24], [11, 29], [10.4, 33], [8.6, 37], [5.6, 40.4], [2.2, 42.2], [1.6, 46], [0.2, 50]], (i) => (i === 1 ? stone : copper), 14, 12);
  }

  // Fernsehturm mit Kugel
  {
    const q = new Spot(s, 0.105, 560, 0.6);
    const c = new Color(0xc9c4bb).multiplyScalar(0.8);
    const steel = new Color(0x93a3ad).multiplyScalar(0.85);
    const ball = Array.from({ length: 9 }, (_, i) => {
      const t = -Math.PI / 2 + (i / 8) * Math.PI;
      return [2.6 + 8.4 * Math.cos(t) - 0.4, 122 + Math.sin(t) * 9] as const;
    });
    q.lathe([[8, -10], [5, 14], [4, 44], [2.8, 113]], c, 12);
    q.lathe(ball, (i) => (i === 5 ? new Color(0x4d5b66) : steel), 16);
    q.lathe([[2.6, 131], [2.2, 138], [1.5, 138.4]], c, 10);
    // rot-weiß geringelte Antenne
    for (let i = 0; i < 6; i++) q.lathe([[1.3 - i * 0.17, 138.4 + i * 6], [1.15 - i * 0.17, 144.4 + i * 6]], i % 2 ? new Color(0xe8e2d8) : new Color(0xc0503a), 6);
  }

  // Baumgruppen vor den Häusern, geradeaus bleibt die Sicht frei
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2;
    if (Math.abs(a > Math.PI ? a - Math.PI * 2 : a) < 0.1) continue;
    const rad = range(r, 262, 318);
    const q = new Spot(s, a, rad, 0.4);
    const w = range(r, 8, 15);
    const h = range(r, 5, 10);
    const m = 9;
    const ph = r() * 9;
    const c = tree.clone().multiplyScalar(range(r, 0.82, 1.22));
    const f = (e: number): [number, number] => {
      const t = (e / m) * Math.PI;
      const bump = 0.84 + 0.16 * Math.abs(Math.sin(e * 1.35 + ph));
      return [-Math.cos(t) * w * 0.5 * bump, Math.sin(t) * h * bump];
    };
    for (let e = 0; e < m; e++) {
      const [u0, y0] = f(e);
      const [u1, y1] = f(e + 1);
      const x = a * rad;
      q.face([[u0, -6, 0], [u1, -6, 0], [u1, y1, 0], [u0, y0, 0]], [(u0 / w) * 1.4, 0.55, -0.7], c, 2, [x + u0, -6, x + u1, -6, x + u1, y1, x + u0, y0]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(s.p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(s.n), 3));
  g.setAttribute('aCol', new BufferAttribute(new Float32Array(s.c), 4));
  g.setAttribute('aTex', new BufferAttribute(new Float32Array(s.u), 3));
  g.setIndex(s.i);
  return g;
}

export function horizonMesh(): Mesh {
  const mesh = new Mesh(
    build(),
    register(
      new ShaderMaterial({
        uniforms: shared(),
        side: DoubleSide,
        vertexShader: /* glsl */ `
${VIEW_GLSL}
attribute vec4 aCol;
attribute vec3 aTex;
varying vec4 vC;
varying vec3 vN, vP, vT;
void main() {
  vC = aCol;
  vT = aTex;
  vN = normal;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = project(w.xyz);
  // immer hinter der gebauten Welt, aber vor dem Himmel
  gl_Position.z = gl_Position.w * (0.9990 + 0.0009 * clamp(length(position) / 1000.0, 0.0, 1.0));
}`,
        fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vC;
varying vec3 vN, vP, vT;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float rect(vec2 p, vec2 h, vec2 w) {
  vec2 a = clamp((h - abs(p)) / w + 0.5, 0.0, 1.0);
  return a.x * a.y;
}
void main() {
  vec3 n = normalize(vN);
  vec3 alb = vC.rgb;
  vec3 glow = vec3(0.0);
  if (vT.z > 1.5) {
    // Laub: Büschel hell und dunkel
    vec2 q = vT.xy * 0.55, i = floor(q), f = fract(q);
    f = f * f * (3.0 - 2.0 * f);
    float v = mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    alb *= 0.72 + 0.56 * v;
  } else if (vT.z > 0.5) {
    vec2 cell = vec2(${BAY.toFixed(1)}, ${FLOOR.toFixed(1)});
    vec2 w = max(fwidth(vT.xy), vec2(0.02));
    vec2 id = floor(vT.xy / cell);
    vec2 p = (fract(vT.xy / cell) - 0.5) * cell;
    float win = rect(p, vec2(0.58, 0.95), w) * step(0.0, vT.y);
    float frame = rect(p, vec2(0.82, 1.2), w) * step(0.0, vT.y);
    // Gesims alle drei Geschosse
    float band = 1.0 - clamp((abs(fract(vT.y / (cell.y * 3.0) + 0.02) - 0.5) * cell.y * 3.0 - 0.24) / w.y + 0.5, 0.0, 1.0);
    alb = mix(alb, alb * 1.14, max(frame, band) * 0.8);
    alb = mix(alb, vec3(0.10, 0.13, 0.17), win * 0.78);
    float on = step(0.52, hash(id));
    glow = vec3(1.0, 0.62, 0.26) * (0.35 + 0.65 * hash(id + 7.0)) * on * win * uLamp.z * 1.5;
  }
  vec3 col = alb * (ambientAt(n) + uSunCol * max(0.0, dot(n, uSunDir)) * 0.8 + uLampCol * uLamp.z * 0.10) + glow;
  vec3 d = normalize(vP - cameraPosition);
  float s = max(0.0, dot(d, uSunDir));
  vec3 fog = mix(uFogA, uFogB, s * s * (0.35 + 0.65 * s));
  gl_FragColor = finish(mix(col, fog, clamp(vC.a, 0.0, 1.0)));
}`,
      }),
    ),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  return mesh;
}
