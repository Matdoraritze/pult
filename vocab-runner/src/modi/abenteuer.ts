// Abenteuer: Etappen durch die Welten. Jede hat ein Ziel und bis zu drei Sterne; ein Wächter schließt jedes Kapitel ab.
import type { Level } from '../lernen/typen';
import type { WorldId } from './welten';

/** Streckenabschnitte, die in einer Etappe vorkommen (Namen aus der Welt) */
export type Region = 'markt' | 'park' | 'bahnhof' | 'tunnel' | 'vorplatz' | 'dschungel' | 'schlucht' | 'wasser' | 'hoehle';

/** … und wie die Strecke sie nennt (src/game/view/world/sequence.ts) */
export const ZONE_OF = { markt: 'city', park: 'park', bahnhof: 'station', tunnel: 'tunnel', vorplatz: 'hof', dschungel: 'pfad', schlucht: 'schlucht', wasser: 'garten', hoehle: 'hoehle' } as const satisfies Record<Region, string>;

export interface Stage {
  id: string;
  name: string;
  kind: 'lauf' | 'schatz' | 'zeit' | 'boss';
  world: WorldId;
  /** richtige Antworten bis zum Ziel (Boss: bis er fällt; Zeit: Sekunden siehe seconds) */
  goal: number;
  seconds?: number;
  level: Level;
  text: string;
  region: Region;
}

export interface Chapter {
  id: string;
  name: string;
  world: WorldId;
  intro: string;
  stages: readonly Stage[];
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'k1',
    name: 'Aufbruch im Bahnhofsviertel',
    world: 'stadt',
    intro: 'Im Marktbrunnen lag eine alte Karte. Sie zeigt eine Stadt, die niemand kennt.',
    stages: [
      { id: 'k1-1', name: 'Über den Markt', kind: 'lauf', world: 'stadt', goal: 5, level: 1, region: 'markt', text: 'Beantworte 5 Fragen richtig.' },
      { id: 'k1-2', name: 'Spuren im Park', kind: 'schatz', world: 'stadt', goal: 2, level: 1, region: 'park', text: 'Öffne 2 Truhen.' },
      { id: 'k1-3', name: 'Letzter Zug', kind: 'zeit', world: 'stadt', goal: 6, seconds: 90, level: 1, region: 'bahnhof', text: 'Schaffe 6 richtige Antworten in 90 Sekunden.' },
      { id: 'k1-4', name: 'Der Bahnhofswächter', kind: 'boss', world: 'stadt', goal: 100, level: 1, region: 'markt', text: 'Besiege den Wächter aus Messing.' },
    ],
  },
  {
    id: 'k2',
    name: 'Die Versunkene Tempelstadt',
    world: 'tempel',
    intro: 'Hinter dem letzten Tunnel endet das Gleis – und ein Weg aus altem Stein beginnt.',
    stages: [
      { id: 'k2-1', name: 'Am Tempelvorplatz', kind: 'lauf', world: 'tempel', goal: 7, level: 1, region: 'vorplatz', text: 'Beantworte 7 Fragen richtig.' },
      { id: 'k2-2', name: 'Durch den Dschungel', kind: 'schatz', world: 'tempel', goal: 3, level: 2, region: 'dschungel', text: 'Öffne 3 Truhen.' },
      { id: 'k2-3', name: 'Über die Schlucht', kind: 'zeit', world: 'tempel', goal: 8, seconds: 110, level: 2, region: 'schlucht', text: 'Schaffe 8 richtige Antworten in 110 Sekunden.' },
      { id: 'k2-4', name: 'Der steinerne Wächter', kind: 'boss', world: 'tempel', goal: 140, level: 2, region: 'vorplatz', text: 'Besiege den Wächter der Tempelstadt.' },
    ],
  },
  {
    id: 'k3',
    name: 'Das Herz der Höhle',
    world: 'tempel',
    intro: 'Unter der Stadt leuchten Kristalle. Irgendwo dort liegt, was der Wächter beschützt hat.',
    stages: [
      { id: 'k3-1', name: 'Wassergärten', kind: 'lauf', world: 'tempel', goal: 9, level: 2, region: 'wasser', text: 'Beantworte 9 Fragen richtig.' },
      { id: 'k3-2', name: 'Kristallhöhle', kind: 'schatz', world: 'tempel', goal: 4, level: 2, region: 'hoehle', text: 'Öffne 4 Truhen.' },
      { id: 'k3-3', name: 'Wettlauf mit dem Licht', kind: 'zeit', world: 'tempel', goal: 11, seconds: 130, level: 3, region: 'hoehle', text: 'Schaffe 11 richtige Antworten in 130 Sekunden.' },
      { id: 'k3-4', name: 'Das Erwachen', kind: 'boss', world: 'tempel', goal: 190, level: 3, region: 'vorplatz', text: 'Besiege den erwachten Wächter.' },
    ],
  },
  {
    id: 'k4',
    name: 'Rückkehr nach Hause',
    world: 'stadt',
    intro: 'Mit dem Kristall im Rucksack geht es zurück. Doch im Viertel ist jemand schneller.',
    stages: [
      { id: 'k4-1', name: 'Abendverkehr', kind: 'lauf', world: 'stadt', goal: 12, level: 2, region: 'markt', text: 'Beantworte 12 Fragen richtig.' },
      { id: 'k4-2', name: 'Alles auf Anfang', kind: 'zeit', world: 'stadt', goal: 13, seconds: 150, level: 3, region: 'bahnhof', text: 'Schaffe 13 richtige Antworten in 150 Sekunden.' },
      { id: 'k4-3', name: 'Verborgene Truhen', kind: 'schatz', world: 'stadt', goal: 5, level: 3, region: 'park', text: 'Öffne 5 Truhen.' },
      { id: 'k4-4', name: 'Das letzte Duell', kind: 'boss', world: 'stadt', goal: 240, level: 3, region: 'park', text: 'Besiege den Wächter endgültig.' },
    ],
  },
];

export const STAGES: readonly Stage[] = CHAPTERS.flatMap((c) => c.stages);
export const stageById = (id: string | null | undefined) => STAGES.find((s) => s.id === id);
export const chapterOf = (stageId: string) => CHAPTERS.find((c) => c.stages.some((s) => s.id === stageId))!;

/** Offen ist die erste Etappe und jede, deren Vorgängerin geschafft ist. */
export function isOpen(id: string, stars: Readonly<Record<string, number>>): boolean {
  const i = STAGES.findIndex((s) => s.id === id);
  return i === 0 || (i > 0 && (stars[STAGES[i - 1].id] ?? 0) > 0);
}

/** Hat das Abenteuer diese Welt schon erreicht? (Eine ihrer Etappen ist offen.) */
export const reached = (world: WorldId, stars: Readonly<Record<string, number>>) => STAGES.some((s) => s.world === world && isOpen(s.id, stars));

/** Nächste noch nicht geschaffte Etappe (oder die letzte). */
export const nextStage = (stars: Readonly<Record<string, number>>): Stage => STAGES.find((s) => !stars[s.id]) ?? STAGES[STAGES.length - 1];

/** Sterne: geschafft = 1, höchstens zwei Fehler = 2, fehlerfrei = 3. */
export const starsFor = (done: boolean, mistakes: number) => (!done ? 0 : mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);
export const totalStars = (stars: Readonly<Record<string, number>>) => STAGES.reduce((n, s) => n + (stars[s.id] ?? 0), 0);
/** Münzen für neue Sterne */
export const starReward = (stage: Stage, before: number, after: number) => Math.max(0, after - before) * (stage.kind === 'boss' ? 60 : 30);
