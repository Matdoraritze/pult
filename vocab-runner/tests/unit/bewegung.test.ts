// Bewegungen aller Figuren: jede Haltung gültig, Füße nie im Boden, keine Sprünge zwischen zwei Bildern – auch nicht
// beim Wechsel zwischen Laufen, Springen, Rutschen und Sturz, bei Gesten und bei jeder Bildrate.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../src/game/characters';
import { Runner } from '../../src/game/runner';
import { GameSim } from '../../src/game/sim';
import { Motion, type Gesture, type MotionInput } from '../../src/game/view/figur/bewegung';
import { decodeFigure } from '../../src/game/view/figur/datei';
import { BONE_INDEX, Rig } from '../../src/game/view/figur/skelett';

const root = new URL('../../src/', import.meta.url).pathname;
async function rigOf(id: string) {
  const buf = readFileSync(`${root}game/assets/figuren/${id}.fig`);
  return new Rig((await decodeFigure(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer)).head);
}

const RUN: MotionInput = { dt: 0, speed: 14, moving: 1, x: 0, y: 0, vx: 0, vy: 0, airborne: false, airTime: 0, fastFall: false, sliding: false, slideLeft: 0, crashT: -1, over: false, relaxed: false, boost: 0 };

/** Beobachtet das Skelett von Bild zu Bild: gültige Drehungen, schnellstes Gelenk (°/s), schnellste Hüfte (m/s, samt Sprung), tiefster Fuß. */
class Watch {
  turn = { max: 0, at: '' };
  hips = { max: 0, at: '' };
  deep = 9;
  private last: number[][] = [];
  private y = NaN;
  constructor(private rig: Rig, private m: Motion) {}
  /** @param y Höhe der Figur im Raum; 0, wenn nur die Bewegung gegenüber der Flugbahn zählt */
  frame(dt: number, y: number, at: string) {
    this.rig.bones.forEach((b, i) => {
      const { x, y, z, w } = b.quaternion;
      if (!(Math.abs(Math.hypot(x, y, z, w) - 1) < 0.02)) throw new Error(`${b.name} ungültig: ${at}`);
      const p = this.last[i];
      if (p) {
        const v = (2 * Math.acos(Math.min(1, Math.abs(x * p[0] + y * p[1] + z * p[2] + w * p[3]))) * 180) / Math.PI / dt;
        if (v > this.turn.max) this.turn = { max: v, at: `${b.name} ${at}` };
      }
      this.last[i] = [x, y, z, w];
    });
    const h = this.rig.bones[BONE_INDEX.hips].position.y + y;
    const v = Math.abs(h - this.y) / dt;
    if (v > this.hips.max) this.hips = { max: v, at };
    this.y = h;
    for (const k of [0, 1]) this.deep = Math.min(this.deep, this.m.points[k].y + y);
  }
}

describe('Bewegungen', () => {
  it.each(CHARACTERS.map((c) => c.id))('%s: ein ganzer Lauf mit Sprüngen, Rutschen, Spurwechseln und Gesten', async (id) => {
    const rig = await rigOf(id);
    const acts = ['jump', 'left', 'slide', 'right', 'jump', 'slide', 'right', 'jump', 'left', 'slide'] as const;
    const gestures: Gesture[] = ['fist', 'magnet', 'shield', 'double', 'boost', 'hammer', 'wrong', 'both', 'wave', 'leap', 'spin'];
    for (const fps of [30, 60, 120]) {
      const m = new Motion(rig);
      m.reset();
      const watch = new Watch(rig, m);
      const sim = new GameSim({ tempo: 'normal', interval: 10, seed: 5, quiz: { next: () => null, answered() {} } } as unknown as ConstructorParameters<typeof GameSim>[0]);
      const dt = 1 / fps;
      let steps = 0;
      for (let i = 0; i < 26 * fps; i++) {
        const t = i * dt;
        sim.spawner.obstacles.length = 0;
        const crashed = t > 24 && t < 25.4;
        if (!crashed && i % Math.round(0.9 * fps) === 0) sim.input(acts[Math.round(t / 0.9) % acts.length]);
        if (i % Math.round(2.3 * fps) === Math.round(0.4 * fps)) m.play(gestures[Math.floor(t / 2.3) % gestures.length]);
        if (i % Math.round(0.55 * fps) === 0) m.coin(Math.sin(t * 5));
        sim.step(dt);
        sim.events.length = 0;
        const r = sim.runner;
        m.update({ ...RUN, dt, speed: sim.speed, x: r.x, y: r.y, vx: r.vx, vy: r.vy, airborne: r.airborne && !crashed, airTime: r.airTime, fastFall: r.fastFall, sliding: r.sliding && !crashed, slideLeft: r.slideLeft, crashT: crashed ? t - 24 : -1 });
        if (m.step) steps++;
        watch.frame(dt, r.y, `bei ${t.toFixed(2)} s, ${fps} Bilder/s`);
      }
      // Ein Aufprall geht schnell, aber nichts klappt in einem Bild um
      expect(watch.turn.max, watch.turn.at).toBeLessThan(3200);
      expect(watch.hips.max, `Hüfte ${watch.hips.at}`).toBeLessThan(9.5);
      expect(watch.deep, 'Fuß im Boden').toBeGreaterThan(0.02);
      expect(steps).toBeGreaterThan(40);
    }
  });

  it('Rutschen gleich nach der Landung und Springen aus dem Rutschen gehen fließend ineinander über', async () => {
    const rig = await rigOf('juna');
    for (const wait of [0.01, 0.04, 0.07, 0.1, 0.15, 0.25, 0.4]) {
      const m = new Motion(rig);
      const r = new Runner();
      const watch = new Watch(rig, m);
      const dt = 1 / 120;
      let since = -1;
      let again = false;
      for (let i = 0; i < 400; i++) {
        if (i === 60) r.input('jump');
        r.update(dt);
        for (const e of r.events) if (e === 'land' && since < 0) since = 0;
        r.events.length = 0;
        if (since >= 0) {
          since += dt;
          if (since > wait && since - dt <= wait) r.input('slide');
          if (since > wait + 0.2 && !again) {
            again = true;
            r.input('jump');
          }
        }
        m.update({ ...RUN, dt, x: r.x, y: r.y, vx: r.vx, vy: r.vy, airborne: r.airborne, airTime: r.airTime, fastFall: r.fastFall, sliding: r.sliding, slideLeft: r.slideLeft });
        if (i > 2) watch.frame(dt, 0, `${wait} s nach der Landung, Bild ${i}`);
      }
      expect(again).toBe(true);
      expect(watch.turn.max, watch.turn.at).toBeLessThan(3200);
      expect(watch.hips.max, `Hüfte ${watch.hips.at}`).toBeLessThan(7.5);
    }
  });

  it('Freudensprung ist nur Zier: Er hebt die Figur, und beim Springen klingt er weich aus', async () => {
    const m = new Motion(await rigOf('juna'));
    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) m.update({ ...RUN, dt });
    m.play('leap');
    let high = 0;
    let last = 0;
    let jump = 0;
    const next = (p: Partial<MotionInput> = {}) => {
      m.update({ ...RUN, dt, ...p });
      high = Math.max(high, m.lift);
      jump = Math.max(jump, Math.abs(m.lift - last));
      last = m.lift;
    };
    for (let i = 0; i < 25; i++) next();
    expect(high).toBeGreaterThan(0.4);
    for (let i = 0; i < 20; i++) next({ airborne: true, airTime: i * dt, y: 0.4, vy: 3 });
    expect(m.lift).toBeLessThan(0.02);
    expect(jump).toBeLessThan(0.12);
  });

  it('ein Bild ohne vergangene Zeit ändert nichts – auch ein eben begonnener Sprung geht nicht verloren', async () => {
    const r = new Runner();
    r.input('jump');
    r.update(0);
    expect(r.airborne).toBe(true);
    let top = 0;
    for (let i = 0; i < 20; i++) {
      r.update(1 / 60);
      top = Math.max(top, r.y);
    }
    expect(top).toBeGreaterThan(1.2);

    const rig = await rigOf('lia');
    const m = new Motion(rig);
    for (let i = 0; i < 40; i++) m.update({ ...RUN, dt: 1 / 60 });
    const before = rig.bones.map((b) => b.quaternion.toArray());
    m.update({ ...RUN, dt: 0 });
    rig.bones.forEach((b, i) => b.quaternion.toArray().forEach((v, k) => expect(v).toBeCloseTo(before[i][k], 4)));
  });
});
