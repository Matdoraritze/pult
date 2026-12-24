// Werkzeugkasten für Weltabschnitte: feste Bauteile, Glas, Laub und Schilder werden getrennt gesammelt, aber
// gemeinsam verschoben und gedreht. Zwei Fassungen je Abschnitt: nah (alle Details) und fern.
import { Matrix4, Vector3 } from 'three';
import { makeRng, range, type Rng } from '../../util';
import { GLASS, LEAF, type LayerName, type Sash } from '../atlas';
import { Geo, type Look, type P3 } from '../mesh';
import { signRect, type SignName } from './signs';

const UP = new Vector3(0, 1, 0);
const FACADE_LEFT = new Matrix4().makeBasis(new Vector3(0, 0, -1), UP, new Vector3(1, 0, 0));
const FACADE_RIGHT = new Matrix4().makeBasis(new Vector3(0, 0, 1), UP, new Vector3(-1, 0, 0));

/** Raum hinter Glas: linke untere Ecke, Breite, Höhe, Zufallszahl für die Einrichtung. */
export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  seed: number;
}

export class Kit {
  readonly g: Geo;
  readonly glass: Geo;
  /** durchsichtiges Glas (Dächer, Geländer, Wartehäuschen) */
  readonly clear: Geo;
  readonly water: Geo;
  readonly leaf: Geo;
  readonly sign: Geo;
  /** dieselben Schilder für gespiegelte Abschnitte (Schrift bleibt lesbar) */
  readonly signMirrored: Geo;
  rng: Rng;
  /** Stehen die Seitenwände des nächsten Hauses frei? [x = 0, x = Breite] – dann sind sie ausgearbeitet. */
  open: readonly [boolean, boolean] = [true, true];
  /** zweites Laubbild neben lindeA – im Dschungelbild liegen dort die Riesenblätter, Kronen nehmen dann nur das erste */
  second: 'lindeA' | 'lindeB' = 'lindeB';
  /** zweite Reihe: Häuser, die man nie aus der Nähe sieht – in beiden Fassungen des Abschnitts gleich schlicht */
  plain = false;

  constructor(
    seed: number,
    public far: boolean,
  ) {
    this.rng = makeRng(seed);
    this.g = new Geo(far ? 8192 : 32768);
    this.glass = new Geo(1024);
    this.clear = new Geo(64);
    this.water = new Geo(64);
    this.leaf = new Geo(far ? 1024 : 8192);
    this.sign = new Geo(256);
    this.signMirrored = new Geo(256);
    for (const x of this.all) x.far = far;
  }

  private get all() {
    return [this.g, this.glass, this.clear, this.water, this.leaf, this.sign, this.signMirrored];
  }

  /**
   * Ein Bauteil mit eigenen Zufallszahlen bauen. Die genaue Fassung eines Abschnitts braucht mehr davon als die einfache;
   * ohne Trennung stünde alles, was danach gebaut wird, in den beiden Fassungen verschieden da und spränge beim Wechsel
   * um: andere Farben, andere Größen, andere Vorhänge.
   */
  own<T>(fn: () => T): T {
    const was = this.rng;
    this.rng = makeRng(Math.floor(was() * 4294967296));
    const out = fn();
    this.rng = was;
    return out;
  }

  /** Etwas schlicht bauen (Häuser in der zweiten Reihe). */
  simple(fn: () => void) {
    const was = this.far;
    this.far = this.plain = true;
    for (const x of this.all) x.far = true;
    this.own(fn);
    this.far = was;
    this.plain = false;
    for (const x of this.all) x.far = was;
  }

  push(m: Matrix4): this {
    for (const x of this.all) x.push(m);
    return this;
  }
  at(x: number, y: number, z: number, rotY = 0, s = 1): this {
    for (const g of this.all) g.at(x, y, z, rotY, s);
    return this;
  }
  pop(): this {
    for (const x of this.all) x.pop();
    return this;
  }

  /**
   * In eine Hausfront wechseln: x läuft (von der Straße gesehen) nach rechts, y nach oben, z zur Straße.
   * side −1 = links, +1 = rechts; edge = Abstand der Front von der Mitte; t0–t1 = Strecke im Abschnitt.
   */
  facade(side: number, edge: number, t0: number, t1: number, y = 0): this {
    const m = (side < 0 ? FACADE_LEFT : FACADE_RIGHT).clone();
    m.setPosition(side * edge, y, side < 0 ? -t0 : -t1);
    return this.push(m);
  }

  r(a: number, b: number) {
    return range(this.rng, a, b);
  }
  chance(p: number) {
    return this.rng() < p;
  }
  pick<T>(a: readonly T[]): T {
    return a[Math.floor(this.rng() * a.length) % a.length];
  }

  use(layer: LayerName, look?: Look): Geo {
    return this.g.use(layer, look);
  }

  /**
   * Fensterscheibe (Unterkante links bei x, y; Ebene z), Blick nach +z. tint = Farbe der Vorhänge.
   * sash: Rahmen und Sprossen, die der Shader zeichnet (einfache Fassung).
   * room: gemeinsamer Raum für mehrere Scheiben (Ladenfront) – sonst hat jede Scheibe ihr eigenes Zimmer.
   */
  pane(x: number, y: number, z: number, w: number, h: number, kind: keyof typeof GLASS, tint = 0xf2ece0, ao = 1, sash: Sash = 0, room?: Room): this {
    const g = kind === 'glas' ? this.clear : this.glass;
    const R = room ?? { x, y, w, h, seed: this.rng() };
    g.raw(GLASS[kind] + 8 * sash, R.seed, R.w / 8, R.h / 8, tint);
    const u0 = x - R.x;
    const v0 = y - R.y;
    const a = g.vert(x, y, z, 0, 0, 1, 1, 0, 0, u0, -v0, ao);
    const b = g.vert(x + w, y, z, 0, 0, 1, 1, 0, 0, u0 + w, -v0, ao);
    const c = g.vert(x + w, y + h, z, 0, 0, 1, 1, 0, 0, u0 + w, -v0 - h, ao);
    const d = g.vert(x, y + h, z, 0, 0, 1, 1, 0, 0, u0, -v0 - h, ao);
    g.tri(a, b, c).tri(a, c, d);
    return this;
  }

  /** Durchsichtiges Viereck a-b-c-d (gegen den Uhrzeigersinn), von beiden Seiten sichtbar. */
  sheet(a: P3, b: P3, c: P3, d: P3, tint = 0xcfe0e0): this {
    this.clear.raw(5, 0.5, 0, 0, tint).quad(a, b, c, d);
    return this;
  }

  /**
   * Flamme oder Gischt: zwei gekreuzte Flächen (Unterkante bei y, Breite w, Höhe h), deren Bild der Shader bewegt.
   * tint färbt die Gischt; das Feuer bringt seine Farben mit.
   */
  puff(kind: 'flamme' | 'gischt', x: number, y: number, z: number, w: number, h: number, tint = 0xffffff): this {
    const g = this.clear;
    g.raw(kind === 'flamme' ? 9 : 10, this.rng(), 0, 0, tint);
    for (const [ax, az] of kind === 'flamme' ? ([[1, 0], [0, 1]] as const) : ([[1, 0]] as const)) {
      const p = (s: number, t: number) => g.vert(x + ax * s * w * 0.5, y + t * h, z + az * s * w * 0.5, az, 0, ax, ax, 0, -az, s, t, 1);
      const a = p(-1, 0);
      const b = p(1, 0);
      const c = p(1, 1);
      const d = p(-1, 1);
      g.tri(a, b, c).tri(a, c, d);
    }
    return this;
  }

  /** Schild oder Aushang aus dem Bildbogen, Unterkante links bei x, y. glow = Leuchten 0–1. */
  board(name: SignName, x: number, y: number, z: number, w: number, h = w / signRect(name).aspect, glow = 0.4, tint = 0xffffff, back = false): this {
    const { u0, v0, u1, v1 } = signRect(name);
    const n: P3 = [0, 0, back ? -1 : 1];
    for (const [g, l, r] of [
      [this.sign, u0, u1],
      [this.signMirrored, u1, u0],
    ] as const) {
      g.raw(0, 0.3, 0, glow, tint);
      const [ul, ur] = back ? [r, l] : [l, r];
      const a = g.vert(x, y, z, ...n, 1, 0, 0, ul, v1);
      const b = g.vert(x + w, y, z, ...n, 1, 0, 0, ur, v1);
      const c = g.vert(x + w, y + h, z, ...n, 1, 0, 0, ur, v0);
      const d = g.vert(x, y + h, z, ...n, 1, 0, 0, ul, v0);
      if (back) g.tri(a, c, b).tri(a, d, c);
      else g.tri(a, b, c).tri(a, c, d);
    }
    return this;
  }

  /** Schild, das sich um eine Säule legt (Achse im Ursprung, Mitte bei +z): Halbmesser r, Breite w entlang des Bogens. */
  bow(name: SignName, r: number, w: number, h: number, glow = 0): this {
    const { u0, v0, u1, v1 } = signRect(name);
    const n = 4;
    for (const [g, l, m] of [
      [this.sign, u0, u1],
      [this.signMirrored, u1, u0],
    ] as const) {
      g.raw(0, 0.3, 0, glow);
      const at = (i: number, up: boolean) => {
        const a = (i / n - 0.5) * (w / r);
        const [x, z] = [Math.sin(a), Math.cos(a)];
        return g.vert(x * r, up ? h : 0, z * r, x, 0, z, z, 0, -x, l + ((m - l) * i) / n, up ? v0 : v1);
      };
      for (let i = 0; i < n; i++) {
        const a = at(i, false);
        const b = at(i + 1, false);
        const c = at(i + 1, true);
        const d = at(i, true);
        g.tri(a, b, c).tri(a, c, d);
      }
    }
    return this;
  }

  /** Blattkarte: Mitte, halbe Achsen a (rechts) und b (oben), Normale für das Licht. */
  card(part: keyof typeof LEAF, c: P3, a: P3, b: P3, n: P3, tint: number, ao: number | readonly number[] = 1, sway = 0.3, through = 1): this {
    const g = this.leaf;
    const [u0, v0, u1, v1] = LEAF[part];
    g.raw(0, sway, through, this.rng(), tint);
    const o = typeof ao === 'number' ? [ao, ao, ao, ao] : ao;
    const e = 0.006;
    const p = (s: number, t: number, u: number, v: number, q: number) =>
      g.vert(c[0] + a[0] * s + b[0] * t, c[1] + a[1] * s + b[1] * t, c[2] + a[2] * s + b[2] * t, n[0], n[1], n[2], 1, 0, 0, u, v, q);
    const i0 = p(-1, -1, u0 + e, v1 - e, o[0]);
    const i1 = p(1, -1, u1 - e, v1 - e, o[1]);
    const i2 = p(1, 1, u1 - e, v0 + e, o[2]);
    const i3 = p(-1, 1, u0 + e, v0 + e, o[3]);
    g.tri(i0, i1, i2).tri(i0, i2, i3);
    return this;
  }

  get triangles() {
    return this.g.triangles + this.glass.triangles + this.clear.triangles + this.water.triangles + this.leaf.triangles + this.sign.triangles;
  }
}

/** Bauteil mit eigenen Zufallszahlen (siehe Kit.own). Was beide Fassungen gleich brauchen, wird darin zuerst gezogen. */
export const part =
  <A extends unknown[], R>(fn: (k: Kit, ...args: A) => R) =>
  (k: Kit, ...args: A): R =>
    k.own(() => fn(k, ...args));
