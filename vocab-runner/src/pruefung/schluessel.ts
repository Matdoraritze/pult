// Notenschlüssel: ab wie viel Prozent es welche Note gibt. Einen für ganz Deutschland gültigen Schlüssel gibt es nicht –
// Länder, Schulen und Lehrkräfte legen ihn selbst fest. Darum sind die Vorschläge hier als Beispiele gekennzeichnet und
// lassen sich ändern. Gerechnet wird immer gleich: erreichte Punkte geteilt durch mögliche Punkte.
import { shelf } from '../vocab/ablage';

/** Untergrenzen in Prozent für die Noten 1 bis 5. Darunter: 6. */
export type Bounds = readonly [number, number, number, number, number];

export interface GradeKey {
  id: string;
  name: string;
  from: Bounds;
}

export const GRADE_NAMES = ['', 'sehr gut', 'gut', 'befriedigend', 'ausreichend', 'mangelhaft', 'ungenügend'] as const;

export const EXAMPLES: readonly GradeKey[] = [
  { id: 'beispiel-a', name: 'Beispiel A', from: [92, 81, 67, 50, 30] },
  { id: 'beispiel-b', name: 'Beispiel B', from: [85, 70, 55, 40, 20] },
  { id: 'beispiel-c', name: 'Beispiel C', from: [87.5, 75, 62.5, 50, 25] },
];
export const OWN = 'eigener';

const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 100;

/** Fünf fallende Werte zwischen 0,5 und 100? */
export function validBounds(v: unknown): v is Bounds {
  return Array.isArray(v) && v.length === 5 && v.every(ok) && v.every((n, i) => !i || n < v[i - 1]);
}

export function cleanKey(v: unknown): GradeKey | null {
  const k = v as Partial<GradeKey> | null;
  if (!k || typeof k !== 'object' || !validBounds(k.from)) return null;
  const example = EXAMPLES.find((e) => e.id === k.id && e.from.every((n, i) => n === k.from![i]));
  return example ?? { id: OWN, name: 'Eigener Schlüssel', from: [...k.from] as unknown as Bounds };
}

/** Prozent aus Punkten, auf eine Nachkommastelle gerundet – so steht der Wert auch auf dem Bildschirm. */
export const percentOf = (points: number, max: number) => (max > 0 ? Math.round((points / max) * 1000) / 10 : 0);

export function gradeFor(percent: number, key: GradeKey): number {
  const i = key.from.findIndex((from) => percent >= from - 1e-9);
  return i < 0 ? 6 : i + 1;
}

/** Eine Grenze verschieben. Die Nachbarn bleiben mindestens einen halben Punkt entfernt. */
export function moveBound(key: GradeKey, index: number, value: number): GradeKey {
  const from = [...key.from];
  const hi = index ? from[index - 1] - 0.5 : 100;
  const lo = index < 4 ? from[index + 1] + 0.5 : 0.5;
  from[index] = Math.min(hi, Math.max(lo, Math.round(value * 2) / 2));
  return cleanKey({ id: OWN, from })!;
}

/** Zeilen der Notentabelle: Note, Name, von–bis in Prozent und nötige Punkte bei dieser Gesamtpunktzahl */
export function gradeTable(key: GradeKey, max?: number): { grade: number; name: string; from: number; below: number | null; points: number | null }[] {
  const lows = [...key.from, 0];
  return lows.map((from, i) => ({ grade: i + 1, name: GRADE_NAMES[i + 1], from, below: i ? lows[i - 1] : null, points: max ? neededPoints(from, max) : null }));
}

/** Kleinste ganze oder halbe Punktzahl, die diese Grenze erreicht (gerundet wird wie bei der Note) */
function neededPoints(from: number, max: number): number {
  if (from <= 0) return 0;
  for (let p = Math.max(0, Math.floor((from * max) / 50) / 2 - 1); p <= max; p += 0.5) if (percentOf(p, max) >= from - 1e-9) return p;
  return max;
}

/** Der gewählte Schlüssel. Er gilt für den Prüfungsmodus und für die Prüfung im Lauf. */
export const gradeKey = shelf<GradeKey>({
  key: 'notenschluessel',
  version: 1,
  empty: () => EXAMPLES[0],
  clean: cleanKey,
  // Wer schon einen eigenen Schlüssel hat, behält ihn
  merge: (mine, theirs) => (mine.id === EXAMPLES[0].id ? theirs : mine),
  isEmpty: (k) => k.id === EXAMPLES[0].id,
});
