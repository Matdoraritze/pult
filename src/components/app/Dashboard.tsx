"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Copy, MoreHorizontal, Play, Search, Trash2, CircleAlert } from "lucide-react";
import { CreateBox, type UserTemplate } from "@/components/create/CreateBox";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { Popover, MenuItem } from "@/components/ui/Popover";
import { Dialog } from "@/components/ui/Dialog";
import { Button, Spinner } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/client/api";
import { relativeTime } from "@/lib/client/time";
import type { Slide, Theme } from "@/lib/slides/types";

export interface DeckSummary {
  id: string;
  title: string;
  theme: Theme;
  status: "ready" | "generating" | "failed";
  updatedAt: string;
  slideCount: number;
  firstSlide: Slide | null;
}

export function Dashboard({ userName, decks: initial, templates, initialThemeId }: { userName: string; decks: DeckSummary[]; templates: UserTemplate[]; initialThemeId?: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [decks, setDecks] = useState(initial);
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<DeckSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? decks.filter((d) => d.title.toLowerCase().includes(t)) : decks;
  }, [decks, q]);
  const first = userName.split(" ")[0];

  const duplicate = async (d: DeckSummary) => {
    try {
      const r = await api<{ id: string }>(`/api/presentations/${d.id}/duplicate`, { method: "POST" });
      toast("Kopie erstellt", "success");
      setDecks((xs) => [{ ...d, id: r.id, title: `${d.title} (Kopie)`, updatedAt: new Date().toISOString() }, ...xs]);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Kopieren fehlgeschlagen", "error");
    }
  };
  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api(`/api/presentations/${toDelete.id}`, { method: "DELETE" });
      setDecks((xs) => xs.filter((x) => x.id !== toDelete.id));
      toast("Präsentation gelöscht", "success");
      setToDelete(null);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Löschen fehlgeschlagen", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-24 sm:px-6">
      <section className="mx-auto max-w-[780px] pb-14 pt-10 sm:pt-14">
        <h1 className="mb-6 text-center text-[28px] font-semibold tracking-[-0.03em] sm:text-[34px]">
          {decks.length ? `Was präsentierst du als Nächstes, ${first}?` : `Willkommen, ${first}. Welche Präsentation möchtest du erstellen?`}
        </h1>
        <CreateBox authed userTemplates={templates} autoFocus={decks.length === 0 || !!initialThemeId} initialThemeId={initialThemeId} />
      </section>

      <section aria-labelledby="decks-h">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <h2 id="decks-h" className="text-[17px] font-semibold tracking-[-0.01em]">
            Deine Präsentationen <span className="ml-1 font-normal text-ink-4 tnum">{decks.length}</span>
          </h2>
          {decks.length > 0 ? (
            <div className="flex h-9 w-full items-center gap-2 rounded-[8px] border border-line-2 px-2.5 focus-within:border-accent sm:w-64">
              <Search size={15} className="text-ink-4" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen" aria-label="Präsentationen durchsuchen" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none focus-visible:outline-none" />
            </div>
          ) : null}
        </div>

        {decks.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-line-2 px-6 py-16 text-center">
            <p className="text-[15px] font-medium">Noch keine Präsentationen</p>
            <p className="mx-auto mt-1.5 max-w-[380px] text-[14px] text-ink-3">Gib oben ein Thema ein – deine erste Präsentation ist in etwa einer Minute fertig.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-ink-3">Keine Treffer für „{q}“.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((d) => (
              <li key={d.id} className="group relative">
                <Link href={`/app/p/${d.id}`} className="block" aria-label={`${d.title} öffnen`}>
                  <div className="relative overflow-hidden rounded-[10px] ring-1 ring-line transition-[box-shadow,transform] duration-200 group-hover:shadow-md group-hover:ring-line-2">
                    {d.firstSlide && d.status === "ready" ? (
                      <SlideCanvas slide={d.firstSlide} theme={d.theme} index={0} total={d.slideCount} deckTitle={d.title} />
                    ) : (
                      <div className="flex aspect-video items-center justify-center bg-canvas text-[13px] text-ink-3">
                        {d.status === "generating" ? (
                          <span className="flex items-center gap-2">
                            <Spinner /> Wird erstellt …
                          </span>
                        ) : d.status === "failed" ? (
                          <span className="flex items-center gap-2 text-danger">
                            <CircleAlert size={15} /> Erstellung fehlgeschlagen
                          </span>
                        ) : (
                          "Leer"
                        )}
                      </div>
                    )}
                  </div>
                </Link>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <Link href={`/app/p/${d.id}`} className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-ink">{d.title}</p>
                    <p className="mt-0.5 text-[13px] text-ink-3">
                      {relativeTime(d.updatedAt)} · {d.slideCount} {d.slideCount === 1 ? "Folie" : "Folien"}
                    </p>
                  </Link>
                  <Popover
                    align="end"
                    width={200}
                    trigger={({ toggle, ref, open }) => (
                      <button
                        ref={ref}
                        onClick={toggle}
                        aria-label="Aktionen"
                        className={clsx("-mr-1 rounded-[6px] p-1.5 text-ink-3 hover:bg-canvas hover:text-ink", open ? "bg-canvas" : "sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100")}
                      >
                        <MoreHorizontal size={17} />
                      </button>
                    )}
                  >
                    {(close) => (
                      <div>
                        <MenuItem icon={<Play size={15} />} onClick={() => (close(), router.push(`/app/p/${d.id}/present`))}>
                          Präsentieren
                        </MenuItem>
                        <MenuItem icon={<Copy size={15} />} onClick={() => (close(), duplicate(d))}>
                          Duplizieren
                        </MenuItem>
                        <div className="my-1 h-px bg-line" />
                        <MenuItem danger icon={<Trash2 size={15} />} onClick={() => (close(), setToDelete(d))}>
                          Löschen
                        </MenuItem>
                      </div>
                    )}
                  </Popover>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Präsentation löschen?"
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Abbrechen
            </Button>
            <Button variant="danger" loading={deleting} onClick={remove}>
              Endgültig löschen
            </Button>
          </>
        }
      >
        <p className="px-5 py-4 text-[14px] leading-[1.6] text-ink-2">
          „{toDelete?.title}“ wird dauerhaft gelöscht. Das lässt sich nicht rückgängig machen.
        </p>
      </Dialog>
    </main>
  );
}
