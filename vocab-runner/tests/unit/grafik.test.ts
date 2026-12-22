// Grafikautomatik: Einschätzung der Grafikkarte, Auflösung beim Start, Reihenfolge der Stufen.
import { describe, expect, it } from 'vitest';
import { FRAME_GOAL, Governor, QUALITY, below, guess, startRatio } from '../../src/game/view/quality';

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

const TICK = 1000 / 60;

interface Phone {
  /** Zeit je Bild (ms) bei dieser Auflösung; gap: Abstand zum vorigen Bild, sec: Sekunden seit dem Start */
  cost: (ratio: number, gap: number, sec: number) => number;
  /** Zeit je Bild beim Start (ms) */
  start: number;
  /** So oft lässt der Browser zeichnen (ms) */
  limit?: (sec: number) => number;
  /** Arbeit, die der Regler nicht sieht: Oberfläche, Zusammensetzen der Seite (ms) */
  extra?: number;
  /** Der Bildschirm puffert mehrere Bilder: Statt lauter langen wechseln sich kurze und lange Abstände ab. */
  buffered?: boolean;
}

/** Den Regler auf einem nachgestellten Handy laufen lassen. */
function play(phone: Phone, seconds: number) {
  const g = new Governor();
  g.reset(2, 1, true);
  g.start(2, phone.start);
  const changes: { sec: number; ratio: number; frugal: boolean; lower: boolean }[] = [];
  const gaps: number[] = [];
  let shown = 0;
  let ideal = 0;
  let gap = TICK;
  for (let sec = 0; sec < seconds; sec += gap / 1000) {
    const cost = phone.cost(g.ratio, gap, sec);
    if (g.curious) g.measured(cost);
    ideal = Math.max(phone.buffered ? ideal : shown, shown - 2 * TICK) + cost + (phone.extra ?? 2);
    const next = Math.max(Math.ceil(ideal / TICK - 1e-6) * TICK, shown + (phone.limit?.(sec) ?? TICK));
    gap = Math.round(next) - Math.round(shown); // Safari rundet auf ganze Millisekunden
    shown = next;
    gaps.push(gap);
    if (g.tick(gap)) changes.push({ sec, ratio: g.ratio, frugal: g.frugal, lower: g.lower });
  }
  const last = gaps.slice(-120);
  return { g, changes, fps: 1000 / (last.reduce((a, b) => a + b, 0) / last.length) };
}

describe('Regler für die Bildrate', () => {
  const saving = () => 2 * TICK; // Stromsparmodus: 30 Bilder je Sekunde

  it('flottes Handy: nichts ändert sich', () => {
    expect(play({ cost: () => 8, start: 8 }, 120).changes).toEqual([]);
  });

  it('Stromsparmodus: volle Grafik trotz 30 Bildern je Sekunde', () => {
    const { g, changes } = play({ cost: () => 7, start: 7, limit: saving }, 180);
    expect(changes).toEqual([]);
    expect(g.ratio).toBe(2);
  });

  it('Stromsparmodus mit gedrosseltem Grafikchip: nach kurzem Versuch wieder volle Grafik', () => {
    // Der Chip taktet so langsam, dass er immer gut ausgelastet ist
    const { g, changes } = play({ cost: (r, gap) => Math.max(3 + 1.5 * r * r, gap * 0.6), start: 9, limit: saving }, 180);
    expect(g).toMatchObject({ ratio: 2, frugal: false, lower: false });
    expect(changes.at(-1)!.sec).toBeLessThan(12);
    expect(changes.some((c) => c.lower)).toBe(false);
  });

  it('Stromsparmodus endet: Danach gilt wieder das übliche Maß', () => {
    const phone: Phone = { cost: (r, _, sec) => (sec < 60 ? 7 : 5 + 4 * r * r), start: 7, limit: (sec) => (sec > 10 && sec < 50 ? 2 * TICK : TICK) };
    const { g, changes, fps } = play(phone, 120);
    expect(changes.every((c) => c.sec > 60)).toBe(true);
    expect(g.ratio).toBeLessThan(2);
    expect(fps).toBeGreaterThan(58);
  });

  it.each([true, false])('zu langsames Gerät: Auflösung sinkt, bis es flüssig läuft (gepuffert: %s)', (buffered) => {
    const { g, fps } = play({ cost: (r) => 4 + 5 * r * r, start: 18, buffered }, 60);
    expect(g.ratio).toBeLessThanOrEqual(1.5);
    expect(g.lower).toBe(false);
    expect(fps).toBeGreaterThan(58);
  });

  it('viel zu langsam: erst Auflösung, dann Überstrahlen, dann die nächste Stufe', () => {
    const { changes } = play({ cost: (r) => 26 + 2 * r * r, start: 34 }, 60);
    expect(changes.map((c) => [c.ratio, c.frugal, c.lower])).toEqual([
      [1.75, false, false],
      [1.5, false, false],
      [1.25, false, false],
      [1, false, false],
      [1, true, false],
      [1, true, true],
    ]);
  });

  it('kein Hin und Her: Wird das Gerät heiß, findet der Regler einen festen Stand', () => {
    for (const hot of [9, 12, 14, 17, 20, 24]) {
      for (const k of [2, 4, 6]) {
        for (const buffered of [false, true]) {
          const { changes } = play({ cost: (r, _, sec) => (sec < 30 ? 4 + r * r : hot + k * r * r), start: 8, buffered }, 400);
          const late = changes.filter((c) => c.sec > 200);
          expect(late.length, `heiß ${hot} + ${k}·r²: ${JSON.stringify(late.slice(0, 6))}`).toBeLessThanOrEqual(2);
          expect(changes.length).toBeLessThan(24);
        }
      }
    }
  });
});
