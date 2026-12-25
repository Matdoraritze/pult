import { describe, expect, it } from 'vitest';
import { cloneMood, mixMood, moodsOf, rainFor, rainy } from '../../src/game/view/moods';

const lum = (c: { r: number; g: number; b: number }) => c.r * 0.3 + c.g * 0.55 + c.b * 0.15;

describe('Regen', () => {
  it('folgt der festen Wahl', () => {
    for (let n = 0; n < 6; n++) {
      expect(rainFor('rain', n)).toBe(true);
      expect(rainFor('none', n)).toBe(false);
      expect(rainFor('winter', n)).toBe(false);
    }
  });

  it('kommt bei „Auto“ ab und zu: nie am Anfang, nie zweimal hintereinander, in jedem Besuch anders', () => {
    let wet = 0;
    const seen = new Set<string>();
    for (let seed = 0; seed < 1; seed += 0.02) {
      const list = Array.from({ length: 12 }, (_, n) => rainFor('auto', n, seed));
      expect(list[0]).toBe(false);
      list.forEach((r, n) => n && expect(r && list[n - 1], `Abschnitt ${n}`).toBe(false));
      expect(list).toEqual(Array.from({ length: 12 }, (_, n) => rainFor('auto', n, seed)));
      wet += list.filter(Boolean).length;
      seen.add(list.join());
    }
    expect(wet / 600).toBeGreaterThan(0.15);
    expect(wet / 600).toBeLessThan(0.4);
    expect(seen.size).toBeGreaterThan(30);
  });

  it('dämpft die Sonne und deckt den Himmel zu, ohne dass es dunkel wird', () => {
    for (const world of ['stadt', 'tempel'] as const)
      for (const dry of moodsOf(world)) {
        const before = cloneMood(dry);
        const wet = rainy(dry);
        expect([dry.rain, wet.rain]).toEqual([0, 1]);
        expect(lum(wet.sunCol)).toBeLessThan(lum(dry.sunCol) * 0.5);
        expect(wet.cloudAmount).toBe(1);
        expect(wet.stars).toBe(0);
        expect(lum(wet.ambSky)).toBeGreaterThan(lum(dry.ambSky));
        // Tore bleiben früh lesbar: nur wenig mehr Dunst
        expect(wet.fogDensity / dry.fogDensity).toBeLessThan(1.2);
        expect(wet.windows).toBeGreaterThan(0.5);
        // das trockene Licht selbst bleibt, wie es war
        expect(dry).toEqual(before);
        const half = cloneMood(dry);
        mixMood(half, dry, wet, 0.5);
        expect(half.rain).toBeCloseTo(0.5);
      }
  });
});
