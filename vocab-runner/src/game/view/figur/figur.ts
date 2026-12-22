// Die Spielfigur: lädt Netz und Texturen, bewegt das Skelett und zeigt Glanz, Augen und Schutzflimmern.
import { Group, SkinnedMesh, Vector3 } from 'three';
import { DEFAULT_CHARACTER } from '../../characters';
import { damp } from '../../util';
import { CAST_MOVING } from '../shadows';
import { Motion, type Gesture, type MotionInput } from './bewegung';
import { hasFigure, loadFigure, type FigureData } from './datei';
import { figureMaterial, figureUniforms } from './material';
import { Rig } from './skelett';

export interface CharacterInput extends MotionInput {
  /** nach einem Sturz kurz unverwundbar: Figur flimmert */
  ghost: boolean;
  /** Aufhelllicht von vorn, 0–1 (Menü: Die Kamera schaut gegen die Sonne) */
  fill: number;
}

export class Character {
  readonly mesh = new Group();
  readonly u = figureUniforms();
  private readonly material = figureMaterial(this.u);
  private data: FigureData | null = null;
  private body: SkinnedMesh | null = null;
  motion: Motion | null = null;
  /** gewählte Figur (evtl. noch im Laden) */
  lookId = '';
  /** Kantenlänge der Texturen */
  private size = 1024;
  /** fertig, sobald feststeht, ob die gewählte Figur zu sehen ist */
  ready: Promise<boolean> = Promise.resolve(false);
  /** ruhiger goldener Saum während einer goldenen Serie (0–1) */
  shine = 0;
  private pop = 0;
  private flash = 0;
  private time = 0;

  constructor() {
    this.mesh.name = 'figur';
  }

  /** Figur wechseln. Die bisherige bleibt sichtbar, bis die neue geladen ist. Ergebnis: Ist die neue zu sehen? */
  setLook(id: string): Promise<boolean> {
    if (!hasFigure(id)) id = DEFAULT_CHARACTER;
    if (id === this.lookId) return this.ready;
    this.lookId = id;
    this.ready = this.load(id).then(
      () => this.data?.id === id,
      (err) => this.missing(id, err),
    );
    return this.ready;
  }

  /** Schärfe der Texturen. Soll sie steigen, lädt die gewählte Figur nach; die bisherige bleibt so lange stehen. */
  async setSize(size: number) {
    const finer = size > this.size;
    this.size = size;
    if (finer && this.lookId) await this.load(this.lookId).catch(() => {}); // ohne Netz bleibt es bei der gröberen
  }

  /** Dateien nicht erreichbar (ohne Netz und noch nie angesehen): bei der bisherigen Figur bleiben, später erneut versuchen. */
  private async missing(id: string, err: unknown): Promise<boolean> {
    if (this.lookId !== id) return false;
    this.lookId = this.data?.id ?? '';
    if (this.data) return false;
    // noch gar keine Figur da: Die erste liegt immer im Speicher
    if (id === DEFAULT_CHARACTER) throw err;
    await this.setLook(DEFAULT_CHARACTER);
    return false;
  }

  private async load(id: string) {
    const { size } = this;
    const d = await loadFigure(id, size);
    const same = this.data?.id === id;
    if (id !== this.lookId || (same && size < this.size)) {
      d.dispose(); // inzwischen eine andere gewählt oder schon schärfer da
      return;
    }
    const rig = new Rig(d.head);
    const swap = this.body && !same;
    const m = new SkinnedMesh(d.geometry, this.material);
    m.add(rig.root);
    m.skeleton = rig.skeleton;
    m.bindMatrix.makeScale(d.head.scale, d.head.scale, d.head.scale).setPosition(...d.head.lo);
    m.frustumCulled = false;
    m.layers.enable(CAST_MOVING);
    this.u.uMapC.value = d.color;
    this.u.uMapN.value = d.relief;
    this.u.uMapP.value = d.params;
    const e = d.head.eye;
    if (e) {
      this.u.uEye.value.set(e.iris, e.pupil, 0, 0);
      this.u.uIris.value.fromArray(e.color);
      this.u.uLid.value.fromArray(e.lid);
    }
    if (this.motion) this.motion.setRig(rig);
    else this.motion = new Motion(rig);
    if (this.body) {
      this.mesh.remove(this.body);
      this.body.skeleton.dispose();
    }
    this.data?.dispose();
    this.data = d;
    this.body = m;
    this.mesh.add(m);
    if (swap) this.pop = this.flash = 1;
  }

  /** Lichtsaum in einer Farbe aufblitzen lassen (Power-ups, Münzen, richtige Antworten). */
  glow(r: number, g: number, b: number, strength = 1) {
    if (strength < this.flash * 0.9) return;
    this.u.uGlow.value.set(r, g, b, 0);
    this.flash = strength;
  }

  play(g: Gesture) {
    this.motion?.play(g);
  }

  /** so hoch trägt ein Freudensprung die Figur gerade über ihre Bahn */
  get lift() {
    return this.motion?.lift ?? 0;
  }

  update(p: CharacterInput) {
    this.time += p.dt;
    this.pop = damp(this.pop, 0, 7, p.dt);
    this.flash = Math.max(0, this.flash - p.dt * (1.1 + this.flash * 1.4));
    const u = this.u;
    if (this.flash > 0 && this.pop > 0.3) u.uGlow.value.set(1, 1, 1, 0);
    u.uGlow.value.w = this.flash;
    const s = this.shine * (0.2 + 0.06 * Math.sin(this.time * 5));
    if (s > this.flash) u.uGlow.value.set(1.0, 0.68, 0.18, s);
    u.uFill.value.setRGB(0.95, 0.88, 0.82).multiplyScalar(p.fill);
    u.uGhost.value = p.ghost ? 0.32 + 0.3 * Math.sin(this.time * 21) : 0;
    const m = this.motion;
    if (!m) return;
    m.update(p);
    u.uEye.value.z = m.gaze.lid;
    u.uGaze.value.set(m.gaze.x, m.gaze.y, 0, 0);
    // beim Wechsel kurz federnd hereinwachsen
    const k = 1 - 0.22 * this.pop * Math.cos(this.pop * 9);
    this.mesh.scale.set(k, k, k);
  }

  /** Punkt an der Figur (0/1 Schuhe, 2/3 Hände, 4 Kopf) in den Koordinaten der Strecke. */
  point(i: number, out: Vector3): Vector3 {
    if (!this.motion) return out.copy(this.mesh.position).setY(this.mesh.position.y + 0.9);
    return out.copy(this.motion.points[i]).add(this.mesh.position);
  }
}
