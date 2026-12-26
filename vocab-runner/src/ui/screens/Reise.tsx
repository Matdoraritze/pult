// Lernreise: Start und Ziel auf der Weltkugel wählen, aus der Flugzeit wird Lernzeit. Mit jeder Lerneinheit fliegt man weiter.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { country, countryName, whereabouts } from '../../reise/laender';
import { CITIES, cityById, localTime, type City } from '../../reise/orte';
import {
  DAILY,
  TOTAL,
  arrived,
  asPlace,
  changeTrip,
  endTrip,
  mapShown,
  nextStop,
  passStamps,
  placeAlong,
  setDraft,
  span,
  startTrip,
  stopsAhead,
  suggest,
  travel,
  type Booked,
  type PastTrip,
  type Trip,
} from '../../reise/reise';
import type { WorldView } from '../../reise/weltbild';
import { subject } from '../../lernen/faecher';
import { learnedAs } from '../../lernen/runde';
import { dayKey } from '../../lernen/stand';
import { isCalm, useCalm } from '../bewegung';
import { IconArrow, IconCheck, IconChevron, IconPassport, IconPause, IconPencil, IconPlay, IconSwap } from '../icons';
import { Confirm, Screen, Segmented, Sheet, num, plural, toast } from '../kit';
import { StartButton, useContent } from '../parts/Start';
import { LearnClock } from '../reise/Uhr';
import { CitySearch } from '../reise/Suche';
import { World, type Picked } from '../reise/Welt';
import { Duration } from '../parts/Zeit';
import { go, wayBack } from '../router';
import { SubjectTile } from '../symbole';
import type { EngineState } from './Home';
import '../reise.css';

export default function Travel({ engineState }: { engineState: EngineState }) {
  const trip = travel.use((b) => b.trip);
  return (
    <Screen title="Lernreise" {...wayBack({ name: 'collection' }, { name: 'home' }, { name: 'trophies' })} class="travel-screen">
      {trip ? <Journey key={trip.id} trip={trip} engineState={engineState} /> : <Planner />}
    </Screen>
  );
}

const day = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
const shortDay = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

// ---------------------------------------------------------------- Planen

/** Die Zeitzone des Geräts verrät eine passende Startstadt, ganz ohne Standortabfrage. */
function homeCity(): City {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    // sehr alte Browser: dann eben Berlin
  }
  const near = CITIES.filter((c) => c.zone === zone).sort((a, b) => a.rank - b.rank || Number(b.capital) - Number(a.capital));
  return near[0] ?? cityById('de-berlin')!;
}

const IDEAS = ['us-new-york', 'jp-tokio', 'za-kapstadt', 'eg-kairo', 'is-reykjavik', 'br-rio-de-janeiro', 'au-sydney', 'pt-lissabon'];

function Planner() {
  const draft = travel.use((b) => b.draft);
  const past = travel.use((b) => b.past);
  const from = draft.from ?? asPlace(homeCity());
  const to = draft.to;
  const view = useRef<WorldView | null>(null);
  const [picked, setPicked] = useState<Picked>(null);
  const [search, setSearch] = useState<'from' | 'to' | null>(null);

  const same = !!to && to.id === from.id;
  const plan = to && !same ? suggest(from, to) : null;
  const total = plan ? (draft.total ?? plan.total) : 0;
  const stops = plan ? stopsAhead({ total: total * 60, daily: draft.daily * 60, stops: [], done: 0 }).length : 0;

  // Strecke zeigen, sobald beide Orte stehen
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.marks = [{ city: from, kind: 'from' as const }, ...(to && !same ? [{ city: to, kind: 'to' as const }] : [])];
    v.route = to && !same ? { from, to, at: null } : null;
    if (to && !same) v.showRoute(from, to);
    else v.flyTo({ lon: from.lon, lat: Math.min(45, Math.max(-45, from.lat)) }, 1, 600);
  }, [from.id, to?.id]);

  const choose = (which: 'from' | 'to', c: City) => {
    setPicked(null);
    setSearch(null);
    // Ziel gleich Start (oder umgekehrt): dann tauschen die beiden
    const place = asPlace(c);
    if (which === 'from') setDraft({ from: place, ...(to?.id === c.id ? { to: from } : {}), total: null });
    else setDraft({ from: from.id === c.id && to ? to : from, to: place, total: null });
  };
  const own = draft.total !== null;

  return (
    <>
      <p class="subtitle">Such dir ein Ziel aus. So lange, wie der Flug etwa dauert, lernst du – verteilt auf so viele Tage, wie du magst.</p>
      <div class="travel">
        <div class="travel-map">
          <World
            label="Weltkugel zum Drehen"
            onView={(v) => (view.current = v)}
            picked={picked}
            onPick={setPicked}
            actions={(c) => (
              <div class="btn-row">
                <button class={`btn btn-sm ${to ? 'btn-secondary' : 'btn-plain'}`} disabled={from.id === c.id} onClick={() => choose('from', c)}>
                  Als Start
                </button>
                <button class="btn btn-sm btn-primary" disabled={to?.id === c.id || (from.id === c.id && !to)} onClick={() => choose('to', c)}>
                  Als Ziel
                </button>
              </div>
            )}
          />
          <p class="section-note center">Drehen und tippen, oder unten suchen.</p>
        </div>

        <div class="travel-side">
          <div class="group route-pick">
            <button class="row" onClick={() => setSearch('from')}>
              <span class="route-dot" aria-hidden="true" />
              <span class="row-main">
                <span class="row-sub">Start</span>
                <span class="row-title">{from.name}</span>
              </span>
              <span class="row-sub">{countryName(from.country)}</span>
            </button>
            <button class="row" onClick={() => setSearch('to')}>
              <span class="route-dot to" aria-hidden="true" />
              <span class="row-main">
                <span class="row-sub">Ziel</span>
                <span class={`row-title${to ? '' : ' faint'}`}>{to?.name ?? 'Ort wählen'}</span>
              </span>
              {to ? <span class="row-sub">{countryName(to.country)}</span> : <IconChevron />}
            </button>
            {to && (
              <button class="route-swap" onClick={() => setDraft({ from: to, to: from })} aria-label="Start und Ziel tauschen">
                <IconSwap />
              </button>
            )}
          </div>

          {!to && (
            <>
              <h2 class="section-title">Wohin?</h2>
              <div class="ideas">
                {IDEAS.map((id) => cityById(id))
                  .filter((c): c is City => !!c && c.id !== from.id)
                  .slice(0, 6)
                  .map((c) => (
                    <button key={c.id} onClick={() => choose('to', c)}>
                      <b>{c.name}</b>
                      <span>etwa {span(suggest(from, c).flight * 60)}</span>
                    </button>
                  ))}
              </div>
            </>
          )}

          {plan && to && (
            <>
              <div class="flight" role="status">
                <div>
                  <b>{num(plan.km)} km</b>
                  <span>Luftlinie</span>
                </div>
                <div>
                  <b>etwa {span(plan.flight * 60)}</b>
                  <span>Flugzeit, geschätzt</span>
                </div>
              </div>
              <p class="section-note">Die Flugzeit ist eine Schätzung: Luftlinie bei 850 km/h plus eine halbe Stunde für Start und Landung. Sie ist kein Flugplan und keine Live-Auskunft.</p>

              <h2 class="section-title">Lernzeit</h2>
              <div class="group">
                <div class="row stackable">
                  <span class="row-main">
                    <span class="row-title">Ganze Reise</span>
                    <span class="row-sub">{own ? 'Eigene Dauer' : plan.total === plan.flight ? 'So lang wie der Flug' : `Mindestens ${span(TOTAL.min * 60)}`}</span>
                  </span>
                  <Duration label="Lernzeit der ganzen Reise" value={total} min={TOTAL.min} max={TOTAL.max} step={15} onChange={(v) => setDraft({ total: v === plan.total ? null : v })} />
                </div>
                <div class="row stackable">
                  <span class="row-main">
                    <span class="row-title">Je Etappe</span>
                    <span class="row-sub">Dein Ziel für einen Tag</span>
                  </span>
                  <Duration label="Lernzeit je Etappe" value={draft.daily} min={DAILY.min} max={DAILY.max} step={DAILY.step} onChange={(daily) => setDraft({ daily })} hours={false} />
                </div>
              </div>
              {own && (
                <button class="btn btn-plain btn-sm" onClick={() => setDraft({ total: null })}>
                  Wieder so lang wie der Flug ({span(plan.total * 60)})
                </button>
              )}
              <p class="section-note">{stops === 1 ? 'Eine Etappe bringt dich ans Ziel.' : `Das sind ${num(stops)} Etappen. Lernst du an einem Tag mehr oder gar nicht, ist das kein Problem: Die Reise wartet auf dich.`}</p>
              <button class="btn btn-primary btn-lg btn-block" onClick={() => startTrip(from, to, total, draft.daily)}>
                Reise nach {to.name} beginnen
              </button>
            </>
          )}
          <PassLink />
          <PastTrips past={past} />
        </div>
      </div>
      <CitySearch open={search !== null} title={search === 'from' ? 'Start wählen' : 'Ziel wählen'} onPick={(c) => choose(search!, c)} onClose={() => setSearch(null)} />
    </>
  );
}

/** Weg zum Reisepass, sobald darin ein Stempel ist */
function PassLink() {
  const n = travel.use((b) => passStamps(b).length);
  if (!n) return null;
  return (
    <div class="group section-gap">
      <button class="row" onClick={() => go({ name: 'passport' })}>
        <span class="tile" style="--tile:var(--petrol)">
          <IconPassport />
        </span>
        <span class="row-main">
          <span class="row-title">Reisepass</span>
          <span class="row-sub">{plural(n, 'Stempel', 'Stempel')}</span>
        </span>
        <IconChevron />
      </button>
    </div>
  );
}

function PastTrips({ past }: { past: PastTrip[] }) {
  if (!past.length) return null;
  return (
    <>
      <h2 class="section-title">Bisherige Reisen</h2>
      <div class="group">
        {past.slice(0, 12).map((p) => (
          <div class="row" key={p.id}>
            <span class="row-main">
              <span class="row-title">
                {p.from} → {p.to}
              </span>
              <span class="row-sub wrap">
                {span(p.done)} gelernt an {plural(p.days, 'Tag', 'Tagen')} · {day(p.endedAt)}
              </span>
            </span>
            {p.done >= p.total - 1 ? <IconCheck class="row-check" /> : <span class="row-sub">{Math.floor((p.done / p.total) * 100)} %</span>}
          </div>
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Unterwegs

function Journey({ trip, engineState }: { trip: Trip; engineState: EngineState }) {
  const view = useRef<WorldView | null>(null);
  const [picked, setPicked] = useState<Picked>(null);
  const [edit, setEdit] = useState(false);
  /** Etappe, die gerade gefeiert wird (Nummer, ab 1) */
  const [stage, setStage] = useState<number | null>(null);
  const content = useContent();
  const there = arrived(trip);
  /** Die Landung ist zu sehen gewesen: Erst dann kommt die Karte mit dem Stempel. */
  const [landed, setLanded] = useState(() => there && trip.done <= trip.shown);
  const guard = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const again = useRef(false);
  const map = useRef<HTMLDivElement>(null);
  const today = trip.days[dayKey(Date.now())] ?? 0;

  const stops = useMemo(() => [...trip.stops.map((s) => ({ k: s.done / trip.total, done: true })), ...stopsAhead(trip).map((s) => ({ k: s / trip.total, done: false }))].filter((s) => s.k < 0.999), [trip.stops, trip.total, trip.daily]);

  const land = (from: number) => {
    const v = view.current;
    const finish = () => {
      clearTimeout(guard.current);
      mapShown(trip.done);
      setLanded(true);
    };
    if (!v) return finish();
    if (!isCalm()) map.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const ms = v.land(from, () => {
      v.celebrate(1);
      finish();
    });
    // Zeichnet der Browser gerade nicht, geht es trotzdem weiter
    if (ms) guard.current = setTimeout(finish, ms + 3000);
  };
  useEffect(() => () => clearTimeout(guard.current), []);
  const replay = () => {
    again.current = true;
    setLanded(false);
    land((trip.stops[trip.stops.length - 2]?.done ?? 0) / trip.total);
  };

  // Karte: Strecke zeigen und, falls seit dem letzten Mal gelernt wurde, das Flugzeug weiterfliegen lassen
  const shown = useRef(trip.shown);
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.marks = [
      { city: trip.from, kind: 'from' },
      { city: trip.to, kind: 'to' },
    ];
    v.route = { from: trip.from, to: trip.to, at: v.route?.at ?? shown.current / trip.total, stops: stops.length <= 60 ? stops : [] };
    const arriving = there && !landed;
    if (trip.done <= shown.current && !arriving) {
      v.route.at = trip.done / trip.total;
      v.draw();
      return;
    }
    const before = shown.current;
    const wait = setTimeout(
      () => {
        const passed = trip.stops.map((s, i) => ({ ...s, n: i + 1 })).filter((s) => s.done > before + 0.5 && s.done <= trip.done + 0.5);
        const last = passed[passed.length - 1];
        shown.current = trip.done;
        if (arriving) return land(Math.min(0.999, before / trip.total));
        v.fly(before / trip.total, trip.done / trip.total, 1100 + Math.min(2400, ((trip.done - before) / trip.total) * 9000), () => {
          mapShown(trip.done);
          if (!last) return;
          v.celebrate(last.done / trip.total);
          setStage(last.n);
        });
      },
      isCalm() ? 0 : 900,
    );
    return () => clearTimeout(wait);
  }, [trip.done, trip.total, stops]);
  useEffect(() => view.current?.showRoute(trip.from, trip.to, 0), []);

  const booked = (b: Booked | null) => {
    if (b) toast(`${span(b.sec)} eingetragen`);
  };
  const next = nextStop(trip);
  const left = trip.total - trip.done;

  return (
    <div class="travel">
      <div class="travel-map" ref={map}>
        <World label={`Reise von ${trip.from.name} nach ${trip.to.name}`} onView={(v) => (view.current = v)} picked={picked} onPick={setPicked} />
      </div>
      <div class="travel-side">
        <div class="trip-head">
          <h2>
            {trip.from.name} <IconArrow to="right" /> {trip.to.name}
          </h2>
          <button class="round-btn" onClick={() => setEdit(true)} aria-label="Reise anpassen">
            <IconPencil />
          </button>
        </div>

        {there ? (
          landed ? (
            <Arrival trip={trip} onReplay={replay} focus={again.current} />
          ) : (
            <p class="trip-now" role="status">
              <b>Landeanflug auf {trip.to.name}</b>
            </p>
          )
        ) : (
          stage !== null && <StageDone trip={trip} n={stage} />
        )}

        <div class="trip-progress">
          <div class="trip-bar" role="progressbar" aria-label="Fortschritt der Reise" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor((trip.done / trip.total) * 100)}>
            <i style={`transform:scaleX(${trip.done / trip.total})`} />
          </div>
          <dl class="trip-facts">
            <div>
              <dt>Gelernt</dt>
              <dd>{span(trip.done)}</dd>
            </div>
            <div>
              <dt>Noch</dt>
              <dd>{span(left)}</dd>
            </div>
            <div>
              <dt>Ganze Reise</dt>
              <dd>{span(trip.total)}</dd>
            </div>
          </dl>
        </div>

        {!there && (
          <>
            {trip.paused ? (
              <div class="notice trip-paused">
                <IconPause />
                <span>
                  <b>Die Reise macht Pause.</b> Runden zählen gerade nicht mit.
                </span>
                <button class="btn btn-sm btn-primary" onClick={() => changeTrip({ paused: false })}>
                  Fortsetzen
                </button>
              </div>
            ) : (
              <p class="trip-now">
                <b>Etappe {trip.stops.length + 1}</b> endet {whereabouts(placeAlong(trip, next))}, noch {span(next - trip.done)}. {today > 0 ? `Heute hast du ${span(today)} gelernt.` : 'Heute noch nichts gelernt.'}
              </p>
            )}

            <h3 class="section-title">Weiter lernen</h3>
            <button class="choice-row trip-content" onClick={() => go({ name: 'learn', subject: content.subject })} aria-label={`Fach: ${subject(content.subject).name}, ${content.title}. Ändern`}>
              <SubjectTile id={content.subject} />
              <span class="row-main">
                <span class="row-title">{subject(content.subject).name}</span>
                <span class="row-sub">{content.title}</span>
              </span>
              <IconChevron />
            </button>
            <div class="stack">
              <StartButton loading={engineState === 'loading'} disabled={engineState === 'failed' || engineState === 'broken'} />
              <LearnClock what={learnedAs(content)} onBooked={booked} disabled={trip.paused} />
            </div>
            <p class="section-note">Jede Runde zählt mit ihrer Spielzeit, in jedem Fach und Modus.</p>
          </>
        )}
        <PassLink />
        <Log trip={trip} />
      </div>
      <Adjust open={edit} trip={trip} onClose={() => setEdit(false)} />
    </div>
  );
}

/** Reisestempel: Ort und Tag der geschafften Etappe */
function StageDone({ trip, n }: { trip: Trip; n: number }) {
  const s = trip.stops[n - 1];
  if (!s) return null;
  return (
    <div class="stamp-card" role="status" key={n}>
      <Stamp top={`Etappe ${n}`} bottom={shortDay(s.at)} />
      <span>
        <b>Etappe {n} geschafft</b>
        <span>Du bist jetzt {whereabouts(placeAlong(trip, s.done))}.</span>
      </span>
    </div>
  );
}

function Stamp({ top, bottom }: { top: string; bottom: string }) {
  return (
    <span class="stamp" aria-hidden="true">
      <small>{top}</small>
      <svg viewBox="0 0 24 24" width="22" height="22">
        <path d="M21 12c0-1-1.6-1.6-3-1.6h-3.6L8.9 3.2H7l2.8 7.2H5.6L3.7 8H2.3l1.2 4-1.2 4h1.4l1.9-2.4h4.2L7 20.8h1.9l5.5-7.2H18c1.4 0 3-.6 3-1.6Z" fill="currentColor" />
      </svg>
      <small>{bottom}</small>
    </span>
  );
}

/** Stempel von oben: gedrechselter Griff auf runder Platte. Kommt herunter, drückt den Abdruck in die Karte und hebt ab. */
function Stamper() {
  return (
    <svg class="stamper" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="57" fill="#7c4a26" />
      <circle cx="60" cy="60" r="53" fill="#a5683a" />
      <circle cx="60" cy="60" r="40" fill="none" stroke="#8b542c" stroke-width="2.5" />
      <circle cx="60" cy="60" r="28" fill="#8b542c" />
      <circle cx="60" cy="58" r="24" fill="#c98a55" />
      <path d="M44 50a18 18 0 0 1 20-10" fill="none" stroke="#ecc096" stroke-width="4" stroke-linecap="round" />
    </svg>
  );
}

function Arrival({ trip, onReplay, focus }: { trip: Trip; onReplay: () => void; focus: boolean }) {
  const calm = useCalm();
  const box = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // Der Knopf „Noch mal ansehen“ ist während der Landung verschwunden: Tastatur und Vorlesen gehen hier weiter
    if (focus) title.current?.focus({ preventScroll: true });
    // Ist die Karte höher als der Bildschirm (Handy quer), zählt ihr Anfang mit dem Stempel
    const el = box.current;
    if (el && !calm) el.scrollIntoView({ block: el.offsetHeight + 80 > innerHeight ? 'start' : 'nearest', behavior: 'smooth' });
  }, []);
  const city = cityById(trip.to.id);
  const time = city && localTime(city.zone);
  const next = () => {
    const from = trip.to;
    endTrip();
    setDraft({ from, to: null, total: null, daily: Math.round(trip.daily / 60) });
  };
  return (
    <div class={`arrival${calm ? ' at-rest' : ''}`} role="status" ref={box}>
      <span class="stamp-spot">
        <Stamp top={trip.to.name.length < 13 ? trip.to.name : (country(trip.to.country)?.name ?? 'Am Ziel').slice(0, 14)} bottom={shortDay(trip.stops[trip.stops.length - 1]?.at ?? Date.now())} />
        {!calm && <Stamper />}
      </span>
      <h3 ref={title} tabIndex={-1}>
        Angekommen in {trip.to.name}
      </h3>
      <p>
        {span(trip.done)} gelernt an {plural(Object.keys(trip.days).length, 'Tag', 'Tagen')}, {num(trip.km)} Kilometer geschafft.
        {city?.fact ? ` ${city.fact}.` : ''}
        {time ? ` Hier ist es gerade ${time} Uhr.` : ''}
      </p>
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={endTrip}>
          Beenden
        </button>
        <button class="btn btn-primary" onClick={next}>
          Weiterfliegen
        </button>
      </div>
      {!calm && (
        <button class="btn btn-plain btn-sm" onClick={onReplay}>
          Landung noch mal ansehen
        </button>
      )}
    </div>
  );
}

/** Bisherige Etappen und Lerntage */
function Log({ trip }: { trip: Trip }) {
  const [tab, setTab] = useState<'etappen' | 'tage'>('etappen');
  const [all, setAll] = useState(false);
  const days = Object.entries(trip.days).sort(([a], [b]) => (a < b ? 1 : -1));
  if (!days.length)
    return (
      <>
        <h3 class="section-title">Etappen</h3>
        <p class="section-note">Noch bist du in {trip.from.name}. Nach der ersten Lerneinheit steht hier, wie weit du gekommen bist.</p>
      </>
    );
  const stages = trip.stops.map((s, i) => ({ s, n: i + 1 })).reverse();
  const most = Math.max(trip.daily, ...days.map(([, s]) => s));
  const cut = all ? 400 : 6;
  const count = tab === 'etappen' ? stages.length : days.length;
  return (
    <>
      <div class="log-head">
        <h3 class="section-title">Bisher</h3>
        <Segmented
          label="Verlauf"
          value={tab}
          options={[
            { value: 'etappen', label: 'Etappen' },
            { value: 'tage', label: 'Tage' },
          ]}
          onChange={setTab}
        />
      </div>
      <div class="group">
        {tab === 'etappen' ? (
          stages.length ? (
            stages.slice(0, cut).map(({ s, n }) => (
              <div class="row" key={n}>
                <span class="row-main">
                  <span class="row-title">Etappe {n}</span>
                  <span class="row-sub wrap">{s.done >= trip.total - 0.5 ? `in ${trip.to.name}` : whereabouts(placeAlong(trip, s.done))}</span>
                </span>
                <span class="row-sub">{day(s.at)}</span>
              </div>
            ))
          ) : (
            <p class="row row-sub wrap">Die erste Etappe ist noch nicht geschafft, {span(trip.done)} davon schon.</p>
          )
        ) : (
          days.slice(0, cut).map(([key, sec]) => {
            const units = trip.units.filter((u) => dayKey(u.at) === key);
            const topics = [...new Set(units.map((u) => u.what).filter(Boolean))];
            return (
              <div class="row day-row" key={key}>
                <span class="row-main">
                  <span class="row-title">{new Date(`${key}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  {topics.length > 0 && <span class="row-sub wrap">{topics.slice(0, 3).join(', ')}</span>}
                  <i class="day-bar" style={`--v:${sec / most}`} aria-hidden="true" />
                </span>
                <span class="tabular">{span(sec)}</span>
              </div>
            );
          })
        )}
      </div>
      {count > 6 && (
        <button class="btn btn-plain btn-sm" onClick={() => setAll(!all)}>
          {all ? 'Weniger zeigen' : `Alle ${count} zeigen`}
        </button>
      )}
    </>
  );
}

function Adjust({ open, trip, onClose }: { open: boolean; trip: Trip; onClose: () => void }) {
  const [quit, setQuit] = useState(false);
  const least = Math.max(TOTAL.min, Math.ceil(trip.done / 60));
  const there = arrived(trip);
  return (
    <>
      <Sheet open={open && !quit} onClose={onClose} title="Reise anpassen">
        {!there && (
          <>
            <div class="group">
              <div class="row stackable">
                <span class="row-main">
                  <span class="row-title">Ganze Reise</span>
                  <span class="row-sub">{trip.done > 0 ? `${span(trip.done)} davon sind geschafft` : `Der Flug dauert etwa ${span(trip.flight * 60)}`}</span>
                </span>
                <Duration label="Lernzeit der ganzen Reise" value={Math.round(trip.total / 60)} min={least} max={TOTAL.max} step={15} onChange={(total) => changeTrip({ total })} />
              </div>
              <div class="row stackable">
                <span class="row-main">
                  <span class="row-title">Je Etappe</span>
                  <span class="row-sub">Dein Ziel für einen Tag</span>
                </span>
                <Duration label="Lernzeit je Etappe" value={Math.round(trip.daily / 60)} min={DAILY.min} max={DAILY.max} step={DAILY.step} onChange={(daily) => changeTrip({ daily })} hours={false} />
              </div>
            </div>
            <p class="section-note">Gelernte Zeit bleibt immer erhalten, geschaffte Etappen auch.</p>
          </>
        )}
        <div class="stack">
          <button class="btn btn-primary btn-block" data-autofocus onClick={onClose}>
            Fertig
          </button>
          {!there && (
            <button
              class="btn btn-secondary btn-block"
              onClick={() => {
                changeTrip({ paused: !trip.paused });
                onClose();
              }}
            >
              {trip.paused ? <IconPlay /> : <IconPause />}
              {trip.paused ? 'Reise fortsetzen' : 'Reise pausieren'}
            </button>
          )}
          <button class="btn btn-plain btn-block danger" onClick={() => setQuit(true)}>
            {there ? 'Reise beenden' : 'Reise abbrechen'}
          </button>
        </div>
      </Sheet>
      <Confirm
        open={open && quit}
        title={there ? 'Reise beenden?' : 'Reise abbrechen?'}
        text={trip.done > 0 ? `Deine ${span(trip.done)} Lernzeit bleiben unter „Bisherige Reisen“ stehen.` : 'Du hast noch nichts gelernt, es geht also nichts verloren.'}
        confirm={there ? 'Beenden' : 'Abbrechen und neu planen'}
        danger={!there}
        onConfirm={endTrip}
        onClose={() => {
          setQuit(false);
          onClose();
        }}
      />
    </>
  );
}

