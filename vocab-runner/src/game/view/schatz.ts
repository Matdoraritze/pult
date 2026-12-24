// Schlüssel auf der Strecke und Truhen hinter den Toren (Schatzsuche).
import { Euler, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { LANE_X, VIEW_AHEAD } from '../config';
import type { Chest } from '../sim';
import type { KeyItem } from '../track';
import { clamp, smoothstep } from '../util';
import { Batch } from './batch';
import type { Halos } from './halos';
import { CHEST_HINGE, buildChest, buildKey, buildLid } from './models/schatz';
import type { PropMaterials } from './props';
import { Kit } from './world/kit';

const M = new Matrix4();
const N = new Matrix4();
const Q = new Quaternion();
const P = new Vector3();
const S = new Vector3();
const E = new Euler();
const FLY = 0.4;

/** Aufspringen des Deckels: schnell auf, leicht nachfedern (0–1) */
export function swing(t: number): number {
  if (t <= 0) return 0;
  return 1 - Math.exp(-t * 9) * Math.cos(t * 13);
}

export class TreasureItems {
  readonly group = new Group();
  private keys: Batch;
  private chest: Batch;
  private lid: Batch;
  private time = 0;
  private pops: { x: number; y: number; z: number; t: number }[] = [];
  /** Zeit seit Erscheinen und seit dem Öffnen (bzw. Rütteln) je Truhe */
  private born = new Map<number, number>();
  private touched = new Map<number, number>();

  constructor(
    mats: PropMaterials,
    private halos: Halos,
  ) {
    const make = (build: (k: Kit) => void, n: number) => {
      const k = new Kit(3, false);
      build(k);
      const far = new Kit(3, true);
      build(far);
      return new Batch([[k.g.build(), mats.solid]], n, far.g.build());
    };
    this.keys = make(buildKey, 6);
    this.chest = make(buildChest, 4);
    this.lid = make(buildLid, 4);
    this.group.add(...this.keys.meshes, ...this.chest.meshes, ...this.lid.meshes);
  }

  pop(k: KeyItem) {
    this.pops.push({ x: LANE_X[k.lane], y: k.y, z: -k.s, t: 0 });
  }

  clear() {
    this.pops.length = 0;
    this.born.clear();
    this.touched.clear();
  }

  update(dt: number, playerS: number, keys: readonly KeyItem[], chests: readonly Chest[], player: { x: number; y: number }) {
    this.time += dt;
    const t = this.time;
    for (const b of [this.keys, this.chest, this.lid]) b.begin();
    for (const k of keys) {
      if (k.taken || k.s > playerS + VIEW_AHEAD || k.s < playerS - 12) continue;
      const x = LANE_X[k.lane];
      const y = k.y + 0.12 + Math.sin(t * 2.2 + k.s) * 0.08;
      Q.setFromEuler(E.set(0, t * 1.9 + k.s, 0.32));
      this.keys.add(M.compose(P.set(x, y, -k.s), Q, S.setScalar(1.45)));
      const g = 0.75 + 0.25 * Math.sin(t * 5 + k.s);
      this.halos.add(x, y, -k.s - 0.3, 1.5, 1.0 * g, 0.62 * g, 0.16 * g);
      this.halos.add(x + 0.18, y + 0.32, -k.s + 0.12, 0.5 * g, 1.6 * g, 1.4 * g, 0.9 * g, 1);
    }
    this.pops = this.pops.filter((p) => (p.t += dt) < FLY);
    for (const p of this.pops) {
      const k = p.t / FLY;
      const e = 1 - (1 - k) * (1 - k);
      Q.setFromEuler(E.set(0, t * 2 + k * 10, 0.32 * (1 - k)));
      P.set(p.x + (player.x - p.x) * e, p.y + (player.y + 2.1 - p.y) * e + Math.sin(k * Math.PI) * 0.4, p.z + (-playerS - p.z) * e);
      this.keys.add(M.compose(P, Q, S.setScalar(1.45 * (1 - k * k * 0.7))));
      this.halos.add(P.x, P.y, P.z, 1.4 * (1 - k * 0.5), 1.4, 0.9, 0.25);
    }
    for (const c of chests) {
      const age = (this.born.get(c.id) ?? 0) + dt;
      this.born.set(c.id, age);
      let open = 0;
      let shake = 0;
      if (c.state !== 'shut') {
        const o = (this.touched.get(c.id) ?? 0) + dt;
        this.touched.set(c.id, o);
        if (c.state === 'open') open = swing(o);
        else shake = Math.sin(o * 46) * 0.07 * Math.exp(-o * 5);
      }
      // taucht mit kurzem Schwung aus dem Boden auf
      const k = clamp(age / 0.38, 0, 1);
      const up = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      const s = 1.3 * Math.max(0.01, up);
      const hop = c.state === 'open' ? 0.16 * Math.sin(Math.min(1, (this.touched.get(c.id) ?? 0) * 3) * Math.PI) : 0;
      Q.setFromEuler(E.set(0, shake, shake));
      M.compose(P.set(c.x, hop, -c.s), Q, S.setScalar(s));
      this.chest.add(M);
      N.makeRotationX(-1.95 * open).setPosition(0, CHEST_HINGE.y, CHEST_HINGE.z);
      this.lid.add(N.premultiply(M));
      if (c.state === 'open') {
        const g = smoothstep(0, 0.2, this.touched.get(c.id) ?? 0) * (0.85 + 0.15 * Math.sin(t * 7));
        this.halos.add(c.x, 0.95, -c.s, 1.9 * g, 1.5 * g, 0.98 * g, 0.3 * g);
        this.halos.add(c.x, 1.0, -c.s + 0.1, 1.2 * g, 1.8 * g, 1.4 * g, 0.7 * g, 1);
      } else if (c.hasKey) {
        const g = 0.5 + 0.2 * Math.sin(t * 6);
        this.halos.add(c.x, 0.5, -c.s + 0.55, 0.7, 1.0 * g, 0.66 * g, 0.2 * g);
      }
    }
    if (!chests.length && this.born.size) this.clear();
    for (const b of [this.keys, this.chest, this.lid]) b.end();
  }
}
