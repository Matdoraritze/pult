// Testlängen und Schwierigkeit: Namen, Fragenzahl nach Stoffumfang, Punkte. Die Auswahl der Fragen steht in test.ts.
// Die Stufen folgen den Anforderungsbereichen der Schule: wiedergeben (1), verstehen und verbinden (2), anwenden und
// beurteilen (3).
import { playable, type Material } from './material';
import type { Level } from './typen';

export type TestLength = 'kurz' | 'normal' | 'lang' | 'simulation';
export type TestLevel = 'leicht' | 'mittel' | 'schwer' | 'gemischt';

export const TEST_LENGTHS: readonly { id: TestLength; name: string; short: string; text: string }[] = [
  { id: 'kurz', name: 'Kurzer Test', short: 'Kurz', text: 'Das Wichtigste aus möglichst vielen Themen.' },
  { id: 'normal', name: 'Normaler Test', short: 'Normal', text: 'Alle Themen, so lang wie ein üblicher Test.' },
  { id: 'lang', name: 'Umfangreicher Test', short: 'Umfangreich', text: 'Möglichst jeder gefundene Inhalt einmal.' },
  { id: 'simulation', name: 'Prüfungssimulation', short: 'Prüfung', text: 'Wie eine Klassenarbeit: von leicht nach schwer, schwere Fragen zählen mehr Punkte, Note nach Punkten.' },
];
export const testLength = (id: TestLength) => TEST_LENGTHS.find((t) => t.id === id)!;
export const TEST_LEVELS: readonly { id: TestLevel; name: string }[] = [
  { id: 'leicht', name: 'Leicht' },
  { id: 'mittel', name: 'Mittel' },
  { id: 'schwer', name: 'Schwer' },
  { id: 'gemischt', name: 'Gemischt' },
];
const SHARE: Record<TestLevel, readonly [number, number, number]> = { leicht: [0.8, 0.2, 0], mittel: [0.2, 0.65, 0.15], schwer: [0, 0.35, 0.65], gemischt: [0.35, 0.4, 0.25] };

/** Punkte je Frage in der Prüfungssimulation */
export const POINTS: Record<Level, number> = { 1: 1, 2: 2, 3: 3 };

const between = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(x)));

/** Fragenzahl je Testlänge. `contents`: gefundene Lerninhalte, `pool`: vorhandene Fragen */
export function testSizes(contents: number, pool: number): Record<TestLength, number> {
  const n = contents || pool;
  const cap = (x: number) => Math.min(pool, x);
  return { kurz: cap(between(n * 0.35, 5, 10)), normal: cap(between(n * 0.7, 9, 20)), lang: cap(between(n * 1.1, 14, 36)), simulation: cap(between(n * 0.9, 12, 30)) };
}
/** Eingebaute Themen haben Aufgaben ohne Ende: feste Längen */
export const FIXED_SIZES: Record<TestLength, number> = { kurz: 8, normal: 15, lang: 25, simulation: 30 };

/** Lerninhalte eines Materials (bei älteren Materialien unbekannt: 0) */
export const contentsOf = (m: Material) => (m.topics ?? []).reduce((n, t) => n + (t.facts ?? 0), 0);
export const materialSizes = (m: Material) => testSizes(contentsOf(m), m.cards.filter(playable).length);

/** Wie viele Fragen jeder Stufe? Die Reste gehen an die Stufen mit dem größten Anteil. */
export function levelPlan(n: number, level: TestLevel): [number, number, number] {
  const want = SHARE[level].map((s) => s * n);
  const out = want.map(Math.floor) as [number, number, number];
  const order = [0, 1, 2].sort((a, b) => want[b] - out[b] - (want[a] - out[a]));
  for (let i = 0; out[0] + out[1] + out[2] < n; i++) out[order[i % 3]]++;
  return out;
}
