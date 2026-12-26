import { beforeEach, describe, expect, it } from 'vitest';
import { BORDERS, COUNTRIES, LAKES, country, countryAt, countryName, unpack, whereabouts } from '../../src/reise/laender';
import { CITIES, cityById, localTime, nearestCity, searchCities } from '../../src/reise/orte';
import { along, distance, flightMinutes, seaAt } from '../../src/reise/rechnen';
import {
  DAILY,
  TOTAL,
  addLearning,
  adjust,
  arrived,
  asPlace,
  book,
  changeTrip,
  cleanTrip,
  clockSeconds,
  closeClock,
  endTrip,
  newTrip,
  mainTopic,
  nextStop,
  passStamps,
  placeAlong,
  setDraft,
  span,
  startTrip,
  stopsAhead,
  suggest,
  toggleClock,
  travel,
  type Trip,
} from '../../src/reise/reise';
import { millerLat, millerY, wrap } from '../../src/reise/weltbild';
import { flushShelves } from '../../src/vocab/ablage';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { initStore } from '../../src/vocab/store';

const city = (id: string) => cityById(id)!;
const berlin = city('de-berlin');
const newYork = city('us-new-york');
const DAY = 864e5;
const trip = (total = 480, daily = 30): Trip => newTrip(asPlace(berlin), asPlace(newYork), total, daily, 1000);

describe('Entfernung und Flugzeit', () => {
  it('Luftlinien stimmen auf ein Prozent', () => {
    const known: [string, string, number][] = [
      ['de-berlin', 'us-new-york', 6385],
      ['de-berlin', 'jp-tokio', 8920],
      ['gb-london', 'au-sydney', 16990],
      ['fr-paris', 'za-kapstadt', 9340],
      ['us-los-angeles', 'jp-tokio', 8815],
    ];
    for (const [a, b, km] of known) expect(Math.abs(distance(city(a), city(b)) - km) / km, `${a} ${b}`).toBeLessThan(0.012);
  });

  it('Berlin nach New York: etwa acht Stunden, acht Lernstunden', () => {
    const s = suggest(berlin, newYork);
    expect(s.flight).toBe(480);
    expect(s.total).toBe(480);
  });

  it('Flugzeiten sind plausibel und auf fünf Minuten gerundet', () => {
    expect(flightMinutes(500)).toBe(65);
    expect(flightMinutes(18000)).toBeGreaterThan(20 * 60);
    for (const km of [10, 333, 4711, 19999]) expect(flightMinutes(km) % 5).toBe(0);
  });

  it('der Weg folgt dem Großkreis, auch über die Datumsgrenze und zum Gegenpunkt', () => {
    expect(along(berlin, newYork, 0).lat).toBeCloseTo(berlin.lat, 5);
    expect(along(berlin, newYork, 1).lon).toBeCloseTo(newYork.lon, 5);
    // Über den Nordatlantik geht es nördlicher als beide Orte
    expect(along(berlin, newYork, 0.45).lat).toBeGreaterThan(berlin.lat);
    const half = along(berlin, newYork, 0.5);
    expect(distance(berlin, half)).toBeCloseTo(distance(half, newYork), 3);
    const pacific = along(city('jp-tokio'), city('us-los-angeles'), 0.5);
    expect(Math.abs(pacific.lon)).toBeGreaterThan(150);
    for (const k of [0, 0.2, 0.5, 0.9, 1]) {
      const p = along({ lat: 10, lon: 20 }, { lat: -10, lon: -160 }, k);
      expect(Number.isFinite(p.lat) && Number.isFinite(p.lon)).toBe(true);
    }
    expect(along(berlin, berlin, 0.5)).toMatchObject({ lat: berlin.lat, lon: berlin.lon });
  });
});

describe('Orte und Länder', () => {
  it('jede Zeile der Städtetabelle ist vollständig und eindeutig', () => {
    expect(CITIES.length).toBeGreaterThan(300);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
    for (const c of CITIES) {
      expect(c.name.length, c.id).toBeGreaterThan(1);
      expect(Math.abs(c.lat), c.id).toBeLessThanOrEqual(90);
      expect(Math.abs(c.lon), c.id).toBeLessThanOrEqual(180);
      expect([1, 2, 3, 4], c.id).toContain(c.rank);
      expect(localTime(c.zone), `${c.id} ${c.zone}`).toMatch(/^\d\d:\d\d$/);
      expect(country(c.country) ?? ['RE', 'SJ'].includes(c.country), `${c.id} ${c.country}`).toBeTruthy();
    }
  });

  it('je Land höchstens eine Hauptstadt, und fast jeder Staat hat eine', () => {
    const caps = CITIES.filter((c) => c.capital).map((c) => c.country);
    expect(new Set(caps).size).toBe(caps.length);
    const without = COUNTRIES.filter((c) => !c.owner && c.pop > 100_000 && !caps.includes(c.id)).map((c) => c.id);
    expect(without).toEqual(['EH']);
  });

  it('Städte liegen auf der Karte in ihrem Land', () => {
    // Vereinfachte Küsten: Hafenstädte dürfen knapp im Wasser liegen, aber nicht im Nachbarland
    const wrong = CITIES.filter((c) => {
      const at = countryAt(c);
      return at && at.id !== c.country;
    }).map((c) => c.name);
    expect(wrong.length, wrong.join(', ')).toBeLessThan(12);
    expect(countryAt(berlin)?.id).toBe('DE');
    expect(countryAt({ lat: 46.6, lon: 2.4 })?.id).toBe('FR');
    expect(countryAt({ lat: -29.6, lon: 28.2 })?.id).toBe('LS');
    expect(countryAt({ lat: 40, lon: -40 })).toBeNull();
  });

  it('Umrisse sind vollständig und bleiben klein', () => {
    expect(COUNTRIES.length).toBeGreaterThan(220);
    for (const c of COUNTRIES) {
      expect(c.rings.length, c.name).toBeGreaterThan(0);
      expect(c.name && c.continent !== undefined, c.id).toBeTruthy();
    }
    expect(LAKES.length).toBeGreaterThan(5);
    expect(BORDERS.reduce((n, b) => n + b.pts.length / 2, 0)).toBeLessThan(25_000);
    expect(unpack('??')).toEqual([0, 0]);
  });

  it('Suche: Umlaute, Akzente, Länder, Wortanfang zuerst', () => {
    const names = (q: string) => searchCities(q, countryName).map((c) => c.name);
    expect(names('zürich')[0]).toBe('Zürich');
    expect(names('zurich')[0]).toBe('Zürich');
    expect(names('Zuerich')[0]).toBe('Zürich');
    expect(names('sao')[0]).toMatch(/^São/);
    expect(names('new')[0]).toBe('New York');
    expect(names('japan')).toContain('Kyoto');
    expect(names('york')[0]).toBe('New York');
    expect(names('gibtesnicht')).toEqual([]);
    expect(names('').length).toBe(CITIES.length);
  });

  it('sagt, wo man gerade ist', () => {
    expect(whereabouts(berlin)).toBe('in Berlin');
    expect(whereabouts(along(berlin, newYork, 0.5))).toBe('über dem Atlantik');
    expect(whereabouts({ lat: 66, lon: 100 })).toBe('über Russland');
    expect(whereabouts({ lat: 39.5, lon: -99 })).toBe('über den USA');
    expect(seaAt({ lat: 35, lon: 18 })).toBe('über dem Mittelmeer');
    expect(seaAt({ lat: 0, lon: -140 })).toBe('über dem Pazifik');
    expect(seaAt({ lat: -20, lon: 80 })).toBe('über dem Indischen Ozean');
    expect(nearestCity({ lat: 0, lon: -140 })).toBeNull();
  });

  it('flache Karte: hin und zurück', () => {
    for (const lat of [-60, -10, 0, 33, 71]) expect(millerLat(millerY(lat))).toBeCloseTo(lat, 6);
    expect(wrap(190)).toBe(-170);
    expect(wrap(-190)).toBe(170);
  });
});

describe('Lernreise', () => {
  it('teilt die Zeit in Etappen; ein kleiner Rest gehört zur letzten', () => {
    expect(stopsAhead(trip(480, 30))).toHaveLength(16);
    expect(stopsAhead(trip(485, 30))).toHaveLength(16);
    expect(stopsAhead(trip(490, 30))).toHaveLength(17);
    expect(stopsAhead(trip(20, 60))).toEqual([1200]);
  });

  it('jede Lerneinheit bringt weiter, Etappen werden gezählt, auch mehrere auf einmal', () => {
    let t = trip();
    let r = book(t, 600, 'runde', 'Unit 1', 10 * DAY);
    expect(r.reached).toHaveLength(0);
    t = r.trip;
    expect(placeAlong(t, t.done).lon).toBeLessThan(berlin.lon);
    r = book(t, 1300, 'runde', 'Unit 1', 10 * DAY);
    expect(r.reached.map((s) => s.done)).toEqual([1800]);
    r = book(r.trip, 4000, 'uhr', 'Buch', 11 * DAY);
    expect(r.reached.map((s) => s.done)).toEqual([3600, 5400]);
    expect(Object.values(r.trip.days)).toEqual([1900, 4000]);
    expect(r.trip.units).toHaveLength(3);
  });

  it('am Ziel ist Schluss, mehr zählt nicht', () => {
    const r = book(trip(15, 5), 5000, 'uhr', '', DAY);
    expect(arrived(r.trip)).toBe(true);
    expect(r.trip.done).toBe(900);
    expect(r.reached).toHaveLength(3);
    expect(stopsAhead(r.trip)).toEqual([]);
  });

  it('Anpassen: Gelerntes und geschaffte Etappen bleiben, kürzer als gelernt geht nicht', () => {
    const t = book(trip(), 4000, 'runde', '', DAY).trip;
    const longer = adjust(t, { total: 600, daily: 45 }, 2 * DAY);
    expect(longer.done).toBe(4000);
    expect(longer.stops).toHaveLength(2);
    expect(nextStop(longer)).toBe(3600 + 45 * 60);
    const short = adjust(t, { total: 15 }, 2 * DAY);
    expect(short.total).toBe(4000);
    expect(arrived(short)).toBe(true);
    expect(short.stops[short.stops.length - 1].done).toBe(4000);
    expect(adjust(t, { daily: 9999 }, 0).daily).toBe(DAILY.max * 60);
    expect(adjust(t, { total: 1e9 }, 0).total).toBe(TOTAL.max * 60);
  });

  it('kaputte Stände werden abgelehnt oder zurechtgerückt', () => {
    expect(cleanTrip(null)).toBeNull();
    expect(cleanTrip({ from: berlin })).toBeNull();
    expect(cleanTrip({ ...trip(), total: 'viel' })).toBeNull();
    const t = cleanTrip({ ...trip(), done: 1e9, shown: 1e9, stops: [null, { done: 1800, at: 5 }, { done: 'x' }], units: 'nein', days: { quatsch: 3, '2026-12-24': 60 } })!;
    expect(t.done).toBe(t.total);
    expect(t.stops).toHaveLength(1);
    expect(t.units).toEqual([]);
    expect(t.days).toEqual({ '2026-12-24': 60 });
  });

  it('schreibt Zeiten lesbar', () => {
    expect([span(0), span(40), span(60), span(3600), span(3900), span(29 * 60)]).toEqual(['0 min', '40 s', '1 min', '1 h', '1 h 5 min', '29 min']);
  });
});

describe('Lernreise im Speicher', () => {
  let kv: KV;
  beforeEach(async () => {
    kv = memoryKv();
    await initStore(kv);
  });
  const reload = async () => {
    await flushShelves();
    await initStore(kv);
  };

  it('Reise, Fortschritt und Planung überstehen das Schließen des Browsers', async () => {
    setDraft({ from: asPlace(berlin), to: asPlace(newYork), total: 300 });
    await reload();
    expect(travel.get().draft).toMatchObject({ to: { name: 'New York' }, total: 300, daily: DAILY.start });
    startTrip(asPlace(berlin), asPlace(newYork), 480, 30);
    expect(travel.get().draft.to).toBeNull();
    expect(addLearning(600, 'runde', 'Unit 3')).toEqual({ sec: 600, reached: 0, arrived: false });
    await reload();
    expect(travel.get().trip).toMatchObject({ done: 600, to: { name: 'New York' } });
  });

  it('Pause: Runden zählen nicht, nichts geht verloren', () => {
    startTrip(asPlace(berlin), asPlace(newYork), 480, 30);
    addLearning(600, 'runde', '');
    changeTrip({ paused: true });
    expect(addLearning(600, 'runde', '')).toBeNull();
    expect(travel.get().trip!.done).toBe(600);
    changeTrip({ paused: false });
    expect(addLearning(600, 'runde', '')).not.toBeNull();
  });

  it('ohne Reise und bei winzigen Runden wird nichts gebucht', () => {
    expect(addLearning(600, 'runde', '')).toBeNull();
    startTrip(asPlace(berlin), asPlace(newYork), 480, 30);
    expect(addLearning(2, 'runde', '')).toBeNull();
  });

  it('Abbrechen behält die Lernzeit in der Liste, eine unbegonnene Reise verschwindet ganz', () => {
    startTrip(asPlace(berlin), asPlace(newYork), 480, 30);
    endTrip();
    expect(travel.get()).toMatchObject({ trip: null, past: [] });
    startTrip(asPlace(berlin), asPlace(newYork), 480, 30);
    addLearning(900, 'runde', '');
    endTrip();
    expect(travel.get().past[0]).toMatchObject({ from: 'Berlin', to: 'New York', done: 900, days: 1 });
  });

  it('Lernuhr läuft auch bei geschlossener Seite weiter, und Runden zählen dabei nicht doppelt', async () => {
    startTrip(asPlace(berlin), asPlace(newYork), 480, 30);
    toggleClock();
    expect(addLearning(300, 'runde', '')).toBeNull();
    await reload();
    const c = travel.get().clock!;
    expect(clockSeconds(c, c.since! + 90_000)).toBeCloseTo(90, 5);
    toggleClock();
    expect(travel.get().clock!.since).toBeNull();
    expect(closeClock(25, 'Buch')).toMatchObject({ sec: 1500 });
    expect(travel.get().trip!.units[0]).toMatchObject({ kind: 'uhr', what: 'Buch', sec: 1500 });
    expect(travel.get().clock).toBeNull();
  });

  it('Reisepass: Stempel mit Ankunftstag und meistgelerntem Thema, nur für erreichte Ziele', async () => {
    startTrip(asPlace(berlin), asPlace(newYork), 60, 30);
    addLearning(900, 'runde', 'Weimar');
    expect(passStamps(travel.get())).toEqual([]);
    addLearning(600, 'runde', 'Zellen');
    addLearning(1200, 'runde', 'Zellen');
    expect(passStamps(travel.get())).toEqual([]);
    addLearning(3000, 'uhr', 'Alle Themen');
    // angekommen: der Stempel ist da, bevor die Reise beendet wird, und danach derselbe
    const [first, ...none] = passStamps(travel.get());
    expect(none).toEqual([]);
    expect(first).toMatchObject({ name: 'New York', city: 'us-new-york', country: 'US', topic: 'Zellen', at: travel.get().trip!.stops.at(-1)!.at });
    endTrip();
    expect(passStamps(travel.get())).toEqual([first]);
    // abgebrochene Reisen bekommen keinen
    startTrip(asPlace(newYork), asPlace(berlin), 60, 30);
    addLearning(900, 'runde', 'Weimar');
    endTrip();
    expect(travel.get().past).toHaveLength(2);
    expect(passStamps(travel.get())).toEqual([first]);
    await reload();
    expect(passStamps(travel.get())).toEqual([first]);
  });

  it('Reisepass: Reisen aus früheren Fassungen behalten ihren Stempel, nur ohne Thema', () => {
    const old = { id: 'r1', from: 'Berlin', to: 'Kairo', km: 2890, total: 14400, done: 14400, days: 6, startedAt: 1, endedAt: 99 };
    travel.set({ ...travel.get(), trip: null, past: [old] });
    expect(passStamps(travel.get())).toEqual([{ id: 'r1', name: 'Kairo', city: undefined, country: undefined, topic: undefined, at: 99, sec: 14400, km: 2890 }]);
  });

  it('nennt „Alle Themen“ nur, wenn nichts Genaueres bekannt ist', () => {
    const u = (what: string, sec: number) => ({ at: 1, sec, kind: 'runde' as const, what });
    expect(mainTopic([u('Alle Themen', 900), u('Biologie', 60)])).toBe('Biologie');
    expect(mainTopic([u('Alle Themen', 900), u('', 60)])).toBe('Alle Themen');
    expect(mainTopic([u('', 60)])).toBeUndefined();
  });
});
