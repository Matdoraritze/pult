import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANE_X } from '../../src/game/config';
import { ECHO, Echo, FORCE, POWER_FORCE, STIR, STIRS, awakeAt, comboForce } from '../../src/game/view/echo';
import { FARTHEST, NEAREST, Tauben, flightAt, shyAt, troopAt } from '../../src/game/view/tauben';
import { Fx } from '../../src/game/view/fx';
import type { ChunkInfo } from '../../src/game/view/world/sequence';

const run = (e: Echo, seconds: number, streak = 0, boost = 0) => {
  for (let i = 0; i < seconds * 60; i++) e.update(1 / 60, streak, boost);
};
/** äußerer Rand der Spuren: halbe Spurbreite neben der äußersten Mitte */
const TRACK = LANE_X[2] + 1.25;

describe('Echo der Welt', () => {
  it('ein Stoß läuft von der Figur weg und klingt aus', () => {
    const e = new Echo();
    e.stir(2.5, -40, FORCE.land);
    e.update(1 / 60, 0, 0);
    expect(STIR[0].x).toBe(2.5);
    expect(STIR[0].y).toBe(-40);
    const [r, k] = [STIR[0].z, STIR[0].w];
    run(e, 0.5);
    expect(STIR[0].z).toBeGreaterThan(r + 8);
    expect(STIR[0].w).toBeLessThan(k);
    run(e, 4);
    // ganz still, damit der Shader ihn überspringt
    expect(STIR[0].w).toBe(0);
    expect(e.state.waves).toBe(0);
  });

  it('nie mehr als drei Stöße zugleich, der neueste steht vorn', () => {
    const e = new Echo();
    for (let i = 0; i < 20; i++) {
      e.stir(0, -i, 1);
      e.update(1 / 60, 0, 0);
      expect(STIR[0].y).toBe(-i);
    }
    expect(STIR).toHaveLength(STIRS);
    expect(e.state.waves).toBe(STIRS);
  });

  it('ohne Zufall: gleiche Ereignisse, gleiches Bild', () => {
    const play = () => {
      const e = new Echo();
      const out: number[] = [];
      for (let i = 0; i < 240; i++) {
        if (i % 40 === 0) e.stir(LANE_X[i % 3], -i, FORCE.jump);
        if (i % 25 === 0) e.spark(0.09);
        e.update(1 / 60, Math.floor(i / 60), i > 120 ? 1 : 0);
        out.push(...STIR[0].toArray(), ...ECHO.toArray());
      }
      return out;
    };
    expect(play()).toEqual(play());
  });

  it('wird mit der Serie wacher, schläft langsam wieder ein und bleibt immer in Grenzen', () => {
    expect(awakeAt(0)).toBe(0);
    expect(awakeAt(5)).toBeGreaterThan(awakeAt(2));
    expect(awakeAt(500)).toBeLessThanOrEqual(1);
    const e = new Echo();
    run(e, 3, 20);
    const top = e.awake;
    expect(top).toBeGreaterThan(0.8);
    run(e, 0.5, 0);
    expect(e.awake).toBeGreaterThan(top * 0.5);
    run(e, 8, 0);
    expect(e.awake).toBeLessThan(0.01);
    for (let i = 0; i < 50; i++) e.spark(1);
    expect(e.flash).toBe(1);
    run(e, 1);
    expect(e.flash).toBe(0);
  });

  it('steht im Stillstand still und beginnt jeden Lauf ruhig', () => {
    const e = new Echo();
    e.stir(0, 0, 1);
    e.update(1 / 60, 3, 1);
    const before = [...STIR[0].toArray(), ...ECHO.toArray()];
    for (let i = 0; i < 60; i++) e.update(0, 3, 1);
    expect([...STIR[0].toArray(), ...ECHO.toArray()]).toEqual(before);
    e.reset();
    e.update(1 / 60, 0, 0);
    expect(e.state.waves).toBe(0);
    expect(e.flash).toBe(0);
  });

  it('bei ruhiger Bewegung schwankt und blitzt nichts', () => {
    const e = new Echo();
    e.amount = 0;
    e.stir(0, 0, FORCE.moment);
    e.spark(1);
    run(e, 1, 10, 1);
    expect(e.state).toMatchObject({ waves: 0, flash: 0, wind: 0 });
  });

  it('der Magnet zieht heran, alles andere drückt weg; größere Combos wirken stärker', () => {
    expect(POWER_FORCE.magnet).toBeLessThan(0);
    for (const [k, v] of Object.entries(POWER_FORCE)) if (k !== 'magnet') expect(v).toBeGreaterThan(0);
    expect(comboForce(2)).toBeGreaterThan(comboForce(1));
    expect(comboForce(99)).toBe(comboForce(4));
  });

  it('die Spielregeln wissen nichts davon', () => {
    const dir = join(__dirname, '../../src/game');
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'engine.ts')) expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/view\/(echo|tauben)/);
  });
});

describe('Vögel am Wegrand', () => {
  const chunk = (n: number, kind: ChunkInfo['kind'] = 'city') => ({ s0: n * 24, kind }) as ChunkInfo;
  const some = Array.from({ length: 200 }, (_, n) => troopAt(chunk(n))).filter((t) => !!t);

  it('sitzen und fliegen nie über der Strecke', () => {
    expect(some.length).toBeGreaterThan(60);
    for (const t of some)
      for (const b of t.birds)
        for (let u = 0; u <= 4; u += 0.1) {
          const f = flightAt(b, t.side, u, 30);
          expect(Math.sign(f.x)).toBe(t.side);
          expect(Math.abs(f.x)).toBeGreaterThanOrEqual(NEAREST);
          expect(Math.abs(f.x)).toBeLessThanOrEqual(FARTHEST);
        }
    expect(NEAREST).toBeGreaterThan(TRACK + 0.5);
  });

  it('gleiche Stelle, gleicher Trupp; im Tunnel, Bahnhof und auf der Brücke keiner', () => {
    expect(troopAt(chunk(7))).toEqual(troopAt(chunk(7)));
    for (const kind of ['tunnel', 'station', 'bridge', 'schlucht', 'hoehle'] as ChunkInfo['kind'][]) for (let n = 0; n < 40; n++) expect(troopAt(chunk(n, kind))).toBeNull();
  });

  it('fliegen bei jedem Tempo gut eine Sekunde vorher auf', () => {
    for (const v of [12, 20, 30]) expect(shyAt(v) / v).toBeGreaterThan(0.9);
    const chunks = Array.from({ length: 12 }, (_, n) => chunk(n));
    const t = new Tauben();
    let most = 0;
    let flew = 0;
    for (let i = 0; i < 60 * 20; i++) {
      t.update(1 / 60, (i / 60) * 14, chunks, true);
      const { n, flying, inner } = t.state;
      most = Math.max(most, n);
      flew = Math.max(flew, flying);
      if (n) expect(inner).toBeGreaterThanOrEqual(NEAREST);
    }
    expect(flew).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(24);
    // alles hinter der Figur ist vergessen
    t.update(1 / 60, 5000, [], true);
    expect(t.state.n).toBe(0);
    expect((t as unknown as { troops: Map<number, unknown> }).troops.size).toBe(0);
  });

  it('ein Knall scheucht die in der Nähe auf, bei ruhiger Bewegung sind keine da', () => {
    const at = Array.from({ length: 40 }, (_, n) => n).find((n) => troopAt(chunk(n)))!;
    const s = troopAt(chunk(at))!.s;
    const t = new Tauben();
    t.update(1 / 60, s - 40, [chunk(at)], true);
    expect(t.state.flying).toBe(0);
    t.scare(s - 40, 20);
    t.update(0.5, s - 40, [chunk(at)], true);
    expect(t.state.flying).toBe(0);
    t.scare(s - 40, 45);
    t.update(0.5, s - 40, [chunk(at)], true);
    expect(t.state.flying).toBeGreaterThan(0);
    t.on = false;
    t.update(1 / 60, s - 40, [chunk(at)], true);
    expect(t.state.n).toBe(0);
  });
});

describe('Laub und Spritzer', () => {
  type Buffers = { p: { mesh: { geometry: { getAttribute(n: string): { array: Float32Array } } }; next: number } };
  const parts = (fx: Fx) => {
    const { p } = fx as unknown as Buffers;
    const a = (n: string) => p.mesh.geometry.getAttribute(n).array;
    return Array.from({ length: p.next }, (_, i) => ({ x: a('a0')[i * 4], vx: a('a1')[i * 4], life: a('a1')[i * 4 + 3], drag: a('a3')[i * 4 + 1] }));
  };

  it('Blätter und Schnee fallen neben der Strecke, nie auf sie', () => {
    for (const snow of [false, true])
      for (const jungle of [false, true]) {
        const fx = new Fx();
        for (let i = 0; i < 12; i++) fx.rustle(0, 2, snow, jungle);
        const all = parts(fx);
        expect(all.length).toBeGreaterThan(40);
        for (const q of all) {
          const end = q.x + (q.vx * (1 - Math.exp(-q.drag * q.life))) / q.drag;
          expect(Math.abs(end)).toBeGreaterThan(TRACK);
          expect(Math.sign(end)).toBe(Math.sign(q.x));
        }
      }
  });

  it('nur im Regen spritzt es beim Landen', () => {
    const dry = new Fx();
    dry.ground(0, 0, false);
    dry.land(0, 0, 1);
    const wet = new Fx();
    wet.ground(0, 1, false);
    wet.land(0, 0, 1);
    expect(parts(wet).length).toBeGreaterThan(parts(dry).length);
  });
});
