"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Slide, Theme } from "@/lib/slides/types";
import { setByPath } from "@/lib/slides/path";
import { newId } from "@/lib/slides/validate";

export type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict" | "offline";

interface Snapshot {
  title: string;
  slides: Slide[];
  theme: Theme;
}

export interface DeckApi {
  id: string;
  title: string;
  slides: Slide[];
  theme: Theme;
  current: number;
  setCurrent: (i: number) => void;
  save: SaveState;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  setTitle: (t: string) => void;
  setTheme: (t: Theme) => void;
  setText: (index: number, path: string, value: string) => void;
  patchSlide: (index: number, patch: Partial<Slide> | ((s: Slide) => Slide)) => void;
  replaceSlide: (index: number, s: Slide) => void;
  insertSlide: (after: number, s: Slide) => void;
  duplicateSlide: (i: number) => void;
  deleteSlide: (i: number) => void;
  moveSlide: (from: number, to: number) => void;
  applyAll: (fn: (s: Snapshot) => Snapshot) => void;
  flush: () => Promise<boolean>;
  forceSave: () => Promise<void>;
  reload: () => void;
}

export function useDeck(init: { id: string; title: string; slides: Slide[]; theme: Theme; version: number }): DeckApi {
  const [snap, setSnap] = useState<Snapshot>({ title: init.title, slides: init.slides, theme: init.theme });
  const [current, setCurrentState] = useState(0);
  const [save, setSave] = useState<SaveState>("saved");
  const version = useRef(init.version);
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const lastGroup = useRef<{ key: string; at: number } | null>(null);
  const latest = useRef(snap);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<boolean> | null>(null);
  const [hist, setHist] = useState({ past: 0, future: 0 });
  const syncHist = () => setHist({ past: past.current.length, future: future.current.length });
  useEffect(() => {
    latest.current = snap;
  }, [snap]);

  const doSave = useCallback(
    async (opts: { overwrite?: boolean } = {}): Promise<boolean> => {
      if (inflight.current) await inflight.current;
      if (!dirty.current && !opts.overwrite) return true;
      dirty.current = false;
      setSave("saving");
      const body = { title: latest.current.title, slides: latest.current.slides, theme: latest.current.theme, baseVersion: opts.overwrite ? undefined : version.current };
      const p = (async () => {
        try {
          const res = await fetch(`/api/presentations/${init.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          if (res.status === 409) {
            const d = await res.json().catch(() => ({}));
            if (d.code === "version_conflict") {
              dirty.current = true;
              setSave("conflict");
              return false;
            }
          }
          if (!res.ok) throw new Error(String(res.status));
          const d = await res.json();
          version.current = d.version;
          setSave(dirty.current ? "dirty" : "saved");
          return true;
        } catch {
          dirty.current = true;
          setSave(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
          return false;
        } finally {
          inflight.current = null;
        }
      })();
      inflight.current = p;
      return p;
    },
    [init.id],
  );

  const schedule = useCallback(() => {
    dirty.current = true;
    setSave((s) => (s === "conflict" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      doSave();
    }, 900);
  }, [doSave]);

  const commit = useCallback(
    (fn: (s: Snapshot) => Snapshot, groupKey?: string) => {
      setSnap((prev) => {
        const next = fn(prev);
        if (next === prev) return prev;
        const now = Date.now();
        const sameGroup = groupKey && lastGroup.current && lastGroup.current.key === groupKey && now - lastGroup.current.at < 1200;
        if (!sameGroup) {
          past.current.push(prev);
          if (past.current.length > 100) past.current.shift();
        }
        lastGroup.current = groupKey ? { key: groupKey, at: now } : null;
        future.current = [];
        latest.current = next;
        return next;
      });
      queueMicrotask(syncHist);
      schedule();
    },
    [schedule],
  );

  // retry failed saves; warn before leaving with unsaved changes
  useEffect(() => {
    const onOnline = () => dirty.current && doSave();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || inflight.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    const iv = setInterval(() => {
      if (dirty.current && !inflight.current && save !== "conflict") doSave();
    }, 8000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      clearInterval(iv);
    };
  }, [doSave, save]);

  const setCurrent = useCallback((i: number) => setCurrentState(() => Math.max(0, Math.min(i, latest.current.slides.length - 1))), []);

  const api: DeckApi = {
    id: init.id,
    title: snap.title,
    slides: snap.slides,
    theme: snap.theme,
    current: Math.min(current, Math.max(0, snap.slides.length - 1)),
    setCurrent,
    save,
    canUndo: hist.past > 0,
    canRedo: hist.future > 0,
    undo: () => {
      const prev = past.current.pop();
      if (!prev) return;
      future.current.push(latest.current);
      lastGroup.current = null;
      latest.current = prev;
      setSnap(prev);
      syncHist();
      schedule();
    },
    redo: () => {
      const next = future.current.pop();
      if (!next) return;
      past.current.push(latest.current);
      lastGroup.current = null;
      latest.current = next;
      setSnap(next);
      syncHist();
      schedule();
    },
    setTitle: (t) => commit((s) => ({ ...s, title: t }), "title"),
    setTheme: (t) => commit((s) => ({ ...s, theme: t })),
    setText: (index, path, value) =>
      commit((s) => {
        const slides = [...s.slides];
        if (!slides[index]) return s;
        slides[index] = setByPath(slides[index], path, value);
        return { ...s, slides };
      }, `text:${index}:${path}`),
    patchSlide: (index, patch) =>
      commit((s) => {
        const slides = [...s.slides];
        if (!slides[index]) return s;
        slides[index] = typeof patch === "function" ? patch(slides[index]) : { ...slides[index], ...patch };
        return { ...s, slides };
      }),
    replaceSlide: (index, sl) =>
      commit((s) => {
        const slides = [...s.slides];
        slides[index] = sl;
        return { ...s, slides };
      }),
    insertSlide: (after, sl) => {
      commit((s) => {
        const slides = [...s.slides];
        slides.splice(after + 1, 0, sl);
        return { ...s, slides };
      });
      setCurrentState(after + 1);
    },
    duplicateSlide: (i) => {
      commit((s) => {
        const slides = [...s.slides];
        slides.splice(i + 1, 0, { ...structuredClone(slides[i]), id: newId() });
        return { ...s, slides };
      });
      setCurrentState(i + 1);
    },
    deleteSlide: (i) => {
      if (latest.current.slides.length <= 1) return;
      commit((s) => ({ ...s, slides: s.slides.filter((_, k) => k !== i) }));
      setCurrentState((c) => Math.max(0, Math.min(c >= i ? c - 1 : c, latest.current.slides.length - 2)));
    },
    moveSlide: (from, to) => {
      if (from === to) return;
      commit((s) => {
        const slides = [...s.slides];
        const [m] = slides.splice(from, 1);
        slides.splice(to, 0, m);
        return { ...s, slides };
      });
      setCurrentState(to);
    },
    applyAll: (fn) => commit(fn),
    flush: async () => {
      if (timer.current) clearTimeout(timer.current);
      if (dirty.current) return doSave();
      if (inflight.current) return inflight.current;
      return true;
    },
    forceSave: async () => {
      dirty.current = true;
      await doSave({ overwrite: true });
    },
    reload: () => window.location.reload(),
  };
  return api;
}
