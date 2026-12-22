// Spielfiguren: Aussehen (für 3D-Modell und Vorschaubild) und Preis. Alle teilen dasselbe Skelett und
// dieselben Bewegungen (Laufen, Springen, Rutschen) – nur Formen und Farben unterscheiden sich.

export type HairStyle = 'short' | 'ponytail' | 'curly' | 'none';
export type TopStyle = 'hoodie' | 'jacket' | 'jersey' | 'fur' | 'robot' | 'suit';
export type HeadGear = 'none' | 'cap' | 'beanie' | 'headphones' | 'headband' | 'helmet' | 'robot' | 'fox';

export interface Look {
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  top: number;
  topDark: number;
  topStyle: TopStyle;
  /** Akzentfarbe (Kordeln, Streifen, Reißverschluss, Abzeichen). */
  accent: number;
  pants: number;
  /** Kurze Hose: Unterschenkel in Hautfarbe, Socken in accent2. */
  shorts?: boolean;
  shoe: number;
  sole: number;
  pack: null | { color: number; dark: number; kind: 'backpack' | 'tank' };
  head: HeadGear;
  headColor: number;
  headColor2: number;
  glasses?: boolean;
  /** Fuchs: Schwanz. */
  tail?: boolean;
  eye: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  /** Ein kurzer Satz für die Auswahl. */
  tagline: string;
  /** Preis in Münzen (0 = von Anfang an da). */
  price: number;
  look: Look;
}

export const DEFAULT_CHARACTER = 'juna';

export const CHARACTERS: readonly CharacterDef[] = [
  {
    id: 'juna',
    name: 'Juna',
    tagline: 'Kapuzenpulli, Rucksack, los geht’s.',
    price: 0,
    look: {
      skin: 0xe9b995,
      hair: 0x3a2a20,
      hairStyle: 'short',
      top: 0xff6a3d,
      topDark: 0xe2552c,
      topStyle: 'hoodie',
      accent: 0xffffff,
      pants: 0x2c3e5a,
      shoe: 0xf6f6f4,
      sole: 0xff6a3d,
      pack: { color: 0x1f7a78, dark: 0x17605e, kind: 'backpack' },
      head: 'none',
      headColor: 0,
      headColor2: 0,
      eye: 0x1d1d1f,
    },
  },
  {
    id: 'ben',
    name: 'Ben',
    tagline: 'Kappe nach hinten, Windjacke zu.',
    price: 250,
    look: {
      skin: 0xc68a62,
      hair: 0x1d1a18,
      hairStyle: 'short',
      top: 0x3e8e6e,
      topDark: 0x2f7458,
      topStyle: 'jacket',
      accent: 0xf4f2ee,
      pants: 0x46658f,
      shoe: 0x1d1d1f,
      sole: 0xf6f6f4,
      pack: null,
      head: 'cap',
      headColor: 0x2f6fd0,
      headColor2: 0x24579f,
      eye: 0x1d1d1f,
    },
  },
  {
    id: 'lia',
    name: 'Lia',
    tagline: 'Pferdeschwanz und Kopfhörer – Musik an.',
    price: 500,
    look: {
      skin: 0xf1c7a5,
      hair: 0xa4532c,
      hairStyle: 'ponytail',
      top: 0x8a5ab0,
      topDark: 0x734696,
      topStyle: 'jacket',
      accent: 0xff375f,
      pants: 0x1f2430,
      shoe: 0xff375f,
      sole: 0xffffff,
      pack: null,
      head: 'headphones',
      headColor: 0x1d1d1f,
      headColor2: 0xff375f,
      eye: 0x1d1d1f,
    },
  },
  {
    id: 'kenji',
    name: 'Kenji',
    tagline: 'Regenjacke, Mütze, Brille – jedes Wetter.',
    price: 800,
    look: {
      skin: 0xe2b088,
      hair: 0x141414,
      hairStyle: 'short',
      top: 0xf2c230,
      topDark: 0xd9a91c,
      topStyle: 'hoodie',
      accent: 0x24323f,
      pants: 0x2c3e5a,
      shoe: 0x6b4f3a,
      sole: 0x3a2c22,
      pack: { color: 0x24323f, dark: 0x1a252f, kind: 'backpack' },
      head: 'beanie',
      headColor: 0x1f7a78,
      headColor2: 0xf4f2ee,
      glasses: true,
      eye: 0x1d1d1f,
    },
  },
  {
    id: 'zoe',
    name: 'Zoe',
    tagline: 'Trikot, Stirnband, volle Geschwindigkeit.',
    price: 1200,
    look: {
      skin: 0x8d5a3c,
      hair: 0x24170f,
      hairStyle: 'curly',
      top: 0x1fa39a,
      topDark: 0x178a82,
      topStyle: 'jersey',
      accent: 0xffffff,
      pants: 0xf4f4f2,
      shorts: true,
      shoe: 0xf6f6f4,
      sole: 0x34c759,
      pack: null,
      head: 'headband',
      headColor: 0xffffff,
      headColor2: 0x34c759,
      eye: 0x1d1d1f,
    },
  },
  {
    id: 'flinn',
    name: 'Flinn',
    tagline: 'Flink wie ein Fuchs – mit buschigem Schwanz.',
    price: 2000,
    look: {
      skin: 0xe8742c,
      hair: 0xe8742c,
      hairStyle: 'none',
      top: 0xe8742c,
      topDark: 0xcf6222,
      topStyle: 'fur',
      accent: 0xfaf3ea,
      pants: 0xe8742c,
      shoe: 0x2e231d,
      sole: 0x2e231d,
      pack: null,
      head: 'fox',
      headColor: 0xfaf3ea,
      headColor2: 0x2e231d,
      tail: true,
      eye: 0x1d1d1f,
    },
  },
  {
    id: 'robo',
    name: 'Robo R7',
    tagline: 'Läuft mit Strom und Wortschatz.',
    price: 3500,
    look: {
      skin: 0xc9d1da,
      hair: 0,
      hairStyle: 'none',
      top: 0xdfe4ea,
      topDark: 0xaab3be,
      topStyle: 'robot',
      accent: 0x4fd8ff,
      pants: 0xb9c2cc,
      shoe: 0x4d545d,
      sole: 0x2e3339,
      pack: null,
      head: 'robot',
      headColor: 0xdfe4ea,
      headColor2: 0x4fd8ff,
      eye: 0x4fd8ff,
    },
  },
  {
    id: 'nova',
    name: 'Nova',
    tagline: 'Raumanzug an – Vokabeln aus dem All.',
    price: 5000,
    look: {
      skin: 0xd9b08c,
      hair: 0x3a2a20,
      hairStyle: 'none',
      top: 0xf4f4f2,
      topDark: 0xd6d9dd,
      topStyle: 'suit',
      accent: 0xff6a3d,
      pants: 0xeeeeec,
      shoe: 0xc9ced4,
      sole: 0x6f767e,
      pack: { color: 0xeceeef, dark: 0xb8bec5, kind: 'tank' },
      head: 'helmet',
      headColor: 0xf7f7f5,
      headColor2: 0xe0a93a,
      eye: 0x1d1d1f,
    },
  },
];

export function characterById(id: string | null | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
