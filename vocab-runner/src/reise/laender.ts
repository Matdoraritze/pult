// Länderumrisse: gepackte Grenzlinien entpacken und nachsehen, welches Land unter einem Punkt liegt.
import data from './daten/welt.json';
import { distance, seaAt, toVec, type Point } from './rechnen';
import { CITIES, nearestCity, type City } from './orte';

/** Eine geschlossene Küsten- oder Grenzlinie: Länge und Breite im Wechsel, in Grad */
export interface Ring {
  pts: Float32Array;
  /** dieselben Punkte auf der Einheitskugel */
  vec: Float32Array;
  /** Mitte (Einheitskugel) und Halbmesser als Winkel */
  mid: readonly [number, number, number];
  reach: number;
  box: { w: number; s: number; e: number; n: number };
}

export interface Country {
  id: string;
  name: string;
  continent: string;
  pop: number;
  /** gehört zu (Ländercode), bei Überseegebieten */
  owner?: string;
  label: Point;
  rings: Ring[];
  /** dasselbe mit weniger Punkten, für die ganze Kugel */
  rough: Ring[];
  /** Breite des größten Stücks in Grad, für die Beschriftung */
  size: number;
}

interface Raw {
  arcs: string[];
  countries: { id: string; name: string; continent: string; pop: number; owner?: string; lon: number; lat: number; rings: number[][] }[];
  lakes: number[][];
}

/** Polyline-Verfahren: Zahlen in Fünfergruppen, Schritt für Schritt aufaddiert, Hundertstelgrad */
export function unpack(text: string): number[] {
  const out: number[] = [];
  const at = [0, 0];
  let i = 0;
  while (i < text.length) {
    for (const axis of [0, 1]) {
      let n = 0;
      let shift = 0;
      let b: number;
      do {
        b = text.charCodeAt(i++) - 63;
        n |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      at[axis] += n & 1 ? ~(n >> 1) : n >> 1;
      out.push(at[axis] / 100);
    }
  }
  return out;
}

function vectors(pts: ArrayLike<number>): Float32Array {
  const v = new Float32Array((pts.length / 2) * 3);
  for (let i = 0, k = 0; i < pts.length; i += 2) {
    const [x, y, z] = toVec({ lon: pts[i], lat: pts[i + 1] });
    v[k++] = x;
    v[k++] = y;
    v[k++] = z;
  }
  return v;
}

function makeRing(list: number[]): Ring {
  const pts = Float32Array.from(list);
  const vec = vectors(pts);
  let x = 0;
  let y = 0;
  let z = 0;
  const box = { w: 180, s: 90, e: -180, n: -90 };
  for (let i = 0, k = 0; k < vec.length; i += 2, k += 3) {
    x += vec[k];
    y += vec[k + 1];
    z += vec[k + 2];
    box.w = Math.min(box.w, pts[i]);
    box.e = Math.max(box.e, pts[i]);
    box.s = Math.min(box.s, pts[i + 1]);
    box.n = Math.max(box.n, pts[i + 1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  const mid = [x / l, y / l, z / l] as const;
  let least = 1;
  for (let k = 0; k < vec.length; k += 3) least = Math.min(least, vec[k] * mid[0] + vec[k + 1] * mid[1] + vec[k + 2] * mid[2]);
  return { pts, vec, mid, reach: Math.acos(Math.max(-1, least)), box };
}

const raw = data as unknown as Raw;
const lines = raw.arcs.map(unpack);

/** Grobe Stufe: Punkte unter etwa einem Bildpunkt Abstand weglassen. Enden bleiben, damit Nachbarn weiter aneinanderpassen. */
const STEP = 0.32;
const roughLines = lines.map((l) => {
  const out = l.slice(0, 2);
  for (let i = 2; i < l.length - 2; i += 2) {
    const dx = (l[i] - out[out.length - 2]) * Math.cos((l[i + 1] * Math.PI) / 180);
    if (Math.hypot(dx, l[i + 1] - out[out.length - 1]) >= STEP) out.push(l[i], l[i + 1]);
  }
  return l.length > 2 ? [...out, ...l.slice(-2)] : out;
});

function join(refs: number[], from: number[][] = lines): Ring {
  const out: number[] = [];
  for (const r of refs) {
    const line = from[r < 0 ? ~r : r];
    const n = line.length / 2;
    // Der erste Punkt einer Linie ist der letzte der vorigen
    for (let i = out.length ? 1 : 0; i < n; i++) {
      const k = r < 0 ? n - 1 - i : i;
      out.push(line[k * 2], line[k * 2 + 1]);
    }
  }
  return makeRing(out);
}

export const COUNTRIES: readonly Country[] = raw.countries.map((c) => {
  const rings = c.rings.map((r) => join(r));
  // Inselchen unter einem halben Bildpunkt fallen in der groben Stufe weg
  const rough = c.rings.map((r) => join(r, roughLines)).filter((r) => r.reach > 0.002);
  return { id: c.id, name: c.name, continent: c.continent, pop: c.pop, ...(c.owner ? { owner: c.owner } : {}), label: { lon: c.lon, lat: c.lat }, rings, rough, size: Math.max(...rings.map((r) => Math.min(r.box.e - r.box.w, (r.reach * 180) / Math.PI * 1.5))) };
});

/** nach Größe, für die Beschriftung */
export const BY_SIZE: readonly Country[] = [...COUNTRIES].sort((a, b) => b.size - a.size);

export const LAKES: readonly Ring[] = raw.lakes.map((r) => join(r));

/** Alle Grenzlinien einzeln (jede nur einmal), ohne den künstlichen Schnitt an der Datumsgrenze */
export const BORDERS: readonly Ring[] = lines.filter((l) => l.length > 2).map(makeRing);
export const ROUGH_BORDERS: readonly Ring[] = roughLines.map(makeRing).filter((r) => r.reach > 0.002);

const byId = new Map(COUNTRIES.map((c) => [c.id, c]));
export const country = (iso: string) => byId.get(iso);
export const countryName = (iso: string) => byId.get(iso)?.name ?? iso;

export function inRing({ pts, box }: Pick<Ring, 'pts' | 'box'>, lon: number, lat: number): boolean {
  if (lon < box.w || lon > box.e || lat < box.s || lat > box.n) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const yi = pts[i + 1];
    const yj = pts[j + 1];
    if (yi > lat !== yj > lat && lon < ((pts[j] - pts[i]) * (lat - yi)) / (yj - yi) + pts[i]) inside = !inside;
  }
  return inside;
}

/** Land unter dem Punkt. Kleine Länder innerhalb großer (Vatikan, Lesotho) gewinnen. */
export function countryAt({ lon, lat }: Point): Country | null {
  let best: Country | null = null;
  for (const c of COUNTRIES) if (c.rings.some((r) => inRing(r, lon, lat)) && (!best || c.size < best.size)) best = c;
  return best;
}

export const citiesOf = (iso: string): City[] => CITIES.filter((c) => c.country === iso);

/** „bei Dublin“, „über Kanada“, „über dem Atlantik“ */
export function whereabouts(p: Point): string {
  const city = nearestCity(p, 120);
  if (city) return distance(p, city) < 15 ? `in ${city.name}` : `bei ${city.name}`;
  const c = countryAt(p);
  if (c) return `über ${withArticle(c)}`;
  return seaAt(p);
}

/** Länder, die im Deutschen einen Artikel tragen (hier im 3. Fall nach „über“ … „wo?“) */
const ARTICLE: Record<string, string> = { TR: 'der Türkei', CH: 'der Schweiz', UA: 'der Ukraine', MN: 'der Mongolei', SK: 'der Slowakei', US: 'den USA', NL: 'den Niederlanden', PH: 'den Philippinen', AE: 'den Vereinigten Arabischen Emiraten', IR: 'dem Iran', IQ: 'dem Irak', SD: 'dem Sudan', SS: 'dem Südsudan', TD: 'dem Tschad', NE: 'dem Niger', CI: 'der Elfenbeinküste', EH: 'der Westsahara', CF: 'der Zentralafrikanischen Republik', CD: 'der Demokratischen Republik Kongo', CG: 'der Republik Kongo', DO: 'der Dominikanischen Republik', GB: 'dem Vereinigten Königreich', YE: 'dem Jemen', LB: 'dem Libanon', AQ: 'der Antarktis', BS: 'den Bahamas', MV: 'den Malediven', SC: 'den Seychellen', SB: 'den Salomonen' };
export const withArticle = (c: Pick<Country, 'id' | 'name'>) => ARTICLE[c.id] ?? c.name;
