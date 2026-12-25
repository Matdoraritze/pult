// Eine Mindmap ansehen und bearbeiten. Die Zeichenfläche füllt den Bildschirm; eine schmale Leiste zeigt nur, was zur
// aktuellen Auswahl passt. Jede Änderung ist sofort gesichert und lässt sich zurücknehmen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { addCards, cardBook, createDeck, deckId } from '../../karten/karten';
import { MATERIAL_SUBJECTS, MIN_CARDS, playable } from '../../lernen/material';
import { subject as subjectOf } from '../../lernen/faecher';
import { drawMap, pdfWith, toBlob } from '../../mindmap/bild';
import { cardsFrom, quizFrom, textOf } from '../../mindmap/nutzen';
import {
  LINE_NAMES,
  MAX_NODES,
  MAX_NOTE,
  MAX_TEXT,
  PALETTE,
  addNode,
  branchOf,
  childrenOf,
  colorOf,
  confirmNode,
  deleteMap,
  duplicateMap,
  editNode,
  findMap,
  foldNode,
  moveNode,
  nodeOf,
  pathOf,
  removeNode,
  reparent,
  restoreMap,
  rootOf,
  saveMap,
  shiftNode,
  tidyUp,
  unsureNodes,
  type Lines,
  type MapNode,
  type MindMap,
} from '../../mindmap/mindmap';
import { createMaterial, findMaterial, noteMap, updateMaterial } from '../../vocab/store';
import { fileName, saveFile } from '../datei';
import { IconBack, IconBulb, IconCards, IconCheck, IconChevron, IconDownload, IconFile, IconFocus, IconInfo, IconPencil, IconPhoto, IconPlay, IconPlus, IconSwap, IconText, IconTrash, IconUndo } from '../icons';
import { Confirm, Segmented, Sheet, num, plural, toast } from '../kit';
import { Flaeche, type Handle } from '../mindmap/Flaeche';
import { back, backTo, go, wayBack } from '../router';
import { DeckForm } from './Cards';

type Open = null | 'knoten' | 'neu' | 'mehr' | 'lernen' | 'name' | 'loeschen';
const INSET = { top: 64, bottom: 96 };

export function MapEditor({ id }: { id: string }) {
  const [m, setM] = useState(() => findMap(id));
  if (!m)
    return (
      <div class="screen tone-mindmap">
        <div class="screen-inner">
          <nav class="nav">
            <button class="nav-btn" onClick={() => back({ name: 'maps' })}>
              <IconBack />
              <span>Mindmaps</span>
            </button>
          </nav>
          <div class="empty">
            <h3>Mindmap nicht gefunden</h3>
            <p>Vielleicht wurde sie gelöscht.</p>
          </div>
        </div>
      </div>
    );
  return <Editor m={m} setM={setM} />;
}

function Editor({ m, setM }: { m: MindMap; setM: (m: MindMap) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const cur = useRef(m);
  const past = useRef<MindMap[]>([]);
  const future = useRef<MindMap[]>([]);
  const view = useRef<Handle>(null);

  /** Stand sichern. Verknüpfungen (Karten, Fragen) gehören nicht zum Verlauf */
  const store = (next: MindMap) => {
    const { deck, quiz, counted } = cur.current;
    let now: MindMap = { ...next, ...(deck ? { deck } : {}), ...(quiz ? { quiz } : {}), ...(counted ? { counted } : {}) };
    // Eine leer begonnene Mindmap zählt, sobald wirklich etwas darin steht
    if (!now.counted && now.nodes.length >= 5) {
      now = { ...now, counted: true };
      noteMap();
    }
    cur.current = saveMap(now);
    setM(cur.current);
  };
  const change = (next: MindMap): boolean => {
    if (next === cur.current) return false;
    past.current = [...past.current.slice(-79), cur.current];
    future.current = [];
    store(next);
    return true;
  };
  const step = (from: { current: MindMap[] }, to: { current: MindMap[] }) => {
    const next = from.current[from.current.length - 1];
    if (!next) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, cur.current];
    if (selected && !nodeOf(next, selected)) setSelected(null);
    store(next);
  };
  const undo = () => step(past, future);
  const redo = () => step(future, past);

  const node = nodeOf(m, selected);
  const root = rootOf(m);
  const kids = node ? childrenOf(m, node.id) : [];
  const doubts = unsureNodes(m);
  const drop = (nid: string) => {
    const n = nodeOf(m, nid);
    if (!n || n.parent === null) return;
    const count = branchOf(m, nid).size;
    setSelected(n.parent === root.id ? null : n.parent);
    change(removeNode(m, nid));
    toast(count > 1 ? `„${n.text}“ und ${plural(count - 1, 'Unterpunkt', 'Unterpunkte')} gelöscht` : `„${n.text}“ gelöscht`, { label: 'Widerrufen', run: undo });
  };
  const select = (nid: string | null) => setSelected(nid);
  /** Eingeklapptes auf dem Weg dorthin öffnen und hinschauen */
  const goTo = (nid: string) => {
    let next = cur.current;
    for (const p of pathOf(next, nid).slice(1)) if (p.folded) next = foldNode(next, p.id, false);
    if (next !== cur.current) store(next);
    setSelected(nid);
    requestAnimationFrame(() => view.current?.show(nid));
  };
  const nextDoubt = () => {
    const at = doubts.findIndex((n) => n.id === selected);
    const n = doubts[(at + 1) % doubts.length];
    goTo(n.id);
    setOpen('knoten');
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (open || (e.target as Element).closest?.('input, textarea, select, [role="dialog"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (mod || e.altKey) return;
      else if (e.key === '+' || e.key === '=') view.current?.zoom(1.25);
      else if (e.key === '-') view.current?.zoom(0.8);
      else if (e.key === '0') view.current?.fit();
      else if (e.key === 'Escape') setSelected(null);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const onKey = (e: KeyboardEvent, nid: string) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      drop(nid);
    } else if (e.key === 'n' || e.key === 'Insert') {
      e.preventDefault();
      setSelected(nid);
      setOpen('neu');
    } else if (e.key === 'e') {
      e.preventDefault();
      setSelected(nid);
      setOpen('knoten');
    }
  };

  const link = (patch: Partial<Pick<MindMap, 'deck' | 'quiz'>>) => {
    cur.current = saveMap({ ...cur.current, ...patch });
    setM(cur.current);
  };

  const up = wayBack({ name: 'maps' }, 'material', 'deck');
  return (
    <div class="screen mm-seite">
      <header class="mm-kopf">
        <button class="mm-rund" onClick={up.back} aria-label={`Zurück zu ${up.backLabel}`}>
          <IconBack />
        </button>
        <h1>
          <button onClick={() => setOpen('name')} aria-label={`${m.name} – Name und Fach ändern`}>
            <b>{m.name}</b>
          </button>
        </h1>
        <button class="mm-rund" onClick={undo} disabled={!past.current.length} aria-label="Rückgängig">
          <IconUndo />
        </button>
        <button class="mm-rund mm-vor" onClick={redo} disabled={!future.current.length} aria-label="Wiederholen">
          <IconUndo style="transform:scaleX(-1)" />
        </button>
        <button class="mm-rund" onClick={() => setOpen('mehr')} aria-label="Sichern, Drucken und Darstellung">
          <IconDownload />
        </button>
      </header>

      <Flaeche
        map={m}
        selected={selected}
        onSelect={select}
        onOpen={(nid) => {
          setSelected(nid);
          setOpen('knoten');
        }}
        onMove={(nid, at) => void change(moveNode(m, nid, at))}
        onInto={(nid, parent) => {
          if (change(reparent(m, nid, parent))) toast(`„${nodeOf(m, nid)!.text}“ gehört jetzt zu „${nodeOf(m, parent)!.text}“`, { label: 'Widerrufen', run: undo });
        }}
        onKey={onKey}
        handle={view}
        inset={INSET}
      />

      {doubts.length > 0 && !node && (
        <button class="mm-pruefen" onClick={nextDoubt}>
          <em class="mm-frage">?</em>
          {plural(doubts.length, 'Stelle', 'Stellen')} prüfen
        </button>
      )}

      <div class="mm-leiste" role="toolbar" aria-label={node ? `Knoten ${node.text}` : 'Mindmap'} key={node ? 'knoten' : 'karte'}>
        <button class="haupt" onClick={() => (node || setSelected(root.id), setOpen('neu'))} disabled={m.nodes.length >= MAX_NODES}>
          <IconPlus />
          {node && node !== root ? 'Unterpunkt' : 'Ast'}
        </button>
        {node ? (
          <>
            <button onClick={() => setOpen('knoten')}>
              <IconPencil />
              Bearbeiten
            </button>
            {kids.length > 0 && node !== root && (
              <button onClick={() => change(foldNode(m, node.id, !node.folded))}>
                <IconChevron style={`transform:rotate(${node.folded ? 0 : 90}deg)`} />
                {node.folded ? 'Aufklappen' : 'Einklappen'}
              </button>
            )}
            <button onClick={() => setOpen('lernen')}>
              <IconBulb />
              Lernen
            </button>
            {node !== root && (
              <button onClick={() => drop(node.id)}>
                <IconTrash />
                Löschen
              </button>
            )}
          </>
        ) : (
          <>
            <button onClick={() => setOpen('lernen')}>
              <IconBulb />
              Lernen
            </button>
            <button onClick={() => view.current?.fit()}>
              <IconFocus />
              Alles zeigen
            </button>
          </>
        )}
      </div>
      <div class="mm-zoom" role="group" aria-label="Zoom">
        <button onClick={() => view.current?.zoom(1.3)} aria-label="Vergrößern">
          <IconPlus />
        </button>
        <button onClick={() => view.current?.zoom(1 / 1.3)} aria-label="Verkleinern">
          <i />
        </button>
      </div>

      <Sheet open={open === 'neu' && !!node} onClose={() => setOpen(null)} title={node === root ? 'Neuer Ast' : `Unterpunkt zu „${node?.text ?? ''}“`}>
        {node && (
          <NewNode
            key={node.id}
            onAdd={(text, note, again) => {
              const [next, nid] = addNode(cur.current, node.id, { text, note });
              if (!nid) return;
              change(next);
              if (!again) {
                setOpen(null);
                setSelected(nid);
              }
              requestAnimationFrame(() => view.current?.show(nid));
            }}
          />
        )}
      </Sheet>
      <Sheet open={open === 'knoten' && !!node} onClose={() => setOpen(null)} title={node === root ? 'Hauptbegriff' : 'Knoten bearbeiten'}>
        {node && <NodeForm key={node.id} m={m} n={node} onChange={change} onClose={() => setOpen(null)} more={node.unsure && doubts.length > 1 ? nextDoubt : undefined} />}
      </Sheet>
      <Sheet open={open === 'lernen'} onClose={() => setOpen(null)} title="Daraus lernen">
        <Learn m={m} node={node && node !== root ? node : null} onLink={link} />
      </Sheet>
      <Sheet open={open === 'mehr'} onClose={() => setOpen(null)} title={m.name}>
        <More m={m} change={change} undo={undo} close={() => setOpen(null)} onDelete={() => setOpen('loeschen')} fit={() => view.current?.fit()} />
      </Sheet>
      <Sheet open={open === 'name'} onClose={() => setOpen(null)} title="Name und Fach">
        <DeckForm
          start={{ name: m.name, subject: m.subject, topic: m.topic }}
          onSave={(d) => {
            change({ ...m, name: d.name.trim(), subject: d.subject, topic: d.topic.trim() });
            setOpen(null);
          }}
        />
        {m.origin && (
          <p class="section-note">
            Entstanden aus: {m.origin.name}
            {m.origin.kind === 'material' && findMaterial(m.origin.ref) && (
              <>
                {' · '}
                <button class="link" onClick={() => go({ name: 'material', id: m.origin!.ref! })}>
                  Material öffnen
                </button>
              </>
            )}
          </p>
        )}
      </Sheet>
      <Confirm
        open={open === 'loeschen'}
        title="Mindmap löschen?"
        text={m.deck || m.quiz ? 'Lernkarten und Fragen, die daraus entstanden sind, bleiben erhalten.' : undefined}
        confirm="Löschen"
        danger
        onConfirm={() => {
          const gone = deleteMap(m.id);
          backTo({ name: 'maps' }, 'material');
          if (gone) toast('Mindmap gelöscht', { label: 'Widerrufen', run: () => restoreMap(gone) });
        }}
        onClose={() => setOpen(null)}
      />
    </div>
  );
}

const valueOf = (e: Event) => (e.currentTarget as HTMLTextAreaElement).value;

function NewNode({ onAdd }: { onAdd: (text: string, note: string, again: boolean) => void }) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [added, setAdded] = useState(0);
  const add = (again: boolean) => {
    if (!text.trim()) return;
    onAdd(text, note, again);
    if (!again) return;
    setText('');
    setNote('');
    setAdded(added + 1);
    document.getElementById('mk-text')?.focus();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add(false);
      }}
    >
      <label class="label" for="mk-text">
        Begriff
      </label>
      <input id="mk-text" class="field" data-autofocus maxLength={MAX_TEXT} value={text} autoComplete="off" onInput={(e) => setText(valueOf(e))} />
      <label class="label" for="mk-note">
        Erklärung (freiwillig)
      </label>
      <textarea id="mk-note" class="field kurz" rows={2} maxLength={MAX_NOTE} value={note} onInput={(e) => setNote(valueOf(e))} />
      <button class="btn btn-primary btn-block section-gap" type="submit" disabled={!text.trim()}>
        Hinzufügen
      </button>
      <button class="btn btn-secondary btn-block section-gap-sm" type="button" disabled={!text.trim()} onClick={() => add(true)}>
        Hinzufügen und noch einen
      </button>
      <p class="section-note" aria-live="polite">
        {added > 0 && `${plural(added, 'Knoten', 'Knoten')} hinzugefügt`}
      </p>
    </form>
  );
}

function NodeForm({ m, n, onChange, onClose, more }: { m: MindMap; n: MapNode; onChange: (m: MindMap) => boolean; onClose: () => void; more?: () => void }) {
  const [text, setText] = useState(n.text);
  const [note, setNote] = useState(n.note ?? '');
  const root = n.parent === null;
  const mine = branchOf(m, n.id);
  const color = colorOf(m, n.id);
  const sisters = n.parent ? childrenOf(m, n.parent).filter((x) => (x.side ?? 1) === (n.side ?? 1)) : [];
  const at = sisters.findIndex((x) => x.id === n.id);
  const save = () => {
    if (!text.trim()) return;
    if (text !== n.text || note !== (n.note ?? '')) onChange(editNode(m, n.id, { text, note }));
    onClose();
  };
  /** Baum als Auswahl: eingerückt nach Tiefe */
  const places: { id: string; label: string }[] = [];
  const walk = (x: MapNode, depth: number) => {
    if (mine.has(x.id)) return;
    places.push({ id: x.id, label: `${'\u2003'.repeat(depth)}${x.text.slice(0, 50)}` });
    for (const k of childrenOf(m, x.id)) walk(k, depth + 1);
  };
  if (!root) walk(rootOf(m), 0);
  return (
    <form
      class="mm-formular"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {n.unsure && (
        <div class="notice mm-hinweis">
          <em class="mm-frage">?</em>
          <span>
            <b>Bitte prüfen.</b> {n.unsure}
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => {
                onChange(confirmNode(m, n.id));
                if (more) more();
                else onClose();
              }}
            >
              <IconCheck />
              Passt so
            </button>
          </span>
        </div>
      )}
      <label class="label" for="mk-text">
        Begriff
      </label>
      <textarea id="mk-text" class="field kurz" rows={1} maxLength={MAX_TEXT} value={text} onInput={(e) => setText(valueOf(e).replace(/\n/g, ' '))} />
      <label class="label" for="mk-note">
        Erklärung (freiwillig)
      </label>
      <textarea id="mk-note" class="field kurz" rows={3} maxLength={MAX_NOTE} value={note} onInput={(e) => setNote(valueOf(e))} />
      {n.source && (
        <figure class="mm-quelle">
          <figcaption>{n.source.place === 'Merksatz' ? 'Merksatz' : `So steht es im Text${n.source.place ? ` · ${n.source.place}` : ''}`}</figcaption>
          <blockquote>{n.source.quote}</blockquote>
        </figure>
      )}
      {!root && (
        <>
          <span class="label" id="mk-farbe">
            Farbe
          </span>
          <div class="mm-farben" role="group" aria-labelledby="mk-farbe">
            {PALETTE.map((p, i) => (
              <button key={p.name} type="button" style={`--ast:${p.hex}`} aria-label={p.name} aria-pressed={color === i ? 'true' : 'false'} onClick={() => onChange({ ...m, nodes: m.nodes.map((x) => (x.id === n.id ? { ...x, color: i } : x)) })} />
            ))}
          </div>
          <label class="label" for="mk-platz">
            Gehört zu
          </label>
          <div class="mm-platz">
            <select id="mk-platz" class="field select" value={n.parent!} onChange={(e) => onChange(reparent(m, n.id, (e.currentTarget as HTMLSelectElement).value))}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <button type="button" class="btn btn-secondary" disabled={at <= 0} aria-label="In der Reihe nach oben" onClick={() => onChange(shiftNode(m, n.id, -1))}>
              ↑
            </button>
            <button type="button" class="btn btn-secondary" disabled={at < 0 || at >= sisters.length - 1} aria-label="In der Reihe nach unten" onClick={() => onChange(shiftNode(m, n.id, 1))}>
              ↓
            </button>
          </div>
        </>
      )}
      <button class="btn btn-primary btn-block section-gap" type="submit" disabled={!text.trim()}>
        Fertig
      </button>
    </form>
  );
}

function Learn({ m, node, onLink }: { m: MindMap; node: MapNode | null; onLink: (p: Partial<Pick<MindMap, 'deck' | 'quiz'>>) => void }) {
  const [part, setPart] = useState(!!node);
  const from = node && part ? node.id : undefined;
  const cards = cardsFrom(m, from);
  const quiz = quizFrom(m, from);
  const questions = quiz.cards.filter(playable).length;
  const deck = cardBook.get().own.find((d) => d.id === m.deck);
  const material = findMaterial(m.quiz);
  const fits = MATERIAL_SUBJECTS.includes(m.subject);
  /** Mit den schon vorhandenen Fragen zusammen muss es für einen Lauf reichen */
  const enough = questions + (material?.cards.filter((c) => playable(c) && !quiz.cards.some((q) => q.id === c.id)).length ?? 0) >= MIN_CARDS && questions > 0;

  const makeCards = () => {
    const d = deck ?? createDeck(m.name, m.subject, m.topic);
    const { added, updated } = addCards(d.id, cards);
    if (!deck) onLink({ deck: d.id });
    go({ name: 'deck', id: deckId('eigen', d.id) });
    toast(added ? `${plural(added, 'Karte', 'Karten')} angelegt${updated ? `, ${num(updated)} aktualisiert` : ''}` : updated ? `${plural(updated, 'Karte', 'Karten')} aktualisiert` : 'Alle Karten sind schon da');
  };
  const makeQuiz = () => {
    if (material) {
      // Von Hand geänderte und abgeschaltete Fragen bleiben, wie sie sind
      const old = new Map(material.cards.map((c) => [c.id, c]));
      const fresh = quiz.cards.map((c) => {
        const o = old.get(c.id);
        return !o ? c : o.edited ? o : { ...c, on: o.on };
      });
      const ids = new Set(fresh.map((c) => c.id));
      const topics = new Map([...(material.topics ?? []), ...quiz.topics].map((t) => [t.id, t]));
      updateMaterial(material.id, { cards: [...material.cards.filter((c) => !ids.has(c.id)), ...fresh], topics: [...topics.values()] });
      go({ name: 'material', id: material.id });
      return;
    }
    const made = createMaterial(m.name, m.subject, [], quiz.cards, quiz.topics);
    onLink({ quiz: made.id });
    go({ name: 'material', id: made.id });
  };
  return (
    <>
      {node && (
        <Segmented
          label="Umfang"
          value={part ? 'ast' : 'alles'}
          onChange={(v) => setPart(v === 'ast')}
          options={[
            { value: 'ast', label: 'Dieser Knoten' },
            { value: 'alles', label: 'Ganze Mindmap' },
          ]}
        />
      )}
      <div class="group mm-lernen">
        <button class="row" onClick={makeCards} disabled={!cards.length}>
          <span class="row-icon leise">
            <IconCards />
          </span>
          <span class="row-main">
            <span class="row-title">{deck ? 'Lernkarten aktualisieren' : 'Lernkarten anlegen'}</span>
            <span class="row-sub wrap">{cards.length ? `${plural(cards.length, 'Karte', 'Karten')}: vorne der Begriff, hinten seine Erklärung` : 'Dafür braucht ein Knoten eine Erklärung oder mindestens zwei Unterpunkte.'}</span>
          </span>
          {cards.length > 0 && <IconChevron />}
        </button>
        <button class="row" onClick={makeQuiz} disabled={!fits || !enough}>
          <span class="row-icon leise">
            <IconPlay />
          </span>
          <span class="row-main">
            <span class="row-title">{material ? 'Fragen aktualisieren' : 'Fragen für den Runner'}</span>
            <span class="row-sub wrap">
              {!fits
                ? `${m.subject === 'vokabeln' ? 'Vokabeln fragt der Runner direkt aus deinen Listen ab.' : 'In Mathe stellt der Runner die Aufgaben selbst.'} Fragen aus Mindmaps gibt es in ${MATERIAL_SUBJECTS.map((s) => subjectOf(s).name).join(', ')}.`
                : enough
                  ? `${plural(questions, 'eindeutige Frage', 'eindeutige Fragen')}, vor dem Start prüfbar`
                  : `${questions ? `Bisher nur ${plural(questions, 'eindeutige Frage', 'eindeutige Fragen')}` : 'Noch keine eindeutige Frage'}. Ein Lauf braucht ${MIN_CARDS}. Mehr Knoten mit eigener Erklärung helfen.`}
            </span>
          </span>
          {fits && enough && <IconChevron />}
        </button>
      </div>
      {cards.length > 0 && (
        <div class="mm-probe">
          <small>Zum Beispiel</small>
          <b>{cards[0].front}</b>
          <span>{cards[0].back}</span>
        </div>
      )}
    </>
  );
}

function More({ m, change, undo, close, onDelete, fit }: { m: MindMap; change: (m: MindMap) => boolean; undo: () => void; close: () => void; onDelete: () => void; fit: () => void }) {
  const [busy, setBusy] = useState('');
  const folded = m.nodes.some((n) => n.folded);
  const moved = m.nodes.some((n) => n.at);
  const run = (what: string, job: () => Promise<void>) => async () => {
    if (busy) return;
    setBusy(what);
    try {
      await job();
      close();
    } catch (err) {
      console.error(err);
      toast((err as Error).message || 'Das hat nicht geklappt.');
    } finally {
      setBusy('');
    }
  };
  const picture = async () => {
    saveFile(await toBlob((await drawMap(m)).canvas, 'image/png'), `${fileName(m.name)}.png`);
    toast('Bild gesichert');
  };
  const jpeg = async () => {
    const { canvas } = await drawMap(m);
    return { canvas, blob: await toBlob(canvas, 'image/jpeg', 0.93) };
  };
  const pdf = async () => {
    const { canvas, blob } = await jpeg();
    saveFile(new Blob([pdfWith(new Uint8Array(await blob.arrayBuffer()), canvas.width, canvas.height, m.name)], { type: 'application/pdf' }), `${fileName(m.name)}.pdf`);
    toast('PDF gesichert');
  };
  const print = async () => {
    const { canvas, blob } = await jpeg();
    const url = URL.createObjectURL(blob);
    document.querySelector('.mm-druck')?.remove();
    const sheet = document.createElement('div');
    sheet.className = 'mm-druck';
    const style = document.createElement('style');
    style.textContent = `@page { size: A4 ${canvas.width >= canvas.height ? 'landscape' : 'portrait'}; margin: 10mm; }`;
    const img = new Image();
    img.alt = `Mindmap ${m.name}`;
    img.src = url;
    sheet.append(style, img);
    document.body.append(sheet);
    await img.decode();
    const done = () => {
      sheet.remove();
      URL.revokeObjectURL(url);
    };
    addEventListener('afterprint', done, { once: true });
    window.print();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textOf(m));
      toast('Gliederung kopiert');
    } catch {
      throw new Error('Kopieren ist in diesem Browser nicht erlaubt.');
    }
  };
  const Row = (p: { icon: preact.JSX.Element; title: string; sub?: string; onClick: () => void; danger?: boolean }) => (
    <button class={`row${p.danger ? ' danger' : ''}`} onClick={p.onClick} disabled={!!busy}>
      <span class="row-icon leise">{p.icon}</span>
      <span class="row-main">
        <span class="row-title">{p.title}</span>
        {p.sub && <span class="row-sub wrap">{p.sub}</span>}
      </span>
    </button>
  );
  return (
    <>
      <div class="group">
        <Row icon={<IconPhoto />} title={busy === 'bild' ? 'Bild entsteht …' : 'Als Bild sichern'} onClick={run('bild', picture)} />
        <Row icon={<IconFile />} title={busy === 'pdf' ? 'PDF entsteht …' : 'Als PDF sichern'} onClick={run('pdf', pdf)} />
        <Row icon={<IconText />} title={busy === 'druck' ? 'Druckansicht entsteht …' : 'Drucken'} onClick={run('druck', print)} />
        <Row icon={<IconInfo />} title="Als Gliederung kopieren" onClick={run('text', copy)} />
      </div>
      {folded && <p class="section-note">Eingeklappte Äste erscheinen im Bild so, wie du sie siehst.</p>}
      <h3 class="section-title">Darstellung</h3>
      <Segmented label="Linien" value={m.lines} onChange={(lines: Lines) => change({ ...m, lines })} options={(Object.keys(LINE_NAMES) as Lines[]).map((value) => ({ value, label: LINE_NAMES[value] }))} />
      <div class="group section-gap-sm">
        <Row
          icon={<IconSwap />}
          title="Neu anordnen"
          sub={moved ? 'Auch von Hand Verschobenes kommt zurück in die Ordnung' : 'Äste gleichmäßig auf beide Seiten verteilen'}
          onClick={() => {
            change(tidyUp(m, true));
            close();
            requestAnimationFrame(fit);
            toast('Neu angeordnet', { label: 'Widerrufen', run: undo });
          }}
        />
        <Row
          icon={<IconChevron style={`transform:rotate(${folded ? 90 : 0}deg)`} />}
          title={folded ? 'Alles aufklappen' : 'Nur Äste zeigen'}
          onClick={() => {
            const root = rootOf(m).id;
            change({ ...m, nodes: m.nodes.map((n) => ({ ...n, folded: !folded && n.parent === root && childrenOf(m, n.id).length > 0 ? true : undefined })) });
            close();
            requestAnimationFrame(fit);
          }}
        />
      </div>
      <div class="group section-gap-sm">
        <Row
          icon={<IconCards />}
          title="Duplizieren"
          onClick={() => {
            const copy = duplicateMap(m);
            close();
            go({ name: 'map', id: copy.id }, true);
            toast(`„${copy.name}“ geöffnet`);
          }}
        />
        <Row icon={<IconTrash />} title="Mindmap löschen" danger onClick={onDelete} />
      </div>
    </>
  );
}
