import { describe, expect, it } from 'vitest';
import { damp, elapsed } from '../../src/game/util';

describe('elapsed: Zeit seit dem letzten Bild', () => {
  it('rechnet Millisekunden in Sekunden um', () => {
    expect(elapsed(1016, 1000)).toBeCloseTo(0.016, 6);
  });

  it('nimmt beim allerersten Bild 1/60 s an', () => {
    expect(elapsed(5000, 0)).toBeCloseTo(1 / 60, 6);
  });

  it('ist nie negativ, auch wenn der Zeitstempel des Bildes vor dem gemerkten Zeitpunkt liegt', () => {
    // nach einer Blockade von 20 s liefert der Browser ein Bild mit dem alten Zeitstempel
    expect(elapsed(1000, 21000)).toBe(0);
    // genau dieser Fall ließ die Kamera davonlaufen: rückwärts gerechnet explodiert die Glättung
    expect(Math.abs(damp(1, 0, 5, (1000 - 21000) / 1000))).toBeGreaterThan(1e40);
    expect(damp(1, 0, 5, elapsed(1000, 21000))).toBe(1);
  });
});
