// Ein Stapel: Stand, Lernen starten oder fortsetzen, Karten ansehen, ergänzen, ändern und löschen.
import { useMemo, useState } from 'preact/hooks';
import {
  STATUS_NAMES,
  addCards,
  addImage,
  cardBook,
  createDeck,
  deckHint,
  deckId,
  deleteDeck,
  findOwn,
  fitSession,
  isHard,
  progressOfSession,
  removeCards,
  restoreCards,
  restoreDeck,
  setUse,
  startSession,
  statusOf,
  tally,
  updateCard,
  updateDeck,
  type Deck,
  type FlashCard,
  type Status,
} from '../../karten/karten';
import { canPlayMaterial } from '../../lernen/material';
import { lang } from '../../vocab/languages';
import { addEntries, deleteEntries, findList, findMaterial, getState, restoreEntries, setActiveList, setChoice, updateEntry } from '../../vocab/store';
import { fold } from '../../vocab/text';
import { IconChevron, IconPlay, IconPlus, IconRetry, IconSearch, IconSwap } from '../icons';
import { Confirm, Screen, Sheet, Switch, num, toast } from '../kit';
import { ago, useDeck } from '../karten/daten';
import { CardForm, CardRow, StatusBar, cardCount, type Draft } from '../karten/Teile';
import { canPlay } from '../quiz-provider';
import { backTo, go, wayBack } from '../router';
import { SubjectTile } from '../symbole';
import { DeckSheet } from './Cards';

const PAGE = 120;
type Filter = Status | 'alle';

export function DeckPage({ id }: { id: string }) {
  const deck = useDeck(id);
  const use = cardBook.use((b) => b.use[id]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('alle');
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<FlashCard | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [removing, setRemoving] = useState(false);

  const shown = useMemo(() => {
    const q = fold(query);
    return (deck?.cards ?? []).filter((c) => (filter === 'alle' || statusOf(c.stats) === filter) && (!q || fold(`${c.front} ${c.back} ${c.topic ?? ''}`).includes(q)));
  }, [deck, query, filter]);

  if (!deck)
    return (
      <Screen title={deck === undefined ? 'Stapel' : 'Stapel nicht gefunden'} {...wayBack({ name: 'cards' }, 'material', 'map')} class="tone-karten">
        <div class="empty" role="status">
          <p>{deck === undefined ? 'Karten werden geholt …' : 'Vielleicht wurde er gelöscht.'}</p>
        </div>
      </Screen>
    );

  const t = tally(deck.cards);
  const session = fitSession(use?.session ?? null, deck.cards);
  const p = session && progressOfSession(session);
  const hard = deck.cards.filter(isHard).length;
  const own = deck.kind === 'eigen' ? findOwn(deck.ref) : null;
  const list = deck.kind === 'liste' ? findList(deck.ref) : null;
  const material = deck.kind === 'material' ? findMaterial(deck.ref) : null;
  const canEdit = !!own || !!list;
  const labels: [string, string] | undefined = list ? [lang(list.sourceLang).name, lang(list.targetLang).name] : undefined;

  const learn = (kind: 'weiter' | 'alle' | 'schwer') => {
    if (kind !== 'weiter') setUse(id, { session: startSession(deck.cards, kind === 'schwer'), at: Date.now() });
    go({ name: 'study', id });
  };
  const imageOf = (d: Draft) => (d.image.startsWith('data:') ? addImage(d.image) : d.image || undefined);
  const add = (d: Draft) => {
    const n = list ? addEntries(list.id, [{ term: d.front, translation: d.back }]) : addCards(deck.ref, [{ front: d.front, back: d.back, note: d.note, image: imageOf(d) }]).added;
    setNote(n ? `„${d.front.trim() || 'Bild'}“ liegt im Stapel` : `„${d.front.trim() || 'Bild'}“ gibt es hier schon`);
  };
  const save = (c: FlashCard, d: Draft) => {
    if (list) updateEntry(list.id, c.id, { term: d.front, translation: d.back });
    else updateCard(deck.ref, c.id, { front: d.front, back: d.back, note: d.note, image: imageOf(d) });
    setEditing(null);
  };
  const remove = (c: FlashCard) => {
    const entry = list?.entries.find((e) => e.id === c.id);
    const card = own?.cards.find((x) => x.id === c.id);
    if (entry) deleteEntries(list!.id, [c.id]);
    if (card) removeCards(own!.id, [c.id]);
    setEditing(null);
    toast(`„${c.front || 'Bild'}“ gelöscht`, { label: 'Widerrufen', run: () => (entry ? restoreEntries(list!.id, [entry]) : card && restoreCards(own!.id, [card])) });
  };
  const run = runOf(deck);

  return (
    <Screen
      title={deck.name}
      {...wayBack({ name: 'cards' }, 'material', 'map')}
      right={
        own ? (
          <button class="nav-btn" onClick={() => setSettings(true)}>
            Bearbeiten
          </button>
        ) : undefined
      }
      class="tone-karten"
    >
      <div class="stapel-kopf">
        <SubjectTile id={deck.subject} size={44} />
        <span>
          {deckHint(deck)}
          <small>
            {cardCount(t.total)} · {ago(use?.at ?? 0)}
          </small>
        </span>
      </div>

      {t.total > 0 && (
        <div class="stand-karte">
          <StatusBar t={t} />
          <div class="stand-zahlen" role="group" aria-label="Karten nach Stand filtern">
            {(['sicher', 'unsicher', 'wiederholen', 'neu'] as const).map((s) => (
              <button key={s} class={s} aria-pressed={filter === s ? 'true' : 'false'} disabled={!t[s] && filter !== s} onClick={() => setFilter(filter === s ? 'alle' : s)}>
                <b>{num(t[s])}</b>
                {STATUS_NAMES[s]}
              </button>
            ))}
          </div>
        </div>
      )}

      {t.total > 0 && (
        <div class="stack section-gap">
          {p ? (
            <>
              <button class="btn btn-accent btn-lg btn-block" onClick={() => learn('weiter')}>
                <IconPlay />
                Weiterlernen · {num(p.done)} von {num(p.total)}
              </button>
              <button class="btn btn-secondary btn-block" onClick={() => learn('alle')}>
                Neu beginnen
              </button>
            </>
          ) : (
            <button class="btn btn-accent btn-lg btn-block" onClick={() => learn('alle')}>
              <IconPlay />
              Lernen
            </button>
          )}
          {hard > 0 && hard < t.total && !session?.hard && (
            <button class="btn btn-secondary btn-block" onClick={() => learn('schwer')}>
              <IconRetry />
              Nur schwierige ({num(hard)})
            </button>
          )}
        </div>
      )}

      <div class="group section-gap">
        <label class="row" for="deck-flip">
          <span class="row-main">
            <span class="row-title">Rückseite zuerst</span>
            <span class="row-sub">{labels ? `${labels[1]} → ${labels[0]}` : 'Von der Antwort zur Frage'}</span>
          </span>
          <Switch id="deck-flip" label="Rückseite zuerst" checked={use?.flip ?? false} onChange={(flip) => setUse(id, { flip })} />
        </label>
        {run && (
          <button class="row" onClick={run.go}>
            <span class="row-main">
              <span class="row-title">Im Runner spielen</span>
              <span class="row-sub">Dieselben Inhalte als Tore</span>
            </span>
            <IconChevron />
          </button>
        )}
        {material && (
          <button class="row" onClick={() => go({ name: 'material', id: material.id })}>
            <span class="row-main">
              <span class="row-title">Fragen bearbeiten</span>
              <span class="row-sub">Karten entstehen aus den Fragen dieses Materials</span>
            </span>
            <IconChevron />
          </button>
        )}
        {(deck.kind === 'thema' || deck.kind === 'material') && t.total > 0 && (
          <button
            class="row"
            onClick={() => {
              const copy = createDeck(deck.name, deck.subject, deck.kind === 'thema' ? 'Kopie zum Bearbeiten' : material!.name);
              const { added } = addCards(
                copy.id,
                deck.cards.map((c) => ({ front: c.caption && !c.front.includes('?') ? `${c.caption}\n${c.front}` : c.front, back: c.back, note: c.note })),
              );
              toast(`${cardCount(added)} kopiert`);
              go({ name: 'deck', id: deckId('eigen', copy.id) });
            }}
          >
            <span class="row-main">
              <span class="row-title">Als eigenen Stapel kopieren</span>
              <span class="row-sub">Zum Ändern und Ergänzen, mit eigenem Lernstand</span>
            </span>
            <IconSwap class="row-symbol" />
          </button>
        )}
      </div>

      <div class="abschnitt-kopf">
        <h2 class="section-title">
          Karten <span class="count">{num(shown.length)}</span>
        </h2>
        {canEdit && (
          <button class="chip-btn" onClick={() => (setNote(null), setAdding(true))}>
            <IconPlus />
            Karte hinzufügen
          </button>
        )}
      </div>
      {t.total > 8 && (
        <div class="search">
          <IconSearch />
          <input
            class="field"
            type="search"
            placeholder="Suchen"
            aria-label="Karten durchsuchen"
            value={query}
            onInput={(e) => {
              setQuery((e.currentTarget as HTMLInputElement).value);
              setLimit(PAGE);
            }}
          />
        </div>
      )}
      {shown.length ? (
        <div class="group">
          {shown.slice(0, limit).map((c) => (
            <CardRow key={c.id} card={c} onClick={canEdit ? () => setEditing(c) : undefined} />
          ))}
        </div>
      ) : (
        <div class="empty">
          {t.total ? (
            <p>Keine Karte passt dazu.</p>
          ) : (
            <>
              <h3>Noch leer</h3>
              <p>{canEdit ? 'Leg die erste Karte an, oder erzeuge Karten aus einer Mindmap.' : 'Dieses Material hat noch keine Fragen, aus denen Karten werden könnten.'}</p>
            </>
          )}
        </div>
      )}
      {shown.length > limit && (
        <button class="btn btn-plain btn-block" onClick={() => setLimit((n) => n + PAGE)}>
          Weitere {num(Math.min(PAGE, shown.length - limit))} anzeigen
        </button>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Neue Karte">
        <CardForm submit="Hinzufügen" keep simple={!!list} labels={labels} note={note} onSave={add} />
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Karte bearbeiten">
        {editing && (
          <CardForm
            key={editing.id}
            submit="Sichern"
            simple={!!list}
            labels={labels}
            start={{ front: editing.front, back: editing.back, note: editing.note ?? '', image: editing.image ?? '' }}
            onSave={(d) => save(editing, d)}
            onDelete={() => remove(editing)}
          />
        )}
      </Sheet>
      {own && (
        <>
          <DeckSheet open={settings} onClose={() => setSettings(false)} start={{ name: own.name, subject: own.subject, topic: own.topic }} onSave={(d) => updateDeck(own.id, d)} />
          <button class="btn btn-danger btn-block section-gap" onClick={() => setRemoving(true)}>
            Stapel löschen
          </button>
          <Confirm
            open={removing}
            title={`„${own.name}“ löschen?`}
            text={own.cards.length ? `${cardCount(own.cards.length)} mit ihrem Lernstand gehen verloren.` : undefined}
            confirm="Löschen"
            danger
            onClose={() => setRemoving(false)}
            onConfirm={() => {
              const gone = deleteDeck(own.id);
              backTo({ name: 'cards' }, 'map');
              if (gone) toast('Stapel gelöscht', { label: 'Widerrufen', run: () => restoreDeck(gone) }, 6000);
            }}
          />
        </>
      )}
    </Screen>
  );
}

/** Dieselben Inhalte im Runner spielen – nur, wenn sie dort auch spielbar sind */
function runOf(deck: Deck): { go: () => void } | null {
  const start = (prepare: () => void) => ({
    go: () => {
      prepare();
      go({ name: 'play' });
    },
  });
  const choice = () => getState().profile.choice;
  if (deck.kind === 'liste') {
    const list = findList(deck.ref);
    return canPlay(list)
      ? start(() => {
          setActiveList(deck.ref);
          setChoice({ subject: 'vokabeln' });
        })
      : null;
  }
  if (deck.kind === 'material') return canPlayMaterial(findMaterial(deck.ref)) ? start(() => setChoice({ subject: deck.subject, materials: { ...choice().materials, [deck.subject]: deck.ref } })) : null;
  if (deck.kind === 'thema') return start(() => setChoice({ subject: deck.subject, materials: { ...choice().materials, [deck.subject]: undefined }, topics: { ...choice().topics, [deck.subject]: [deck.ref] } }));
  return null;
}

