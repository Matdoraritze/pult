// Laufspuren: was die Figur beim Laufen hinter sich herzieht. Man verdient sie sich durch Lernen – die Bedingung steht
// offen dabei, nichts läuft ab und nichts ist Zufall.
import type { Profile } from '../vocab/types';

export type TrailId = 'keine' | 'blaetter' | 'funken' | 'gold' | 'sterne' | 'band';

export interface TrailDef {
  id: TrailId;
  name: string;
  /** Bedingung in einem Satz */
  how: string;
  goal: number;
  have(p: Profile): number;
}

const goals = (p: Profile, stage: number) => Object.values(p.topics).filter((t) => (t.goal ?? 0) >= stage).length;

export const TRAILS: readonly TrailDef[] = [
  { id: 'keine', name: 'Ohne', how: 'Immer dabei', goal: 0, have: () => 0 },
  { id: 'blaetter', name: 'Blätterwirbel', how: 'Ein Thema sicher können', goal: 1, have: (p) => goals(p, 2) },
  { id: 'funken', name: 'Funken', how: '10 früher falsche Fragen richtig beantworten', goal: 10, have: (p) => p.fixed },
  { id: 'gold', name: 'Goldspur', how: '15 richtige Antworten in Folge', goal: 15, have: (p) => p.bestStreak },
  { id: 'sterne', name: 'Sternenstaub', how: '50 schwere Fragen richtig beantworten', goal: 50, have: (p) => p.hard },
  { id: 'band', name: 'Lichtband', how: '3 Themen meistern', goal: 3, have: (p) => goals(p, 3) },
];

export const TRAIL_IDS = TRAILS.map((t) => t.id);
export const trailById = (id: string) => TRAILS.find((t) => t.id === id);
export const newTrails = (p: Profile) => TRAILS.filter((t) => t.goal > 0 && !p.trails.includes(t.id) && t.have(p) >= t.goal);
