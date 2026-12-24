// Die Welt zum Drehen und Antippen: Leinwand, Ansicht wechseln, Vergrößern, kurze Auskunft zu Ort und Land.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { citiesOf, country, countryName, type Country } from '../../reise/laender';
import { localTime, type City } from '../../reise/orte';
import type { Point } from '../../reise/rechnen';
import { setView, travel } from '../../reise/reise';
import { WorldView, type Colors, type Tap } from '../../reise/weltbild';
import { useCalm } from '../bewegung';
import { IconX } from '../icons';
import { Segmented, num, toast } from '../kit';

const NAMES: (keyof Colors)[] = ['sea', 'land', 'border', 'coast', 'chosen', 'text', 'halo', 'dot', 'way', 'ahead', 'edge'];

function readColors(el: HTMLElement): Colors {
  const css = getComputedStyle(el);
  return Object.fromEntries(NAMES.map((n) => [n, css.getPropertyValue(`--w-${n}`).trim()])) as unknown as Colors;
}

/** Schwache Geräte beginnen mit der flachen Karte. Wer selbst gewählt hat, bei dem bleibt es dabei. */
const weak = () => {
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency ?? 4) <= 2 || (n.deviceMemory ?? 4) <= 2;
};

export type Picked = { city: City } | { country: Country } | null;

export function World(props: {
  onView: (v: WorldView) => void;
  picked: Picked;
  onPick: (p: Picked) => void;
  label: string;
  /** Knöpfe in der Auskunft */
  actions?: (c: City) => ComponentChildren;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<WorldView | null>(null);
  const calm = useCalm();
  const chosen = travel.use((b) => b.view);
  const [auto, setAuto] = useState<'globus' | 'karte'>(() => (weak() ? 'karte' : 'globus'));
  const mode = chosen ?? auto;
  const pick = useRef(props.onPick);
  pick.current = props.onPick;

  useEffect(() => {
    const v = new WorldView(canvas.current!);
    view.current = v;
    v.mode = mode;
    v.calm = calm;
    v.colors = readColors(box.current!);
    v.onTap = ({ city, country: land }: Tap) => pick.current(city ? { city } : land ? { country: land } : null);
    v.onSlow = () => {
      if (travel.get().view) return;
      setAuto('karte');
      toast('Die flache Karte läuft hier flüssiger. Oben links geht es zurück zum Globus.', undefined, 5000);
    };
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const repaint = () => {
      v.colors = readColors(box.current!);
      v.draw();
    };
    dark.addEventListener('change', repaint);
    props.onView(v);
    v.draw();
    return () => {
      dark.removeEventListener('change', repaint);
      v.dispose();
    };
  }, []);
  useEffect(() => view.current?.setMode(mode), [mode]);
  useEffect(() => {
    if (view.current) view.current.calm = calm;
  }, [calm]);
  const land = props.picked && ('city' in props.picked ? props.picked.city.country : props.picked.country.id);
  useEffect(() => {
    if (!view.current) return;
    view.current.chosen = land;
    view.current.draw();
  }, [land]);

  return (
    <div class={`world ${mode}`} ref={box}>
      <canvas ref={canvas} tabIndex={0} role="application" aria-label={`${props.label}. Mit den Pfeiltasten bewegen, mit Plus und Minus vergrößern, mit der Eingabetaste den Ort in der Mitte wählen. Orte findest du auch über die Suche.`} />
      <div class="world-view">
        <Segmented
          label="Ansicht"
          value={mode}
          options={[
            { value: 'globus', label: 'Globus' },
            { value: 'karte', label: 'Karte' },
          ]}
          onChange={setView}
        />
      </div>
      <div class="world-zoom">
        <button onClick={() => view.current?.zoomBy(1.7)} aria-label="Vergrößern">
          +
        </button>
        <button onClick={() => view.current?.zoomBy(1 / 1.7)} aria-label="Verkleinern">
          −
        </button>
      </div>
      {props.picked && <PlaceCard key={'city' in props.picked ? props.picked.city.id : props.picked.country.id} picked={props.picked} onPick={props.onPick} onLook={(p) => view.current?.flyTo(p, Math.max(view.current.zoom, 3))} actions={props.actions} />}
    </div>
  );
}

const people = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: n < 1e7 ? 1 : 0 })} Mio.` : num(n < 1000 ? n : Math.round(n / 1000) * 1000));

function PlaceCard({ picked, onPick, onLook, actions }: { picked: NonNullable<Picked>; onPick: (p: Picked) => void; onLook: (p: Point) => void; actions?: (c: City) => ComponentChildren }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  const city = 'city' in picked ? picked.city : null;
  const land = city ? country(city.country) : (picked as { country: Country }).country;
  const capital = land && citiesOf(land.id).find((c) => c.capital);
  const others = !city && land ? citiesOf(land.id).slice(0, 6) : [];
  const time = city && localTime(city.zone, now);
  const go = (c: City) => {
    onPick({ city: c });
    onLook(c);
  };
  return (
    <section class="place" aria-label={city?.name ?? land?.name} aria-live="polite">
      <div class="place-head">
        <h2>{city?.name ?? land?.name}</h2>
        <button class="icon-btn" onClick={() => onPick(null)} aria-label="Auskunft schließen">
          <IconX />
        </button>
      </div>
      {city ? (
        <p>
          {city.capital ? 'Hauptstadt · ' : ''}
          <button class="place-land" onClick={() => land && onPick({ country: land })}>
            {land?.name ?? city.country}
          </button>
          {time && ` · dort ist es ${time} Uhr`}
        </p>
      ) : (
        land && <p>{[capital && `Hauptstadt ${capital.name}`, land.continent, land.pop > 0 && `rund ${people(land.pop)} Menschen`, land.owner && `gehört zu: ${countryName(land.owner)}`].filter(Boolean).join(' · ')}</p>
      )}
      {city?.fact && <p class="place-fact">{city.fact}.</p>}
      {others.length > 0 && (
        <div class="place-cities">
          {others.map((c) => (
            <button key={c.id} onClick={() => go(c)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      {city && actions?.(city)}
    </section>
  );
}
