// Eigenständige kleine Ablagen neben dem Spielstand: Ghosts, Lernreise, Würfeltimer.
// Jede hat eine Fassungsnummer und prüft beim Laden, was sie bekommt. Was sich nicht lesen lässt, wird zur Seite gelegt
// („<schlüssel>.defekt“) und nie gelöscht; die Ablage beginnt dann leer, statt die Seite abstürzen zu lassen.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { KV } from './kv';

interface Def<T> {
  key: string;
  version: number;
  empty: () => T;
  /** Gespeichertes prüfen und auf den heutigen Stand bringen. null: nicht zu gebrauchen */
  clean: (raw: unknown, version: number) => T | null;
  /** Sicherung einspielen: aus dem eigenen Stand und dem der Datei wird einer */
  merge: (mine: T, theirs: T) => T;
  /** Enthält nichts, was verloren gehen könnte */
  isEmpty: (v: T) => boolean;
}

export interface Shelf<T> {
  readonly key: string;
  get(): T;
  set(next: T): void;
  /** Ausschnitt für die Oberfläche; zeichnet nur neu, wenn er sich ändert */
  use<S>(select: (v: T) => S): S;
  subscribe(fn: () => void): () => void;
}

interface Inner {
  def: Def<unknown>;
  value: unknown;
  dirty: boolean;
  tell(): void;
}

const MAX_ASIDE = 9;
/** Beim letzten Laden sicher beiseitegelegt */
const kept = new Set<string>();
const all = new Map<string, Inner>();
let kv: KV | null = null;
let queued = false;

export function shelf<T>(def: Def<T>): Shelf<T> {
  const listeners = new Set<() => void>();
  const me: Inner = { def: def as Def<unknown>, value: def.empty(), dirty: false, tell: () => listeners.forEach((l) => l()) };
  all.set(def.key, me);
  const get = () => me.value as T;
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };
  return {
    key: def.key,
    get,
    subscribe,
    set(next) {
      me.value = next;
      me.dirty = true;
      if (!queued) {
        queued = true;
        queueMicrotask(() => void flushShelves());
      }
      me.tell();
    },
    use<S>(select: (v: T) => S): S {
      const [, force] = useState(0);
      const sel = useRef(select);
      sel.current = select;
      const last = useRef<S>(select(get()));
      last.current = select(get());
      useLayoutEffect(() => {
        const check = () => {
          const v = sel.current(get());
          if (Object.is(v, last.current)) return;
          last.current = v;
          force((n) => n + 1);
        };
        const off = subscribe(check);
        check();
        return off;
      }, []);
      return last.current;
    },
  };
}

// ---------------------------------------------------------------- Hat das Speichern geklappt?

const failing = new Set<string>();
let onSaves: (bad: boolean) => void = () => {};
/** Wird gerufen, sobald etwas nicht gespeichert werden konnte (true) und wenn wieder alles gesichert ist (false). */
export const watchSaves = (fn: (bad: boolean) => void) => void (onSaves = fn);
export function noteSave(key: string, ok: boolean) {
  const before = failing.size > 0;
  if (ok) failing.delete(key);
  else failing.add(key);
  if (failing.size > 0 !== before || !ok) onSaves(failing.size > 0);
}

/** Meldet, was gerade geschrieben wurde – für andere offene Tabs */
let onWritten: (keys: readonly string[]) => void = () => {};
export const watchWrites = (fn: (keys: readonly string[]) => void) => void (onWritten = fn);
export const noteWritten = (keys: readonly string[]) => onWritten(keys);

/** Unlesbares unter „<schlüssel>.defekt“ aufheben (ein zweiter Fund überschreibt den ersten nicht). */
export async function setAside(store: KV, key: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value ?? null);
  kept.delete(key);
  try {
    // Frühere Schäden bleiben liegen: Der nächste bekommt eine Nummer
    for (let n = 1; n <= MAX_ASIDE; n++) {
      const place = `${key}${n > 1 ? `.${n}` : ''}.defekt`;
      const there = await store.get(place);
      if (there !== undefined && JSON.stringify(there) !== text) continue;
      if (there === undefined) await store.set(place, value ?? null);
      kept.add(key);
      return;
    }
  } catch (err) {
    console.warn('Beschädigter Eintrag ließ sich nicht aufheben', key, err);
  }
}

/**
 * Einen Eintrag lesen und prüfen. Ein Lesefehler der Datenbank wird weitergereicht: Dann ist nichts über den Inhalt
 * bekannt, und mit einem leeren Stand weiterzumachen, würde ihn beim nächsten Speichern überschreiben.
 */
export async function readChecked<T>(store: KV, key: string, ok: (v: unknown) => boolean, damaged: string[]): Promise<T | undefined> {
  let v: unknown;
  try {
    v = await store.get(key);
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
    await setAside(store, key, await store.raw?.(key));
    damaged.push(key);
    return undefined;
  }
  if (v === undefined || ok(v)) return v as T | undefined;
  await setAside(store, key, v);
  damaged.push(key);
  return undefined;
}

/** Beim Start alle Ablagen laden. Gibt die Schlüssel zurück, die nicht zu lesen waren. */
export async function loadShelves(store: KV): Promise<string[]> {
  kv = store;
  const damaged: string[] = [];
  failing.clear();
  for (const [key, s] of all) {
    s.dirty = false;
    s.value = s.def.empty();
    const box = await readChecked<{ v: number; data: unknown }>(store, key, (x) => !!x && typeof x === 'object' && typeof (x as { v?: unknown }).v === 'number', damaged);
    if (box) {
      let got: unknown = null;
      try {
        // Von einer neueren Fassung geschrieben: nicht raten, sondern aufheben
        got = box.v <= s.def.version ? s.def.clean(box.data, box.v) : null;
      } catch (err) {
        console.warn('Ablage nicht lesbar', key, err);
      }
      if (got === null) {
        await setAside(store, key, box);
        damaged.push(key);
      } else s.value = got;
    }
    // Aufgehoben: Die Ablage beginnt neu. Hat das nicht geklappt, bleibt alles liegen, bis jemand etwas ändert.
    if (damaged.includes(key)) s.dirty = kept.has(key);
    s.tell();
  }
  return damaged;
}

export async function flushShelves(): Promise<void> {
  queued = false;
  if (!kv) return;
  const store = kv;
  await Promise.all(
    [...all].map(async ([key, s]) => {
      if (!s.dirty) return;
      s.dirty = false;
      try {
        await store.set(key, { v: s.def.version, data: s.value });
        noteSave(key, true);
        noteWritten([key]);
      } catch (err) {
        s.dirty = true;
        noteSave(key, false);
        console.warn('Speichern fehlgeschlagen', key, err);
      }
    }),
  );
}

/** Ein anderer Tab hat diese Ablage geändert: seinen Stand übernehmen. Was hier noch ungesichert ist, geht vor. */
export async function reloadShelf(key: string): Promise<void> {
  const s = all.get(key);
  if (!s || !kv || s.dirty) return;
  try {
    const box = await kv.get<{ v: number; data: unknown }>(key);
    if (!box || typeof box !== 'object' || s.dirty || box.v !== s.def.version) return;
    const got = s.def.clean(box.data, box.v);
    if (got === null) return;
    s.value = got;
    s.tell();
  } catch (err) {
    console.warn('Ablage nicht lesbar', key, err);
  }
}

export const shelvesEmpty = () => [...all.values()].every((s) => s.def.isEmpty(s.value));

/** Für die Sicherungsdatei */
export function exportShelves(): Record<string, { v: number; data: unknown }> {
  return Object.fromEntries([...all].filter(([, s]) => !s.def.isEmpty(s.value)).map(([key, s]) => [key, { v: s.def.version, data: s.value }]));
}

export function importShelves(v: unknown): void {
  if (!v || typeof v !== 'object') return;
  for (const [key, s] of all) {
    const box = (v as Record<string, { v?: unknown; data?: unknown } | undefined>)[key];
    if (!box || typeof box.v !== 'number' || box.v > s.def.version) continue;
    try {
      const got = s.def.clean(box.data, box.v);
      if (got === null) continue;
      s.value = s.def.merge(s.value, got);
    } catch (err) {
      console.warn('Teil der Sicherung nicht lesbar', key, err);
      continue;
    }
    s.dirty = true;
    s.tell();
  }
  void flushShelves();
}
