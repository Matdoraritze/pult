// Bausteine für alles, was mit fotografierten Seiten zu tun hat: Zuschnitt, Fortschritt, Texterkennung vorladen.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LOCAL_OCR_MB, fullQuad, localOcrCached, localOcrSupported, orderQuad, preloadLocalOcr, type Photo, type Quad, type ScanProgress } from '../../ocr/scan';
import { IconCrop, IconInfo, IconPhoto, IconText } from '../icons';
import { Runway, Tip } from './Ladebild';

export type ModelState = 'unknown' | 'cached' | 'missing' | 'loading' | 'unsupported';

/** Die Modelle der Texterkennung schon laden, während noch ausgewählt oder zugeschnitten wird. */
export function useOcrModels() {
  const [state, setState] = useState<ModelState>('unknown');
  const [pct, setPct] = useState(0);
  const warm = async () => {
    if (!localOcrSupported()) return setState('unsupported');
    if (await localOcrCached()) return setState('cached');
    setState('loading');
    try {
      await preloadLocalOcr({
        onProgress: (p: { loaded?: number; total?: number }) => p.total && setPct(Math.round(((p.loaded ?? 0) / p.total) * 100)),
      });
      setState('cached');
    } catch {
      setState('missing');
    }
  };
  return { state, pct, warm };
}

/** Text zum Stand der Erkennung */
export function progressText(p: ScanProgress | null): string {
  if (!p || p.stage === 'prepare') return 'Foto wird aufbereitet …';
  if (p.stage === 'download') return `Texterkennung wird geladen … ${p.progress != null ? `${Math.round(p.progress * 100)} %` : ''}`;
  return p.stage === 'init' ? 'Texterkennung startet …' : 'Text wird gelesen …';
}

export function Busy(props: { text: string; pct?: number | null }) {
  return (
    <div class="busy" role="status" aria-live="polite">
      <Runway />
      {props.pct != null && (
        <div class="progress">
          <i style={`width:${Math.round(props.pct * 100)}%`} />
        </div>
      )}
      <p class="muted center">{props.text}</p>
      <Tip />
    </div>
  );
}

export function CropStep(props: {
  /** worauf die Ecken sollen: „die Vokabeltabelle“ */
  target: string;
  photo: Photo;
  quad: Quad;
  onQuad: (q: Quad) => void;
  onRead: () => void;
  onOther?: (f: File) => void;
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
      <p class="subtitle">{photo.detected ? `Blatt gefunden. Ziehe die Ecken, falls nötig, genau auf ${props.target}.` : `Ziehe die Ecken auf ${props.target} – oder nimm das ganze Bild.`}</p>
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
        {props.onOther && (
        <label class="btn btn-secondary">
          <IconPhoto />
          Neues Foto
          <input type="file" accept="image/*" class="sr-only" onChange={(e) => {
            const input = e.currentTarget as HTMLInputElement;
            const f = input.files?.[0];
            input.value = '';
            if (f) props.onOther!(f);
          }} />
        </label>
        )}
      </div>
      {props.modelState === 'loading' && (
        <p class="notice section-gap">
          <IconInfo />
          <span>
            <b>{props.modelPct >= 100 ? 'Texterkennung wird eingerichtet …' : `Texterkennung wird geladen (${props.modelPct} %).`}</b> Einmalig ca. {LOCAL_OCR_MB} MB, danach funktioniert sie auch offline.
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

export function ReadingStep(props: { progress: ScanProgress | null; onCancel: () => void }) {
  const p = props.progress;
  return (
    <>
      <Busy text={progressText(p)} pct={p?.stage === 'download' || p?.stage === 'read' ? p.progress : null} />
      {p?.engine === 'tesseract' && <p class="section-note center">Ersatzweg aktiv – das dauert etwas länger.</p>}
      <button class="btn btn-secondary btn-block section-gap" onClick={props.onCancel}>
        Abbrechen
      </button>
    </>
  );
}
