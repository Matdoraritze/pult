// Die drei Antworttore: ein Portal über allen Spuren mit großen Anzeigetafeln (wie am Bahnsteig) und Lichtvorhängen.
// Die Tafeln sind echte Objekte der Welt (Perspektive, Verdeckung, Licht). Damit man sie auch auf dem Handy früh lesen
// kann: große, kräftige Schrift (lange Wörter getrennt bzw. leicht schmaler gesetzt), Leuchttafeln ohne Dunst, und in
// der Ferne wachsen die Tafeln sanft – nur so weit, wie die Umgebung Platz lässt (im Tunnel gar nicht).
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  UniformsLib,
  UniformsUtils,
  type BufferGeometry,
  type MeshLambertMaterial,
  type Material,
  type Texture,
} from 'three';
import { KEEP_BEHIND, LANE_X, VIEW_AHEAD } from '../config';
import type { GateSlot } from '../quiz';
import { damp, smoothstep } from '../util';
import { layoutBoardText } from './board-text';
import { GeoBuilder } from './builder';
import { GATE, METAL } from './palette';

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

function frameGeometry() {
  const lit = new GeoBuilder();
  const glow = new GeoBuilder();
  for (const side of [-1, 1]) {
    const x = side * 4.12;
    lit.box(x, 0, 0, 0.44, 5.42, 0.56, GATE.frame, { ao: 0.78, top: GATE.frameDark });
    lit.box(x, 0, 0, 0.7, 0.18, 0.8, METAL.dark);
    glow.quad(x - side * 0.225, 2.2, 0, 0, 0, side * 0.06, 0, 1.9, 0, 0xdff4ff);
  }
  for (const x of [-1.25, 1.25]) {
    lit.box(x, 0.0, 0, 0.11, 3.42, 0.2, GATE.frame, { ao: 0.85 });
    glow.quad(x, 1.75, 0.105, 0.022, 0, 0, 0, 1.55, 0, 0xdff4ff);
  }
  // Querträger unter den Tafeln, schmaler Träger dahinter (hält die Tafeln)
  lit.box(0, 3.42, 0, 8.7, 0.34, 0.56, GATE.frame, { top: 0xf1f3f5, ao: 0.9 });
  lit.box(0, 5.24, -0.26, 8.3, 0.16, 0.18, GATE.frameDark);
  // Leuchtband an der Unterkante des Trägers
  glow.quad(0, 3.415, 0.1, 4.2, 0, 0, 0, 0, 0.03, 0xffffff);
  return { lit: lit.build(), glow: glow.build() };
}

/** Rückseiten der Tafeln (wachsen mit den Tafeln). Ursprung: Mitte, Unterkante der Tafeln. */
function panelGeometry() {
  const b = new GeoBuilder();
  for (const x of LANE_X) b.box(x, -0.05, -0.08, BOARD_W + 0.07, BOARD_H + 0.1, 0.12, GATE.boardEdge, { top: GATE.frameDark });
  return b.build();
}

function curtainMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        color: { value: new Color(GATE.idle) },
        strength: { value: 0 },
        flash: { value: 0 },
        time: { value: 0 },
        fade: { value: 1 },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color; uniform float strength; uniform float flash; uniform float time; uniform float fade;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float vert = mix(0.85, 0.12, vUv.y);
        float lines = 0.78 + 0.22 * sin((vUv.y * 26.0 - time * 2.2) * 3.14159);
        float side = pow(1.0 - edge, 3.0) * 0.6;
        float a = (vert * lines * edge + side) * (0.22 + 0.55 * flash) * strength * fade;
        gl_FragColor = vec4(color * a, 1.0);
        #ifdef USE_FOG
          float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
          gl_FragColor.rgb *= 1.0 - fogFactor;
        #endif
      }`,
    fog: true,
  });
}

type Uniform = { value: number };

/** Umklappen einer Tafel, wenn die Frage erscheint: erst zu, dann (mit Text) wieder auf (Sekunden). */
const FOLD = 0.11;
const UNFOLD = 0.15;
/** Helligkeit der Tafel, die weder gewählt noch richtig war. */
const DIM = 0.4;

/** Tiefenvorsprung (siehe DEPTH_BIAS) für ein beliebiges Standardmaterial – Lage und Größe im Bild bleiben gleich. */
function withDepthBias<T extends Material>(m: T, bias: Uniform, key: string): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.depthBias = bias;
    sh.vertexShader = `uniform float depthBias;\n${sh.vertexShader}`.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 biased = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + depthBias, 1.0);
        gl_Position.z = biased.z / biased.w * gl_Position.w;
      }`,
    );
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** Leuchttafel: unbeleuchtet (selbstleuchtend), ohne Dunst, mit Tiefenvorsprung. */
function boardMaterial(map: CanvasTexture, bias: Uniform) {
  return withDepthBias(new MeshBasicMaterial({ map, toneMapped: false, fog: false, transparent: true }), bias, 'board-bias');
}

export interface BoardStyle {
  bg: string;
  fg: string;
  edge: string;
}

const STYLE: Record<'idle' | 'active' | 'good' | 'bad', BoardStyle> = {
  idle: { bg: '#0b1424', fg: '#56637b', edge: '#233049' },
  active: { bg: '#0b1424', fg: '#ffffff', edge: '#33425f' },
  good: { bg: '#178a43', fg: '#ffffff', edge: '#2fb764' },
  bad: { bg: '#b3261e', fg: '#ffffff', edge: '#d9473d' },
};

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

/** Grundfläche einer Tafel: Farbe, feine Kante, oberer Glanz. */
function paintBase(g: CanvasRenderingContext2D, s: BoardStyle) {
  g.clearRect(0, 0, CW, CH);
  const r = 22;
  g.fillStyle = s.bg;
  g.beginPath();
  g.roundRect(0, 0, CW, CH, r);
  g.fill();
  g.strokeStyle = s.edge;
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(4, 4, CW - 8, CH - 8, r - 3);
  g.stroke();
  const sheen = g.createLinearGradient(0, 0, 0, CH * 0.5);
  sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(7, 7, CW - 14, CH * 0.5);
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
  readonly mesh: Mesh;
  readonly mat: MeshBasicMaterial;
  /** Großbuchstabenhöhe der aktuellen Schrift in Metern (für die Lesbarkeit). */
  cap = NOMINAL_CAP;
  /** Text, der beim Umklappen erscheint (null = steht schon da). */
  next: string | null = null;
  /** Zeitpunkt, zu dem der Text erschienen ist. */
  turnedAt = -1;

  constructor(private font: string, geo: PlaneGeometry, anisotropy: number, bias: Uniform, private idle: CanvasTexture) {
    const [g, canvas] = boardCanvas();
    this.ctx = g;
    this.tex = boardTexture(canvas, anisotropy);
    this.mat = boardMaterial(idle, bias);
    this.mesh = new Mesh(geo, this.mat);
  }

  showIdle() {
    this.mat.map = this.idle;
    this.mat.color.setScalar(1);
    this.mesh.scale.set(1, 1, 1);
    this.cap = NOMINAL_CAP;
    this.next = null;
    this.turnedAt = -1;
  }

  draw(text: string, style: 'active' | 'good' | 'bad', mark?: 'good' | 'bad') {
    const g = this.ctx;
    this.next = null;
    this.mat.map = this.tex;
    this.mat.color.setScalar(1);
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
    const fit = layoutBoardText(measure, text, maxW, maxH, { maxSize: maxH * 0.62, minSx: 0.8 });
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
    // Großbuchstaben sind gut 70 % der Schriftgröße hoch
    this.cap = ((fit.size * 0.72) / CH) * BOARD_H;
    this.tex.needsUpdate = true;
  }
}

interface Instance {
  group: Group;
  /** Tafeln mit Rückseiten – wachsen in der Ferne (Drehpunkt: Mitte der Unterkante). */
  boardGroup: Group;
  boards: Board[];
  curtains: Mesh[];
  mats: ShaderMaterial[];
  /** Rahmen: wird ausgeblendet, wenn die Kamera das Tor erreicht (sonst verdeckt er die Figur). */
  frameMats: Material[];
  /** Tafeln und Rückseiten: zusätzlich in der Ferne sanft eingeblendet (sie haben keinen Dunst). */
  boardMats: Material[];
  chevrons: Mesh;
  gate: GateSlot | null;
  /** Wie stark die Tafeln hier wachsen dürfen (1 = gar nicht). */
  room: number;
  /** Aktuelle Vergrößerung. */
  k: number;
  /** Tiefenvorsprung der Tafeln (Meter, Blickrichtung). */
  bias: Uniform;
  askedAt: number;
  resolvedAt: number;
  /** Echtzeit der Auswertung (läuft auch in der Zeitlupe normal weiter). */
  resolvedReal: number;
  /** Tafeln, die in den nächsten Bildern neu gezeichnet werden (eine je Bild). */
  todo: (() => void)[];
}

export class Gates {
  readonly group = new Group();
  /** CSS-Pixel pro Meter in 1 m Abstand (Bildhöhe / (2·tan(fov/2))) – setzt die Engine in jedem Bild. */
  ppm = 700;
  private pool: Instance[] = [];
  private time = 0;
  private real = 0;
  private frameLit;
  private frameGlow;
  private panelGeo = panelGeometry();
  private boardGeo = new PlaneGeometry(BOARD_W, BOARD_H);
  private curtainGeo = new PlaneGeometry(2.26, 3.3);
  private idle: CanvasTexture;
  // forceSinglePass: sonst zeichnet three.js doppelseitige durchsichtige Flächen zweimal und löst dafür in jedem Bild
  // das Programm neu auf
  private chevronMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  private chevronGeo: BufferGeometry;

  constructor(
    private litMat: MeshLambertMaterial,
    glowMat: Material,
    private font: string,
    private anisotropy: number,
  ) {
    const f = frameGeometry();
    this.frameLit = new Mesh(f.lit, litMat);
    this.frameGlow = new Mesh(f.glow, glowMat);
    this.chevronGeo = Gates.chevrons();
    this.idle = idleTexture(anisotropy);
  }

  /** Pfeile am Boden vor den Toren: „^“ aus zwei flachen Balken, Spitze in Laufrichtung (−z). */
  private static chevrons() {
    const cb = new GeoBuilder();
    for (const x of LANE_X) {
      for (const dz of [5.5, 8.5, 11.5]) {
        const tip = [x, dz - 0.2];
        for (const side of [-1, 1]) {
          const end = [x + side * 0.34, dz + 0.14];
          const cx = (tip[0] + end[0]) / 2, cz = (tip[1] + end[1]) / 2;
          const vx = (end[0] - tip[0]) / 2, vz = (end[1] - tip[1]) / 2;
          const len = Math.hypot(vx, vz);
          const ux = (-vz / len) * 0.065, uz = (vx / len) * 0.065;
          cb.quad(cx, 0.045, cz, ux, 0, uz, vx, 0, vz, 0xffffff);
        }
      }
    }
    return cb.build();
  }

  private make(): Instance {
    const group = new Group();
    const frameMats: Material[] = [];
    for (const src of [this.frameLit, this.frameGlow]) {
      const m = src.clone();
      m.material = (src.material as Material).clone();
      m.material.transparent = true;
      frameMats.push(m.material);
      group.add(m);
    }
    const boardGroup = new Group();
    boardGroup.position.set(0, BOARD_BOTTOM, 0);
    group.add(boardGroup);
    const bias: Uniform = { value: DEPTH_BIAS };
    const panelMat = withDepthBias(this.litMat.clone(), bias, 'panel-bias');
    panelMat.transparent = true;
    const boardMats: Material[] = [panelMat];
    boardGroup.add(new Mesh(this.panelGeo, panelMat));
    const boards: Board[] = [];
    const curtains: Mesh[] = [];
    const mats: ShaderMaterial[] = [];
    LANE_X.forEach((x) => {
      const b = new Board(this.font, this.boardGeo, this.anisotropy, bias, this.idle);
      b.mesh.position.set(x, BOARD_H / 2, 0.02);
      b.mesh.rotation.x = -0.06;
      b.mesh.renderOrder = 3;
      boardMats.push(b.mat);
      boardGroup.add(b.mesh);
      boards.push(b);
      const mat = curtainMaterial();
      const c = new Mesh(this.curtainGeo, mat);
      c.position.set(x, 1.72, 0);
      c.renderOrder = 5;
      group.add(c);
      curtains.push(c);
      mats.push(mat);
    });
    const chevrons = new Mesh(this.chevronGeo, this.chevronMat);
    group.add(chevrons);
    const inst: Instance = { group, boardGroup, boards, curtains, mats, frameMats, boardMats, chevrons, gate: null, room: 1, k: 1, bias, askedAt: -1, resolvedAt: -1, resolvedReal: -1, todo: [] };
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
    inst.todo.length = 0;
    inst.group.position.set(0, 0, -g.s);
    for (const b of inst.boards) b.showIdle();
    inst.mats.forEach((m) => {
      m.uniforms.color.value.set(GATE.idle);
      m.uniforms.strength.value = 0.35;
      m.uniforms.flash.value = 0;
    });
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
    g.question.answers.forEach((a, i) => (inst.boards[i].next = a));
  }

  /** Durchgelaufen: gewähltes Tor grün oder rot, das richtige zusätzlich grün. */
  resolve(g: GateSlot) {
    const inst = this.find(g);
    if (!inst || !g.question) return;
    inst.resolvedAt = this.time;
    inst.resolvedReal = this.real;
    const ci = g.question.correctIndex;
    g.question.answers.forEach((a, i) => {
      const b = inst.boards[i];
      b.next = null;
      b.mesh.scale.y = 1;
      // die gewählte sofort, die richtige ein Bild später, die dritte wird nur abgedunkelt (kein neues Bild nötig)
      if (i === g.chosen) b.draw(a, g.correct ? 'good' : 'bad', g.correct ? 'good' : 'bad');
      else if (i === ci) inst.todo.push(() => b.draw(a, 'good', 'good'));
      else b.mat.color.setScalar(DIM);
      const m = inst.mats[i];
      if (i === g.chosen) m.uniforms.color.value.set(g.correct ? GATE.good : GATE.bad);
      else if (i === ci) m.uniforms.color.value.set(GATE.good);
    });
  }

  /** Großbuchstabenhöhe der kleinsten Schrift auf den Tafeln eines Tores (Meter, ohne Vergrößerung). */
  private cap(inst: Instance) {
    return Math.min(...inst.boards.map((b) => b.cap));
  }

  /**
   * Vergrößerung bei Kameraabstand depth: ab ~46 m voll, bis 10 m vor der Kamera wieder Originalgröße. Die Tafeln
   * werden beim Näherkommen trotzdem stetig größer im Bild (nur langsamer als ohne), wirken also nicht „angeheftet“.
   */
  private wantScale(inst: Instance, depth: number) {
    return 1 + (inst.room - 1) * smoothstep(10, 46, depth);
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
   */
  update(dt: number, playerS: number, cameraS = playerS - 9, realDt = dt) {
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
      const passed = inst.resolvedReal >= 0 ? 1 - smoothstep(0.3, 0.75, this.real - inst.resolvedReal) : 1;
      const fade = Math.min(near, passed);
      // Leuchttafeln haben keinen Dunst: ganz hinten sanft einblenden statt aufploppen
      const far = 1 - smoothstep(VIEW_AHEAD - 45, VIEW_AHEAD - 5, depth);
      inst.group.visible = fade > 0.005;
      for (const m of inst.frameMats) m.opacity = fade;
      for (const m of inst.boardMats) m.opacity = fade * far;
      for (const m of inst.mats) m.uniforms.fade.value = fade;
      if (!inst.group.visible) continue;
      inst.k = damp(inst.k, this.wantScale(inst, depth), 6, realDt);
      inst.boardGroup.scale.setScalar(inst.k);
      inst.bias.value = DEPTH_BIAS + Math.max(0, depth) * (1 - 1 / inst.k);
      if (inst.askedAt >= 0 && inst.resolvedAt < 0) this.turn(inst);
      const asked = inst.askedAt >= 0;
      inst.mats.forEach((m, i) => {
        m.uniforms.time.value = this.time + i * 0.3;
        const target = inst.resolvedAt >= 0 ? (i === g.chosen || (g.question && i === g.question.correctIndex) ? 1 : 0.25) : asked ? 1 : 0.35;
        m.uniforms.strength.value += (target - m.uniforms.strength.value) * Math.min(1, dt * 6);
        const since = inst.resolvedAt >= 0 ? this.time - inst.resolvedAt : -1;
        m.uniforms.flash.value = since >= 0 && (i === g.chosen || (g.question && i === g.question.correctIndex)) ? Math.max(0.25, 1 - since * 1.2) : 0;
      });
      inst.chevrons.visible = asked && inst.resolvedAt < 0;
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

  /** Zwei Tore vorab anlegen (mehr sind nie gleichzeitig in Sicht) – für Shader und Texturen vor dem ersten Lauf. */
  warm(): Group {
    const g = new Group();
    for (let i = 0; i < 2; i++) g.add(this.make().group);
    return g;
  }

  /** Alle Tafel-Texturen (zum Hochladen vor dem ersten Lauf). */
  textures(): Texture[] {
    return [this.idle, ...this.pool.flatMap((p) => p.boards.map((b) => b.tex))];
  }
}
