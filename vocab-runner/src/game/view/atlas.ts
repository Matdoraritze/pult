// Feste Angaben zu Oberflächen, Blattwerk und Glas – ohne Bilder und ohne Grafikkarte, damit auch der Bau-Worker
// sie benutzen kann.

interface Layer {
  /** Kantenlänge einer Kachel in Metern */
  tile: number;
  /** Rauheit im Mittel und wie stark sie mit der Höhe schwankt */
  rough: number;
  roughH: number;
  /** Stärke des Reliefs (wie in texturen.py) */
  relief: number;
}

export const LAYERS = {
  glatt: { tile: 1, rough: 0.6, roughH: 0, relief: 0 },
  putz: { tile: 3, rough: 0.92, roughH: 0, relief: 0.9 },
  ziegel: { tile: 2, rough: 0.9, roughH: -0.12, relief: 5 },
  quader: { tile: 2.4, rough: 0.84, roughH: -0.1, relief: 4 },
  beton: { tile: 3, rough: 0.82, roughH: -0.12, relief: 3.4 },
  kacheln: { tile: 1.6, rough: 0.42, roughH: -0.62, relief: 3 },
  schotter: { tile: 1.7, rough: 0.92, roughH: -0.1, relief: 13 },
  asphalt: { tile: 3, rough: 0.88, roughH: -0.25, relief: 2.6 },
  pflaster: { tile: 2, rough: 0.72, roughH: -0.36, relief: 8 },
  platten: { tile: 2, rough: 0.78, roughH: -0.16, relief: 3 },
  bahnsteig: { tile: 2, rough: 0.42, roughH: -0.3, relief: 1.6 },
  kies: { tile: 2, rough: 0.96, roughH: 0, relief: 6 },
  erde: { tile: 1.6, rough: 1, roughH: 0, relief: 9 },
  riffel: { tile: 0.6, rough: 0.46, roughH: -0.2, relief: 5 },
  holz: { tile: 1.2, rough: 0.66, roughH: -0.12, relief: 4 },
  metall: { tile: 1.5, rough: 0.34, roughH: -0.12, relief: 0.8 },
  lack: { tile: 2, rough: 0.46, roughH: -0.3, relief: 1.8 },
  dachziegel: { tile: 2, rough: 0.74, roughH: 0, relief: 10 },
  blechdach: { tile: 2, rough: 0.44, roughH: 0, relief: 5 },
  gras: { tile: 1.5, rough: 0.88, roughH: 0, relief: 4 },
  laub: { tile: 1.2, rough: 0.68, roughH: 0, relief: 5.5 },
  rinde: { tile: 1, rough: 0.94, roughH: 0, relief: 7 },
} satisfies Record<string, Layer>;

export type LayerName = keyof typeof LAYERS;
export const LAYER_NAMES = Object.keys(LAYERS) as LayerName[];
export const LAYER_INDEX = Object.fromEntries(LAYER_NAMES.map((n, i) => [n, i])) as Record<LayerName, number>;

/** Felder im Blattwerk-Bild (u0, v0, u1, v1). */
export const LEAF = {
  lindeA: [0, 0, 0.5, 0.5],
  lindeB: [0.5, 0, 1, 0.5],
  nadel: [0, 0.5, 0.5, 1],
  bluete: [0.5, 0.5, 0.75, 0.75],
  gras: [0.75, 0.5, 1, 0.75],
  efeu: [0.5, 0.75, 0.75, 1],
  farn: [0.75, 0.75, 1, 1],
} as const;

/** Arten von Fenstern (aMat.x). */
export const GLASS = { buero: 0, wohnung: 1, laden: 2, cafe: 3, zug: 4, glas: 5 } as const;

/** Rahmen, die das Glas in der einfachen Fassung selbst zeichnet (0 = keiner: dann ist er gebaut oder nicht nötig). */
export const SASH = { ohne: 0, kreuz: 1, zwei: 2, voll: 3, stahlGitter: 4, stahlZwei: 5, stahlVoll: 6 } as const;
export type Sash = (typeof SASH)[keyof typeof SASH];
