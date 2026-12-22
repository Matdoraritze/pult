// Foto-Import: Foto wählen → Ecken prüfen → Texterkennung auf dem Gerät → Paare prüfen und korrigieren → übernehmen.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { softHyphens } from '../../game/view/silben';
import { LOCAL_OCR_MB, fullQuad, localOcrCached, localOcrSupported, openPhoto, orderQuad, preloadLocalOcr, scanVocab, type Photo, type Quad, type ScanProgress, type ScanResult } from '../../ocr/scan';
import { htmlLang, lang } from '../../vocab/languages';
import { parseVocabText } from '../../vocab/parse';
import { addEntries, findList, useStore } from '../../vocab/store';
import type { VocabList } from '../../vocab/types';
import { IconCamera, IconCheck, IconCrop, IconInfo, IconPhoto, IconRefresh, IconSwap, IconText } from '../icons';
import { takePendingImage } from '../import-handoff';
import { Screen, num, plural, toast } from '../kit';
import { back } from '../router';

type Step = 'pick' | 'opening' | 'crop' | 'reading' | 'review' | 'error';

interface ReviewRow {
  id: number;
  term: string;
  translation: string;
  include: boolean;
  unsure: boolean;
}

export function Import(props: { id: string }) {
  const list = useStore((s) => s.lists.find((l) => l.id === props.id) ?? null);
  const [step, setStep] = useState<Step>('pick');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [error, setError] = useState('');
  const [textMode, setTextMode] = useState(false);
  const [text, setText] = useState('');
  const [modelState, setModelState] = useState<'unknown' | 'cached' | 'missing' | 'loading' | 'unsupported'>('unknown');
  const [modelPct, setModelPct] = useState(0);
  const abort = useRef<AbortController | null>(null);

  const leave = () => back(list ? { name: 'list', id: list.id } : { name: 'lists' });

  const open = async (file: File) => {
    setStep('opening');
    setError('');
    try {
      const p = await openPhoto(file);
      setPhoto(p);
      setQuad(p.quad);
      setStep('crop');
      warmModels();
    } catch (err) {
      setError((err as Error).message || 'Das Bild konnte nicht geöffnet werden.');
      setStep('error');
    }
  };

  // Modelle schon laden, während man die Ecken prüft (braucht kaum Arbeitsspeicher)
  const warmModels = async () => {
    if (!localOcrSupported()) return setModelState('unsupported');
    if (await localOcrCached()) return setModelState('cached');
    setModelState('loading');
    try {
      await preloadLocalOcr({
        onProgress: (p: { loaded?: number; total?: number }) => p.total && setModelPct(Math.round(((p.loaded ?? 0) / p.total) * 100)),
      });
      setModelState('cached');
    } catch {
      setModelState('missing');
    }
  };

  useEffect(() => {
    const f = takePendingImage();
    if (f) void open(f);
    return () => abort.current?.abort();
  }, []);

  const read = async () => {
    if (!photo || !quad || !list) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setStep('reading');
    setProgress({ stage: 'prepare', progress: null });
    try {
      const r = await scanVocab({ ...photo, quad }, { source: list.sourceLang, target: list.targetLang, signal: ctrl.signal, onProgress: setProgress });
      if (ctrl.signal.aborted) return;
      // Für Tests im Entwicklungsmodus: rohe Erkennung samt Koordinaten abrufbar
      if (import.meta.env.DEV) (window as unknown as { __lastScan: ScanResult }).__lastScan = r;
      setResult(r);
      setRows(r.extracted.pairs.map((p, i) => ({ id: i, term: p.term, translation: p.translation, include: true, unsure: p.unsure })));
      const nothing = r.extracted.pairs.length === 0;
      setTextMode(nothing && r.text.trim().length > 0);
      setText(nothing ? r.text : '');
      setStep('review');
    } catch (err) {
      if (ctrl.signal.aborted || (err as { code?: string }).code === 'aborted') {
        setStep('crop');
        return;
      }
      console.error(err);
      setError((err as Error).message || 'Die Texterkennung ist fehlgeschlagen.');
      setStep('error');
    } finally {
      if (abort.current === ctrl) abort.current = null;
    }
  };

  if (!list) {
    return (
      <Screen title="Foto importieren" back={() => back({ name: 'lists' })} backLabel="Listen">
        <div class="empty">
          <h3>Liste nicht gefunden</h3>
        </div>
      </Screen>
    );
  }

  const title = step === 'review' ? (textMode ? 'Text bearbeiten' : `${plural(rows.length, 'Vokabel', 'Vokabeln')} erkannt`) : 'Foto importieren';

  return (
    <Screen title={title} navTitle="Foto importieren" back={leave} backLabel={list.name.length > 14 ? 'Liste' : list.name}>
      {(step === 'pick' || step === 'error') && <PickStep error={step === 'error' ? error : ''} onFile={open} list={list} />}
      {step === 'opening' && <Busy text="Foto wird geöffnet …" />}
      {step === 'crop' && photo && quad && (
        <CropStep
          photo={photo}
          quad={quad}
          onQuad={setQuad}
          onRead={read}
          onOther={(f) => void open(f)}
          modelState={modelState}
          modelPct={modelPct}
        />
      )}
      {step === 'reading' && (
        <ReadingStep
          progress={progress}
          onCancel={() => {
            abort.current?.abort();
            setStep('crop');
          }}
        />
      )}
      {step === 'review' && result && (
        <ReviewStep
          list={list}
          result={result}
          rows={rows}
          setRows={setRows}
          textMode={textMode}
          setTextMode={setTextMode}
          text={text}
          setText={setText}
          onRetake={() => setStep('crop')}
          onDone={(n, skipped) => {
            toast(`${plural(n, 'Vokabel', 'Vokabeln')} hinzugefügt${skipped ? ` · ${num(skipped)} schon vorhanden` : ''}`);
            leave();
          }}
        />
      )}
    </Screen>
  );
}

function FileButtons(props: { onFile: (f: File) => void }) {
  const pick = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) props.onFile(f);
  };
  return (
    <div class="add-grid two">
      <label>
        <IconCamera />
        Foto aufnehmen
        <input type="file" accept="image/*" capture="environment" class="sr-only" onChange={pick} />
      </label>
      <label>
        <IconPhoto />
        Bild wählen
        <input type="file" accept="image/*" class="sr-only" onChange={pick} />
      </label>
    </div>
  );
}

function PickStep(props: { error: string; onFile: (f: File) => void; list: VocabList }) {
  return (
    <>
      <p class="subtitle">
        Fotografiere eine Vokabelseite aus dem Buch oder Heft. Erkannt werden {lang(props.list.sourceLang).name} und {lang(props.list.targetLang).name} – gedruckt und
        sauber geschrieben.
      </p>
      {props.error && (
        <p class="notice notice-error" role="alert">
          <IconInfo />
          <span>{props.error}</span>
        </p>
      )}
      <FileButtons onFile={props.onFile} />
      <h2 class="section-title">So klappt es am besten</h2>
      <ul class="tips">
        <li>Seite flach hinlegen, von oben fotografieren</li>
        <li>Gutes Licht, keine Schatten auf der Schrift</li>
        <li>Nur die Vokabeltabelle ins Bild – die Ecken kannst du danach anpassen</li>
      </ul>
      <p class="section-note">Das Foto verlässt dein Gerät nicht. Die Texterkennung läuft direkt im Browser.</p>
    </>
  );
}

function Busy(props: { text: string; pct?: number | null }) {
  return (
    <div class="busy" role="status" aria-live="polite">
      <div class={`progress${props.pct == null ? ' indeterminate' : ''}`}>
        <i style={`width:${Math.round((props.pct ?? 0) * 100)}%`} />
      </div>
      <p class="muted center">{props.text}</p>
    </div>
  );
}

function CropStep(props: {
  photo: Photo;
  quad: Quad;
  onQuad: (q: Quad) => void;
  onRead: () => void;
  onOther: (f: File) => void;
  modelState: string;
  modelPct: number;
}) {
  const { photo, quad } = props;
  const host = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [scale, setScale] = useState(1);
  const drag = useRef<{ i: number; id: number } | null>(null);
  const W = photo.canvas.width, H = photo.canvas.height;

  // Vorschau als verkleinertes Bild (das Original bleibt für die Erkennung unangetastet)
  const preview = useMemo(() => {
    const k = Math.min(1, 1400 / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo.canvas, 0, 0, c.width, c.height);
    c.setAttribute('aria-label', 'Foto');
    return c;
  }, [photo]);

  // Foto so groß wie möglich, aber nie höher als gut die Hälfte des Bildschirms (Knöpfe bleiben sichtbar)
  useEffect(() => {
    const el = host.current;
    const stage = el?.parentElement;
    if (!el || !stage) return;
    el.prepend(preview);
    const fit = () => {
      const cs = getComputedStyle(stage);
      const availW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const k = Math.min(availW / W, Math.max(240, innerHeight * 0.56) / H);
      el.style.width = `${Math.round(W * k)}px`;
      el.style.height = `${Math.round(H * k)}px`;
      setScale(k);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      removeEventListener('resize', fit);
      preview.remove();
    };
  }, [preview]);

  const toPhoto = (e: PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W)), Math.max(0, Math.min(H, ((e.clientY - r.top) / r.height) * H))];
  };
  const down = (i: number) => (e: PointerEvent) => {
    e.preventDefault();
    drag.current = { i, id: e.pointerId };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const q = quad.map((p) => [...p]) as Quad;
    q[d.i] = toPhoto(e);
    props.onQuad(q);
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    props.onQuad(orderQuad(quad));
  };

  const r = 13 / scale;
  const pts = quad.map((p) => p.join(',')).join(' ');
  const full = fullQuad(W, H);
  const isFull = quad.every((p, i) => p[0] === full[i][0] && p[1] === full[i][1]);

  return (
    <>
      <p class="subtitle">{photo.detected ? 'Blatt gefunden. Ziehe die Ecken, falls nötig, genau auf die Vokabeltabelle.' : 'Ziehe die Ecken auf die Vokabeltabelle – oder nimm das ganze Bild.'}</p>
      <div class="crop-stage">
        <div class="crop-inner" ref={host}>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <defs>
            <mask id="crop-mask">
              <rect x="0" y="0" width={W} height={H} fill="white" />
              <polygon points={pts} fill="black" />
            </mask>
          </defs>
          <rect x="0" y="0" width={W} height={H} fill="rgba(0,0,0,0.45)" mask="url(#crop-mask)" />
          <polygon points={pts} fill="none" stroke="#fff" stroke-width={2 / scale} />
          {quad.map((p, i) => (
            <g key={i}>
              <circle cx={p[0]} cy={p[1]} r={r * 2.2} fill="transparent" onPointerDown={down(i)} style="cursor:grab;touch-action:none" />
              <circle class="crop-handle" cx={p[0]} cy={p[1]} r={r} stroke-width={3 / scale} pointer-events="none" />
            </g>
          ))}
        </svg>
        </div>
      </div>
      <button class="btn btn-primary btn-block" onClick={props.onRead}>
        <IconText />
        Text erkennen
      </button>
      <div class="btn-row section-gap-sm">
        <button class="btn btn-secondary" onClick={() => props.onQuad(isFull && photo.detected ? photo.quad : full)}>
          <IconCrop />
          {isFull && photo.detected ? 'Gefundenes Blatt' : 'Ganzes Bild'}
        </button>
        <label class="btn btn-secondary">
          <IconPhoto />
          Neues Foto
          <input type="file" accept="image/*" class="sr-only" onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement;
            const f = input.files?.[0];
            input.value = '';
            if (f) props.onOther(f);
          }} />
        </label>
      </div>
      {props.modelState === 'loading' && (
        <p class="notice section-gap">
          <IconInfo />
          <span>
            <b>{props.modelPct >= 100 ? 'Texterkennung wird eingerichtet …' : `Texterkennung wird geladen (${props.modelPct} %).`}</b> Einmalig ca. {LOCAL_OCR_MB} MB, danach funktioniert sie auch offline.
          </span>
        </p>
      )}
      {props.modelState === 'unsupported' && (
        <p class="notice section-gap">
          <IconInfo />
          <span>Dieser Browser kann die genauere Erkennung nicht ausführen. Es wird der einfachere Ersatzweg genutzt – bitte die Ergebnisse besonders genau prüfen.</span>
        </p>
      )}
    </>
  );
}

function ReadingStep(props: { progress: ScanProgress | null; onCancel: () => void }) {
  const p = props.progress;
  const text =
    !p || p.stage === 'prepare'
      ? 'Foto wird aufbereitet …'
      : p.stage === 'download'
        ? `Texterkennung wird geladen … ${p.progress != null ? `${Math.round(p.progress * 100)} %` : ''}`
        : p.stage === 'init'
          ? 'Texterkennung startet …'
          : 'Text wird gelesen …';
  return (
    <>
      <Busy text={text} pct={p?.stage === 'download' || p?.stage === 'read' ? p.progress : null} />
      {p?.engine === 'tesseract' && <p class="section-note center">Ersatzweg aktiv – das dauert etwas länger.</p>}
      <button class="btn btn-secondary btn-block section-gap" onClick={props.onCancel}>
        Abbrechen
      </button>
    </>
  );
}

function ReviewStep(props: {
  list: VocabList;
  result: ScanResult;
  rows: ReviewRow[];
  setRows: (f: (r: ReviewRow[]) => ReviewRow[]) => void;
  textMode: boolean;
  setTextMode: (v: boolean) => void;
  text: string;
  setText: (v: string) => void;
  onRetake: () => void;
  onDone: (added: number, skipped: number) => void;
}) {
  const { list, result, rows, setRows, textMode } = props;
  const [showRaw, setShowRaw] = useState(false);
  const chosen = rows.filter((r) => r.include && r.term.trim() && r.translation.trim());
  const unsure = rows.filter((r) => r.unsure && r.include).length;
  const parsed = useMemo(() => (textMode ? parseVocabText(props.text) : []), [textMode, props.text]);
  const parsedOk = parsed.filter((p) => p.ok);
  const src = lang(list.sourceLang).name, tgt = lang(list.targetLang).name;

  const edit = (id: number, patch: Partial<ReviewRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const commit = (pairs: { term: string; translation: string }[]) => {
    const current = findList(list.id);
    if (!current) return;
    const n = addEntries(list.id, pairs);
    props.onDone(n, pairs.length - n);
  };
  const toText = () => {
    props.setText(rows.filter((r) => r.include).map((r) => `${r.term} – ${r.translation}`).join('\n') + (result.extracted.leftovers.length ? `\n${result.extracted.leftovers.join('\n')}` : ''));
    props.setTextMode(true);
  };

  if (textMode) {
    return (
      <>
        <p class="subtitle">
          {rows.length === 0 ? 'Es wurden keine eindeutigen Paare gefunden. ' : ''}Eine Vokabel pro Zeile, Wort und Übersetzung mit Bindestrich getrennt.
        </p>
        <textarea class="field import-text" value={props.text} onInput={(e) => props.setText((e.currentTarget as HTMLTextAreaElement).value)} spellcheck={false} autoCapitalize="off" aria-label="Erkannter Text" />
        {parsed.length > 0 && (
          <ul class="preview-list" aria-label="Vorschau">
            {parsed.slice(0, 120).map((p, i) => (
              <li key={i} class={p.ok ? '' : 'bad'}>
                {p.ok ? (
                  <>
                    <b lang={htmlLang(list.sourceLang)}>{softHyphens(p.term, list.sourceLang)}</b>
                    <span class="arrow">→</span>
                    <span lang={htmlLang(list.targetLang)}>{softHyphens(p.translation, list.targetLang)}</span>
                  </>
                ) : (
                  <span>„{p.term}“ – ohne Übersetzung</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {result.text.trim() === '' && <p class="notice section-gap">Auf dem Foto wurde kein Text erkannt. Versuch es mit mehr Licht oder näher an der Seite.</p>}
        <div class="sticky-bottom">
          <div class="btn-row">
            <button class="btn btn-secondary" onClick={props.onRetake}>
              <IconRefresh />
              Neu erkennen
            </button>
            <button class="btn btn-primary" disabled={!parsedOk.length} onClick={() => commit(parsedOk)}>
              {parsedOk.length ? `${num(parsedOk.length)} übernehmen` : 'Übernehmen'}
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <p class="subtitle">
        Prüfe die Einträge und korrigiere sie direkt.{unsure > 0 && <> Gelb markiert: schwer lesbar ({num(unsure)}).</>}
        {result.engine === 'tesseract' && ' (Ersatzweg Tesseract)'}
      </p>
      <div class="review-tools">
        <button
          class="btn btn-secondary btn-sm"
          onClick={() => setRows((rs) => rs.map((r) => ({ ...r, term: r.translation, translation: r.term })))}
          aria-label="Wort und Übersetzung in allen Zeilen tauschen"
        >
          <IconSwap />
          Seiten tauschen
        </button>
        <button class="btn btn-secondary btn-sm" onClick={toText}>
          <IconText />
          Als Text
        </button>
      </div>
      <div class="review-head" aria-hidden="true">
        <span />
        <span>{src}</span>
        <span>{tgt}</span>
      </div>
      <div class="group review-list">
        {rows.map((r) => (
          <div key={r.id} class={`review-row${r.unsure ? ' unsure' : ''}${r.include ? '' : ' off'}`}>
            <button class="check" role="checkbox" aria-checked={r.include ? 'true' : 'false'} aria-label={r.include ? 'Übernehmen (an)' : 'Übernehmen (aus)'} onClick={() => edit(r.id, { include: !r.include })}>
              {r.include && <IconCheck />}
            </button>
            <input class="field" value={r.term} aria-label={src} onInput={(e) => edit(r.id, { term: (e.currentTarget as HTMLInputElement).value, unsure: false })} autoCapitalize="off" spellcheck={false} />
            <input class="field" value={r.translation} aria-label={tgt} onInput={(e) => edit(r.id, { translation: (e.currentTarget as HTMLInputElement).value, unsure: false })} autoCapitalize="off" spellcheck={false} />
          </div>
        ))}
      </div>
      {(result.extracted.leftovers.length > 0 || result.text) && (
        <>
          <button class="btn btn-plain btn-block" onClick={() => setShowRaw((v) => !v)} aria-expanded={showRaw ? 'true' : 'false'}>
            {showRaw ? 'Erkannten Text ausblenden' : `Erkannten Text anzeigen${result.extracted.leftovers.length ? ` (${num(result.extracted.leftovers.length)} Zeilen ohne Paar)` : ''}`}
          </button>
          {showRaw && <pre class="raw-text">{result.text}</pre>}
        </>
      )}
      <div class="sticky-bottom">
        <div class="btn-row">
          <button class="btn btn-secondary" onClick={props.onRetake}>
            <IconRefresh />
            Neu
          </button>
          <button class="btn btn-primary" disabled={!chosen.length} onClick={() => commit(chosen)}>
            {chosen.length ? `${num(chosen.length)} übernehmen` : 'Übernehmen'}
          </button>
        </div>
      </div>
    </>
  );
}
