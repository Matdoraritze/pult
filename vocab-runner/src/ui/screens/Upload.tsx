// Lernmaterial hochladen: Dateien wählen → lesen → Text prüfen → Fragen prüfen → speichern.
// Alles passiert auf dem Gerät. Gespeichert wird nur der Text, nicht das Bild – und erst, wenn die Vorschau bestätigt ist.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { subject as subjectOf } from '../../lernen/faecher';
import { keepEdits, makeCards, renewCards, topicsOf } from '../../lernen/fragen';
import { hash, titleOf } from '../../lernen/gliederung';
import { KIND_NAMES, MATERIAL_SUBJECTS, playable, type Card, type CardKind, type Page } from '../../lernen/material';
import type { SubjectId } from '../../lernen/typen';
import { hardlyText } from '../../ocr/ausrichtung';
import { MAX_CHARS, decodeText, fingerprint, kindOf, sameText, splitText, tidyText } from '../../ocr/dateien';
import { openPdf, type Pdf } from '../../ocr/pdf';
import { openPhoto, scanPage, type Photo, type Quad, type ScanProgress } from '../../ocr/scan';
import { readPdfPage } from '../../ocr/seite';
import { createMaterial, findMaterial, getState, setChoice, updateMaterial, useStore } from '../../vocab/store';
import { uid } from '../../vocab/text';
import { IconCamera, IconCheck, IconChevron, IconCrop, IconFile, IconInfo, IconPhoto, IconPlus, IconText, IconTrash, IconUpload } from '../icons';
import { Confirm, Screen, Sheet, num, plural, toast } from '../kit';
import { CropStep, progressText, useOcrModels } from '../parts/Foto';
import { CardForm, CardRow, DoubtLines, blankCard, leftDoubt, needsCheck } from '../parts/Frage';
import { Gaps, TopicList, gapsOf, useAnalysis } from '../parts/Stoff';
import { SubjectChips } from '../parts/Wahl';
import { back, finishWith, go, rename, wayBack } from '../router';

interface Item {
  id: string;
  name: string;
  source: Page['source'];
  status: 'wait' | 'read' | 'done' | 'error';
  note?: string;
  pct?: number | null;
  text: string;
  unsure: number;
  doubt?: string[];
  pictures?: number;
  thumb?: string;
  /** Kennung der Datei: Dieselbe Datei wird nicht zweimal gelesen */
  key?: string;
  file?: Blob;
  quad?: Quad;
  pdf?: Pdf;
  page?: number;
}

/** So viele Seiten einer PDF-Datei werden ohne Rückfrage gelesen. */
const PDF_FREE = 12;
/** Höchstens auf einmal */
const PDF_MAX = 40;
/** Erkannte Texte überstehen ein Neuladen des Tabs (Handys räumen bei wenig Speicher gern auf). */
const DRAFT = 'vocab-runner-seiten';
/** So viele Fragen zeigt die Vorschau auf einmal */
const SHOWN = 60;

type Saved = Pick<Item, 'id' | 'name' | 'source' | 'text' | 'unsure' | 'doubt' | 'pictures' | 'key' | 'page'> & { lost?: true };
/** Neues Material und Ergänzungen haben getrennte Entwürfe. `cards`: was in der Vorschau schon von Hand geändert wurde, `dropped`: was dort gelöscht wurde */
type Draft = { subject: string; id?: string; items: Saved[]; cards?: Card[]; dropped?: string[]; name?: string };
interface Edits {
  cards: Card[];
  dropped: string[];
  name: string;
}
const NO_EDITS: Edits = { cards: [], dropped: [], name: '' };

const draftKey = (id?: string) => (id ? `${DRAFT}:${id}` : DRAFT);

function loadDraft(id?: string): { items: Item[]; edits: Edits } {
  try {
    const d = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? '') as Draft;
    if (d.id === id && Array.isArray(d.items))
      return {
        items: d.items.map(({ lost, ...i }) => (lost ? { ...i, status: 'error', note: 'Das Lesen wurde unterbrochen. Füge die Datei noch einmal hinzu.' } : { ...i, status: 'done' })),
        edits: { cards: d.cards ?? [], dropped: d.dropped ?? [], name: d.name ?? '' },
      };
  } catch {
    /* kein Entwurf */
  }
  return { items: [], edits: NO_EDITS };
}
function saveDraft(subject: string, id: string | undefined, items: readonly Item[], edits: Edits) {
  try {
    if (items.length) sessionStorage.setItem(draftKey(id), JSON.stringify({ subject, id, items: items.map(({ id, name, source, text, unsure, doubt, pictures, key, page, status }) => ({ id, name, source, text, unsure, doubt, pictures, key, page, ...(status === 'done' ? {} : { lost: true as const }) })), ...edits } satisfies Draft));
    else sessionStorage.removeItem(draftKey(id));
  } catch {
    /* voll oder gesperrt: dann ohne */
  }
}

/** kleines Vorschaubild; das große Bild wird nach dem Lesen freigegeben */
function thumbOf(c: HTMLCanvasElement): string {
  const k = 200 / Math.max(c.width, c.height);
  const t = document.createElement('canvas');
  t.width = Math.max(1, Math.round(c.width * k));
  t.height = Math.max(1, Math.round(c.height * k));
  const ctx = t.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, t.width, t.height);
  return t.toDataURL('image/jpeg', 0.72);
}
const free = (c: HTMLCanvasElement) => {
  c.width = 0;
  c.height = 0;
};

const nameOf = (f: File) => f.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim();
/** „IMG_4711“, „image“, „Foto 12“ sagen nichts */
const dullName = (n: string) => !n || /^(?:img|image|bild|foto|photo|scan|pxl|dsc|screenshot|bildschirmfoto|dokument|document)?[\s\d_.:-]*$/i.test(n);

/** „Seite 3 und Seite 5“ – mehr als drei werden gezählt */
const listed = (names: readonly string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} und ${num(names.length - 2)} weitere` : names.join(names.length === 2 ? ' und ' : ', '));

export function Upload({ subject: start, id, step }: { subject: SubjectId; id?: string; step?: 'check' }) {
  const fitting = MATERIAL_SUBJECTS.includes(start) ? start : 'geschichte';
  const [subject, setSubject] = useState(fitting);
  useEffect(() => setSubject(fitting), [fitting]);
  const s = subjectOf(subject);
  const existing = findMaterial(id);
  const [draft] = useState(() => loadDraft(id));
  const [items, setItems] = useState<Item[]>(draft.items);
  const [open, setOpen] = useState<string | null>(null);
  const [crop, setCrop] = useState<{ id: string; photo: Photo; quad: Quad } | null>(null);
  const [ranges, setRanges] = useState<{ pdf: Pdf; name: string; key: string; from: number; to: number }[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [drop, setDrop] = useState(false);
  const [clearing, setClearing] = useState(false);
  const models = useOcrModels();
  const list = useRef(items);
  const busy = useRef(false);
  const alive = useRef(true);
  /** bricht nur die Seite ab, die gerade gelesen wird */
  const reading = useRef<{ id: string; ctl: AbortController } | null>(null);
  const pdfs = useRef<Pdf[]>([]);

  const put = (fn: (l: Item[]) => Item[]) => {
    if (!alive.current) return;
    list.current = fn(list.current);
    setItems(list.current);
  };
  const patch = (iid: string, p: Partial<Item>) => put((l) => l.map((i) => (i.id === iid ? { ...i, ...p } : i)));
  const remove = (ids: readonly string[]) => {
    if (reading.current && ids.includes(reading.current.id)) reading.current.ctl.abort();
    put((l) => l.filter((i) => !ids.includes(i.id)));
  };

  useEffect(() => {
    if (list.current.length) toast('Deine Seiten von eben sind noch da');
    return () => {
      alive.current = false;
      reading.current?.ctl.abort();
      for (const p of pdfs.current) p.close();
    };
  }, []);

  /** Seiten nacheinander lesen: Mehrere Bilder gleichzeitig wären zu viel für den Speicher eines Handys. */
  const work = async () => {
    if (busy.current) return;
    busy.current = true;
    while (alive.current) {
      const item = list.current.find((i) => i.status === 'wait');
      if (!item) break;
      const ctl = new AbortController();
      reading.current = { id: item.id, ctl };
      patch(item.id, { status: 'read', note: 'Wird vorbereitet …', pct: null });
      try {
        await read(item, ctl.signal);
      } catch (err) {
        if (!ctl.signal.aborted) {
          console.warn(err);
          patch(item.id, { status: 'error', note: (err as Error).message || 'Diese Seite ließ sich nicht lesen.' });
        }
      }
      reading.current = null;
    }
    busy.current = false;
  };

  const read = async (item: Item, signal: AbortSignal) => {
    const onProgress = (p: ScanProgress) => !signal.aborted && patch(item.id, { note: progressText(p), pct: p.stage === 'download' || p.stage === 'read' ? p.progress : null });
    if (item.pdf) {
      const small = await item.pdf.picture(item.page!, 200);
      patch(item.id, { thumb: thumbOf(small) });
      free(small);
      const r = await readPdfPage(item.pdf, item.page!, { signal, onProgress });
      if (!signal.aborted) patch(item.id, { ...r, status: 'done', note: undefined });
      return;
    }
    const photo = await openPhoto(item.file!);
    try {
      patch(item.id, { thumb: thumbOf(photo.canvas) });
      if (item.quad) photo.quad = item.quad;
      const r = await scanPage(photo, { signal, onProgress });
      if (!signal.aborted) patch(item.id, { status: 'done', text: r.text, unsure: r.unsure, doubt: r.doubt, note: undefined });
    } finally {
      free(photo.canvas);
    }
  };
  /** Noch einmal lesen, ohne die Datei neu auszuwählen */
  const again = (ids: readonly string[]) => {
    put((l) => l.map((i) => (ids.includes(i.id) && (i.file || i.pdf) ? { ...i, status: 'wait', note: undefined, text: '', unsure: 0, doubt: undefined } : i)));
    setOpen(null);
    void work();
  };

  const add = async (files: File[]) => {
    const bad: string[] = [];
    const fresh: Item[] = [];
    const large: typeof ranges = [];
    const blankItem = { status: 'wait' as const, text: '', unsure: 0 };
    for (const f of files) {
      try {
        const probe = kindOf(f, new Uint8Array(await f.slice(0, 1024).arrayBuffer()));
        if ('error' in probe) {
          bad.push(probe.error);
          continue;
        }
        const key = await fingerprint(f);
        const known = [...list.current, ...fresh].filter((i) => i.key === key);
        const complete = known.length > 0 && known.every((i) => i.status !== 'error');
        if (probe.kind === 'pdf') {
          const pdf = await openPdf(f);
          pdfs.current.push(pdf);
          if (pdf.pages > PDF_FREE && !known.length) large.push({ pdf, name: nameOf(f), key, from: 1, to: PDF_FREE });
          else if (pdf.pages > PDF_FREE && complete) large.push({ pdf, name: nameOf(f), key, from: Math.min(pdf.pages, Math.max(...known.map((i) => i.page ?? 1)) + 1), to: pdf.pages });
          else if (complete && known.length >= pdf.pages) bad.push(`„${f.name}“ ist schon in der Liste.`);
          // Nach einer Unterbrechung: nur nachholen, was fehlt
          else if (known.length) put((l) => l.map((i) => (i.key === key && i.status === 'error' ? { ...i, pdf, ...blankItem, note: undefined } : i)));
          else fresh.push(...pdfItems(pdf, nameOf(f), key, 1, pdf.pages));
        } else if (complete) bad.push(`„${f.name}“ ist schon in der Liste.`);
        else if (probe.kind === 'bild') {
          if (known.length) put((l) => l.map((i) => (i.key === key ? { ...i, file: f, ...blankItem, note: undefined } : i)));
          else fresh.push({ id: uid('p'), name: nameOf(f), source: 'foto', ...blankItem, file: f, key });
        } else {
          const text = decodeText(new Uint8Array(await f.arrayBuffer()));
          if (text === null) bad.push(`„${f.name}“ ist keine Textdatei, auch wenn der Name danach aussieht.`);
          else if (!text.trim()) bad.push(`„${f.name}“ enthält keinen Text.`);
          else if (text.length > MAX_CHARS) bad.push(`„${f.name}“ ist mit ${num(text.length)} Zeichen zu lang für ein Material (höchstens ${num(MAX_CHARS)}). Teile den Text zum Beispiel nach Kapiteln.`);
          else {
            if (/\ufffd/.test(text)) bad.push(`„${f.name}“: Einzelne Zeichen sind nicht lesbar. Schau im Text nach dem Zeichen „\ufffd“ oder speichere die Datei als UTF-8.`);
            fresh.push(...textItems(text, nameOf(f), key));
          }
        }
      } catch (err) {
        bad.push(`„${f.name}“: ${(err as Error).message || 'Diese Datei ließ sich nicht öffnen.'}`);
      }
      if (!alive.current) return;
    }
    setProblems(bad);
    if (large.length) setRanges((l) => [...l, ...large]);
    if (fresh.length) put((l) => [...l, ...fresh]);
    if (fresh.some((i) => i.source === 'foto')) void models.warm();
    void work();
  };
  const pdfItems = (pdf: Pdf, name: string, key: string, from: number, to: number): Item[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ id: uid('p'), name: pdf.pages > 1 ? `${name || 'PDF'} · S. ${from + i}` : name || 'PDF', source: 'pdf' as const, status: 'wait' as const, text: '', unsure: 0, pdf, key, page: from + i })).filter((x) => !list.current.some((i) => i.key === key && i.page === x.page));
  /** Lange Texte in Teile gliedern: So bleibt jede Fundstelle auffindbar */
  const textItems = (text: string, name: string, key?: string): Item[] =>
    splitText(text).map((t, i, all) => ({ id: uid('p'), name: all.length > 1 && name ? `${name} · Teil ${i + 1}` : name, source: 'text' as const, status: 'done' as const, text: t, unsure: 0, key }));

  const label = (i: Item) => (dullName(i.name) ? `Seite ${(existing?.pages.length ?? 0) + items.indexOf(i) + 1}` : i.name.slice(0, 80));
  const done = items.filter((i) => i.status === 'done' && i.text.trim());
  const working = items.some((i) => i.status === 'wait' || i.status === 'read');
  /** nicht gelesen oder ohne Text – wird überall genannt, nie still weggelassen */
  const missing = working ? [] : items.filter((i) => i.status === 'error' || !i.text.trim());
  // Vorschau, was in den Seiten steckt: erst auswerten, wenn alles gelesen ist
  const state = done.map((i) => `${i.id}:${i.text.length}:${hash(i.text)}:${label(i)}`).join('|');
  const pages = useMemo(
    () =>
      working || !done.length
        ? null
        : done.map((i): Page => ({ id: i.id, name: label(i), text: i.text, source: i.source, ...(i.unsure ? { unsure: Math.round(i.unsure * 100) / 100 } : {}), ...(i.doubt?.length ? { doubt: i.doubt } : {}), ...(i.pictures ? { pictures: i.pictures } : {}) })),
    [state, working],
  );
  /** alle Seiten des Materials, wie es nach dem Speichern aussieht */
  const all = useMemo(() => (pages ? [...(existing?.pages ?? []), ...pages] : null), [pages]);

  // Dieselbe Seite zweimal (Foto und PDF, versehentlich doppelt gewählt)? Entscheiden soll, wer hochlädt.
  const twins = useMemo(() => {
    const out = new Map<string, string>();
    pages?.forEach((p, i) => {
      const old = existing?.pages.find((x) => sameText(x.text, p.text));
      const twin = old ?? pages.slice(0, i).find((x) => sameText(x.text, p.text));
      if (twin) out.set(p.id, old ? `Schon im Material: „${twin.name}“` : `Gleicher Text wie „${twin.name}“`);
    });
    return out;
  }, [pages]);
  const materials = useStore((st) => st.materials);
  const same = useMemo(() => (existing || !pages ? null : (materials.find((m) => m.pages.length > 0 && pages.filter((p) => m.pages.some((x) => sameText(x.text, p.text))).length >= pages.length * 0.8) ?? null)), [pages, materials]);

  const a = useAnalysis(pages);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  // Änderungen aus der Vorschau überstehen eine Korrektur am Text und ein Neuladen
  const edits = useRef<Edits>(draft.edits);
  const [name, setName] = useState(draft.edits.name);
  const keep = () => saveDraft(subject, id, list.current, edits.current);
  useEffect(keep, [items, subject]);
  const change = (next: Card[], dropped?: string) => {
    setCards(next);
    edits.current = { ...edits.current, cards: next.filter((c) => c.edited || c.kind === 'eigene' || !c.on), dropped: dropped ? [...edits.current.dropped, dropped] : edits.current.dropped };
    keep();
  };
  useEffect(() => {
    setCards(null);
    if (!all || !pages) return;
    const t = setTimeout(() => {
      const fresh = existing ? renewCards(existing.cards, all, existing.pages.length, subject).slice(existing.cards.length) : makeCards(all, subject);
      setTitles(new Map(topicsOf(all).map((x) => [x.id, x.title])));
      setCards(keepEdits(edits.current.cards, fresh, new Set(edits.current.dropped)));
    }, 30);
    return () => clearTimeout(t);
  }, [all, subject]);
  const gaps = a && pages ? gapsOf(a.troubles, pages) : [];
  const kinds = useMemo(() => {
    const n = new Map<CardKind, number>();
    for (const c of cards ?? []) n.set(c.kind, (n.get(c.kind) ?? 0) + 1);
    return [...n];
  }, [cards]);
  const questions = cards?.length ?? 0;
  const words = done.reduce((n, i) => n + (i.text.match(/\S+/g)?.length ?? 0), 0);

  const [sure, setSure] = useState(false);
  const saved = useRef(false);
  const finish = () => {
    if (!all || !pages || !cards || saved.current) return;
    saved.current = true;
    saveDraft(subject, id, [], NO_EDITS);
    if (existing) {
      updateMaterial(existing.id, { pages: all, cards: [...existing.cards, ...cards], topics: topicsOf(all) });
      setChoice({ subject, materials: { ...getState().profile.choice.materials, [subject]: existing.id } });
      toast(`${plural(cards.length, 'neue Frage', 'neue Fragen')} gespeichert`);
      finishWith(upload, { name: 'material', id: existing.id });
      return;
    }
    const m = createMaterial(name.trim() || titleOf(pages), subject, pages, cards, topicsOf(pages));
    toast(`„${m.name}“ gespeichert`);
    finishWith(upload, { name: 'material', id: m.id });
  };
  const upload = { name: 'upload' as const, subject, ...(id ? { id } : {}) };
  const checking = step === 'check';
  // Vorschau ohne Seiten (Lesezeichen, Zurück nach dem Speichern): von vorn
  useEffect(() => {
    if (checking && !items.length) go(upload, true);
  }, [checking, items.length]);

  const current = items.find((i) => i.id === open);
  const range = ranges[0];
  const startCrop = async (item: Item) => {
    if (!item.file) return;
    setOpen(null);
    try {
      const photo = await openPhoto(item.file);
      setCrop({ id: item.id, photo, quad: item.quad ?? photo.quad });
    } catch (err) {
      setProblems([`${label(item)}: ${(err as Error).message || 'Dieses Bild ließ sich nicht öffnen.'}`]);
    }
  };
  /** Text aus dem Blatt übernehmen – erst beim Schließen, damit nicht jeder Buchstabe alles neu auswertet */
  const correct = (item: Item, text: string) => {
    if (text === item.text) return;
    const doubt = leftDoubt(text, item.doubt);
    patch(item.id, { text: tidyText(text), doubt: doubt.length ? doubt : undefined, unsure: doubt.length ? item.unsure : 0 });
  };

  if (crop)
    return (
      <Screen title="Ausschnitt" back={() => setCrop(null)} backLabel="Seiten">
        <CropStep
          target="den Text, der gelesen werden soll"
          photo={crop.photo}
          quad={crop.quad}
          onQuad={(quad) => setCrop({ ...crop, quad })}
          modelState={models.state}
          modelPct={models.pct}
          onRead={() => {
            free(crop.photo.canvas);
            patch(crop.id, { quad: crop.quad, status: 'wait', text: '', unsure: 0 });
            setCrop(null);
            void work();
          }}
        />
      </Screen>
    );

  if (checking && items.length)
    return (
      <Preview
        title={existing ? 'Neue Fragen prüfen' : 'Fragen prüfen'}
        cards={cards}
        pages={all ?? []}
        titles={titles}
        missing={missing.map(label)}
        name={existing ? null : name}
        suggested={pages ? titleOf(pages) : ''}
        onName={(v) => {
          setName(v);
          edits.current = { ...edits.current, name: v };
          keep();
        }}
        onChange={change}
        onBack={() => back(upload)}
        onSave={() => (same ? setSure(true) : finish())}
      >
        <Confirm open={sure} title="Noch einmal speichern?" text={same ? `Denselben Text gibt es schon als „${same.name}“ in ${subjectOf(same.subject).name}. Das vorhandene Material bleibt unverändert – du hättest es danach doppelt.` : ''} confirm="Trotzdem speichern" onConfirm={finish} onClose={() => setSure(false)} />
      </Preview>
    );

  return (
    <Screen title={existing ? 'Seiten hinzufügen' : 'Material hochladen'} {...(existing ? wayBack({ name: 'material', id: existing.id }) : wayBack({ name: 'learn', subject }, 'learn', { name: 'home' }))} class={items.length ? 'has-bar' : undefined}>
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
          void add([...(e.dataTransfer?.files ?? [])]);
        }}
      >
        <p class="subtitle">{existing ? `Neue Seiten für „${existing.name}“.` : `Buchseiten, Arbeitsblätter oder eigene Notizen für ${s.name}. Aus dem Text entstehen Fragen, die du vor dem Speichern prüfen kannst.`}</p>
        {!existing && (
          <SubjectChips
            subjects={MATERIAL_SUBJECTS}
            value={subject}
            onChange={(x) => {
              setSubject(x);
              rename({ name: 'upload', subject: x });
            }}
          />
        )}
        <div class={`add-grid upload-grid${existing ? '' : ' section-gap-sm'}`}>
          <FileButton label="Fotografieren" accept="image/*" camera onFiles={add} icon={<IconCamera />} />
          <FileButton label="Bild, PDF oder Text" accept="image/*,application/pdf,.pdf,text/plain,.txt,.md" onFiles={add} icon={<IconUpload />} />
          <button onClick={() => setTyping('')}>
            <IconText />
            Text einfügen
          </button>
        </div>
        {problems.length > 0 && (
          <div class="notice notice-error" role="alert">
            <IconInfo />
            <span>
              {problems.map((x) => (
                <span class="problem" key={x}>
                  {x}
                </span>
              ))}
            </span>
          </div>
        )}

        {items.length > 0 ? (
          <>
            <h2 class="section-title">{plural(items.length, 'Seite', 'Seiten')}</h2>
            <div class="group page-list">
              {items.map((i) => (
                <button class={`row page-row ${i.status}`} key={i.id} onClick={() => setOpen(i.id)}>
                  <Thumb item={i} />
                  <span class="row-main">
                    <span class="row-title">{label(i)}</span>
                    {i.status === 'read' || i.status === 'wait' ? (
                      <>
                        <span class="row-sub">{i.status === 'wait' ? 'Wartet' : i.note}</span>
                        {i.status === 'read' && (
                          <span class={`progress${i.pct == null ? ' indeterminate' : ''}`}>
                            <i style={`width:${Math.round((i.pct ?? 0) * 100)}%`} />
                          </span>
                        )}
                      </>
                    ) : i.status === 'error' ? (
                      <span class="row-sub bad">{i.note}</span>
                    ) : (
                      <span class={`row-sub ${i.text.trim() ? 'excerpt' : 'bad'}`}>{i.text.trim() ? i.text.replace(/\s+/g, ' ').slice(0, 150) : 'Kein Text gefunden'}</span>
                    )}
                    {twins.has(i.id) && <span class="page-unsure">{twins.get(i.id)}</span>}
                    {i.status === 'done' && !!i.text.trim() && (hardlyText(i) || i.unsure > 0.12) && <span class="page-unsure">{hardlyText(i) ? 'Nur wenig Text erkannt' : 'Teilweise schwer lesbar'} – bitte prüfen</span>}
                  </span>
                  <IconChevron />
                </button>
              ))}
            </div>
            {items.length > 1 && (
              <div class="cards-head">
                <button class="link" onClick={() => setClearing(true)}>
                  Alle Seiten entfernen
                </button>
              </div>
            )}
            {missing.length > 0 && (
              <div class="notice notice-error" role="status">
                <IconInfo />
                <span>
                  {missing.length === 1 ? `„${label(missing[0])}“ fehlt noch: Dort ließ sich kein Text lesen.` : `${num(missing.length)} Seiten fehlen noch, dort ließ sich kein Text lesen: ${listed(missing.map(label))}.`}{' '}
                  {missing.some((i) => i.file || i.pdf) && (
                    <button class="link" onClick={() => again(missing.map((i) => i.id))}>
                      Noch einmal lesen
                    </button>
                  )}
                </span>
              </div>
            )}
            {twins.size > 0 && (
              <div class="notice" role="status">
                <IconInfo />
                <span>
                  {twins.size === 1 ? 'Eine Seite ist doppelt.' : `${num(twins.size)} Seiten sind doppelt.`} Fragen dazu entstehen trotzdem nur einmal.{' '}
                  <button class="link" onClick={() => remove([...twins.keys()])}>
                    {twins.size === 1 ? 'Doppelte Seite entfernen' : 'Doppelte Seiten entfernen'}
                  </button>
                </span>
              </div>
            )}
            {same && (
              <div class="notice" role="status">
                <IconInfo />
                <span>
                  Diesen Text gibt es schon als „{same.name}“ in {subjectOf(same.subject).name}.{' '}
                  <button class="link" onClick={() => go({ name: 'material', id: same.id })}>
                    Vorhandenes öffnen
                  </button>
                </span>
              </div>
            )}
            {done.length > 0 && (
              <>
                <h2 class="section-title">Gefunden</h2>
                <div class="found">
                  {kinds.map(([k, n]) => (
                    <span class="chip" key={k}>
                      <b>{n}</b> {KIND_NAMES[k]}
                    </span>
                  ))}
                  {!working && !cards && <p class="section-note">Der Text wird ausgewertet …</p>}
                  {!kinds.length && cards && <p class="section-note">In diesem Text habe ich keine Sätze gefunden, aus denen sich Fragen bilden lassen. Ganze Sätze mit Jahreszahlen, Namen oder Erklärungen funktionieren am besten – eigene Fragen kannst du im nächsten Schritt schreiben.</p>}
                </div>
                <p class="section-note">{num(words)} Wörter gelesen. Tippe auf eine Seite, um den erkannten Text zu korrigieren.</p>
                <Gaps gaps={gaps} onPage={(p) => setOpen(pages![p].id)} />
                {a && cards && cards.length > 0 && a.facts.length > 0 && (
                  <>
                    <h2 class="section-title">Themen</h2>
                    <TopicList a={a} cards={cards} />
                  </>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <h2 class="section-title">So klappt es am besten</h2>
            <ul class="tips">
              <li>Seite flach hinlegen und gerade von oben fotografieren</li>
              <li>Sachtexte mit ganzen Sätzen ergeben die besten Fragen</li>
              <li>Mehrere Seiten auf einmal sind kein Problem</li>
            </ul>
            <p class="section-note">Fotos, PDF-Dateien und Texte bleiben auf deinem Gerät. Die Texterkennung wird einmal geladen und läuft dann direkt im Browser, auch ohne Internet.</p>
          </>
        )}
      </div>

      {items.length > 0 && (
        <div class="start-bar">
          <button class="btn btn-primary btn-lg btn-block" disabled={working || !cards} onClick={() => go({ ...upload, step: 'check' })}>
            {working ? `Seite ${items.filter((i) => i.status === 'done' || i.status === 'error').length + 1} von ${items.length} wird gelesen …` : done.length && !cards ? 'Fragen entstehen …' : !done.length ? 'Noch kein Text' : questions ? `${plural(questions, 'Frage', 'Fragen')} ansehen` : 'Weiter'}
          </button>
        </div>
      )}

      <Confirm
        open={clearing}
        title="Alle Seiten entfernen?"
        text="Der gelesene Text und deine Änderungen daran gehen verloren. Gespeichertes Material bleibt, wie es ist."
        confirm="Entfernen"
        danger
        onConfirm={() => {
          setClearing(false);
          edits.current = NO_EDITS;
          setName('');
          remove(items.map((i) => i.id));
        }}
        onClose={() => setClearing(false)}
      />

      <Sheet open={!!current} onClose={() => setOpen(null)} title={current ? label(current) : ''}>
        {current && <PageSheet key={`${current.id}-${current.status}`} item={current} onText={(t) => correct(current, t)} onClose={() => setOpen(null)} onRemove={() => (setOpen(null), remove([current.id]))} onCrop={() => void startCrop(current)} onAgain={() => again([current.id])} onReplace={(f) => (patch(current.id, { file: f, quad: undefined, key: undefined, thumb: undefined }), again([current.id]))} />}
      </Sheet>

      <Sheet open={typing !== null} onClose={() => setTyping(null)} title="Text einfügen">
        <textarea class="field page-text" autoFocus placeholder="Text aus einem Dokument, einer Webseite oder deinen Notizen …" value={typing ?? ''} aria-label="Lerntext" onInput={(e) => setTyping((e.currentTarget as HTMLTextAreaElement).value)} />
        {(typing ?? '').length > MAX_CHARS && <p class="section-note">Das sind {num((typing ?? '').length)} Zeichen – höchstens {num(MAX_CHARS)} passen in ein Material. Teile den Text zum Beispiel nach Kapiteln.</p>}
        <button
          class="btn btn-primary btn-block section-gap-sm"
          disabled={(typing ?? '').trim().length < 20 || (typing ?? '').length > MAX_CHARS}
          onClick={() => {
            const text = tidyText(typing!).trim();
            put((l) => [...l, ...textItems(text, '')]);
            setTyping(null);
          }}
        >
          Übernehmen
        </button>
      </Sheet>

      <Sheet open={!!range} onClose={() => setRanges((l) => l.slice(1))} title="Welche Seiten?">
        {range && (
          <>
            <p class="sheet-text">
              „{range.name || 'Diese Datei'}“ hat {num(range.pdf.pages)} Seiten. Wähle den Abschnitt, um den es geht – höchstens {PDF_MAX} auf einmal. Weitere Seiten kannst du danach mit derselben Datei ergänzen.
            </p>
            <div class="page-range">
              {(['from', 'to'] as const).map((end) => (
                <label key={end}>
                  {end === 'from' ? 'von' : 'bis'}
                  <input class="field" type="number" inputMode="numeric" min={1} max={range.pdf.pages} value={range[end]} onInput={(e) => setRanges(([r, ...rest]) => [{ ...r, [end]: Math.round(+(e.currentTarget as HTMLInputElement).value) }, ...rest])} />
                </label>
              ))}
            </div>
            {range.to - range.from >= PDF_MAX && <p class="section-note">Das sind {num(range.to - range.from + 1)} Seiten. Wähle höchstens {PDF_MAX} und hole den Rest danach nach.</p>}
            <button
              class="btn btn-primary btn-block"
              disabled={!(range.from >= 1 && range.to >= range.from && range.to <= range.pdf.pages && range.to - range.from < PDF_MAX)}
              onClick={() => {
                put((l) => [...l, ...pdfItems(range.pdf, range.name, range.key, range.from, range.to)]);
                setRanges((l) => l.slice(1));
                void work();
              }}
            >
              {range.to >= range.from ? `${plural(range.to - range.from + 1, 'Seite', 'Seiten')} lesen` : 'Seiten lesen'}
            </button>
          </>
        )}
      </Sheet>
    </Screen>
  );
}

/** Eine Seite: Text prüfen und verbessern, mit dem Original vergleichen, neu lesen lassen */
function PageSheet({ item, onText, onClose, onRemove, onCrop, onAgain, onReplace }: { item: Item; onText: (text: string) => void; onClose: () => void; onRemove: () => void; onCrop: () => void; onAgain: () => void; onReplace: (f: File) => void }) {
  const [text, setText] = useState(item.text);
  const [original, setOriginal] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const latest = useRef({ text, onText });
  latest.current = { text, onText };
  const busy = item.status === 'read' || item.status === 'wait';
  const poor = !busy && (item.status === 'error' || !item.text.trim() || hardlyText(item) || item.unsure > 0.12);
  // Auch beim Wegwischen des Blatts bleibt der verbesserte Text
  useEffect(() => () => latest.current.onText(latest.current.text), []);
  useEffect(() => () => void (original && URL.revokeObjectURL(original)), [original]);
  const show = async () => {
    if (original) return setOriginal(null);
    try {
      const canvas = item.pdf ? await item.pdf.picture(item.page!, 1400) : (await openPhoto(item.file!)).canvas;
      canvas.toBlob((b) => {
        free(canvas);
        if (b) setOriginal(URL.createObjectURL(b));
      }, 'image/jpeg', 0.85);
    } catch {
      toast('Das Original lässt sich gerade nicht anzeigen');
    }
  };
  return (
    <div class="page-sheet">
      {item.status === 'error' && <p class="notice notice-error">{item.note}</p>}
      {busy && <p class="sheet-text">{item.status === 'wait' ? 'Diese Seite ist noch nicht an der Reihe.' : 'Diese Seite wird gerade gelesen.'}</p>}
      {item.status === 'done' && !item.text.trim() && <p class="sheet-text">Hier war kein Text zu erkennen. Ein schärferes Foto von oben hilft oft – oder du schreibst den Text selbst.</p>}
      {original && <img class="page-original" src={original} alt="Original der Seite" />}
      {item.status === 'done' && (
        <>
          <DoubtLines lines={leftDoubt(text, item.doubt)} area={area} />
          <textarea ref={area} class="field page-text" value={text} aria-label="Erkannter Text der Seite" onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
        </>
      )}
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={onRemove}>
          <IconTrash />
          Entfernen
        </button>
        {(item.file || item.pdf) && !busy && (
          <button class="btn btn-secondary" onClick={() => void show()} aria-pressed={original ? 'true' : 'false'}>
            <IconFile />
            {original ? 'Original ausblenden' : 'Original'}
          </button>
        )}
        {item.file && !busy && (
          <button class="btn btn-secondary" onClick={onCrop}>
            <IconCrop />
            Ausschnitt
          </button>
        )}
      </div>
      {poor && (item.file || item.pdf) && (
        <div class="btn-row section-gap-sm">
          <button class="btn btn-secondary" onClick={onAgain}>
            <IconText />
            Noch einmal lesen
          </button>
          {item.file && (
            <label class="btn btn-secondary">
              <IconPhoto />
              Neues Foto
              <input
                type="file"
                accept="image/*"
                class="sr-only"
                onChange={(e) => {
                  const f = (e.currentTarget as HTMLInputElement).files?.[0];
                  if (f) onReplace(f);
                }}
              />
            </label>
          )}
        </div>
      )}
      <button class="btn btn-primary btn-block section-gap-sm" onClick={onClose}>
        <IconCheck />
        Fertig
      </button>
    </div>
  );
}

/** Vorschau: Fragen prüfen, ändern, löschen, ergänzen. Erst der Knopf unten speichert. */
function Preview(props: {
  title: string;
  cards: Card[] | null;
  pages: Page[];
  titles: ReadonlyMap<string, string>;
  /** Namen der Seiten, von denen nichts dabei ist */
  missing: readonly string[];
  /** null: Das Material hat schon einen Namen */
  name: string | null;
  suggested: string;
  onName: (v: string) => void;
  onChange: (cards: Card[], dropped?: string) => void;
  onBack: () => void;
  onSave: () => void;
  children?: ComponentChildren;
}) {
  const { pages, titles } = props;
  const cards = props.cards ?? [];
  const [edit, setEdit] = useState<Card | null>(null);
  const [limit, setLimit] = useState(SHOWN);
  const [only, setOnly] = useState(false);
  const known = !!edit && cards.some((c) => c.id === edit.id);
  const active = cards.filter(playable).length;
  const check = cards.filter(needsCheck).length;
  const shown = cards.filter((c) => !only || needsCheck(c));
  // nach Themen gruppiert, in der Reihenfolge des Materials
  const groups = new Map<string, Card[]>();
  for (const c of shown.slice(0, limit)) {
    const t = (c.topic && titles.get(c.topic)) || 'Eigene Fragen';
    groups.set(t, [...(groups.get(t) ?? []), c]);
  }
  const drop = (c: Card) => {
    props.onChange(cards.filter((x) => x.id !== c.id), c.id);
    setEdit(null);
  };
  return (
    <Screen title={props.title} back={props.onBack} backLabel="Seiten" class="has-bar">
      <p class="subtitle">{props.cards ? cards.length ? <><b>{num(active)}</b> von {plural(cards.length, 'Frage', 'Fragen')} sind ausgewählt. Noch ist nichts gespeichert.</> : 'Noch keine Fragen.' : 'Fragen entstehen …'}</p>
      {cards.some((c) => c.kind !== 'eigene') && (
        <p class="notice material-note">
          <IconInfo />
          <span>
            Die Fragen entstehen nach festen Regeln aus deinem Text. Das klappt oft, aber nicht immer. Tippe auf eine Frage, um sie zu ändern oder zu löschen.
            {check > 0 && (
              <>
                {' '}
                <button class="link" onClick={() => setOnly(!only)}>
                  {only ? 'Alle Fragen zeigen' : check === 1 ? 'Eine Frage solltest du prüfen' : `${num(check)} Fragen solltest du prüfen`}
                </button>
              </>
            )}
          </span>
        </p>
      )}
      {props.missing.length > 0 && (
        <p class="notice notice-error" role="status">
          <IconInfo />
          <span>
            Nicht dabei: {listed(props.missing)}. Dort ließ sich kein Text lesen.{' '}
            <button class="link" onClick={props.onBack}>
              Zu den Seiten
            </button>
          </span>
        </p>
      )}
      {props.name !== null && (
        <label class="label">
          Name des Materials
          <input class="field" maxLength={60} value={props.name} placeholder={props.suggested} onInput={(e) => props.onName((e.currentTarget as HTMLInputElement).value)} />
        </label>
      )}
      {[...groups].map(([title, list]) => (
        <section key={title}>
          <h2 class="section-title">{title}</h2>
          <div class="group card-list">
            {list.map((c) => (
              <CardRow key={c.id} card={c} onToggle={() => props.onChange(cards.map((x) => (x.id === c.id ? { ...x, on: !x.on } : x)))} onOpen={() => setEdit(c)} />
            ))}
          </div>
        </section>
      ))}
      {shown.length > limit && (
        <button class="btn btn-secondary btn-block section-gap-sm" onClick={() => setLimit(limit + SHOWN)}>
          Weitere {num(Math.min(SHOWN, shown.length - limit))} anzeigen
        </button>
      )}
      {props.cards && !cards.length && (
        <div class="material-hero">
          <IconInfo />
          <h3>Aus diesem Text ließen sich keine Fragen bilden</h3>
          <p>Am besten funktionieren ganze deutsche Sätze mit Jahreszahlen, Namen oder Erklärungen („Ein … ist …“). Du kannst den Text korrigieren, weitere Seiten hinzufügen oder eigene Fragen schreiben.</p>
        </div>
      )}
      <button class="btn btn-secondary btn-block section-gap-sm" onClick={() => setEdit(blankCard())}>
        <IconPlus />
        Eigene Frage
      </button>
      <div class="start-bar">
        <button class="btn btn-primary btn-lg btn-block" disabled={!props.cards || !pages.length} onClick={props.onSave}>
          <IconCheck />
          {active ? `${plural(active, 'Frage', 'Fragen')} speichern` : 'Ohne Fragen speichern'}
        </button>
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={known ? 'Frage bearbeiten' : 'Eigene Frage'}>
        {edit && (
          <CardForm
            key={edit.id}
            card={edit}
            known={known}
            pages={pages}
            topics={[...titles].map(([id, title]) => ({ id, title }))}
            others={cards}
            onSave={(c) => {
              props.onChange(known ? cards.map((x) => (x.id === c.id ? c : x)) : [...cards, c]);
              setEdit(null);
            }}
            onDelete={() => drop(edit)}
          />
        )}
      </Sheet>
      {props.children}
    </Screen>
  );
}

function Thumb({ item }: { item: Item }) {
  return <span class="page-thumb">{item.thumb ? <img src={item.thumb} alt="" /> : item.source === 'text' ? <IconText /> : <IconFile />}</span>;
}

function FileButton(props: { label: string; accept: string; camera?: boolean; icon: ComponentChildren; onFiles: (f: File[]) => void }) {
  return (
    <label>
      {props.icon}
      {props.label}
      <input
        type="file"
        accept={props.accept}
        multiple={!props.camera}
        capture={props.camera ? 'environment' : undefined}
        class="sr-only"
        onChange={(e) => {
          const input = e.currentTarget as HTMLInputElement;
          const files = [...(input.files ?? [])];
          input.value = '';
          if (files.length) void props.onFiles(files);
        }}
      />
    </label>
  );
}
