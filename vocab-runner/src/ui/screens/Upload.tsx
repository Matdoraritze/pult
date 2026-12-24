// Lernmaterial hochladen: Fotos, PDF-Seiten oder Text → Text erkennen → prüfen → Fragen erstellen.
// Alles passiert auf dem Gerät. Gespeichert wird später nur der Text, nicht das Bild.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { subject as subjectOf } from '../../lernen/faecher';
import { makeCards, renewCards, topicsOf } from '../../lernen/fragen';
import { KIND_NAMES, type Card, type CardKind, type Page } from '../../lernen/material';
import type { SubjectId } from '../../lernen/typen';
import { openPdf, type Pdf } from '../../ocr/pdf';
import { fullQuad, openPhoto, scanPage, type Photo, type Quad, type ScanProgress } from '../../ocr/scan';
import { createMaterial, findMaterial, getState, setChoice, updateMaterial } from '../../vocab/store';
import { uid } from '../../vocab/text';
import { IconCamera, IconCheck, IconChevron, IconCrop, IconFile, IconInfo, IconText, IconTrash, IconUpload } from '../icons';
import { Screen, Sheet, num, plural, toast } from '../kit';
import { CropStep, progressText, useOcrModels } from '../parts/Foto';
import { Gaps, TopicList, gapsOf, useAnalysis } from '../parts/Stoff';
import { back, go } from '../router';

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

type Draft = { subject: string; id?: string; items: Pick<Item, 'id' | 'name' | 'source' | 'text' | 'unsure' | 'doubt' | 'pictures'>[] };
function loadDraft(subject: string, id?: string): Item[] {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? '') as Draft;
    if (d.subject === subject && d.id === id && Array.isArray(d.items)) return d.items.map((i) => ({ ...i, status: 'done' }));
  } catch {
    /* kein Entwurf */
  }
  return [];
}
function saveDraft(subject: string, id: string | undefined, items: Item[]) {
  try {
    const done = items.filter((i) => i.status === 'done');
    if (done.length) sessionStorage.setItem(DRAFT, JSON.stringify({ subject, id, items: done.map(({ id, name, source, text, unsure, doubt, pictures }) => ({ id, name, source, text, unsure, doubt, pictures })) } satisfies Draft));
    else sessionStorage.removeItem(DRAFT);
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

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const nameOf = (f: File) => f.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim();
/** „IMG_4711“, „image“, „Foto 12“ sagen nichts */
const dullName = (n: string) => !n || /^(?:img|image|bild|foto|photo|scan|pxl|dsc|screenshot|bildschirmfoto|dokument|document)?[\s\d_.:-]*$/i.test(n);

export function Upload({ subject, id }: { subject: SubjectId; id?: string }) {
  const s = subjectOf(subject);
  const existing = findMaterial(id);
  const [items, setItems] = useState<Item[]>(() => loadDraft(subject, id));
  const [open, setOpen] = useState<string | null>(null);
  const [crop, setCrop] = useState<{ id: string; photo: Photo; quad: Quad } | null>(null);
  const [range, setRange] = useState<{ pdf: Pdf; name: string; from: number; to: number } | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [drop, setDrop] = useState(false);
  const models = useOcrModels();
  const list = useRef(items);
  const busy = useRef(false);
  const abort = useRef(new AbortController());
  const pdfs = useRef<Pdf[]>([]);

  const put = (fn: (l: Item[]) => Item[]) => {
    list.current = fn(list.current);
    setItems(list.current);
  };
  const patch = (iid: string, p: Partial<Item>) => put((l) => l.map((i) => (i.id === iid ? { ...i, ...p } : i)));

  useEffect(() => {
    if (list.current.length) toast('Deine Seiten von eben sind noch da');
    return () => {
      abort.current.abort();
      for (const p of pdfs.current) p.close();
    };
  }, []);
  useEffect(() => saveDraft(subject, id, items), [items]);

  /** Seiten nacheinander lesen: Mehrere Bilder gleichzeitig wären zu viel für den Speicher eines Handys. */
  const work = async () => {
    if (busy.current) return;
    busy.current = true;
    const { signal } = abort.current;
    for (;;) {
      const item = list.current.find((i) => i.status === 'wait');
      if (!item || signal.aborted) break;
      patch(item.id, { status: 'read', note: 'Wird vorbereitet …', pct: null });
      try {
        await read(item, signal);
      } catch (err) {
        if (signal.aborted) break;
        console.warn(err);
        patch(item.id, { status: 'error', note: (err as Error).message || 'Diese Seite ließ sich nicht lesen.' });
      }
    }
    busy.current = false;
  };

  const read = async (item: Item, signal: AbortSignal) => {
    const onProgress = (p: ScanProgress) => !signal.aborted && patch(item.id, { note: progressText(p), pct: p.stage === 'download' || p.stage === 'read' ? p.progress : null });
    let photo: Photo;
    let source = item.source;
    if (item.pdf) {
      const small = await item.pdf.picture(item.page!, 200);
      patch(item.id, { thumb: thumbOf(small) });
      free(small);
      const { text, pictures } = await item.pdf.text(item.page!);
      if (signal.aborted) return;
      if (text) {
        patch(item.id, { status: 'done', source: 'pdf', text, unsure: 0, pictures, note: undefined });
        return;
      }
      const canvas = await item.pdf.picture(item.page!, 2400);
      photo = { canvas, quad: fullQuad(canvas.width, canvas.height), detected: false };
      source = 'scan';
    } else {
      photo = await openPhoto(item.file!);
      patch(item.id, { thumb: thumbOf(photo.canvas) });
      if (item.quad) photo.quad = item.quad;
    }
    try {
      const r = await scanPage(photo, { signal, onProgress });
      if (signal.aborted) return;
      patch(item.id, { status: 'done', source, text: r.text, unsure: r.unsure, doubt: r.doubt, note: undefined });
    } finally {
      free(photo.canvas);
    }
  };

  const add = async (files: File[]) => {
    setError('');
    const fresh: Item[] = [];
    for (const f of files) {
      if (isPdf(f)) {
        try {
          const pdf = await openPdf(f);
          pdfs.current.push(pdf);
          if (pdf.pages > PDF_FREE) setRange({ pdf, name: nameOf(f), from: 1, to: PDF_FREE });
          else fresh.push(...pdfItems(pdf, nameOf(f), 1, pdf.pages));
        } catch (err) {
          setError(`${f.name}: ${(err as Error).message}`);
        }
      } else if (f.type.startsWith('image/') || /\.(?:jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(f.name)) {
        fresh.push({ id: uid('p'), name: nameOf(f), source: 'foto', status: 'wait', text: '', unsure: 0, file: f });
      } else if (/\.(?:txt|md)$/i.test(f.name) || f.type.startsWith('text/')) {
        fresh.push({ id: uid('p'), name: nameOf(f), source: 'text', status: 'done', text: await f.text(), unsure: 0 });
      } else setError(`„${f.name}“ kann ich nicht lesen. Möglich sind Bilder, PDF- und Textdateien.`);
    }
    if (!fresh.length) return;
    put((l) => [...l, ...fresh]);
    if (fresh.some((i) => i.source === 'foto')) void models.warm();
    void work();
  };
  const pdfItems = (pdf: Pdf, name: string, from: number, to: number): Item[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ id: uid('p'), name: pdf.pages > 1 ? `${name || 'PDF'} · S. ${from + i}` : name || 'PDF', source: 'pdf' as const, status: 'wait' as const, text: '', unsure: 0, pdf, page: from + i }));

  const done = items.filter((i) => i.status === 'done' && i.text.trim());
  const working = items.some((i) => i.status === 'wait' || i.status === 'read');
  // Vorschau, was in den Seiten steckt: erst auswerten, wenn alles gelesen ist
  const state = done.map((i) => `${i.id}:${i.text.length}:${i.text.slice(-40)}`).join('|');
  const pages = useMemo(
    () =>
      working || !done.length
        ? null
        : done.map(({ id, source, text, unsure, doubt, pictures, name }): Page => {
            const own = dullName(name) ? `Seite ${(existing?.pages.length ?? 0) + items.findIndex((i) => i.id === id) + 1}` : name.slice(0, 80);
            return { id, name: own, text, source, ...(unsure ? { unsure: Math.round(unsure * 100) / 100 } : {}), ...(doubt?.length ? { doubt } : {}), ...(pictures ? { pictures } : {}) };
          }),
    [state, working],
  );
  const a = useAnalysis(pages);
  const [cards, setCards] = useState<Card[] | null>(null);
  useEffect(() => {
    setCards(null);
    if (!pages) return;
    const id = setTimeout(() => setCards(makeCards(pages, subject)), 30);
    return () => clearTimeout(id);
  }, [pages]);
  const gaps = a && pages ? gapsOf(a.troubles, pages) : [];
  const kinds = useMemo(() => {
    const n = new Map<CardKind, number>();
    for (const c of cards ?? []) n.set(c.kind, (n.get(c.kind) ?? 0) + 1);
    return [...n];
  }, [cards]);
  const questions = kinds.reduce((n, [, k]) => n + k, 0);
  const words = done.reduce((n, i) => n + (i.text.match(/\S+/g)?.length ?? 0), 0);

  const finish = () => {
    if (!pages || !cards) return;
    put(() => []);
    saveDraft(subject, id, []);
    if (existing) {
      const all = [...existing.pages, ...pages];
      const cards = renewCards(existing.cards, all, existing.pages.length, subject);
      updateMaterial(existing.id, { pages: all, cards, topics: topicsOf(all) });
      setChoice({ subject, materials: { ...getState().profile.choice.materials, [subject]: existing.id } });
      toast(`${plural(cards.length - existing.cards.length, 'neue Frage', 'neue Fragen')}`);
      go({ name: 'material', id: existing.id }, true);
      return;
    }
    const m = createMaterial(titleFor(pages), subject, pages, cards, topicsOf(pages));
    go({ name: 'material', id: m.id }, true);
  };

  const current = items.find((i) => i.id === open);
  const startCrop = async (item: Item) => {
    if (!item.file) return;
    setOpen(null);
    const photo = await openPhoto(item.file);
    setCrop({ id: item.id, photo, quad: item.quad ?? photo.quad });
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

  return (
    <Screen title={existing ? 'Seiten hinzufügen' : 'Material hochladen'} back={() => back(existing ? { name: 'material', id: existing.id } : { name: 'learn', subject })} backLabel={existing ? 'Fragen' : s.name} class={items.length ? 'has-bar' : undefined}>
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
        <p class="subtitle">{existing ? `Neue Seiten für „${existing.name}“.` : `Buchseiten, Arbeitsblätter oder eigene Notizen für ${s.name}. Aus dem Text entstehen Fragen, die du vor dem Start prüfen kannst.`}</p>
        <div class="add-grid upload-grid">
          <FileButton label="Fotografieren" accept="image/*" camera onFiles={add} icon={<IconCamera />} />
          <FileButton label="Bilder oder PDF" accept="image/*,application/pdf,.pdf,text/plain" onFiles={add} icon={<IconUpload />} />
          <button onClick={() => setTyping('')}>
            <IconText />
            Text einfügen
          </button>
        </div>
        {error && (
          <p class="notice notice-error" role="alert">
            <IconInfo />
            <span>{error}</span>
          </p>
        )}

        {items.length > 0 ? (
          <>
            <h2 class="section-title">{plural(items.length, 'Seite', 'Seiten')}</h2>
            <div class="group page-list">
              {items.map((i) => (
                <button class={`row page-row ${i.status}`} key={i.id} onClick={() => setOpen(i.id)} disabled={i.status === 'read'}>
                  <Thumb item={i} />
                  <span class="row-main">
                    <span class="row-title">{dullName(i.name) ? `Seite ${(existing?.pages.length ?? 0) + items.indexOf(i) + 1}` : i.name}</span>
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
                      <span class="row-sub excerpt">{i.text.trim() ? i.text.replace(/\s+/g, ' ').slice(0, 150) : 'Kein Text gefunden'}</span>
                    )}
                    {i.status === 'done' && i.unsure > 0.12 && <span class="page-unsure">Teilweise schwer lesbar – bitte prüfen</span>}
                  </span>
                  {i.status === 'done' && i.text.trim() ? <IconChevron /> : null}
                </button>
              ))}
            </div>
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
                  {!kinds.length && cards && <p class="section-note">In diesem Text habe ich keine Sätze gefunden, aus denen sich Fragen bilden lassen. Ganze Sätze mit Jahreszahlen, Namen oder Erklärungen funktionieren am besten – eigene Fragen kannst du im nächsten Schritt ergänzen.</p>}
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
          <button class="btn btn-primary btn-lg btn-block" disabled={working || !cards} onClick={finish}>
            {working ? `Seite ${items.filter((i) => i.status === 'done' || i.status === 'error').length + 1} von ${items.length} wird gelesen …` : done.length && !cards ? 'Fragen entstehen …' : questions ? `${plural(questions, 'Frage', 'Fragen')} ansehen` : 'Weiter'}
          </button>
        </div>
      )}

      <Sheet open={!!current && current.status !== 'read'} onClose={() => setOpen(null)} title={current && !dullName(current.name) ? current.name : 'Erkannter Text'}>
        {current && (
          <div class="page-sheet">
            {current.status === 'error' && <p class="notice notice-error">{current.note}</p>}
            {current.status === 'done' && (
              <textarea class="field page-text" value={current.text} aria-label="Erkannter Text der Seite" onInput={(e) => patch(current.id, { text: (e.currentTarget as HTMLTextAreaElement).value, unsure: 0, doubt: undefined })} />
            )}
            <div class="btn-row">
              <button
                class="btn btn-secondary"
                onClick={() => {
                  put((l) => l.filter((i) => i.id !== current.id));
                  setOpen(null);
                }}
              >
                <IconTrash />
                Entfernen
              </button>
              {current.file && (
                <button class="btn btn-secondary" onClick={() => void startCrop(current)}>
                  <IconCrop />
                  Ausschnitt
                </button>
              )}
            </div>
            <button class="btn btn-primary btn-block section-gap-sm" onClick={() => setOpen(null)}>
              <IconCheck />
              Fertig
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={typing !== null} onClose={() => setTyping(null)} title="Text einfügen">
        <textarea class="field page-text" autoFocus placeholder="Text aus einem Dokument, einer Webseite oder deinen Notizen …" value={typing ?? ''} aria-label="Lerntext" onInput={(e) => setTyping((e.currentTarget as HTMLTextAreaElement).value)} />
        <button
          class="btn btn-primary btn-block section-gap-sm"
          disabled={(typing ?? '').trim().length < 20}
          onClick={() => {
            const text = typing!.trim();
            put((l) => [...l, { id: uid('p'), name: '', source: 'text', status: 'done', text, unsure: 0 }]);
            setTyping(null);
          }}
        >
          Übernehmen
        </button>
      </Sheet>

      <Sheet open={!!range} onClose={() => setRange(null)} title="Welche Seiten?">
        {range && (
          <>
            <p class="sheet-text">
              „{range.name || 'Diese Datei'}“ hat {num(range.pdf.pages)} Seiten. Wähle den Abschnitt, um den es geht – höchstens {PDF_MAX} auf einmal.
            </p>
            <div class="page-range">
              <label>
                von
                <input class="field" type="number" inputMode="numeric" min={1} max={range.pdf.pages} value={range.from} onInput={(e) => setRange({ ...range, from: Math.round(+(e.currentTarget as HTMLInputElement).value) })} />
              </label>
              <label>
                bis
                <input class="field" type="number" inputMode="numeric" min={1} max={range.pdf.pages} value={range.to} onInput={(e) => setRange({ ...range, to: Math.round(+(e.currentTarget as HTMLInputElement).value) })} />
              </label>
            </div>
            <button
              class="btn btn-primary btn-block"
              disabled={!(range.from >= 1 && range.to >= range.from && range.to <= range.pdf.pages && range.to - range.from < PDF_MAX)}
              onClick={() => {
                put((l) => [...l, ...pdfItems(range.pdf, range.name, range.from, range.to)]);
                setRange(null);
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

/** Name des Materials: erste Überschrift, sonst Dateiname, sonst Datum */
function titleFor(pages: Page[]): string {
  const head = pages[0]?.text.split('\n').find((l) => l.trim())?.trim() ?? '';
  if (head.length >= 4 && head.length <= 48 && !/[.!?;,:]$/.test(head) && /\p{L}{3}/u.test(head)) return head.replace(/^\d+(?:\.\d+)*\.?\s+/, '');
  if (!/^Seite \d+$/.test(pages[0]?.name ?? '')) return pages[0].name.replace(/ · S\. \d+$/, '');
  return `Material vom ${new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`;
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
