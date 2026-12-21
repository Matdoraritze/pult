// Die drei Antworttore: ein Portal über allen Spuren mit Anzeigetafeln (wie am Bahnsteig) und Lichtvorhängen.
// Die Tafeln sind Teil der Welt (Perspektive, Nebel, Verdeckung); der Text wird scharf auf Canvas gesetzt.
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
} from 'three';
import { KEEP_BEHIND, LANE_X } from '../config';
import type { GateSlot } from '../quiz';
import { smoothstep } from '../util';
import { GeoBuilder, rotZ } from './builder';
import { GATE, METAL } from './palette';

export const BOARD_W = 2.36;
export const BOARD_H = 1.12;
export const BOARD_Y = 4.36;
const CW = 768;
const CH = Math.round((CW * BOARD_H) / BOARD_W);

function frameGeometry() {
  const lit = new GeoBuilder();
  const glow = new GeoBuilder();
  for (const side of [-1, 1]) {
    const x = side * 4.12;
    lit.box(x, 0, 0, 0.44, 5.25, 0.56, GATE.frame, { ao: 0.78, top: GATE.frameDark });
    lit.box(x, 0, 0, 0.7, 0.18, 0.8, METAL.dark);
    glow.quad(x - side * 0.225, 2.2, 0, 0, 0, side * 0.06, 0, 1.9, 0, 0xdff4ff);
  }
  for (const x of [-1.25, 1.25]) {
    lit.box(x, 0.0, 0, 0.11, 3.42, 0.2, GATE.frame, { ao: 0.85 });
    glow.quad(x, 1.75, 0.105, 0.022, 0, 0, 0, 1.55, 0, 0xdff4ff);
  }
  // Querträger, oberer Abschluss, Tafelrückseiten
  lit.box(0, 3.42, 0, 8.7, 0.34, 0.56, GATE.frame, { top: 0xf1f3f5, ao: 0.9 });
  lit.box(0, 5.12, 0, 8.7, 0.22, 0.5, GATE.frame, { top: 0xf1f3f5 });
  for (const x of LANE_X) {
    lit.box(x, BOARD_Y - BOARD_H / 2 - 0.06, -0.06, BOARD_W + 0.1, BOARD_H + 0.12, 0.12, GATE.boardEdge, { m: rotZ(0) });
  }
  // Leuchtband an der Unterkante des Trägers
  glow.quad(0, 3.415, 0.1, 4.2, 0, 0, 0, 0, 0.03, 0xffffff);
  return { lit: lit.build(), glow: glow.build() };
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

export interface BoardStyle {
  bg: string;
  fg: string;
  edge: string;
}

const STYLE: Record<'idle' | 'active' | 'good' | 'bad' | 'dim', BoardStyle> = {
  idle: { bg: '#0f1828', fg: '#5d6a82', edge: '#26324a' },
  active: { bg: '#0f1828', fg: '#ffffff', edge: '#2f3d58' },
  good: { bg: '#1e8c4a', fg: '#ffffff', edge: '#2fb764' },
  bad: { bg: '#b3261e', fg: '#ffffff', edge: '#d9473d' },
  dim: { bg: '#0d1422', fg: '#7c879b', edge: '#1f2a3d' },
};

/** Größte Schrift, mit der der Text auf die Tafel passt (eine oder zwei Zeilen). */
export function fitLines(measure: (text: string, size: number) => number, text: string, maxW: number, maxH: number) {
  const maxSize = Math.floor(maxH * 0.5);
  let one = 0;
  for (let s = maxSize; s >= 30; s -= 2) {
    if (measure(text, s) <= maxW) {
      one = s;
      break;
    }
  }
  let two = 0;
  let split: [string, string] | null = null;
  const words = text.split(' ');
  if (words.length > 1) {
    let bestW = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      const w = Math.max(measure(a, 100), measure(b, 100));
      if (w < bestW) {
        bestW = w;
        split = [a, b];
      }
    }
    if (split) {
      const lim = Math.floor((maxH * 0.86) / 2.1);
      for (let s = lim; s >= 28; s -= 2) {
        if (measure(split[0], s) <= maxW && measure(split[1], s) <= maxW) {
          two = s;
          break;
        }
      }
    }
  }
  if (split && two > one * 1.2) return { lines: split, size: two };
  if (one) return { lines: [text], size: one };
  if (split && two) return { lines: split, size: two };
  return { lines: [text], size: 30, squeeze: true };
}

class Board {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly tex: CanvasTexture;
  readonly mesh: Mesh;
  /** Schriftgröße relativ zur Tafelhöhe (für die Lesbarkeitsschätzung). */
  textScale = 0.4;

  constructor(private font: string, geo: PlaneGeometry, anisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CW;
    this.canvas.height = CH;
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new CanvasTexture(this.canvas);
    this.tex.colorSpace = SRGBColorSpace;
    this.tex.anisotropy = anisotropy;
    this.tex.minFilter = LinearMipmapLinearFilter;
    this.mesh = new Mesh(geo, new MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.draw(null, 'idle');
  }

  draw(text: string | null, style: keyof typeof STYLE, mark?: 'good' | 'bad') {
    const g = this.ctx;
    const s = STYLE[style];
    g.clearRect(0, 0, CW, CH);
    const r = 26;
    g.fillStyle = s.bg;
    g.beginPath();
    g.roundRect(0, 0, CW, CH, r);
    g.fill();
    // feine Kante + oberer Glanz
    g.strokeStyle = s.edge;
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(5, 5, CW - 10, CH - 10, r - 4);
    g.stroke();
    const sheen = g.createLinearGradient(0, 0, 0, CH * 0.5);
    sheen.addColorStop(0, 'rgba(255,255,255,0.07)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sheen;
    g.fillRect(8, 8, CW - 16, CH * 0.5);
    g.fillStyle = s.fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!text) {
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.arc(CW / 2 + i * 54, CH / 2, 11, 0, Math.PI * 2);
        g.fill();
      }
      this.tex.needsUpdate = true;
      return;
    }
    const padX = mark ? 150 : 70;
    const measure = (t: string, size: number) => {
      g.font = `700 ${size}px ${this.font}`;
      return g.measureText(t).width;
    };
    const fit = fitLines(measure, text, CW - padX * 2, CH - 60);
    g.font = `700 ${fit.size}px ${this.font}`;
    const cx = mark ? CW / 2 + 36 : CW / 2;
    const lh = fit.size * 1.08;
    const y0 = CH / 2 - ((fit.lines.length - 1) * lh) / 2 + fit.size * 0.04;
    fit.lines.forEach((line, i) => {
      if (fit.squeeze) {
        const w = g.measureText(line).width;
        const k = Math.min(1, (CW - padX * 2) / w);
        g.save();
        g.translate(cx, y0 + i * lh);
        g.scale(k, 1);
        g.fillText(line, 0, 0);
        g.restore();
      } else g.fillText(line, cx, y0 + i * lh);
    });
    if (mark) {
      // Haken oder Kreuz links
      const mx = 92, my = CH / 2, k = 34;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 16;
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
    this.textScale = (fit.size * fit.lines.length) / CH;
    this.tex.needsUpdate = true;
  }
}

interface Instance {
  group: Group;
  boards: Board[];
  curtains: Mesh[];
  mats: ShaderMaterial[];
  /** Rahmen und Tafeln: werden ausgeblendet, wenn die Kamera das Tor erreicht (sonst verdecken sie die Figur). */
  fadeMats: Material[];
  chevrons: Mesh;
  gate: GateSlot | null;
  askedAt: number;
  resolvedAt: number;
  /** Echtzeit der Auswertung (läuft auch in der Zeitlupe normal weiter). */
  resolvedReal: number;
}

export class Gates {
  readonly group = new Group();
  private pool: Instance[] = [];
  private time = 0;
  private real = 0;
  private frameLit;
  private frameGlow;
  private boardGeo = new PlaneGeometry(BOARD_W, BOARD_H);
  private curtainGeo = new PlaneGeometry(2.26, 3.3);
  private chevronMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  private chevronGeo: BufferGeometry;

  constructor(
    litMat: MeshLambertMaterial,
    glowMat: Material,
    private font: string,
    private anisotropy: number,
  ) {
    const f = frameGeometry();
    this.frameLit = new Mesh(f.lit, litMat);
    this.frameGlow = new Mesh(f.glow, glowMat);
    this.chevronGeo = Gates.chevrons();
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
    const fadeMats: Material[] = [];
    for (const src of [this.frameLit, this.frameGlow]) {
      const m = src.clone();
      m.material = (src.material as Material).clone();
      m.material.transparent = true;
      fadeMats.push(m.material);
      group.add(m);
    }
    const boards: Board[] = [];
    const curtains: Mesh[] = [];
    const mats: ShaderMaterial[] = [];
    LANE_X.forEach((x) => {
      const b = new Board(this.font, this.boardGeo, this.anisotropy);
      b.mesh.position.set(x, BOARD_Y, 0.02);
      b.mesh.rotation.x = -0.09;
      (b.mesh.material as Material).transparent = true;
      fadeMats.push(b.mesh.material as Material);
      group.add(b.mesh);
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
    chevrons.material.side = DoubleSide;
    group.add(chevrons);
    const inst: Instance = { group, boards, curtains, mats, fadeMats, chevrons, gate: null, askedAt: -1, resolvedAt: -1, resolvedReal: -1 };
    this.pool.push(inst);
    return inst;
  }

  private find(g: GateSlot) {
    return this.pool.find((p) => p.gate === g) ?? null;
  }

  /** Tor kommt in Sicht: Gerüst aufstellen, Tafeln noch leer. */
  arm(g: GateSlot) {
    const inst = this.pool.find((p) => !p.gate) ?? this.make();
    inst.gate = g;
    inst.askedAt = -1;
    inst.resolvedAt = -1;
    inst.resolvedReal = -1;
    inst.group.position.set(0, 0, -g.s);
    inst.boards.forEach((b) => {
      b.draw(null, 'idle');
      b.mesh.scale.set(1, 1, 1);
    });
    inst.mats.forEach((m) => {
      m.uniforms.color.value.set(GATE.idle);
      m.uniforms.strength.value = 0.35;
      m.uniforms.flash.value = 0;
    });
    this.group.add(inst.group);
  }

  /** Frage erscheint: Antworten auf die Tafeln (kurzes Umklappen). */
  ask(g: GateSlot) {
    const inst = this.find(g);
    if (!inst || !g.question) return;
    inst.askedAt = this.time;
    g.question.answers.forEach((a, i) => inst.boards[i].draw(a, 'active'));
  }

  /** Durchgelaufen: gewähltes Tor grün oder rot, das richtige zusätzlich grün. */
  resolve(g: GateSlot) {
    const inst = this.find(g);
    if (!inst || !g.question) return;
    inst.resolvedAt = this.time;
    inst.resolvedReal = this.real;
    const ci = g.question.correctIndex;
    g.question.answers.forEach((a, i) => {
      if (i === g.chosen) inst.boards[i].draw(a, g.correct ? 'good' : 'bad', g.correct ? 'good' : 'bad');
      else if (i === ci) inst.boards[i].draw(a, 'good', 'good');
      else inst.boards[i].draw(a, 'dim');
      const m = inst.mats[i];
      if (i === g.chosen) m.uniforms.color.value.set(g.correct ? GATE.good : GATE.bad);
      else if (i === ci) m.uniforms.color.value.set(GATE.good);
    });
  }

  /** Geschätzte Höhe der Schrift auf dem Bildschirm (CSS-Pixel) – fürs Ausblenden der Hilfszeile oben. */
  textPixels(g: GateSlot, depth: number, fovDeg: number, viewportH: number): number {
    const inst = this.find(g);
    if (!inst) return 0;
    const minScale = Math.min(...inst.boards.map((b) => b.textScale));
    const worldText = BOARD_H * minScale * 0.72;
    return (worldText / (2 * Math.max(0.1, depth) * Math.tan((fovDeg * Math.PI) / 360))) * viewportH;
  }

  /**
   * @param cameraS  Position der Kamera auf der Strecke: Tore kurz vor der Kamera werden ausgeblendet,
   *                 damit sie nach dem Durchlaufen nicht die Figur verdecken.
   */
  /**
   * @param dt      Spielzeit (in der Zeitlupe langsamer)
   * @param realDt  Echtzeit – für das Ausblenden nach dem Durchlaufen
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
        continue;
      }
      // Ausblenden, bevor die Kamera die Tafeln erreicht – und kurz nach dem Durchlaufen (gerade in der Zeitlupe
      // sollen sie nicht groß im Bild hängen, dann gehört der Blick der Lernkarte und der Figur)
      const near = smoothstep(3.2, 8.2, g.s - cameraS);
      const passed = inst.resolvedReal >= 0 ? 1 - smoothstep(0.3, 0.75, this.real - inst.resolvedReal) : 1;
      const fade = Math.min(near, passed);
      inst.group.visible = fade > 0.005;
      for (const m of inst.fadeMats) m.opacity = fade;
      for (const m of inst.mats) m.uniforms.fade.value = fade;
      if (!inst.group.visible) continue;
      // Umklappen beim Erscheinen der Frage
      if (inst.askedAt >= 0) {
        inst.boards.forEach((b, i) => {
          const t = this.time - inst.askedAt - i * 0.07;
          const k = t < 0 ? 1 : t < 0.12 ? 1 - smoothstep(0, 0.12, t) : t < 0.26 ? smoothstep(0.12, 0.26, t) : 1;
          b.mesh.scale.y = Math.max(0.02, k);
        });
      }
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

  /** Für die Vorab-Übersetzung der Shader. */
  warm(): Group {
    const inst = this.make();
    return inst.group;
  }
}
