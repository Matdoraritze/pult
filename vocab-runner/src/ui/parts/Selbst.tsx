// Eigene Einschätzung und Begriffsabgleich – für offene Fragen in Prüfung, mündlicher Prüfung und Fehlerliste.
import { matchTerms } from '../../lernen/begriffe';
import { SELF_NAMES, type SelfCheck } from '../../pruefung/aufgaben';
import { IconCheck } from '../icons';
import { Marked } from './Erklaerung';

const HINTS: Record<SelfCheck, string> = { sicher: 'Alles Wichtige war drin', teilweise: 'Ein Teil hat gefehlt', unsicher: 'Das übe ich noch einmal' };

export function SelfButtons({ value, onPick, points }: { value?: SelfCheck; onPick: (s: SelfCheck) => void; points?: number }) {
  return (
    <div class="self" role="radiogroup" aria-label="Wie gut war deine Antwort?">
      {(['sicher', 'teilweise', 'unsicher'] as const).map((s, i) => (
        <button key={s} role="radio" aria-checked={value === s ? 'true' : 'false'} class={`self-${s}`} onClick={() => onPick(s)}>
          <span class="self-gates" aria-hidden="true">
            <i class="on" />
            <i class={i < 2 ? 'on' : ''} />
            <i class={i < 1 ? 'on' : ''} />
          </span>
          <span>
            <b>{SELF_NAMES[s]}</b>
            <small>
              {HINTS[s]}
              {points !== undefined ? ` · ${(points * [1, 0.5, 0][i]).toLocaleString('de-DE')} P.` : ''}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Eigener Text und Musterantwort untereinander, dazu die Schlüsselbegriffe */
export function Compare({ text, model, terms, points }: { text: string; model: string; terms: readonly string[]; points?: readonly string[] }) {
  const { found, missing } = matchTerms(text, terms);
  return (
    <div class="compare">
      <section>
        <h3>Deine Antwort</h3>
        {text.trim() ? (
          <p>
            <Marked text={text} terms={found} />
          </p>
        ) : (
          <p class="muted">Du hast nichts aufgeschrieben. Das ist in Ordnung: Lies die Musterantwort und schätz dich ein.</p>
        )}
      </section>
      <section class="model">
        <h3>Musterantwort</h3>
        {points && points.length > 1 ? (
          <ul>
            {points.map((p) => (
              <li key={p}>
                <Marked text={p} terms={terms} />
              </li>
            ))}
          </ul>
        ) : (
          <p>
            <Marked text={model} terms={terms} />
          </p>
        )}
      </section>
      {terms.length > 0 && text.trim() && (
        <section class="terms">
          <h3>
            {found.length} von {terms.length} Schlüsselbegriffen gefunden
          </h3>
          <ul>
            {found.map((t) => (
              <li key={t} class="on">
                <IconCheck />
                {t}
              </li>
            ))}
            {missing.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <details>
            <summary>So wird verglichen</summary>
            <p>Das Programm sucht in deinem Text nach den Wörtern der Musterantwort, auch gebeugt oder mit kleinem Tippfehler. Ob deine Antwort inhaltlich stimmt, kann es nicht beurteilen. Ein anderes Wort mit derselben Bedeutung erkennt es nicht. Entscheidend ist dein eigener Vergleich.</p>
          </details>
        </section>
      )}
    </div>
  );
}
