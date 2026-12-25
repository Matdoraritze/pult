// Quer oder kopfüber fotografierte Seiten. Das Handy merkt sich die Lage nicht zuverlässig, wenn es flach über dem Tisch
// gehalten wird – die Texterkennung findet dann nichts. Darum: misslungene Seiten gedreht noch einmal versuchen.

/** Drehung im Uhrzeigersinn, die das Bild aufrichten könnte */
export type Turn = 90 | 180 | 270;

/**
 * Welche Drehungen lohnen einen Versuch? Zeilen heben sich als dunkle Streifen ab: Sind die Streifen senkrecht deutlicher
 * als waagerecht, liegt die Seite quer. `bin`: 1 = Tinte.
 */
export function turnsFor(bin: Uint8Array, w: number, h: number): Turn[] {
  const mx = Math.round(w * 0.04), my = Math.round(h * 0.04);
  let ink = 0;
  for (let y = my; y < h - my; y++) for (let x = mx; x < w - mx; x++) ink += bin[y * w + x];
  // leeres Blatt: Drehen bringt nichts
  if (ink < w * h * 0.002) return [];
  // In Streifen messen, sonst verwischt schon eine kleine Schräglage die Zeilen
  const across = stripes((x, y) => bin[y * w + x], w, h, mx, my);
  const down = stripes((x, y) => bin[x * w + y], h, w, my, mx);
  return down > across * 1.15 ? [90, 270] : across > down * 1.15 ? [180] : [180, 90, 270];
}

/** Wie deutlich wechseln sich Zeilen und Zwischenräume ab? Gemittelt über acht Streifen quer zur Zeile */
function stripes(at: (x: number, y: number) => number, w: number, h: number, mx: number, my: number): number {
  const N = 8;
  const step = (w - 2 * mx) / N;
  let sum = 0;
  let ink = 0;
  for (let s = 0; s < N; s++) {
    const from = Math.round(mx + s * step), to = Math.round(mx + (s + 1) * step);
    let last = 0;
    for (let y = my; y < h - my; y++) {
      let n = 0;
      for (let x = from; x < to; x++) n += at(x, y);
      if (y > my) sum += (n - last) ** 2;
      last = n;
      ink += n;
    }
  }
  // auf Tinte und Streifenbreite bezogen, damit Hoch- und Querformat vergleichbar sind
  return ink ? sum / (ink * step) : 0;
}

interface Line {
  text: string;
  conf: number;
}
const letters = (s: string) => s.match(/\p{L}/gu)?.length ?? 0;

/** So viele Buchstaben stehen in sicher gelesenen Zeilen */
export const sureLetters = (lines: readonly Line[], unsureBelow: number) => lines.reduce((n, l) => n + (l.conf >= unsureBelow ? letters(l.text) : 0), 0);

/** Kaum etwas Sicheres gelesen: Die Seite könnte falsch herum liegen */
export function poorlyRead(lines: readonly Line[], unsureBelow: number): boolean {
  const all = lines.reduce((n, l) => n + letters(l.text), 0);
  const sure = sureLetters(lines, unsureBelow);
  return sure < 60 || sure < all * 0.35;
}
