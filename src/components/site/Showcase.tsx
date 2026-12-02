"use client";

import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { SAMPLE_CLIMATE } from "@/lib/slides/samples";
import { BUILTIN_THEMES, getBuiltinTheme } from "@/lib/slides/themes";
import { sectionNumbers } from "@/lib/slides/layout";
import type { Slide } from "@/lib/slides/types";

const deck = SAMPLE_CLIMATE;
const secs = sectionNumbers(deck.slides);
const byId = (id: string) => deck.slides.find((s) => s.id === id)!;
const idx = (s: Slide) => deck.slides.indexOf(s);

function Thumb({ slide, themeId = "kobalt", width }: { slide: Slide; themeId?: string; width?: number }) {
  return (
    <SlideCanvas
      slide={slide}
      theme={getBuiltinTheme(themeId)!}
      index={idx(slide)}
      total={deck.slides.length}
      deckTitle={deck.title}
      sectionNumber={secs.get(slide.id)}
      width={width}
    />
  );
}

export function HeroStrip() {
  const shadow = "overflow-hidden rounded-[10px] shadow-[0_1px_2px_rgba(0,0,0,0.06),0_16px_40px_-16px_rgba(12,13,16,0.28)] ring-1 ring-black/5";
  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row">
        <figure className={`anim-in md:w-[calc(100%-16px-(100%-16px*25/9)/3)] ${shadow}`}>
          <Thumb slide={byId("s1")} />
        </figure>
        <div className="grid grid-cols-2 gap-4 md:flex md:w-[calc((100%-16px*25/9)/3)] md:flex-col">
          <figure className={`anim-in ${shadow}`} style={{ animationDelay: "80ms" }}>
            <Thumb slide={byId("s6")} />
          </figure>
          <figure className={`anim-in ${shadow}`} style={{ animationDelay: "160ms" }}>
            <Thumb slide={byId("s10")} />
          </figure>
        </div>
      </div>
    </div>
  );
}

export function LayoutGrid() {
  const items: [string, string][] = [
    ["s2", "Agenda"],
    ["s4", "Prozess"],
    ["s7", "Diagramm"],
    ["s13", "Tabelle"],
    ["s11", "Text und Bild"],
    ["s14", "Zitat"],
    ["s15", "Zusammenfassung"],
    ["s3", "Kapitel"],
  ];
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {items.map(([id, label]) => (
        <figure key={id}>
          <div className="overflow-hidden rounded-[8px] ring-1 ring-line">
            <Thumb slide={byId(id)} />
          </div>
          <figcaption className="mt-2 text-[13px] text-ink-3">{label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

export function ThemeGrid() {
  const slide = byId("s1");
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3">
      {BUILTIN_THEMES.slice(0, 9).map((t) => (
        <figure key={t.id}>
          <div className="overflow-hidden rounded-[8px] ring-1 ring-line">
            <Thumb slide={slide} themeId={t.id} />
          </div>
          <figcaption className="mt-2 flex items-baseline justify-between gap-2 text-[13px]">
            <span className="font-medium text-ink">{t.name}</span>
            <span className="truncate text-ink-4">{t.description?.split(".")[0]}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
