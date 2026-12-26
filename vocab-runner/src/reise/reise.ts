// Lernreise: Aus der geschätzten Flugzeit wird Lernzeit, und mit jeder Minute Lernen rückt das Flugzeug weiter.
// Verteilt auf beliebig viele Tage, ohne Fristen: Wer pausiert, verliert nichts.
import { dayKey } from '../lernen/stand';
import { shelf } from '../vocab/ablage';
import { uid } from '../vocab/text';
import type { City } from './orte';
import { along, distance, flightMinutes, type Point } from './rechnen';

export interface Stop {
  at: number;
  /** Lernzeit bis hierhin in Sekunden */
  done: number;
}

export type LearnKind = 'runde' | 'uhr';

export interface Unit {
  at: number;
  sec: number;
  kind: LearnKind;
  /** Fach oder Thema */
  what: string;
}

/** Ort mit allem, was die Karte braucht: So bleibt die Reise lesbar, auch wenn sich die Städteliste ändert. */
export interface Place extends Point {
  id: string;
  name: string;
  country: string;
}

export interface Trip {
  id: string;
  from: Place;
  to: Place;
  km: number;
  /** geschätzte Flugzeit in Minuten */
  flight: number;
  /** Lernzeit der ganzen Reise, eines Tages und bisher, in Sekunden */
  total: number;
  daily: number;
  done: number;
  /** Stand, den die Karte zuletzt gezeigt hat: Von dort fliegt es weiter */
  shown: number;
  /** abgeschlossene Etappen */
  stops: Stop[];
  units: Unit[];
  /** Tag → Sekunden */
  days: Record<string, number>;
  startedAt: number;
  paused: boolean;
}

export interface PastTrip {
  id: string;
  from: string;
  to: string;
  km: number;
  total: number;
  done: number;
  days: number;
  startedAt: number;
  endedAt: number;
  /** Für den Reisepass (ältere Reisen kennen das noch nicht): Ankunft, Kennung und Land des Ziels, meistgelerntes Thema */
  arrivedAt?: number;
  city?: string;
  country?: string;
  topic?: string;
}

/** Stempel im Reisepass: ein erreichtes Ziel */
export interface PassStamp {
  id: string;
  name: string;
  city?: string;
  country?: string;
  topic?: string;
  at: number;
  sec: number;
  km: number;
}

export interface Clock {
  /** läuft seit … (null: angehalten) */
  since: number | null;
  /** schon gezählte Sekunden */
  sum: number;
}

/** Begonnene Planung: bleibt stehen, auch wenn die Seite zwischendurch zu ist */
export interface Draft {
  from: Place | null;
  to: Place | null;
  /** Lernzeit in Minuten, null: so lang wie der Flug */
  total: number | null;
  daily: number;
}

export interface TravelBook {
  trip: Trip | null;
  past: PastTrip[];
  clock: Clock | null;
  draft: Draft;
  /** Kugel oder flache Karte; null: noch nicht gewählt, das Gerät entscheidet */
  view: 'globus' | 'karte' | null;
}

/** Grenzen in Minuten */
export const TOTAL = { min: 15, max: 100 * 60 } as const;
export const DAILY = { min: 5, max: 240, step: 5, start: 30 } as const;
const newDraft = (): Draft => ({ from: null, to: null, total: null, daily: DAILY.start });
const MAX_UNITS = 400;
const MAX_PAST = 60;
/** Kürzere Runden sind kein Lernen */
const LEAST = 5;

const n0 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const array = <T>(v: unknown, f: (x: Partial<T>) => T | null): T[] => (Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? f(x) : null)).filter((x): x is T => x !== null) : []);

const text = <K extends string>(key: K, v: unknown) => (typeof v === 'string' && v ? { [key]: v.slice(0, 80) } : {}) as { [k in K]?: string };

function cleanPlace(v: unknown): Place | null {
  const p = v as Partial<Place> | null;
  if (!p || typeof p !== 'object' || typeof p.name !== 'string' || typeof p.lat !== 'number' || typeof p.lon !== 'number' || !(Math.abs(p.lat) <= 90) || !(Math.abs(p.lon) <= 180)) return null;
  return { id: String(p.id ?? ''), name: p.name.slice(0, 60), country: String(p.country ?? ''), lat: p.lat, lon: p.lon };
}

export function cleanTrip(v: unknown): Trip | null {
  const t = v as Partial<Trip> | null;
  if (!t || typeof t !== 'object') return null;
  const from = cleanPlace(t.from);
  const to = cleanPlace(t.to);
  if (!from || !to || !n0(t.total)) return null;
  const total = clamp(n0(t.total), 60, TOTAL.max * 60);
  const done = Math.min(total, n0(t.done));
  const km = distance(from, to);
  return {
    id: String(t.id || uid('r')),
    from,
    to,
    km,
    flight: n0(t.flight) || flightMinutes(km),
    total,
    daily: clamp(n0(t.daily) || DAILY.start * 60, DAILY.min * 60, DAILY.max * 60),
    done,
    shown: Math.min(done, n0(t.shown)),
    stops: array<Stop>(t.stops, (s) => (n0(s.done) ? { at: n0(s.at), done: Math.min(done, n0(s.done)) } : null)).sort((a, b) => a.done - b.done),
    units: array<Unit>(t.units, (u) => (n0(u.sec) ? { at: n0(u.at), sec: n0(u.sec), kind: u.kind === 'uhr' ? 'uhr' : 'runde', what: String(u.what ?? '').slice(0, 80) } : null)).slice(0, MAX_UNITS),
    days: Object.fromEntries(Object.entries(t.days && typeof t.days === 'object' ? t.days : {}).filter(([k, s]) => /^\d{4}-\d\d-\d\d$/.test(k) && n0(s) > 0)),
    startedAt: n0(t.startedAt),
    paused: t.paused === true,
  };
}

export const travel = shelf<TravelBook>({
  key: 'reise',
  version: 1,
  empty: () => ({ trip: null, past: [], clock: null, draft: newDraft(), view: null }),
  clean(raw) {
    const b = raw as Partial<TravelBook> | null;
    if (!b || typeof b !== 'object') return null;
    const trip = cleanTrip(b.trip);
    if (b.trip && !trip) return null;
    const clock = b.clock && typeof b.clock === 'object' ? { since: n0(b.clock.since) || null, sum: n0(b.clock.sum) } : null;
    return {
      trip,
      past: array<PastTrip>(b.past, (p) =>
        typeof p.from === 'string' && typeof p.to === 'string'
          ? { id: String(p.id || uid('r')), from: p.from, to: p.to, km: n0(p.km), total: n0(p.total), done: n0(p.done), days: n0(p.days), startedAt: n0(p.startedAt), endedAt: n0(p.endedAt), ...(n0(p.arrivedAt) ? { arrivedAt: n0(p.arrivedAt) } : {}), ...text('city', p.city), ...text('country', p.country), ...text('topic', p.topic) }
          : null,
      ).slice(0, MAX_PAST),
      clock: trip ? clock : null,
      draft: {
        from: cleanPlace(b.draft?.from),
        to: cleanPlace(b.draft?.to),
        total: n0(b.draft?.total) ? clamp(n0(b.draft?.total), TOTAL.min, TOTAL.max) : null,
        daily: clamp(n0(b.draft?.daily) || DAILY.start, DAILY.min, DAILY.max),
      },
      view: b.view === 'karte' || b.view === 'globus' ? b.view : null,
    };
  },
  merge(mine, theirs) {
    const have = new Set(mine.past.map((p) => p.id));
    // Eine ältere Sicherung kann eine Reise noch offen zeigen, die hier längst beendet ist
    const open = theirs.trip && !have.has(theirs.trip.id) ? theirs.trip : null;
    // Dieselbe Reise auf zwei Geräten: die weiter gekommene gilt
    const trip = !mine.trip || (open?.id === mine.trip.id && open.done > mine.trip.done) ? open : mine.trip;
    return { ...mine, trip, past: [...mine.past, ...theirs.past.filter((p) => !have.has(p.id))].sort((a, b) => b.endedAt - a.endedAt).slice(0, MAX_PAST) };
  },
  isEmpty: (b) => !b.trip && !b.past.length,
});

export const asPlace = (c: City): Place => ({ id: c.id, name: c.name, country: c.country, lat: c.lat, lon: c.lon });

/** Vorschlag: so lange lernen, wie der Flug etwa dauert (Minuten) */
export function suggest(from: Point, to: Point) {
  const km = distance(from, to);
  const flight = flightMinutes(km);
  return { km, flight, total: clamp(flight, TOTAL.min, TOTAL.max) };
}

export function newTrip(from: Place, to: Place, totalMin: number, dailyMin: number, now: number): Trip {
  const { km, flight } = suggest(from, to);
  return { id: uid('r'), from, to, km, flight, total: clamp(Math.round(totalMin), TOTAL.min, TOTAL.max) * 60, daily: clamp(Math.round(dailyMin), DAILY.min, DAILY.max) * 60, done: 0, shown: 0, stops: [], units: [], days: {}, startedAt: now, paused: false };
}

/** Ende der nächsten Etappe in Sekunden Lernzeit. Ein kleiner Rest am Schluss gehört noch zur letzten Etappe. */
export function nextStop(t: Pick<Trip, 'total' | 'daily' | 'stops'>, from = t.stops[t.stops.length - 1]?.done ?? 0): number {
  const next = from + t.daily;
  return t.total - next < t.daily * 0.25 ? t.total : next;
}

/** Alle noch kommenden Etappenziele */
export function stopsAhead(t: Pick<Trip, 'total' | 'daily' | 'stops' | 'done'>): number[] {
  const out: number[] = [];
  let at = t.stops[t.stops.length - 1]?.done ?? 0;
  while (at < t.total - 0.5 && out.length < 1500) {
    at = nextStop(t, at);
    out.push(at);
  }
  return out;
}

export const arrived = (t: Pick<Trip, 'done' | 'total'>) => t.done >= t.total - 0.5;

/** Lernzeit gutschreiben. Reine Rechnung; gibt die neue Reise und die dabei erreichten Etappenziele zurück. */
export function book(t: Trip, sec: number, kind: LearnKind, what: string, now: number): { trip: Trip; reached: Stop[] } {
  const done = Math.min(t.total, t.done + sec);
  const day = dayKey(now);
  const trip: Trip = {
    ...t,
    done,
    units: [{ at: now, sec: Math.round(sec), kind, what }, ...t.units].slice(0, MAX_UNITS),
    days: { ...t.days, [day]: Math.round((t.days[day] ?? 0) + sec) },
    stops: [...t.stops],
  };
  const reached: Stop[] = [];
  const last = () => trip.stops[trip.stops.length - 1]?.done ?? 0;
  while (last() < t.total - 0.5) {
    const next = nextStop(trip);
    if (done < next - 0.5) break;
    const stop = { at: now, done: next };
    trip.stops.push(stop);
    reached.push(stop);
  }
  return { trip, reached };
}

/** Gesamtzeit oder Tagesziel ändern. Kürzer als schon gelernt geht nicht – dann ist die Reise am Ziel. */
export function adjust(t: Trip, patch: { total?: number; daily?: number }, now: number): Trip {
  const total = patch.total === undefined ? t.total : Math.max(Math.ceil(t.done), clamp(patch.total * 60, TOTAL.min * 60, TOTAL.max * 60));
  const daily = patch.daily === undefined ? t.daily : clamp(patch.daily * 60, DAILY.min * 60, DAILY.max * 60);
  const next = { ...t, total, daily, stops: t.stops.filter((s) => s.done <= total) };
  if (arrived(next) && (next.stops[next.stops.length - 1]?.done ?? 0) < total - 0.5) next.stops = [...next.stops, { at: now, done: total }];
  return next;
}

export const placeAlong = (t: Pick<Trip, 'from' | 'to' | 'total'>, sec: number): Point => along(t.from, t.to, t.total ? clamp(sec / t.total, 0, 1) : 0);

// ---------------------------------------------------------------- Aktionen

const put = (patch: Partial<TravelBook>) => travel.set({ ...travel.get(), ...patch });

export const setDraft = (patch: Partial<Draft>) => put({ draft: { ...travel.get().draft, ...patch } });
export const setView = (view: 'globus' | 'karte') => put({ view });

export function startTrip(from: Place, to: Place, totalMin: number, dailyMin: number) {
  if (travel.get().trip) return;
  put({ trip: newTrip(from, to, totalMin, dailyMin, Date.now()), clock: null, draft: newDraft() });
}

export function changeTrip(patch: { total?: number; daily?: number; paused?: boolean }) {
  const { trip, clock } = travel.get();
  if (!trip) return;
  const next = adjust(trip, patch, Date.now());
  if (patch.paused !== undefined) next.paused = patch.paused;
  put({ trip: next, clock: next.paused && clock ? stopClock(clock) : clock });
}

export function mapShown(sec: number) {
  const { trip } = travel.get();
  if (trip && trip.shown !== sec) put({ trip: { ...trip, shown: sec } });
}

/** Reise beenden, am Ziel oder vorher. Sie bleibt in der Liste der bisherigen Reisen. */
export function endTrip() {
  const { trip: t, past } = travel.get();
  if (!t) return;
  const topic = mainTopic(t.units);
  const old: PastTrip = {
    id: t.id,
    from: t.from.name,
    to: t.to.name,
    km: t.km,
    total: t.total,
    done: t.done,
    days: Object.keys(t.days).length,
    startedAt: t.startedAt,
    endedAt: Date.now(),
    ...(arrived(t) ? { arrivedAt: arrivalOf(t) } : {}),
    ...(t.to.id ? { city: t.to.id } : {}),
    ...(t.to.country ? { country: t.to.country } : {}),
    ...(topic ? { topic } : {}),
  };
  put({ trip: null, clock: null, past: t.done > 0 ? [old, ...past].slice(0, MAX_PAST) : past });
}

/** Worum es auf der Reise am längsten ging. „Alle Themen“ sagt wenig: Das zählt nur, wenn sonst nichts genannt ist. */
export function mainTopic(units: readonly Unit[]): string | undefined {
  const by = new Map<string, number>();
  for (const u of units) if (u.what) by.set(u.what, (by.get(u.what) ?? 0) + u.sec);
  const list = [...by].sort((a, b) => b[1] - a[1]).map(([what]) => what);
  return list.find((w) => w !== 'Alle Themen') ?? list[0];
}

const arrivalOf = (t: Trip) => t.stops[t.stops.length - 1]?.at ?? t.units[0]?.at ?? t.startedAt;
const reachedGoal = (p: PastTrip) => p.total > 0 && p.done >= p.total - 1;

/** Alle Stempel, der erste zuoberst. Eine Reise zählt ab der Landung, auch wenn sie noch nicht beendet ist. */
export function passStamps(b: Pick<TravelBook, 'trip' | 'past'>): PassStamp[] {
  const out: PassStamp[] = b.past
    .filter(reachedGoal)
    .map((p) => ({ id: p.id, name: p.to, city: p.city, country: p.country, topic: p.topic, at: p.arrivedAt ?? p.endedAt, sec: p.done, km: p.km }));
  const t = b.trip;
  if (t && arrived(t)) out.push({ id: t.id, name: t.to.name, city: t.to.id, country: t.to.country, topic: mainTopic(t.units), at: arrivalOf(t), sec: t.done, km: t.km });
  return out.sort((x, y) => x.at - y.at);
}

export interface Booked {
  sec: number;
  reached: number;
  arrived: boolean;
}

/** Gelernte Zeit gutschreiben, falls eine Reise läuft. null: Es zählt gerade nicht. */
export function addLearning(sec: number, kind: LearnKind, what: string): Booked | null {
  const { trip, clock } = travel.get();
  if (!trip || trip.paused || arrived(trip) || sec < LEAST) return null;
  // Läuft die Lernuhr, zählt sie die Runde schon mit
  if (kind === 'runde' && clock?.since) return null;
  const r = book(trip, sec, kind, what, Date.now());
  put({ trip: r.trip });
  return { sec, reached: r.reached.length, arrived: arrived(r.trip) };
}

// ---------------------------------------------------------------- Lernuhr (für alles neben dem Spiel)

export const clockSeconds = (c: Clock | null, now = Date.now()) => (c ? c.sum + (c.since ? Math.max(0, now - c.since) / 1000 : 0) : 0);
const stopClock = (c: Clock): Clock => ({ since: null, sum: clockSeconds(c) });

export function toggleClock() {
  const { clock } = travel.get();
  put({ clock: clock?.since ? stopClock(clock) : { since: Date.now(), sum: clock?.sum ?? 0 } });
}

/** Uhr weglegen; minutes: so viel zählt (null: nichts) */
export function closeClock(minutes: number | null, what: string): Booked | null {
  put({ clock: null });
  return minutes ? addLearning(minutes * 60, 'uhr', what) : null;
}

/** „3 h 15 min“, „45 min“, unter einer Minute „40 s“ */
export function span(sec: number): string {
  if (sec > 0 && sec < 59.5) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}
