// Seiten, die erst beim Öffnen geladen werden. Kurz nach dem Start holt sie der Browser im Voraus, damit sie sofort da sind.
import type { ComponentChildren, FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { flush } from '../../vocab/store';
import { Screen, toast } from '../kit';
import { back, type Route } from '../router';
import { ArtGate } from '../bilder';
import { useHold } from './Ladebild';

export function later<P extends object>(title: string, parent: Route, load: () => Promise<{ default: FunctionComponent<P> }>, tone = '') {
  let page: FunctionComponent<P> | null = null;
  const fetchPage = () =>
    load().then((m) => {
      page = m.default;
    });
  const Later = (props: P) => {
    const [state, setState] = useState<'wait' | 'ready' | 'failed'>(page ? 'ready' : 'wait');
    useEffect(() => {
      if (page) return;
      let gone = false;
      fetchPage().then(
        () => !gone && setState('ready'),
        (err) => {
          console.error(err);
          if (!gone) setState('failed');
        },
      );
      return () => {
        gone = true;
      };
    }, []);
    const slow = useHold(state === 'wait', 300, 400);
    const Page = page;
    if (Page && state === 'ready' && !slow) return <Page {...props} />;
    return (
      <Screen title={title} back={() => back(parent)} class={tone}>
        {state === 'failed' ? (
          <div class="empty">
            <ArtGate />
            <h3>Diese Seite fehlt noch</h3>
            <p>Sie konnte nicht geladen werden. Mit Internetverbindung klappt es, danach funktioniert sie auch ohne. Deine Daten sind da.</p>
            <button class="btn btn-primary" onClick={() => void flush().finally(() => location.reload())}>
              Noch einmal versuchen
            </button>
          </div>
        ) : (
          slow && <Placeholder />
        )}
      </Screen>
    );
  };
  return { Page: Later, prefetch: () => void fetchPage().catch(() => {}) };
}

/** Die Fragen eines Fachs kommen als eigene Datei. Fehlt sie (Netz weg, gerade eine neue Fassung), steht das da, statt dass nichts passiert. */
export function noQuestions(err: unknown) {
  console.warn('Fragen nicht geladen', err);
  toast('Die Fragen konnten nicht geladen werden. Mit Internetverbindung klappt es.', { label: 'Neu laden', run: () => void flush().finally(() => location.reload()) }, 9000);
}

export const Placeholder = ({ children }: { children?: ComponentChildren }) => (
  <div class="stack" role="status" aria-label="Wird geladen">
    <span class="skeleton" style="height:84px" />
    <span class="skeleton" style="height:150px" />
    <span class="skeleton" style="height:110px" />
    {children}
  </div>
);
