// Fundstücke der Schatzsuche. Jedes gibt es einmal zu entdecken; Doppelte werden zu Münzen.
import type { TreasureIcon } from './schatz-symbole';
import type { WorldId } from './welten';

export type Rarity = 'häufig' | 'selten' | 'legendär';

export interface TreasureDef {
  id: string;
  name: string;
  /** ein Satz zum Fundstück */
  text: string;
  world: WorldId;
  rarity: Rarity;
  icon: TreasureIcon;
  /** Münzen beim ersten Fund */
  coins: number;
}

export const TREASURES: readonly TreasureDef[] = [
  { id: 'taschenuhr', name: 'Taschenuhr', text: 'Geht seit hundert Jahren genau vier Minuten vor.', world: 'stadt', rarity: 'häufig', icon: 'uhr', coins: 40 },
  { id: 'fahrkarte', name: 'Goldene Fahrkarte', text: 'Gültig für alle Linien, die es nicht mehr gibt.', world: 'stadt', rarity: 'häufig', icon: 'karte', coins: 40 },
  { id: 'spieldose', name: 'Spieldose', text: 'Spielt eine Melodie, die niemand kennt.', world: 'stadt', rarity: 'häufig', icon: 'note', coins: 40 },
  { id: 'kompass', name: 'Messingkompass', text: 'Zeigt nicht nach Norden, sondern nach vorn.', world: 'stadt', rarity: 'selten', icon: 'kompass', coins: 90 },
  { id: 'laterne', name: 'Sturmlaterne', text: 'Brennt heller, je dunkler der Tunnel ist.', world: 'stadt', rarity: 'selten', icon: 'laterne', coins: 90 },
  { id: 'stadtkrone', name: 'Krone der Stadt', text: 'Lag jahrelang unbemerkt unter dem Marktbrunnen.', world: 'stadt', rarity: 'legendär', icon: 'krone', coins: 220 },
  { id: 'tonkrug', name: 'Bemalter Tonkrug', text: 'Zeigt Läufer vor drei Toren. Kommt dir bekannt vor?', world: 'tempel', rarity: 'häufig', icon: 'krug', coins: 40 },
  { id: 'jadefrosch', name: 'Jadefrosch', text: 'Fühlt sich immer ein wenig warm an.', world: 'tempel', rarity: 'häufig', icon: 'frosch', coins: 40 },
  { id: 'steintafel', name: 'Beschriebene Steintafel', text: 'Die Hälfte der Zeichen ist noch ungelöst.', world: 'tempel', rarity: 'häufig', icon: 'tafel', coins: 40 },
  { id: 'sonnenscheibe', name: 'Sonnenscheibe', text: 'Fing früher das Licht am Tempeltor ein.', world: 'tempel', rarity: 'selten', icon: 'sonne', coins: 90 },
  { id: 'kristallherz', name: 'Kristallherz', text: 'Leuchtet, wenn eine Serie nicht abreißt.', world: 'tempel', rarity: 'selten', icon: 'kristall', coins: 90 },
  { id: 'waechtermaske', name: 'Maske des Wächters', text: 'Nur wer Fragen liebt, darf sie tragen.', world: 'tempel', rarity: 'legendär', icon: 'maske', coins: 220 },
];

/** Schatz aus der Truhe ziehen: Seltenes seltener, noch nicht Gefundenes bevorzugt. */
export function drawTreasure(world: WorldId, found: Readonly<Record<string, number>>, rng: () => number): TreasureDef {
  const pool = TREASURES.filter((t) => t.world === world);
  const w = pool.map((t) => ({ häufig: 6, selten: 2.6, legendär: 0.9 })[t.rarity] * (found[t.id] ? 0.45 : 1.4));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) if ((r -= w[i]) <= 0) return pool[i];
  return pool[pool.length - 1];
}

/** Münzen für einen bereits gefundenen Schatz */
export const duplicateCoins = (t: TreasureDef) => Math.round(t.coins * 0.4);
export const treasureById = (id: string) => TREASURES.find((t) => t.id === id);
