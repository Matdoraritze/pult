// Baut viele einfache Formen zu EINER Geometrie mit Farben pro Ecke zusammen (wenige Draw Calls, kein Texturbedarf).
import { BufferAttribute, BufferGeometry, Color, Matrix3, Matrix4, Vector3 } from 'three';

export type ColorLike = number | Color;

const c0 = new Color();
const c1 = new Color();
const v = new Vector3();
const n = new Vector3();
const nm = new Matrix3();

function toColor(c: ColorLike, out: Color) {
  return typeof c === 'number' ? out.setHex(c) : out.copy(c);
}

export interface BoxOpts {
  /** Abdunklung der unteren Ecken (unechte Umgebungsverdeckung), 1 = keine. */
  ao?: number;
  /** Farbe der Oberseite (sonst wie Seiten). */
  top?: ColorLike;
  /** Flächen weglassen: Buchstaben aus „xXyYzZ“ (klein = negative Seite). */
  skip?: string;
  /** Zusätzliche Transformation (Drehung um den Boxmittelpunkt + Verschiebung). */
  m?: Matrix4;
}

export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private uvs: number[] | null;

  constructor(withUv = false) {
    this.uvs = withUv ? [] : null;
  }

  get count() {
    return this.pos.length / 3;
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, u = 0, w = 0) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(c.r, c.g, c.b);
    this.uvs?.push(u, w);
  }

  /**
   * Viereck aus Mittelpunkt c und Halbachsen U, V (U × V zeigt nach vorn). colBottom gilt für die −V-Kante.
   */
  quadUV(
    cx: number, cy: number, cz: number,
    ux: number, uy: number, uz: number,
    vx: number, vy: number, vz: number,
    color: ColorLike, colorBottom?: ColorLike,
    uv: [number, number, number, number] = [0, 0, 1, 1],
    m?: Matrix4,
  ) {
    const top = toColor(color, c0);
    const bot = colorBottom !== undefined ? toColor(colorBottom, c1) : top;
    n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize();
    if (m) n.applyMatrix3(nm.getNormalMatrix(m)).normalize();
    const base = this.count;
    const corners: [number, number, Color, number, number][] = [
      [-1, -1, bot, uv[0], uv[1]],
      [1, -1, bot, uv[2], uv[1]],
      [1, 1, top, uv[2], uv[3]],
      [-1, 1, top, uv[0], uv[3]],
    ];
    for (const [a, b, c, u, w] of corners) {
      v.set(cx + ux * a + vx * b, cy + uy * a + vy * b, cz + uz * a + vz * b);
      if (m) v.applyMatrix4(m);
      this.vert(v.x, v.y, v.z, n.x, n.y, n.z, c, u, w);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Viereck ohne Texturkoordinaten. */
  quad(cx: number, cy: number, cz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, color: ColorLike, colorBottom?: ColorLike, m?: Matrix4) {
    this.quadUV(cx, cy, cz, ux, uy, uz, vx, vy, vz, color, colorBottom, undefined, m);
  }

  /**
   * Quader: x/z = Mitte, y = UNTERKANTE (praktisch für Gebäude), w/h/d = Breite (x), Höhe (y), Tiefe (z).
   */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: ColorLike, o: BoxOpts = {}) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const cy = y + hh;
    const side = toColor(color, new Color());
    const bottom = o.ao !== undefined ? side.clone().multiplyScalar(o.ao) : side;
    const top = o.top !== undefined ? toColor(o.top, new Color()) : side;
    const skip = o.skip ?? '';
    const m = o.m;
    // Bei Transformation: um den eigenen Mittelpunkt drehen → lokal aufbauen, dann verschieben
    let ox = x, oy = cy, oz = z;
    let mm: Matrix4 | undefined;
    if (m) {
      mm = new Matrix4().makeTranslation(x, cy, z).multiply(m);
      ox = oy = oz = 0;
    }
    if (!skip.includes('X')) this.quad(ox + hw, oy, oz, 0, 0, -hd, 0, hh, 0, side, bottom, mm);
    if (!skip.includes('x')) this.quad(ox - hw, oy, oz, 0, 0, hd, 0, hh, 0, side, bottom, mm);
    if (!skip.includes('Y')) this.quad(ox, oy + hh, oz, hw, 0, 0, 0, 0, -hd, top, top, mm);
    if (!skip.includes('y')) this.quad(ox, oy - hh, oz, hw, 0, 0, 0, 0, hd, bottom, bottom, mm);
    if (!skip.includes('Z')) this.quad(ox, oy, oz + hd, hw, 0, 0, 0, hh, 0, side, bottom, mm);
    if (!skip.includes('z')) this.quad(ox, oy, oz - hd, -hw, 0, 0, 0, hh, 0, side, bottom, mm);
  }

  /** Waagerechte Scheibe (Normale +y) mit Verlauf von der Mitte zum Rand – z. B. ein weicher Schatten am Boden. */
  disc(cx: number, cy: number, cz: number, rx: number, rz: number, segs: number, center: ColorLike, rim: ColorLike) {
    const cc = toColor(center, new Color());
    const rc = toColor(rim, new Color());
    const base = this.count;
    this.vert(cx, cy, cz, 0, 1, 0, cc);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      this.vert(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz, 0, 1, 0, rc);
    }
    for (let i = 0; i < segs; i++) this.idx.push(base, base + 1 + ((i + 1) % segs), base + 1 + i);
  }

  /** Fremde Geometrie (Zylinder, Kugel …) mit Transformation und einer Farbe übernehmen. */
  geometry(g: BufferGeometry, m: Matrix4, color: ColorLike, opts: { ao?: number; aoHeight?: number } = {}) {
    const p = g.getAttribute('position');
    const nn = g.getAttribute('normal');
    const base = this.count;
    const c = toColor(color, new Color());
    const dark = c.clone().multiplyScalar(opts.ao ?? 1);
    const aoH = opts.aoHeight ?? 1;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < p.count; i++) {
      minY = Math.min(minY, p.getY(i));
      maxY = Math.max(maxY, p.getY(i));
    }
    nm.getNormalMatrix(m);
    const tmp = new Color();
    for (let i = 0; i < p.count; i++) {
      const t = opts.ao !== undefined ? Math.min(1, (p.getY(i) - minY) / Math.max(1e-6, (maxY - minY) * aoH)) : 1;
      tmp.copy(dark).lerp(c, t);
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m);
      n.set(nn.getX(i), nn.getY(i), nn.getZ(i)).applyMatrix3(nm).normalize();
      this.vert(v.x, v.y, v.z, n.x, n.y, n.z, tmp);
    }
    const index = g.getIndex();
    if (index) for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    if (this.uvs) g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2));
    const big = this.count > 65535;
    g.setIndex(new BufferAttribute(big ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Hilfen für Transformationen. */
export const rotY = (a: number) => new Matrix4().makeRotationY(a);
export const rotX = (a: number) => new Matrix4().makeRotationX(a);
export const rotZ = (a: number) => new Matrix4().makeRotationZ(a);
export const at = (x: number, y: number, z: number, m?: Matrix4) => {
  const t = new Matrix4().makeTranslation(x, y, z);
  return m ? t.multiply(m) : t;
};
export const scaled = (sx: number, sy: number, sz: number) => new Matrix4().makeScale(sx, sy, sz);
