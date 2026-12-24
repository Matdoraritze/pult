// Rechnen auf der Weltkugel: Entfernung, Route, geschätzte Flugzeit. Alles örtlich, ohne Karten- oder Flugdienst.
export interface Point {
  lat: number;
  lon: number;
}

const RAD = Math.PI / 180;
/** Mittlerer Erdradius in Kilometern */
const EARTH = 6371;
/** Reisetempo eines Verkehrsflugzeugs und Zuschlag für Start und Landung */
export const CRUISE_KMH = 850;
export const TAXI_MIN = 30;

export type Vec = readonly [number, number, number];

export function toVec({ lat, lon }: Point): Vec {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)];
}

export const toPoint = ([x, y, z]: Vec): Point => ({ lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD });

/** Winkel zwischen zwei Orten, vom Erdmittelpunkt aus */
export function angle(a: Point, b: Point): number {
  const u = toVec(a);
  const v = toVec(b);
  const cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  return Math.atan2(cross, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);
}

/** Luftlinie in Kilometern */
export const distance = (a: Point, b: Point) => angle(a, b) * EARTH;

/** Punkt auf dem kürzesten Weg, k von 0 (a) bis 1 (b) */
export function along(a: Point, b: Point, k: number): Point {
  const w = angle(a, b);
  if (w < 1e-6) return { ...a };
  const u = toVec(a);
  const v = toVec(b);
  // genau gegenüber gibt es keinen kürzesten Weg: Dann geht es über den Pol
  if (Math.PI - w < 1e-4) return k < 0.5 ? along(a, { lat: 90, lon: 0 }, k * 2) : along({ lat: 90, lon: 0 }, b, k * 2 - 1);
  const p = Math.sin((1 - k) * w) / Math.sin(w);
  const q = Math.sin(k * w) / Math.sin(w);
  return toPoint([p * u[0] + q * v[0], p * u[1] + q * v[1], p * u[2] + q * v[2]]);
}

/** Geschätzte Flugzeit in Minuten, auf fünf gerundet: Luftlinie im Reisetempo plus Start und Landung. */
export const flightMinutes = (km: number) => Math.round((TAXI_MIN + (km / CRUISE_KMH) * 60) / 5) * 5;

const near = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

/** Welches Meer liegt hier? (Grobe Kästen, nur für Punkte auf dem Wasser) */
export function seaAt({ lat, lon }: Point): string {
  if (lat > 70) return 'über dem Nordpolarmeer';
  if (lat < -60) return 'über dem Südpolarmeer';
  if (near(lat, 40.5, 47.5) && near(lon, 27.5, 42)) return 'über dem Schwarzen Meer';
  if (near(lat, 36, 47.5) && near(lon, 46, 55)) return 'über dem Kaspischen Meer';
  if (near(lat, 30, 46) && near(lon, -5.5, 36.5)) return 'über dem Mittelmeer';
  if (near(lat, 53.4, 66) && near(lon, 9.6, 30.5)) return 'über der Ostsee';
  if (near(lat, 51, 61) && near(lon, -3, 9.6)) return 'über der Nordsee';
  if (near(lat, 12, 30) && near(lon, 32, 43.5)) return 'über dem Roten Meer';
  if (near(lat, 23.5, 30.5) && near(lon, 47.5, 57)) return 'über dem Persischen Golf';
  if (near(lat, 18, 31) && near(lon, -98, -82)) return 'über dem Golf von Mexiko';
  if (near(lat, 9, 21) && near(lon, -88, -61)) return 'über der Karibik';
  if (near(lat, 0, 24) && near(lon, 100, 121)) return 'über dem Südchinesischen Meer';
  if (lat < 30 && ((lon > 20 && lon < 100) || (lat < 6 && lon >= 100 && lon < 106) || (lat < -9 && lon >= 100 && lon < 146))) return 'über dem Indischen Ozean';
  const atlantic = lat < 9 ? lon > -72 && lon <= 20 : lat < 21 ? lon > -84 && lon <= 20 : lon > -100 && lon <= 20;
  return atlantic ? 'über dem Atlantik' : 'über dem Pazifik';
}
