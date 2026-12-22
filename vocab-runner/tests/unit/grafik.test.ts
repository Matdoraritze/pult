// Grafikautomatik: Einschätzung der Grafikkarte, Auflösung beim Start, Reihenfolge der Stufen.
import { describe, expect, it } from 'vitest';
import { FRAME_GOAL, QUALITY, below, guess, startRatio } from '../../src/game/view/quality';

describe('Einschätzung nach der Grafikkarte', () => {
  it.each([
    ['Apple GPU', 6, 4, 'high'],
    ['Adreno (TM) 750', 8, 8, 'high'],
    ['Adreno (TM) 660', 8, 8, 'high'],
    ['Adreno (TM) 619', 8, 6, 'medium'],
    ['Adreno (TM) 506', 8, 3, 'low'],
    ['Mali-G715-Immortalis MC11', 8, 8, 'high'],
    ['Mali-G78', 8, 8, 'high'],
    ['Mali-G68 MC4', 8, 6, 'medium'],
    ['Mali-G52', 8, 4, 'low'],
    ['PowerVR Rogue GE8320', 8, 3, 'low'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)', 12, 8, 'high'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620)', 8, 8, 'medium'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', 4, 8, 'low'],
    ['', 8, 4, 'medium'],
  ] as const)('%s → passende Stufe', (gpu, cores, memory, want) => {
    expect(guess(gpu, cores, memory)).toBe(want);
  });

  it('wenig Kerne oder Speicher: eine Stufe vorsichtiger', () => {
    expect(guess('Adreno (TM) 740', 4, 8)).toBe('medium');
    expect(guess('Mali-G68', 2, 4)).toBe('low');
  });

  it('die Automatik geht nur schrittweise zurück', () => {
    expect(below('high')).toBe('medium');
    expect(below('medium')).toBe('low');
    expect(below('low')).toBeNull();
  });
});

describe('Auflösung beim Start', () => {
  const { ratio: max, minRatio: min } = QUALITY.high;
  /** Zeit je Bild: ein fester Teil und einer, der mit der Zahl der Bildpunkte wächst */
  const run = (fixed: number, perPixel: number) => startRatio(fixed + perPixel * max * max, fixed + perPixel * min * min, max, min);

  it('schnelles Gerät: volle Schärfe', () => {
    expect(run(2, 1)).toBe(max);
  });
  it('langsameres Gerät: so scharf, wie es die Zeit erlaubt – nie unter der Untergrenze', () => {
    const r = run(3, 4);
    expect(r).toBeGreaterThan(min);
    expect(r).toBeLessThan(max);
    expect(3 + 4 * r * r).toBeLessThanOrEqual(FRAME_GOAL + 0.01);
    expect(run(20, 8)).toBe(min);
  });
  it('unsinnige Messung (kleines Bild langsamer als großes): Untergrenze statt Absturz', () => {
    expect(startRatio(30, 40, max, min)).toBe(min);
    expect(Number.isFinite(startRatio(30, 30, max, min))).toBe(true);
  });
  it('jede Stufe kostet mehr als die darunter', () => {
    const [l, m, h] = [QUALITY.low, QUALITY.medium, QUALITY.high];
    for (const k of ['ratio', 'tex', 'aniso', 'near', 'particles'] as const) {
      expect(l[k]).toBeLessThanOrEqual(m[k]);
      expect(m[k]).toBeLessThanOrEqual(h[k]);
    }
    expect(l.shadow).toBeNull();
    expect(m.shadow!.w * m.shadow!.h).toBeLessThan(h.shadow!.w * h.shadow!.h);
  });
});
