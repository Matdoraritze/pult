// Reisepass: Jedes erreichte Ziel der Lernreise gibt einen Stempel mit Datum und dem Thema, um das es unterwegs vor allem ging.
import type { CSSProperties } from 'preact';
import { useMemo } from 'preact/hooks';
import { countryName } from '../../reise/laender';
import { CITIES } from '../../reise/orte';
import { arrived, passStamps, span, travel, type PassStamp } from '../../reise/reise';
import { IconGlobe, IconPassport } from '../icons';
import { Screen, num, plural } from '../kit';
import { go, wayBack } from '../router';
import '../reisepass.css';

/** So viele Stempel passen auf eine Seite */
const PER_PAGE = 6;
const date = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Rahmen der Stempel, wie von verschiedenen Schaltern: eckig, Tor, rund, achteckig */
const FRAMES = [
  'M12 4H108Q116 4 116 12V68Q116 76 108 76H12Q4 76 4 68V12Q4 4 12 4Z',
  'M4 76V38Q4 4 60 4T116 38V76Z',
  'M60 4C104 4 116 14 116 40S104 76 60 76 4 66 4 40 16 4 60 4Z',
  'M22 4H98L116 22V58L98 76H22L4 58V22Z',
] as const;
const INKS = ['var(--accent)', 'var(--blue-ink)', 'var(--green-ink)', 'var(--violet-ink)', 'var(--red-ink)'] as const;

/** Fester Zufall aus der Kennung: Ein Stempel sieht immer gleich aus */
const seedOf = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

function Stamp({ s, i }: { s: PassStamp; i: number }) {
  const seed = seedOf(s.id);
  const country = s.country ?? CITIES.find((c) => c.name === s.name)?.country;
  const style = {
    '--ink': INKS[(i + (seed % 2)) % INKS.length],
    '--turn': `${(seed % 13) - 6}deg`,
    '--shift': `${((seed >>> 4) % 9) - 4}px`,
    '--i': Math.min(i % PER_PAGE, 5),
  } as CSSProperties;
  return (
    <li class="pass-stamp" style={style}>
      <svg viewBox="0 0 120 80" preserveAspectRatio="none" aria-hidden="true">
        <path d={FRAMES[(seed >>> 2) % FRAMES.length]} />
        <path d={FRAMES[(seed >>> 2) % FRAMES.length]} class="inner" />
      </svg>
      {country && <small>{countryName(country)}</small>}
      <b>{s.name}</b>
      <span class="pass-date">
        <Plane />
        {date(s.at)}
      </span>
      {/* Reisen aus früheren Fassungen haben kein Thema vermerkt: dann die gelernte Zeit */}
      <span class="pass-topic">{s.topic ?? `${span(s.sec)} gelernt`}</span>
    </li>
  );
}

const Plane = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M21 12c0-1-1.6-1.6-3-1.6h-3.6L8.9 3.2H7l2.8 7.2H5.6L3.7 8H2.3l1.2 4-1.2 4h1.4l1.9-2.4h4.2L7 20.8h1.9l5.5-7.2H18c1.4 0 3-.6 3-1.6Z" fill="currentColor" />
  </svg>
);

export default function Passport() {
  const book = travel.use((b) => b);
  const stamps = useMemo(() => passStamps(book), [book]);
  const { trip } = book;
  const next = trip && !arrived(trip) ? trip : null;
  const lands = new Set(stamps.map((s) => s.country ?? CITIES.find((c) => c.name === s.name)?.country ?? s.name)).size;
  // Der nächste Platz bleibt immer frei: So ist zu sehen, wohin der nächste Stempel kommt
  const pages = Array.from({ length: Math.floor(stamps.length / PER_PAGE) + 1 }, (_, p) => stamps.slice(p * PER_PAGE, (p + 1) * PER_PAGE));
  return (
    <Screen title="Reisepass" {...wayBack({ name: 'collection' }, { name: 'travel' })} class="pass-screen">
      <header class="pass-cover">
        <IconGlobe />
        <h2>Reisepass</h2>
        <dl>
          <div>
            <dt>{stamps.length === 1 ? 'Ziel' : 'Ziele'}</dt>
            <dd>{num(stamps.length)}</dd>
          </div>
          <div>
            <dt>{lands === 1 ? 'Land' : 'Länder'}</dt>
            <dd>{num(lands)}</dd>
          </div>
          <div>
            <dt>Kilometer</dt>
            <dd>{num(Math.round(stamps.reduce((n, s) => n + s.km, 0)))}</dd>
          </div>
        </dl>
      </header>
      <div class="pass-pages">
        {pages.map((list, p) => (
          <section class="pass-page" key={p} aria-label={`Seite ${p + 1}`}>
            <ol>
              {list.map((s, i) => (
                <Stamp key={s.id} s={s} i={p * PER_PAGE + i} />
              ))}
              {p === pages.length - 1 && (
                <li class="pass-free">
                  <button onClick={() => go({ name: 'travel' })}>
                    <IconPassport />
                    {next ? (
                      <>
                        <b>{next.to.name}</b>
                        <span>noch {span(next.total - next.done)}</span>
                      </>
                    ) : (
                      <>
                        <b>Nächstes Ziel</b>
                        <span>aussuchen</span>
                      </>
                    )}
                  </button>
                </li>
              )}
            </ol>
            <span class="pass-number" aria-hidden="true">
              {p + 1}
            </span>
          </section>
        ))}
      </div>
      <p class="section-note">
        {stamps.length
          ? `${plural(stamps.length, 'Stempel', 'Stempel')} von deiner Lernreise. Auf jedem steht, wann du angekommen bist und womit du unterwegs am längsten gelernt hast.`
          : 'Noch ist dein Pass leer. Jede Lernreise, die du bis zum Ziel schaffst, bringt einen Stempel mit Datum und Thema.'}
      </p>
    </Screen>
  );
}
