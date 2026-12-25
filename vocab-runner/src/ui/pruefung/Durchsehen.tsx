// Aufgaben vor der Prüfung durchsehen: ändern, gegen eine andere tauschen, streichen.
import { useState } from 'preact/hooks';
import { topicLabel } from '../../lernen/runde';
import type { TestLevel } from '../../lernen/testarten';
import { kindOf, replacement, type Item, type Pool } from '../../pruefung/aufgaben';
import { applyForm, formOf, type Form } from '../../pruefung/bearbeiten';
import { IconCheck, IconInfo, IconPencil, IconPlus, IconRepeat, IconTrash, IconX } from '../icons';
import { Confirm, Screen, Sheet, Switch, plural, toast } from '../kit';

export function Durchsehen(p: { items: Item[]; pool: Pool; level: TestLevel; title: string; limitText: string; onChange: (items: Item[]) => void; onBack: () => void; onStart: () => void }) {
  const [edit, setEdit] = useState<Item | null>(null);
  const [leave, setLeave] = useState(false);
  const [touched, setTouched] = useState(false);
  const points = p.items.reduce((n, i) => n + i.points, 0);
  const change = (items: Item[]) => {
    setTouched(true);
    p.onChange(items);
  };
  const swap = (it: Item) => {
    const next = replacement(p.pool, p.items, it, p.level);
    if (!next) return toast('Der Stoff gibt keine weitere Aufgabe dieser Art her.');
    change(p.items.map((x) => (x.id === it.id ? next : x)));
  };
  const drop = (it: Item) => {
    const before = p.items;
    change(p.items.filter((x) => x.id !== it.id));
    toast('Aufgabe gestrichen', { label: 'Rückgängig', run: () => p.onChange(before) });
  };
  return (
    <Screen title="Aufgaben" back={() => (touched ? setLeave(true) : p.onBack())} backLabel="Zurück" class="tone-pruefung has-bar">
      <p class="subtitle">Hier stehen auch die Lösungen. Prüf, ob alles stimmt, und ändere, was nicht passt.</p>
      <ol class="draft">
        {p.items.map((it, i) => (
          <li key={it.id} class="draft-item">
            <div class="draft-head">
              <span class="num-gate">{i + 1}</span>
              <span class="row-main">
                <b>{kindOf(it.kind).name}</b>
                <small>
                  {topicLabel(it.topic)} · {plural(it.points, 'Punkt', 'Punkte')}
                  {it.edited ? ' · geändert' : ''}
                </small>
              </span>
            </div>
            <Solution it={it} />
            <div class="draft-actions">
              <button class="btn btn-secondary btn-sm" onClick={() => setEdit(it)} aria-label={`Aufgabe ${i + 1} ändern`}>
                <IconPencil />
                Ändern
              </button>
              <button class="btn btn-secondary btn-sm" onClick={() => swap(it)} aria-label={`Aufgabe ${i + 1} tauschen`}>
                <IconRepeat />
                Tauschen
              </button>
              <button class="icon-btn" disabled={p.items.length < 2} onClick={() => drop(it)} aria-label={`Aufgabe ${i + 1} streichen`}>
                <IconTrash />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div class="start-bar noted">
        <p class="bar-note">
          {plural(p.items.length, 'Aufgabe', 'Aufgaben')} · {plural(points, 'Punkt', 'Punkte')} · {p.limitText}
        </p>
        <button class="btn btn-primary btn-lg btn-block" onClick={p.onStart}>
          Prüfung starten
        </button>
      </div>
      {edit && (
        <Editor
          key={edit.id}
          it={edit}
          onClose={() => setEdit(null)}
          onSave={(next) => {
            change(p.items.map((x) => (x.id === edit.id ? next : x)));
            setEdit(null);
          }}
        />
      )}
      <Confirm open={leave} title="Zurück zu den Einstellungen?" text="Deine Änderungen an den Aufgaben gehen dabei verloren." confirm="Zurück" danger onConfirm={p.onBack} onClose={() => setLeave(false)} />
    </Screen>
  );
}

/** Aufgabe samt Lösung, kompakt */
function Solution({ it }: { it: Item }) {
  switch (it.kind) {
    case 'einfach':
      return (
        <div class="draft-body">
          {it.caption && <small>{it.caption}</small>}
          <p>{it.prompt}</p>
          <ul class="draft-answers">
            {it.answers.map((a, i) => (
              <li key={a} class={i === it.correct ? 'on' : ''}>
                {i === it.correct ? <IconCheck /> : <IconX />}
                {a}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'mehrfach':
      return (
        <div class="draft-body">
          {it.caption && <small>{it.caption}</small>}
          <p>{it.prompt}</p>
          <ul class="draft-answers">
            {it.statements.map((s) => (
              <li key={s.text} class={s.right ? 'on' : ''}>
                {s.right ? <IconCheck /> : <IconX />}
                {s.text}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'zuordnen':
      return (
        <div class="draft-body">
          {it.caption && <small>{it.caption}</small>}
          <p>{it.prompt}</p>
          <dl class="draft-pairs">
            {it.left.map((l, i) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>{it.right[it.pairs[i]]}</dd>
              </div>
            ))}
          </dl>
        </div>
      );
    case 'luecke':
      return (
        <div class="draft-body">
          <p>{it.prompt}</p>
          <ul class="draft-gaps">
            {it.sentences.map((s, i) => (
              <li key={i}>
                {s.before}
                <b>{it.bank[s.solution]}</b>
                {s.after}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'kurz':
      return (
        <div class="draft-body">
          {it.caption && <small>{it.caption}</small>}
          <p>{it.prompt}</p>
          <ul class="draft-answers">
            <li class="on">
              <IconCheck />
              {it.solutions.join(' oder ')}
            </li>
          </ul>
        </div>
      );
    case 'offen':
      return (
        <div class="draft-body">
          <p>{it.prompt}</p>
          <p class="draft-model">{it.model}</p>
        </div>
      );
  }
}

function Editor({ it, onSave, onClose }: { it: Item; onSave: (it: Item) => void; onClose: () => void }) {
  const [f, setF] = useState<Form>(() => formOf(it));
  const [error, setError] = useState('');
  const set = (n: Partial<Form>) => {
    setError('');
    setF({ ...f, ...n });
  };
  const at = <T,>(list: T[], i: number, v: T) => list.map((x, k) => (k === i ? v : x));
  const save = () => {
    const r = applyForm(it, f);
    if ('error' in r) setError(r.error);
    else onSave(r.item);
  };
  const Area = (p: { id: string; label: string; value: string; rows?: number; onInput: (v: string) => void }) => (
    <>
      <label class="label" for={p.id}>
        {p.label}
      </label>
      <textarea id={p.id} class="field" style={`min-height:${(p.rows ?? 2) * 26 + 28}px`} value={p.value} onInput={(e) => p.onInput(e.currentTarget.value)} />
    </>
  );
  return (
    <Sheet open onClose={onClose} title="Aufgabe ändern" class="tone-pruefung">
      {Area({ id: 'e-frage', label: 'Frage', value: f.prompt, onInput: (prompt) => set({ prompt }) })}
      {it.kind === 'einfach' && (
        <>
          {Area({ id: 'e-richtig', label: 'Richtige Antwort', value: f.answer, rows: 1, onInput: (answer) => set({ answer }) })}
          {Area({ id: 'e-falsch', label: 'Falsche Antworten, je Zeile eine', value: f.lines, rows: 3, onInput: (lines) => set({ lines }) })}
        </>
      )}
      {it.kind === 'mehrfach' && (
        <>
          <span class="label">Aussagen. Der Schalter markiert die richtigen</span>
          <div class="stack">
            {f.statements.map((s, i) => (
              <div class="edit-line" key={i}>
                <textarea class="field" aria-label={`Aussage ${i + 1}`} value={s.text} onInput={(e) => set({ statements: at(f.statements, i, { ...s, text: e.currentTarget.value }) })} />
                <Switch label={`Aussage ${i + 1} ist richtig`} checked={s.right} onChange={(right) => set({ statements: at(f.statements, i, { ...s, right }) })} />
              </div>
            ))}
          </div>
        </>
      )}
      {it.kind === 'zuordnen' && (
        <>
          <span class="label">Paare</span>
          <div class="stack">
            {f.pairs.map((pair, i) => (
              <div class="edit-pair" key={i}>
                <input class="field" aria-label={`Paar ${i + 1}, Begriff`} value={pair.left} onInput={(e) => set({ pairs: at(f.pairs, i, { ...pair, left: e.currentTarget.value }) })} />
                <textarea class="field" aria-label={`Paar ${i + 1}, gehört zu`} value={pair.right} onInput={(e) => set({ pairs: at(f.pairs, i, { ...pair, right: e.currentTarget.value }) })} />
              </div>
            ))}
            {f.pairs.length < 6 && (
              <button class="btn btn-plain" onClick={() => set({ pairs: [...f.pairs, { left: '', right: '' }] })}>
                <IconPlus />
                Paar hinzufügen
              </button>
            )}
          </div>
        </>
      )}
      {it.kind === 'luecke' && (
        <>
          <span class="label">Sätze, die Lösung in eckigen Klammern</span>
          <div class="stack">
            {f.gaps.map((g, i) => (
              <textarea key={i} class="field low" aria-label={`Satz ${i + 1}`} value={g} onInput={(e) => set({ gaps: at(f.gaps, i, e.currentTarget.value) })} />
            ))}
          </div>
          {Area({ id: 'e-extra', label: 'Weitere Wörter zur Auswahl, je Zeile eins', value: f.extra, rows: 1, onInput: (extra) => set({ extra }) })}
        </>
      )}
      {it.kind === 'kurz' && Area({ id: 'e-loesung', label: 'Gültige Lösungen, je Zeile eine', value: f.lines, onInput: (lines) => set({ lines }) })}
      {it.kind === 'offen' && (
        <>
          {Area({ id: 'e-muster', label: 'Musterantwort', value: f.answer, rows: 4, onInput: (answer) => set({ answer }) })}
          {Area({ id: 'e-begriffe', label: 'Schlüsselbegriffe, je Zeile einer', value: f.lines, rows: 3, onInput: (lines) => set({ lines }) })}
        </>
      )}
      {error && (
        <p class="notice notice-error section-gap" role="alert">
          <IconInfo />
          <span>{error}</span>
        </p>
      )}
      <div class="btn-row section-gap">
        <button class="btn btn-secondary" onClick={onClose}>
          Abbrechen
        </button>
        <button class="btn btn-primary" onClick={save}>
          Übernehmen
        </button>
      </div>
    </Sheet>
  );
}
