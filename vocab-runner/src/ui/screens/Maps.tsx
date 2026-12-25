// Mindmaps: Übersicht und „Neue Mindmap“ (Quelle wählen → Text prüfen → Vorschau → öffnen).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { deckId, parseDeckId } from '../../karten/karten';
import { SUBJECTS, subject } from '../../lernen/faecher';
import type { Page } from '../../lernen/material';
import type { SubjectId } from '../../lernen/typen';
import { fromList, fromPages, fromTasks, type Detail, type Draft } from '../../mindmap/erzeugen';
import { guessSubject } from '../../mindmap/fach';
import { blankMap, mapBook, saveMap, type MindMap, type Origin } from '../../mindmap/mindmap';
import { noteMap, useStore } from '../../vocab/store';
import { IconChevron, IconFile, IconInfo, IconMap, IconPlus, IconText, IconUpload } from '../icons';
import { Screen, Segmented, Sheet, num, plural } from '../kit';
import { useDecks } from '../karten/daten';
import { MiniMap } from '../mindmap/Flaeche';
import { MAX_PAGES, readFiles, type Step } from '../mindmap/lesen';
import { back, backTo, go } from '../router';
import { SubjectTile } from '../symbole';

const when = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

export function Maps() {
  const maps = mapBook.use((b) => b.maps);
  const [only, setOnly] = useState<SubjectId | null>(null);
  const subjects = SUBJECTS.filter((s) => maps.some((m) => m.subject === s.id));
  const shown = [...maps].filter((m) => !only || m.subject === only).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <Screen
      title="Mindmaps"
      back={() => backTo({ name: 'learn' }, { name: 'home' })}
      backLabel="Zurück"
      right={
        maps.length > 0 && (
          <button class="nav-btn" onClick={() => go({ name: 'maps', new: true })} aria-label="Neue Mindmap">
            <IconPlus />
            <span>Neu</span>
          </button>
        )
      }
      class="tone-mindmap"
    >
      {maps.length === 0 ? (
        <div class="mm-leer">
          <MiniMap map={SKETCH} titles />
          <h2>Aus Text wird Überblick</h2>
          <p>Überschriften werden zu Ästen, Begriffe zu Knoten. Danach verschiebst, ergänzt und färbst du alles, wie du willst.</p>
          <button class="btn btn-primary btn-lg" onClick={() => go({ name: 'maps', new: true })}>
            <IconPlus />
            Neue Mindmap
          </button>
        </div>
      ) : (
        <>
          {subjects.length > 1 && (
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
          <div class="mm-raster">
            {shown.map((m) => (
              <MapTile key={m.id} m={m} />
            ))}
          </div>
        </>
      )}
    </Screen>
  );
}

function MapTile({ m }: { m: MindMap }) {
  return (
    <button class="mm-kachel" onClick={() => go({ name: 'map', id: m.id })}>
      <span class="mm-kachel-bild">
        <MiniMap map={m} />
      </span>
      <span class="mm-kachel-text">
        <b>{m.name}</b>
        <small>
          {subject(m.subject).name}
          {m.topic ? ` · ${m.topic}` : ''} · {plural(m.nodes.length - 1, 'Knoten', 'Knoten')} · {when(m.updatedAt)}
        </small>
      </span>
    </button>
  );
}

/** Beispiel für die leere Übersicht */
const SKETCH: Pick<MindMap, 'nodes' | 'lines'> = {
  lines: 'bogen',
  nodes: [
    { id: 'r', parent: null, text: 'Wasserkreislauf' },
    { id: 'a', parent: 'r', text: 'Verdunstung', side: 1, color: 0 },
    { id: 'b', parent: 'r', text: 'Kondensation', side: 1, color: 1 },
    { id: 'c', parent: 'r', text: 'Niederschlag', side: -1, color: 4 },
    { id: 'd', parent: 'r', text: 'Abfluss', side: -1, color: 6 },
    ...['a', 'a', 'b', 'c', 'c', 'c', 'd', 'd'].map((parent, i) => ({ id: `k${i}`, parent, text: ['Meere und Seen', 'Pflanzen', 'Wolken', 'Regen', 'Schnee', 'Hagel', 'Flüsse', 'Grundwasser'][i] })),
  ],
};

// ---------------------------------------------------------------- Neue Mindmap

type Source =
  | { kind: 'pages'; name?: string; pages: Page[]; origin: Origin }
  | { kind: 'deck'; id: string };

export function NewMap({ from }: { from?: string }) {
  const { decks, topics, retry } = useDecks();
  const materials = useStore((s) => s.materials);
  const lists = useStore((s) => s.lists);
  const [source, setSource] = useState<Source | null>(null);
  const [text, setText] = useState<{ value: string; pages: Page[]; problems: string[]; scanned: boolean } | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [blank, setBlank] = useState(false);
  const [drop, setDrop] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const guess = useMemo(() => (source?.kind === 'pages' ? guessSubject(source.pages.map((p) => p.text).join('\n'), decks) : null), [source, topics]);
  const chosen: Source | null = source ?? (from ? { kind: 'deck', id: from } : null);
  const leave = () => {
    if (from) return back(from.startsWith('material') ? { name: 'material', id: parseDeckId(from)?.ref ?? '' } : { name: 'maps' });
    if (source) return setSource(null);
    if (text) return setText(null);
    back({ name: 'maps' });
  };

  const read = async (files: File[]) => {
    if (!files.length) return;
    const ctl = (abort.current = new AbortController());
    setStep({ text: 'Dateien werden geöffnet …', pct: null });
    const { pages, problems } = await readFiles(files, ctl.signal, setStep);
    if (ctl.signal.aborted) return;
    setStep(null);
    setText({ value: pages.map((p) => p.text.trim()).join('\n\n'), pages, problems, scanned: pages.some((p) => p.source === 'foto' || p.source === 'scan') });
  };

  if (chosen) {
    // Quelle auflösen: Material bringt Seiten mit, Listen und Themen ihre Einträge
    const at = chosen.kind === 'deck' ? parseDeckId(chosen.id) : null;
    const material = at?.kind === 'material' ? materials.find((m) => m.id === at.ref) : undefined;
    const list = at?.kind === 'liste' ? lists.find((l) => l.id === at.ref) : undefined;
    const deck = at?.kind === 'thema' ? decks.find((d) => d.kind === 'thema' && d.ref === at.ref) : undefined;
    let make: ((d: Detail) => Draft) | null = null;
    let origin: Origin = { kind: 'text', name: 'Eingefügter Text' };
    let sub: SubjectId | undefined;
    let topic = '';
    if (chosen.kind === 'pages') {
      make = (d) => fromPages(chosen.pages, d, chosen.name);
      origin = chosen.origin;
      sub = guess ?? undefined;
    } else if (material) {
      make = (d) => fromPages(material.pages, d, material.name);
      origin = { kind: 'material', ref: material.id, name: material.name };
      sub = material.subject;
    } else if (list) {
      make = (d) => fromList(list, d);
      origin = { kind: 'liste', ref: list.id, name: list.name };
      sub = 'vokabeln';
    } else if (deck) {
      make = (d) => fromTasks(deck.name, deck.cards.map((c) => ({ caption: c.caption ?? '', prompt: c.front, answer: c.back, ...(c.note ? { explain: c.note } : {}) })), d);
      origin = { kind: 'thema', ref: deck.ref, name: deck.name };
      sub = deck.subject;
      topic = deck.name;
    }
    return (
      <Screen title="Neue Mindmap" back={leave} backLabel={from ? 'Zurück' : 'Quelle'} class="tone-mindmap has-bar">
        {make ? (
          <Preview key={at ? `${at.kind}:${at.ref}` : 'text'} make={make} origin={origin} subject={sub} topic={topic} />
        ) : at?.kind === 'thema' && topics === 'laden' ? (
          <p class="section-note" role="status">
            Das Thema wird geholt …
          </p>
        ) : (
          <div class="empty">
            <h3>{at?.kind === 'thema' && topics === 'fehler' ? 'Das Thema ließ sich nicht laden' : 'Diese Quelle gibt es nicht mehr'}</h3>
            <button class="btn btn-secondary" onClick={() => (topics === 'fehler' ? retry() : go({ name: 'maps', new: true }, true))}>
              {topics === 'fehler' ? 'Noch einmal versuchen' : 'Andere Quelle wählen'}
            </button>
          </div>
        )}
      </Screen>
    );
  }

  if (step)
    return (
      <Screen title="Neue Mindmap" back={() => (abort.current?.abort(), setStep(null))} backLabel="Quelle" class="tone-mindmap">
        <div class="mm-lesen" role="status">
          <IconFile />
          <p>{step.text}</p>
          <span class={`progress${step.pct === null ? ' indeterminate' : ''}`}>
            <i style={`width:${Math.round((step.pct ?? 0) * 100)}%`} />
          </span>
          <button class="btn btn-secondary" onClick={() => (abort.current?.abort(), setStep(null))}>
            Abbrechen
          </button>
        </div>
      </Screen>
    );

  if (text) {
    const enough = text.value.trim().length >= 40;
    return (
      <Screen title={text.pages.length ? 'Text prüfen' : 'Text einfügen'} back={leave} backLabel="Quelle" class="tone-mindmap has-bar">
        <p class="subtitle">{text.scanned ? 'Die Texterkennung liest nicht immer alles richtig. Fehler verbesserst du am besten gleich hier.' : 'Mit Überschriften in eigenen Zeilen entstehen die besten Äste.'}</p>
        {text.problems.map((p) => (
          <p class="notice notice-error" key={p} role="alert">
            <IconInfo />
            <span>{p}</span>
          </p>
        ))}
        <textarea class="field mm-text" aria-label="Lerntext" autoFocus={!text.pages.length} value={text.value} placeholder="Lernzettel, Buchtext oder Notizen …" onInput={(e) => setText({ ...text, value: (e.currentTarget as HTMLTextAreaElement).value })} />
        <div class="start-bar">
          <button
            class="btn btn-primary btn-lg btn-block"
            disabled={!enough}
            onClick={() => {
              const same = text.pages.length > 0 && text.value === text.pages.map((p) => p.text.trim()).join('\n\n');
              const name = text.pages[0]?.name.replace(/ · S\. \d+$/, '');
              setSource({ kind: 'pages', pages: same ? text.pages : [{ id: 'text', name: name ?? 'Text', text: text.value, source: 'text' }], origin: { kind: 'text', name: name ?? 'Eingefügter Text' } });
            }}
          >
            {enough || !text.value.trim() ? 'Mindmap erstellen' : 'Noch etwas mehr Text'}
          </button>
        </div>
      </Screen>
    );
  }

  const own = materials.filter((m) => m.pages.some((p) => p.text.trim().length > 40));
  const themes = decks.filter((d) => d.kind === 'thema');
  return (
    <Screen title="Neue Mindmap" back={leave} backLabel="Mindmaps" class="tone-mindmap">
      <div
        class={`upload${drop ? ' over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrop(true);
        }}
        onDragLeave={() => setDrop(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrop(false);
          void read([...(e.dataTransfer?.files ?? [])]);
        }}
      >
        <p class="subtitle">Woraus soll sie entstehen? Alles wird auf deinem Gerät gelesen und bleibt dort.</p>
        <div class="add-grid upload-grid">
          <button onClick={() => setText({ value: '', pages: [], problems: [], scanned: false })}>
            <IconText />
            Text einfügen
          </button>
          <label>
            <IconUpload />
            PDF oder Foto
            <input
              type="file"
              accept="image/*,application/pdf,.pdf,text/plain,.md"
              multiple
              class="sr-only"
              onChange={(e) => {
                const input = e.currentTarget as HTMLInputElement;
                const files = [...(input.files ?? [])];
                input.value = '';
                void read(files);
              }}
            />
          </label>
          <button onClick={() => setBlank(true)}>
            <IconMap />
            Leer beginnen
          </button>
        </div>
        <p class="section-note">Aus einer PDF-Datei werden höchstens {MAX_PAGES} Seiten gelesen.</p>
      </div>

      {own.length > 0 && (
        <>
          <h2 class="section-title">Dein Lernmaterial</h2>
          <div class="group">
            {own.map((m) => (
              <SourceRow key={m.id} subject={m.subject} title={m.name} sub={plural(m.pages.length, 'Seite', 'Seiten')} onClick={() => setSource({ kind: 'deck', id: deckId('material', m.id) })} />
            ))}
          </div>
        </>
      )}
      {lists.some((l) => l.entries.length > 0) && (
        <>
          <h2 class="section-title">Vokabellisten</h2>
          <div class="group">
            {lists
              .filter((l) => l.entries.length)
              .map((l) => (
                <SourceRow key={l.id} subject="vokabeln" title={l.name} sub={plural(l.entries.length, 'Vokabel', 'Vokabeln')} onClick={() => setSource({ kind: 'deck', id: deckId('liste', l.id) })} />
              ))}
          </div>
        </>
      )}
      <h2 class="section-title">Eingebaute Themen</h2>
      {SUBJECTS.filter((s) => themes.some((d) => d.subject === s.id)).map((s) => (
        <details class="group mm-themen" key={s.id}>
          <summary class="row">
            <SubjectTile id={s.id} size={34} />
            <span class="row-main">
              <span class="row-title">{s.name}</span>
            </span>
            <span class="row-value">{themes.filter((d) => d.subject === s.id).length}</span>
            <IconChevron />
          </summary>
          {themes
            .filter((d) => d.subject === s.id)
            .map((d) => (
              <button class="row" key={d.id} onClick={() => setSource({ kind: 'deck', id: d.id })}>
                <span class="row-main">
                  <span class="row-title">{d.name}</span>
                </span>
                <IconChevron />
              </button>
            ))}
        </details>
      ))}
      {topics === 'laden' && (
        <p class="section-note" role="status">
          Eingebaute Themen werden geholt …
        </p>
      )}
      {topics === 'fehler' && (
        <div class="notice" role="status">
          <span>
            <b>Die eingebauten Themen ließen sich nicht laden.</b>
          </span>
          <button class="btn btn-secondary btn-sm" onClick={retry}>
            Noch einmal
          </button>
        </div>
      )}
      <Sheet open={blank} onClose={() => setBlank(false)} title="Hauptbegriff">
        <Blank />
      </Sheet>
    </Screen>
  );
}

function SourceRow(props: { subject: SubjectId; title: string; sub: string; onClick: () => void }) {
  return (
    <button class="row" onClick={props.onClick}>
      <SubjectTile id={props.subject} size={34} />
      <span class="row-main">
        <span class="row-title">{props.title}</span>
        <span class="row-sub">{props.sub}</span>
      </span>
      <IconChevron />
    </button>
  );
}

function Blank() {
  const chosen = useStore((s) => s.profile.choice.subject);
  const [name, setName] = useState('');
  const [sub, setSub] = useState<SubjectId>(chosen);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) go({ name: 'map', id: saveMap(blankMap(name, sub)).id }, true);
      }}
    >
      <label class="label" for="mm-name">
        Was steht in der Mitte?
      </label>
      <input id="mm-name" class="field" data-autofocus maxLength={60} value={name} placeholder="z. B. Französische Revolution" autoComplete="off" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      <SubjectSelect value={sub} onChange={setSub} />
      <button class="btn btn-primary btn-block section-gap" type="submit" disabled={!name.trim()}>
        Mindmap öffnen
      </button>
    </form>
  );
}

function SubjectSelect({ value, onChange }: { value: SubjectId; onChange: (s: SubjectId) => void }) {
  return (
    <>
      <label class="label" for="mm-fach">
        Fach
      </label>
      <select id="mm-fach" class="field select" value={value} onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value as SubjectId)}>
        {SUBJECTS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </>
  );
}

function Preview({ make, origin, subject: given, topic }: { make: (d: Detail) => Draft; origin: Origin; subject?: SubjectId; topic: string }) {
  const chosen = useStore((s) => s.profile.choice.subject);
  const [detail, setDetail] = useState<Detail>('ausfuehrlich');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [picked, setSub] = useState<SubjectId | null>(null);
  const sub = picked ?? given ?? chosen;
  // Lange Texte brauchen einen Moment: erst die Seite zeigen, dann rechnen
  useEffect(() => {
    setFailed(false);
    const id = setTimeout(() => {
      try {
        setDraft(make(detail));
      } catch (err) {
        console.error(err);
        setFailed(true);
      }
    }, 20);
    return () => clearTimeout(id);
  }, [detail]);
  const map = useMemo(() => (draft ? { nodes: draft.nodes, lines: 'bogen' as const } : null), [draft]);

  if (failed || (draft && draft.nodes.length < 3))
    return (
      <div class="empty">
        <h3>Daraus wird keine Mindmap</h3>
        <p>In diesem Text finden meine Regeln keine Begriffe mit Erklärungen, Überschriften oder Aufzählungen. Ganze Sätze oder ein gegliederter Lernzettel helfen – oder du beginnst mit einer leeren Mindmap.</p>
        <button class="btn btn-secondary" onClick={() => go({ name: 'map', id: saveMap({ ...blankMap(draft?.title ?? 'Neue Mindmap', sub), origin }).id }, true)}>
          Leer beginnen
        </button>
      </div>
    );
  if (!draft || !map)
    return (
      <p class="section-note" role="status">
        Der Text wird ausgewertet …
      </p>
    );
  const { report: r } = draft;
  const open = () => {
    const title = (name ?? draft.title).trim() || draft.title;
    const now = blankMap(title, sub, topic);
    const m = saveMap({ ...now, nodes: draft.nodes.map((n) => (n.parent === null ? { ...n, text: title } : n)), origin, counted: true });
    noteMap();
    go({ name: 'map', id: m.id }, true);
  };
  return (
    <>
      <div class="mm-vorschau">
        <MiniMap map={map} titles />
      </div>
      <Segmented
        label="Umfang"
        value={detail}
        onChange={setDetail}
        options={[
          { value: 'kompakt', label: 'Kompakt' },
          { value: 'ausfuehrlich', label: 'Ausführlich' },
        ]}
      />
      <p class="mm-bericht">
        <b>
          {plural(r.branches, 'Ast', 'Äste')}, {plural(r.nodes - r.branches, 'Unterpunkt', 'Unterpunkte')}
        </b>
        {r.left > 0 && <>. {origin.kind === 'liste' || origin.kind === 'thema' ? `${num(r.left)} weitere Einträge bleiben draußen` : `${plural(r.left, 'Einzelheit bleibt', 'Einzelheiten bleiben')} draußen`}</>}
        {r.unread > 0 && <>. {plural(r.unread, 'Stelle ließ', 'Stellen ließen')} sich nicht auswerten</>}.
      </p>
      {(r.unsure > 0 || r.grouped) && (
        <p class="notice">
          <IconInfo />
          <span>
            {r.grouped ? 'Der Text hat keine Überschriften. Die Äste sind deshalb häufige Begriffe und nur ein Vorschlag. ' : ''}
            {r.unsure > 0 && `${r.unsure === 1 ? 'Ein Knoten trägt' : `${num(r.unsure)} Knoten tragen`} ein Fragezeichen: Dort waren sich die Regeln nicht sicher.`}
          </span>
        </p>
      )}
      <p class="section-note">Die Mindmap entsteht nach festen Regeln, ohne KI. Jeder Knoten stammt aus {origin.kind === 'text' ? 'deinem Text' : `„${origin.name}“`}, dazuerfunden wird nichts.</p>
      <label class="label" for="mm-titel">
        Name
      </label>
      <input id="mm-titel" class="field" maxLength={60} value={name ?? draft.title.slice(0, 60)} autoComplete="off" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      <SubjectSelect value={sub} onChange={setSub} />
      <div class="start-bar">
        <button class="btn btn-primary btn-lg btn-block" onClick={open}>
          Mindmap öffnen
        </button>
      </div>
    </>
  );
}

