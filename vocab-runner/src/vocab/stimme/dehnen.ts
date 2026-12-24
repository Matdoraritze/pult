// Werkzeug für die Aufnahmen: Stille abschneiden und langsam sprechen.
//
// Langsam sprechen, ohne tiefer zu klingen: Die Aufnahme wird in kurze Stücke geteilt, die sich weiter überlappen als im
// Original. Jedes Stück wird so gewählt, dass seine Welle an das vorige anschließt (WSOLA).

/** k > 1: länger. Länge des Ergebnisses ≈ k × Länge der Aufnahme */
export function stretch(x: Float32Array, rate: number, k: number): Float32Array {
  const win = Math.round(rate * 0.032) & ~1;
  const hop = win / 2;
  if (x.length < win * 3 || Math.abs(k - 1) < 0.01) return x.slice();
  const seek = Math.round(rate * 0.009);
  const n = Math.max(1, Math.ceil((x.length * k - hop) / hop));
  const out = new Float32Array(n * hop + win);
  const w = new Float32Array(win);
  for (let i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win);
  const at = (i: number) => (i >= 0 && i < x.length ? x[i] : 0);
  let from = 0; // Anfang des zuletzt benutzten Stücks
  for (let j = 0; j < n; j++) {
    let best = Math.round((j * hop) / k);
    if (j) {
      // Wie ginge es im Original weiter? Die ähnlichste Stelle in der Nähe suchen
      const want = from + hop;
      const mid = best;
      let top = -Infinity;
      for (let d = -seek; d <= seek; d += 2) {
        let dot = 0;
        let sum = 1e-6;
        for (let i = 0; i < hop; i += 4) {
          const a = at(mid + d + i);
          dot += a * at(want + i);
          sum += a * a;
        }
        const score = dot / Math.sqrt(sum);
        if (score > top) {
          top = score;
          best = mid + d;
        }
      }
    }
    for (let i = 0; i < win; i++) out[j * hop + i] += at(best + i) * w[i];
    from = best;
  }
  // der Anfang hat nur ein halbes Fenster: dort das Original einsetzen
  for (let i = 0; i < hop; i++) out[i] += at(i) * (1 - w[i]);
  return out.subarray(0, Math.min(out.length, Math.round(x.length * k)));
}

/** Stille am Anfang und Ende abschneiden (10 ms bleiben stehen, damit kein Laut fehlt). */
export function trimmed(x: Float32Array, rate: number): Float32Array {
  const floor = 0.0035;
  let a = 0;
  let b = x.length - 1;
  while (a < b && Math.abs(x[a]) < floor) a++;
  while (b > a && Math.abs(x[b]) < floor) b--;
  const rim = Math.round(rate * 0.01);
  return a < b ? x.subarray(Math.max(0, a - rim), Math.min(x.length, b + rim)) : x;
}
