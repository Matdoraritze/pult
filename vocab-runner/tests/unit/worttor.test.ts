// Wort-Tore und Rückspulen: Beides ist nur Bild – hier wird gerechnet, was zu sehen ist.
import { describe, expect, it } from 'vitest';
import { QUIZ } from '../../src/game/config';
import { FLIGHT_TIME, MAX_LETTERS, boardTiles, letterPose, letters, type BoardPrint, type LetterPose } from '../../src/game/view/wortmuenzen';
import { REWIND, REWIND_TIME, Rewind, type Look, type TapeFrame } from '../../src/game/view/rueckspulen';

const W = 640;
const H = 376;
/** Jedes Zeichen 40 breit */
const measure = (t: string) => [...t].length * 40;
const print = (lines: string[], mark = true): BoardPrint => ({ lines, size: 70, sx: 1, cx: mark ? 372 : 320, y0: H / 2 - ((lines.length - 1) * 72) / 2, lh: 72, mark: mark ? { w: 132, x: 78, r: 56 } : null });
const area = (t: { x0: number; x1: number; y0: number; y1: number }) => (t.x1 - t.x0) * (t.y1 - t.y0);

describe('Wort-Tore: Tafel in Kacheln', () => {
  it('eine Kachel je Buchstabe und eine für den Haken, zusammen die ganze Tafel', () => {
    for (const lines of [['Reise'], ['Fahr-', 'karte'], ['der Bund', 'und die', 'Länder']]) {
      const tiles = boardTiles(measure, print(lines), W, H);
      expect(tiles).toHaveLength(1 + lines.join('').replace(/[ -]/g, '').length);
      expect(tiles.reduce((n, t) => n + area(t), 0)).toBeCloseTo(W * H, 3);
      for (const t of tiles) {
        expect(area(t)).toBeGreaterThan(0);
        // der Buchstabe liegt auf seiner Kachel
        expect(t.gx).toBeGreaterThan(t.x0);
        expect(t.gx).toBeLessThan(t.x1);
        expect(t.gy).toBeGreaterThan(t.y0);
        expect(t.gy).toBeLessThan(t.y1);
        expect(t.gw).toBeLessThanOrEqual(t.gr);
      }
    }
  });

  it('liest von links nach rechts, der Haken steht vorn in der ersten Zeile', () => {
    const tiles = boardTiles(measure, print(['ab', 'cde']), W, H);
    expect(tiles.map((t) => [t.row, t.at, t.of])).toEqual([[0, 0, 3], [0, 1, 3], [0, 2, 3], [1, 0, 3], [1, 1, 3], [1, 2, 3]]);
  });

  it('der Trennstrich am Zeilenende wird keine Münze, ein echter Strich im Wort schon', () => {
    expect(boardTiles(measure, print(['Schlüs-', 'sel'], false), W, H)).toHaveLength(9);
    expect(boardTiles(measure, print(['S-Bahn'], false), W, H)).toHaveLength(6);
    expect(boardTiles(measure, print(['-'], false), W, H)).toHaveLength(1);
  });

  it('Akzente bleiben an ihrem Buchstaben, leere Tafeln ergeben nichts', () => {
    expect(letters('e\u0301te\u0301')).toEqual(['e\u0301', 't', 'e\u0301']);
    expect(letters('日本')).toEqual(['日', '本']);
    expect(boardTiles(measure, print([''], false), W, H)).toEqual([]);
  });

  it('sehr lange Antworten: nie mehr Münzen als Platz, die Tafel ist trotzdem ganz bedeckt', () => {
    const tiles = boardTiles((t) => t.length * 8, print(['a'.repeat(60), 'b'.repeat(60), 'c'.repeat(33)]), W, H);
    expect(tiles.length).toBeLessThanOrEqual(MAX_LETTERS);
    expect(tiles.reduce((n, t) => n + area(t), 0)).toBeCloseTo(W * H, 3);
  });
});

describe('Wort-Tore: Flug', () => {
  const at = (t: number, u: number) => ({ ...letterPose(t, u, {} as LetterPose) });

  it('beginnt genau auf der Tafel und endet bei der Figur', () => {
    for (const u of [0, 0.5, 1]) {
      expect(at(0, u)).toEqual({ up: 0, coin: 0, dive: 0, turn: 0, scale: 1 });
      const end = at(FLIGHT_TIME + 0.001, u);
      expect(end.dive).toBe(1);
      expect(end.scale).toBe(0);
    }
  });

  it('springt nie: Von Bild zu Bild ändert sich die Lage nur wenig, und jede Münze zeigt in der Reihe nach vorn', () => {
    for (const u of [0, 0.3, 1]) {
      let last = at(0, u);
      for (let t = 1 / 120; t < FLIGHT_TIME; t += 1 / 120) {
        const now = at(t, u);
        expect(Math.abs(now.up - last.up)).toBeLessThan(0.1);
        expect(Math.abs(now.coin - last.coin)).toBeLessThan(0.1);
        expect(Math.abs(now.dive - last.dive)).toBeLessThan(0.1);
        if (now.up === 1 && now.dive === 0) expect(Math.cos(now.turn)).toBeCloseTo(1, 5);
        last = now;
      }
    }
  });

  it('der Reihe nach: Wer vorn steht, ist zuerst da', () => {
    expect(at(0.9, 0).dive).toBeGreaterThan(at(0.9, 0.5).dive);
    expect(at(0.9, 0.5).dive).toBeGreaterThan(at(0.9, 1).dive);
  });
});

describe('Rückspulen', () => {
  const frame = (P: number, x = 0): TapeFrame => ({ P, x, y: 0, vx: 0, vy: 0, airborne: false, airTime: 0, fastFall: false, sliding: false, slideLeft: 0 });
  /** Lauf mit 14 m/s über ein Tor bei 100 m, danach Zeitlupe wie im Spiel */
  const film = (dt = 1 / 60, fromP = 60) => {
    const r = new Rewind();
    let P = fromP;
    const x = (p: number) => (p < 97 ? 0 : 2.5);
    for (; P < 100; P += 14 * dt) r.record(frame(P, x(P)), P);
    expect(r.start(100, 6)).toBe(true);
    const seen: { t: number; now: number; look: Look | null }[] = [];
    for (let t = dt; t < REWIND_TIME + 0.2; t += dt) {
      const scale = t < 0.18 ? 0.6 : t < 1.43 ? QUIZ.learnSlow : 0.7;
      P += 14 * dt * scale;
      r.record(frame(P, x(P)), P);
      const look = r.update(dt, dt * scale, frame(P, x(P)), 14);
      seen.push({ t, now: P, look: look && { ...look } });
    }
    return { r, seen };
  };

  it('passt in die Zeitlupe nach einem Fehler', () => {
    expect(REWIND_TIME).toBeLessThanOrEqual(0.18 + QUIZ.learnHold + 0.6);
  });

  it('läuft zurück vor das Tor, hält dort an und kommt ohne Sprung in der Gegenwart an', () => {
    for (const dt of [1 / 60, 1 / 120, 1 / 25]) {
      const { r, seen } = film(dt);
      const shown = seen.filter((s) => s.look);
      const hold = shown.filter((s) => s.look!.phase === 'hold');
      expect(hold.length).toBeGreaterThan(3);
      for (const s of hold) {
        expect(s.look!.P).toBeGreaterThan(93.9);
        expect(s.look!.P).toBeLessThan(95);
        expect(s.look!.show).toBe(1);
      }
      expect(shown.map((s) => s.look!.phase).filter((p, i, a) => p !== a[i - 1])).toEqual(['back', 'hold', 'forward']);
      // nie weiter als die Gegenwart, und am Ende fast genau dort
      for (const s of shown) expect(s.look!.P).toBeLessThanOrEqual(s.now + 1e-9);
      const last = shown[shown.length - 1];
      expect(last.now - last.look!.P).toBeLessThan(50 * dt * 0.35);
      expect(r.active).toBe(false);
      expect(seen[seen.length - 1].look).toBeNull();
    }
  });

  it('zeigt die Spur, in der die Figur dort wirklich war', () => {
    const { seen } = film();
    const hold = seen.find((s) => s.look?.phase === 'hold')!;
    expect(hold.look!.x).toBeCloseTo(0, 3);
    const back = seen.find((s) => s.look?.phase === 'back')!;
    expect(back.look!.x).toBeCloseTo(2.5, 3);
    expect(back.look!.reverse).toBe(true);
  });

  it('die Funken laufen genau so weit zurück, wie sie gekommen sind', () => {
    const { seen } = film();
    let clock = 0;
    for (const s of seen) {
      clock += s.look ? s.look.fx : (1 / 60) * 0.6;
      if (s.look?.phase === 'hold') expect(clock).toBeLessThan(0.0001);
      if (s.look?.phase === 'hold') expect(clock).toBeGreaterThan(-0.01);
    }
    expect(clock).toBeGreaterThan(0.05);
  });

  it('ohne genug Strecke, nach einem Abbruch und in einer neuen Runde bleibt das Bild in der Gegenwart', () => {
    const r = new Rewind();
    expect(r.start(100, 6)).toBe(false);
    r.record(frame(99), 99);
    expect(r.start(100, 6)).toBe(false);
    const { r: b } = film();
    b.record(frame(130), 130);
    expect(b.start(130, 6)).toBe(true);
    b.stop();
    expect(b.update(0.5, 0.5, frame(131), 14)).toBeNull();
    b.clear();
    expect(b.start(130, 6)).toBe(false);
    // neue Runde beginnt wieder bei null: altes Band zählt nicht
    b.record(frame(200), 200);
    b.record(frame(1), 1);
    expect(b.start(4, 6)).toBe(true);
  });

  it('Pause: Ohne vergangene Zeit steht auch das Band', () => {
    const r = new Rewind();
    for (let P = 80; P < 100; P += 0.2) r.record(frame(P), P);
    r.start(100, 6);
    const a = { ...r.update(REWIND.wait + 0.2, 0.1, frame(101), 14)! };
    const b = { ...r.update(0, 0, frame(101), 14)! };
    expect(b.P).toBe(a.P);
    expect(b.dt).toBe(0);
    expect(Math.abs(b.fx)).toBe(0);
  });
});
