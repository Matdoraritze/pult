// Bausteine rund um einzelne Fragen und erkannten Text: dieselben in der Vorschau vor dem Speichern und im fertigen Material.
import type { RefObject } from 'preact';
import { useState } from 'preact/hooks';
import { nearTwin } from '../../lernen/abdeckung';
import { MAX_ANSWER } from '../../lernen/fragen';
import { review } from '../../lernen/guete';
import { playable, type Card, type Page } from '../../lernen/material';
import { LEVEL_NAMES, type Level } from '../../lernen/typen';
import { uid } from '../../vocab/text';
import { IconCheck, IconChevron, IconTrash } from '../icons';
import { Segmented, plural } from '../kit';

export const blankCard = (): Card => ({ id: uid('f'), kind: 'eigene', level: 2, prompt: '', answer: '', wrong: ['', ''], on: true });
/** Die Regel war sich nicht sicher, oder es fehlen Antworten */
export const needsCheck = (c: Card) => !!c.weak || (c.on && !playable(c));

/** Zeile in der Fragenliste: Haken zum Verwenden, Antippen zum Bearbeiten */
export function CardRow({ card: c, onToggle, onOpen }: { card: Card; onToggle: () => void; onOpen: () => void }) {
  return (
    <div class={`card-row${c.on ? '' : ' off'}${needsCheck(c) ? ' unsure' : ''}`}>
      <button class="check" role="checkbox" aria-checked={c.on ? 'true' : 'false'} aria-label={`Frage verwenden: ${c.prompt}`} onClick={onToggle}>
        {c.on && <IconCheck />}
      </button>
      <button class="card-main" onClick={onOpen}>
        <span class="card-q">{c.prompt || 'Ohne Frage'}</span>
        <span class="card-a">{c.answer || 'Ohne Antwort'}</span>
        <span class="card-w">{c.wrong.filter(Boolean).slice(0, 3).join(' · ') || 'Falsche Antworten fehlen'}</span>
      </button>
      <IconChevron />
    </div>
  );
}

/** Unsicher gelesene Zeilen, die noch unverändert im Text stehen – verbesserte fallen weg */
export const leftDoubt = (text: string, doubt: readonly string[] | undefined): string[] => (doubt ?? []).filter((l) => l.trim().length > 1 && text.includes(l.trim()));

/** Unsicher gelesene Zeilen über dem Textfeld. Antippen springt zur Stelle. */
export function DoubtLines({ lines, area }: { lines: readonly string[]; area: RefObject<HTMLTextAreaElement | null> }) {
  if (!lines.length) return null;
  const jump = (l: string) => {
    const el = area.current;
    const at = el?.value.indexOf(l.trim()) ?? -1;
    if (!el || at < 0) return;
    el.focus();
    el.setSelectionRange(at, at + l.trim().length);
    // Textfelder rollen nicht in jedem Browser von selbst zur Auswahl
    el.scrollTop = Math.max(0, (at / Math.max(1, el.value.length)) * el.scrollHeight - el.clientHeight / 2);
  };
  return (
    <details class="doubt">
      <summary>{plural(lines.length, 'Zeile', 'Zeilen')} unsicher gelesen</summary>
      <ul>
        {lines.map((l, i) => (
          <li key={i}>
            <button type="button" onClick={() => jump(l)}>
              {l}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function CardForm({ card, known, note, pages, topics, others, onSave, onDelete }: { card: Card; known: boolean; note?: string; pages: Page[]; topics: { id: string; title: string }[]; others: readonly Card[]; onSave: (c: Card) => void; onDelete: () => void }) {
  const [c, setC] = useState<Card>({ ...card, wrong: [...card.wrong, '', '', ''].slice(0, 3) });
  const ok = playable({ ...c, on: true });
  const source = c.source && (
    <blockquote class="card-source">
      <small>{c.page !== undefined && pages[c.page] ? `Aus „${pages[c.page].name}“` : 'Aus deinem Text'}</small>
      {c.source}
    </blockquote>
  );
  // Hinweise wie bei den automatisch erstellten Fragen – entscheiden darfst du selbst
  const twin = c.prompt.trim() && c.answer.trim() ? others.find((x) => x.id !== c.id && nearTwin(x, c)) : undefined;
  const hints = ok ? [...review({ ...c, wrong: c.wrong.filter((w) => w.trim()), form: undefined }).map((f) => f.text), ...(twin ? [`Fast dieselbe Frage gibt es schon: „${twin.prompt}“`] : [])] : [];
  const setWrong = (i: number, v: string) => setC({ ...c, wrong: c.wrong.map((w, k) => (k === i ? v : w)) });
  const val = (e: Event) => (e.currentTarget as HTMLInputElement).value;
  return (
    <div class="card-form">
      {note && <p class="sheet-text">{note}</p>}
      {!known && source}
      <label class="label">
        Frage
        <textarea class="field" rows={2} maxLength={160} value={c.prompt} data-autofocus={!known} onInput={(e) => setC({ ...c, prompt: val(e) })} />
      </label>
      <label class="label">
        Richtige Antwort
        <input class="field right" maxLength={MAX_ANSWER} value={c.answer} autoComplete="off" onInput={(e) => setC({ ...c, answer: val(e) })} />
      </label>
      <fieldset class="label">
        <legend>Falsche Antworten</legend>
        {c.wrong.map((w, i) => (
          <input key={i} class="field" maxLength={MAX_ANSWER} value={w} autoComplete="off" placeholder={i === 2 ? 'freiwillig' : ''} aria-label={`Falsche Antwort ${i + 1}`} onInput={(e) => setWrong(i, val(e))} />
        ))}
      </fieldset>
      <Segmented label="Schwierigkeit" value={c.level} options={([1, 2, 3] as Level[]).map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} onChange={(level) => setC({ ...c, level })} />
      <label class="label">
        Erklärung
        <textarea class="field" rows={2} maxLength={300} value={c.explain ?? ''} placeholder={c.source ? 'freiwillig – sonst steht dort der Satz aus dem Text' : 'freiwillig – erscheint nach einer falschen Antwort'} onInput={(e) => setC({ ...c, explain: val(e) })} />
      </label>
      {topics.length > 1 && (
        <label class="label">
          Thema
          <select class="field select" value={c.topic ?? ''} onChange={(e) => setC({ ...c, topic: (e.currentTarget as HTMLSelectElement).value || undefined })}>
            <option value="">Ohne Thema</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {known && source}
      {hints.length > 0 && (
        <ul class="card-hints" role="status">
          {hints.slice(0, 3).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      {!ok && <p class="section-note">Eine Frage braucht eine richtige und zwei verschiedene falsche Antworten.</p>}
      <div class="btn-row section-gap-sm">
        {known && (
          <button class="btn btn-secondary" onClick={onDelete}>
            <IconTrash />
            Löschen
          </button>
        )}
        <button
          class="btn btn-primary"
          disabled={!ok}
          onClick={() => onSave({ ...c, prompt: c.prompt.trim(), answer: c.answer.trim(), wrong: c.wrong.map((w) => w.trim()).filter(Boolean), ...(same(c, card) ? { wrong: card.wrong } : {}), explain: c.explain?.trim() || undefined, on: true, weak: undefined, ...(c.kind === 'eigene' || (known && same(c, card)) ? {} : { edited: true }) })}
        >
          Sichern
        </button>
      </div>
    </div>
  );
}

/** Inhaltlich unverändert übernommen (neu erstellte Frage bestätigt)? */
const same = (x: Card, y: Card) => x.prompt.trim() === y.prompt && x.answer.trim() === y.answer && x.level === y.level && x.topic === y.topic && (x.explain ?? '').trim() === (y.explain ?? '') && x.wrong.map((w) => w.trim()).filter(Boolean).join('|') === y.wrong.slice(0, 3).join('|');
