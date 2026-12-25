// Der Ghost: ein früherer Lauf als durchscheinende, eisblaue Figur. Gleiche Bewegungen wie die Spielfigur, aber ohne
// Farbe, ohne Schatten und ohne Berührung – so ist er mit nichts auf der Strecke zu verwechseln.
import { CustomBlending, Group, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SkinnedMesh } from 'three';
import { DEFAULT_CHARACTER } from '../characters';
import type { GhostPlayer } from '../ghost';
import { clamp, damp, smoothstep } from '../util';
import { Motion } from './figur/bewegung';
import { decodeFigure, fetchFigure, hasFigure } from './figur/datei';
import { Rig } from './figur/skelett';
import { BEND_GLSL, FOG_GLSL, LIGHT_GLSL, register, shared } from './shading';

const VERTEX = /* glsl */ `
${BEND_GLSL}
${FOG_GLSL}
#include <skinning_pars_vertex>
varying vec3 vW, vP, vN;
void main() {
  mat4 m = getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w;
  vec4 w = m * (bindMatrix * vec4(position.xyz, 1.0));
  vW = w.xyz;
  vP = bendWorld(w.xyz);
  vFog = fogAt(vP, vW);
  vN = mat3(m) * normal.xyz;
  gl_Position = project(vP);
}`;

function ghostMaterial(u: Record<string, { value: number }>): ShaderMaterial {
  return register(
    new ShaderMaterial({
      uniforms: shared(u),
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
${LIGHT_GLSL}
varying vec4 vFog;
varying vec3 vW, vP, vN;
uniform float uShow;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vP);
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 1.7);
  float up = 0.5 + 0.5 * n.y;
  // feine Lichtlinien wandern nach oben: Er lebt, ist aber nicht aus Fleisch und Blut
  float line = smoothstep(0.35, 0.5, abs(fract(vW.y * 9.0 - uTime * 0.7) - 0.5)) * 0.16;
  // innen kräftiges Blau, außen ein heller Rand: Das bleibt vor hellem Schotter ebenso lesbar wie bei Nacht
  vec3 ice = mix(vec3(0.05, 0.24, 0.85), vec3(0.62, 0.92, 1.0), smoothstep(0.3, 0.85, rim + up * 0.1));
  float a = clamp(0.5 + 0.45 * rim + line, 0.0, 0.94) * uShow * (1.0 - vFog.a);
  vec3 c = finish(ice * (0.5 + 0.9 * rim + line)).rgb;
  gl_FragColor = vec4(c * a, a);
}`,
    }),
  );
}

/** Nur die Tiefe: So scheint durch den Körper nicht der eigene Arm hindurch. */
const depthMaterial = () => register(new ShaderMaterial({ uniforms: shared(), colorWrite: false, vertexShader: VERTEX, fragmentShader: 'varying vec4 vFog; varying vec3 vW, vP, vN; void main() { gl_FragColor = vec4(1.0); }' }));

export class GhostFigure {
  readonly group = new Group();
  private readonly u = { uShow: { value: 0 } };
  private readonly body = ghostMaterial(this.u);
  private readonly depth = depthMaterial();
  private meshes: SkinnedMesh[] = [];
  private motion: Motion | null = null;
  private id = '';
  private show = 0;

  constructor() {
    this.group.name = 'ghost';
    this.group.visible = false;
  }

  /** Figur der Aufnahme laden; ist sie ohne Netz nicht zu haben, läuft die erste (die liegt immer im Vorrat). */
  async load(id: string): Promise<void> {
    if (!hasFigure(id)) id = DEFAULT_CHARACTER;
    if (id === this.id) return;
    let data: Awaited<ReturnType<typeof decodeFigure>>;
    try {
      data = await decodeFigure(await fetchFigure(id));
    } catch (err) {
      if (id === DEFAULT_CHARACTER) throw err;
      return this.load(DEFAULT_CHARACTER);
    }
    this.unload();
    this.id = id;
    const { head, geometry } = data;
    const rig = new Rig(head);
    this.motion = new Motion(rig);
    [this.depth, this.body].forEach((mat, i) => {
      const m = new SkinnedMesh(geometry, mat);
      if (!i) m.add(rig.root);
      m.skeleton = rig.skeleton;
      m.bindMatrix.makeScale(head.scale, head.scale, head.scale).setPosition(...head.lo);
      m.frustumCulled = false;
      // nach allem anderen, was durchsichtig ist
      m.renderOrder = 10 + i;
      this.group.add(m);
      this.meshes.push(m);
    });
  }

  private unload() {
    this.group.remove(...this.meshes);
    this.meshes[0]?.geometry.dispose();
    this.meshes[0]?.skeleton.dispose();
    this.meshes = [];
    this.motion = null;
    this.id = '';
  }

  hide() {
    this.group.visible = false;
    this.show = this.u.uShow.value = 0;
  }

  /**
   * @param dt     Spielzeit seit dem letzten Bild
   * @param player Lage der Spielfigur
   */
  update(dt: number, g: GhostPlayer, player: { x: number; P: number }) {
    const m = this.motion;
    if (!m) return;
    const r = g.runner;
    const ahead = g.P - player.P;
    // Hinter der Figur stünde er zwischen ihr und der Kamera, in ihr wäre er nur ein Flimmern: Dort ist er kaum zu sehen
    const inWay = (1 - smoothstep(0.9, 1.9, Math.abs(r.x - player.x))) * (1 - smoothstep(0.6, 1.8, ahead));
    const want = smoothstep(-3.6, -0.6, ahead) * (1 - 0.86 * inWay) * (1 - smoothstep(110, 140, ahead));
    this.show = damp(this.show, want, 9, dt);
    this.u.uShow.value = this.show;
    this.group.visible = this.show > 0.01;
    this.group.position.set(r.x, r.y, -g.P);
    const stopped = g.done || g.waiting;
    m.update({
      dt,
      speed: g.done ? 0 : g.waiting ? Math.min(12, Math.abs(r.vx) * 1.1) : g.speed,
      moving: stopped ? 0 : clamp(g.speed / 6, 0, 1),
      wait: stopped,
      x: r.x,
      y: r.y,
      vx: r.vx,
      vy: r.vy,
      airborne: r.airborne,
      airTime: r.airTime,
      fastFall: r.fastFall,
      sliding: r.sliding,
      slideLeft: r.slideLeft,
      crashT: g.crashT,
      over: g.done,
      relaxed: false,
      boost: 0,
    });
  }
}
