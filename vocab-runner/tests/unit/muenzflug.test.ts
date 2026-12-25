import { describe, expect, it } from 'vitest';
import { flock, landed } from '../../src/lernen/muenzflug';

describe('Münzflug in der Auswertung', () => {
  it('schickt wenige Münzen bei wenig und nie zu viele', () => {
    expect(flock(0)).toEqual([]);
    expect(flock(-5)).toEqual([]);
    expect(flock(1)).toHaveLength(1);
    expect(flock(2)).toHaveLength(2);
    expect(flock(40).length).toBeGreaterThan(5);
    expect(flock(100_000)).toHaveLength(16);
  });

  it('ist nach gut zwei Sekunden vorbei', () => {
    for (const gain of [1, 7, 60, 500, 9000]) expect(landed(flock(gain), 2000)).toEqual({ count: flock(gain).length, share: 1 });
  });

  it('zählt nur vorwärts, beginnt mit der ersten Landung und endet genau mit der letzten', () => {
    for (const gain of [1, 7, 60, 500]) {
      const coins = flock(gain);
      expect(landed(coins, 0)).toEqual({ count: 0, share: 0 });
      let before = { count: 0, share: 0 };
      for (let t = 0; t < 2000; t += 10) {
        const now = landed(coins, t);
        expect(now.share).toBeGreaterThanOrEqual(before.share);
        expect(now.count).toBeGreaterThanOrEqual(before.count);
        expect(now.share === 1).toBe(now.count === coins.length);
        before = now;
      }
    }
  });

  it('zeigt ohne Zuwachs gleich den Endstand', () => {
    expect(landed([], 0).share).toBe(1);
  });
});
