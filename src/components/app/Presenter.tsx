"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getDeck, type StoredDeck } from "@/lib/local/store";
import { Spinner } from "@/components/ui/Button";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Maximize, Minimize, StickyNote, X } from "lucide-react";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import type { Slide, Theme } from "@/lib/slides/types";
import { sectionNumbers } from "@/lib/slides/layout";

export function Presenter({ id, title, slides, theme, start }: { id: string; title: string; slides: Slide[]; theme: Theme; start: number }) {
  const router = useRouter();
  const [i, setI] = useState(start);
  const [notes, setNotes] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [fs, setFs] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const secs = sectionNumbers(slides);
  const go = useCallback((d: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + d))), [slides.length]);
  const exit = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    router.push(`/app/edit/?id=${id}`);
  }, [id, router]);

  const poke = useCallback(() => {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 2600);
  }, []);

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show controls once on mount
    poke();
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        go(1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(slides.length - 1);
      else if (e.key.toLowerCase() === "n") setNotes((n) => !n);
      else if (e.key.toLowerCase() === "f") toggleFs();
      else if (e.key === "Escape" && !document.fullscreenElement) exit();
    };
    const onFs = () => setFs(!!document.fullscreenElement);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, exit, slides.length]);

  const slide = slides[i];
  return (
    <div
      className="fixed inset-0 flex select-none flex-col bg-black text-white"
      onMouseMove={poke}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        poke();
      }}
      onTouchEnd={(e) => {
        const t = touch.current;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center" onClick={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
      }}>
        <div className="w-full" style={{ maxWidth: "min(100vw, calc((100dvh - " + (notes ? "180px" : "0px") + ") * 16 / 9))" }}>
          <SlideCanvas slide={slide} theme={theme} index={i} total={slides.length} deckTitle={title} sectionNumber={secs.get(slide.id)} />
        </div>
      </div>
      {notes ? (
        <div className="h-[180px] shrink-0 overflow-y-auto border-t border-white/10 bg-[#111] px-6 py-4 text-[17px] leading-[1.55] text-white/85">
          {slide.notes || <span className="text-white/40">Keine Notizen für diese Folie.</span>}
        </div>
      ) : null}
      <div className={clsx("pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-3 transition-opacity duration-300", chrome ? "opacity-100" : "opacity-0")}>
        <button onClick={exit} className="pointer-events-auto flex items-center gap-1.5 rounded-[8px] bg-white/10 px-3 py-1.5 text-[13px] backdrop-blur hover:bg-white/20" aria-label="Präsentation beenden">
          <X size={15} /> Beenden
        </button>
        <div className="pointer-events-auto flex items-center gap-1 rounded-[8px] bg-white/10 p-1 backdrop-blur">
          <button onClick={() => go(-1)} className="rounded-[6px] p-1.5 hover:bg-white/15" aria-label="Zurück">
            <ChevronLeft size={17} />
          </button>
          <span className="px-1 font-mono text-[12px] tnum">
            {i + 1} / {slides.length}
          </span>
          <button onClick={() => go(1)} className="rounded-[6px] p-1.5 hover:bg-white/15" aria-label="Weiter">
            <ChevronRight size={17} />
          </button>
          <span className="mx-1 h-4 w-px bg-white/20" />
          <button onClick={() => setNotes((n) => !n)} className={clsx("rounded-[6px] p-1.5 hover:bg-white/15", notes && "bg-white/20")} aria-label="Notizen anzeigen (N)" title="Notizen (N)">
            <StickyNote size={16} />
          </button>
          <button onClick={toggleFs} className="rounded-[6px] p-1.5 hover:bg-white/15" aria-label="Vollbild (F)" title="Vollbild (F)">
            {fs ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
        <div className="h-full bg-white/70 transition-[width] duration-300" style={{ width: `${((i + 1) / slides.length) * 100}%` }} />
      </div>
    </div>
  );
}

export function PresentPage() {
  const params = useSearchParams();
  const id = params.get("id");
  const start = Number(params.get("start")) || 0;
  const router = useRouter();
  const [deck, setDeck] = useState<StoredDeck | null>(null);
  useEffect(() => {
    if (!id) {
      router.replace("/app/");
      return;
    }
    getDeck(id).then((d) => (d && d.slides.length ? setDeck(d) : router.replace("/app/")));
  }, [id, router]);
  if (!deck)
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-black">
        <Spinner className="h-6 w-6 text-white/60" />
      </div>
    );
  return <Presenter id={deck.id} title={deck.title} slides={deck.slides} theme={deck.theme} start={Math.max(0, Math.min(deck.slides.length - 1, start))} />;
}
