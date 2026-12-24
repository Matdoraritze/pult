import { describe, expect, it } from 'vitest';
import { CHUNK_LEN } from '../../src/game/config';
import { ZONE_OF, type Region } from '../../src/modi/abenteuer';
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

  it('Tempelstadt: beginnt auf dem Vorplatz, alle Gegenden kommen vor und haben Anfang und Ende', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const seq = new ZoneSequence(seed, 'tempel');
      seq.calm = false;
      const all = take(seq, 400);
      expect(all.slice(0, 9).every((c) => c.kind === 'hof')).toBe(true);
      expect(new Set(all.map((c) => c.zone))).toEqual(new Set(['hof', 'schlucht', 'hoehle', 'garten', 'pfad']));
      for (const z of ['schlucht', 'hoehle', 'garten', 'pfad'])
        for (let i = 1; i < all.length - 1; i++) {
          const k = all[i].kind;
          if (k === `${z}In`) expect(all[i + 1].kind, `seed ${seed}`).toBe(z);
          if (k === z) expect([`${z}In`, z], `seed ${seed}`).toContain(all[i - 1].kind);
          if (k === z) expect([`${z}Out`, z], `seed ${seed}`).toContain(all[i + 1].kind);
        }
      expect(take(new ZoneSequence(seed, 'tempel'), 200).some((c) => c.zone === 'hoehle')).toBe(false);
    }
  });

  it('Abenteuer: Die Gegend einer Etappe kommt bald und immer wieder, auch Höhle und Tunnel', () => {
    for (const [region, zone] of Object.entries(ZONE_OF) as [Region, string][]) {
      const world = ['markt', 'park', 'bahnhof', 'tunnel'].includes(region) ? 'stadt' : 'tempel';
      for (let seed = 1; seed <= 12; seed++) {
        const seq = new ZoneSequence(seed, world);
        seq.favor = zone as never;
        // 6 Abschnitte liegen beim Aufbau hinter der Figur, etwa 8 davor – dann beginnt der Lauf
        const all = take(seq, 15);
        seq.calm = false;
        all.push(...take(seq, 200, 15));
        const first = all.findIndex((c) => c.zone === zone);
        expect(first, `${region}, seed ${seed}`).toBeGreaterThanOrEqual(0);
        expect(first, `${region}, seed ${seed}`).toBeLessThan(20);
        expect(all.filter((c) => c.zone === zone).length / all.length, `${region}, seed ${seed}`).toBeGreaterThan(0.25);
      }
    }
  });

  it('Wächter: über der Strecke bleibt der Himmel frei', () => {
    for (const world of ['stadt', 'tempel'] as const)
      for (let seed = 1; seed <= 10; seed++) {
        const seq = new ZoneSequence(seed, world, true);
        seq.calm = false;
        const zones = new Set(take(seq, 300).map((c) => c.zone));
        for (const z of ['station', 'tunnel', 'bridge', 'hoehle', 'pfad']) expect(zones.has(z as never), z).toBe(false);
        expect(zones.size).toBeGreaterThan(1);
      }
  });
});
