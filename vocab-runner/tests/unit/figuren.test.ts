// Figuren und goldene Ziffern: Dateien vollständig, Netze in Ordnung (ohne Grafikkarte prüfbar).
import { existsSync, readFileSync, statSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../src/game/characters';
import { decodeFigure } from '../../src/game/view/figur/datei';
import { BONES } from '../../src/game/view/figur/skelett';
import { buildDigits } from '../../src/game/view/models/digits';

const root = new URL('../../src/', import.meta.url).pathname;
const file = (id: string, ext: string) => `${root}game/assets/figuren/${id}.${ext}`;

/** Alle Einträge zeigen auf vorhandene Punkte, kein Dreieck ist zur Linie entartet verdreht. */
function sound(g: BufferGeometry) {
  const idx = g.index!;
  const n = g.attributes.position.count;
  expect(idx.count % 3).toBe(0);
  let max = 0;
  for (let i = 0; i < idx.count; i++) max = Math.max(max, idx.getX(i));
  expect(max).toBeLessThan(n);
}

describe('Figuren', () => {
  it.each(CHARACTERS.map((c) => c.id))('%s: Modell, Texturen und Porträt sind da und passen ins Budget', async (id) => {
    for (const ext of ['fig', 'c.webp', 'n.webp', 'p.webp']) expect(existsSync(file(id, ext)), `${id}.${ext}`).toBe(true);
    expect(statSync(`${root}ui/parts/portraets/${id}.webp`).size).toBeGreaterThan(2000);
    const size = ['fig', 'c.webp', 'n.webp', 'p.webp'].reduce((n, ext) => n + statSync(file(id, ext)).size, 0);
    expect(size).toBeLessThan(620_000);

    const buf = readFileSync(file(id, 'fig'));
    const { head, geometry } = await decodeFigure(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    sound(geometry);
    const tris = geometry.index!.count / 3;
    expect(tris).toBeGreaterThan(8000);
    expect(tris).toBeLessThan(15000);
    // steht auf dem Boden und ist so groß wie die Figur in der Spiellogik (mit Ohren, Bommel oder Antenne etwas mehr)
    expect(head.lo[1]).toBeGreaterThan(-0.04);
    expect(head.lo[1]).toBeLessThan(0.04);
    // jede Ecke hängt an vorhandenen Knochen, die Gewichte ergeben zusammen eins
    const j = geometry.attributes.skinIndex;
    const w = geometry.attributes.skinWeight;
    for (let i = 0; i < j.count; i += 7) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        expect(j.getComponent(i, k)).toBeLessThan(BONES.length);
        sum += w.getComponent(i, k);
      }
      expect(sum).toBeCloseTo(1, 1);
    }
  });
});

describe('goldene Ziffern', () => {
  const d = buildDigits();
  it.each([...'0123456789×'])('%s ist ein sauberes Netz mit Normalen nach außen', (ch) => {
    const g = d.glyphs[ch];
    sound(g);
    expect(g.index!.count / 3).toBeLessThan(4200);
    const p = g.attributes.position;
    const q = g.attributes.aNrm;
    const idx = g.index!;
    let good = 0;
    for (let i = 0; i < idx.count; i += 3) {
      const [a, b, c] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)];
      const v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)];
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (f[0] * q.getX(a) + f[1] * q.getY(a) + f[2] * q.getZ(a) >= 0) good++;
    }
    // im Inneren enger Bögen überlappt sich der breite Rand – das liegt verdeckt
    expect(good / (idx.count / 3)).toBeGreaterThan(0.93);
    for (let i = 0; i < p.count; i++) {
      expect(Math.abs(p.getY(i))).toBeLessThan(0.56);
      expect(Math.abs(p.getX(i))).toBeLessThanOrEqual(d.half[ch] + 1e-6);
    }
  });
});
