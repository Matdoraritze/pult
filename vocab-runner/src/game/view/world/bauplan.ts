// Bauplan der Wissensstadt: Jedes gelernte Thema ist ein Haus. Vier Grundstücke bilden einen Abschnitt der Strecke
// (24 m). Hier stehen nur Maße und die Kurzschrift, denn Oberfläche, Spiel und Bau-Worker brauchen beides.

/** Höchstens so viele Stockwerke hat ein Haus */
export const FLOORS = 7;
/** Grundstücke je Abschnitt, in Laufrichtung abwechselnd links und rechts – wie Hausnummern */
export const PLOTS = 4;
/** Breite eines Hauses (m) */
export const PLOT_W = 7;

/** Lage der Grundstücke: Straßenseite (−1 links, 1 rechts) und Beginn im Abschnitt (m) */
export const PLOT_AT = [
  { side: -1, t: 2.5 },
  { side: 1, t: 2.5 },
  { side: -1, t: 14.5 },
  { side: 1, t: 14.5 },
] as const;

/** Namensschild quer über dem Gehweg: Breite und Höhe, innere Kante, Unterkante, Abstand vom Hausanfang (m) */
export const PLATE = { w: 2.86, h: 1.02, x: 4.86, y: 3.06, t: 0.55 } as const;

export interface Plot {
  /** Bauart 0–5, je Fach eine */
  style: number;
  /** Stockwerke, 1–7 */
  floors: number;
  /** kleine Abwandlung 0–3, damit sich die Häuser eines Fachs unterscheiden */
  look: number;
}

export interface PlateText {
  title: string;
  sub: string;
  /** Farbe des Fachs, „#1f6fc4“ */
  color: string;
}

/** Ein Abschnitt der Wissensstadt */
export interface TownBlock {
  /** Kurzschrift der vier Grundstücke, z. B. „031.240.-.-“ */
  plan: string;
  plates: readonly (PlateText | null)[];
}

export const writePlan = (plots: readonly (Plot | null)[]): string => Array.from({ length: PLOTS }, (_, i) => (plots[i] ? `${plots[i]!.style}${plots[i]!.floors}${plots[i]!.look}` : '-')).join('.');

export const readPlan = (plan: string): (Plot | null)[] =>
  plan.split('.').map((s) => {
    const [style, floors, look] = [...s].map(Number);
    return s === '-' ? null : { style, floors, look };
  });
