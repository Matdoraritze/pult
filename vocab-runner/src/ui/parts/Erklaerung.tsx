// Erklärung nach einer Antwort: warum die Lösung stimmt, was es mit der eigenen Wahl auf sich hat, eine Merkhilfe.
// Alles kommt aus dem vorhandenen Lernstoff. Gibt er nichts her, steht das hier auch so.
import { useEffect, useState } from 'preact/hooks';
import { highlight } from '../../lernen/begriffe';
import type { Asked, Explanation } from '../../lernen/erklaeren';
import { explainerFor, placeKey, type Explainer, type Place } from '../../lernen/wissen';
import type { Origin } from '../../lernen/textstelle';
import { IconBulb, IconInfo, IconPin } from '../icons';
import { ShowPassage } from './Textstelle';

/** Text mit hervorgehobenen Schlüsselbegriffen */
export const Marked = ({ text, terms }: { text: string; terms: readonly string[] }) => (
  <>
    {highlight(text, terms).map((p, i) => (p.on ? <mark key={i}>{p.text}</mark> : p.text))}
  </>
);

/** Lädt das Wissen zu einer Reihe von Fragen; null, solange es noch unterwegs ist. */
export function useExplainer(places: readonly Place[]): Explainer | null {
  const [fn, setFn] = useState<{ run: Explainer } | null>(null);
  const key = [...new Set(places.map(placeKey))].join('|');
  useEffect(() => {
    let gone = false;
    void explainerFor(places).then((run) => !gone && setFn({ run }));
    return () => {
      gone = true;
    };
  }, [key]);
  return fn?.run ?? null;
}

export function ExplainText({ e, chosen = true, of }: { e: Explanation; chosen?: boolean; of?: Origin }) {
  const [simple, setSimple] = useState(false);
  return (
    <div class="explain">
      {e.why && !e.thin && (
        <div class="explain-part">
          <h4>Warum</h4>
          <p>
            <Marked text={simple && e.simple ? e.simple : e.why} terms={e.terms} />
          </p>
          {e.simple && (
            <button class="explain-toggle" aria-pressed={simple ? 'true' : 'false'} onClick={() => setSimple(!simple)}>
              {simple ? 'Ausführlich zeigen' : 'Einfacher erklären'}
            </button>
          )}
        </div>
      )}
      {chosen && e.chosen && (
        <div class="explain-part">
          <h4>Deine Antwort</h4>
          <p>
            <Marked text={e.chosen} terms={e.terms} />
          </p>
        </div>
      )}
      {e.hook && (
        <div class="explain-part hook">
          <IconBulb />
          <p>
            <Marked text={e.hook} terms={e.terms} />
          </p>
        </div>
      )}
      {e.gap && (
        <p class="explain-gap">
          <IconInfo />
          <span>{e.gap}</span>
        </p>
      )}
      {e.where && (
        <p class="explain-gap">
          <IconPin />
          <span>Steht in deinem Material: {e.where}</span>
        </p>
      )}
      {of && <ShowPassage of={of} />}
    </div>
  );
}

export function Explain({ asked, place, run, chosen }: { asked: Asked; place: Place; run: Explainer | null; chosen?: boolean }) {
  const e = run?.(asked, place);
  return e ? <ExplainText e={e} chosen={chosen} of={{ entryId: asked.entryId, topic: place.topic, source: asked.source, explain: asked.explain }} /> : null;
}
