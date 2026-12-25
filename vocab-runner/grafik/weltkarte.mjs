// Baut die Weltkarte der Lernreise (src/reise/daten/welt.json) aus den gemeinfreien Daten von Natural Earth.
// Nur für die Entwicklung; das Ergebnis liegt im Projekt, die Website lädt nichts nach.
//
//   1. Grenzen holen (deutsche Sichtweise auf umstrittene Gebiete):
//      https://github.com/nvkelso/natural-earth-vector → geojson/ne_10m_admin_0_countries_deu.geojson und ne_50m_lakes.geojson
//   2. In einem leeren Ordner: npm i topojson-server@3 topojson-simplify@3 topojson-client@3
//   3. node grafik/weltkarte.mjs <Ordner mit den Daten> <Ordner aus 2.>
//
// Format: Alle Grenzlinien stehen einmal in „arcs“, als Text im Polyline-Verfahren (Hundertstelgrad, erst Länge, dann
// Breite). Länder verweisen darauf; eine negative Zahl ~i heißt „Linie i rückwärts“.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [data, tools] = process.argv.slice(2);
const need = createRequire(resolve(tools, 'x.js'));
const { topology } = need('topojson-server');
const { presimplify, simplify, sphericalTriangleArea, sphericalRingArea } = need('topojson-simplify');
const read = (f) => JSON.parse(readFileSync(resolve(data, f), 'utf8'));

const CONTINENT = { Europe: 'Europa', Asia: 'Asien', Africa: 'Afrika', 'North America': 'Nordamerika', 'South America': 'Südamerika', Oceania: 'Ozeanien', Antarctica: 'Antarktis', 'Seven seas (open ocean)': '' };
/** Stützpunkte, Riffe und unbewohnte Kleinstgebiete: auf dieser Karte nicht zu sehen */
const SKIP = new Set(['ESB', 'WSB', 'USG', 'BRI', 'BRT', 'PGA', 'SCR', 'CSI', 'ATC', 'CLP', 'UMI', 'HMD', 'IOA', 'IOT']);
/** Namen, wie sie im Deutschen üblich sind */
const NAME = { US: 'USA', GB: 'Vereinigtes Königreich', CN: 'China', CD: 'Demokratische Republik Kongo', CG: 'Republik Kongo', KR: 'Südkorea', KP: 'Nordkorea', CZ: 'Tschechien', FM: 'Mikronesien', MK: 'Nordmazedonien', SZ: 'Eswatini', TL: 'Osttimor', MO: 'Macau', CY: 'Zypern', KY: 'Kaimaninseln', HK: 'Hongkong', TW: 'Taiwan', BY: 'Belarus', MM: 'Myanmar', CV: 'Kap Verde', VA: 'Vatikanstadt', IE: 'Irland', GE: 'Georgien', LA: 'Laos', SY: 'Syrien', IR: 'Iran', VE: 'Venezuela', BO: 'Bolivien', TZ: 'Tansania', MD: 'Moldau', RU: 'Russland', BS: 'Bahamas', GM: 'Gambia', CI: 'Elfenbeinküste', FK: 'Falklandinseln', SH: 'St. Helena' };
const PLACE = { MV: 'Asien', MU: 'Afrika', SC: 'Afrika', SH: 'Afrika', TF: 'Antarktis', GS: 'Südamerika' };
const OWNER = { 'United Kingdom': 'GB', France: 'FR', 'United States of America': 'US', Denmark: 'DK', Netherlands: 'NL', Australia: 'AU', 'New Zealand': 'NZ', China: 'CN', Finland: 'FI', Norway: 'NO' };

const src = read('deu.geojson');
const features = src.features
  .filter((f) => !SKIP.has(f.properties.ADM0_A3))
  .map((f) => {
    const p = f.properties;
    const id = p.ISO_A2_EH;
    return { type: 'Feature', id, properties: { id, name: NAME[id] ?? p.NAME_DE, continent: PLACE[id] ?? CONTINENT[p.CONTINENT] ?? '', pop: Math.round(p.POP_EST), owner: OWNER[p.SOVEREIGNT] === id ? undefined : OWNER[p.SOVEREIGNT], lon: p.LABEL_X, lat: p.LABEL_Y }, geometry: f.geometry };
  });
const lakes = read('ne_50m_lakes.geojson').features.filter((f) => f.properties.scalerank <= 0 && f.properties.featurecla === 'Lake').map((f) => ({ type: 'Feature', properties: {}, geometry: f.geometry }));

let topo = topology({ c: { type: 'FeatureCollection', features }, l: { type: 'FeatureCollection', features: lakes } }, 1e6);
topo = presimplify(topo, sphericalTriangleArea);
// Kleinste Flächen, die noch einen Punkt wert sind (Raumwinkel): etwa 12 km Kantenlänge
topo = simplify(topo, Number(process.env.FEIN ?? 5e-6));
// Winzige Inseln weg – außer der größten jedes Landes, damit auch Malta und Tuvalu da sind
const area = (ring) => Math.abs(sphericalRingArea(ring));
const { feature } = need('topojson-client');
const least = Number(process.env.INSEL ?? 6e-6);
for (const g of topo.objects.c.geometries.concat(topo.objects.l.geometries)) {
  if (g.type === 'Polygon') { g.type = 'MultiPolygon'; g.arcs = [g.arcs]; }
  const polys = feature(topo, g).geometry.coordinates;
  const size = polys.map((p) => area(p[0]));
  const top = size.indexOf(Math.max(...size));
  g.arcs = g.arcs.filter((_, i) => i === top || size[i] > least).map((p, i) => [p[0]]);
}
const used = new Map();
const round = (v) => Math.round(v * 100);
const lines = topo.arcs.map((arc) => {
  const pts = [];
  for (const [x, y] of arc) {
    const p = [round(x), round(y)];
    const last = pts[pts.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
  }
  return pts;
});
const code = (v) => {
  let n = v < 0 ? ~(v << 1) : v << 1;
  let s = '';
  while (n >= 0x20) { s += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; }
  return s + String.fromCharCode(n + 63);
};
const encode = (pts) => { let x = 0, y = 0; return pts.map(([a, b]) => { const s = code(a - x) + code(b - y); x = a; y = b; return s; }).join(''); };
const arcs = [];
const ref = (i) => {
  const k = i < 0 ? ~i : i;
  if (!used.has(k)) { used.set(k, arcs.length); arcs.push(encode(lines[k])); }
  const n = used.get(k);
  return i < 0 ? ~n : n;
};
const rings = (g) => g.arcs.map((p) => p[0].map(ref));
const c1 = (v) => Math.round(v * 10) / 10;
const countries = topo.objects.c.geometries
  .map((g) => ({ ...g.properties, lon: c1(g.properties.lon), lat: c1(g.properties.lat), rings: rings(g) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'de'));
const out = { quelle: 'Natural Earth 1:10m, gemeinfrei, deutsche Sichtweise; vereinfacht', arcs: [], countries, lakes: topo.objects.l.geometries.map(rings).flat() };
out.arcs = arcs;
writeFileSync(new URL('../src/reise/daten/welt.json', import.meta.url), JSON.stringify(out));
console.log(countries.length, 'Länder', arcs.length, 'Linien', lines.reduce((n, l, i) => n + (used.has(i) ? l.length : 0), 0), 'Punkte', JSON.stringify(out).length, 'Bytes');
