// Schlüssel-Wert-Speicher im Browser: IndexedDB, wenn verfügbar; sonst localStorage; in Tests nur im Speicher.

export interface KV {
  readonly kind: 'indexeddb' | 'localstorage' | 'memory';
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
  /** Der gespeicherte Text, auch wenn er sich nicht mehr lesen lässt */
  raw?(key: string): Promise<string | null>;
}

const DB_NAME = 'vocab-runner';
const STORE = 'kv';
const LS_PREFIX = 'vocab-runner:';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('IndexedDB blockiert'));
  });
}

async function openIdb(): Promise<KV> {
  let db = await openDb();
  /** Safari trennt die Verbindung manchmal, wenn die Seite lange im Hintergrund lag: neu öffnen und noch einmal versuchen */
  const retry = async <T>(act: () => Promise<T>): Promise<T> => {
    try {
      return await act();
    } catch (err) {
      if (!['InvalidStateError', 'UnknownError'].includes((err as DOMException | null)?.name ?? '')) throw err;
      db = await openDb();
      return act();
    }
  };
  const read = () => db.transaction(STORE, 'readonly').objectStore(STORE);
  /** Schreiben und gleich abschließen: So bleibt es auch erhalten, wenn die Seite im selben Moment geschlossen wird. */
  const write = (act: (s: IDBObjectStore) => void) =>
    new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
      act(tx.objectStore(STORE));
      tx.commit?.();
    });
  return {
    kind: 'indexeddb',
    get: <T>(key: string) => retry(async () => (await req(read().get(key))) as T | undefined),
    set: (key, value) => retry(() => write((s) => s.put(value, key))),
    del: (key) => retry(() => write((s) => s.delete(key))),
    keys: () => retry(async () => (await req(read().getAllKeys())).map(String)),
  };
}

function localStorageKv(): KV {
  return {
    kind: 'localstorage',
    async get<T>(key: string) {
      const raw = localStorage.getItem(LS_PREFIX + key);
      return raw == null ? undefined : (JSON.parse(raw) as T);
    },
    async set(key, value) {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    },
    async del(key) {
      localStorage.removeItem(LS_PREFIX + key);
    },
    async raw(key) {
      return localStorage.getItem(LS_PREFIX + key);
    },
    async keys() {
      const out: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(LS_PREFIX)) out.push(k.slice(LS_PREFIX.length));
      }
      return out;
    },
  };
}

export function memoryKv(): KV {
  const m = new Map<string, string>();
  return {
    kind: 'memory',
    async get<T>(key: string) {
      const raw = m.get(key);
      return raw == null ? undefined : (JSON.parse(raw) as T);
    },
    async set(key, value) {
      m.set(key, JSON.stringify(value));
    },
    async del(key) {
      m.delete(key);
    },
    async keys() {
      return [...m.keys()];
    },
  };
}

export async function openKv(): Promise<KV> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const kv = await openIdb();
      // Probe: manche Browser (z. B. ältere private Fenster) öffnen die DB, verweigern aber das Schreiben.
      await kv.set('__probe', 1);
      await kv.del('__probe');
      return kv;
    } catch {
      /* weiter mit localStorage */
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_PREFIX + '__probe', '1');
      localStorage.removeItem(LS_PREFIX + '__probe');
      return localStorageKv();
    }
  } catch {
    /* weiter im Speicher */
  }
  return memoryKv();
}
