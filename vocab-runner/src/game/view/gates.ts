// Die drei Antworttore: ein eisernes Portal über allen Spuren mit großen Anzeigetafeln und Lichtvorhängen.
// Die Tafeln sind echte Objekte der Welt (Perspektive, Verdeckung, Krümmung). Damit man sie auch auf dem Handy früh
// lesen kann: große, kräftige Schrift (lange Wörter getrennt bzw. leicht schmaler gesetzt), Leuchttafeln ohne Dunst und
// immer gleich hell, und in der Ferne wachsen sie sanft – nur so weit, wie die Umgebung Platz lässt (im Tunnel gar nicht).
// Die Spur, auf der man gerade läuft, leuchtet heller: So sieht man, welche Antwort man wählt.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three';
import { KEEP_BEHIND, LANE_X, VIEW_AHEAD } from '../config';
import type { WorldId } from '../../modi/welten';
import type { GateSlot } from '../quiz';
import { damp, smoothstep } from '../util';
import { layoutBoardText } from './board-text';
import { roundedRect } from './canvas';
import { buildGate, buildPanels } from './models/gate';
import { buildTempleGate, buildTemplePanels } from './models/tempel';
import { BEND_GLSL, BIAS_GLSL, LIGHT_GLSL, register, shared, solidMaterial } from './shading';
import { CAST_MOVING } from './shadows';
import { boardTiles, type BoardPlace, type BoardPrint, type Tile } from './wortmuenzen';
import { Kit } from './world/kit';

export const BOARD_W = 2.42;
export const BOARD_H = 1.42;
/** Unterkante der Tafeln – Drehpunkt der Fernvergrößerung. */
export const BOARD_BOTTOM = 3.84;
export const BOARD_Y = BOARD_BOTTOM + BOARD_H / 2;
/** Zeichenmaß einer Tafel (alle Angaben unten beziehen sich darauf) … */
const CW = 640;
const CH = Math.round((CW * BOARD_H) / BOARD_W);
/** … und wie viele Bildpunkte die Textur davon hat: 512 × 300 reichen bis 7 m Abstand, danach blenden die Tafeln aus. */
const RES = 0.8;
const PAD_X = 28;
const PAD_Y = 24;
/** Ab dieser Schrifthöhe (CSS-Pixel, Großbuchstabenhöhe) gilt eine Tafel als gut lesbar. */
export const READ_PX = 11;
/**
 * Tafeln rücken in der Tiefe um mindestens so viel nach vorn: Leuchten oder Äste, die genau durch die Tafel gehen,
 * stechen nicht durch. Vergrößerte Tafeln rücken zusätzlich so weit vor, dass Laternen am Straßenrand (die bei
 * Originalgröße nie vor einer Tafel stehen) sie nicht verdecken – die Figur liegt immer weit davor.
 */
const DEPTH_BIAS = 0.7;
/** Großbuchstabenhöhe der Pünktchen-Anzeige (vor der Frage) für die Fernvergrößerung. */
const NOMINAL_CAP = 0.36;

/** Farben der Lichtvorhänge (linear, dürfen heller als 1 sein) */
const LIGHT = {
  idle: new Color(0.55, 0.72, 0.95),
  asked: new Color(0.95, 0.88, 0.7),
  good: new Color(0.16, 1.25, 0.42),
  bad: new Color(1.5, 0.2, 0.12),
};

type Uniform = { value: number };

/** Umklappen einer Tafel, wenn die Frage erscheint: erst zu, dann (mit Text) wieder auf (Sekunden). */
const FOLD = 0.11;
const UNFOLD = 0.15;
/** Helligkeit der Tafel, die weder gewählt noch richtig war. */
const DIM = 0.4;

export interface BoardStyle {
  top: string;
  bottom: string;
  fg: string;
  line: string;
}

const STYLE: Record<'idle' | 'active' | 'good' | 'bad', BoardStyle> = {
  idle: { top: '#1a2731', bottom: '#0d151c', fg: '#6f8290', line: 'rgba(214,176,104,0.45)' },
  active: { top: '#172430', bottom: '#0b1219', fg: '#ffffff', line: 'rgba(224,186,112,0.75)' },
  good: { top: '#1f8f4d', bottom: '#146b37', fg: '#ffffff', line: 'rgba(214,255,226,0.7)' },
  bad: { top: '#b93a2e', bottom: '#8b271e', fg: '#ffffff', line: 'rgba(255,222,214,0.65)' },
};

/** Leuchttafel: immer gleich hell (Belichtung wird herausgerechnet), ohne Dunst, mit Tiefenvorsprung. */
function boardMaterial(map: Texture, bias: Uniform, fade: Uniform) {
  return register(
    new ShaderMaterial({
      transparent: true,
      defines: { BIAS: 1 },
      uniforms: shared({ uMap: { value: map }, uBias: bias, uFade: fade, uDim: { value: 1 }, uSel: { value: 0 }, uFlash: { value: new Vector3() } }),
      vertexShader: /* glsl */ `
${BEND_GLSL}
${BIAS_GLSL}
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectBiased(bendWorld((modelMatrix * vec4(position, 1.0)).xyz));
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform sampler2D uMap;
uniform float uFade, uDim, uSel;
uniform vec3 uFlash;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uMap, vUv).rgb * uDim;
  // Lichtkante: zeigt die gewählte Spur und die Auflösung
  vec2 e = min(vUv, 1.0 - vUv) * vec2(${BOARD_W.toFixed(2)}, ${BOARD_H.toFixed(2)});
  float d = min(e.x, e.y);
  float rim = exp(-d * 26.0) * 1.1 + exp(-d * 7.0) * 0.16;
  c += (vec3(1.0, 0.74, 0.34) * uSel + uFlash) * rim;
  gl_FragColor = finish(c * (1.2 / uExposure));
  gl_FragColor.a = uFade;
}`,
    }),
  );
}

/** Lichtvorhänge aller drei Spuren in einem Netz: Farbe, Stärke und Aufleuchten je Spur. */
function curtainMaterial(fade: Uniform) {
  return register(
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: shared({ uFade: fade, uCol: { value: [new Color(), new Color(), new Color()] }, uK: { value: new Vector3() }, uHit: { value: new Vector3(-1, -1, -1) } }),
      vertexShader: /* glsl */ `
${BEND_GLSL}
attribute float aLane;
uniform vec3 uCol[3];
uniform vec3 uK, uHit;
varying vec2 vQ;
varying vec3 vP;
flat varying vec4 vC;
flat varying float vH, vL;
void main() {
  int i = int(aLane + 0.5);
  vC = vec4(uCol[i], uK[i]);
  vH = uHit[i];
  vL = aLane;
  vQ = uv;
  vP = bendWorld((modelMatrix * vec4(position, 1.0)).xyz);
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
uniform float uFade;
varying vec2 vQ;
varying vec3 vP;
flat varying vec4 vC;
flat varying float vH, vL;
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  float x = vQ.x * 2.0 - 1.0, y = vQ.y;
  float t = uTime;
  // feine senkrechte Lichtfäden, die langsam wandern
  float w = 0.5 + 0.5 * sin(x * 9.0 + sin(y * 2.4 - t * 0.7 + vL) * 1.3 + t * 0.35);
  w *= 0.6 + 0.4 * sin(x * 23.0 - t * 0.6 + y * 3.0 + vL * 2.0);
  float body = (0.10 + 0.30 * w * w) * pow(1.0 - y, 1.7);
  // Lichtkante an den Pfosten und am Boden
  float side = exp(-(1.0 - abs(x)) * 15.0) * (0.55 + 0.45 * (1.0 - y));
  float foot = exp(-y * 20.0) * 0.9;
  // aufsteigende Lichtpunkte
  vec2 g = vec2(x * 5.0, y * 6.0 - t * 0.55);
  vec2 id = floor(g);
  vec2 f = fract(g) - vec2(0.25 + 0.5 * h2(id), 0.5);
  float mote = smoothstep(0.10, 0.0, length(f * vec2(1.0, 0.8))) * step(0.72, h2(id + 7.0)) * (1.0 - y);
  float a = (body + side * 0.5 + foot * 0.55 + mote * 0.8) * vC.w;
  // Durchlaufen: eine Welle von der Mitte nach außen
  if (vH >= 0.0) {
    float r = length(vec2(x, (y - 0.32) * 1.45));
    float k = vH * 2.6;
    a += exp(-pow((r - k) * 5.0, 2.0)) * max(0.0, 1.0 - vH * 1.3) * 1.1 + exp(-vH * 6.0) * 0.4 * (1.0 - y);
  }
  // im Tunnel ist das Auge an wenig Licht gewöhnt: Dort genügt weniger, sonst überstrahlt der Vorhang die Figur
  a *= 1.0 - 0.45 * smoothstep(-1.0, 3.0, tunnelDepth(vec3(0.0, 2.0, vP.z)));
  float len = length(vP - cameraPosition);
  // dicht vor der Kamera vergeht das Licht, sonst füllt es das ganze Bild
  a *= exp(-pow(max(0.0, len - uFogP.x) * uFogP.y * 0.7, 1.6)) * uFade * smoothstep(2.0, 9.0, len);
  vec3 c = vC.rgb * a;
#ifdef DIRECT
  gl_FragColor = vec4(c * 0.6, 1.0);
#else
  gl_FragColor = vec4(c, 1.0);
#endif
}`,
    }),
  );
}

/** Pfeile auf der Fahrbahn: eine Lichtwelle läuft zum Tor hin. */
function chevronMaterial(k: { value: Vector3 }) {
  return register(
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: shared({ uK: k }),
      vertexShader: /* glsl */ `
${BEND_GLSL}
attribute vec3 aInfo;
uniform vec3 uK;
varying vec3 vI;
varying vec3 vP;
flat varying float vS;
void main() {
  vI = aInfo;
  vS = uK[int(aInfo.x + 0.5)];
  vP = bendWorld((modelMatrix * vec4(position, 1.0)).xyz);
  gl_Position = project(vP);
}`,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec3 vI;
varying vec3 vP;
flat varying float vS;
void main() {
  float wave = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(vI.y * 1.7 + uTime * 6.0), 3.0);
  float edge = smoothstep(1.0, 0.72, abs(vI.z));
  float a = wave * edge * vS * exp(-length(vP - cameraPosition) * 0.012);
#ifdef DIRECT
  a *= 0.6;
#endif
  gl_FragColor = vec4(vec3(1.25, 1.05, 0.72) * a, 1.0);
}`,
    }),
  );
}

function curtainGeometry(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const lane: number[] = [];
  const idx: number[] = [];
  LANE_X.forEach((x, i) => {
    const b = i * 4;
    pos.push(x - 1.17, 0.03, 0, x + 1.17, 0.03, 0, x + 1.17, 3.36, 0, x - 1.17, 3.36, 0);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    lane.push(i, i, i, i);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aLane', new BufferAttribute(new Float32Array(lane), 1));
  g.setIndex(idx);
  return g;
}

/** Pfeile „^“ vor den Toren, Spitze in Laufrichtung (−z). */
function chevronGeometry(): BufferGeometry {
  const pos: number[] = [];
  const info: number[] = [];
  const idx: number[] = [];
  LANE_X.forEach((x, lane) => {
    for (let row = 0; row < 4; row++) {
      const z = 4.6 + row * 2.3;
      for (const s of [-1, 1]) {
        const b = pos.length / 3;
        // schräger Balken von der Spitze nach außen
        pos.push(x, 0.05, z - 0.42, x, 0.05, z - 0.14, x + s * 0.46, 0.05, z + 0.22, x + s * 0.46, 0.05, z - 0.06);
        for (const e of [-1, 1, 1, -1]) info.push(lane, row, e);
        if (s > 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 3));
  g.setIndex(idx);
  return g;
}

function boardCanvas(): [CanvasRenderingContext2D, HTMLCanvasElement] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CW * RES);
  canvas.height = Math.round(CH * RES);
  const g = canvas.getContext('2d')!;
  g.scale(canvas.width / CW, canvas.height / CH);
  return [g, canvas];
}

function boardTexture(canvas: HTMLCanvasElement, anisotropy: number) {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = LinearMipmapLinearFilter;
  return tex;
}

/** Grundfläche einer Tafel: Emaille mit leichtem Verlauf und feiner Messinglinie. */
function paintBase(g: CanvasRenderingContext2D, s: BoardStyle) {
  const bg = g.createLinearGradient(0, 0, 0, CH);
  bg.addColorStop(0, s.top);
  bg.addColorStop(1, s.bottom);
  g.fillStyle = bg;
  g.fillRect(0, 0, CW, CH);
  g.strokeStyle = s.line;
  g.lineWidth = 3;
  roundedRect(g, 11, 11, CW - 22, CH - 22, 12);
  g.stroke();
  g.fillStyle = s.fg;
}

/** Die leere Tafel mit drei Punkten (vor der Frage) – eine Textur für alle, einmal gezeichnet und hochgeladen. */
function idleTexture(anisotropy: number) {
  const [g, canvas] = boardCanvas();
  paintBase(g, STYLE.idle);
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.arc(CW / 2 + i * 50, CH / 2, 11, 0, Math.PI * 2);
    g.fill();
  }
  return boardTexture(canvas, anisotropy);
}

class Board {
  readonly ctx: CanvasRenderingContext2D;
  readonly tex: CanvasTexture;
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Großbuchstabenhöhe der aktuellen Schrift in Metern (für die Lesbarkeit). */
  cap = NOMINAL_CAP;
  /** Text, der beim Umklappen erscheint (null = steht schon da). */
  next: string | null = null;
  /** Sprache der Antwort (für die Worttrennung). */
  lang?: string;
  /** Zeitpunkt, zu dem der Text erschienen ist. */
  turnedAt = -1;
  /** So steht der Text gerade auf der Tafel (für die Wort-Tore). */
  private print: BoardPrint | null = null;

  constructor(private font: string, geo: PlaneGeometry, anisotropy: number, bias: Uniform, fade: Uniform, private idle: CanvasTexture) {
    const [g, canvas] = boardCanvas();
    this.ctx = g;
    this.tex = boardTexture(canvas, anisotropy);
    this.mesh = new Mesh(geo, boardMaterial(idle, bias, fade));
  }

  get u() {
    return this.mesh.material.uniforms;
  }

  showIdle() {
    this.u.uMap.value = this.idle;
    this.mesh.visible = true;
    this.print = null;
    this.u.uDim.value = 1;
    this.u.uSel.value = 0;
    (this.u.uFlash.value as Vector3).set(0, 0, 0);
    this.mesh.scale.set(1, 1, 1);
    this.cap = NOMINAL_CAP;
    this.next = null;
    this.turnedAt = -1;
  }

  draw(text: string, style: 'active' | 'good' | 'bad', mark?: 'good' | 'bad') {
    const g = this.ctx;
    this.next = null;
    this.u.uMap.value = this.tex;
    this.u.uDim.value = 1;
    paintBase(g, STYLE[style]);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const markW = mark ? 104 : 0;
    const maxW = CW - PAD_X * 2 - markW;
    const maxH = CH - PAD_Y * 2;
    const measure = (t: string, size: number) => {
      g.font = `800 ${size}px ${this.font}`;
      return g.measureText(t).width;
    };
    const fit = layoutBoardText(measure, text, maxW, maxH, { maxSize: maxH * 0.62, minSx: 0.8, lang: this.lang });
    g.font = `800 ${fit.size}px ${this.font}`;
    const cx = CW / 2 + markW / 2;
    const lh = fit.size * 1.02;
    const y0 = CH / 2 - ((fit.lines.length - 1) * lh) / 2 + fit.size * 0.04;
    fit.lines.forEach((line, i) => {
      g.save();
      g.translate(cx, y0 + i * lh);
      g.scale(fit.sx, 1);
      g.fillText(line, 0, 0);
      g.restore();
    });
    if (mark) {
      // Haken oder Kreuz links
      const mx = PAD_X + 50, my = CH / 2, k = 32;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 15;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      if (mark === 'good') {
        g.moveTo(mx - k, my + 2);
        g.lineTo(mx - k * 0.25, my + k * 0.75);
        g.lineTo(mx + k, my - k * 0.7);
      } else {
        g.moveTo(mx - k * 0.75, my - k * 0.75);
        g.lineTo(mx + k * 0.75, my + k * 0.75);
        g.moveTo(mx + k * 0.75, my - k * 0.75);
        g.lineTo(mx - k * 0.75, my + k * 0.75);
      }
      g.stroke();
    }
    this.print = { lines: fit.lines, size: fit.size, sx: fit.sx, cx, y0, lh, mark: mark ? { w: PAD_X + markW, x: PAD_X + 50, r: 56 } : null };
    // Großbuchstaben sind gut 70 % der Schriftgröße hoch
    this.cap = ((fit.size * 0.72) / CH) * BOARD_H;
    this.tex.needsUpdate = true;
  }

  /** Die Tafel in Kacheln, je Buchstabe eine. Danach ist sie selbst verschwunden. */
  shatter(): Tile[] {
    if (!this.print) return [];
    const { print, ctx } = this;
    ctx.font = `800 ${print.size}px ${this.font}`;
    const tiles = boardTiles((t) => ctx.measureText(t).width, print, CW, CH);
    if (tiles.length) this.mesh.visible = false;
    return tiles;
  }
}

/** Zerlegte Tafel: ihr Bild, die Kacheln darauf und wo sie hing */
export interface Shards {
  map: Texture;
  tiles: Tile[];
  w: number;
  h: number;
  place: BoardPlace;
}

interface Instance {
  group: Group;
  /** Tafeln mit Gehäusen – wachsen in der Ferne (Drehpunkt: Mitte der Unterkante). */
  boardGroup: Group;
  boards: Board[];
  curtain: Mesh<BufferGeometry, ShaderMaterial>;
  /** Gestell und Gehäuse: durchsichtig nur, solange sie vor der Kamera ausblenden (sonst verdeckten sie die Figur). */
  solids: Mesh<BufferGeometry, ShaderMaterial>[];
  frameFade: Uniform;
  /** Tafeln und Gehäuse: zusätzlich in der Ferne sanft eingeblendet (sie haben keinen Dunst). */
  boardFade: Uniform;
  chevrons: Mesh;
  gate: GateSlot | null;
  /** Wie stark die Tafeln hier wachsen dürfen (1 = gar nicht). */
  room: number;
  /** Aktuelle Vergrößerung. */
  k: number;
  /** Tiefenvorsprung der Tafeln (Meter, Blickrichtung). */
  bias: Uniform;
  /** wie sehr jede Spur gerade gewählt ist (0–1) */
  sel: [number, number, number];
  askedAt: number;
  resolvedAt: number;
  /** Echtzeit der Auswertung (läuft auch in der Zeitlupe normal weiter). */
  resolvedReal: number;
  /** Große Serie: Das Tor räumt schneller das Bild. */
  quick: boolean;
  /** Tafeln, die in den nächsten Bildern neu gezeichnet werden (eine je Bild). */
  todo: (() => void)[];
}

export class Gates {
  readonly group = new Group();
  private pool: Instance[] = [];
  /** Rückspulen: Dieses durchlaufene Tor steht noch einmal da (0–1), und die richtige Tafel leuchtet. */
  replay: { gate: GateSlot | null; k: number } = { gate: null, k: 0 };
  private time = 0;
  private real = 0;
  private frameGeo: BufferGeometry;
  private panelGeo: BufferGeometry;
  private boardGeo = new PlaneGeometry(BOARD_W, BOARD_H);
  private curtainGeo = curtainGeometry();
  private chevronGeo = chevronGeometry();
  private idle: CanvasTexture;

  constructor(
    private font: string,
    private anisotropy: number,
    private world: WorldId = 'stadt',
  ) {
    [this.frameGeo, this.panelGeo] = this.build();
    this.idle = idleTexture(anisotropy);
  }

  /** Gestell und Tafelrahmen im Stil der Welt */
  private build(): [BufferGeometry, BufferGeometry] {
    const temple = this.world === 'tempel';
    const k = new Kit(5, false);
    (temple ? buildTempleGate : buildGate)(k);
    const p = new Kit(5, false);
    (temple ? buildTemplePanels : buildPanels)(p, LANE_X, BOARD_W, BOARD_H);
    return [k.g.build(), p.g.build()];
  }

  setWorld(world: WorldId) {
    if (world === this.world) return;
    this.world = world;
    const old = [this.frameGeo, this.panelGeo];
    [this.frameGeo, this.panelGeo] = this.build();
    for (const i of this.pool) for (const [n, m] of i.solids.entries()) m.geometry = n ? this.panelGeo : this.frameGeo;
    for (const g of old) g.dispose();
  }

  private make(): Instance {
    const group = new Group();
    const frameFade: Uniform = { value: 1 };
    const boardFade: Uniform = { value: 1 };
    const bias: Uniform = { value: DEPTH_BIAS };
    const frame = new Mesh(this.frameGeo, solidMaterial({ fade: frameFade }));
    frame.layers.enable(CAST_MOVING);
    group.add(frame);
    const boardGroup = new Group();
    boardGroup.position.set(0, BOARD_BOTTOM, 0);
    group.add(boardGroup);
    const panel = new Mesh(this.panelGeo, solidMaterial({ fade: boardFade, bias }));
    boardGroup.add(panel);
    const boards = LANE_X.map((x) => {
      const b = new Board(this.font, this.boardGeo, this.anisotropy, bias, boardFade, this.idle);
      b.mesh.position.set(x, BOARD_H / 2, 0.012);
      b.mesh.renderOrder = 3;
      boardGroup.add(b.mesh);
      return b;
    });
    const curtain = new Mesh(this.curtainGeo, curtainMaterial(frameFade));
    curtain.renderOrder = 5;
    const chevrons = new Mesh(this.chevronGeo, chevronMaterial({ value: new Vector3() }));
    chevrons.renderOrder = 2;
    group.add(curtain, chevrons);
    for (const m of [frame, panel, curtain, chevrons, ...boards.map((b) => b.mesh)]) m.frustumCulled = false;
    const inst: Instance = { group, boardGroup, boards, curtain, solids: [frame, panel], frameFade, boardFade, chevrons, gate: null, room: 1, k: 1, bias, sel: [0, 0, 0], askedAt: -1, resolvedAt: -1, resolvedReal: -1, quick: false, todo: [] };
    this.pool.push(inst);
    return inst;
  }

  private find(g: GateSlot) {
    return this.pool.find((p) => p.gate === g) ?? null;
  }

  /**
   * Tor kommt in Sicht: Gerüst aufstellen, Tafeln noch leer.
   * @param room  wie stark die Tafeln an dieser Stelle in der Ferne wachsen dürfen (1 = gar nicht, z. B. im Tunnel)
   */
  arm(g: GateSlot, room = 1) {
    const inst = this.pool.find((p) => !p.gate) ?? this.make();
    inst.gate = g;
    inst.room = Math.max(1, room);
    inst.k = inst.room;
    inst.askedAt = -1;
    inst.resolvedAt = -1;
    inst.resolvedReal = -1;
    inst.quick = false;
    inst.todo.length = 0;
    inst.sel = [0, 0, 0];
    inst.group.position.set(0, 0, -g.s);
    for (const b of inst.boards) b.showIdle();
    const u = inst.curtain.material.uniforms;
    for (const c of u.uCol.value as Color[]) c.copy(LIGHT.idle);
    (u.uK.value as Vector3).set(0.35, 0.35, 0.35);
    (u.uHit.value as Vector3).set(-1, -1, -1);
    this.group.add(inst.group);
  }

  /**
   * Frage erscheint: Die Tafeln klappen nacheinander um; gezeichnet wird jede erst, wenn sie gerade zugeklappt ist.
   * So kommt nie mehr als eine neue Textur je Bild auf die Grafikkarte (drei auf einmal ruckeln auf Handys).
   */
  ask(g: GateSlot) {
    const inst = this.find(g);
    if (!inst || !g.question) return;
    inst.askedAt = this.time;
    for (const [i, b] of inst.boards.entries()) {
      b.lang = g.question.lang;
      b.next = g.question.answers[i];
    }
  }

  /** Prüfung: Antwort abgegeben. Das gewählte Tor leuchtet neutral auf, nichts verrät, ob sie stimmt. */
  accept(g: GateSlot) {
    const inst = this.find(g);
    if (!inst || !g.question) return;
    inst.resolvedAt = this.time;
    inst.resolvedReal = this.real;
    inst.quick = true;
    inst.boards.forEach((b, i) => {
      if (i === g.chosen) (b.u.uFlash.value as Vector3).set(0.5, 0.8, 1.3);
      else b.u.uDim.value = DIM;
    });
  }

  /** Durchgelaufen: gewähltes Tor grün oder rot, das richtige zusätzlich grün. @param quick Tor rasch ausblenden */
  resolve(g: GateSlot, quick = false) {
    const inst = this.find(g);
    if (!inst || !g.question) return;
    inst.resolvedAt = this.time;
    inst.resolvedReal = this.real;
    inst.quick = quick;
    const ci = g.question.correctIndex;
    const col = inst.curtain.material.uniforms.uCol.value as Color[];
    g.question.answers.forEach((a, i) => {
      const b = inst.boards[i];
      b.next = null;
      b.mesh.scale.y = 1;
      // die gewählte sofort, die richtige ein Bild später, die dritte wird nur abgedunkelt (kein neues Bild nötig)
      if (i === g.chosen) b.draw(a, g.correct ? 'good' : 'bad', g.correct ? 'good' : 'bad');
      else if (i === ci) inst.todo.push(() => b.draw(a, 'good', 'good'));
      else b.u.uDim.value = DIM;
      const flash = b.u.uFlash.value as Vector3;
      if (i === g.chosen) {
        col[i].copy(g.correct ? LIGHT.good : LIGHT.bad);
        if (g.correct) flash.set(0.5, 1.6, 0.8);
        else flash.set(1.6, 0.5, 0.4);
      } else if (i === ci) {
        col[i].copy(LIGHT.good);
        flash.set(0.3, 1.0, 0.5);
      }
    });
  }

  /** Wort-Tor: Die gewählte Tafel zerfällt in ihre Buchstaben (nach resolve aufrufen). */
  shatter(g: GateSlot): Shards | null {
    const inst = this.find(g);
    const b = inst?.boards[g.chosen];
    const tiles = b?.shatter();
    if (!inst || !b || !tiles?.length) return null;
    const { k } = inst;
    return { map: b.tex, tiles, w: CW, h: CH, place: { x: LANE_X[g.chosen] * k, y: BOARD_BOTTOM + (BOARD_H / 2) * k, z: -g.s + 0.012 * k, unit: (BOARD_W / CW) * k, bias: inst.bias.value } };
  }

  /** Großbuchstabenhöhe der kleinsten Schrift auf den Tafeln eines Tores (Meter, ohne Vergrößerung). */
  private cap(inst: Instance) {
    return Math.min(...inst.boards.map((b) => b.cap));
  }

  /**
   * Vergrößerung bei Kameraabstand depth: ab 34 m voll, bis 9 m vor der Kamera wieder Originalgröße. Die Tafeln
   * werden beim Näherkommen trotzdem stetig größer im Bild (nur langsamer als ohne), wirken also nicht „angeheftet“.
   */
  private wantScale(inst: Instance, depth: number) {
    return 1 + (inst.room - 1) * smoothstep(9, 34, depth);
  }

  /** Höhe der kleinsten Schrift auf dem Bildschirm (CSS-Pixel) – fürs Ausblenden der Hilfszeile oben und für Tests. */
  screenTextPx(g: GateSlot, depth: number, fovDeg: number, viewportH: number): number {
    const inst = this.find(g);
    // solange noch eine Tafel umklappt, steht dort nichts zu lesen
    if (!inst || inst.boards.some((b) => b.next !== null)) return 0;
    return ((this.cap(inst) * inst.k) / (2 * Math.max(0.1, depth) * Math.tan((fovDeg * Math.PI) / 360))) * viewportH;
  }

  /**
   * @param dt       Spielzeit (in der Zeitlupe langsamer)
   * @param playerS  Position der Figur
   * @param cameraS  Position der Kamera auf der Strecke: Tore kurz vor der Kamera werden ausgeblendet,
   *                 damit sie nach dem Durchlaufen nicht die Figur verdecken.
   * @param realDt   Echtzeit – für das Ausblenden nach dem Durchlaufen
   * @param playerX  Lage der Figur quer zur Strecke: Ihre Spur leuchtet heller
   * @param framed   0–1: Die Kamera zeigt gerade alle drei Tafeln (Überlegungsphase) – dann stehen sie in Originalgröße
   */
  update(dt: number, playerS: number, cameraS = playerS - 9, realDt = dt, playerX = 0, framed = 0) {
    this.time += dt;
    this.real += realDt;
    for (const inst of this.pool) {
      const g = inst.gate;
      if (!g) continue;
      if (g.s < playerS - KEEP_BEHIND) {
        this.group.remove(inst.group);
        inst.gate = null;
        inst.todo.length = 0;
        continue;
      }
      inst.todo.shift()?.();
      const depth = g.s - cameraS;
      // Ausblenden, bevor die Kamera die Tafeln erreicht – und kurz nach dem Durchlaufen (gerade in der Zeitlupe
      // sollen sie nicht groß im Bild hängen, dann gehört der Blick der Lernkarte und der Figur)
      const near = smoothstep(3.2, 8.2, depth);
      const passed = inst.resolvedReal >= 0 ? 1 - smoothstep(inst.quick ? 0.06 : 0.3, inst.quick ? 0.3 : 0.75, this.real - inst.resolvedReal) : 1;
      const again = this.replay.gate === g ? this.replay.k : 0;
      const fade = Math.min(near, Math.max(passed, again));
      // Leuchttafeln haben keinen Dunst: ganz hinten sanft einblenden statt aufploppen
      const far = 1 - smoothstep(VIEW_AHEAD - 45, VIEW_AHEAD - 5, depth);
      inst.group.visible = fade > 0.005;
      inst.frameFade.value = fade;
      inst.boardFade.value = fade * far;
      if (!inst.group.visible) continue;
      inst.solids[0].material.transparent = fade < 0.995;
      inst.solids[1].material.transparent = fade * far < 0.995;
      inst.k = damp(inst.k, 1 + (this.wantScale(inst, depth) - 1) * (1 - framed), 6 + 6 * framed, realDt);
      inst.boardGroup.scale.setScalar(inst.k);
      inst.bias.value = DEPTH_BIAS + Math.max(0, depth) * (1 - 1 / inst.k);
      if (inst.askedAt >= 0 && inst.resolvedAt < 0) this.turn(inst);
      const asked = inst.askedAt >= 0;
      const open = asked && inst.resolvedAt < 0;
      const cu = inst.curtain.material.uniforms;
      const col = cu.uCol.value as Color[];
      const kk = cu.uK.value as Vector3;
      const hit = cu.uHit.value as Vector3;
      const ck = (inst.chevrons.material as ShaderMaterial).uniforms.uK.value as Vector3;
      const since = inst.resolvedAt >= 0 ? this.real - inst.resolvedReal : -1;
      // die eigene Spur erst hervorheben, wenn das Tor das nächste Ziel ist
      const focus = open ? 1 - smoothstep(45, 75, g.s - playerS) : 0;
      for (let i = 0; i < 3; i++) {
        const mine = Math.max(0, 1 - Math.abs(LANE_X[i] - playerX) / 1.6);
        inst.sel[i] = damp(inst.sel[i], focus * mine, 14, realDt);
        const s = inst.sel[i];
        const right = i === g.chosen || (!!g.question && i === g.question.correctIndex);
        const target = inst.resolvedAt >= 0 ? (right ? 1.1 : 0.12) : asked ? 0.5 + 0.75 * s : 0.3;
        kk.setComponent(i, damp(kk.getComponent(i), target, 8, realDt));
        if (open) col[i].lerp(LIGHT.asked, 1 - Math.exp(-5 * realDt));
        hit.setComponent(i, since >= 0 && right ? since : -1);
        inst.boards[i].u.uSel.value = s * 0.9;
        ck.setComponent(i, open ? 0.35 + 0.65 * s : 0);
        if (since >= 0) (inst.boards[i].u.uFlash.value as Vector3).multiplyScalar(Math.exp(-3 * realDt));
        if (again > 0 && i === g.question?.correctIndex) (inst.boards[i].u.uFlash.value as Vector3).set(0.35, 1.5, 0.65).multiplyScalar(again * (0.8 + 0.45 * Math.sin(since * 9)));
      }
      inst.chevrons.visible = open;
    }
  }

  /** Umklappen beim Erscheinen der Frage: zu, Text wechseln (höchstens eine Tafel je Bild), auf. */
  private turn(inst: Instance) {
    let drawn = false;
    inst.boards.forEach((b, i) => {
      const t = this.time - inst.askedAt - i * 0.07;
      if (b.next !== null && t >= FOLD && !drawn) {
        b.draw(b.next, 'active');
        b.turnedAt = this.time;
        drawn = true;
      }
      const k = b.next !== null ? (t < 0 ? 1 : 1 - smoothstep(0, FOLD, t)) : smoothstep(0, UNFOLD, this.time - b.turnedAt);
      b.mesh.scale.y = Math.max(0.02, k);
    });
  }

  /** Für Tests und Fehlersuche: Zustand der sichtbaren Tore. */
  debug() {
    return this.pool.filter((p) => p.gate).map((p) => ({ id: p.gate!.id, room: p.room, k: +p.k.toFixed(3), cap: +this.cap(p).toFixed(3) }));
  }

  /**
   * Zwei Tore vorab anlegen (mehr sind nie gleichzeitig in Sicht) – für Shader und Texturen vor dem ersten Lauf. Jede
   * Tafel wird einmal beschrieben: Sonst lädt der Browser die Schrift erst bei der ersten Frage, und das Bild stockt.
   */
  warm(): Group {
    const g = new Group();
    for (let i = 0; i < 2; i++) {
      const inst = this.make();
      for (const b of inst.boards) {
        b.draw('Vögel zählen', 'active');
        b.showIdle();
      }
      g.add(inst.group);
    }
    return g;
  }

  /** Alle Tafel-Texturen (zum Hochladen vor dem ersten Lauf). */
  textures(): Texture[] {
    return [this.idle, ...this.pool.flatMap((p) => p.boards.map((b) => b.tex))];
  }
}
