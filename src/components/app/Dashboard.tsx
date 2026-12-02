"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Copy, MoreHorizontal, Play, Search, Trash2, HardDrive } from "lucide-react";
import { CreateBox } from "@/components/create/CreateBox";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { Popover, MenuItem } from "@/components/ui/Popover";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { relativeTime } from "@/lib/client/time";
import { errorMessage } from "@/lib/client/errors";
import { deleteDeck, duplicateDeck, listDecks, requestPersistence, subscribe, type StoredDeck } from "@/lib/local/store";

export function Dashboard() {
  const router = useRouter();
  const params = useSearchParams();
  const initialThemeId = params.get("theme");
  const toast = useToast();
  const [decks, setDecks] = useState<StoredDeck[] | null>(null);
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<StoredDeck | null>(null);

  useEffect(() => {
    const load = () =>
      listDecks()
        .then(setDecks)
        .catch(() => setDecks([]));
    load();
    requestPersistence();
    return subscribe((kind) => kind === "decks" && load());
  }, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = decks ?? [];
    return t ? list.filter((d) => d.title.toLowerCase().includes(t)) : list;
  }, [decks, q]);

  const duplicate = async (d: StoredDeck) => {
    try {
      await duplicateDeck(d.id);
      toast("Kopie erstellt", "success");
    } catch (e) {
      toast(errorMessage(e, "Kopieren fehlgeschlagen"), "error");
    }
  };
  const remove = async () => {
    if (!toDelete) return;
    try {
      await deleteDeck(toDelete.id);
      toast("Präsentation gelöscht", "success");
      setToDelete(null);
    } catch (e) {
      toast(errorMessage(e, "Löschen fehlgeschlagen"), "error");
    }
  };

  const count = decks?.length ?? 0;
  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-24 sm:px-6">
      <section className="mx-auto max-w-[780px] pb-14 pt-10 sm:pt-14">
        <h1 className="mb-6 text-center text-[28px] font-semibold tracking-[-0.03em] sm:text-[34px]">{count ? "Was präsentierst du als Nächstes?" : "Welche Präsentation möchtest du erstellen?"}</h1>
        <CreateBox autoFocus={!!initialThemeId || count === 0} initialThemeId={initialThemeId} />
      </section>

      <section aria-labelledby="decks-h">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <h2 id="decks-h" className="text-[17px] font-semibold tracking-[-0.01em]">
            Deine Präsentationen <span className="ml-1 font-normal text-ink-4 tnum">{count}</span>
          </h2>
          {count > 0 ? (
            <div className="flex h-9 w-full items-center gap-2 rounded-[8px] border border-line-2 px-2.5 focus-within:border-accent sm:w-64">
              <Search size={15} className="text-ink-4" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen" aria-label="Präsentationen durchsuchen" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none focus-visible:outline-none" />
            </div>
          ) : null}
        </div>

        {decks === null ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton aspect-video rounded-[10px]" />
            ))}
          </div>
        ) : count === 0 ? (
          <div className="rounded-[14px] border border-dashed border-line-2 px-6 py-16 text-center">
            <p className="text-[15px] font-medium">Noch keine Präsentationen</p>
            <p className="mx-auto mt-1.5 max-w-[420px] text-[14px] text-ink-3">Gib oben ein Thema ein. Deine Präsentationen werden sicher in diesem Browser gespeichert.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-ink-3">Keine Treffer für „{q}“.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((d) => (
              <li key={d.id} className="group relative">
                <Link href={`/app/edit/?id=${d.id}`} className="block" aria-label={`${d.title} öffnen`}>
                  <div className="relative overflow-hidden rounded-[10px] ring-1 ring-line transition-[box-shadow] duration-200 group-hover:shadow-md group-hover:ring-line-2">
                    {d.slides[0] ? (
                      <SlideCanvas slide={d.slides[0]} theme={d.theme} index={0} total={d.slides.length} deckTitle={d.title} />
                    ) : (
                      <div className="flex aspect-video items-center justify-center bg-canvas text-[13px] text-ink-3">Leer</div>
                    )}
                  </div>
                </Link>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <Link href={`/app/edit/?id=${d.id}`} className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-ink">{d.title}</p>
                    <p className="mt-0.5 text-[13px] text-ink-3">
                      {relativeTime(new Date(d.updatedAt))} · {d.slides.length} {d.slides.length === 1 ? "Folie" : "Folien"}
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
                        <MenuItem icon={<Play size={15} />} onClick={() => (close(), router.push(`/app/present/?id=${d.id}`))}>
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
        {count > 0 ? (
          <p className="mt-10 flex items-center gap-2 text-[12px] text-ink-4">
            <HardDrive size={14} /> Gespeichert in diesem Browser. Sicherung und Übertragung auf andere Geräte unter{" "}
            <Link href="/app/settings/" className="underline underline-offset-2 hover:text-ink">
              Einstellungen
            </Link>
            .
          </p>
        ) : null}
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
            <Button variant="danger" onClick={remove}>
              Endgültig löschen
            </Button>
          </>
        }
      >
        <p className="px-5 py-4 text-[14px] leading-[1.6] text-ink-2">„{toDelete?.title}“ wird dauerhaft gelöscht. Das lässt sich nicht rückgängig machen.</p>
      </Dialog>
    </main>
  );
}
