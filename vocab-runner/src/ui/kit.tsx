// Kleine, wiederverwendbare Bausteine der Oberfläche.
import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { IconBack, IconX } from './icons';

// ---------------------------------------------------------------- Seite mit Navigationsleiste

export function Screen(props: {
  title: string;
  /** Titel in der Leiste (falls kürzer als der große Titel). */
  navTitle?: string;
  back?: () => void;
  backLabel?: string;
  right?: ComponentChildren;
  large?: boolean;
  children: ComponentChildren;
  id?: string;
  class?: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const large = props.large !== false;
  return (
    <div
      class={`screen${props.class ? ` ${props.class}` : ''}`}
      id={props.id}
      onScroll={(e) => {
        const y = (e.currentTarget as HTMLElement).scrollTop;
        const s = large ? y > 40 : y > 4;
        if (s !== scrolled) setScrolled(s);
      }}
    >
      <div class="screen-inner">
        <nav class={`nav${scrolled || !large ? ' scrolled' : ''}`}>
          {props.back ? (
            <button class="nav-btn" onClick={props.back} aria-label={props.backLabel && props.backLabel !== 'Zurück' ? `Zurück zu ${props.backLabel}` : 'Zurück'}>
              <IconBack />
              <span>{props.backLabel ?? 'Zurück'}</span>
            </button>
          ) : (
            <span />
          )}
          <div class="nav-title" aria-hidden={large ? 'true' : undefined}>
            {props.navTitle ?? props.title}
          </div>
          <div class="nav-right">{props.right}</div>
        </nav>
        {large && <h1 class="large-title">{props.title}</h1>}
        {props.children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Blatt von unten (Dialog)

/** Hält das Element nach dem Schließen noch kurz im DOM, damit es animiert verschwinden kann. */
function useLingering(open: boolean, ms: number) {
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) {
      setShown(true);
      return;
    }
    const t = setTimeout(() => setShown(false), ms);
    return () => clearTimeout(t);
  }, [open, ms]);
  return open || shown;
}

export function Sheet(props: {
  open: boolean;
  onClose?: () => void;
  title?: string;
  /** false: nur über die Knöpfe im Blatt schließbar (z. B. Pause, Spielende). */
  dismissible?: boolean;
  children: ComponentChildren;
  class?: string;
}) {
  const visible = useLingering(props.open, 280);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; id: number } | null>(null);
  const dismissible = props.dismissible !== false && !!props.onClose;
  const close = () => dismissible && props.onClose?.();

  useEffect(() => {
    if (!props.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        props.onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    // Fokus ins Blatt, damit Tastatur und Bildschirmleser dort landen
    const prev = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => {
      const el = sheet.current;
      if (!el || el.contains(document.activeElement)) return;
      const auto = el.querySelector<HTMLElement>('[data-autofocus]');
      (auto ?? el).focus({ preventScroll: true });
    });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
    };
  }, [props.open, dismissible]);

  if (!visible) return null;
  const closing = !props.open;

  // Nach unten ziehen zum Schließen (am Griff bzw. Kopf)
  const onDown = (e: PointerEvent) => {
    if (!dismissible || e.button > 0) return;
    drag.current = { y: e.clientY, dy: 0, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !sheet.current) return;
    d.dy = Math.max(0, e.clientY - d.y);
    sheet.current.style.transform = `translateY(${d.dy}px)`;
    sheet.current.style.transition = 'none';
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    const el = sheet.current;
    if (!d || !el) return;
    el.style.transition = '';
    el.style.transform = '';
    if (d.dy > 90) close();
  };

  return createPortal(
    <>
      <div class={`sheet-backdrop${closing ? ' closing' : ''}`} onClick={close} />
      <div
        ref={sheet}
        class={`sheet${closing ? ' closing' : ''}${props.class ? ` ${props.class}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        tabIndex={-1}
      >
        <div class="sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div class="sheet-handle" />
        </div>
        {props.title && (
          <div class="sheet-head">
            <h2 class="sheet-title">{props.title}</h2>
            {dismissible && (
              <button class="icon-btn sheet-close" onClick={close} aria-label="Schließen">
                <IconX />
              </button>
            )}
          </div>
        )}
        {props.children}
      </div>
    </>,
    document.body,
  );
}

/** Sicherheitsabfrage, z. B. vor dem Löschen. */
export function Confirm(props: {
  open: boolean;
  title: string;
  text?: string;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.title}>
      {props.text && <p class="sheet-text">{props.text}</p>}
      <div class="stack">
        <button
          class={`btn btn-block ${props.danger ? 'btn-destructive' : 'btn-primary'}`}
          data-autofocus
          onClick={() => {
            props.onConfirm();
            props.onClose();
          }}
        >
          {props.confirm}
        </button>
        <button class="btn btn-secondary btn-block" onClick={props.onClose}>
          Abbrechen
        </button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Bedienelemente

export function Segmented<T extends string | number>(props: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div class="segmented" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === props.value ? 'true' : 'false'} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch(props: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      id={props.id}
      class="switch"
      role="switch"
      aria-checked={props.checked ? 'true' : 'false'}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    />
  );
}

/** Schieberegler 0…100 %. onDone meldet das Loslassen (z. B. für eine Hörprobe). */
export function Slider(props: { value: number; onChange: (v: number) => void; onDone?: (v: number) => void; label: string; id?: string; disabled?: boolean; before?: ComponentChildren; after?: ComponentChildren }) {
  const pct = Math.round(props.value * 100);
  const read = (e: Event) => Number((e.currentTarget as HTMLInputElement).value) / 100;
  return (
    <div class={`slider${props.disabled ? ' off' : ''}`}>
      {props.before}
      <input
        type="range"
        id={props.id}
        min={0}
        max={100}
        step={5}
        value={pct}
        disabled={props.disabled}
        style={`--v:${pct}%`}
        aria-label={props.label}
        aria-valuetext={`${pct} %`}
        onInput={(e) => props.onChange(read(e))}
        onChange={(e) => props.onDone?.(read(e))}
      />
      {props.after}
    </div>
  );
}

export function Stepper(props: { value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void; label: string }) {
  const step = props.step ?? 1;
  const set = (v: number) => props.onChange(Math.max(props.min, Math.min(props.max, v)));
  return (
    <div class="stepper" role="group" aria-label={props.label}>
      <button type="button" aria-label="Weniger" disabled={props.value <= props.min} onClick={() => set(props.value - step)}>
        −
      </button>
      <span aria-live="polite">{props.format ? props.format(props.value) : props.value}</span>
      <button type="button" aria-label="Mehr" disabled={props.value >= props.max} onClick={() => set(props.value + step)}>
        +
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Kurze Hinweise (Toast)

interface ToastData {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  ms: number;
}

let toastState: ToastData | null = null;
let toastId = 0;
const toastListeners = new Set<() => void>();

export function toast(text: string, action?: ToastData['action'], ms = 3600) {
  toastState = { id: ++toastId, text, action, ms };
  for (const l of toastListeners) l();
}

export function ToastHost() {
  const [t, setT] = useState<ToastData | null>(toastState);
  useLayoutEffect(() => {
    const on = () => setT(toastState);
    toastListeners.add(on);
    return () => void toastListeners.delete(on);
  }, []);
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => {
      if (toastState?.id === t.id) {
        toastState = null;
        setT(null);
      }
    }, t.ms);
    return () => clearTimeout(h);
  }, [t]);
  if (!t) return null;
  return (
    <div class="toast" role="status" key={t.id}>
      <span>{t.text}</span>
      {t.action && (
        <button
          onClick={() => {
            t.action!.run();
            toastState = null;
            setT(null);
          }}
        >
          {t.action.label}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Sonstiges

export function LangTag(props: { code: string; class?: string }) {
  return <span class={`lang-tag${props.class ? ` ${props.class}` : ''}`}>{props.code}</span>;
}

/** Zahl mit deutschem Tausenderpunkt. */
export const num = (n: number) => Math.round(n).toLocaleString('de-DE');

export function plural(n: number, one: string, many: string) {
  return `${num(n)} ${n === 1 ? one : many}`;
}
