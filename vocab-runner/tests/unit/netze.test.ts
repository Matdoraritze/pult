// Alle Netze der Spielwelt: saubere Zahlen, freie Bahn für Figur und Kamera, Modelle passend zu ihren Trefferboxen,
// Budgets für schwächere Handys. Ohne Grafikkarte prüfbar.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { LANE_X, MOVE, PLAYER, POWER_KINDS } from '../../src/game/config';
import { SPEC } from '../../src/game/track';
import type { Geo } from '../../src/game/view/mesh';
import { coinGeo } from '../../src/game/view/models/coin';
import { GATE_X, buildGate } from '../../src/game/view/models/gate';
import { buildBarrier, buildCart, buildOverhead, buildTarp } from '../../src/game/view/models/obstacles';
import { buildPower, ringGeo } from '../../src/game/view/models/powerups';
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
  }
  expect(max, `${name}: Verweis ins Leere`).toBeLessThan(p.count);
  return { lo, hi, tris: idx.count / 3, front: good / all };
}

describe('Weltabschnitte', () => {
  const near = new Map<string, number>();
  it.each(allKeys())('%s', (key) => {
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
    // Budget: viele ferne Abschnitte sind gleichzeitig im Bild, nahe nur zwei bis vier
    expect(tris, key).toBeLessThan(far ? 10_000 : 30_000);
    if (far) near.set(key.slice(0, -1), tris);
    else expect(near.get(key.slice(0, -1))!, `${key}: ferne Fassung spart nichts`).toBeLessThan(tris);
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

  it.each([['Absperrung', buildBarrier], ['Gepäckwagen', buildCart]] as const)('%s: so breit und hoch wie die Trefferbox, im Sprung sicher überquert', (name, build) => {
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

  it.each([['Balken', buildOverhead], ['Plane', buildTarp]] as const)('%s: darunter ist genau so viel Platz, wie die Trefferbox sagt', (name, build) => {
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

  it('Antworttor: alle drei Spuren frei, Säulen daneben', () => {
    for (const far of [false, true]) {
      const m = shape(buildGate, far, 'Tor');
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
