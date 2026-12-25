// Die App soll auch auf älteren iPhones (ab iOS 15.4) und Android-Browsern starten. Was es dort noch nicht gibt, legt sonst
// die ganze Seite lahm – unbemerkt, weil jeder aktuelle Browser es kennt.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SRC = new URL('../../src/', import.meta.url);
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/'));
const read = (f: string) => readFileSync(new URL(f, SRC), 'utf8');

const CODE: [RegExp, string][] = [
  [/\(\?<[=!]/, 'Rückblick in regulären Ausdrücken (Safari 16.4)'],
  [/\.roundRect\(/, 'roundRect (Safari 16), stattdessen roundedRect aus pfad.ts'],
  [/\.createConicGradient\(/, 'createConicGradient (Safari 16.1)'],
  [/new OffscreenCanvas\(/, 'OffscreenCanvas (Safari 16.4)'],
  [/\.(toSorted|toReversed|toSpliced)\(/, 'toSorted, toReversed, toSpliced (Safari 16)'],
  [/\b(Object|Map)\.groupBy\(/, 'groupBy (Safari 17.4)'],
  [/Promise\.(withResolvers|try)\(|Array\.fromAsync\(/, 'withResolvers, try, fromAsync (Safari 16.4 bis 18.2)'],
  [/AbortSignal\.(any|timeout)\(/, 'AbortSignal.any, AbortSignal.timeout (Safari 16 bis 17.4)'],
  [/\brequestIdleCallback\(/, 'requestIdleCallback (nicht in Safari)'],
  [/\b(De)?[cC]ompressionStream\(/, 'CompressionStream (Safari 16.4)'],
];
const STYLE: [RegExp, string][] = [
  [/color-mix\(/, 'color-mix (Safari 16.2)'],
  [/backdrop-filter:\s*var\(/, 'Variable in backdrop-filter (mit Vorsilbe, also vor Safari 18, ohne Wirkung)'],
  [/^\s*&/m, 'verschachtelte Regeln (Safari 16.5)'],
  [/:\s*(rgb|hsl|oklch)a?\(from /, 'abgeleitete Farben (Safari 16.4)'],
];

describe('ältere Browser', () => {
  it.each([
    ['Quelltext', /\.(ts|tsx|js)$/, CODE],
    ['Gestaltung', /\.css$/, STYLE],
  ] as const)('%s: nichts, was erst neuere Browser kennen', (_, pattern, rules) => {
    const list = files.filter((f) => pattern.test(f));
    expect(list.length).toBeGreaterThan(0);
    const found = list.flatMap((f) => rules.filter(([re]) => re.test(read(f))).map(([, what]) => `${f}: ${what}`));
    expect(found).toEqual([]);
  });

  // --bg-elev ist Glas, also durchscheinend: Als Schrift-, Linien- oder Randfarbe verschwände das Zeichen
  it('Glas ist nie die Farbe von Schrift, Zeichen oder Rändern', () => {
    const wrong = /(?:^|[\s;{])(?:color|fill|stroke|border[a-z-]*|outline):[^;]*var\(--(?:bg-elev|glas[a-z-]*)\)|(?:fill|stroke)="var\(--(?:bg-elev|glas[a-z-]*)\)|0 0 0 [\d.]+px var\(--bg-elev\)/;
    const list = files.filter((f) => /\.(css|tsx)$/.test(f));
    expect(list.length).toBeGreaterThan(20);
    expect(list.filter((f) => wrong.test(read(f)))).toEqual([]);
  });

  // Safari verwirft in Bildern mit Deckung die Farbe unter durchsichtigen Stellen: Texturen brauchen dafür ein eigenes Bild
  it('Texturen: kein Bild mit eingebauter Deckung', () => {
    const list = files.filter((f) => /^game\/assets\/.*\.webp$/.test(f));
    expect(list.length).toBeGreaterThan(40);
    const found = list.filter((f) => {
      const b = readFileSync(new URL(f, SRC));
      const kind = b.toString('latin1', 12, 16);
      return kind === 'VP8X' ? (b[20] & 0x10) !== 0 : kind === 'VP8L' && ((b.readUInt32LE(21) >>> 28) & 1) === 1;
    });
    expect(found).toEqual([]);
  });
});
