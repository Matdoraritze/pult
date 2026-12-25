import { describe, expect, it } from 'vitest';
import { onScreen } from '../../src/timer/eis';
import { DROPS, GLEAM, GLINTS, RINGS, drops, glints, half, rings, wall } from '../../src/timer/tropfen';

const times = Array.from({ length: 400 }, (_, i) => i * 0.37);

describe('Tropfen am Eiswürfel', () => {
  it('sitzen immer auf der Wand, nie darüber oder darunter', () => {
    for (const melt of [0.1, 0.4, 0.8])
      for (const t of times)
        for (const [x, y, z, size] of drops(t, melt)) {
          if (!size) continue;
          expect(y).toBeGreaterThan(0);
          expect(y).toBeLessThan(2 * half(melt).y);
          expect(Math.hypot(x, z)).toBeCloseTo(wall(Math.atan2(x, z), y, melt), 1);
          expect(size).toBeLessThan(0.06);
        }
  });

  it('laufen nur nach unten', () => {
    const last = new Array<number>(DROPS).fill(0);
    for (let t = 0; t < 60; t += 1 / 30)
      drops(t, 0.4).forEach(([, y, , size], i) => {
        // neuer Umlauf: beginnt wieder oben
        if (size && last[i] && y < last[i] + 0.5) expect(y).toBeLessThanOrEqual(last[i] + 1e-3);
        last[i] = size ? y : 0;
      });
  });

  it('fehlen am frischen und am geschmolzenen Würfel', () => {
    for (const melt of [0, 1]) for (const t of times) expect(drops(t, melt).every((d) => d[3] === 0)).toBe(true);
  });

  it('schlagen dort Ringe, wo sie ankommen, und die verebben wieder', () => {
    let seen = 0;
    for (const t of times) {
      const list = rings(t, 0.4);
      expect(list).toHaveLength(RINGS);
      for (const [x, z, age, strength] of list) {
        if (!strength) continue;
        seen++;
        expect(age).toBeGreaterThanOrEqual(0);
        expect(age).toBeLessThan(1);
        expect(Math.hypot(x, z)).toBeGreaterThan(0.4);
        expect(strength).toBeLessThanOrEqual(1);
      }
    }
    expect(seen).toBeGreaterThan(100);
    expect(rings(5, 1).every((r) => r[3] === 0)).toBe(true);
  });

  it('glitzern am Ende einmal und sind dann still', () => {
    const bright = (s: number) => glints(s, 1).reduce((n, g) => n + g[3], 0);
    expect(glints(1, 1)).toHaveLength(GLINTS);
    expect(bright(0)).toBe(0);
    expect(bright(1.3)).toBeGreaterThan(1.5);
    expect(bright(GLEAM)).toBe(0);
  });

  it('Lichtreflexe liegen im Bild', () => {
    for (const zoom of [3.6, 4.9])
      for (let s = 0; s < GLEAM; s += 0.1)
        for (const [x, y, z, light] of glints(s, zoom > 4 ? 0.7 : 1)) {
          if (!light) continue;
          const [u, v] = onScreen(x, y, z, zoom);
          expect(Math.max(Math.abs(u), Math.abs(v))).toBeLessThan(1);
        }
    // Blickpunkt der Kamera ist die Bildmitte
    expect(onScreen(0, 0.47, 0, 3.6).map((v) => Math.abs(v) < 1e-9)).toEqual([true, true]);
  });
});
