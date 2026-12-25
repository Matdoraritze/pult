import { describe, expect, it } from 'vitest';
import { TOUCH, landing } from '../../src/reise/weltbild';

describe('Landung auf der Lernreise', () => {
  const steps = Array.from({ length: 201 }, (_, i) => ({ k: i / 200, ...landing(i / 200) }));

  it('führt ohne Rückwärtsgang bis genau ans Ziel', () => {
    expect(steps[0].way).toBe(0);
    expect(steps[200].way).toBe(1);
    for (let i = 1; i < steps.length; i++) expect(steps[i].way).toBeGreaterThanOrEqual(steps[i - 1].way);
  });

  it('beginnt und endet am Boden, setzt beim Aufsetzpunkt auf und rollt dann noch aus', () => {
    expect(steps[0].high).toBe(0);
    expect(Math.max(...steps.map((s) => s.high))).toBeGreaterThan(0.95);
    for (const s of steps) if (s.k >= TOUCH) expect(s.high, `bei ${s.k}`).toBe(0);
    expect(landing(TOUCH - 0.08).high).toBeGreaterThan(0);
    expect(1 - landing(TOUCH).way).toBeGreaterThan(0.01);
  });

  it('bleibt außerhalb der Dauer stehen', () => {
    expect(landing(-1)).toEqual(landing(0));
    expect(landing(3)).toEqual(landing(1));
  });
});
