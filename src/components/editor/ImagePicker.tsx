"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Search, Upload, Wand2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/client/api";
import { imageSrc } from "@/lib/slides/image-url";
import type { ImageRef } from "@/lib/slides/types";

interface Candidate extends ImageRef {
  thumb?: string;
}

export function ImagePicker({
  open,
  onClose,
  onPick,
  initialQuery,
  aiAvailable,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (img: ImageRef) => void;
  initialQuery?: string;
  aiAvailable: boolean;
}) {
  const [tab, setTab] = useState<"search" | "upload" | "ai">("search");
  const [q, setQ] = useState(initialQuery ?? "");
  const [kind, setKind] = useState<"stock" | "archive">("stock");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(initialQuery ?? "");
  const fileRef = useRef<HTMLInputElement>(null);

  const search = async (query: string, k = kind) => {
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ results: Candidate[] }>(`/api/images/search?q=${encodeURIComponent(query)}&kind=${k}`);
      setResults(r.results);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Die Suche ist fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (open) {
      // reset the picker whenever it opens for a (possibly different) slide
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQ(initialQuery ?? "");
      setPrompt(initialQuery ?? "");
      setResults(null);
      setError(null);
      if (initialQuery) search(initialQuery, kind);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuery]);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/assets", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Upload fehlgeschlagen");
      onPick(d.image);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    if (prompt.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ image: ImageRef }>("/api/images/generate", { body: { prompt } });
      onPick(r.image);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Das Bild konnte nicht erstellt werden.");
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: "search" as const, label: "Suchen", icon: <Search size={15} /> },
    { id: "upload" as const, label: "Hochladen", icon: <Upload size={15} /> },
    { id: "ai" as const, label: "KI-Bild", icon: <Wand2 size={15} /> },
  ];

  return (
    <Dialog open={open} onClose={onClose} title="Bild auswählen" width={860}>
      <div className="flex gap-1 border-b border-line px-4 pt-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={clsx("-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[14px]", tab === t.id ? "border-ink font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink")}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      <div className="p-5">
        {tab === "search" ? (
          <>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                search(q);
              }}
            >
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Wonach suchst du? (Englisch liefert oft mehr Treffer)"
                className="h-10 min-w-0 flex-1 rounded-[8px] border border-line-2 px-3 text-[14px] outline-none focus:border-accent focus-visible:outline-none"
                autoFocus
              />
              <div className="flex gap-2">
                <select
                  value={kind}
                  onChange={(e) => {
                    const k = e.target.value as "stock" | "archive";
                    setKind(k);
                    if (q) search(q, k);
                  }}
                  className="h-10 rounded-[8px] border border-line-2 bg-paper px-2 text-[14px]"
                  aria-label="Bildart"
                >
                  <option value="stock">Fotos</option>
                  <option value="archive">Archiv & Wissen</option>
                </select>
                <Button type="submit" loading={busy}>
                  Suchen
                </Button>
              </div>
            </form>
            <p className="mt-2 text-[12px] text-ink-4">Freie Bilder von Wikimedia Commons, Openverse und Stockfoto-Diensten. Urheber und Lizenz werden gespeichert.</p>
            <div className="mt-4 min-h-[240px]">
              {busy && !results ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="skeleton aspect-[4/3] rounded-[6px]" />
                  ))}
                </div>
              ) : results && results.length === 0 ? (
                <p className="py-12 text-center text-[14px] text-ink-3">Keine passenden Bilder gefunden. Versuche einen anderen Begriff.</p>
              ) : results ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {results.map((r, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        const ref: ImageRef = { ...r };
                        delete (ref as Candidate).thumb;
                        onPick(ref);
                        onClose();
                      }}
                      className="group relative overflow-hidden rounded-[6px] bg-canvas ring-1 ring-line hover:ring-2 hover:ring-accent"
                      title={r.credit}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageSrc(r.thumb ?? r.url)} alt={r.alt ?? ""} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-4 text-left text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                        {r.credit}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        ) : tab === "upload" ? (
          <div
            className="flex min-h-[260px] flex-col items-center justify-center rounded-[10px] border border-dashed border-line-2 bg-canvas/50 px-6 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) upload(f);
            }}
          >
            {busy ? (
              <Spinner className="h-6 w-6" />
            ) : (
              <>
                <Upload size={22} className="text-ink-3" />
                <p className="mt-3 text-[15px] font-medium">Bild hierher ziehen</p>
                <p className="mt-1 text-[13px] text-ink-3">JPG, PNG, WebP oder HEIC, bis 12 MB</p>
                <Button variant="secondary" className="mt-4" onClick={() => fileRef.current?.click()}>
                  Datei auswählen
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) upload(f);
                    e.target.value = "";
                  }}
                />
              </>
            )}
          </div>
        ) : (
          <div className="min-h-[260px]">
            {aiAvailable ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  generate();
                }}
              >
                <label className="mb-1.5 block text-[13px] font-medium text-ink-2" htmlFor="ai-prompt">
                  Beschreibe das Bild
                </label>
                <textarea
                  id="ai-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={4}
                  placeholder="z. B. Windräder auf einem Feld im Morgenlicht, Luftaufnahme"
                  className="w-full resize-none rounded-[8px] border border-line-2 p-3 text-[14px] outline-none focus:border-accent focus-visible:outline-none"
                />
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-[12px] text-ink-4">Das Bild wird neu erzeugt und in deinem Konto gespeichert.</p>
                  <Button type="submit" loading={busy}>
                    Bild erzeugen
                  </Button>
                </div>
              </form>
            ) : (
              <div className="rounded-[10px] bg-canvas p-6 text-[14px] leading-[1.6] text-ink-2">
                KI-generierte Bilder sind auf dieser Installation noch nicht aktiviert. Nutze die Bildsuche oder lade ein eigenes Bild hoch.
              </div>
            )}
          </div>
        )}
        {error ? <p className="mt-3 rounded-[8px] bg-danger-soft px-3 py-2 text-[13px] text-danger">{error}</p> : null}
      </div>
    </Dialog>
  );
}
