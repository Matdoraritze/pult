"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Search, Upload, Shapes } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { searchWikimedia, type ImageCandidate } from "@/lib/images/search";
import { generativeImage } from "@/lib/images/generative";
import { imageSrc } from "@/lib/slides/image-url";
import type { ImageRef, Theme } from "@/lib/slides/types";

type Candidate = ImageCandidate;

/** Resize an uploaded file in the browser and return it as a data URL (stored inline). */
async function fileToDataUrl(file: File, max = 1800): Promise<{ url: string; width: number; height: number }> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Dieses Bildformat wird nicht unterstützt."));
      i.src = src;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    const png = file.type === "image/png";
    if (!png) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return { url: png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85), width: w, height: h };
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function ImagePicker({
  open,
  onClose,
  onPick,
  initialQuery,
  theme,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (img: ImageRef) => void;
  initialQuery?: string;
  aiAvailable?: boolean;
  theme: Theme;
}) {
  const [tab, setTab] = useState<"search" | "upload" | "graphic">("search");
  const [seed, setSeed] = useState(0);
  const [q, setQ] = useState(initialQuery ?? "");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const prompt = initialQuery ?? "";

  const search = async (query: string) => {
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setResults(await searchWikimedia(query, 24));
    } catch {
      setError("Die Bildsuche ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      setError("Das Bild ist zu groß (max. 25 MB).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await fileToDataUrl(file);
      onPick({ url: r.url, provider: "upload", width: r.width, height: r.height, alt: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  // The picker is remounted per opening (see Editor), so search right away for the slide's topic.
  const autoSearched = useRef(false);
  useEffect(() => {
    if (!open || autoSearched.current || !initialQuery?.trim()) return;
    autoSearched.current = true;
    const t = setTimeout(() => void search(initialQuery), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuery]);

  const tabs = [
    { id: "search" as const, label: "Suchen", icon: <Search size={15} /> },
    { id: "upload" as const, label: "Hochladen", icon: <Upload size={15} /> },
    { id: "graphic" as const, label: "Grafik", icon: <Shapes size={15} /> },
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
              <Button type="submit" loading={busy}>
                Suchen
              </Button>
            </form>
            <p className="mt-2 text-[12px] text-ink-4">Freie Bilder von Wikimedia Commons. Urheber und Lizenz werden mit dem Bild gespeichert.</p>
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
                <p className="mt-1 text-[13px] text-ink-3">JPG, PNG oder WebP – bleibt auf deinem Gerät</p>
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
            <p className="mb-3 text-[13px] text-ink-3">Abstrakte Grafiken in den Farben deiner Vorlage – lokal erzeugt, ohne Urheberrechtsfragen.</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => {
                const g = generativeImage(`${prompt || "pult"}-${seed}-${i}`, theme);
                return (
                  <button
                    key={i}
                    onClick={() => {
                      onPick(g);
                      onClose();
                    }}
                    className="overflow-hidden rounded-[6px] ring-1 ring-line hover:ring-2 hover:ring-accent"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.url} alt="" className="aspect-[16/10] w-full object-cover" />
                  </button>
                );
              })}
            </div>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setSeed((x) => x + 1)}>
              Neue Varianten
            </Button>
          </div>
        )}
        {error ? <p className="mt-3 rounded-[8px] bg-danger-soft px-3 py-2 text-[13px] text-danger">{error}</p> : null}
      </div>
    </Dialog>
  );
}
