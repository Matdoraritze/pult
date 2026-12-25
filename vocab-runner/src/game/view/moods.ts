// Lichtstimmungen: Ein Lauf beginnt am Nachmittag; hinter jedem Tunnel wartet eine andere Tageszeit.
// In der Tempelstadt heißen sie Vormittag, Goldene Stunde, Mondnacht und Nebelmorgen.
// Alle Werte sind linear und in „Szenenhelligkeit“ (1 ≈ weiße Fläche im Licht bei Belichtung 1).
import { Color, Vector3 } from 'three';
import type { Daytime, Season } from '../../vocab/types';
import type { WorldId } from '../../modi/welten';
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
  /** Regen 0–1 */
  rain: number;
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
    rain: 0,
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
    rain: 0,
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
    rain: 0,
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
    rain: 0,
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

/** Tempelstadt: feuchte, grüne Luft; nachts Mondlicht und Feuerschalen. */
export const TEMPLE_MOODS: readonly Mood[] = [
  {
    ...MOODS[0],
    name: 'Vormittag im Dschungel',
    sunDir: dir(-38, 47),
    sunCol: c(2.72, 2.3, 1.72),
    ambSky: c(0.42, 0.6, 0.66),
    ambGround: c(0.24, 0.3, 0.16),
    ambSun: c(0.24, 0.22, 0.15),
    zenith: c(0.1, 0.4, 0.72),
    horizon: c(0.8, 0.98, 0.9),
    horizonSun: c(1.25, 1.12, 0.78),
    ground: c(0.26, 0.34, 0.2),
    cloudLit: c(1.6, 1.44, 1.14),
    cloudShade: c(0.5, 0.66, 0.74),
    fogA: c(0.6, 0.84, 0.78),
    fogB: c(1.2, 1.1, 0.82),
    fogStart: 22,
    fogDensity: 0.0094,
    wet: 0.15,
    contrast: 1.05,
    saturation: 1.1,
    shadowTint: c(0.95, 1.02, 1.03),
    lightTint: c(1.02, 1.0, 0.97),
    shafts: 0.18,
    vignette: 0.24,
  },
  {
    ...MOODS[1],
    name: 'Goldene Stunde',
    sunDir: dir(-166, 17),
    sunCol: c(4.6, 2.5, 0.95),
    ambSky: c(0.5, 0.52, 0.68),
    ambGround: c(0.36, 0.3, 0.16),
    ambSun: c(0.9, 0.55, 0.22),
    zenith: c(0.16, 0.28, 0.52),
    horizon: c(1.05, 0.7, 0.42),
    horizonSun: c(1.5, 0.84, 0.32),
    ground: c(0.32, 0.26, 0.16),
    cloudLit: c(1.6, 0.92, 0.48),
    cloudShade: c(0.5, 0.42, 0.46),
    fogA: c(0.74, 0.62, 0.46),
    fogB: c(1.22, 0.76, 0.34),
    fogStart: 16,
    fogDensity: 0.01,
    lamps: 0.4,
    saturation: 1.13,
    shadowTint: c(0.97, 1.0, 1.03),
    lightTint: c(1.05, 1.0, 0.91),
    shafts: 0.65,
  },
  {
    ...MOODS[2],
    name: 'Mondnacht',
    sunDir: dir(152, 38),
    sunCol: c(0.3, 0.52, 0.78),
    ambSky: c(0.07, 0.17, 0.3),
    ambGround: c(0.04, 0.09, 0.08),
    ambSun: c(0.07, 0.13, 0.17),
    zenith: c(0.014, 0.05, 0.15),
    horizon: c(0.1, 0.27, 0.4),
    horizonSun: c(0.3, 0.5, 0.62),
    ground: c(0.04, 0.1, 0.1),
    disc: c(9, 11, 13),
    halo: 0.35,
    cloudLit: c(0.26, 0.4, 0.5),
    cloudShade: c(0.05, 0.1, 0.18),
    fogA: c(0.08, 0.2, 0.27),
    fogB: c(0.2, 0.37, 0.44),
    fogStart: 20,
    fogDensity: 0.0088,
    wet: 0.7,
    exposure: 1.36,
    saturation: 1.12,
    shadowTint: c(0.92, 1.02, 1.08),
    lightTint: c(1.05, 1.0, 0.93),
    shafts: 0.12,
  },
  {
    ...MOODS[3],
    name: 'Nebelmorgen',
    sunDir: dir(118, 24),
    sunCol: c(3.5, 2.6, 1.7),
    ambSky: c(0.46, 0.58, 0.68),
    ambGround: c(0.26, 0.3, 0.2),
    ambSun: c(0.5, 0.42, 0.26),
    zenith: c(0.26, 0.5, 0.74),
    horizon: c(0.98, 0.98, 0.88),
    horizonSun: c(1.7, 1.36, 0.92),
    ground: c(0.36, 0.4, 0.3),
    cloudLit: c(1.5, 1.24, 0.98),
    cloudShade: c(0.58, 0.66, 0.74),
    fogA: c(0.78, 0.88, 0.84),
    fogB: c(1.32, 1.12, 0.82),
    fogStart: 12,
    fogDensity: 0.0112,
    lamps: 0.15,
    wet: 0.35,
    shadowTint: c(0.98, 1.02, 1.02),
    shafts: 0.32,
  },
];

/** Winterlicht: Schnee hellt von unten auf, die Luft ist dunstiger, die Fenster leuchten schon am Tag. */
function winter(m: Mood): Mood {
  const w = cloneMood(m);
  const bright = m.ambSky.r * 0.3 + m.ambSky.g * 0.55 + m.ambSky.b * 0.15;
  w.ambGround.lerp(new Color(bright * 0.86, bright * 0.92, bright * 1.06), 0.75 - 0.35 * m.lamps);
  w.ground.lerp(m.horizon, 0.55);
  w.sunCol.multiply(c(0.9, 0.92, 0.98));
  w.zenith.lerp(m.horizon, 0.12);
  w.fogA.lerp(new Color(bright * 1.45, bright * 1.5, bright * 1.6), 0.22);
  w.fogStart = m.fogStart * 0.72;
  w.fogDensity = m.fogDensity * 1.16;
  w.cloudAmount = Math.min(1, m.cloudAmount + 0.12);
  w.windows = Math.max(0.42, m.windows);
  w.wet = m.wet * 0.4;
  w.exposure = m.exposure * (0.93 - 0.13 * m.lamps);
  w.shadowTint.multiply(c(0.98, 1.0, 1.03));
  w.bloom = m.bloom * 0.9;
  return w;
}
const WINTER_MOODS = MOODS.map(winter);

/** Regenlicht: geschlossene Wolken, weiches Licht ohne harte Schatten, Laternen und Fenster an. Die Farben bleiben kräftig. */
export function rainy(m: Mood): Mood {
  const w = cloneMood(m);
  const day = 1 - Math.min(1, m.lamps);
  const lum = (x: Color) => x.r * 0.3 + x.g * 0.55 + x.b * 0.15;
  const grey = (x: Color, k: number, by: number, tint = c(0.93, 1.0, 1.1)) => {
    const l = lum(x);
    x.lerp(new Color(l * tint.r, l * tint.g, l * tint.b), k).multiplyScalar(by);
  };
  w.sunCol.multiplyScalar(0.2 + 0.25 * (1 - day));
  grey(w.sunCol, 0.6, 1);
  // Was die Sonne nicht mehr gibt, streut die Wolkendecke
  grey(w.ambSky, 0.55, 1.12);
  grey(w.ambGround, 0.4, 1.1);
  grey(w.ambSun, 0.7, 0.75);
  const h = lum(m.horizon);
  w.zenith.lerp(new Color(h * 0.4, h * 0.44, h * 0.5), 0.92);
  grey(w.horizon, 0.7, 0.72);
  grey(w.horizonSun, 0.75, 0.6);
  grey(w.ground, 0.5, 0.75);
  w.disc.setRGB(0, 0, 0);
  w.halo = m.halo * 0.12;
  grey(w.cloudLit, 0.8, 0.2);
  grey(w.cloudShade, 0.75, 0.62);
  w.cloudBack = m.cloudBack * 0.25;
  w.cloudAmount = 1;
  w.stars = 0;
  grey(w.fogA, 0.6, 0.74);
  grey(w.fogB, 0.7, 0.62);
  w.fogStart = m.fogStart * 0.78;
  w.fogDensity = m.fogDensity * 1.14;
  w.lamps = Math.max(m.lamps, 0.34);
  w.windows = Math.max(m.windows, 0.62);
  w.rain = 1;
  w.exposure = m.exposure * (1 + 0.1 * day);
  w.saturation = m.saturation * 1.02;
  w.shadowTint.lerp(c(0.95, 1.0, 1.06), 0.6);
  w.lightTint.lerp(c(1.02, 1.0, 0.98), 0.6);
  w.shafts = 0;
  w.bloom = m.bloom * 1.1;
  return w;
}

/** Schnee liegt nur in der Wortstadt – im Dschungel bleibt es warm. */
export const moodsOf = (world: WorldId, snow = false): readonly Mood[] => (world === 'tempel' ? TEMPLE_MOODS : snow ? WINTER_MOODS : MOODS);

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

/** Stelle in den Listen oben: 0 Tag, 1 Abendlicht, 2 Nacht, 3 Morgen (in beiden Welten gleich geordnet). */
export function moodFor(daytime: Daytime, hour: number): number {
  if (daytime !== 'auto') return { day: 0, evening: 1, night: 2, morning: 3 }[daytime];
  if (hour >= 5 && hour < 10) return 3;
  if (hour >= 10 && hour < 17) return 0;
  if (hour >= 17 && hour < 21) return 1;
  return 2;
}

/** Liegt Schnee? „Auto“ folgt dem Kalender: Dezember bis Februar (month: 0 = Januar). */
export const snowFor = (season: Season, month: number): boolean => (season === 'auto' ? month === 11 || month < 2 : season === 'winter');

/**
 * Regnet es hinter dem Tunnel mit dieser Nummer? „Auto“: ab und zu, nie zweimal hintereinander und nie am Anfang
 * (0). Die Nummern zählen die Tunnel seit dem Öffnen der Seite; seed macht jeden Besuch anders.
 */
export function rainFor(season: Season, section: number, seed = 0): boolean {
  if (season !== 'auto') return season === 'rain';
  if (section < 1) return false;
  const draw = (n: number) => {
    const x = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
    return x - Math.floor(x) < 0.36;
  };
  return draw(section) && !(section > 1 && rainFor(season, section - 1, seed));
}
