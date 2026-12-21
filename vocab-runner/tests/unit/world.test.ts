import { describe, expect, it } from 'vitest';
import { CHUNK_LEN } from '../../src/game/config';
import { ZoneSequence, type ChunkInfo } from '../../src/game/view/world';

/** n Abschnitte hintereinander abrufen. */
function take(seq: ZoneSequence, n: number, from = 0): ChunkInfo[] {
  return Array.from({ length: n }, (_, i) => seq.next((from + i) * CHUNK_LEN));
}

describe('Folge der Weltabschnitte', () => {
  it('beginnt in der Stadt und wechselt durch alle Zonen', () => {
    const seq = new ZoneSequence(4);
    seq.calm = false;
    const all = take(seq, 600);
    expect(all.slice(0, 9).every((c) => c.kind === 'city')).toBe(true);
    expect(new Set(all.map((c) => c.zone))).toEqual(new Set(['city', 'station', 'tunnel', 'bridge', 'park']));
  });

  it('jede Zone hat Anfang, Mitte und Ende – nie ein Tunnel ohne Portal oder Ausfahrt', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const seq = new ZoneSequence(seed);
      seq.calm = false;
      const kinds = take(seq, 400).map((c) => c.kind);
      const parts: [string, string, string][] = [
        ['tunnelIn', 'tunnel', 'tunnelOut'],
        ['stationStart', 'station', 'stationEnd'],
        ['bridgeIn', 'bridge', 'bridgeOut'],
        ['parkIn', 'park', 'parkOut'],
      ];
      for (const [first, mid, last] of parts)
        for (let i = 1; i < kinds.length - 1; i++) {
          if (kinds[i] === first) expect(kinds[i + 1], `seed ${seed}: nach ${first}`).toBe(mid);
          if (kinds[i] === mid) expect([first, mid], `seed ${seed}: vor ${mid}`).toContain(kinds[i - 1]);
          if (kinds[i] === mid) expect([mid, last], `seed ${seed}: nach ${mid}`).toContain(kinds[i + 1]);
          if (kinds[i] === last) expect(kinds[i - 1], `seed ${seed}: vor ${last}`).toBe(mid);
        }
    }
  });

  it('Startbildschirm und Figurenauswahl: keine Tunnel', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const all = take(new ZoneSequence(seed), 300);
      expect(all.some((c) => c.zone === 'tunnel'), `seed ${seed}`).toBe(false);
    }
  });

  it('zurück ins Menü: ein begonnener Tunnel wird fertig gebaut, ein geplanter entfällt', () => {
    let begun = 0;
    let planned = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const seq = new ZoneSequence(seed);
      seq.calm = false;
      const cut = 20 + (seed % 30);
      const before = take(seq, cut);
      const inside = before.at(-1)!.zone === 'tunnel' && before.at(-1)!.kind !== 'tunnelOut';
      seq.calm = true;
      const after = take(seq, 200, cut);
      const firstOpen = after.findIndex((c) => c.zone !== 'tunnel');
      if (inside) {
        begun++;
        expect(seq.inTunnel).toBe(false);
        expect(after[firstOpen - 1].kind, `seed ${seed}`).toBe('tunnelOut');
      } else {
        planned++;
        expect(firstOpen, `seed ${seed}`).toBe(0);
      }
      // danach kein weiterer Tunnel
      expect(after.slice(firstOpen).some((c) => c.zone === 'tunnel'), `seed ${seed}`).toBe(false);
    }
    expect(begun).toBeGreaterThan(3);
    expect(planned).toBeGreaterThan(3);
  });
});
