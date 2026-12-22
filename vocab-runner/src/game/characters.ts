// Spielfiguren: Name, Preis und ein Satz für die Auswahl. Das Aussehen steckt in den gebackenen Modellen
// (assets/figuren/<id>.*, Quellen in grafik/figur). Alle Figuren teilen dasselbe Skelett und dieselben Bewegungen.

export interface CharacterDef {
  id: string;
  name: string;
  /** Ein kurzer Satz für die Auswahl. */
  tagline: string;
  /** Preis in Münzen (0 = von Anfang an da). */
  price: number;
}

export const DEFAULT_CHARACTER = 'juna';

export const CHARACTERS: readonly CharacterDef[] = [
  { id: 'juna', name: 'Juna', tagline: 'Kapuzenpulli, Rucksack, los geht’s.', price: 0 },
  { id: 'ben', name: 'Ben', tagline: 'Kappe nach hinten, Windjacke zu.', price: 250 },
  { id: 'lia', name: 'Lia', tagline: 'Pferdeschwanz und Kopfhörer – Musik an.', price: 500 },
  { id: 'kenji', name: 'Kenji', tagline: 'Regenjacke, Mütze, Brille – jedes Wetter.', price: 800 },
  { id: 'zoe', name: 'Zoe', tagline: 'Trikot, Stirnband, volle Geschwindigkeit.', price: 1200 },
  { id: 'flinn', name: 'Flinn', tagline: 'Flink wie ein Fuchs – mit buschigem Schwanz.', price: 2000 },
  { id: 'robo', name: 'Robo R7', tagline: 'Läuft mit Strom und Wortschatz.', price: 3500 },
  { id: 'nova', name: 'Nova', tagline: 'Raumanzug an – Vokabeln aus dem All.', price: 5000 },
];

export function characterById(id: string | null | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
