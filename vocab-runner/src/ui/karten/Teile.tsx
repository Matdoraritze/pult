// Bausteine der Lernkarten: Stapel-Kachel, Fortschrittsbalken in drei Farben, Marke für den Status, Formular.
import { useState } from 'preact/hooks';
import { STATUS_NAMES, cardImages, deckHint, statusOf, tally, type Deck, type FlashCard, type Rating, type Status, type Tally, type Use } from '../../karten/karten';
import { subject } from '../../lernen/faecher';
import { IconPhoto, IconTrash } from '../icons';
import { num, plural } from '../kit';
import { SubjectTile } from '../symbole';
import { ago, pictureOf } from './daten';

/** Sicher · Unsicher · Wiederholen als Anteile, der Rest ist neu */
export function StatusBar({ t, label }: { t: Tally | (Record<Rating, number> & { total: number }); label?: string }) {
  const part = (n: number) => `${t.total ? (n / t.total) * 100 : 0}%`;
  return (
    <span class="stand-balken" role="img" aria-label={label ?? `${t.sicher} sicher, ${t.unsicher} unsicher, ${t.wiederholen} zu wiederholen, von ${t.total}`}>
      <i class="sicher" style={`width:${part(t.sicher)}`} />
      <i class="unsicher" style={`width:${part(t.unsicher)}`} />
      <i class="wiederholen" style={`width:${part(t.wiederholen)}`} />
    </span>
  );
}

export const StatusMark = ({ status }: { status: Status }) => <span class={`stand-marke ${status}`}>{STATUS_NAMES[status]}</span>;

/** Ein Stapel in der Übersicht: drei Kartenkanten, darauf Fach und Name */
export function DeckTile({ deck, use, onClick }: { deck: Deck; use?: Use; onClick: () => void }) {
  const t = tally(deck.cards);
  return (
    <button class="stapel" style={`--tile:${subject(deck.subject).color}`} onClick={onClick}>
      <span class="stapel-karten" aria-hidden="true">
        <i />
        <i />
        <i>
          <SubjectTile id={deck.subject} size={34} />
          <b>{num(t.total)}</b>
        </i>
      </span>
      <span class="stapel-text">
        <span class="stapel-name">{deck.name}</span>
        <span class="stapel-sub">{deckHint(deck)}</span>
        <StatusBar t={t} />
        <span class="stapel-sub">{use?.session ? 'Angefangen – weiterlernen' : t.total ? ago(use?.at ?? 0) : 'Noch keine Karten'}</span>
      </span>
    </button>
  );
}

export function CardRow({ card, onClick }: { card: FlashCard; onClick?: () => void }) {
  const images = cardImages.use((v) => v);
  const inner = (
    <>
      {card.image && images[card.image] && <img class="karte-klein" src={images[card.image]} alt="" />}
      <span class="row-main">
        <span class="row-title">{card.front || 'Bild'}</span>
        <span class="row-sub">{card.back.replace(/\n/g, ' · ')}</span>
      </span>
      <StatusMark status={statusOf(card.stats)} />
    </>
  );
  return onClick ? (
    <button class="row karten-zeile" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div class="row karten-zeile">{inner}</div>
  );
}

export interface Draft {
  front: string;
  back: string;
  note: string;
  /** neues Bild als Daten, bestehendes als Kennung, '' = keins */
  image: string;
}

/** Karte schreiben oder ändern. simple: nur zwei Zeilen (Vokabeln) */
export function CardForm(props: { start?: Partial<Draft>; labels?: [string, string]; simple?: boolean; submit: string; keep?: boolean; note?: string | null; onSave: (d: Draft) => void; onDelete?: () => void }) {
  const [d, setD] = useState<Draft>({ front: '', back: '', note: '', image: '', ...props.start });
  const [error, setError] = useState('');
  const images = cardImages.use((v) => v);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const [a, b] = props.labels ?? ['Vorderseite', 'Rückseite'];
  const ok = (d.front.trim() || d.image) && d.back.trim();
  const value = (e: Event) => (e.currentTarget as HTMLTextAreaElement).value;
  const pick = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      set({ image: await pictureOf(file) });
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const picture = d.image.startsWith('data:') ? d.image : images[d.image];
  return (
    <form
      class="karten-formular"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        props.onSave(d);
        if (props.keep) {
          setD({ front: '', back: '', note: '', image: '' });
          document.getElementById('kf-front')?.focus();
        }
      }}
    >
      <label class="label" for="kf-front">
        {a}
      </label>
      <textarea id="kf-front" class="field kurz" rows={2} maxLength={props.simple ? 160 : 600} data-autofocus value={d.front} placeholder={props.simple ? '' : 'Frage, Begriff oder Vokabel'} onInput={(e) => set({ front: value(e) })} />
      {!props.simple &&
        (picture ? (
          <div class="karten-bild">
            <img src={picture} alt="Bild auf der Vorderseite" />
            <button type="button" class="btn btn-secondary btn-sm" onClick={() => set({ image: '' })}>
              Bild entfernen
            </button>
          </div>
        ) : (
          <label class="btn btn-secondary btn-sm karten-bild-knopf">
            <IconPhoto />
            Bild hinzufügen
            <input type="file" accept="image/*" class="sr-only" onChange={pick} />
          </label>
        ))}
      {error && <p class="form-error">{error}</p>}
      <label class="label" for="kf-back">
        {b}
      </label>
      <textarea id="kf-back" class="field kurz" rows={2} maxLength={props.simple ? 160 : 600} value={d.back} placeholder={props.simple ? '' : 'Antwort'} onInput={(e) => set({ back: value(e) })} />
      {!props.simple && (
        <>
          <label class="label" for="kf-note">
            Erklärung (freiwillig)
          </label>
          <textarea id="kf-note" class="field kurz" rows={2} maxLength={600} value={d.note} onInput={(e) => set({ note: value(e) })} />
        </>
      )}
      {props.note && (
        <p class="section-note" aria-live="polite">
          {props.note}
        </p>
      )}
      <button class="btn btn-primary btn-block section-gap" type="submit" disabled={!ok}>
        {props.submit}
      </button>
      {props.onDelete && (
        <button class="btn btn-danger btn-block" type="button" onClick={props.onDelete}>
          <IconTrash />
          Löschen
        </button>
      )}
    </form>
  );
}

export const cardCount = (n: number) => plural(n, 'Karte', 'Karten');
