// Eine Vokabelliste: ansehen, suchen, bearbeiten, löschen, hinzufügen (Foto, Bild, Tastatur).
import type { CSSProperties } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { softHyphens } from '../../game/view/silben';
import { contentOf, wordPractice } from '../../lernen/runde';
import { setPractice } from '../../modi/plan';
import { htmlLang, lang } from '../../vocab/languages';
import { parseVocabText } from '../../vocab/parse';
import { isMastered } from '../../vocab/srs';
import { addEntries, deleteEntries, deleteList, getState, restoreEntries, restoreList, setActiveList, setChoice, swapListSides, updateEntry, updateList, useStore } from '../../vocab/store';
import { fold } from '../../vocab/text';
import type { LangCode, VocabEntry, VocabList } from '../../vocab/types';
import { agoText, faded, fading } from '../../vocab/verblassen';
import { isCalm } from '../bewegung';
import { IconAgain, IconCamera, IconKeyboard, IconPhoto, IconPlay, IconSearch, IconSwap, IconTrash } from '../icons';
import { Confirm, Screen, Segmented, Sheet, num, plural, toast } from '../kit';
import { setPendingImage } from '../import-handoff';
import { canPlay } from '../quiz-provider';
import { go, wayBack } from '../router';
import { LanguageSelect } from './Lists';

const PAGE = 200;

export function ListDetail(props: { id: string }) {
  const list = useStore((s) => s.lists.find((l) => l.id === props.id) ?? null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<VocabEntry | null>(null);
  const [manual, setManual] = useState(false);
  const [settings, setSettings] = useState(false);

  const shown = useMemo(() => {
    if (!list) return [];
    const q = fold(query);
    return q ? list.entries.filter((e) => fold(e.term).includes(q) || fold(e.translation).includes(q)) : list.entries;
  }, [list, query]);

  if (!list) {
    return (
      <Screen title="Liste" {...wayBack({ name: 'lists' }, 'learn', { name: 'home' })}>
        <div class="empty">
          <h3>Liste nicht gefunden</h3>
          <p>Vielleicht wurde sie gelöscht.</p>
        </div>
      </Screen>
    );
  }

  const now = Date.now();
  const pale = faded(list.entries, now);
  const mastered = list.entries.filter(isMastered).length;
  const playable = canPlay(list);
  const src = lang(list.sourceLang), tgt = lang(list.targetLang);

  const choose = () => {
    setActiveList(list.id);
    setChoice({ subject: 'vokabeln' });
  };
  const refresh = () => {
    const questions = wordPractice(list, pale);
    // selten: gleiches Wort mehrfach eingetragen, dann bleiben keine zwei falschen Antworten übrig
    if (!questions.length) return toast('Für diese Wörter fehlen hier passende falsche Antworten. Ergänze ein paar Vokabeln.');
    choose();
    setPractice(contentOf(getState().profile.choice), questions, 'Verblasste Wörter');
    go({ name: 'play', what: { kind: 'practice' } });
  };

  const pickImage = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPendingImage(file);
    go({ name: 'import', id: list.id });
  };

  const remove = (entry: VocabEntry) => {
    deleteEntries(list.id, [entry.id]);
    setEditing(null);
    toast(`„${entry.term}“ gelöscht`, { label: 'Widerrufen', run: () => restoreEntries(list.id, [entry]) });
  };

  return (
    <Screen
      title={list.name}
      {...wayBack({ name: 'lists' }, 'learn', { name: 'home' })}
      right={
        <button class="nav-btn" onClick={() => setSettings(true)}>
          Bearbeiten
        </button>
      }
    >
      <p class="subtitle">
        {src.name} → {tgt.name} · {plural(list.entries.length, 'Vokabel', 'Vokabeln')}
        {mastered > 0 && ` · ${num(mastered)} sicher`}
      </p>

      <div class="add-grid" role="group" aria-label="Vokabeln hinzufügen">
        <label>
          <IconCamera />
          Foto aufnehmen
          <input type="file" accept="image/*" capture="environment" class="sr-only" onChange={pickImage} />
        </label>
        <label>
          <IconPhoto />
          Bild wählen
          <input type="file" accept="image/*" class="sr-only" onChange={pickImage} />
        </label>
        <button onClick={() => setManual(true)}>
          <IconKeyboard />
          Eintippen
        </button>
      </div>

      {list.entries.length > 0 && (
        <button
          class="btn btn-primary btn-block section-gap"
          disabled={!playable}
          onClick={() => {
            choose();
            go({ name: 'play' });
          }}
        >
          <IconPlay />
          Mit dieser Liste spielen
        </button>
      )}
      {list.entries.length > 0 && !playable && <p class="section-note">Zum Spielen sind mindestens drei Vokabeln mit verschiedenen Bedeutungen nötig.</p>}

      {list.entries.length > 0 ? (
        <>
          <h2 class="section-title">
            Vokabeln <span class="count">{num(list.entries.length)}</span>
          </h2>
          {pale.length > 0 && (
            <div class="pale-note">
              <p>
                {pale.length === 1 ? 'Ein Wort verblasst, weil du es' : `${num(pale.length)} Wörter verblassen, weil du sie`} lange nicht geübt hast.
              </p>
              {playable && (
                <button class="btn btn-secondary btn-sm" onClick={refresh}>
                  <IconAgain />
                  Auffrischen
                </button>
              )}
            </div>
          )}
          {list.entries.length > 8 && (
            <div class="search">
              <IconSearch />
              <input
                class="field"
                type="search"
                placeholder="Suchen"
                value={query}
                onInput={(e) => {
                  setQuery((e.currentTarget as HTMLInputElement).value);
                  setLimit(PAGE);
                }}
                aria-label="Vokabeln durchsuchen"
              />
            </div>
          )}
          {shown.length ? (
            <div class="group">
              {shown.slice(0, limit).map((e) => (
                <EntryRow key={e.id} e={e} list={list} now={now} onClick={() => setEditing(e)} />
              ))}
            </div>
          ) : (
            <p class="empty">Keine Treffer.</p>
          )}
          {shown.length > limit && (
            <button class="btn btn-plain btn-block" onClick={() => setLimit((n) => n + PAGE)}>
              Weitere {num(Math.min(PAGE, shown.length - limit))} anzeigen
            </button>
          )}
        </>
      ) : (
        <div class="empty">
          <h3>Noch leer</h3>
          <p>Fotografiere eine Vokabelseite oder tippe die ersten Wörter ein.</p>
        </div>
      )}

      <EntrySheet list={list} entry={editing} onClose={() => setEditing(null)} onDelete={remove} />
      <ManualSheet list={list} open={manual} onClose={() => setManual(false)} />
      <ListSettingsSheet list={list} open={settings} onClose={() => setSettings(false)} />
    </Screen>
  );
}

/** Wie verblichen jedes Wort zuletzt zu sehen war: Wer nach dem Üben zurückkommt, sieht es wieder frisch werden. */
const lastSeen = new Map<string, number>();

function useFade(id: string, fade: number): { shown: number; refreshed: boolean } {
  const [start] = useState(() => (isCalm() ? fade : Math.max(fade, lastSeen.get(id) ?? 0)));
  const [shown, setShown] = useState(start);
  useEffect(() => {
    lastSeen.set(id, fade);
    if (shown === fade) return;
    // erst wenn die Seite steht, sonst ist es vorbei, bevor man hinsieht
    const t = setTimeout(() => setShown(fade), 600);
    return () => clearTimeout(t);
  }, [id, fade]);
  return { shown, refreshed: start > shown };
}

function EntryRow({ e, list, now, onClick }: { e: VocabEntry; list: VocabList; now: number; onClick: () => void }) {
  const box = e.stats?.box ?? 0;
  const fade = fading(e.stats, now);
  const { shown, refreshed } = useFade(e.id, fade);
  return (
    <button class={`row entry-row${shown > 0 || refreshed ? ' pale' : ''}${refreshed ? ' refreshed' : ''}`} style={{ '--fade': shown.toFixed(3) } as CSSProperties} onClick={onClick}>
      <span class="row-main">
        <span class="row-title" lang={htmlLang(list.sourceLang)}>
          {softHyphens(e.term, list.sourceLang)}
        </span>
        <span class="row-sub" lang={htmlLang(list.targetLang)}>
          {softHyphens(e.translation, list.targetLang)}
        </span>
        {fade > 0 && <span class="sr-only">Verblasst, zuletzt geübt {agoText(e.stats!.lastSeen, now)}</span>}
      </span>
      <span class="box-dots" aria-label={e.stats ? `Lernstand ${box} von 5` : 'Noch nicht abgefragt'} title={e.stats ? `Lernstand ${box} von 5` : 'Noch nicht abgefragt'}>
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} class={box >= i ? 'on' : ''} />
        ))}
      </span>
    </button>
  );
}

function EntrySheet(props: { list: VocabList; entry: VocabEntry | null; onClose: () => void; onDelete: (e: VocabEntry) => void }) {
  // beim Schließen noch den letzten Eintrag zeigen (das Blatt gleitet animiert hinaus)
  const last = useRef<VocabEntry | null>(null);
  if (props.entry) last.current = props.entry;
  const entry = props.entry ?? last.current;
  return (
    <Sheet open={!!props.entry} onClose={props.onClose} title="Vokabel bearbeiten">
      {entry && <EntryForm key={entry.id} list={props.list} entry={entry} onClose={props.onClose} onDelete={props.onDelete} />}
    </Sheet>
  );
}

function EntryForm(props: { list: VocabList; entry: VocabEntry; onClose: () => void; onDelete: (e: VocabEntry) => void }) {
  const { list, entry } = props;
  const [term, setTerm] = useState(entry.term);
  const [translation, setTranslation] = useState(entry.translation);
  const save = (e: Event) => {
    e.preventDefault();
    if (!term.trim() || !translation.trim()) return;
    if (term !== entry.term || translation !== entry.translation) updateEntry(list.id, entry.id, { term, translation });
    props.onClose();
  };
  const st = entry.stats;
  return (
    <form onSubmit={save}>
      <label class="label" for="ed-term">
        {lang(list.sourceLang).name}
      </label>
      <input id="ed-term" class="field" value={term} maxLength={160} onInput={(e) => setTerm((e.currentTarget as HTMLInputElement).value)} autoComplete="off" autoCapitalize="off" />
      <label class="label" for="ed-tr">
        {lang(list.targetLang).name}
      </label>
      <input id="ed-tr" class="field" value={translation} maxLength={160} onInput={(e) => setTranslation((e.currentTarget as HTMLInputElement).value)} autoComplete="off" />
      {st && st.seen > 0 && (
        <p class="section-note">
          {num(st.seen)}-mal gefragt · {num(st.correct)} richtig · {num(st.wrong)} falsch
          {st.lastSeen > 0 && ` · zuletzt ${agoText(st.lastSeen, Date.now())}`}
        </p>
      )}
      <button class="btn btn-primary btn-block section-gap" type="submit" disabled={!term.trim() || !translation.trim()}>
        Sichern
      </button>
      <button class="btn btn-danger btn-block" type="button" onClick={() => props.onDelete(entry)}>
        <IconTrash />
        Löschen
      </button>
    </form>
  );
}

const EXAMPLE = 'apple – Apfel\nknowledge – Wissen\nto run – laufen, rennen';

function ManualSheet(props: { list: VocabList; open: boolean; onClose: () => void }) {
  const { list } = props;
  const [mode, setMode] = useState<'one' | 'many'>('one');
  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState('');
  const [text, setText] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const termRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => parseVocabText(text), [text]);
  const good = parsed.filter((p) => p.ok);

  const addOne = (e: Event) => {
    e.preventDefault();
    if (!term.trim() || !translation.trim()) return;
    const n = addEntries(list.id, [{ term, translation }]);
    setAdded(n ? `„${term.trim()}“ hinzugefügt` : `„${term.trim()}“ steht schon in der Liste`);
    setTerm('');
    setTranslation('');
    termRef.current?.focus();
  };
  const addMany = () => {
    const n = addEntries(list.id, good);
    const skipped = good.length - n;
    toast(`${plural(n, 'Vokabel', 'Vokabeln')} hinzugefügt${skipped ? ` · ${num(skipped)} doppelt` : ''}`);
    setText('');
    props.onClose();
  };
  const close = () => {
    setAdded(null);
    props.onClose();
  };

  return (
    <Sheet open={props.open} onClose={close} title="Vokabeln eintippen">
      <Segmented
        label="Eingabeart"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setAdded(null);
        }}
        options={[
          { value: 'one', label: 'Einzeln' },
          { value: 'many', label: 'Mehrere auf einmal' },
        ]}
      />
      {mode === 'one' ? (
        <form onSubmit={addOne}>
          <label class="label" for="mn-term">
            {lang(list.sourceLang).name}
          </label>
          <input
            id="mn-term"
            ref={termRef}
            class="field"
            data-autofocus
            value={term}
            maxLength={160}
            placeholder="z. B. knowledge"
            enterKeyHint="next"
            onInput={(e) => setTerm((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                (document.getElementById('mn-tr') as HTMLInputElement | null)?.focus();
              }
            }}
            autoComplete="off"
            autoCapitalize="off"
          />
          <label class="label" for="mn-tr">
            {lang(list.targetLang).name}
          </label>
          <input
            id="mn-tr"
            class="field"
            value={translation}
            maxLength={160}
            placeholder="z. B. Wissen"
            enterKeyHint="done"
            onInput={(e) => setTranslation((e.currentTarget as HTMLInputElement).value)}
            autoComplete="off"
          />
          <p class="section-note" aria-live="polite">
            {added ?? 'Mehrere Bedeutungen mit Komma trennen.'}
          </p>
          <div class="btn-row section-gap">
            <button class="btn btn-secondary" type="button" onClick={close}>
              Fertig
            </button>
            <button class="btn btn-primary" type="submit" disabled={!term.trim() || !translation.trim()}>
              Hinzufügen
            </button>
          </div>
        </form>
      ) : (
        <div>
          <label class="label" for="mn-text">
            Eine Vokabel pro Zeile
          </label>
          <textarea
            id="mn-text"
            class="field"
            value={text}
            placeholder={EXAMPLE}
            onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)}
            autoComplete="off"
            autoCapitalize="off"
            spellcheck={false}
          />
          <p class="section-note">Trennen mit Bindestrich, Gleichheitszeichen, Doppelpunkt, Tabulator oder Semikolon. Auch aus Tabellen einfügbar.</p>
          {parsed.length > 0 && (
            <ul class="preview-list" aria-label="Vorschau">
              {parsed.slice(0, 100).map((p, i) => (
                <li key={i} class={p.ok ? '' : 'bad'}>
                  {p.ok ? (
                    <>
                      <b lang={htmlLang(list.sourceLang)}>{softHyphens(p.term, list.sourceLang)}</b>
                      <span class="arrow">→</span>
                      <span lang={htmlLang(list.targetLang)}>{softHyphens(p.translation, list.targetLang)}</span>
                    </>
                  ) : (
                    <span>„{p.term}“ – ohne Übersetzung, wird übersprungen</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <button class="btn btn-primary btn-block section-gap" disabled={!good.length} onClick={addMany}>
            {good.length ? `${plural(good.length, 'Vokabel', 'Vokabeln')} hinzufügen` : 'Hinzufügen'}
          </button>
        </div>
      )}
    </Sheet>
  );
}

function ListSettingsSheet(props: { list: VocabList; open: boolean; onClose: () => void }) {
  const { list } = props;
  const [name, setName] = useState(list.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSwap, setConfirmSwap] = useState(false);
  useEffect(() => {
    if (props.open) setName(list.name);
  }, [props.open]);
  const saveName = () => {
    if (name.trim() && name.trim() !== list.name) updateList(list.id, { name });
  };

  const setLang = (key: 'sourceLang' | 'targetLang') => (v: LangCode) => updateList(list.id, { [key]: v });
  const close = () => {
    saveName();
    props.onClose();
  };

  return (
    <>
      <Sheet open={props.open && !confirmDelete && !confirmSwap} onClose={close} title="Liste bearbeiten">
        <label class="label" for="ls-name">
          Name
        </label>
        <input id="ls-name" class="field" value={name} maxLength={60} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} onBlur={saveName} />
        <div class="two-col">
          <div>
            <label class="label" for="ls-src">
              Fremdsprache
            </label>
            <LanguageSelect id="ls-src" value={list.sourceLang} onChange={setLang('sourceLang')} />
          </div>
          <div>
            <label class="label" for="ls-tgt">
              Übersetzung
            </label>
            <LanguageSelect id="ls-tgt" value={list.targetLang} onChange={setLang('targetLang')} />
          </div>
        </div>
        <div class="group section-gap">
          <button class="row" onClick={() => setConfirmSwap(true)} disabled={!list.entries.length}>
            <span class="row-icon" style="background: var(--blue)">
              <IconSwap />
            </span>
            <span class="row-main">
              <span class="row-title">Seiten tauschen</span>
              <span class="row-sub">Wort und Übersetzung vertauschen</span>
            </span>
          </button>
          <button class="row" onClick={() => setConfirmDelete(true)}>
            <span class="row-icon" style="background: var(--red)">
              <IconTrash />
            </span>
            <span class="row-main">
              <span class="row-title danger-text">Liste löschen</span>
            </span>
          </button>
        </div>
        <button class="btn btn-primary btn-block section-gap" onClick={close}>
          Fertig
        </button>
      </Sheet>
      <Confirm
        open={confirmSwap}
        title="Seiten tauschen?"
        text={`Aus „${list.entries[0]?.term ?? 'Wort'} – ${list.entries[0]?.translation ?? 'Übersetzung'}“ wird „${list.entries[0]?.translation ?? 'Übersetzung'} – ${list.entries[0]?.term ?? 'Wort'}“. Der Lernstand der Wörter beginnt dabei neu.`}
        confirm="Tauschen"
        onConfirm={() => {
          swapListSides(list.id);
          toast('Seiten getauscht');
        }}
        onClose={() => setConfirmSwap(false)}
      />
      <Confirm
        open={confirmDelete}
        title="Liste löschen?"
        text={`„${list.name}“ mit ${plural(list.entries.length, 'Vokabel', 'Vokabeln')} wird mit ihrem Lernstand von diesem Gerät gelöscht.`}
        confirm="Löschen"
        danger
        onConfirm={() => {
          const gone = deleteList(list.id);
          props.onClose();
          go({ name: 'lists' }, true);
          if (gone) toast(`„${gone.list.name}“ gelöscht`, { label: 'Widerrufen', run: () => restoreList(gone) });
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
