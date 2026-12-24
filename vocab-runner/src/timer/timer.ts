// Eiswürfel-Timer: gewürfelte Dauer aus einem Bereich oder fester Countdown. Gerechnet wird mit der Uhr, nicht mit
// Bildern oder Takten – deshalb stimmt die Zeit auch nach Tabwechsel, Sperre oder erneutem Öffnen.
import { shelf } from '../vocab/ablage';

export type TimerMode = 'zufall' | 'fest';

export interface Timer {
  mode: TimerMode;
  /** gewürfelt aus (Minuten) */
  range: [number, number] | null;
  /** ganze Dauer in Sekunden, steht mit dem Start fest */
  total: number;
  startedAt: number;
  /** läuft bis …; null: angehalten */
  endsAt: number | null;
  /** Rest in Sekunden, solange angehalten */
  left: number | null;
}

export interface TimerBook {
  mode: TimerMode;
  /** Minuten */
  min: number;
  max: number;
  fixed: number;
  timer: Timer | null;
}

/** Grenzen in Minuten */
export const LIMIT = { min: 1, max: 12 * 60 } as const;
export const RANGES: readonly [number, number][] = [
  [10, 30],
  [30, 60],
  [60, 120],
  [60, 240],
];
export const FIXED: readonly number[] = [15, 25, 45, 90];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const minutes = (v: unknown, other: number) => clamp(Math.round(num(v) ?? other), LIMIT.min, LIMIT.max);

/** Kleinster und größter Wert passen immer zusammen: Der eben geänderte gilt, der andere weicht aus. */
export function fitRange(min: number, max: number, changed: 'min' | 'max'): [number, number] {
  let lo = clamp(Math.round(min), LIMIT.min, LIMIT.max - 1);
  let hi = clamp(Math.round(max), LIMIT.min + 1, LIMIT.max);
  if (lo >= hi) {
    if (changed === 'min') hi = lo + 1;
    else lo = hi - 1;
  }
  return [lo, hi];
}

/** Eine Dauer aus dem Bereich, jede ganze Minute gleich wahrscheinlich, beide Grenzen eingeschlossen */
export const draw = ([min, max]: readonly [number, number], random: () => number = Math.random) => min + Math.min(max - min, Math.floor(random() * (max - min + 1)));

export function cleanTimer(v: unknown): Timer | null {
  const t = v as Partial<Timer> | null;
  if (!t || typeof t !== 'object') return null;
  const total = num(t.total);
  if (!total || total > LIMIT.max * 60) return null;
  const range = Array.isArray(t.range) && num(t.range[0]) && num(t.range[1]) ? fitRange(t.range[0], t.range[1], 'max') : null;
  const endsAt = num(t.endsAt) || null;
  const left = num(t.left);
  if (!endsAt && left === null) return null;
  return { mode: t.mode === 'fest' || !range ? 'fest' : 'zufall', range, total, startedAt: num(t.startedAt) ?? 0, endsAt, left: endsAt ? null : Math.min(total, left!) };
}

export const iceTimer = shelf<TimerBook>({
  key: 'wuerfel',
  version: 1,
  empty: () => ({ mode: 'zufall', min: 60, max: 240, fixed: 25, timer: null }),
  clean(raw) {
    const b = raw as Partial<TimerBook> | null;
    if (!b || typeof b !== 'object') return null;
    const timer = cleanTimer(b.timer);
    if (b.timer && !timer) return null;
    const [min, max] = fitRange(minutes(b.min, 60), minutes(b.max, 240), 'max');
    return { mode: b.mode === 'fest' ? 'fest' : 'zufall', min, max, fixed: minutes(b.fixed, 25), timer };
  },
  // Ein laufender Timer gehört zu diesem Gerät, nicht in eine Sicherung von gestern
  merge: (mine) => mine,
  isEmpty: () => true,
});

/** Rest in Sekunden. Verstellte Uhren können den Rest nie größer machen als die ganze Dauer. */
export const remaining = (t: Timer, now = Date.now()) => clamp(t.endsAt === null ? (t.left ?? 0) : (t.endsAt - now) / 1000, 0, t.total);
export const isOver = (t: Timer, now = Date.now()) => remaining(t, now) <= 0;
/** 0 frisch, 1 geschmolzen */
export const melted = (t: Timer, now = Date.now()) => 1 - remaining(t, now) / t.total;

const put = (patch: Partial<TimerBook>) => iceTimer.set({ ...iceTimer.get(), ...patch });

export const setTimer = (patch: Partial<Omit<TimerBook, 'timer'>>) => put(patch);

export function startTimer(now = Date.now(), random: () => number = Math.random): Timer {
  const { mode, min, max, fixed } = iceTimer.get();
  const range: [number, number] | null = mode === 'zufall' ? [min, max] : null;
  const total = (range ? draw(range, random) : fixed) * 60;
  const timer: Timer = { mode, range, total, startedAt: now, endsAt: now + total * 1000, left: null };
  put({ timer });
  return timer;
}

export function pauseTimer(now = Date.now()) {
  const { timer } = iceTimer.get();
  if (timer?.endsAt && !isOver(timer, now)) put({ timer: { ...timer, endsAt: null, left: remaining(timer, now) } });
}

export function resumeTimer(now = Date.now()) {
  const { timer } = iceTimer.get();
  if (timer && !timer.endsAt && timer.left) put({ timer: { ...timer, endsAt: now + timer.left * 1000, left: null } });
}

/** Beenden oder wegräumen. Gibt ihn zurück, damit man es sich noch anders überlegen kann. */
export function clearTimer(): Timer | null {
  const { timer } = iceTimer.get();
  if (timer) put({ timer: null });
  return timer;
}
export const restoreTimer = (timer: Timer) => {
  if (!iceTimer.get().timer) put({ timer });
};

/** „1:04:09“, „12:30“ – angefangene Sekunden zählen noch */
export function clockFace(sec: number): string {
  const s = Math.ceil(sec - 1e-6);
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}

/** „2 h 37 min“ */
export const minutesText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`);

/** Dasselbe zum Vorlesen */
export function spoken(sec: number): string {
  const m = Math.ceil(sec / 60);
  if (sec < 60) return `${Math.ceil(sec)} Sekunden`;
  const h = Math.floor(m / 60);
  const parts = [h ? `${h} ${h === 1 ? 'Stunde' : 'Stunden'}` : '', m % 60 ? `${m % 60} ${m % 60 === 1 ? 'Minute' : 'Minuten'}` : ''];
  return parts.filter(Boolean).join(' ');
}
