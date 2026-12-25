// Zahlen in Antworten lesen: „1.250“, „−3,5“, „3/4“, „x = 12“, „16 cm“.

/** Wert einer Antwort, um gleich große Schreibweisen (2/4 und 1/2) zu erkennen */
export function valueOf(s: string): number {
  const m = /^(?:x = )?(−?)([\d.]+(?:,\d+)?)(?:\/(\d+))?/.exec(s);
  if (!m) return NaN;
  return ((m[1] ? -1 : 1) * Number(m[2].replace(/\./g, '').replace(',', '.'))) / Number(m[3] ?? 1);
}
