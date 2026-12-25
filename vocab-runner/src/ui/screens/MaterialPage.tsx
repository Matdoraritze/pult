// Fragen eines eigenen Materials ansehen, auswählen, ändern und ergänzen – vor dem Start.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { deckId } from '../../karten/karten';
import { mapBook } from '../../mindmap/mindmap';
import { subject as subjectOf } from '../../lernen/faecher';
import { nearTwin, type TopicCover } from '../../lernen/abdeckung';
import { MAX_ANSWER, moreFor, renewCards, topicsOf } from '../../lernen/fragen';
import { review } from '../../lernen/guete';
import { KIND_NAMES, MIN_CARDS, canPlayMaterial, playable, topicOfCard, type Card, type CardKind, type Material, type Page } from '../../lernen/material';
import { contentOf, topicQuestions } from '../../lernen/runde';
import { LEVEL_NAMES, type Level } from '../../lernen/typen';
import { setPractice } from '../../modi/plan';
import { deleteMaterial, getState, restoreMaterial, setChoice, updateMaterial, useStore } from '../../vocab/store';
import { uid } from '../../vocab/text';
import { IconCards, IconCheck, IconChevron, IconFile, IconInfo, IconMap, IconPencil, IconPlus, IconTrash } from '../icons';
import { Confirm, Screen, Segmented, Sheet, num, plural, toast } from '../kit';
import { StartButton } from '../parts/Start';
import { Gaps, TopicList, TopicSheet, gapsOf, useAnalysis } from '../parts/Stoff';
import { TestOptions } from '../parts/Test';
import { back, go } from '../router';
import type { EngineState } from './Home';

type Filter = 'alle' | 'pruefen' | CardKind | `thema:${string}`;
const PAGE = 60;
const blank = (): Card => ({ id: uid('f'), kind: 'eigene', level: 2, prompt: '', answer: '', wrong: ['', ''], on: true });

export function MaterialPage({ id, engineState }: { id: string; engineState: EngineState }) {
  const m = useStore((s) => s.materials.find((x) => x.id === id) ?? null);
  const [filter, setFilter] = useState<Filter>('alle');
  const [limit, setLimit] = useState(PAGE);
  const [edit, setEdit] = useState<Card | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [naming, setNaming] = useState(false);
  const [remove, setRemove] = useState(false);
  const [topic, setTopic] = useState<TopicCover | null>(null);
  const [note, setNote] = useState('');
  const mode = useStore((s) => s.profile.choice.mode);
  const a = useAnalysis(m?.pages);
  const list = useRef<HTMLHeadingElement>(null);
  // Mindmap, die aus diesem Material entstanden ist – oder aus der diese Fragen stammen
  const map = mapBook.use((b) => b.maps.find((x) => x.quiz === id || (x.origin?.kind === 'material' && x.origin.ref === id)));

  // Wer sein Material öffnet, will damit spielen
  useEffect(() => {
    if (m) setChoice({ subject: m.subject, materials: { ...getState().profile.choice.materials, [m.subject]: m.id } });
  }, [m?.id]);

  const counts = useMemo(() => {
    const n = new Map<CardKind, number>();
    for (const c of m?.cards ?? []) n.set(c.kind, (n.get(c.kind) ?? 0) + 1);
    return n;
  }, [m?.cards]);

  if (!m)
    return (
      <Screen title="Lernmaterial" back={() => back({ name: 'learn' })} backLabel="Lernen">
        <div class="empty">
          <h3>Material nicht gefunden</h3>
          <p>Vielleicht wurde es gelöscht.</p>
        </div>
      </Screen>
    );

  const needsCheck = (c: Card) => !!c.weak || (c.on && !playable(c));
  const check = m.cards.filter(needsCheck).length;
  const active = m.cards.filter(playable).length;
  const only = filter.startsWith('thema:') ? filter.slice(6) : '';
  const shown = m.cards.filter((c) => (filter === 'alle' ? true : filter === 'pruefen' ? needsCheck(c) : only ? c.topic === only : c.kind === filter));
  const setCards = (cards: Card[]) => updateMaterial(m.id, { cards });
  const ready = canPlayMaterial(m);
  const s = subjectOf(m.subject);
  const topics = a?.sections.map((x) => ({ id: x.id, title: x.title })) ?? m.topics ?? [];
  const old = !m.topics && m.cards.some((c) => c.kind !== 'eigene');
  const gaps = a ? gapsOf(a.troubles, m.pages) : [];
  const allOn = shown.length > 0 && shown.every((c) => c.on);

  const saveCard = (c: Card) => {
    const known = m.cards.some((x) => x.id === c.id);
    setCards(known ? m.cards.map((x) => (x.id === c.id ? c : x)) : [...m.cards, c]);
    setEdit(null);
    if (!known) toast('Frage ergänzt');
  };
  const write = (c: Card, text = '') => {
    setTopic(null);
    setNote(text);
    setEdit(c);
  };
  /** Neue Frage zu einem Thema: erst nach den Regeln, sonst mit Vorlage zum Selbstschreiben */
  const more = (t: TopicCover) => {
    const c = moreFor(m.pages, m.cards, t.id, m.subject);
    if (c) write(c, 'Neu erstellt aus deinem Text. Passt sie so?');
    else write({ ...blank(), topic: t.id, source: t.missing[0]?.text, page: t.page }, 'Zu diesem Thema finden meine Regeln keine weitere gute Frage. Schreib selbst eine – der Satz aus deinem Text hilft dir dabei.');
  };
  const renew = () => {
    updateMaterial(m.id, { cards: renewCards(m.cards, m.pages, 0, m.subject), topics: topicsOf(m.pages) });
    setFilter('alle');
    toast('Fragen neu erstellt');
  };
  const dropCard = (c: Card) => {
    const at = m.cards.findIndex((x) => x.id === c.id);
    setCards(m.cards.filter((x) => x.id !== c.id));
    setEdit(null);
    toast('Frage gelöscht', {
      label: 'Widerrufen',
      run: () => {
        const now = getState().materials.find((x) => x.id === m.id);
        if (now && !now.cards.some((x) => x.id === c.id)) updateMaterial(m.id, { cards: [...now.cards.slice(0, at), c, ...now.cards.slice(at)] });
      },
    });
  };
  const savePage = (p: Page, text: string) => {
    const pages = m.pages.map((x) => (x.id === p.id ? { ...x, text, unsure: undefined, doubt: undefined } : x));
    updateMaterial(m.id, { pages, cards: renewCards(m.cards, pages, 0, m.subject), topics: topicsOf(pages) });
    setPage(null);
    toast('Fragen aus dem neuen Text erstellt');
  };

  return (
    <Screen
      title={m.name}
      navTitle="Fragen"
      back={() => back({ name: 'learn', subject: m.subject })}
      backLabel={s.name}
      class="has-bar"
      right={
        <button class="nav-btn" onClick={() => setNaming(true)} aria-label="Material umbenennen oder löschen">
          <IconPencil />
        </button>
      }
    >
      <p class="subtitle">
        {m.cards.length ? (
          <>
            <b>{num(active)}</b> von {plural(m.cards.length, 'Frage', 'Fragen')} kommen im Spiel dran.
          </>
        ) : (
          'Noch keine Fragen.'
        )}
      </p>
      {m.cards.some((c) => c.kind !== 'eigene') && (
        <p class="notice material-note">
          <IconInfo />
          <span>
            Die Fragen entstehen nach festen Regeln aus {m.pages.length ? 'deinem Text' : 'deiner Mindmap'}. Das klappt oft, aber nicht immer – überflieg sie kurz.
            {check > 0 && (
              <>
                {' '}
                <button class="link" onClick={() => setFilter('pruefen')}>
                  {check === 1 ? 'Eine Frage solltest du prüfen' : `${num(check)} Fragen solltest du prüfen`}
                </button>
              </>
            )}
          </span>
        </p>
      )}

      {old && (
        <div class="notice renew">
          <IconInfo />
          <span>
            <b>Diese Fragen stammen aus einer älteren Fassung.</b> Die neue Auswertung findet mehr Inhalte und stellt bessere Fragen. Eigene und geänderte Fragen bleiben erhalten.
            <button class="btn btn-secondary btn-sm" onClick={renew}>
              Fragen neu erstellen
            </button>
          </span>
        </div>
      )}
      <Gaps gaps={gaps} onPage={(p) => setPage(m.pages[p])} />

      {a && a.facts.length > 0 && (
        <>
          <h2 class="section-title">Themen</h2>
          <TopicList a={a} cards={m.cards} onPick={setTopic} />
        </>
      )}
      <nav class="home-kacheln material-wege" aria-label="Ohne Spiel lernen">
        <button class="kachel" onClick={() => go({ name: 'deck', id: deckId('material', m.id) })}>
          <IconCards />
          <span>
            <b>Lernkarten</b>
            <small>Aus diesen Fragen</small>
          </span>
        </button>
        {(map || m.pages.some((p) => p.text.trim().length > 40)) && (
          <button class="kachel" onClick={() => go(map ? { name: 'map', id: map.id } : { name: 'maps', new: true, from: deckId('material', m.id) })}>
            <IconMap />
            <span>
              <b>Mindmap</b>
              <small>{map ? 'Öffnen' : 'Daraus erstellen'}</small>
            </span>
          </button>
        )}
      </nav>
      {ready && (
        <>
          <h2 class="section-title">Test</h2>
          <TestOptions content={contentOf({ ...getState().profile.choice, subject: m.subject, materials: { [m.subject]: m.id } })} />
          {mode !== 'pruefung' && (
            <button
              class="btn btn-secondary btn-block"
              disabled={engineState !== 'ready'}
              onClick={() => {
                setChoice({ mode: 'pruefung' });
                go({ name: 'play' });
              }}
            >
              Test starten
            </button>
          )}
        </>
      )}

      {m.cards.length > 0 && (
        <>
          <h2 class="section-title" ref={list}>
            Fragen
          </h2>
          <div class="filters" role="group" aria-label="Fragen filtern">
            {(['alle', ...(only ? [filter] : []), ...(check ? ['pruefen'] : []), ...counts.keys()] as Filter[]).map((f) => (
              <button key={f} class="filter" aria-pressed={filter === f ? 'true' : 'false'} onClick={() => (setFilter(f), setLimit(PAGE))}>
                {f === 'alle' ? 'Alle' : f === 'pruefen' ? 'Prüfen' : f === filter && only ? (topics.find((t) => t.id === only)?.title ?? 'Thema') : KIND_NAMES[f as CardKind]}
                <small>{f === 'alle' ? m.cards.length : f === 'pruefen' ? check : f === filter && only ? shown.length : counts.get(f as CardKind)}</small>
              </button>
            ))}
          </div>
          <div class="cards-head">
            <button class="link" onClick={() => setCards(m.cards.map((c) => (shown.includes(c) ? { ...c, on: !allOn } : c)))}>
              {allOn ? 'Alle abwählen' : 'Alle auswählen'}
            </button>
          </div>
          <div class="group card-list">
            {shown.slice(0, limit).map((c) => (
              <div class={`card-row${c.on ? '' : ' off'}${needsCheck(c) ? ' unsure' : ''}`} key={c.id}>
                <button class="check" role="checkbox" aria-checked={c.on ? 'true' : 'false'} aria-label={`Frage verwenden: ${c.prompt}`} onClick={() => setCards(m.cards.map((x) => (x.id === c.id ? { ...x, on: !x.on } : x)))}>
                  {c.on && <IconCheck />}
                </button>
                <button class="card-main" onClick={() => write(c)}>
                  <span class="card-q">{c.prompt || 'Ohne Frage'}</span>
                  <span class="card-a">{c.answer || 'Ohne Antwort'}</span>
                  <span class="card-w">{c.wrong.filter(Boolean).slice(0, 3).join(' · ') || 'Falsche Antworten fehlen'}</span>
                </button>
                <IconChevron />
              </div>
            ))}
          </div>
          {shown.length > limit && (
            <button class="btn btn-secondary btn-block section-gap-sm" onClick={() => setLimit(limit + PAGE)}>
              Weitere {num(Math.min(PAGE, shown.length - limit))} anzeigen
            </button>
          )}
        </>
      )}
      {!m.cards.length && (
        <div class="material-hero">
          <IconInfo />
          <h3>Aus diesem Text ließen sich keine Fragen bilden</h3>
          <p>Am besten funktionieren ganze Sätze mit Jahreszahlen, Namen oder Erklärungen („Ein … ist …“). Du kannst den Text unten korrigieren, weitere Seiten hinzufügen oder eigene Fragen schreiben.</p>
        </div>
      )}
      <button class="btn btn-secondary btn-block section-gap-sm" onClick={() => write(blank())}>
        <IconPlus />
        Eigene Frage
      </button>

      <h2 class="section-title">{m.pages.length ? 'Erkannter Text' : 'Buchseiten'}</h2>
      <div class="group">
        {m.pages.map((p) => (
          <button class="row" key={p.id} onClick={() => setPage(p)}>
            <span class="page-thumb">
              <IconFile />
            </span>
            <span class="row-main">
              <span class="row-title">{p.name}</span>
              <span class="row-sub">{p.text.replace(/\s+/g, ' ').slice(0, 90)}</span>
              {(p.unsure ?? 0) > 0.12 && <span class="page-unsure">Teilweise schwer lesbar</span>}
            </span>
            <IconChevron />
          </button>
        ))}
        <button class="row" onClick={() => go({ name: 'upload', subject: m.subject, id: m.id })}>
          <span class="page-thumb add">
            <IconPlus />
          </span>
          <span class="row-main">
            <span class="row-title">Seiten hinzufügen</span>
          </span>
        </button>
      </div>

      <div class="start-bar">
        {ready ? (
          <StartButton loading={engineState === 'loading'} disabled={engineState !== 'ready'} />
        ) : (
          <button class="btn btn-primary btn-lg btn-block" onClick={() => write(blank())}>
            <IconPlus />
            Noch {plural(MIN_CARDS - active, 'Frage', 'Fragen')} ergänzen
          </button>
        )}
      </div>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && m.cards.some((c) => c.id === edit.id) ? 'Frage bearbeiten' : edit && edit.kind !== 'eigene' ? 'Neue Frage' : 'Eigene Frage'}>
        {edit && <CardForm key={edit.id} card={edit} known={m.cards.some((c) => c.id === edit.id)} note={note} pages={m.pages} topics={topics} others={m.cards} onSave={saveCard} onDelete={() => dropCard(edit)} />}
      </Sheet>
      <TopicSheet
        topic={topic}
        onClose={() => setTopic(null)}
        onNew={() => more(topic!)}
        onOwn={(source) => write({ ...blank(), topic: topic!.id, source, page: topic!.page })}
        onShow={() => {
          setFilter(`thema:${topic!.id}`);
          setLimit(PAGE);
          setTopic(null);
          requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
        }}
        onPractice={
          engineState === 'ready' && topic && m.cards.some((c) => c.topic === topic.id && playable(c))
            ? () => {
                setPractice(contentOf(getState().profile.choice), topicQuestions(m, [topicOfCard(m, { ...blank(), topic: topic.id })]), topic.title);
                go({ name: 'play', what: { kind: 'practice' } });
              }
            : undefined
        }
      />
      <Sheet open={!!page} onClose={() => setPage(null)} title={page?.name}>
        {page && <PageForm key={page.id} page={page} onSave={(text) => savePage(page, text)} />}
      </Sheet>
      <Sheet open={naming} onClose={() => setNaming(false)} title="Material">
        <NameForm
          m={m}
          onDone={() => setNaming(false)}
          onDelete={() => {
            setNaming(false);
            setRemove(true);
          }}
        />
      </Sheet>
      <Confirm
        open={remove}
        title={`„${m.name}“ löschen?`}
        text="Text, Fragen und Lernstand dieses Materials werden entfernt."
        confirm="Löschen"
        danger
        onConfirm={() => {
          const copy: Material = m;
          setRemove(false);
          go({ name: 'learn', subject: m.subject }, true);
          deleteMaterial(m.id);
          toast(`„${copy.name}“ gelöscht`, { label: 'Widerrufen', run: () => restoreMaterial(copy) });
        }}
        onClose={() => setRemove(false)}
      />
    </Screen>
  );
}

function CardForm({ card, known, note, pages, topics, others, onSave, onDelete }: { card: Card; known: boolean; note?: string; pages: Page[]; topics: { id: string; title: string }[]; others: readonly Card[]; onSave: (c: Card) => void; onDelete: () => void }) {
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

function PageForm({ page, onSave }: { page: Page; onSave: (text: string) => void }) {
  const [text, setText] = useState(page.text);
  return (
    <>
      {!!page.doubt?.length && (
        <details class="doubt">
          <summary>{plural(page.doubt.length, 'Zeile', 'Zeilen')} unsicher gelesen</summary>
          <ul>
            {page.doubt.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </details>
      )}
      <textarea class="field page-text" value={text} aria-label="Erkannter Text der Seite" onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
      <p class="section-note">Beim Sichern werden die Fragen neu erstellt. Eigene und geänderte Fragen bleiben erhalten.</p>
      <button class="btn btn-primary btn-block" disabled={text === page.text} onClick={() => onSave(text)}>
        Sichern und Fragen neu erstellen
      </button>
    </>
  );
}

function NameForm({ m, onDone, onDelete }: { m: Material; onDone: () => void; onDelete: () => void }) {
  const [name, setName] = useState(m.name);
  return (
    <form
      class="card-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) updateMaterial(m.id, { name: name.trim() });
        onDone();
      }}
    >
      <label class="label">
        Name
        <input class="field" maxLength={60} value={name} data-autofocus onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      </label>
      <button class="btn btn-primary btn-block" disabled={!name.trim()}>
        Sichern
      </button>
      <button type="button" class="btn btn-plain btn-block danger" onClick={onDelete}>
        Material löschen
      </button>
    </form>
  );
}
