// Lernreise im übrigen Programm: Gutschrift nach einer Runde. Die Seite mit der Weltkarte lädt erst, wenn man sie öffnet.
import type { FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { span, travel, type Booked } from '../../reise/reise';
import { flush } from '../../vocab/store';
import { IconChevron, IconGlobe } from '../icons';
import { Screen } from '../kit';
import { back, go } from '../router';
import type { EngineState } from '../screens/Home';
import { Runway, useHold } from './Ladebild';

type Page = FunctionComponent<{ engineState: EngineState }>;
let page: Page | null = null;

export function TravelRoute({ engineState }: { engineState: EngineState }) {
  const [ready, setReady] = useState(!!page);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (page) return;
    let gone = false;
    import('../screens/Reise').then(
      (m) => {
        page = m.default;
        if (!gone) setReady(true);
      },
      (err) => {
        console.error(err);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  const show = useHold(!ready && !failed, 350, 600);
  const Page = page;
  if (Page && ready && !show) return <Page engineState={engineState} />;
  return (
    <Screen title="Lernreise" back={() => back({ name: 'home' })} backLabel="Start">
      {failed ? (
        <div class="empty">
          <h2>Die Weltkarte fehlt noch</h2>
          <p>Sie konnte nicht geladen werden. Mit Internetverbindung klappt es, danach funktioniert sie auch ohne. Deine Reise ist gespeichert.</p>
          <button class="btn btn-primary" onClick={() => void flush().finally(() => location.reload())}>
            Noch einmal versuchen
          </button>
        </div>
      ) : (
        show && (
          <div class="page-loading" role="status">
            <Runway />
            <p>Weltkarte wird geladen</p>
          </div>
        )
      )}
    </Screen>
  );
}

/** Nach einer Runde: so viel ist auf der Reise dazugekommen */
export function TripLine({ booked }: { booked: Booked }) {
  const trip = travel.use((b) => b.trip);
  if (!trip) return null;
  const k = trip.done / trip.total;
  return (
    <button class="trip-line" onClick={() => go({ name: 'travel' }, true)}>
      <IconGlobe />
      <span class="row-main">
        <b>{booked.arrived ? `Angekommen in ${trip.to.name}!` : booked.reached ? 'Etappe geschafft!' : `Lernreise nach ${trip.to.name}`}</b>
        <span>
          {span(booked.sec)} dazu{booked.arrived ? '' : ` · noch ${span(trip.total - trip.done)}`}
        </span>
        <i class="trip-line-bar" aria-hidden="true">
          <i style={`transform:scaleX(${k})`} />
        </i>
      </span>
      <IconChevron />
    </button>
  );
}
