// Eiswürfel-Timer: einstellen, kleiner Würfel am Rand, große Ansicht. Liegt über allen Seiten, auch über dem Spiel.
import { createPortal } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Engine } from '../../game/engine';
import { haptic } from '../../game/audio';
import { FIXED, LIMIT, RANGES, clearTimer, clockFace, fitRange, iceTimer, isOver, melted, minutesText, pauseTimer, remaining, restoreTimer, resumeTimer, setTimer, spoken, startTimer, type Timer } from '../../timer/timer';
import { IceRenderer } from '../../timer/eis';
import { GLEAM } from '../../timer/tropfen';
import { getState } from '../../vocab/store';
import { isCalm, useCalm } from '../bewegung';
import { IconCube, IconPause, IconPlay, IconX } from '../icons';
import { Segmented, Sheet, toast } from '../kit';
import { Duration } from './Zeit';

// ---------------------------------------------------------------- Was gerade offen ist

type Open = 'setup' | 'big' | null;
let open: Open = null;
/** eben gewürfelt: Die große Ansicht lässt die Zahl kurz rollen */
let rolling = false;
const listeners = new Set<() => void>();
function show(next: Open) {
  open = next;
  for (const l of listeners) l();
}
function useOpen(): Open {
  const [, force] = useState(0);
  useLayoutEffect(() => {
    const on = () => force((n) => n + 1);
    listeners.add(on);
    return () => void listeners.delete(on);
  }, []);
  return open;
}
/** Die große Ansicht verdeckt alles andere (dann bleibt z. B. das Pausenmenü darunter noch zu) */
export const useBigCube = () => useOpen() === 'big';
/** Vom Startbildschirm: läuft einer, dann ansehen, sonst einstellen */
export const openTimer = () => show(iceTimer.get().timer ? 'big' : 'setup');

// ---------------------------------------------------------------- Bild

const BACK = { light: [0.9, 0.933, 0.953], dark: [0.075, 0.133, 0.18] } as const;

/** Ohne Grafikchip: eine schlichte Zeichnung, die ebenso schmilzt */
function DrawnIce({ melt, live, gleam }: { melt: number; live: boolean; gleam: boolean }) {
  const v = 1 - melt;
  const w = 62 * v ** 0.3;
  const h = 58 * v ** 0.45;
  const pool = melt > 0.02 ? 20 + 26 * Math.sqrt(melt) : 0;
  return (
    <svg viewBox="0 0 100 100" class="ice-drawn" aria-hidden="true">
      <ellipse cx="50" cy="82" rx={pool} ry={pool * 0.22} fill="#a9cfe4" opacity=".7" />
      {live && melt > 0.02 && melt < 0.9 && [0, 1, 2].map((i) => <ellipse key={i} class="ice-drop" cx={50 + (i - 1) * w * 0.36} cy={84 - h * 0.8} rx="1.5" ry="2.3" style={`--fall:${h * 0.78}px;animation-delay:${i * -2.3}s`} />)}
      {gleam && [-0.6, -0.1, 0.35, 0.72, -0.34].map((x, i) => <ellipse key={i} class="ice-glint" cx={50 + x * pool} cy={82 + ((i % 3) - 1) * pool * 0.1} rx="4" ry="0.9" style={`animation-delay:${i * 0.32}s`} />)}
      {v > 0.01 && (
        <>
          <rect x={50 - w / 2} y={84 - h} width={w} height={h} rx={Math.min(w, h) * (0.14 + 0.36 * melt)} fill="#9fcbe6" stroke="#dff1fb" stroke-width="2" />
          <rect x={50 - w * 0.36} y={84 - h * 0.86} width={w * 0.16} height={h * 0.5} rx={w * 0.08} fill="#fff" opacity=".65" />
        </>
      )}
    </svg>
  );
}

/** Eben abgelaufene Timer, deren Glitzern noch läuft: ab wann (je Ansicht einmal, höchstens eine Minute nach dem Ablauf) */
function useGleam(timer: Timer): { current: number | null } {
  const from = useRef<number | null>(null);
  const over = isOver(timer);
  const [, done] = useState(0);
  if (!over) from.current = null;
  else if (from.current === null) from.current = !isCalm() && Date.now() - (timer.endsAt ?? 0) < 60_000 ? Date.now() : 0;
  useEffect(() => {
    if (!from.current) return;
    const t = setTimeout(() => done((n) => n + 1), GLEAM * 1000);
    return () => clearTimeout(t);
  }, [over, timer]);
  return from;
}
/** Sekunden seit Beginn des Glitzerns, null: glitzert nicht */
const gleaming = (from: number | null) => {
  const s = from ? (Date.now() - from) / 1000 : GLEAM;
  return s < GLEAM ? s : null;
};

/** Zeichnet den Würfel. live: laufend mit Tropfen, sonst nur, wenn sich die Form sichtbar geändert hat. */
function Ice({ timer, live, small }: { timer: Timer; live: boolean; small?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [plain, setPlain] = useState(false);
  const [, step] = useState(0);
  const gleam = useGleam(timer);
  const now = useRef({ timer, live });
  now.current = { timer, live };
  const wake = useRef(() => {});
  const broken = useRef(false);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let ice: IceRenderer;
    try {
      ice = new IceRenderer(c);
    } catch (err) {
      console.warn('Eiswürfel ohne WebGL', err);
      broken.current = true;
      setPlain(true);
      return;
    }
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    let raf = 0;
    let wait: ReturnType<typeof setTimeout> | null = null;
    let last = 0;
    let sharp = 1;
    const spent: number[] = [];
    const paint = (t: number) => {
      const size = c.clientWidth * Math.min(window.devicePixelRatio || 1, small ? 3 : 2);
      const night = scheme.matches;
      ice.draw({ px: Math.min(size, 720) * sharp, melt: melted(now.current.timer), time: small ? 7.3 : t / 1000, back: small ? BACK.light : night ? BACK.dark : BACK.light, shadow: small ? 0 : night ? 0.5 : 0.16, small, gleam: gleaming(gleam.current) });
      if (ice.lost) setPlain(true);
    };
    const moving = () => now.current.live || gleaming(gleam.current) !== null;
    const loop = (t: number) => {
      if (!moving()) return tick(t);
      raf = requestAnimationFrame(loop);
      // 30 Bilder je Sekunde genügen für langsame Tropfen
      if (t - last < 30) return;
      if (last) {
        spent.push(t - last);
        if (spent.length === 20) {
          // Kommt das Gerät nicht mit, wird das Bild etwas gröber statt ruckelig
          const mid = spent.sort((a, b) => a - b)[10];
          if (mid > 52 && sharp > 0.4) sharp *= 0.75;
          spent.length = 0;
        }
      }
      last = t;
      paint(t);
    };
    /** Tropfen dort stehen lassen, wo sie beim Anhalten waren */
    let still = 0;
    const tick = (t: number) => {
      raf = 0;
      last = 0;
      still = t;
      paint(t);
      // so oft, dass man die kleinen Schritte nicht sieht; angehalten oder geschmolzen ändert sich nichts mehr
      const { timer } = now.current;
      if (timer.endsAt && !isOver(timer)) wait = setTimeout(() => tick(t), Math.min(20_000, Math.max(1000, timer.total * 2.5)));
    };
    wake.current = () => {
      cancelAnimationFrame(raf);
      if (wait) clearTimeout(wait);
      raf = requestAnimationFrame(moving() ? loop : () => tick(still || performance.now()));
    };
    const on = () => document.visibilityState === 'visible' && wake.current();
    scheme.addEventListener('change', on);
    document.addEventListener('visibilitychange', on);
    return () => {
      cancelAnimationFrame(raf);
      if (wait) clearTimeout(wait);
      scheme.removeEventListener('change', on);
      document.removeEventListener('visibilitychange', on);
      ice.dispose();
    };
  }, [small, plain]);
  const over = isOver(timer);
  useEffect(() => wake.current(), [live, timer, over]);
  useEffect(() => {
    if (!plain) return;
    const t = setInterval(() => step((n) => n + 1), 2000);
    // Grafikspeicher im Hintergrund verloren (kommt auf Handys vor): beim Zurückkommen eine neue Leinwand
    const on = () => document.visibilityState === 'visible' && !broken.current && setPlain(false);
    document.addEventListener('visibilitychange', on);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', on);
    };
  }, [plain]);
  return plain ? <DrawnIce melt={melted(timer)} live={live} gleam={gleaming(gleam.current) !== null} /> : <canvas ref={canvas} class="ice" aria-hidden="true" />;
}

/** Zeichnet neu, sobald sich die Sekunde ändert; beim Ablauf genau dann */
function useSecond(timer: Timer | null, every: boolean): number {
  const [, force] = useState(0);
  const running = !!timer?.endsAt && !isOver(timer);
  useEffect(() => {
    if (!running || !timer) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      force((n) => n + 1);
      const left = remaining(timer) * 1000;
      if (left > 0) t = setTimeout(next, every ? (left % 1000) + 4 : left + 4);
    };
    next();
    // im Hintergrund gebremste Takte beim Zurückkommen sofort nachholen
    const on = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(t);
      next();
    };
    document.addEventListener('visibilitychange', on);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', on);
    };
  }, [running, timer, every]);
  return timer ? remaining(timer) : 0;
}

// ---------------------------------------------------------------- Kleiner Würfel am Rand

/** Wischen, das auf dem Würfel beginnt, gehört dem Spiel. Nur ein Tippen öffnet ihn. */
function useSwipeThrough(engine: Engine | null) {
  const from = useRef<{ x: number; y: number; swiped: boolean } | null>(null);
  const swipedAt = useRef(-1e9);
  return {
    onPointerDown: (e: PointerEvent) => {
      from.current = { x: e.clientX, y: e.clientY, swiped: false };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent) => {
      const f = from.current;
      if (!f || f.swiped) return;
      const dx = e.clientX - f.x;
      const dy = e.clientY - f.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      f.swiped = true;
      swipedAt.current = performance.now();
      if (engine?.running) engine.input(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide');
    },
    onPointerUp: () => {
      if (from.current?.swiped) swipedAt.current = performance.now();
      from.current = null;
    },
    /** Der Klick, den manche Browser nach dem Wischen noch schicken, zählt nicht */
    swiped: () => performance.now() - swipedAt.current < 350,
  };
}

export function IceCube({ engine, place }: { engine: Engine | null; place: 'spiel' | 'buehne' | 'seite' }) {
  const timer = iceTimer.use((b) => b.timer);
  const what = useOpen();
  const left = useSecond(timer, false);
  const calm = useCalm();
  const over = !!timer && left <= 0;
  const swipe = useSwipeThrough(engine);
  const [call, setCall] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  // Abgelaufen: Der Hinweis erscheint in jedem Fall einmal, Ton und Vibration nur, wenn es gerade eben passiert ist
  const heard = useRef<number | null>(null);
  useEffect(() => {
    if (!timer || !over || heard.current === timer.startedAt) return;
    heard.current = timer.startedAt;
    setCall(true);
    if (Date.now() - (timer.endsAt ?? 0) > 60_000) return;
    engine?.sfx.timeUp();
    if (getState().profile.settings.haptics) haptic([30, 90, 30]);
  }, [over, timer, engine]);
  // Der Hinweis bleibt neun Sekunden – gezählt ab dem Moment, in dem die Seite zu sehen ist. So lange steht es auch im Tab.
  useEffect(() => {
    if (!call) return;
    if (!over) return setCall(false);
    const was = document.title;
    document.title = 'Zeit ist um · Vocab Runner';
    let t: ReturnType<typeof setTimeout> | undefined;
    const seen = () => {
      if (document.visibilityState === 'visible' && !t) t = setTimeout(() => setCall(false), 9000);
    };
    seen();
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', seen);
      document.title = was;
    };
  }, [call, over]);

  const openBig = () => {
    if (swipe.swiped()) return;
    // Läuft gerade eine Runde, hält sie an: Während man auf das Eis schaut, passiert im Spiel nichts
    if (engine?.running) engine.pause();
    setCall(false);
    show('big');
  };
  return (
    <>
      {timer && what !== 'big' && (
        <button
          ref={button}
          class={`cube ${place}${over ? ' over' : ''}${call ? ' calling' : ''}${timer.endsAt ? '' : ' halted'}`}
          onPointerDown={swipe.onPointerDown}
          onPointerMove={swipe.onPointerMove}
          onPointerUp={swipe.onPointerUp}
          onPointerCancel={swipe.onPointerUp}
          onClick={openBig}
          aria-label={over ? 'Eiswürfel-Timer: Die Zeit ist um. Ansehen' : `Eiswürfel-Timer${timer.endsAt ? '' : ' (angehalten)'}: Vergrößern`}
        >
          {call && (
            <span class="cube-call" role="status">
              Zeit ist um
            </span>
          )}
          <span class="cube-ice">
            <Ice timer={timer} live={false} small />
            {!calm && !over && timer.endsAt && <i class="cube-drip" />}
            {!timer.endsAt && <IconPause class="cube-halt" />}
          </span>
        </button>
      )}
      {timer && what === 'big' && <BigCube timer={timer} />}
      <Setup open={what === 'setup'} />
    </>
  );
}

// ---------------------------------------------------------------- Große Ansicht

const at = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function BigCube({ timer }: { timer: Timer }) {
  const left = useSecond(timer, true);
  const over = left <= 0;
  const calm = useCalm();
  const panel = useRef<HTMLDivElement>(null);
  const close = () => show(null);
  const [rolled, setRolled] = useState<number | null>(null);

  // Gewürfelt: kurz rollen lassen, dann steht die Dauer fest
  useEffect(() => {
    if (!rolling || !timer.range) return;
    rolling = false;
    if (isCalm()) return;
    const [lo, hi] = timer.range;
    let n = 0;
    const roll = () => {
      if (++n > 11) return setRolled(null);
      setRolled(lo + Math.floor(Math.random() * (hi - lo + 1)));
      t = setTimeout(roll, 45 + n * 9);
    };
    let t = setTimeout(roll, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Alles darunter ist so lange nicht bedienbar, weder mit Fingern noch mit Tasten
    const app = document.getElementById('app');
    app?.setAttribute('inert', '');
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
      // Das Spiel hört auf das ganze Fenster: hier endet jede Taste
      if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopPropagation();
    };
    const stop = (e: KeyboardEvent) => e.stopPropagation();
    window.addEventListener('keydown', key, true);
    const el = panel.current!;
    el.addEventListener('keydown', stop);
    return () => {
      app?.removeAttribute('inert');
      window.removeEventListener('keydown', key, true);
      el.removeEventListener('keydown', stop);
      if (before && before !== document.body && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, []);

  const quit = () => {
    const was = clearTimer();
    close();
    if (was && !over) toast('Timer beendet', { label: 'Rückgängig', run: () => restoreTimer(was) }, 6000);
  };
  const again = () => {
    clearTimer();
    show('setup');
  };
  const total = Math.round(timer.total / 60);

  return createPortal(
    <div class="cube-view" ref={panel} role="dialog" aria-modal="true" aria-label="Eiswürfel-Timer" tabIndex={-1}>
      <button class="round-btn cube-close" onClick={close} aria-label="Schließen, der Timer läuft weiter">
        <IconX />
      </button>
      <div class="cube-stage">
        <Ice timer={timer} live={!calm && !over && !!timer.endsAt} />
      </div>
      <div class="cube-info">
        <div class={`cube-time tabular${timer.endsAt || over ? '' : ' halted'}`} role="timer" aria-label={over ? 'Die Zeit ist um' : `Noch ${spoken(left)}`}>
          {over ? 'Zeit ist um' : clockFace(left)}
        </div>
        <p class="cube-text">
          {over ? (
            <>
              {minutesText(total)} geschafft{timer.endsAt ? `, fertig seit ${at(timer.endsAt)} Uhr` : ''}.
            </>
          ) : timer.range ? (
            <>
              Gewürfelt: <b class="tabular">{minutesText(rolled ?? total)}</b> <span>(aus {minutesText(timer.range[0])} bis {minutesText(timer.range[1])})</span>
            </>
          ) : (
            <>
              Countdown: <b>{minutesText(total)}</b>
            </>
          )}
        </p>
        {!over && <p class="cube-text faint">{timer.endsAt ? `Geschmolzen um ${at(timer.endsAt)} Uhr` : 'Angehalten – das Eis wartet'}</p>}
        <div class="btn-row">
          {over ? (
            <>
              <button class="btn btn-secondary" onClick={again}>
                Noch einer
              </button>
              <button class="btn btn-primary" onClick={quit}>
                Fertig
              </button>
            </>
          ) : (
            <>
              <button class="btn btn-secondary" onClick={quit}>
                Beenden
              </button>
              <button class="btn btn-primary" onClick={() => (timer.endsAt ? pauseTimer() : resumeTimer())}>
                {timer.endsAt ? <IconPause /> : <IconPlay />}
                {timer.endsAt ? 'Pause' : 'Weiter'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------- Einstellen

function Setup({ open: on }: { open: boolean }) {
  const { mode, min, max, fixed } = iceTimer.use((b) => b);
  const range = (lo: number, hi: number, changed: 'min' | 'max') => {
    const [a, b] = fitRange(lo, hi, changed);
    setTimer({ min: a, max: b });
  };
  const start = () => {
    rolling = true;
    startTimer();
    show('big');
  };
  return (
    <Sheet open={on} onClose={() => show(null)} title="Eiswürfel-Timer" class="timer-sheet">
      <p class="sheet-text">Ein Eiswürfel schmilzt, während du lernst. Ist nur noch Wasser übrig, ist die Zeit um.</p>
      <Segmented
        label="Art des Timers"
        value={mode}
        options={[
          { value: 'zufall', label: 'Gewürfelt' },
          { value: 'fest', label: 'Feste Zeit' },
        ]}
        onChange={(m) => setTimer({ mode: m })}
      />
      {mode === 'zufall' ? (
        <>
          <div class="quick" role="group" aria-label="Schnellauswahl">
            {RANGES.map(([a, b]) => (
              <button key={`${a}-${b}`} aria-pressed={a === min && b === max ? 'true' : 'false'} onClick={() => setTimer({ min: a, max: b })}>
                {a >= 60 ? `${a / 60}–${b / 60} h` : `${a}–${b} min`}
              </button>
            ))}
          </div>
          <div class="group">
            <div class="row stackable">
              <span class="row-main row-title">Mindestens</span>
              <Duration label="Mindestens" value={min} min={LIMIT.min} max={LIMIT.max - 1} step={5} onChange={(v) => range(v, max, 'min')} />
            </div>
            <div class="row stackable">
              <span class="row-main row-title">Höchstens</span>
              <Duration label="Höchstens" value={max} min={LIMIT.min + 1} max={LIMIT.max} step={5} onChange={(v) => range(min, v, 'max')} />
            </div>
          </div>
          <p class="section-note">
            Beim Start wird eine zufällige Dauer zwischen {minutesText(min)} und {minutesText(max)} gewürfelt. Welche es ist, siehst du gleich danach; ab dann bleibt sie, wie sie ist.
          </p>
        </>
      ) : (
        <>
          <div class="quick" role="group" aria-label="Schnellauswahl">
            {FIXED.map((m) => (
              <button key={m} aria-pressed={m === fixed ? 'true' : 'false'} onClick={() => setTimer({ fixed: m })}>
                {minutesText(m)}
              </button>
            ))}
          </div>
          <div class="group">
            <div class="row stackable">
              <span class="row-main row-title">Dauer</span>
              <Duration label="Dauer" value={fixed} min={LIMIT.min} max={LIMIT.max} step={5} onChange={(v) => setTimer({ fixed: v })} />
            </div>
          </div>
        </>
      )}
      <button class="btn btn-primary btn-lg btn-block" data-autofocus onClick={start}>
        <IconCube />
        {mode === 'zufall' ? 'Würfeln und starten' : `${minutesText(fixed)} starten`}
      </button>
      <p class="section-note">Die Zeit läuft nach der Uhr deines Geräts weiter, auch bei gesperrtem Bildschirm oder geschlossener Seite. Das Signal am Ende kommt aber nur sicher, solange Vocab Runner offen im Vordergrund ist. Mehr erlauben Browser einer Website ohne Server nicht.</p>
    </Sheet>
  );
}
