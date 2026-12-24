// Steuerung: Wischen (Touch/Maus/Stift) und Tastatur. Aktionen feuern sofort beim Erreichen der Schwelle,
// nicht erst beim Loslassen – das fühlt sich auf dem Handy verzögerungsfrei an.
import type { Action } from './runner';

export interface InputOptions {
  onAction(a: Action): void;
  /** Tippen oder Klicken ohne Wischen, Eingabetaste */
  onTap(): void;
  onPause(): void;
}

/** Länger gehalten gilt nicht mehr als Tippen */
const TAP_MS = 700;

export class Controls {
  private start: { id: number; x: number; y: number; at: number; fired: Set<Action> } | null = null;
  private off: (() => void)[] = [];
  enabled = true;

  constructor(private el: HTMLElement, private opts: InputOptions) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, type: K | string, fn: (e: never) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, o);
      this.off.push(() => t.removeEventListener(type, fn as EventListener, o));
    };
    on(el, 'pointerdown', (e: PointerEvent) => this.down(e), { passive: false });
    on(el, 'pointermove', (e: PointerEvent) => this.move(e), { passive: false });
    on(el, 'pointerup', (e: PointerEvent) => this.up(e));
    on(el, 'pointercancel', (e: PointerEvent) => this.up(e, true));
    // iOS: Scrollen/Zoomen im Spiel sicher verhindern
    on(el, 'touchmove', (e: TouchEvent) => e.preventDefault(), { passive: false });
    on(el, 'touchstart', (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    on(el, 'gesturestart', (e: Event) => e.preventDefault(), { passive: false });
    on(el, 'contextmenu', (e: Event) => e.preventDefault());
    on(window, 'keydown', (e: KeyboardEvent) => this.key(e));
  }

  private threshold() {
    return Math.max(16, Math.min(window.innerWidth, window.innerHeight) * 0.04);
  }

  private down(e: PointerEvent) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* egal */
    }
    this.start = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), fired: new Set() };
  }

  private move(e: PointerEvent) {
    const s = this.start;
    if (!s || s.id !== e.pointerId || !this.enabled) return;
    e.preventDefault();
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const th = this.threshold();
    if (Math.max(Math.abs(dx), Math.abs(dy)) < th) return;
    const a: Action = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide';
    // pro Berührung jede Richtung höchstens einmal (z. B. erst links, dann hoch in einem Zug)
    if (!s.fired.has(a)) {
      s.fired.add(a);
      this.opts.onAction(a);
    }
    s.x = e.clientX;
    s.y = e.clientY;
  }

  private up(e: PointerEvent, cancelled = false) {
    const s = this.start;
    if (s?.id !== e.pointerId) return;
    this.start = null;
    // Tippen: kurz berührt und nicht gewischt. Wer den Finger lange liegen lässt, ruht nur aus.
    if (!cancelled && this.enabled && !s.fired.size && performance.now() - s.at < TAP_MS) this.opts.onTap();
  }

  private key(e: KeyboardEvent) {
    if (e.repeat || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    // nicht, wenn gerade ein Eingabefeld den Fokus hat
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const k = e.key;
    if (k === 'Escape' || k === 'p' || k === 'P') {
      this.opts.onPause();
      e.preventDefault();
      return;
    }
    if (!this.enabled) return;
    if (k === 'Enter') {
      // Knöpfe der Oberfläche behalten ihre Eingabetaste
      if (t?.closest?.('button, a')) return;
      e.preventDefault();
      this.opts.onTap();
      return;
    }
    const map: Record<string, Action> = {
      ArrowLeft: 'left',
      a: 'left',
      A: 'left',
      ArrowRight: 'right',
      d: 'right',
      D: 'right',
      ArrowUp: 'jump',
      w: 'jump',
      W: 'jump',
      ' ': 'jump',
      ArrowDown: 'slide',
      s: 'slide',
      S: 'slide',
    };
    const a = map[k];
    if (!a) return;
    e.preventDefault();
    this.opts.onAction(a);
  }

  dispose() {
    for (const f of this.off) f();
    this.off = [];
  }
}
