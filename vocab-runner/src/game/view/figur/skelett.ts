// Skelett aller Figuren. Die Reihenfolge der Knochen muss zu grafik/figur/gelenke.py passen.
// „Halbe“ Gelenke (…H) drehen nur halb so weit mit: So knicken Schulter, Ellbogen, Hüfte und Knie weich ein.
import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';

const SIDE = ['clav', 'armH', 'arm', 'foreH', 'fore', 'hand', 'legH', 'leg', 'shinH', 'shin', 'foot', 'toe'] as const;
export type SideBone = (typeof SIDE)[number];
export const BONES: readonly string[] = ['root', 'hips', 'spine', 'chest', 'neck', 'head', ...SIDE.map((b) => b + 'L'), ...SIDE.map((b) => b + 'R'), 'pack', 't1', 't2', 't3'];
export const BONE_INDEX: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b, i]));

const PARENT: Record<string, string> = { hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', pack: 'chest' };
const SIDE_PARENT: Record<SideBone, string> = { clav: 'chest', armH: 'clav', arm: 'clav', foreH: 'arm', fore: 'arm', hand: 'fore', legH: 'hips', leg: 'hips', shinH: 'leg', shin: 'leg', foot: 'shin', toe: 'foot' };
for (const s of ['L', 'R']) for (const b of SIDE) PARENT[b + s] = SIDE_PARENT[b] === 'chest' || SIDE_PARENT[b] === 'hips' ? SIDE_PARENT[b] : SIDE_PARENT[b] + s;

/** Kopf der Figurendatei (siehe grafik/figur/backen.py). */
export interface FigureHeader {
  name: string;
  lo: [number, number, number];
  scale: number;
  bones: string[];
  joints: [number, number, number][];
  /** schwingende Teile: Kapuze, Pferdeschwanz, Schweif, Antenne … */
  dangle: { parent: [string, string, string]; tip: [number, number, number]; stiff: number[]; damp: number[]; gain: number[] };
  eye: { iris: number; pupil: number; color: number[]; lid: number[] } | null;
  height: number;
  vertices: number;
  indices: number;
  vbytes: number;
  ibytes: number;
}

const DOWN = new Vector3(0, -1, 0);

export class Rig {
  readonly bones: Bone[];
  readonly skeleton: Skeleton;
  readonly root: Bone;
  /** Gelenkpunkte und Drehungen der Grundhaltung */
  readonly joint: Vector3[];
  readonly bind: Quaternion[];
  /** Drehung der Haut zwischen Nachbarknochen in der Grundhaltung (für die halben Gelenke) */
  readonly half: Record<string, Quaternion> = {};
  readonly thigh: number;
  readonly shin: number;

  constructor(readonly head: FigureHeader) {
    const J = (this.joint = head.joints.map((p) => new Vector3(...p)));
    const at = (b: string) => J[BONE_INDEX[b]];
    const aim = (a: string, b: string) => new Quaternion().setFromUnitVectors(DOWN, at(b).clone().sub(at(a)).normalize());
    const bind = (this.bind = BONES.map(() => new Quaternion()));
    for (const s of ['L', 'R']) {
      const set = (b: string, q: Quaternion) => bind[BONE_INDEX[b + s]].copy(q);
      const arm = aim('arm' + s, 'fore' + s);
      const fore = aim('fore' + s, 'hand' + s);
      const leg = aim('leg' + s, 'shin' + s);
      const shin = aim('shin' + s, 'foot' + s);
      set('arm', arm);
      set('foreH', arm);
      set('fore', fore);
      set('hand', fore);
      set('leg', leg);
      set('shinH', leg);
      set('shin', shin);
      this.half['armH' + s] = arm.clone().invert();
      this.half['foreH' + s] = fore.clone().invert().multiply(arm);
      this.half['legH' + s] = leg.clone().invert();
      this.half['shinH' + s] = shin.clone().invert().multiply(leg);
    }
    const parent = { ...PARENT, t1: head.dangle.parent[0], t2: head.dangle.parent[1], t3: head.dangle.parent[2] } as Record<string, string>;
    this.bones = BONES.map((n) => {
      const b = new Bone();
      b.name = n;
      return b;
    });
    this.root = this.bones[0];
    const inv: Matrix4[] = [];
    const one = new Vector3(1, 1, 1);
    BONES.forEach((n, i) => {
      const p = parent[n];
      const b = this.bones[i];
      if (p) {
        const k = BONE_INDEX[p];
        this.bones[k].add(b);
        b.position.copy(J[i]).sub(J[k]).applyQuaternion(bind[k].clone().invert());
        b.quaternion.copy(bind[k]).invert().multiply(bind[i]);
      } else b.position.copy(J[i]);
      inv.push(new Matrix4().compose(J[i], bind[i], one).invert());
    });
    this.skeleton = new Skeleton(this.bones, inv);
    this.thigh = at('legR').distanceTo(at('shinR'));
    this.shin = at('shinR').distanceTo(at('footR'));
  }

  get(name: string): Bone {
    return this.bones[BONE_INDEX[name]];
  }
}
