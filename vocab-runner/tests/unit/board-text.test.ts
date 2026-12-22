import { describe, expect, it } from 'vitest';
import { cardText, layoutBoardText, type Measure } from '../../src/game/view/board-text';
import { hyphenPoint } from '../../src/game/view/silben';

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

  it('bricht an Bindestrich, Schrägstrich und Leerzeichen um und trennt in mehreren Wörtern nur sehr lange', () => {
    const lines = (t: string) => layoutBoardText(measure, t, W, H, { maxSize: 130 }).lines;
    expect(lines('E-Mail-Adresse')).toEqual(['E-Mail-', 'Adresse']);
    expect(lines('Freund/Freundin')).toEqual(['Freund/', 'Freundin']);
    expect(lines('Entschuldigung!')).toHaveLength(2);
    expect(lines('sich verabschieden')).toEqual(['sich', 'verabschieden']);
    expect(lines('der Leuchtturm')).toEqual(['der', 'Leuchtturm']);
    expect(lines('die Geschwindigkeitsbegrenzung')[0]).toMatch(/^die Geschwin.*-$/);
    for (const t of ['E-Mail', 'er/sie', 'ja']) expect(lines(t), t).toEqual([t]);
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

describe('Antworten in der Fragekarte', () => {
  const plain = (s: string) => s.replace(/[\u00ad\u200b]/g, '');

  it('zeigt jeden Text vollständig und trennt Wörter nur, wenn es nötig ist', () => {
    for (const t of ['ja', 'Bahnhof', 'der Leuchtturm', 'sich verabschieden', 'E-Mail-Adresse', 'to look forward to']) {
      const c = cardText(measure, t);
      expect(c.text, t).toBe(t);
      expect(c.two, t).toBeLessThanOrEqual(c.one);
    }
    expect(cardText(measure, 'Freund/Freundin').text).toBe('Freund/\u200bFreundin');
    for (const t of ['Herausforderung', 'Geschwindigkeitsbegrenzung', 'die Straßenverkehrsordnung', 'Verantwortungsbewusstsein']) {
      const c = cardText(measure, t);
      expect(plain(c.text), t).toBe(t);
      expect(c.text, t).toContain('\u00ad');
      expect(c.two / c.one, t).toBeLessThan(0.72);
    }
  });

  it('trennt an derselben Stelle wie die Tafel am Tor', () => {
    for (const t of ['Herausforderung', 'Verspätungsalarm', 'Einkaufszentrum', 'Geschwindigkeitsbegrenzung']) {
      const [a, b] = layoutBoardText(measure, t, W, H).lines;
      expect(cardText(measure, t).text, t).toBe(`${a.slice(0, -1)}\u00ad${b}`);
    }
  });

  it('auch die längsten Beschriftungen bleiben auf einem schmalen Handy lesbar groß', () => {
    // 360 Pixel breites Handy: 88 Pixel je Antwort; Beschriftungen sind höchstens 30 Zeichen lang (gateLabel)
    for (const t of ['Geschwindigkeitsbegrenzung', 'sich über etwas sehr freuen', 'Naturwissenschaftlerinnen', 'auf etwas aufmerksam machen']) {
      const c = cardText(measure, t);
      expect(Math.max(88 / c.one, Math.min(12, 88 / c.two)), t).toBeGreaterThan(9); // kleiner setzt styles.css nicht
    }
  });
});
