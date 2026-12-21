import { describe, expect, it } from 'vitest';
import { hyphenPoint, layoutBoardText, type Measure } from '../../src/game/view/board-text';

/** Grobe Buchstabenbreiten einer halbfetten serifenlosen Schrift (Vielfache der Schriftgröße). */
const measure: Measure = (text, size) => {
  let w = 0;
  for (const c of text) w += 'iljtf.,-|\''.includes(c) ? 0.32 : 'mwMW'.includes(c) ? 0.9 : c === ' ' ? 0.28 : c === c.toUpperCase() && c !== c.toLowerCase() ? 0.7 : 0.57;
  return w * size;
};

const W = 460;
const H = 236;
const parts = (word: string) => {
  const i = hyphenPoint(word);
  return i < 0 ? [word] : [word.slice(0, i), word.slice(i)];
};

describe('Schrift auf den Antworttafeln', () => {
  it('trennt lange Wörter an sinnvollen Stellen', () => {
    expect(parts('Haus')).toEqual(['Haus']);
    expect(parts('Bahnhof')).toEqual(['Bahnhof']);
    expect(parts('Geschichte')).toEqual(['Geschichte']); // Ge-schich-te: Ein Teil wäre nur zwei Buchstaben lang
    expect(parts('Schmetterling')).toEqual(['Schmet', 'terling']);
    expect(parts('Familienfeier')).toHaveLength(2);
    for (const w of ['Herausforderung', 'Verspätung', 'Gesellschaft', 'Entschuldigung', 'Wissenschaft', 'neighbourhood', 'development', 'bibliothèque', 'desarrollo']) {
      const p = parts(w);
      expect(p, w).toHaveLength(2);
      expect(p.join('')).toBe(w);
      expect(Math.min(...p.map((x) => x.length)), w).toBeGreaterThanOrEqual(3);
      // Buchstabengruppen bleiben zusammen
      const seam = p[0].slice(-1).toLowerCase() + p[1][0].toLowerCase();
      expect(['ch', 'ck', 'ph', 'th', 'sh', 'qu'], w).not.toContain(seam);
      expect(p[0].toLowerCase().endsWith('sc') || (p[0].toLowerCase().endsWith('s') && p[1].toLowerCase().startsWith('ch')), w).toBe(false);
    }
  });

  it('Text passt immer auf die Tafel – auch sehr lange und mehrteilige Antworten', () => {
    const texts = ['ja', 'Zug', 'Bahnhof', 'der Leuchtturm', 'Herausforderung', 'Straßenverkehrsordnung', 'sich über etwas freuen', 'to look forward to', 'umsteigen', 'E-Mail-Adresse', 'l’ordinateur portable', 'x'];
    for (const t of texts) {
      const l = layoutBoardText(measure, t, W, H, { maxSize: 130 });
      const wide = Math.max(...l.lines.map((s) => measure(s, l.size) * l.sx));
      expect(wide, t).toBeLessThanOrEqual(W + 0.5);
      expect(l.size * l.lines.length, t).toBeLessThanOrEqual(H + 0.5);
      expect(l.size, t).toBeLessThanOrEqual(130);
      expect(l.sx, t).toBeGreaterThanOrEqual(0.8 - 1e-9);
      // nichts geht verloren (Trennstriche am Zeilenende und Leerzeichen ausgenommen)
      expect(l.lines.join(' ').replace(/[-\s]/g, ''), t).toBe(t.replace(/[-\s]/g, ''));
    }
  });

  it('lange Wörter werden deutlich größer als in einer einzigen Zeile', () => {
    for (const t of ['Herausforderung', 'Verspätungsalarm', 'sich entschuldigen', 'Rückfahrkarte']) {
      const oneLine = W / (measure(t, 100) / 100);
      const l = layoutBoardText(measure, t, W, H);
      expect(l.lines.length, t).toBe(2);
      expect(l.size / oneLine, t).toBeGreaterThan(1.5);
    }
  });

  it('kurze Wörter bleiben in einer Zeile und werden nicht riesig', () => {
    const l = layoutBoardText(measure, 'Hut', W, H, { maxSize: 120 });
    expect(l.lines).toEqual(['Hut']);
    expect(l.size).toBe(120);
    expect(l.sx).toBe(1);
  });
});
