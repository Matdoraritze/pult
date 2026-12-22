// Lichtstimmungen: Ein Lauf beginnt am Nachmittag; hinter jedem Tunnel wartet eine andere Tageszeit.
// Alle Werte sind linear und in „Szenenhelligkeit“ (1 ≈ weiße Fläche im Licht bei Belichtung 1).
import { Color, Vector3 } from 'three';
import { lerp } from '../util';

export interface Mood {
  name: string;
  sunDir: Vector3;
  sunCol: Color;
  ambSky: Color;
  ambGround: Color;
  ambSun: Color;
  /** Himmel: oben, am Horizont, am Horizont unter der Sonne, unter dem Horizont */
  zenith: Color;
  horizon: Color;
  horizonSun: Color;
  ground: Color;
  /** Sonnenscheibe und Hof */
  disc: Color;
  halo: number;
  /** Wolken: beschienen, im Schatten, Seitenlicht, Durchleuchtung, Deckung */
  cloudLit: Color;
  cloudShade: Color;
  cloudSide: number;
  cloudBack: number;
  cloudAmount: number;
  stars: number;
  fogA: Color;
  fogB: Color;
  /** Beginn, Dichte */
  fogStart: number;
  fogDensity: number;
  /** Straßenlampen, Fensterlicht, nasse Straße */
  lamps: number;
  windows: number;
  wet: number;
  /** Belichtung und Farbabstimmung */
  exposure: number;
  contrast: number;
  saturation: number;
  shadowTint: Color;
  lightTint: Color;
  /** Lichtstrahlen und Überstrahlen */
  shafts: number;
  bloom: number;
  vignette: number;
}

const c = (r: number, g: number, b: number) => new Color(r, g, b);
/** Richtung zur Sonne: Seitenwinkel in Grad (0 = hinter der Kamera, 180 = voraus, positiv = rechts), Höhe in Grad. */
const dir = (az: number, el: number) => {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
};

export const MOODS: readonly Mood[] = [
  {
    name: 'Nachmittag',
    sunDir: dir(31, 42),
    sunCol: c(2.75, 2.2, 1.5),
    ambSky: c(0.42, 0.55, 0.78),
    ambGround: c(0.32, 0.26, 0.2),
    ambSun: c(0.24, 0.19, 0.14),
    zenith: c(0.13, 0.34, 0.8),
    horizon: c(0.78, 0.92, 1.06),
    horizonSun: c(1.15, 1.0, 0.8),
    ground: c(0.42, 0.36, 0.29),
    disc: c(40, 32, 22),
    halo: 0.5,
    cloudLit: c(1.55, 1.36, 1.1),
    cloudShade: c(0.5, 0.62, 0.8),
    cloudSide: 0.95,
    cloudBack: 0.1,
    cloudAmount: 1,
    stars: 0,
    fogA: c(0.66, 0.8, 0.98),
    fogB: c(1.2, 1.02, 0.78),
    fogStart: 26,
    fogDensity: 0.0088,
    lamps: 0,
    windows: 0.12,
    wet: 0,
    exposure: 1,
    contrast: 1.04,
    saturation: 1.12,
    shadowTint: c(0.98, 1.0, 1.05),
    lightTint: c(1.03, 1.0, 0.96),
    shafts: 0,
    bloom: 0.9,
    vignette: 0.2,
  },
  {
    name: 'Abendrot',
    sunDir: dir(173, 13.5),
    sunCol: c(4.2, 2.05, 0.8),
    ambSky: c(0.52, 0.5, 0.78),
    ambGround: c(0.42, 0.27, 0.2),
    ambSun: c(0.95, 0.5, 0.24),
    zenith: c(0.14, 0.2, 0.52),
    horizon: c(0.95, 0.56, 0.4),
    horizonSun: c(1.4, 0.7, 0.3),
    ground: c(0.36, 0.23, 0.18),
    disc: c(50, 27, 11),
    halo: 0.6,
    cloudLit: c(1.5, 0.76, 0.42),
    cloudShade: c(0.44, 0.33, 0.46),
    cloudSide: 0.18,
    cloudBack: 0.75,
    cloudAmount: 1,
    stars: 0,
    fogA: c(0.72, 0.5, 0.52),
    fogB: c(1.1, 0.6, 0.32),
    fogStart: 18,
    fogDensity: 0.0094,
    lamps: 0.28,
    windows: 0.55,
    wet: 0.3,
    exposure: 1.06,
    contrast: 1.05,
    saturation: 1.12,
    shadowTint: c(0.96, 0.97, 1.08),
    lightTint: c(1.05, 1.0, 0.93),
    shafts: 0.55,
    bloom: 0.9,
    vignette: 0.26,
  },
  {
    name: 'Blaue Stunde',
    sunDir: dir(-150, 34),
    sunCol: c(0.2, 0.3, 0.6),
    ambSky: c(0.095, 0.145, 0.32),
    ambGround: c(0.06, 0.06, 0.1),
    ambSun: c(0.12, 0.09, 0.13),
    zenith: c(0.022, 0.05, 0.19),
    horizon: c(0.17, 0.22, 0.46),
    horizonSun: c(0.8, 0.38, 0.3),
    ground: c(0.07, 0.08, 0.13),
    disc: c(0, 0, 0),
    halo: 0.05,
    cloudLit: c(0.46, 0.27, 0.34),
    cloudShade: c(0.075, 0.1, 0.22),
    cloudSide: 0.25,
    cloudBack: 0.6,
    cloudAmount: 0.85,
    stars: 1,
    fogA: c(0.11, 0.155, 0.34),
    fogB: c(0.3, 0.2, 0.3),
    fogStart: 22,
    fogDensity: 0.0082,
    lamps: 1,
    windows: 1.25,
    wet: 0.85,
    exposure: 1.32,
    contrast: 1.03,
    saturation: 1.1,
    shadowTint: c(0.94, 0.98, 1.1),
    lightTint: c(1.04, 1.0, 0.95),
    shafts: 0,
    bloom: 1.35,
    vignette: 0.3,
  },
  {
    name: 'Morgen',
    sunDir: dir(-128, 22),
    sunCol: c(3.6, 2.5, 1.55),
    ambSky: c(0.42, 0.5, 0.7),
    ambGround: c(0.3, 0.25, 0.22),
    ambSun: c(0.44, 0.32, 0.22),
    zenith: c(0.2, 0.42, 0.82),
    horizon: c(0.92, 0.84, 0.84),
    horizonSun: c(1.8, 1.25, 0.86),
    ground: c(0.42, 0.36, 0.32),
    disc: c(40, 30, 20),
    halo: 0.9,
    cloudLit: c(1.45, 1.1, 0.92),
    cloudShade: c(0.56, 0.58, 0.74),
    cloudSide: 0.3,
    cloudBack: 0.7,
    cloudAmount: 0.9,
    stars: 0,
    fogA: c(0.68, 0.72, 0.86),
    fogB: c(1.2, 0.95, 0.76),
    fogStart: 20,
    fogDensity: 0.0088,
    lamps: 0.1,
    windows: 0.25,
    wet: 0.25,
    exposure: 1,
    contrast: 1.03,
    saturation: 1.08,
    shadowTint: c(0.98, 1.0, 1.05),
    lightTint: c(1.03, 1.0, 0.97),
    shafts: 0.3,
    bloom: 1,
    vignette: 0.2,
  },
];

export function cloneMood(m: Mood): Mood {
  const out = { ...m } as Record<string, unknown>;
  for (const [k, v] of Object.entries(m)) if (v instanceof Color || v instanceof Vector3) out[k] = v.clone();
  return out as unknown as Mood;
}

/** Mischt zwei Stimmungen in ein vorhandenes Objekt (ohne neuen Speicher). */
export function mixMood(out: Mood, a: Mood, b: Mood, t: number) {
  const o = out as unknown as Record<string, unknown>;
  const A = a as unknown as Record<string, unknown>;
  const B = b as unknown as Record<string, unknown>;
  for (const k in o) {
    const v = o[k];
    if (v instanceof Color) v.lerpColors(A[k] as Color, B[k] as Color, t);
    else if (v instanceof Vector3) {
      v.lerpVectors(A[k] as Vector3, B[k] as Vector3, t);
      // gegenüberliegende Richtungen: der Weg führt über den Himmel, nie durch den Boden
      if (t > 0 && t < 1) v.y += 0.6 * Math.sin(Math.PI * t) * (1 - Math.abs((A[k] as Vector3).dot(B[k] as Vector3)) * 0.5);
      v.normalize();
    } else if (typeof v === 'number') o[k] = lerp(A[k] as number, B[k] as number, t);
  }
}
