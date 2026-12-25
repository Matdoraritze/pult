// Städte der Lernreise: Tabelle lesen, suchen, den nächsten Ort finden.
import { ORTE } from './daten/orte';
import { distance, type Point } from './rechnen';

export interface City extends Point {
  id: string;
  name: string;
  /** Ländercode (ISO 3166) */
  country: string;
  capital: boolean;
  zone: string;
  /** 1 (schon auf der ganzen Kugel beschriftet) bis 4 */
  rank: number;
  fact?: string;
}

/** Ohne Akzente und Groß-/Kleinschreibung: „São“ = „sao“, „Zürich“ = „zuerich“ = „zurich“ */
export const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function readCities(sheet: string): City[] {
  return sheet
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [country, raw, lat, lon, zone, rank, fact] = line.split('|');
      const name = raw.replace(/^\*/, '');
      return { id: `${country.toLowerCase()}-${plain(name).replace(/ /g, '-')}`, name, country, capital: raw.startsWith('*'), lat: Number(lat), lon: Number(lon), zone, rank: Number(rank), ...(fact ? { fact } : {}) };
    });
}

export const CITIES: readonly City[] = readCities(ORTE);
const byId = new Map(CITIES.map((c) => [c.id, c]));
export const cityById = (id: string | null | undefined) => (id ? byId.get(id) : undefined);

const COLLATE = new Intl.Collator('de');

/** Treffer für die Suche: Wortanfang vor Wortmitte, Stadt vor Land, Bekanntes zuerst. */
export function searchCities(query: string, countryName: (iso: string) => string): City[] {
  const q = plain(query);
  // „Zuerich“ und „Koeln“ meinen Zürich und Köln
  const alt = q.replace(/ue/g, 'u').replace(/oe/g, 'o').replace(/ae/g, 'a');
  const score = (c: City): number => {
    if (!q) return 1;
    const name = plain(c.name);
    const land = plain(countryName(c.country));
    for (const s of q === alt ? [q] : [q, alt]) {
      if (name.startsWith(s)) return 4;
      if (name.split(' ').some((w) => w.startsWith(s))) return 3;
      if (land.startsWith(s) || c.country.toLowerCase() === s) return 2;
      if (s.length > 2 && (name.includes(s) || land.includes(s))) return 1;
    }
    return 0;
  };
  return CITIES.map((c) => ({ c, n: score(c) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.c.rank - b.c.rank || COLLATE.compare(a.c.name, b.c.name))
    .map((x) => x.c);
}

export function nearestCity(p: Point, within = 220): City | null {
  let best: City | null = null;
  let least = within;
  for (const c of CITIES) {
    if (Math.abs(c.lat - p.lat) > 3) continue;
    const d = distance(p, c);
    if (d < least) {
      least = d;
      best = c;
    }
  }
  return best;
}

/** Ortszeit, falls das Gerät die Zeitzone kennt */
export function localTime(zone: string, now = Date.now()): string | null {
  try {
    return new Intl.DateTimeFormat('de-DE', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(now);
  } catch {
    return null;
  }
}
