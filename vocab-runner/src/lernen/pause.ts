// Pausenhinweis: Wer lange am Stück lernt, bekommt nach einer Runde einen freundlichen Hinweis – einmal je Abschnitt,
// ohne Sperre und ohne Nachteil. Verteiltes Lernen behält man besser als langes am Stück.

/** So lange am Stück gespielt, dann ist eine Pause sinnvoll (Sekunden) */
const STRETCH = 20 * 60;
/** Nach dieser Unterbrechung zählt es als neuer Anfang */
const BREAK = 10 * 60_000;

let played = 0;
let last = 0;

/** Nach jeder Runde aufrufen; Ergebnis: Minuten am Stück, wenn jetzt ein Hinweis passt, sonst 0. */
export function restHint(sec: number, now = Date.now()): number {
  if (now - last > sec * 1000 + BREAK) played = 0;
  last = now;
  played += sec;
  if (played < STRETCH) return 0;
  const min = Math.round(played / 60);
  played = 0;
  return min;
}
