"use client";

// Local-first storage in IndexedDB. Everything stays on the user's device;
// an optional sync server can mirror it (see src/lib/sync).
import type { GenerationSettings, Slide, Theme } from "../slides/types";

export interface StoredDeck {
  id: string;
  title: string;
  prompt?: string;
  theme: Theme;
  slides: Slide[];
  settings: GenerationSettings;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface StoredTemplate {
  id: string;
  name: string;
  description?: string;
  theme: Theme;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

const DB_NAME = "pult";
const DB_VERSION = 1;
let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("decks")) db.createObjectStore("decks", { keyPath: "id" });
      if (!db.objectStoreNames.contains("templates")) db.createObjectStore("templates", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Datenbank ist blockiert – bitte andere Pult-Tabs schließen."));
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        const r = fn(s);
        t.oncomplete = () => resolve(r ? (r.result as T) : (undefined as T));
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error ?? new Error("Transaktion abgebrochen"));
      }),
  );
}

// ---- change notifications (same tab + other tabs) ----
type Listener = (kind: "decks" | "templates", id?: string) => void;
const listeners = new Set<Listener>();
let channel: BroadcastChannel | null = null;
function bc() {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel("pult-store");
    channel.onmessage = (e) => listeners.forEach((l) => l(e.data.kind, e.data.id));
  }
  return channel;
}
function notify(kind: "decks" | "templates", id?: string) {
  listeners.forEach((l) => l(kind, id));
  bc()?.postMessage({ kind, id });
}
export function subscribe(l: Listener): () => void {
  bc();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function newUuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// ---- decks ----
export async function listDecks(): Promise<StoredDeck[]> {
  const all = await tx<StoredDeck[]>("decks", "readonly", (s) => s.getAll());
  return all.filter((d) => !d.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDeck(id: string): Promise<StoredDeck | null> {
  const d = await tx<StoredDeck | undefined>("decks", "readonly", (s) => s.get(id));
  return d && !d.deleted ? d : null;
}

export async function putDeck(deck: StoredDeck, opts: { silent?: boolean; keepTimestamp?: boolean } = {}) {
  const d = opts.keepTimestamp ? deck : { ...deck, updatedAt: Date.now() };
  await tx("decks", "readwrite", (s) => s.put(d));
  if (!opts.silent) notify("decks", deck.id);
  return d;
}

export async function createDeck(partial: Omit<StoredDeck, "id" | "createdAt" | "updatedAt">): Promise<StoredDeck> {
  const now = Date.now();
  const deck: StoredDeck = { ...partial, id: newUuid(), createdAt: now, updatedAt: now };
  await putDeck(deck, { keepTimestamp: true });
  return deck;
}

export async function deleteDeck(id: string) {
  const d = await tx<StoredDeck | undefined>("decks", "readonly", (s) => s.get(id));
  if (!d) return;
  // keep a tombstone so a sync server learns about the deletion
  await tx("decks", "readwrite", (s) => s.put({ ...d, deleted: true, slides: [], updatedAt: Date.now() }));
  notify("decks", id);
}

export async function duplicateDeck(id: string): Promise<StoredDeck | null> {
  const d = await getDeck(id);
  if (!d) return null;
  return createDeck({ title: `${d.title} (Kopie)`.slice(0, 200), prompt: d.prompt, theme: d.theme, slides: structuredClone(d.slides), settings: d.settings });
}

// ---- templates ----
export async function listTemplates(): Promise<StoredTemplate[]> {
  const all = await tx<StoredTemplate[]>("templates", "readonly", (s) => s.getAll());
  return all.filter((t) => !t.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getTemplate(id: string): Promise<StoredTemplate | null> {
  const t = await tx<StoredTemplate | undefined>("templates", "readonly", (s) => s.get(id));
  return t && !t.deleted ? t : null;
}

export async function saveTemplate(input: { id?: string; name: string; description?: string; theme: Theme }): Promise<StoredTemplate> {
  const now = Date.now();
  const existing = input.id ? await getTemplate(input.id) : null;
  const id = existing?.id ?? newUuid();
  const t: StoredTemplate = {
    id,
    name: input.name.slice(0, 60),
    description: input.description?.slice(0, 300),
    theme: { ...input.theme, id, name: input.name.slice(0, 60) },
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await tx("templates", "readwrite", (s) => s.put(t));
  notify("templates", id);
  return t;
}

export async function deleteTemplate(id: string) {
  const t = await tx<StoredTemplate | undefined>("templates", "readonly", (s) => s.get(id));
  if (!t) return;
  await tx("templates", "readwrite", (s) => s.put({ ...t, deleted: true, updatedAt: Date.now() }));
  notify("templates", id);
}

// ---- meta (settings) ----
export async function getMeta<T>(key: string): Promise<T | undefined> {
  return tx<T | undefined>("meta", "readonly", (s) => s.get(key));
}
export async function setMeta(key: string, value: unknown) {
  await tx("meta", "readwrite", (s) => s.put(value, key));
}

// ---- raw access for sync ----
export async function allDecksRaw(): Promise<StoredDeck[]> {
  return tx<StoredDeck[]>("decks", "readonly", (s) => s.getAll());
}
export async function allTemplatesRaw(): Promise<StoredTemplate[]> {
  return tx<StoredTemplate[]>("templates", "readonly", (s) => s.getAll());
}
export async function putRaw(kind: "decks" | "templates", items: (StoredDeck | StoredTemplate)[]) {
  if (!items.length) return;
  await openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const t = db.transaction(kind, "readwrite");
        const s = t.objectStore(kind);
        items.forEach((i) => s.put(i));
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      }),
  );
  notify(kind);
}

// ---- backup ----
export interface Backup {
  app: "pult";
  version: 1;
  exportedAt: string;
  decks: StoredDeck[];
  templates: StoredTemplate[];
}

export async function exportBackup(): Promise<Blob> {
  const data: Backup = { app: "pult", version: 1, exportedAt: new Date().toISOString(), decks: await listDecks(), templates: await listTemplates() };
  return new Blob([JSON.stringify(data)], { type: "application/json" });
}

export async function importBackup(file: File): Promise<{ decks: number; templates: number }> {
  const text = await file.text();
  let data: Backup;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Die Datei ist kein gültiges Pult-Backup.");
  }
  if (data?.app !== "pult" || !Array.isArray(data.decks)) throw new Error("Die Datei ist kein gültiges Pult-Backup.");
  const decks = data.decks.filter((d) => d && typeof d.id === "string" && Array.isArray(d.slides));
  const templates = (data.templates ?? []).filter((t) => t && typeof t.id === "string" && t.theme);
  // newer version wins
  const curD = new Map((await allDecksRaw()).map((d) => [d.id, d]));
  const curT = new Map((await allTemplatesRaw()).map((t) => [t.id, t]));
  const d2 = decks.filter((d) => !curD.has(d.id) || (curD.get(d.id)!.updatedAt ?? 0) < d.updatedAt);
  const t2 = templates.filter((t) => !curT.has(t.id) || (curT.get(t.id)!.updatedAt ?? 0) < t.updatedAt);
  await putRaw("decks", d2);
  await putRaw("templates", t2);
  return { decks: d2.length, templates: t2.length };
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}

export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}
