// Notenschlüssel ansehen und ändern. Die Vorschläge sind Beispiele und heißen auch so.
import { EXAMPLES, GRADE_NAMES, OWN, gradeKey, gradeTable, moveBound, type GradeKey } from '../../pruefung/schluessel';
import { IconCheck } from '../icons';
import { Sheet, Stepper } from '../kit';

export const percentText = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });
export const pointText = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Skala von 0 bis 100 % mit den Notenbereichen; at = eigenes Ergebnis */
export function GradeScale({ of, at, grade }: { of: GradeKey; at?: number; grade?: number }) {
  const rows = gradeTable(of);
  return (
    <div class="scale" role="img" aria-label={rows.map((r) => `Note ${r.grade} ab ${percentText(r.from)} Prozent`).join(', ')}>
      <div class="scale-bar">
        {[...rows].reverse().map((r) => (
          <span key={r.grade} class={`g${r.grade}${grade === r.grade ? ' on' : ''}`} style={`flex-grow:${(r.below ?? 100) - r.from}`}>
            {r.grade}
          </span>
        ))}
      </div>
      {at !== undefined && <i class="scale-mark" style={`left:${Math.min(99.4, Math.max(0.6, at))}%`} />}
    </div>
  );
}

/** Tabelle: Note, ab wie viel Prozent, bei bekannter Punktzahl auch ab wie vielen Punkten */
export function GradeTable({ of, max, grade }: { of: GradeKey; max?: number; grade?: number }) {
  return (
    <table class="grade-table">
      <thead>
        <tr>
          <th>Note</th>
          <th>Prozent</th>
          {max !== undefined && <th>Punkte</th>}
        </tr>
      </thead>
      <tbody>
        {gradeTable(of, max).map((r) => (
          <tr key={r.grade} class={r.grade === grade ? 'on' : ''}>
            <td>
              <b>{r.grade}</b> {r.name}
            </td>
            <td>{r.from ? `ab ${percentText(r.from)} %` : `unter ${percentText(r.below!)} %`}</td>
            {max !== undefined && <td>{r.from ? `ab ${pointText(r.points!)}` : '–'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function KeyEditor() {
  const key = gradeKey.use((k) => k);
  return (
    <div class="key-editor">
      <p class="sheet-text">Einen Notenschlüssel, der überall gilt, gibt es nicht. Schulen und Lehrkräfte legen ihn selbst fest. Die drei Vorschläge sind Beispiele. Frag nach, welcher bei dir gilt, und stell ihn hier ein.</p>
      <div class="key-choice" role="radiogroup" aria-label="Notenschlüssel">
        {EXAMPLES.map((k) => (
          <button key={k.id} role="radio" aria-checked={key.id === k.id ? 'true' : 'false'} onClick={() => gradeKey.set(k)}>
            <span>
              {k.name}
              {key.id === k.id && <IconCheck />}
            </span>
            <small>4 ab {percentText(k.from[3])} %</small>
          </button>
        ))}
        {key.id === OWN && (
          <button role="radio" aria-checked="true">
            <span>
              Eigener
              <IconCheck />
            </span>
            <small>4 ab {percentText(key.from[3])} %</small>
          </button>
        )}
      </div>
      <GradeScale of={key} />
      <div class="key-rows">
        {key.from.map((from, i) => (
          <div class="key-row" key={i}>
            <span>
              <b>{i + 1}</b> {GRADE_NAMES[i + 1]}
            </span>
            <span class="muted">ab</span>
            <Stepper label={`Note ${i + 1} ab wie viel Prozent`} value={from} min={0.5} max={100} step={from % 1 ? 0.5 : 1} format={(v) => `${percentText(v)} %`} onChange={(v) => gradeKey.set(moveBound(key, i, v))} />
          </div>
        ))}
        <div class="key-row">
          <span>
            <b>6</b> {GRADE_NAMES[6]}
          </span>
          <span class="muted">darunter</span>
        </div>
      </div>
      <p class="section-note">Gerechnet wird immer gleich: erreichte Punkte geteilt durch mögliche Punkte, auf eine Nachkommastelle gerundet. Der Schlüssel gilt auch für die Prüfung im Runner. Schon abgegebene Prüfungen behalten ihre Note.</p>
    </div>
  );
}

export const KeySheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => (
  <Sheet open={open} onClose={onClose} title="Notenschlüssel" class="tone-pruefung">
    <KeyEditor />
    <button class="btn btn-primary btn-block section-gap" onClick={onClose}>
      Fertig
    </button>
  </Sheet>
);
