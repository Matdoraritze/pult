"use client";

import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { SAMPLE_CLIMATE } from "@/lib/slides/samples";
import { getBuiltinTheme } from "@/lib/slides/themes";

export function HeroSide() {
  const s = SAMPLE_CLIMATE.slides;
  const pick = (id: string) => s.findIndex((x) => x.id === id);
  const items: [string, string, string][] = [
    ["s1", "papier", "translate-x-[8%] -rotate-[2deg]"],
    ["s5", "nacht", "-translate-x-[6%] rotate-[1.5deg]"],
    ["s8", "ozean", "translate-x-[4%] -rotate-[1deg]"],
  ];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 overflow-hidden px-12 py-16">
      {items.map(([id, theme, cls]) => (
        <div key={id} className={`w-full max-w-[520px] overflow-hidden rounded-[10px] shadow-lg ring-1 ring-black/5 ${cls}`}>
          <SlideCanvas slide={s[pick(id)]} theme={getBuiltinTheme(theme)!} index={pick(id)} total={s.length} deckTitle={SAMPLE_CLIMATE.title} />
        </div>
      ))}
      <p className="max-w-[420px] text-center text-[13px] text-ink-3">Eine Präsentation, drei Vorlagen – das Design wechselst du jederzeit mit einem Klick.</p>
    </div>
  );
}
