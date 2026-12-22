// Baukasten für Netze: sammelt Flächen mit Oberfläche, Farbton und Verdeckung und packt sie platzsparend zusammen.
// Bilder liegen immer in Metern auf der Fläche – dadurch passen Fugen über Bauteile hinweg aneinander.
import { BufferAttribute, BufferGeometry, Color, Matrix3, Matrix4, Vector3 } from 'three';
import { LAYERS, LAYER_INDEX, type LayerName } from './atlas';

export type P3 = readonly [number, number, number];
export type P2 = readonly [number, number];

export interface Look {
  tint?: number;
  /** 0 = Rauheit der Oberfläche, 1 = spiegelglatt */
  gloss?: number;
  metal?: number;
  /** Eigenleuchten 0–1 (quadratisch, 1 ≈ sehr hell) */
  emit?: number;
  /** Bild um 90° drehen */
  turn?: boolean;
  /** Größe der Kachel (Vielfaches) */
  scale?: number;
}

const _c = new Color();
const _m3 = new Matrix3();
const _v = new Vector3();
const _n = new Vector3();
const _t = new Vector3();

/** Tangentenwinkel zur festen Basis der (gerundeten) Normalen – Gegenstück zu basis() im Shader. */
function tangentAngle(nx: number, ny: number, nz: number, tx: number, ty: number, tz: number): number {
  const s = nz >= 0 ? 1 : -1;
  const a = -1 / (s + nz);
  const b = nx * ny * a;
  const c = tx * (1 + s * nx * nx * a) + ty * s * b - tz * s * nx;
  const d = tx * b + ty * (s + ny * ny * a) - tz * ny;
  return Math.atan2(d, c) / Math.PI;
}

export class Geo {
  private pos: Float32Array;
  private nrm: Int8Array;
  private uv: Float32Array;
  private tint: Uint8Array;
  private mat: Uint8Array;
  private idx: Uint32Array;
  nv = 0;
  ni = 0;

  /** vereinfachte Fassung für die Ferne: Bauteile lassen Kleinteile weg */
  far = false;
  /** Verdeckung 0–1 für alles Folgende */
  ao = 1;
  /** zusätzliche Verdeckung nach Lage (z. B. dunkler am Boden) */
  aoAt: ((x: number, y: number, z: number, ny: number) => number) | null = null;

  /** feste Richtung „rechts im Bild“ für schräg geschnittene Flächen (sonst: erste Kante des Vierecks) */
  axis: P3 | null = null;

  /** Flächen, die in der Welt länger als das sind (entlang z), werden geteilt – sonst knickt die Krümmung der Strecke. */
  span = 7;

  private layer = 0;
  private tile = 1;
  private turn = false;
  private cr = 255;
  private cg = 255;
  private cb = 255;
  private gloss = 0;
  private metal = 0;
  private emit = 0;
  private stack: Matrix4[] = [];
  private cur: Matrix4 | null = null;
  private flip = false;

  constructor(verts = 4096) {
    this.pos = new Float32Array(verts * 3);
    this.nrm = new Int8Array(verts * 4);
    this.uv = new Float32Array(verts * 2);
    this.tint = new Uint8Array(verts * 4);
    this.mat = new Uint8Array(verts * 4);
    this.idx = new Uint32Array(verts * 2);
  }

  /** Oberfläche für alles Folgende. */
  use(layer: LayerName, look: Look = {}): this {
    this.layer = LAYER_INDEX[layer];
    this.tile = LAYERS[layer].tile * (look.scale ?? 1);
    this.turn = look.turn ?? false;
    this.color(look.tint ?? 0xffffff);
    this.gloss = Math.round((look.gloss ?? 0) * 255);
    this.metal = Math.round((look.metal ?? 0) * 255);
    this.emit = Math.round((look.emit ?? 0) * 255);
    return this;
  }
  color(tint: number): this {
    // Farbton: linear, als Wurzel gespeichert (Gegenstück: aTint² · 1,6 im Shader)
    _c.setHex(tint);
    const q = (v: number) => Math.min(255, Math.round(Math.sqrt(v / 1.6) * 255));
    this.cr = q(_c.r);
    this.cg = q(_c.g);
    this.cb = q(_c.b);
    return this;
  }

  /** Werte für Materialien mit eigener Bedeutung (Glas, Laub, Schilder) direkt setzen, je 0–255 bzw. 0–1. */
  raw(kind: number, b: number, c: number, d: number, tint = 0xffffff): this {
    this.layer = kind;
    this.gloss = Math.round(Math.max(0, Math.min(1, b)) * 255);
    this.metal = Math.round(Math.max(0, Math.min(1, c)) * 255);
    this.emit = Math.round(Math.max(0, Math.min(1, d)) * 255);
    return this.color(tint);
  }

  push(m: Matrix4): this {
    this.stack.push(this.cur ?? new Matrix4());
    this.cur = this.cur ? this.cur.clone().multiply(m) : m.clone();
    this.flip = this.cur.determinant() < 0;
    return this;
  }
  /** Verschieben, um die Hochachse drehen, vergrößern. */
  at(x: number, y: number, z: number, rotY = 0, s = 1): this {
    const m = new Matrix4().makeRotationY(rotY);
    if (s !== 1) m.scale(_v.set(s, s, s));
    m.setPosition(x, y, z);
    return this.push(m);
  }
  pop(): this {
    const m = this.stack.pop()!;
    this.cur = this.stack.length ? m : null;
    this.flip = !!this.cur && this.cur.determinant() < 0;
    return this;
  }

  private grow(v: number, i: number) {
    if (this.nv + v > this.pos.length / 3) {
      const n = Math.max((this.pos.length / 3) * 2, this.nv + v);
      const g = <T extends Float32Array | Int8Array | Uint8Array>(a: T, k: number): T => {
        const b = new (a.constructor as new (n: number) => T)(n * k);
        b.set(a as never);
        return b;
      };
      this.pos = g(this.pos, 3);
      this.nrm = g(this.nrm, 4);
      this.uv = g(this.uv, 2);
      this.tint = g(this.tint, 4);
      this.mat = g(this.mat, 4);
    }
    if (this.ni + i > this.idx.length) {
      const b = new Uint32Array(Math.max(this.idx.length * 2, this.ni + i));
      b.set(this.idx);
      this.idx = b;
    }
  }

  /** Ein Punkt mit Normale, Richtung „rechts im Bild“ und Bildlage in Kacheln. */
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, tx: number, ty: number, tz: number, u: number, v: number, ao = this.ao): number {
    this.grow(1, 0);
    if (this.cur) {
      _v.set(x, y, z).applyMatrix4(this.cur);
      _m3.setFromMatrix4(this.cur);
      _n.set(nx, ny, nz).applyMatrix3(_m3).normalize();
      _t.set(tx, ty, tz).applyMatrix3(_m3).normalize();
      x = _v.x;
      y = _v.y;
      z = _v.z;
      nx = _n.x;
      ny = _n.y;
      nz = _n.z;
      tx = _t.x;
      ty = _t.y;
      tz = _t.z;
    }
    const i = this.nv++;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    const qx = Math.round(nx * 127);
    const qy = Math.round(ny * 127);
    const qz = Math.round(nz * 127);
    const l = Math.hypot(qx, qy, qz) || 1;
    this.nrm[i * 4] = qx;
    this.nrm[i * 4 + 1] = qy;
    this.nrm[i * 4 + 2] = qz;
    this.nrm[i * 4 + 3] = Math.round(tangentAngle(qx / l, qy / l, qz / l, tx, ty, tz) * 127);
    this.uv[i * 2] = u;
    this.uv[i * 2 + 1] = v;
    const a = this.aoAt ? ao * this.aoAt(x, y, z, ny) : ao;
    this.tint[i * 4] = this.cr;
    this.tint[i * 4 + 1] = this.cg;
    this.tint[i * 4 + 2] = this.cb;
    this.tint[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    this.mat[i * 4] = this.layer;
    this.mat[i * 4 + 1] = this.gloss;
    this.mat[i * 4 + 2] = this.metal;
    this.mat[i * 4 + 3] = this.emit;
    return i;
  }

  tri(a: number, b: number, c: number): this {
    this.grow(0, 3);
    const n = this.ni;
    this.idx[n] = a;
    this.idx[n + 1] = this.flip ? c : b;
    this.idx[n + 2] = this.flip ? b : c;
    this.ni += 3;
    return this;
  }

  /**
   * Viereck a-b-c-d gegen den Uhrzeigersinn (von außen gesehen, a→b ist „rechts“).
   * ao: Verdeckung je Ecke. n: weiche Normalen je Ecke statt der Flächennormalen.
   */
  quad(a: P3, b: P3, c: P3, d: P3, ao?: number | readonly number[], n?: readonly P3[]): this {
    const wz = (p: P3) => (this.cur ? this.cur.elements[2] * p[0] + this.cur.elements[6] * p[1] + this.cur.elements[10] * p[2] : p[2]);
    const za = wz(a);
    const zb = wz(b);
    const zc = wz(c);
    const zd = wz(d);
    const ext = Math.max(za, zb, zc, zd) - Math.min(za, zb, zc, zd);
    if (ext > this.span + 0.01) {
      const m = Math.ceil(ext / this.span);
      const mix = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      const o = ao === undefined ? [1, 1, 1, 1] : typeof ao === 'number' ? [ao, ao, ao, ao] : ao;
      const keep = this.span;
      this.span = Infinity;
      const along = Math.abs(zb - za) + Math.abs(zc - zd) > Math.abs(zd - za) + Math.abs(zc - zb);
      for (let i = 0; i < m; i++) {
        const t0 = i / m;
        const t1 = (i + 1) / m;
        if (along)
          this.quad(mix(a, b, t0), mix(a, b, t1), mix(d, c, t1), mix(d, c, t0), [o[0] + (o[1] - o[0]) * t0, o[0] + (o[1] - o[0]) * t1, o[3] + (o[2] - o[3]) * t1, o[3] + (o[2] - o[3]) * t0], n && [mix(n[0], n[1], t0), mix(n[0], n[1], t1), mix(n[3], n[2], t1), mix(n[3], n[2], t0)]);
        else
          this.quad(mix(a, d, t0), mix(b, c, t0), mix(b, c, t1), mix(a, d, t1), [o[0] + (o[3] - o[0]) * t0, o[1] + (o[2] - o[1]) * t0, o[1] + (o[2] - o[1]) * t1, o[0] + (o[3] - o[0]) * t1], n && [mix(n[0], n[3], t0), mix(n[1], n[2], t0), mix(n[1], n[2], t1), mix(n[0], n[3], t1)]);
      }
      this.span = keep;
      return this;
    }
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    let tz = b[2] - a[2];
    if (tx * tx + ty * ty + tz * tz < 1e-12) {
      tx = c[0] - d[0];
      ty = c[1] - d[1];
      tz = c[2] - d[2];
    }
    let l = Math.hypot(tx, ty, tz) || 1;
    tx /= l;
    ty /= l;
    tz /= l;
    // Normale aus den Diagonalen
    const ex = c[0] - a[0];
    const ey = c[1] - a[1];
    const ez = c[2] - a[2];
    const fx = d[0] - b[0];
    const fy = d[1] - b[1];
    const fz = d[2] - b[2];
    let nx = ey * fz - ez * fy;
    let ny = ez * fx - ex * fz;
    let nz = ex * fy - ey * fx;
    l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    if (this.axis) {
      const q = this.axis[0] * nx + this.axis[1] * ny + this.axis[2] * nz;
      const ax = this.axis[0] - q * nx;
      const ay = this.axis[1] - q * ny;
      const az = this.axis[2] - q * nz;
      l = Math.hypot(ax, ay, az);
      if (l > 0.2) {
        tx = ax / l;
        ty = ay / l;
        tz = az / l;
      }
    }
    // zweite Bildachse (nach oben)
    const bx = ny * tz - nz * ty;
    const by = nz * tx - nx * tz;
    const bz = nx * ty - ny * tx;
    const k = 1 / this.tile;
    const pts = [a, b, c, d];
    // ganze Kacheln abziehen, damit die Werte klein bleiben
    let u0 = Infinity;
    let v0 = Infinity;
    const us = [0, 0, 0, 0];
    const vs = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const p = pts[i];
      let u = (p[0] * tx + p[1] * ty + p[2] * tz) * k;
      let v = -(p[0] * bx + p[1] * by + p[2] * bz) * k;
      if (this.turn) [u, v] = [v, u];
      us[i] = u;
      vs[i] = v;
      if (u < u0) u0 = u;
      if (v < v0) v0 = v;
    }
    u0 = Math.floor(u0);
    v0 = Math.floor(v0);
    // gedreht: „rechts im Bild“ ist jetzt die (umgekehrte) zweite Achse
    const rx = this.turn ? -bx : tx;
    const ry = this.turn ? -by : ty;
    const rz = this.turn ? -bz : tz;
    const at = (i: number) => {
      const p = pts[i];
      const m = n ? n[i] : null;
      return this.vert(p[0], p[1], p[2], m ? m[0] : nx, m ? m[1] : ny, m ? m[2] : nz, rx, ry, rz, us[i] - u0, vs[i] - v0, this.ao * (ao === undefined ? 1 : typeof ao === 'number' ? ao : ao[i]));
    };
    const i0 = at(0);
    const i1 = at(1);
    const i2 = at(2);
    const i3 = at(3);
    this.tri(i0, i1, i2);
    return this.tri(i0, i2, i3);
  }

  /** Dreieck a-b-c gegen den Uhrzeigersinn. */
  tri3(a: P3, b: P3, c: P3, ao?: readonly number[]): this {
    const n0 = this.ni;
    this.quad(a, b, c, a, ao ? [ao[0], ao[1], ao[2], ao[0]] : undefined);
    this.ni = n0 + 3;
    return this;
  }

  /**
   * Quader. skip: Seiten weglassen – l r (x), b t (unten/oben), k f (hinten −z / vorn +z).
   * ao: Verdeckung an der Unterkante.
   */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = '', ao = 1): this {
    const s = (c: string) => !skip.includes(c);
    const side = [ao, ao, 1, 1];
    if (s('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side);
    if (s('k')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side);
    if (s('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side);
    if (s('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side);
    if (s('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (s('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ao * 0.7);
    return this;
  }

  /** Quader aus Mitte und Größe, y0 = Unterkante. */
  block(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, skip = '', ao = 1): this {
    return this.box(cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + sy, cz + sz / 2, skip, ao);
  }

  /** Quader mit gefasten Kanten – die Fase fängt das Licht und lässt Bauteile echt wirken. */
  bevel(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, skip = '', ao = 1): this {
    if (this.far) return this.box(x0, y0, z0, x1, y1, z1, skip, ao);
    const s = (c: string) => !skip.includes(c);
    // Dünne Teile vertragen nur eine kleine Fase, sonst stülpen sich ihre Schmalseiten um
    const room = (d: number, c: string) => (s(c[0]) && s(c[1]) ? d / 2 : d);
    r = Math.min(r, room(x1 - x0, 'lr'), room(y1 - y0, 'bt'), room(z1 - z0, 'kf'));
    // Wo eine Seite wegfällt, stößt ein anderes Bauteil an: Dort laufen die übrigen Flächen ohne Fase bis zum Rand
    const a = [s('l') ? x0 + r : x0, s('b') ? y0 + r : y0, s('k') ? z0 + r : z0];
    const b = [s('r') ? x1 - r : x1, s('t') ? y1 - r : y1, s('f') ? z1 - r : z1];
    const noB = !s('b');
    const yb = a[1];
    const side = [ao, ao, 1, 1];
    // Hauptflächen
    if (s('f')) this.quad([a[0], yb, z1], [b[0], yb, z1], [b[0], b[1], z1], [a[0], b[1], z1], side);
    if (s('k')) this.quad([b[0], yb, z0], [a[0], yb, z0], [a[0], b[1], z0], [b[0], b[1], z0], side);
    if (s('r')) this.quad([x1, yb, b[2]], [x1, yb, a[2]], [x1, b[1], a[2]], [x1, b[1], b[2]], side);
    if (s('l')) this.quad([x0, yb, a[2]], [x0, yb, b[2]], [x0, b[1], b[2]], [x0, b[1], a[2]], side);
    if (s('t')) this.quad([a[0], y1, b[2]], [b[0], y1, b[2]], [b[0], y1, a[2]], [a[0], y1, a[2]]);
    if (!noB) this.quad([a[0], y0, a[2]], [b[0], y0, a[2]], [b[0], y0, b[2]], [a[0], y0, b[2]], ao * 0.7);
    const X: P3 = [1, 0, 0];
    const mX: P3 = [-1, 0, 0];
    const Y: P3 = [0, 1, 0];
    const mY: P3 = [0, -1, 0];
    const Z: P3 = [0, 0, 1];
    const mZ: P3 = [0, 0, -1];
    // Fasen mit den Normalen der Nachbarflächen: wirken gerundet
    if (s('t')) {
      if (s('f')) this.quad([a[0], b[1], z1], [b[0], b[1], z1], [b[0], y1, b[2]], [a[0], y1, b[2]], undefined, [Z, Z, Y, Y]);
      if (s('k')) this.quad([b[0], b[1], z0], [a[0], b[1], z0], [a[0], y1, a[2]], [b[0], y1, a[2]], undefined, [mZ, mZ, Y, Y]);
      if (s('r')) this.quad([x1, b[1], b[2]], [x1, b[1], a[2]], [b[0], y1, a[2]], [b[0], y1, b[2]], undefined, [X, X, Y, Y]);
      if (s('l')) this.quad([x0, b[1], a[2]], [x0, b[1], b[2]], [a[0], y1, b[2]], [a[0], y1, a[2]], undefined, [mX, mX, Y, Y]);
    }
    if (!noB) {
      if (s('f')) this.quad([a[0], y0, b[2]], [b[0], y0, b[2]], [b[0], a[1], z1], [a[0], a[1], z1], ao, [mY, mY, Z, Z]);
      if (s('k')) this.quad([b[0], y0, a[2]], [a[0], y0, a[2]], [a[0], a[1], z0], [b[0], a[1], z0], ao, [mY, mY, mZ, mZ]);
      if (s('r')) this.quad([b[0], y0, b[2]], [b[0], y0, a[2]], [x1, a[1], a[2]], [x1, a[1], b[2]], ao, [mY, mY, X, X]);
      if (s('l')) this.quad([a[0], y0, a[2]], [a[0], y0, b[2]], [x0, a[1], b[2]], [x0, a[1], a[2]], ao, [mY, mY, mX, mX]);
    }
    const post = (px: number, pz: number, qx: number, qz: number, n1: P3, n2: P3) => this.quad([px, yb, pz], [qx, yb, qz], [qx, b[1], qz], [px, b[1], pz], side, [n1, n2, n2, n1]);
    if (s('f') && s('r')) post(b[0], z1, x1, b[2], Z, X);
    if (s('r') && s('k')) post(x1, a[2], b[0], z0, X, mZ);
    if (s('k') && s('l')) post(a[0], z0, x0, a[2], mZ, mX);
    if (s('l') && s('f')) post(x0, b[2], a[0], z1, mX, Z);
    // Ecken
    if (s('t')) {
      if (s('f') && s('r')) this.corner([b[0], b[1], z1], [x1, b[1], b[2]], [b[0], y1, b[2]], Z, X, Y);
      if (s('r') && s('k')) this.corner([x1, b[1], a[2]], [b[0], b[1], z0], [b[0], y1, a[2]], X, mZ, Y);
      if (s('k') && s('l')) this.corner([a[0], b[1], z0], [x0, b[1], a[2]], [a[0], y1, a[2]], mZ, mX, Y);
      if (s('l') && s('f')) this.corner([x0, b[1], b[2]], [a[0], b[1], z1], [a[0], y1, b[2]], mX, Z, Y);
    }
    return this;
  }
  private corner(a: P3, b: P3, c: P3, na: P3, nb: P3, nc: P3) {
    const n0 = this.ni;
    this.quad(a, b, c, a, undefined, [na, nb, nc, na]);
    this.ni = n0 + 3;
  }

  /**
   * Drehkörper um die y-Achse. profile: [Radius, y, harte Kante?] von unten nach oben.
   * Knicke werden automatisch hart, wenn sie schärfer als etwa 40° sind.
   */
  lathe(cx: number, cy: number, cz: number, profile: readonly (readonly [number, number])[], seg = 12, opts: { smooth?: number; a0?: number; a1?: number; aoLow?: number } = {}): this {
    const a0 = opts.a0 ?? 0;
    const a1 = opts.a1 ?? Math.PI * 2;
    if (this.far) {
      // so viele Ecken, dass der Umriss höchstens 3,5 cm vom Kreis abweicht – und im Mittel gleich breit bleibt
      const R = Math.max(...profile.map((q) => q[0]));
      const part = (a1 - a0) / (Math.PI * 2);
      seg = Math.min(seg, Math.max(5, Math.ceil((part * Math.PI) / Math.acos(1 - Math.min(0.9, 0.035 / R)))));
      const e = (part * Math.PI) / seg;
      const f = e / Math.sin(e);
      profile = profile.map((q) => [q[0] * f, q[1]] as const);
    }
    const lim = Math.cos(((opts.smooth ?? 42) * Math.PI) / 180);
    const m = profile.length;
    // Normale je Teilstück im Schnitt (r, y)
    const sn: [number, number][] = [];
    for (let i = 0; i < m - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0];
      const dy = profile[i + 1][1] - profile[i][1];
      const l = Math.hypot(dr, dy) || 1;
      sn.push([dy / l, -dr / l]);
    }
    const joint = (i: number, j: number): [number, number] => {
      // Normale des Teilstücks i am Punkt j (geglättet mit dem Nachbarn, wenn der Knick flach ist)
      const o = j === i ? i - 1 : i + 1;
      if (o < 0 || o >= m - 1) return sn[i];
      const d = sn[i][0] * sn[o][0] + sn[i][1] * sn[o][1];
      if (d < lim) return sn[i];
      const x = sn[i][0] + sn[o][0];
      const y = sn[i][1] + sn[o][1];
      const l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    };
    const k = 1 / this.tile;
    let len = 0;
    for (let i = 0; i < m - 1; i++) {
      const [r0, y0] = profile[i];
      const [r1, y1] = profile[i + 1];
      const seglen = Math.hypot(r1 - r0, y1 - y0);
      if (seglen < 1e-6) continue;
      const n0 = joint(i, i);
      const n1 = joint(i, i + 1);
      const rm = Math.max(r0, r1);
      const wrap = Math.max(1, Math.round((rm * (a1 - a0)) * k));
      const base = this.nv;
      for (let s = 0; s <= seg; s++) {
        const a = a0 + ((a1 - a0) * s) / seg;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // a wächst gegen den Uhrzeigersinn von oben gesehen → „rechts“ von außen
        const u = (s / seg) * wrap;
        const ao0 = i === 0 && opts.aoLow !== undefined ? opts.aoLow : 1;
        if (this.turn) {
          this.vert(cx + ca * r0, cy + y0, cz - sa * r0, ca * n0[0], n0[1], -sa * n0[0], 0, -1, 0, -len * k, u, this.ao * ao0);
          this.vert(cx + ca * r1, cy + y1, cz - sa * r1, ca * n1[0], n1[1], -sa * n1[0], 0, -1, 0, -(len + seglen) * k, u, this.ao);
        } else {
          this.vert(cx + ca * r0, cy + y0, cz - sa * r0, ca * n0[0], n0[1], -sa * n0[0], -sa, 0, -ca, u, -len * k, this.ao * ao0);
          this.vert(cx + ca * r1, cy + y1, cz - sa * r1, ca * n1[0], n1[1], -sa * n1[0], -sa, 0, -ca, u, -(len + seglen) * k, this.ao);
        }
      }
      for (let s = 0; s < seg; s++) {
        const p = base + s * 2;
        if (r0 > 1e-6) this.tri(p, p + 2, p + 3);
        if (r1 > 1e-6) this.tri(p, p + 3, p + 1);
      }
      len += seglen;
    }
    return this;
  }

  /** Rundstab von a nach b. */
  rod(a: P3, b: P3, r: number, seg = 6, r1 = r): this {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    // in der Ferne genügt ein Stück, solange der Stab nicht weit an der gekrümmten Strecke entlangläuft
    if (this.far && Math.hypot(dx, dz) < 4) return this.tube([a, b], r, seg, r1);
    return this.tube([a, [a[0] + dx * 0.5, a[1] + dy * 0.5, a[2] + dz * 0.5], b], r, seg, r1);
  }

  /** Rohr entlang eines Wegs. */
  tube(path: readonly P3[], r: number, seg = 6, rEnd = r, caps = false): this {
    if (this.far) {
      // weniger Ecken, dafür etwas dicker: im Bild gleich breit wie das runde Rohr
      seg = Math.min(seg, r > 0.1 ? 6 : r > 0.045 ? 4 : 3);
      const f = Math.PI / seg / Math.sin(Math.PI / seg);
      r *= f;
      rEnd *= f;
    }
    const m = path.length;
    const dir = new Vector3();
    const n = new Vector3();
    const b = new Vector3();
    const prev = new Vector3();
    let len = 0;
    const base = this.nv;
    const k = 1 / this.tile;
    for (let i = 0; i < m; i++) {
      const p = path[i];
      const q0 = path[Math.max(0, i - 1)];
      const q1 = path[Math.min(m - 1, i + 1)];
      dir.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).normalize();
      if (i === 0) {
        n.set(0, 1, 0);
        if (Math.abs(dir.y) > 0.9) n.set(0, 0, 1);
      } else {
        n.copy(prev);
        len += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
      }
      n.addScaledVector(dir, -n.dot(dir)).normalize();
      prev.copy(n);
      b.crossVectors(dir, n);
      const rr = r + (rEnd - r) * (i / (m - 1));
      const wrap = Math.max(1, Math.round(2 * Math.PI * r * k));
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const nx = n.x * ca + b.x * sa;
        const ny = n.y * ca + b.y * sa;
        const nz = n.z * ca + b.z * sa;
        // Schliff läuft längs: Bild-u entlang des Rohrs
        this.vert(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz, dir.x, dir.y, dir.z, len * k, (s / seg) * wrap, this.ao);
      }
    }
    for (let i = 0; i < m - 1; i++)
      for (let s = 0; s < seg; s++) {
        const p = base + i * (seg + 1) + s;
        const q = p + seg + 1;
        this.tri(p, p + 1, q + 1);
        this.tri(p, q + 1, q);
      }
    if (caps) {
      this.fan(path[0], path[1], r, seg);
      this.fan(path[m - 1], path[m - 2], rEnd, seg);
    }
    return this;
  }
  private fan(c: P3, inner: P3, r: number, seg: number) {
    const d = new Vector3(c[0] - inner[0], c[1] - inner[1], c[2] - inner[2]).normalize();
    const n = new Vector3(0, 1, 0);
    if (Math.abs(d.y) > 0.9) n.set(0, 0, 1);
    n.addScaledVector(d, -n.dot(d)).normalize();
    const b = new Vector3().crossVectors(d, n);
    const mid = this.vert(c[0], c[1], c[2], d.x, d.y, d.z, n.x, n.y, n.z, 0.5, 0.5);
    const first = this.nv;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const x = n.x * Math.cos(a) + b.x * Math.sin(a);
      const y = n.y * Math.cos(a) + b.y * Math.sin(a);
      const z = n.z * Math.cos(a) + b.z * Math.sin(a);
      this.vert(c[0] + x * r, c[1] + y * r, c[2] + z * r, d.x, d.y, d.z, n.x, n.y, n.z, 0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4);
    }
    for (let s = 0; s < seg; s++) this.tri(mid, first + s, first + s + 1);
  }

  /**
   * Profil (x, y) entlang z ausziehen, von z0 (hinten, kleiner) nach z1 (vorn). Das Profil läuft gegen den
   * Uhrzeigersinn, von vorn (+z) gesehen. smooth: Knickwinkel in Grad, bis zu dem gerundet wird.
   */
  extrude(profile: readonly P2[], z0: number, z1: number, opts: { closed?: boolean; smooth?: number; caps?: boolean; ao?: readonly number[] } = {}): this {
    const m = profile.length;
    const closed = opts.closed ?? false;
    const cnt = closed ? m : m - 1;
    const lim = Math.cos(((opts.smooth ?? 0) * Math.PI) / 180);
    const ns: P2[] = [];
    for (let i = 0; i < cnt; i++) {
      const a = profile[i];
      const b = profile[(i + 1) % m];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      ns.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]);
    }
    const nrm = (i: number, o: number): P3 => {
      if (o < 0 || o >= cnt) {
        if (!closed) return [ns[i][0], ns[i][1], 0];
        o = (o + cnt) % cnt;
      }
      const d = ns[i][0] * ns[o][0] + ns[i][1] * ns[o][1];
      if (d < lim) return [ns[i][0], ns[i][1], 0];
      const x = ns[i][0] + ns[o][0];
      const y = ns[i][1] + ns[o][1];
      const l = Math.hypot(x, y) || 1;
      return [x / l, y / l, 0];
    };
    for (let i = 0; i < cnt; i++) {
      const a = profile[i];
      const j = (i + 1) % m;
      const b = profile[j];
      const n0 = nrm(i, i - 1);
      const n1 = nrm(i, i + 1);
      const ao = opts.ao ? [opts.ao[i], opts.ao[i], opts.ao[j], opts.ao[j]] : undefined;
      // von außen gesehen: a unten, b oben → rechts ist −z oder +z je nach Seite
      this.quad([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], ao, [n0, n0, n1, n1]);
    }
    if (opts.caps && closed) {
      this.poly(profile.map((p) => [p[0], p[1], z1] as P3));
      this.poly(profile.map((p) => [p[0], p[1], z0] as P3).reverse());
    }
    return this;
  }

  /**
   * Leiste längs x (von x0 nach x1). profile: [vor, hoch] von unten nach oben, „vor“ = +z. Für Gesimse, Sockel, Rahmen.
   */
  strip(x0: number, x1: number, profile: readonly P2[], opts: { smooth?: number; caps?: boolean; ao?: readonly number[] } = {}): this {
    const m = profile.length;
    const lim = Math.cos(((opts.smooth ?? 0) * Math.PI) / 180);
    const ns: P2[] = [];
    for (let i = 0; i < m - 1; i++) {
      const dz = profile[i + 1][0] - profile[i][0];
      const dy = profile[i + 1][1] - profile[i][1];
      const l = Math.hypot(dz, dy) || 1;
      ns.push([dy / l, -dz / l]);
    }
    const nrm = (i: number, o: number): P3 => {
      const a = ns[i];
      const b = ns[o];
      if (!b || a[0] * b[0] + a[1] * b[1] < lim) return [0, a[1], a[0]];
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [0, (a[1] + b[1]) / l, (a[0] + b[0]) / l];
    };
    for (let i = 0; i < m - 1; i++) {
      const [z0, y0] = profile[i];
      const [z1, y1] = profile[i + 1];
      const n0 = nrm(i, i - 1);
      const n1 = nrm(i, i + 1);
      const ao = opts.ao ? [opts.ao[i], opts.ao[i], opts.ao[i + 1], opts.ao[i + 1]] : undefined;
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], ao, opts.smooth ? [n0, n0, n1, n1] : undefined);
    }
    if (opts.caps) {
      // Fächer vom letzten Punkt aus (oben an der Wand): Von dort ist auch ein geschwungenes Profil ganz zu überblicken
      const face = (x: number) => [profile[m - 1], ...profile.slice(0, m - 1)].map((p) => [x, p[1], p[0]] as P3);
      this.poly(face(x0));
      const [top, ...rest] = face(x1);
      this.poly([top, ...rest.reverse()]);
    }
    return this;
  }

  /** Konvexes Vieleck gegen den Uhrzeigersinn. */
  poly(pts: readonly P3[], ao = 1): this {
    for (let i = 1; i < pts.length - 1; i += 2) {
      if (i + 2 < pts.length) this.quad(pts[0], pts[i], pts[i + 1], pts[i + 2], ao);
      else this.tri3(pts[0], pts[i], pts[i + 1], [ao, ao, ao]);
    }
    return this;
  }

  /** Unterteilte Fläche: f(u, v) liefert Punkt; Normalen werden geglättet. */
  grid(nu: number, nv: number, f: (u: number, v: number) => P3, ao?: (u: number, v: number) => number): this {
    const pts: P3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(f(i / nu, j / nv));
    const g = (i: number, j: number) => pts[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    const base = this.nv;
    const k = 1 / this.tile;
    // Bogenlängen für die Bildlage
    const ul = new Float32Array((nu + 1) * (nv + 1));
    const vl = new Float32Array((nu + 1) * (nv + 1));
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const q = j * (nu + 1) + i;
        const p = g(i, j);
        if (i > 0) {
          const o = g(i - 1, j);
          ul[q] = ul[q - 1] + Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
        }
        if (j > 0) {
          const o = g(i, j - 1);
          vl[q] = vl[q - nu - 1] + Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
        }
      }
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        let a = g(i - 1, j);
        let b = g(i + 1, j);
        // Läuft eine Reihe in einem Punkt zusammen (Pol, Spitze), gibt die Nachbarreihe die Richtung vor – sonst
        // bliebe die Normale leer und die Stelle schwarz
        if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1e-5) {
          const row = j > 0 ? j - 1 : j + 1;
          a = g(i - 1, row);
          b = g(i + 1, row);
        }
        const c = g(i, j - 1);
        const d = g(i, j + 1);
        const tx = b[0] - a[0];
        const ty = b[1] - a[1];
        const tz = b[2] - a[2];
        const sx = d[0] - c[0];
        const sy = d[1] - c[1];
        const sz = d[2] - c[2];
        const nx = ty * sz - tz * sy;
        const ny = tz * sx - tx * sz;
        const nz = tx * sy - ty * sx;
        const l = Math.hypot(nx, ny, nz) || 1;
        const lt = Math.hypot(tx, ty, tz) || 1;
        const p = g(i, j);
        const q = j * (nu + 1) + i;
        const u = ul[q] * k;
        const v = -vl[q] * k;
        this.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, tx / lt, ty / lt, tz / lt, this.turn ? v : u, this.turn ? u : v, this.ao * (ao ? ao(i / nu, j / nv) : 1));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const p = base + j * (nu + 1) + i;
        this.tri(p, p + 1, p + nu + 2);
        this.tri(p, p + nu + 2, p + nu + 1);
      }
    return this;
  }

  /** Ein anderes Netz einsetzen (Vorlage aus demselben Baukasten). */
  add(o: Geo): this {
    this.grow(o.nv, o.ni);
    const base = this.nv;
    for (let i = 0; i < o.nv; i++) {
      const n0 = o.nrm[i * 4] / 127;
      const n1 = o.nrm[i * 4 + 1] / 127;
      const n2 = o.nrm[i * 4 + 2] / 127;
      const l = Math.hypot(n0, n1, n2) || 1;
      const nx = n0 / l;
      const ny = n1 / l;
      const nz = n2 / l;
      // Tangente aus dem Winkel zurückrechnen
      const a = (o.nrm[i * 4 + 3] / 127) * Math.PI;
      const s = nz >= 0 ? 1 : -1;
      const k = -1 / (s + nz);
      const b = nx * ny * k;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const tx = (1 + s * nx * nx * k) * ca + b * sa;
      const ty = s * b * ca + (s + ny * ny * k) * sa;
      const tz = -s * nx * ca - ny * sa;
      this.vert(o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2], nx, ny, nz, tx, ty, tz, o.uv[i * 2], o.uv[i * 2 + 1], this.ao * (o.tint[i * 4 + 3] / 255));
      const j = this.nv - 1;
      this.tint[j * 4] = o.tint[i * 4];
      this.tint[j * 4 + 1] = o.tint[i * 4 + 1];
      this.tint[j * 4 + 2] = o.tint[i * 4 + 2];
      for (let q = 0; q < 4; q++) this.mat[j * 4 + q] = o.mat[i * 4 + q];
    }
    for (let i = 0; i < o.ni; i += 3) this.tri(base + o.idx[i], base + o.idx[i + 1], base + o.idx[i + 2]);
    return this;
  }

  get triangles() {
    return this.ni / 3;
  }

  /**
   * Fertiges Netz als reine Zahlenfelder (lassen sich ohne Kopie zwischen Worker und Seite übergeben).
   * range > 0: Lage in 16 Bit, ± range Meter; range < 0: den Bereich passend zum Netz wählen; 0: ungepackt.
   */
  pack(range = 0): Packed {
    const n = this.nv;
    if (range < 0) {
      let m = 0;
      for (let i = 0; i < n * 3; i++) m = Math.max(m, Math.abs(this.pos[i]));
      range = 1;
      while (range < m) range *= 2;
    }
    let pos: Float32Array | Int16Array;
    if (range > 0) {
      const q = new Int16Array(n * 4);
      const k = 32767 / range;
      for (let i = 0; i < n; i++) {
        q[i * 4] = Math.max(-32767, Math.min(32767, Math.round(this.pos[i * 3] * k)));
        q[i * 4 + 1] = Math.max(-32767, Math.min(32767, Math.round(this.pos[i * 3 + 1] * k)));
        q[i * 4 + 2] = Math.max(-32767, Math.min(32767, Math.round(this.pos[i * 3 + 2] * k)));
      }
      pos = q;
    } else pos = this.pos.slice(0, n * 3);
    const uv = new Int16Array(n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = Math.max(-32767, Math.min(32767, Math.round((this.uv[i] / 32) * 32767)));
    return {
      range,
      pos,
      nrm: this.nrm.slice(0, n * 4),
      uv,
      tint: this.tint.slice(0, n * 4),
      mat: this.mat.slice(0, n * 4),
      idx: n < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni),
    };
  }

  /** Netz für three.js. range > 0: Koordinaten als 16-Bit-Zahlen (±range Meter), das Netz muss dann um range vergrößert werden. */
  build(range = 0): BufferGeometry {
    return unpack(this.pack(range));
  }
}

export interface Packed {
  range: number;
  pos: Float32Array | Int16Array;
  nrm: Int8Array;
  uv: Int16Array;
  tint: Uint8Array;
  mat: Uint8Array;
  idx: Uint16Array | Uint32Array;
}

export function unpack(p: Packed): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p.pos, p.range > 0 ? 4 : 3, p.range > 0));
  g.setAttribute('aNrm', new BufferAttribute(p.nrm, 4, true));
  g.setAttribute('aUv', new BufferAttribute(p.uv, 2, true));
  g.setAttribute('aTint', new BufferAttribute(p.tint, 4, true));
  g.setAttribute('aMat', new BufferAttribute(p.mat, 4, true));
  g.setIndex(new BufferAttribute(p.idx, 1));
  if (p.range > 0) g.userData.scale = p.range;
  return g;
}

export const mat4 = {
  move: (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z),
  rotX: (a: number) => new Matrix4().makeRotationX(a),
  rotY: (a: number) => new Matrix4().makeRotationY(a),
  rotZ: (a: number) => new Matrix4().makeRotationZ(a),
  scale: (x: number, y = x, z = x) => new Matrix4().makeScale(x, y, z),
};
