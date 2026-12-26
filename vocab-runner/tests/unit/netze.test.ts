// Alle Netze der Spielwelt: saubere Zahlen, freie Bahn für Figur und Kamera, Modelle passend zu ihren Trefferboxen,
// Budgets für schwächere Handys. Ohne Grafikkarte prüfbar.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { LANE_X, MOVE, PLAYER, POWER_KINDS } from '../../src/game/config';
import { SPEC } from '../../src/game/track';
import type { Geo } from '../../src/game/view/mesh';
import { coinGeo } from '../../src/game/view/models/coin';
import { GATE_X, buildGate } from '../../src/game/view/models/gate';
import { buildCrates, buildJars } from '../../src/game/view/models/kisten';
import { buildBarrier, buildCart, buildOverhead, buildTarp } from '../../src/game/view/models/obstacles';
import { buildPower, ringGeo } from '../../src/game/view/models/powerups';
import { buildChest, buildKey, buildLid } from '../../src/game/view/models/schatz';
import { SERPENTS, buildBlock, buildDrum, buildLintel, buildSerpent, buildTempleGate, buildTrunk } from '../../src/game/view/models/tempel';
import { buildFist, buildGuardian } from '../../src/game/view/models/waechter';
import { LIVERIES, buildTram } from '../../src/game/view/models/tram';
import { Kit } from '../../src/game/view/world/kit';
import { PART_NAMES, allKeys, type PartName } from '../../src/game/view/world/names';
import { buildKit } from '../../src/game/view/world/parts';

type P = [number, number, number];
type Box = [lo: P, hi: P];

const corners = (g: BufferGeometry, i: number): P[] => {
  const p = g.attributes.position;
  return [0, 1, 2].map((q) => {
    const j = g.index!.getX(i + q);
    return [p.getX(j), p.getY(j), p.getZ(j)];
  });
};

/** Der Teil eines Dreiecks, der in einem Quader liegt (leer = berührt ihn nicht). */
function inside(tri: P[], [lo, hi]: Box): P[] {
  let poly = tri;
  for (let a = 0; a < 3 && poly.length; a++)
    for (const [lim, sign] of [[lo[a], 1], [hi[a], -1]] as const) {
      const out: P[] = [];
      poly.forEach((A, i) => {
        const B = poly[(i + 1) % poly.length];
        const da = (A[a] - lim) * sign;
        const db = (B[a] - lim) * sign;
        if (da >= 0) out.push(A);
        if (da >= 0 !== db >= 0) out.push(A.map((v, k) => v + ((B[k] - v) * da) / (da - db)) as P);
      });
      poly = out;
    }
  return poly;
}

/** Erste Stelle, an der ein Netz in einen Quader ragt. */
function firstIn(g: BufferGeometry, box: Box): string | null {
  for (let i = 0; i < g.index!.count; i += 3) {
    const c = inside(corners(g, i), box);
    if (c.length) return c[0].map((v) => v.toFixed(2)).join(' / ');
  }
  return null;
}

/** Eine Zelle des Raums: Oberfläche darin (m²) und ihre Farbe (Summe, mit der Fläche gewichtet). */
interface Cell {
  area: number;
  tint: P;
}

/** Oberflächen eines Bausatzes auf Würfel der Kantenlänge size verteilt. */
function cells(kit: Kit, size: number): Map<string, Cell> {
  const map = new Map<string, Cell>();
  for (const n of PART_NAMES as readonly PartName[]) {
    if (n === 'signMirrored' || !kit[n].ni) continue;
    const g = kit[n].build();
    const t = g.attributes.aTint;
    for (let i = 0; i < g.index!.count; i += 3) {
      const [A, B, C] = corners(g, i);
      const u = [0, 1, 2].map((a) => B[a] - A[a]);
      const w = [0, 1, 2].map((a) => C[a] - A[a]);
      const area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
      if (area < 1e-7) continue;
      // große Dreiecke in m² kleine teilen, jedes zählt mit seinem Schwerpunkt
      const m = Math.min(60, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...w)) / (size * 0.4)));
      const j = g.index!.getX(i);
      for (let x = 0; x < m; x++)
        for (let y = 0; y < m - x; y++)
          for (const third of y < m - x - 1 ? [1 / 3, 2 / 3] : [1 / 3]) {
            const id = [0, 1, 2].map((a) => Math.floor((A[a] + (u[a] * (x + third) + w[a] * (y + third)) / m) / size)).join();
            const cell = map.get(id) ?? { area: 0, tint: [0, 0, 0] };
            cell.area += area / (m * m);
            [t.getX(j), t.getY(j), t.getZ(j)].forEach((c, a) => (cell.tint[a] += (c * area) / (m * m)));
            map.set(id, cell);
          }
    }
  }
  return map;
}

/** Anteil der Flächen in a, an deren Stelle (samt Nachbarzellen) es in b nichts gibt. */
function lonely(a: Map<string, Cell>, b: Map<string, Cell>, size: number): number {
  let all = 0;
  let alone = 0;
  for (const [id, { area }] of a) {
    all += area;
    if (area < 0.25 * size * size) continue;
    const [x, y, z] = id.split(',').map(Number);
    let there = 0;
    for (let i = 0; i < 27; i++) there += b.get([x - 1 + (i % 3), y - 1 + (Math.floor(i / 3) % 3), z - 1 + Math.floor(i / 9)].join())?.area ?? 0;
    if (there < area * 0.15) alone += area;
  }
  return alone / all;
}

/** Mittlerer Farbunterschied (0–1) dort, wo beide Fassungen nennenswert Fläche haben. */
function colorGap(a: Map<string, Cell>, b: Map<string, Cell>, size: number): number {
  let sum = 0;
  let all = 0;
  for (const [id, p] of a) {
    const q = b.get(id);
    const area = Math.min(p.area, q?.area ?? 0);
    if (!q || area < 0.4 * size * size) continue;
    sum += area * Math.max(...[0, 1, 2].map((i) => Math.abs(p.tint[i] / p.area - q.tint[i] / q.area)));
    all += area;
  }
  return sum / all;
}

/** Zahlen in Ordnung, Verweise gültig; liefert Ausmaße und den Anteil der Fläche, deren Vorderseite zur Normalen passt. */
function sound(g: BufferGeometry, name: string) {
  const p = g.attributes.position;
  const n = g.attributes.aNrm;
  const idx = g.index!;
  const lo: P = [Infinity, Infinity, Infinity];
  const hi: P = [-Infinity, -Infinity, -Infinity];
  let bad = 0;
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    for (let a = 0; a < 3; a++) {
      if (!Number.isFinite(v[a])) bad++;
      lo[a] = Math.min(lo[a], v[a]);
      hi[a] = Math.max(hi[a], v[a]);
    }
  }
  expect(bad, `${name}: ungültige Zahlen`).toBe(0);
  expect(idx.count % 3, name).toBe(0);
  let max = 0;
  let good = 0;
  let all = 0;
  let blind = 0;
  for (let i = 0; i < idx.count; i += 3) {
    const [A, B, C] = corners(g, i);
    const j = idx.getX(i);
    max = Math.max(max, j, idx.getX(i + 1), idx.getX(i + 2));
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const area = Math.hypot(...f);
    all += area;
    if (f[0] * n.getX(j) + f[1] * n.getY(j) + f[2] * n.getZ(j) >= 0) good += area;
    if (area > 1e-6) for (const q of [0, 1, 2]) if (Math.hypot(n.getX(idx.getX(i + q)), n.getY(idx.getX(i + q)), n.getZ(idx.getX(i + q))) < 0.5) blind++;
  }
  expect(blind, `${name}: Fläche ohne Richtung bliebe schwarz`).toBe(0);
  expect(max, `${name}: Verweis ins Leere`).toBeLessThan(p.count);
  return { lo, hi, tris: idx.count / 3, front: good / all };
}

/** Wissensstadt: jede Bauart in voller Höhe, alle Höhen gemischt, ein einzelnes Haus und lauter freie Grundstücke */
const TOWN = [...[0, 1, 2, 3, 4, 5].map((s) => [0, 1, 2, 3].map((v) => `${s}7${v}`).join('.')), '010.121.232.343', '414.525.036.147', '220.-.-.-', '-.-.-.-'].flatMap((p) => ['viertel', 'tempelviertel'].flatMap((k) => ['f', 'n'].map((lod) => `${k}:${p}:${lod}`)));

describe('Weltabschnitte', () => {
  const near = new Map<string, number>();
  it.each([...allKeys(), ...TOWN])('%s', (key) => {
    const kit = buildKit(key);
    const far = key.endsWith(':f');
    let tris = 0;
    for (const n of PART_NAMES as readonly PartName[]) {
      if (!kit[n].ni) continue;
      const g = kit[n].build();
      const s = sound(g, `${key} ${n}`);
      if (n !== 'signMirrored') tris += s.tris;
      // Flächen zeigen nach außen, sonst wären sie unsichtbar (Laub ist von beiden Seiten zu sehen)
      if (n !== 'leaf') expect(s.front, `${key} ${n}: verkehrt herum`).toBeGreaterThan(0.999);
      // bleibt in seinem Abschnitt (Kronen, Vordächer und das Tunnelportal dürfen etwas überstehen)
      expect(s.lo[2], `${key} ${n}`).toBeGreaterThan(-28);
      expect(s.hi[2], `${key} ${n}`).toBeLessThan(3.6);
      // freie Bahn: drei Spuren mit Straßenbahnen, darüber die Kamera – auch wenn sie beim Sprung steigt
      const half = n === 'leaf' ? 3.4 : LANE_X[2] + SPEC.tram.halfW + 0.2;
      expect(firstIn(g, [[-half, 0.45, -28], [half, 4.2, 4]]), `${key} ${n} steht auf der Strecke`).toBeNull();
      expect(firstIn(g, [[-2.3, 4.2, -28], [2.3, 6.9, 4]]), `${key} ${n} hängt vor der Kamera`).toBeNull();
    }
    // Budget: viele ferne Abschnitte sind gleichzeitig im Bild, nahe nur zwei bis vier. Gemessen über 2,5 km: im
    // sparsamsten Modus höchstens 244 000 Dreiecke je Bild.
    expect(tris, key).toBeLessThan(far ? 12_000 : 30_000);
    if (far) near.set(key.slice(0, -1), tris);
    else expect(near.get(key.slice(0, -1))!, `${key}: ferne Fassung spart nichts`).toBeLessThan(tris);
  });
});

// Läuft man auf etwas zu, wechselt es von der einfachen auf die genaue Fassung. Stünde dabei ein Baum woanders oder
// hätte ein Haus eine andere Farbe, spränge das Bild.
describe('Einfache und genaue Fassung zeigen dasselbe', () => {
  const compare = (near: Kit, far: Kit, size: number, gap = 0.015) => {
    const n = cells(near, size);
    const f = cells(far, size);
    expect(lonely(n, f, size), 'fehlt in der einfachen Fassung').toBeLessThan(0.001);
    expect(lonely(f, n, size), 'gibt es nur in der einfachen Fassung').toBeLessThan(0.001);
    expect(colorGap(n, f, size), 'Farben weichen ab').toBeLessThan(gap);
  };
  it.each([...allKeys(), ...TOWN].filter((k) => k.endsWith(':n')))('Abschnitt %s', (key) => compare(buildKit(key), buildKit(`${key.slice(0, -1)}f`), 1));
  // Bei den beiden kleinen fallen schon die weggelassenen Rückseiten der Riemen und Bretter ins Gewicht.
  it.each([
    ['Absperrung', buildBarrier, 0.03],
    ['Gepäckwagen', buildCart, 0.055],
    ['Balken', buildOverhead, 0.015],
    ['Plane', buildTarp, 0.015],
    ...LIVERIES.map((l, i) => [`Bahn ${i + 1}`, (k: Kit) => buildTram(k, l), 0.015] as const),
    ['Steinblock', buildBlock, 0.03],
    ['Säulentrommel', buildDrum, 0.03],
    ['Türsturz', buildLintel, 0.03],
    ['Baumstamm', buildTrunk, 0.03],
    ['Kistenstapel', buildCrates, 0.05],
    ['Tonkrüge', buildJars, 0.05],
    ...SERPENTS.map((l, i) => [`Steinschlange ${i + 1}`, (k: Kit) => buildSerpent(k, l), 0.03] as const),
  ] as const)('%s', (_name, build, gap) => {
    const [near, far] = [false, true].map((f) => new Kit(3, f));
    build(near);
    build(far);
    compare(near, far, 0.3, gap);
  });
});

describe('Hindernisse sehen so aus, wie sie sich verhalten', () => {
  const shape = (build: (k: Kit) => void, far: boolean, name: string) => {
    const k = new Kit(3, far);
    build(k);
    const boxes = [k.g, k.glass, k.sign].filter((g) => g.ni).map((g) => ({ g: g.build(), ...sound(g.build(), name) }));
    const at = (a: number, pick: 'lo' | 'hi') => (pick === 'lo' ? Math.min : Math.max)(...boxes.map((b) => b[pick][a]));
    return { boxes, lo: [0, 1, 2].map((a) => at(a, 'lo')) as P, hi: [0, 1, 2].map((a) => at(a, 'hi')) as P, tris: boxes.reduce((n, b) => n + b.tris, 0) };
  };

  it.each([['Absperrung', buildBarrier], ['Gepäckwagen', buildCart], ['Steinblock', buildBlock], ['Säulentrommel', buildDrum]] as const)('%s: so breit und hoch wie die Trefferbox, im Sprung sicher überquert', (name, build) => {
    for (const far of [false, true]) {
      const m = shape(build, far, name);
      for (const s of [-1, 1]) {
        const edge = s < 0 ? -m.lo[0] : m.hi[0];
        expect(edge, name).toBeGreaterThan(SPEC.barrier.halfW - 0.12);
        expect(edge, name).toBeLessThan(1.25);
      }
      expect(m.hi[1], name).toBeGreaterThan(SPEC.barrier.y1 - 0.1);
      expect(m.hi[1], name).toBeLessThan(MOVE.jumpHeight - 0.2);
      expect(m.tris, name).toBeLessThan(far ? 900 : 5000);
    }
  });

  it.each([['Kistenstapel', buildCrates], ['Tonkrüge', buildJars]] as const)('%s: füllen ihre Trefferbox und sind zu hoch zum Überspringen', (name, build) => {
    for (const far of [false, true]) {
      const m = shape(build, far, name);
      for (const s of [-1, 1]) {
        const edge = s < 0 ? -m.lo[0] : m.hi[0];
        expect(edge, name).toBeGreaterThan(SPEC.crate.halfW - 0.05);
        expect(edge, name).toBeLessThan(1.1);
      }
      expect(m.hi[1], name).toBeGreaterThan(SPEC.crate.y1 - 0.06);
      expect(m.hi[1], name).toBeLessThan(2.3);
      expect(m.lo[1], name).toBeGreaterThan(-0.01);
      expect(m.hi[2] - m.lo[2], name).toBeLessThan(SPEC.crate.len + 0.15);
      for (const b of m.boxes) expect(b.front, `${name}: verkehrt herum`).toBeGreaterThan(0.995);
      expect(m.tris, name).toBeLessThan(far ? 900 : 5000);
    }
  });

  it.each([['Balken', buildOverhead], ['Plane', buildTarp], ['Türsturz', buildLintel], ['Baumstamm', buildTrunk]] as const)('%s: darunter ist genau so viel Platz, wie die Trefferbox sagt', (name, build) => {
    for (const far of [false, true]) {
      const m = shape(build, far, name);
      // unter der Kante frei: So niedrig rutscht die Figur, und so hoch beginnt der Treffer
      for (const b of m.boxes) expect(firstIn(b.g, [[-0.85, 0.12, -3], [0.85, PLAYER.slideHeight, 3]]), `${name} versperrt den Durchschlupf`).toBeNull();
      const edge = m.boxes.some((b) => firstIn(b.g, [[-0.85, SPEC.overhead.y0 - 0.08, -3], [0.85, SPEC.overhead.y0 + 0.16, 3]]));
      expect(edge, `${name}: Kante liegt nicht auf Höhe der Trefferbox`).toBe(true);
      expect(m.tris, name).toBeLessThan(far ? 900 : 6000);
    }
  });

  it.each(LIVERIES.map((l, i) => [i, l] as const))('Straßenbahn %i: füllt ihre Trefferbox und bleibt in ihrer Spur', (_, livery) => {
    for (const far of [false, true]) {
      const m = shape((k) => buildTram(k, livery), far, 'Bahn');
      expect(m.hi[0]).toBeGreaterThan(SPEC.tram.halfW - 0.05);
      expect(m.hi[0]).toBeLessThan((LANE_X[2] - LANE_X[1]) / 2 + 0.15);
      expect(-m.lo[0]).toBeCloseTo(m.hi[0], 1);
      expect(m.hi[1]).toBeGreaterThan(3);
      expect(m.hi[2] - m.lo[2]).toBeLessThan(SPEC.tram.len + 0.9);
      expect(m.tris).toBeLessThan(far ? 1800 : 14_000);
    }
  });

  it.each(SERPENTS.map((l, i) => [i, l] as const))('Steinschlange %i: füllt ihre Trefferbox und bleibt in ihrer Spur', (_, look) => {
    for (const far of [false, true]) {
      const m = shape((k) => buildSerpent(k, look), far, 'Schlange');
      expect(m.hi[0]).toBeGreaterThan(SPEC.tram.halfW - 0.05);
      expect(m.hi[0]).toBeLessThan((LANE_X[2] - LANE_X[1]) / 2 + 0.15);
      expect(m.hi[1]).toBeGreaterThan(2.8);
      expect(m.hi[2] - m.lo[2]).toBeLessThan(SPEC.tram.len + 0.9);
      expect(m.tris).toBeLessThan(far ? 2600 : 14_000);
    }
  });

  it.each([['Bahnhofsviertel', buildGate], ['Tempelstadt', buildTempleGate]] as const)('Antworttor %s: alle drei Spuren frei, Säulen daneben', (_, build) => {
    for (const far of [false, true]) {
      const m = shape(build, far, 'Tor');
      for (const b of m.boxes) for (const x of LANE_X) expect(firstIn(b.g, [[x - 0.8, 0.12, -3], [x + 0.8, 2.6, 3]]), 'Tor versperrt eine Spur').toBeNull();
      expect(m.hi[0]).toBeGreaterThan(GATE_X);
    }
  });
});

describe('Münzen und Power-ups', () => {
  const tris = (g: Geo | null) => (g ? sound(g.build(), 'Power-up').tris : 0);
  it('sind fein, aber klein genug für viele gleichzeitig', () => {
    const near = tris(coinGeo(false));
    const far = tris(coinGeo(true));
    expect(near).toBeGreaterThan(200);
    expect(near).toBeLessThan(1600);
    expect(far).toBeLessThan(near / 3);
    for (const kind of POWER_KINDS) {
      const p = buildPower(kind);
      const n = tris(p.solid) + tris(p.gold) + tris(p.sign);
      expect(n, kind).toBeGreaterThan(150);
      expect(n, kind).toBeLessThan(5000);
    }
    expect(tris(ringGeo())).toBeLessThan(1200);
  });
});

describe('Schatzsuche und Wächter', () => {
  const tris = (build: (k: Kit) => void, name: string) => {
    const k = new Kit(3, false);
    build(k);
    const s = sound(k.g.build(), name);
    expect(s.front, `${name}: verkehrt herum`).toBeGreaterThan(0.999);
    return s;
  };
  it('Schlüssel und Truhe sind sauber gebaut, der Deckel passt auf den Kasten', () => {
    expect(tris(buildKey, 'Schlüssel').tris).toBeLessThan(1500);
    const chest = tris(buildChest, 'Truhe');
    const lid = tris(buildLid, 'Deckel');
    expect(chest.lo[1]).toBeGreaterThanOrEqual(0);
    for (const a of [0]) expect(Math.abs(lid.hi[a] - chest.hi[a])).toBeLessThan(0.05);
  });
  it.each(['stadt', 'tempel'] as const)('Wächter %s: Kopf und Fäuste sauber gebaut und nicht zu schwer', (world) => {
    const head = tris((k) => buildGuardian(k, world), 'Kopf');
    expect(head.tris).toBeLessThan(6000);
    expect(head.hi[1] - head.lo[1]).toBeGreaterThan(4);
    for (const s of [-1, 1]) expect(tris((k) => buildFist(k, world, s), 'Faust').tris).toBeLessThan(1200);
  });
});
