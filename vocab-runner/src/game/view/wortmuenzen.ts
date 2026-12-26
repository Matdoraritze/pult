// Wort-Tore: Nach einer richtigen Antwort zerfällt die Tafel in ihre Buchstaben. Jede Kachel dreht sich einmal, wird
// dabei zur Goldmünze mit eingeprägtem Buchstaben, und die Münzen fliegen der Reihe nach zur Figur.
// Alles ein Zeichenaufruf: Die Kacheln sind Ausschnitte aus dem Bild der Tafel, neue Texturen braucht es nicht.
// Nur zu sehen – die Bonus-Münzen hinter dem Tor zählt weiterhin die Strecke, hier kommt nichts dazu.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Texture } from 'three';
import { clamp, lerp, smoothstep } from '../util';
import type { Halos } from './halos';
import { BEND_GLSL, LIGHT_GLSL, register, shared } from './shading';

/** Mehr Kacheln entstehen nie: Bei sehr langen Antworten teilen sich mehrere Buchstaben eine Münze. */
export const MAX_LETTERS = 56;

/** Ein Stück der Tafel: Rechteck der Kachel und Umriss des Buchstabens darauf (Zeichenmaß der Tafel). */
export interface Tile {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Mitte und halbe Kantenlänge des Quadrats um den Buchstaben */
  gx: number;
  gy: number;
  gr: number;
  /** halbe Breite des Buchstabens selbst: Auf die Münze kommt nur er, nicht seine Nachbarn */
  gw: number;
  /** Zeile, Platz in der Zeile und Zahl der Kacheln dieser Zeile */
  row: number;
  at: number;
  of: number;
}

/** So hat die Tafel ihren Text gesetzt */
export interface BoardPrint {
  lines: string[];
  size: number;
  sx: number;
  /** Mitte der Zeilen, erste Zeile, Zeilenabstand */
  cx: number;
  y0: number;
  lh: number;
  /** Breite des Felds für den Haken links (0 = keiner), Mitte und halbe Größe des Hakens */
  mark: { w: number; x: number; r: number } | null;
}

/** Buchstaben mit ihren Akzenten: „é“ aus zwei Zeichen bleibt zusammen */
export function letters(text: string): string[] {
  const out: string[] = [];
  for (const c of text) {
    if (out.length && /^[\p{M}\u200d\ufe0f]/u.test(c)) out[out.length - 1] += c;
    else out.push(c);
  }
  return out;
}

/**
 * Tafel in Kacheln zerlegen: je Buchstabe eine, dazu eine für den Haken. Zusammen decken sie die ganze Tafel ab,
 * damit man den Wechsel von der Tafel zu den Kacheln nicht sieht.
 */
export function boardTiles(measure: (text: string) => number, p: BoardPrint, w: number, h: number, max = MAX_LETTERS): Tile[] {
  const rows = p.lines.map((line, row) => {
    const width = measure(line) * p.sx;
    const left = p.cx - width / 2;
    const glyphs: { a: number; b: number }[] = [];
    let before = '';
    for (const c of letters(line)) {
      const a = measure(before) * p.sx;
      before += c;
      // Der Trennstrich am Zeilenende gehört nicht zum Wort: Er bleibt auf der Kachel seines Nachbarn
      if (c === '-' && before === line && glyphs.length && row < p.lines.length - 1) continue;
      if (c.trim()) glyphs.push({ a: left + a, b: left + measure(before) * p.sx });
    }
    return glyphs;
  });
  const total = rows.reduce((n, r) => n + r.length, 0) + (p.mark ? 1 : 0);
  const pack = Math.max(1, Math.ceil(total / max));
  const tiles: Tile[] = [];
  const from = p.mark?.w ?? 0;
  const filled = rows.map((r) => {
    const g: { a: number; b: number }[] = [];
    for (let i = 0; i < r.length; i += pack) g.push({ a: r[i].a, b: r[Math.min(r.length, i + pack) - 1].b });
    return g;
  });
  if (p.mark) tiles.push({ x0: 0, y0: 0, x1: from, y1: h, gx: p.mark.x, gy: h / 2, gr: p.mark.r, gw: p.mark.r, row: 0, at: 0, of: 1 });
  filled.forEach((r, row) => {
    const mid = p.y0 + row * p.lh;
    const y0 = row ? mid - p.lh / 2 : 0;
    const y1 = row < filled.length - 1 ? mid + p.lh / 2 : h;
    r.forEach((g, at) => {
      const x0 = at ? (r[at - 1].b + g.a) / 2 : from;
      const x1 = at < r.length - 1 ? (g.b + r[at + 1].a) / 2 : w;
      const gr = Math.max((g.b - g.a) / 2, p.size * 0.36) * 1.32;
      tiles.push({ x0, y0, x1, y1, gx: (g.a + g.b) / 2, gy: mid - p.size * 0.02, gr, gw: (g.b - g.a) / 2, row, at, of: r.length });
    });
  });
  // Haken und erste Zeile gehören zusammen
  if (p.mark && filled.length) {
    const n = filled[0].length;
    for (const t of tiles) if (t.row === 0) t.of = n + 1;
    for (let i = 1; i <= n; i++) tiles[i].at = i;
  }
  return tiles;
}

/** Zeiten (Spielsekunden): Ablösen, Weg in die Reihe, Flug zur Figur */
export const FLIGHT = { lift: 0.03, spread: 0.12, rise: 0.36, go: 0.58, queue: 0.4, dive: 0.27 } as const;
/** So lange dauert das Ganze */
export const FLIGHT_TIME = FLIGHT.go + FLIGHT.queue + FLIGHT.dive;

export interface LetterPose {
  /** 0 = Kachel an der Tafel, 1 = Münze */
  coin: number;
  /** 0 = am Tor, 1 = in der Reihe über der Figur */
  up: number;
  /** 0 = in der Reihe, 1 = bei der Figur angekommen */
  dive: number;
  /** Drehung um die senkrechte Achse (Bogenmaß) */
  turn: number;
  /** Größe */
  scale: number;
}

/** Lage eines Buchstabens nach t Sekunden. @param u sein Platz in der Reihe, 0–1 */
export function letterPose(t: number, u: number, out: LetterPose): LetterPose {
  const a = clamp((t - FLIGHT.lift - FLIGHT.spread * u) / FLIGHT.rise, 0, 1);
  const b = clamp((t - FLIGHT.go - FLIGHT.queue * u) / FLIGHT.dive, 0, 1);
  out.up = 1 - (1 - a) ** 3;
  out.coin = smoothstep(0.12, 0.72, a);
  out.dive = b * b * (3 - 2 * b);
  out.turn = Math.PI * 2 * smoothstep(0, 1, a) + Math.PI * 3 * b * b;
  out.scale = b >= 1 ? 0 : 1 - 0.55 * b * b;
  return out;
}

const SEG = 24;

/** Dicke Kachel mit weicher Kante. Der Umriss wird im Shader vom Rechteck zum Kreis. */
function tileGeometry(): InstancedBufferGeometry {
  // Ringe von vorn nach hinten: Halbmesser, Höhe, Normale (radial, nach vorn)
  const rings = [
    [0, 1, 0, 1],
    [0.84, 1, 0, 1],
    [0.95, 0.86, 0.7, 0.7],
    [1, 0.4, 1, 0],
    [1, -0.4, 1, 0],
    [0.95, -0.86, 0.7, -0.7],
    [0.84, -1, 0, -1],
    [0, -1, 0, -1],
  ];
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (const [r, z, nr, nz] of rings)
    for (let s = 0; s <= SEG; s++) {
      const a = (s / SEG) * Math.PI * 2;
      pos.push(Math.cos(a), Math.sin(a), r);
      nrm.push(nr, nz, z);
    }
  const n = SEG + 1;
  for (let k = 0; k < rings.length - 1; k++)
    for (let s = 0; s < SEG; s++) {
      const a = k * n + s;
      idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1);
    }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aSkin', new BufferAttribute(new Float32Array(nrm), 3));
  g.setIndex(idx);
  for (const name of ['iTile', 'iGlyph', 'iSize', 'iPos', 'iTurn']) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(MAX_LETTERS * 4), 4).setUsage(DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

function tileMaterial(u: Record<string, { value: unknown }>) {
  return register(
    new ShaderMaterial({
      uniforms: shared(u),
      vertexShader: /* glsl */ `
${BEND_GLSL}
// iTile/iGlyph: Mitte und halbe Größe im Bild der Tafel; iSize: halbe Breite, halbe Höhe, Halbmesser (m), Anteil des Buchstabens an der Münzbreite
// iPos: Ort und Größe; iTurn: Drehung, Neigung, Münze 0–1, Tiefenvorsprung (m)
attribute vec3 aSkin;
attribute vec4 iTile, iGlyph, iSize, iPos, iTurn;
varying vec3 vP, vW, vN, vX, vY;
varying vec2 vUv, vQ;
flat varying float vM, vS;
void main() {
  float m = iTurn.z;
  vec2 c = position.xy;
  vec2 edge = mix(c / max(abs(c.x), abs(c.y)), c, m);
  vec2 q = edge * position.z;
  vec3 p = vec3(q * mix(iSize.xy, iSize.zz, m), aSkin.z * mix(0.02, iSize.z * 0.17, m));
  vec3 n = normalize(vec3(c * aSkin.x, aSkin.y));
  float cy = cos(iTurn.x), sy = sin(iTurn.x), cx = cos(iTurn.y), sx = sin(iTurn.y);
  mat3 r = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx) * mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  // Rückseite: seitenverkehrt lesen, dann steht der Buchstabe auch dort richtig
  float back = aSkin.z < 0.0 ? -1.0 : 1.0;
  vec2 f = vec2(q.x * back, q.y);
  vUv = mix(iTile.xy + f * iTile.zw, iGlyph.xy + f * iGlyph.zw, m);
  vQ = vec2(f.x, q.y);
  vM = m;
  vS = iSize.w;
  vX = r * vec3(back, 0.0, 0.0);
  vY = r * vec3(0.0, 1.0, 0.0);
  vN = r * n;
  vec4 w = modelMatrix * vec4(iPos.xyz + r * p * iPos.w, 1.0);
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vec3 e = eyeSpace(vP);
  gl_Position = projectionMatrix * vec4(e, 1.0);
  // Solange die Kachel an der Tafel sitzt, liegt sie wie diese vor dem Gehäuse
  vec4 b = projectionMatrix * vec4(e.xy, min(e.z + iTurn.w, -0.25), 1.0);
  gl_Position.z = b.z / b.w * gl_Position.w;
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform sampler2D uMap;
uniform float uFlash;
varying vec3 vP, vW, vN, vX, vY;
varying vec2 vUv, vQ;
flat varying float vM, vS;
// Schrift auf der grünen Tafel: Nur sie ist im Rotkanal hell
float ink(vec2 uv) {
  vec2 a = step(vec2(0.022, 0.035), uv) * step(uv, vec2(0.978, 0.965));
  return smoothstep(0.10, 0.62, texture2D(uMap, uv).r) * a.x * a.y;
}
void main() {
  vec3 tile = texture2D(uMap, clamp(vUv, 0.0, 1.0)).rgb * (1.2 / uExposure) + vec3(0.25, 0.8, 0.4) * uFlash;
  float k = smoothstep(0.25, 0.85, vM);
  vec3 col = tile;
  if (k > 0.0) {
    // nur dieser Buchstabe, nicht der Rand seines Nachbarn
    float own = smoothstep(vS + 0.05, vS, abs(vQ.x));
    float here = ink(vUv) * own;
    const vec2 e = vec2(0.006, 0.010);
    vec2 slope = vec2(ink(vUv + vec2(e.x, 0.0)) - ink(vUv - vec2(e.x, 0.0)), ink(vUv + vec2(0.0, e.y)) - ink(vUv - vec2(0.0, e.y)));
    float face = smoothstep(0.90, 0.80, length(vQ));
    vec3 n = normalize(normalize(vN) - (vX * slope.x + vY * slope.y) * 0.55 * face * own);
    vec3 v = normalize(cameraPosition - vP);
    vec3 r = reflect(-v, n);
    float up = r.y;
    vec3 sky = mix(vec3(0.95, 0.83, 0.58), vec3(1.25, 1.16, 0.98), smoothstep(0.0, 0.9, up));
    vec3 ground = mix(vec3(0.34, 0.16, 0.05), vec3(0.72, 0.42, 0.14), smoothstep(-0.1, -0.9, up));
    vec3 env = mix(ground, sky, smoothstep(-0.10, 0.14, up + 0.08 * sin(r.x * 5.0)));
    env += vec3(2.2, 1.9, 1.4) * smoothstep(0.86, 0.985, dot(r, normalize(vec3(-0.45, 0.62, 0.64))));
    // Feld in warmem Gold, der Buchstabe heller darauf: So bleibt er auch klein lesbar
    vec3 gold = mix(vec3(0.92, 0.47, 0.09), vec3(1.0, 0.72, 0.24), 0.5 + 0.5 * vQ.y);
    vec3 letter = vec3(1.35, 1.2, 0.86);
    vec3 coin = env * mix(gold, letter, here * face) + mix(gold * 0.16, letter * 0.42, here * face);
    // geprägter Rand
    coin *= 1.0 - 0.35 * smoothstep(0.76, 0.82, length(vQ)) * smoothstep(0.90, 0.84, length(vQ));
    coin *= mix(0.8, 1.0, daylight(tunnelDepth(vW)));
    col = mix(col, coin * steady(), k);
    col += vec3(1.5, 1.05, 0.45) * (k * (1.0 - k) * 1.6 * steady());
  }
  gl_FragColor = finish(col);
}`,
    }),
  );
}

/** Mitte und Größe einer Tafel in der Welt der Strecke (ohne Verschiebung) */
export interface BoardPlace {
  x: number;
  y: number;
  z: number;
  /** Meter je Zeichenmaß */
  unit: number;
  /** Tiefenvorsprung der Tafel */
  bias: number;
}

interface Letter {
  /** Mitte der Kachel und Versatz zum Buchstaben (m, von der Tafelmitte) */
  tx: number;
  ty: number;
  gx: number;
  gy: number;
  /** Platz in der Reihe über der Figur */
  hx: number;
  hy: number;
  hz: number;
  /** Reihenfolge 0–1 */
  u: number;
  r: number;
  tilt: number;
}

const pose: LetterPose = { coin: 0, up: 0, dive: 0, turn: 0, scale: 0 };

/** Größter Platz für eine Reihe (m) – passt auch auf schmale Handys */
const ROW_WIDTH = 3.5;

export class LetterCoins {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private u = { uMap: { value: null as Texture | null }, uFlash: { value: 0 } };
  private list: Letter[] = [];
  private t = -1;
  private from: BoardPlace = { x: 0, y: 0, z: 0, unit: 1, bias: 0 };
  /** Leuchten bei der Figur, wenn eine Münze ankommt */
  private glow = 0;
  private landed = 0;

  constructor(private halos: Halos) {
    this.mesh = new Mesh(tileGeometry(), tileMaterial(this.u));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  /** Buchstaben, die gerade unterwegs sind */
  get flying() {
    return this.t < 0 ? 0 : this.list.length - this.landed;
  }

  /** Texturplatz füllen, damit der Shader vor dem ersten Lauf mit einem echten Bild übersetzt wird */
  prime(map: Texture) {
    this.u.uMap.value ??= map;
  }

  /** @param w,h Zeichenmaß der Tafel */
  burst(map: Texture, tiles: Tile[], w: number, h: number, at: BoardPlace) {
    if (!tiles.length) return;
    this.u.uMap.value = map;
    this.from = at;
    this.t = 0;
    this.landed = 0;
    this.glow = 0;
    const rows = Math.max(...tiles.map((x) => x.row)) + 1;
    const widest = Math.max(...tiles.map((x) => x.of));
    const r = clamp(ROW_WIDTH / (2.12 * widest), 0.1, 0.27);
    const set = (name: string, i: number, a: number, b: number, c: number, d: number) => (this.mesh.geometry.getAttribute(name) as InstancedBufferAttribute).setXYZW(i, a, b, c, d);
    // gelesen wird von oben links nach unten rechts – in dieser Folge fliegen sie auch los
    this.list = tiles.map((x, i) => {
      const cx = (x.x0 + x.x1) / 2;
      const cy = (x.y0 + x.y1) / 2;
      const hw = (x.x1 - x.x0) / 2;
      const hh = (x.y1 - x.y0) / 2;
      set('iTile', i, cx / w, 1 - cy / h, hw / w, hh / h);
      set('iGlyph', i, x.gx / w, 1 - x.gy / h, x.gr / w, x.gr / h);
      set('iSize', i, hw * at.unit, hh * at.unit, r, Math.min(1, x.gw / x.gr));
      const mid = (x.of - 1) / 2;
      const k = mid ? (x.at - mid) / mid : 0;
      return {
        tx: (cx - w / 2) * at.unit,
        ty: (h / 2 - cy) * at.unit,
        gx: (x.gx - w / 2) * at.unit,
        gy: (h / 2 - x.gy) * at.unit,
        hx: (x.at - mid) * r * 2.12,
        // leichter Bogen über der Figur
        hy: ((rows - 1) / 2 - x.row) * r * 2.25 - 0.16 * k * k,
        hz: 0.1 * x.row,
        u: tiles.length > 1 ? i / (tiles.length - 1) : 0,
        r,
        tilt: ((i * 37) % 11) / 11 - 0.5,
      };
    });
    for (const name of ['iTile', 'iGlyph', 'iSize']) (this.mesh.geometry.getAttribute(name) as InstancedBufferAttribute).needsUpdate = true;
    this.mesh.geometry.instanceCount = tiles.length;
    this.mesh.visible = true;
  }

  stop() {
    this.t = -1;
    this.list = [];
    this.mesh.visible = false;
    this.mesh.geometry.instanceCount = 0;
  }

  /**
   * @param dt Spielzeit
   * @param x,y,z Figur auf der Strecke (Füße)
   */
  update(dt: number, x: number, y: number, z: number) {
    if (this.t < 0) return;
    this.t += dt;
    if (this.t > FLIGHT_TIME + 0.25) return this.stop();
    const { from } = this;
    this.u.uFlash.value = Math.max(0, 1 - this.t / 0.16) * 0.5;
    const pos = this.mesh.geometry.getAttribute('iPos') as InstancedBufferAttribute;
    const turn = this.mesh.geometry.getAttribute('iTurn') as InstancedBufferAttribute;
    let landed = 0;
    // Bis die Kamera das Tor erreicht, liegen die Kacheln auch im Flug vor Tafeln und Gehäuse
    const front = 1 - smoothstep(0.42, 0.56, this.t);
    this.list.forEach((l, i) => {
      const p = letterPose(this.t, l.u, pose);
      if (p.scale <= 0) landed++;
      // an der Tafel sitzt die Kachel um ihre eigene Mitte, als Münze um den Buchstaben
      const sx = from.x + lerp(l.tx, l.gx, p.coin);
      const sy = from.y + lerp(l.ty, l.gy, p.coin);
      const hx = x * 0.72 + l.hx;
      const hy = 2.95 + y * 0.4 + l.hy;
      const hz = z - 1.2 + l.hz;
      let px = lerp(sx, hx, p.up);
      let py = lerp(sy, hy, p.up) + 0.35 * Math.sin(Math.PI * p.up) * (1 - p.up);
      let pz = lerp(from.z, hz, p.up);
      if (p.dive > 0) {
        px = lerp(px, x, p.dive);
        py = lerp(py, y + 1.05, p.dive) + 0.3 * Math.sin(Math.PI * p.dive);
        pz = lerp(pz, z - 0.25, p.dive);
      }
      pos.setXYZW(i, px, py, pz, p.scale);
      turn.setXYZW(i, p.turn, l.tilt * 0.5 * Math.sin(Math.PI * p.up) - 0.22 * p.coin, p.coin, (from.bias + 0.25 * Math.min(1, this.t * 12) + Math.max(0, from.z - pz)) * front);
      if (p.coin > 0.5 && p.dive < 1) {
        const g = Math.sin((this.t * 5 + i * 0.7) * 1.7);
        if (g > 0.93) this.halos.add(px + l.r * 0.4, py + l.r * 0.5, pz + 0.1, 0.34 * p.scale, 1.7, 1.35, 0.75, 1);
      }
    });
    pos.needsUpdate = turn.needsUpdate = true;
    if (landed > this.landed) this.glow = 1;
    this.landed = landed;
    this.glow = Math.max(0, this.glow - dt * 5);
    if (this.glow > 0) this.halos.add(x, y + 1.05, z - 0.2, 0.5 + 0.5 * (1 - this.glow), 0.85 * this.glow, 0.55 * this.glow, 0.14 * this.glow);
  }
}
