// Lernkarten: alle Stapel auf einen Blick – eigene, aus Vokabellisten, aus eigenem Material und aus eingebauten Themen.
import { useMemo, useState } from 'preact/hooks';
import { arrange, cardBook, createDeck, deckId, fitSession, isHard, progressOfSession, tally, type Deck, type Sorting } from '../../karten/karten';
import { SUBJECTS, subject } from '../../lernen/faecher';
import type { SubjectId } from '../../lernen/typen';
import { fold } from '../../vocab/text';
import { useStore } from '../../vocab/store';
import { IconPlus, IconSearch } from '../icons';
import { Screen, Segmented, Sheet, num } from '../kit';
import { useDecks } from '../karten/daten';
import { DeckTile, StatusBar, cardCount } from '../karten/Teile';
import { backTo, go } from '../router';
import { SubjectTile } from '../symbole';

export function Cards() {
  const { decks, topics, retry } = useDecks();
  const use = cardBook.use((b) => b.use);
  const [by, setBy] = useState<Sorting>('zuletzt');
  const [only, setOnly] = useState<SubjectId | null>(null);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const subjects = SUBJECTS.filter((s) => decks.some((d) => d.subject === s.id));
  const shown = useMemo(() => {
    const q = fold(query);
    return decks.filter((d) => (!only || d.subject === only) && (!q || fold(`${d.name} ${d.topic ?? ''}`).includes(q)));
  }, [decks, only, query]);
  const groups = arrange(shown, use, by);
  // Angefangenes oder zuletzt Gelerntes nach oben: ein Tipper bis zur nächsten Karte
  const next = [...decks].filter((d) => use[d.id] && d.cards.length).sort((a, b) => Number(!!use[b.id].session) - Number(!!use[a.id].session) || use[b.id].at - use[a.id].at)[0];
  const hard = decks.reduce((n, d) => n + d.cards.filter(isHard).length, 0);

  return (
    <Screen
      title="Lernkarten"
      back={() => backTo({ name: 'learn' }, { name: 'home' })}
      backLabel="Zurück"
      right={
        <button class="nav-btn" onClick={() => setAdding(true)} aria-label="Neuer Stapel">
          <IconPlus />
          <span>Neu</span>
        </button>
      }
      class="tone-karten"
    >
      <p class="subtitle">Umdrehen, ehrlich einschätzen, weiter. {hard ? `${cardCount(hard)} ${hard === 1 ? 'braucht' : 'brauchen'} gerade Übung.` : 'Deine Listen und Themen liegen schon bereit.'}</p>

      {next && <Resume deck={next} />}

      <Segmented
        label="Stapel ordnen"
        value={by}
        onChange={setBy}
        options={[
          { value: 'zuletzt', label: 'Zuletzt' },
          { value: 'fach', label: 'Nach Fach' },
          { value: 'quelle', label: 'Nach Quelle' },
        ]}
      />
      {(subjects.length > 1 || decks.length > 8) && (
        <div class="filters karten-filter" role="group" aria-label="Fach">
          <button class="filter" aria-pressed={only === null ? 'true' : 'false'} onClick={() => setOnly(null)}>
            Alle
          </button>
          {subjects.map((s) => (
            <button key={s.id} class="filter" aria-pressed={only === s.id ? 'true' : 'false'} onClick={() => setOnly(only === s.id ? null : s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      {decks.length > 12 && (
        <div class="search">
          <IconSearch />
          <input class="field" type="search" placeholder="Stapel suchen" aria-label="Stapel suchen" value={query} onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)} />
        </div>
      )}

      {groups.map((g) => (
        <section key={g.title}>
          <h2 class="section-title">{g.title}</h2>
          <div class="stapel-raster">
            {g.decks.map((d) => (
              <DeckTile key={d.id} deck={d} use={use[d.id]} onClick={() => go({ name: 'deck', id: d.id })} />
            ))}
          </div>
        </section>
      ))}
      {!groups.length && (
        <div class="empty">
          <h3>Kein Stapel gefunden</h3>
          <p>Mit anderen Worten suchen oder einen neuen Stapel anlegen.</p>
        </div>
      )}
      {topics === 'laden' && (
        <p class="section-note" role="status">
          Eingebaute Themen werden geholt …
        </p>
      )}
      {topics === 'fehler' && (
        <div class="notice section-gap" role="status">
          <span>
            <b>Die eingebauten Themen ließen sich nicht laden.</b> Deine eigenen Stapel sind da.
          </span>
          <button class="btn btn-secondary btn-sm" onClick={retry}>
            Noch einmal
          </button>
        </div>
      )}

      <DeckSheet open={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}

function Resume({ deck }: { deck: Deck }) {
  const use = cardBook.use((b) => b.use[deck.id]);
  const session = fitSession(use?.session ?? null, deck.cards);
  const p = session && progressOfSession(session);
  return (
    <button class="weiter-karte" style={`--tile:${subject(deck.subject).color}`} onClick={() => go({ name: 'study', id: deck.id })}>
      <SubjectTile id={deck.subject} size={48} />
      <span class="row-main">
        <small>{p ? 'Weiterlernen' : 'Noch einmal lernen'}</small>
        <b>{deck.name}</b>
        {p ? <StatusBar t={{ ...p.marks, total: p.total }} label={`${p.done} von ${p.total} Karten geschafft`} /> : <StatusBar t={tally(deck.cards)} />}
        <small>{p ? `${num(p.done)} von ${num(p.total)} Karten` : cardCount(deck.cards.length)}</small>
      </span>
    </button>
  );
}

/** Neuer Stapel oder Angaben eines eigenen Stapels ändern */
export function DeckSheet({ open, onClose, start, onSave }: { open: boolean; onClose: () => void; start?: { name: string; subject: SubjectId; topic: string }; onSave?: (d: { name: string; subject: SubjectId; topic: string }) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={start ? 'Stapel bearbeiten' : 'Neuer Stapel'}>
      <DeckForm
        start={start}
        onSave={(d) => {
          if (onSave) onSave(d);
          else go({ name: 'deck', id: deckId('eigen', createDeck(d.name, d.subject, d.topic).id) });
          onClose();
        }}
      />
    </Sheet>
  );
}

/** Name, Fach und Thema – für Stapel und Mindmaps */
export function DeckForm({ start, onSave }: { start?: { name: string; subject: SubjectId; topic: string }; onSave: (d: { name: string; subject: SubjectId; topic: string }) => void }) {
  const chosen = useStore((s) => s.profile.choice.subject);
  const [name, setName] = useState(start?.name ?? '');
  const [sub, setSub] = useState<SubjectId>(start?.subject ?? chosen);
  const [topic, setTopic] = useState(start?.topic ?? '');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave({ name, subject: sub, topic });
      }}
    >
      <label class="label" for="df-name">
        Name
      </label>
      <input id="df-name" class="field" data-autofocus maxLength={60} value={name} placeholder="z. B. Weimarer Republik" autoComplete="off" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      <label class="label" for="df-subject">
        Fach
      </label>
      <select id="df-subject" class="field select" value={sub} onChange={(e) => setSub((e.currentTarget as HTMLSelectElement).value as SubjectId)}>
        {SUBJECTS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <label class="label" for="df-topic">
        Thema (freiwillig)
      </label>
      <input id="df-topic" class="field" maxLength={60} value={topic} autoComplete="off" onInput={(e) => setTopic((e.currentTarget as HTMLInputElement).value)} />
      <button class="btn btn-primary btn-block section-gap" type="submit" disabled={!name.trim()}>
        {start ? 'Sichern' : 'Anlegen'}
      </button>
    </form>
  );
}
