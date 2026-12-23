// Spielwelten: Name, Beschreibung, Freischaltung. Gebaut werden sie in src/game/view/world.
export type WorldId = 'stadt' | 'tempel';

export interface WorldDef {
  id: WorldId;
  name: string;
  tagline: string;
  /** ab diesem Level kostenlos … */
  level: number;
  /** … oder vorher für Münzen */
  price: number;
}

export const WORLDS: readonly WorldDef[] = [
  { id: 'stadt', name: 'Bahnhofsviertel', tagline: 'Altbau, Straßenbahn, Park und Tunnel', level: 1, price: 0 },
  { id: 'tempel', name: 'Versunkene Tempelstadt', tagline: 'Dschungel, Schluchten, Wassergärten und Kristallhöhlen', level: 2, price: 150 },
];

export const worldDef = (id: string | null | undefined): WorldDef => WORLDS.find((w) => w.id === id) ?? WORLDS[0];
