"use client";

// Optional sync with the user's own Pult server (one-time hardware, e.g. a
// Raspberry Pi). Last-writer-wins per item; deletions travel as tombstones.
import { allDecksRaw, allTemplatesRaw, getMeta, putRaw, setMeta, type StoredDeck, type StoredTemplate } from "../local/store";

export interface SyncConfig {
  serverUrl: string;
  token: string;
  user: { email: string; name: string };
  /** device clock: highest local updatedAt already pushed */
  lastPush: number;
  /** server clock: changes received up to this server time */
  lastPull: number;
  /** wall time of the last successful sync (display only) */
  lastSync: number;
}

const KEY = "sync";

export async function getSyncConfig(): Promise<SyncConfig | null> {
  return (await getMeta<SyncConfig>(KEY).catch(() => undefined)) ?? null;
}

async function call<T>(base: string, path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const url = base.replace(/\/+$/, "") + path;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}), ...(init.headers ?? {}) },
    });
  } catch {
    throw new Error("Der Server ist nicht erreichbar. Prüfe die Adresse und ob der Server läuft.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Serverfehler ${res.status}`);
  return data as T;
}

export function normalizeServerUrl(input: string) {
  let u = input.trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  return u.replace(/\/+$/, "");
}

export async function signIn(serverUrl: string, mode: "login" | "register", body: { email: string; password: string; name?: string }) {
  const base = normalizeServerUrl(serverUrl);
  const r = await call<{ token: string; user: { email: string; name: string } }>(base, mode === "login" ? "/api/login" : "/api/register", { method: "POST", body: JSON.stringify(body) });
  const cfg: SyncConfig = { serverUrl: base, token: r.token, user: r.user, lastPush: 0, lastPull: 0, lastSync: 0 };
  await setMeta(KEY, cfg);
  return cfg;
}

export async function signOut() {
  const cfg = await getSyncConfig();
  if (cfg) await call(cfg.serverUrl, "/api/logout", { method: "POST", token: cfg.token }).catch(() => {});
  await setMeta(KEY, null);
}

let running: Promise<{ pushed: number; pulled: number }> | null = null;
let pulling = false;
export const isPulling = () => pulling;

export async function syncNow(): Promise<{ pushed: number; pulled: number }> {
  if (running) return running;
  running = (async () => {
    const cfg = await getSyncConfig();
    if (!cfg) return { pushed: 0, pulled: 0 };
    const [decks, templates] = await Promise.all([allDecksRaw(), allTemplatesRaw()]);
    const changedDecks = decks.filter((d) => d.updatedAt > (cfg.lastPush ?? 0));
    const changedTemplates = templates.filter((t) => t.updatedAt > (cfg.lastPush ?? 0));
    const pushMark = Math.max(cfg.lastPush ?? 0, ...changedDecks.map((d) => d.updatedAt), ...changedTemplates.map((t) => t.updatedAt));
    const r = await call<{ now: number; decks: StoredDeck[]; templates: StoredTemplate[] }>(cfg.serverUrl, "/api/sync", {
      method: "POST",
      token: cfg.token,
      body: JSON.stringify({ since: cfg.lastPull ?? 0, decks: changedDecks, templates: changedTemplates }),
    });
    const localD = new Map(decks.map((d) => [d.id, d]));
    const localT = new Map(templates.map((t) => [t.id, t]));
    const inD = (r.decks ?? []).filter((d) => !localD.has(d.id) || localD.get(d.id)!.updatedAt < d.updatedAt);
    const inT = (r.templates ?? []).filter((t) => !localT.has(t.id) || localT.get(t.id)!.updatedAt < t.updatedAt);
    pulling = true;
    try {
      await putRaw("decks", inD);
      await putRaw("templates", inT);
    } finally {
      pulling = false;
    }
    await setMeta(KEY, { ...cfg, lastPush: pushMark, lastPull: r.now, lastSync: Date.now() });
    return { pushed: changedDecks.length + changedTemplates.length, pulled: inD.length + inT.length };
  })();
  try {
    return await running;
  } finally {
    running = null;
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Debounced background sync after local changes (no-op when not signed in). */
export function scheduleSync(delay = 4000) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    syncNow().catch(() => {});
  }, delay);
}
