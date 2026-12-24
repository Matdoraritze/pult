// Fragen eines eigenen Materials ansehen, auswählen, ändern und ergänzen – vor dem Start.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { subject as subjectOf } from '../../lernen/faecher';
import { MAX_ANSWER, renewCards } from '../../lernen/fragen';
import { KIND_NAMES, MIN_CARDS, canPlayMaterial, playable, type Card, type CardKind, type Material, type Page } from '../../lernen/material';
import { LEVEL_NAMES, type Level } from '../../lernen/typen';
import { deleteMaterial, getState, restoreMaterial, setChoice, updateMaterial, useStore } from '../../vocab/store';
import { uid } from '../../vocab/text';
import { IconCheck, IconChevron, IconFile, IconInfo, IconPencil, IconPlus, IconTrash } from '../icons';
import { Confirm, Screen, Segmented, Sheet, num, plural, toast } from '../kit';
import { StartButton } from '../parts/Start';
import { back, go } from '../router';
import type { EngineState } from './Home';

type Filter = 'alle' | 'pruefen' | CardKind;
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
  const shown = m.cards.filter((c) => (filter === 'alle' ? true : filter === 'pruefen' ? needsCheck(c) : c.kind === filter));
  const setCards = (cards: Card[]) => updateMaterial(m.id, { cards });
  const ready = canPlayMaterial(m);
  const s = subjectOf(m.subject);
  const allOn = shown.length > 0 && shown.every((c) => c.on);

  const saveCard = (c: Card) => {
    const known = m.cards.some((x) => x.id === c.id);
    setCards(known ? m.cards.map((x) => (x.id === c.id ? c : x)) : [...m.cards, c]);
    setEdit(null);
    if (!known) setFilter('alle');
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
    const pages = m.pages.map((x) => (x.id === p.id ? { ...x, text, unsure: undefined } : x));
    updateMaterial(m.id, { pages, cards: renewCards(m.cards, pages) });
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
            Die Fragen entstehen nach festen Regeln aus deinem Text. Das klappt oft, aber nicht immer – überflieg sie kurz.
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

      {m.cards.length > 0 && (
        <>
          <div class="filters" role="group" aria-label="Fragen filtern">
            {(['alle', ...(check ? ['pruefen'] : []), ...counts.keys()] as Filter[]).map((f) => (
              <button key={f} class="filter" aria-pressed={filter === f ? 'true' : 'false'} onClick={() => (setFilter(f), setLimit(PAGE))}>
                {f === 'alle' ? 'Alle' : f === 'pruefen' ? 'Prüfen' : KIND_NAMES[f]}
                <small>{f === 'alle' ? m.cards.length : f === 'pruefen' ? check : counts.get(f)}</small>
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
                <button class="card-main" onClick={() => setEdit(c)}>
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
      <button class="btn btn-secondary btn-block section-gap-sm" onClick={() => setEdit(blank())}>
        <IconPlus />
        Eigene Frage
      </button>

      <h2 class="section-title">Erkannter Text</h2>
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
          <button class="btn btn-primary btn-lg btn-block" onClick={() => setEdit(blank())}>
            <IconPlus />
            Noch {plural(MIN_CARDS - active, 'Frage', 'Fragen')} ergänzen
          </button>
        )}
      </div>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && m.cards.some((c) => c.id === edit.id) ? 'Frage bearbeiten' : 'Eigene Frage'}>
        {edit && <CardForm key={edit.id} card={edit} known={m.cards.some((c) => c.id === edit.id)} pages={m.pages} onSave={saveCard} onDelete={() => dropCard(edit)} />}
      </Sheet>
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

function CardForm({ card, known, pages, onSave, onDelete }: { card: Card; known: boolean; pages: Page[]; onSave: (c: Card) => void; onDelete: () => void }) {
  const [c, setC] = useState<Card>({ ...card, wrong: [...card.wrong, '', '', ''].slice(0, 3) });
  const ok = playable({ ...c, on: true });
  const setWrong = (i: number, v: string) => setC({ ...c, wrong: c.wrong.map((w, k) => (k === i ? v : w)) });
  const val = (e: Event) => (e.currentTarget as HTMLInputElement).value;
  return (
    <div class="card-form">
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
      {c.source && (
        <blockquote class="card-source">
          <small>{c.page !== undefined && pages[c.page] ? `Aus „${pages[c.page].name}“` : 'Aus deinem Text'}</small>
          {c.source}
        </blockquote>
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
          onClick={() => onSave({ ...c, prompt: c.prompt.trim(), answer: c.answer.trim(), wrong: c.wrong.map((w) => w.trim()).filter(Boolean), on: true, weak: undefined, ...(c.kind === 'eigene' ? {} : { edited: true }) })}
        >
          Sichern
        </button>
      </div>
    </div>
  );
}

function PageForm({ page, onSave }: { page: Page; onSave: (text: string) => void }) {
  const [text, setText] = useState(page.text);
  return (
    <>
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
