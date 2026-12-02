"use client";

import { useState } from "react";
import clsx from "clsx";
import { ImagePlus, RefreshCw, Trash2, Wand2, Save, Check } from "lucide-react";
import type { ChartSpec, LayoutId, Slide, SlideItem, TableSpec, Theme } from "@/lib/slides/types";
import { BUILTIN_THEMES, SLIDE_FONTS } from "@/lib/slides/themes";
import { mix, normalizeHex, readableOn, isDark } from "@/lib/slides/color";
import { blankSlide, LAYOUT_INFO } from "@/lib/slides/blank";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { Button } from "@/components/ui/Button";
import { imageSrc } from "@/lib/slides/image-url";
import { ChartEditor, ColumnsEditor, Field, FIELD_MAP, ItemsEditor, Section, TableEditor } from "./fields";

export function LayoutPicker({ value, theme, onPick, busy }: { value: LayoutId; theme: Theme; onPick: (l: LayoutId) => void; busy?: LayoutId | null }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {LAYOUT_INFO.map((l) => (
        <button key={l.id} type="button" onClick={() => onPick(l.id)} className="group text-left" aria-pressed={value === l.id} disabled={!!busy}>
          <div className={clsx("relative overflow-hidden rounded-[5px] ring-1 transition", value === l.id ? "ring-2 ring-accent" : "ring-line group-hover:ring-line-2")}>
            <SlideCanvas slide={blankSlide(l.id)} theme={theme} index={2} total={10} deckTitle="" width={92} />
            {busy === l.id ? <div className="skeleton absolute inset-0 opacity-80" /> : null}
          </div>
          <span className={clsx("mt-1 block truncate text-[11px]", value === l.id ? "font-medium text-ink" : "text-ink-3")}>{l.label}</span>
        </button>
      ))}
    </div>
  );
}

export function SlidePanel({
  slide,
  theme,
  onText,
  onPatch,
  onLayout,
  layoutBusy,
  onPickImage,
}: {
  slide: Slide;
  theme: Theme;
  onText: (path: string, v: string) => void;
  onPatch: (p: Partial<Slide>) => void;
  onLayout: (l: LayoutId) => void;
  layoutBusy: LayoutId | null;
  onPickImage: () => void;
}) {
  const f = FIELD_MAP[slide.layout];
  const imageLayouts: LayoutId[] = ["title", "image-text", "image-full", "bullets", "quote", "section", "closing"];
  const canImage = imageLayouts.includes(slide.layout);
  return (
    <div>
      <Section title="Layout">
        <LayoutPicker value={slide.layout} theme={theme} onPick={onLayout} busy={layoutBusy} />
      </Section>
      <Section title="Inhalt">
        <div className="space-y-3">
          {f.eyebrow ? <Field label="Überzeile" value={slide.eyebrow ?? ""} onChange={(v) => onText("eyebrow", v)} placeholder="z. B. Kapitel 2" /> : null}
          {slide.layout !== "quote" ? <Field label="Titel" value={slide.title} onChange={(v) => onText("title", v)} multiline rows={2} /> : null}
          {f.subtitle ? <Field label="Untertitel" value={slide.subtitle ?? ""} onChange={(v) => onText("subtitle", v)} multiline rows={2} /> : null}
          {f.body ? <Field label={slide.layout === "title" ? "Zusatzzeile" : "Text"} value={slide.body ?? ""} onChange={(v) => onText("body", v)} multiline rows={slide.layout === "title" ? 1 : 3} /> : null}
          {f.quote ? (
            <>
              <Field label="Zitat" value={slide.quote?.text ?? ""} onChange={(v) => onText("quote.text", v)} multiline rows={4} />
              <div className="grid grid-cols-2 gap-2">
                <Field label="Person" value={slide.quote?.author ?? ""} onChange={(v) => onText("quote.author", v)} />
                <Field label="Kontext" value={slide.quote?.role ?? ""} onChange={(v) => onText("quote.role", v)} />
              </div>
            </>
          ) : null}
        </div>
      </Section>
      {f.chart ? (
        <Section title="Diagrammdaten">
          <ChartEditor chart={slide.chart} onChange={(c: ChartSpec) => onPatch({ chart: c })} />
        </Section>
      ) : null}
      {f.table ? (
        <Section title="Tabelle">
          <TableEditor table={slide.table} onChange={(t: TableSpec) => onPatch({ table: t })} />
        </Section>
      ) : null}
      {f.columns ? (
        <Section title="Spalten">
          <ColumnsEditor slide={slide} onChange={(c) => onPatch({ columns: c })} />
        </Section>
      ) : null}
      {f.items ? (
        <Section title={slide.layout === "chart" ? "Kennzahlen" : "Punkte"}>
          <ItemsEditor slide={slide} fields={f.items} max={f.maxItems ?? 6} onChange={(items: SlideItem[]) => onPatch({ items })} onText={onText} />
        </Section>
      ) : null}
      {f.source ? (
        <Section title="Quelle">
          <Field value={slide.source ?? ""} onChange={(v) => onText("source", v)} placeholder="z. B. Quelle: Statistisches Bundesamt, 2025" />
        </Section>
      ) : null}
      {canImage ? (
        <Section title="Bild">
          {slide.image ? (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageSrc(slide.image.url)} alt={slide.image.alt ?? ""} className="aspect-video w-full rounded-[8px] object-cover ring-1 ring-line" />
              {slide.image.credit ? <p className="mt-1.5 truncate text-[11px] text-ink-4">{slide.image.credit}</p> : null}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Button size="sm" variant="secondary" onClick={onPickImage}>
                  <RefreshCw size={14} /> Ersetzen
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onPatch({ image: null })}>
                  <Trash2 size={14} /> Entfernen
                </Button>
              </div>
              {["image-text", "bullets"].includes(slide.layout) ? (
                <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-[8px] bg-canvas p-1">
                  {["Bild links", "Bild rechts"].map((l, k) => {
                    const active = slide.layout === "image-text" ? (slide.variant ?? 0) % 2 === k : (slide.variant ?? 0) % 2 === (k === 1 ? 0 : 1);
                    return (
                      <button
                        key={l}
                        type="button"
                        onClick={() => onPatch({ variant: slide.layout === "image-text" ? k : k === 1 ? 0 : 1 })}
                        className={clsx("h-7 rounded-[6px] text-[12px]", active ? "bg-paper font-medium shadow-sm" : "text-ink-3")}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : (
            <Button variant="secondary" className="w-full" onClick={onPickImage}>
              <ImagePlus size={15} /> Bild hinzufügen
            </Button>
          )}
        </Section>
      ) : null}
      <Section title="Hintergrund">
        <div className="grid grid-cols-3 gap-1 rounded-[8px] bg-canvas p-1">
          {(
            [
              ["default", "Standard"],
              ["accent", "Akzent"],
              ["inverse", "Invertiert"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onPatch({ background: id === "default" ? undefined : id })}
              className={clsx("h-7 rounded-[6px] text-[12px]", (slide.background ?? "default") === id ? "bg-paper font-medium shadow-sm" : "text-ink-3")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <input
            type="color"
            value={slide.accent ?? theme.colors.accent}
            onChange={(e) => onPatch({ accent: normalizeHex(e.target.value) })}
            className="h-8 w-10 cursor-pointer rounded-[6px] border border-line-2 bg-paper p-0.5"
            aria-label="Akzentfarbe dieser Folie"
          />
          <span className="text-[13px] text-ink-2">Akzentfarbe dieser Folie</span>
          {slide.accent ? (
            <button type="button" className="ml-auto text-[12px] text-ink-3 underline underline-offset-2 hover:text-ink" onClick={() => onPatch({ accent: undefined })}>
              Zurücksetzen
            </button>
          ) : null}
        </div>
      </Section>
    </div>
  );
}

const TITLE_PREVIEW: Slide = { id: "pv", layout: "title", title: "Titel", subtitle: "Untertitel der Präsentation" };

export function DesignPanel({
  theme,
  userTemplates,
  onTheme,
  onSaveTemplate,
  onRedesign,
  aiAvailable,
}: {
  theme: Theme;
  userTemplates: { id: string; name: string; theme: Theme }[];
  onTheme: (t: Theme) => void;
  onSaveTemplate: (name: string) => Promise<void>;
  onRedesign: (instruction: string) => Promise<void>;
  aiAvailable: boolean;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [instr, setInstr] = useState("");
  const [redesigning, setRedesigning] = useState(false);
  const all = [...userTemplates, ...BUILTIN_THEMES.map((t) => ({ id: t.id, name: t.name, theme: t }))];
  const c = theme.colors;
  const setColors = (patch: Partial<Theme["colors"]>) => {
    const colors = { ...c, ...patch };
    if (patch.bg || patch.text) {
      colors.muted = mix(colors.text, colors.bg, 0.42);
      colors.line = mix(colors.bg, colors.text, 0.12);
      colors.surface = mix(colors.bg, colors.text, isDark(colors.bg) ? 0.08 : 0.045);
    }
    if (patch.accent) {
      colors.onAccent = readableOn(colors.accent);
      colors.chart = [colors.accent, ...c.chart.slice(1)];
    }
    if (patch.accent2) colors.chart = [colors.chart[0], colors.accent2, ...c.chart.slice(2)];
    onTheme({ ...theme, id: "custom", mode: isDark(colors.bg) ? "dark" : "light", colors });
  };
  const color = (label: string, key: keyof Theme["colors"]) => (
    <label className="flex items-center gap-2">
      <input
        type="color"
        value={(c[key] as string) ?? "#000000"}
        onChange={(e) => setColors({ [key]: normalizeHex(e.target.value) } as Partial<Theme["colors"]>)}
        className="h-8 w-9 cursor-pointer rounded-[6px] border border-line-2 bg-paper p-0.5"
      />
      <span className="text-[13px] text-ink-2">{label}</span>
    </label>
  );
  return (
    <div>
      <Section title="Vorlage">
        <div className="grid grid-cols-2 gap-2.5">
          {all.map((t) => (
            <button key={t.id} type="button" onClick={() => onTheme({ ...t.theme, id: t.id, name: t.name })} className="group text-left">
              <div className={clsx("overflow-hidden rounded-[6px] ring-1 transition", theme.id === t.id ? "ring-2 ring-accent" : "ring-line group-hover:ring-line-2")}>
                <SlideCanvas slide={TITLE_PREVIEW} theme={t.theme} index={0} total={1} deckTitle="" width={138} />
              </div>
              <span className="mt-1 block truncate text-[12px] text-ink-2">{t.name}</span>
            </button>
          ))}
        </div>
      </Section>
      {aiAvailable ? (
        <Section title="Neu gestalten">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setRedesigning(true);
              try {
                await onRedesign(instr);
              } finally {
                setRedesigning(false);
              }
            }}
          >
            <Field value={instr} onChange={setInstr} placeholder="z. B. dunkel mit goldenen Akzenten (leer = Überraschung)" multiline rows={2} />
            <Button type="submit" variant="secondary" className="mt-2 w-full" loading={redesigning}>
              <Wand2 size={15} /> Gesamte Präsentation neu gestalten
            </Button>
          </form>
        </Section>
      ) : null}
      <Section title="Farben">
        <div className="grid grid-cols-2 gap-2.5">
          {color("Akzent", "accent")}
          {color("Zweitfarbe", "accent2")}
          {color("Hintergrund", "bg")}
          {color("Text", "text")}
        </div>
      </Section>
      <Section title="Schrift und Form">
        <div className="space-y-2.5">
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-3">Überschriften</span>
            <select value={theme.fonts.heading} onChange={(e) => onTheme({ ...theme, id: "custom", fonts: { ...theme.fonts, heading: e.target.value } })} className="h-9 w-full rounded-[7px] border border-line-2 bg-paper px-2 text-[14px]">
              {SLIDE_FONTS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-ink-3">Fließtext</span>
            <select value={theme.fonts.body} onChange={(e) => onTheme({ ...theme, id: "custom", fonts: { ...theme.fonts, body: e.target.value } })} className="h-9 w-full rounded-[7px] border border-line-2 bg-paper px-2 text-[14px]">
              {SLIDE_FONTS.filter((f) => f !== "JetBrains Mono").map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-ink-3">Stärke</span>
              <select value={theme.fonts.headingWeight} onChange={(e) => onTheme({ ...theme, id: "custom", fonts: { ...theme.fonts, headingWeight: Number(e.target.value) } })} className="h-9 w-full rounded-[7px] border border-line-2 bg-paper px-2 text-[14px]">
                {[400, 500, 600, 700, 800].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-ink-3">Karten</span>
              <select value={theme.style.cards} onChange={(e) => onTheme({ ...theme, id: "custom", style: { ...theme.style, cards: e.target.value as Theme["style"]["cards"] } })} className="h-9 w-full rounded-[7px] border border-line-2 bg-paper px-2 text-[14px]">
                <option value="filled">Gefüllt</option>
                <option value="outline">Kontur</option>
                <option value="plain">Ohne</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 flex justify-between text-[12px] font-medium text-ink-3">
              Eckenradius <span className="tnum">{theme.style.radius}px</span>
            </span>
            <input type="range" min={0} max={32} value={theme.style.radius} onChange={(e) => onTheme({ ...theme, id: "custom", style: { ...theme.style, radius: Number(e.target.value) } })} className="w-full accent-[var(--accent)]" />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={theme.style.footer} onChange={(e) => onTheme({ ...theme, id: "custom", style: { ...theme.style, footer: e.target.checked } })} className="h-4 w-4 accent-[var(--accent)]" />
            Fußzeile mit Seitenzahl
          </label>
          <label className="flex items-center gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={!!theme.heading.uppercase} onChange={(e) => onTheme({ ...theme, id: "custom", heading: { ...theme.heading, uppercase: e.target.checked } })} className="h-4 w-4 accent-[var(--accent)]" />
            Überschriften in Großbuchstaben
          </label>
        </div>
      </Section>
      <Section title="Als Vorlage speichern">
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            setSaving(true);
            try {
              await onSaveTemplate(name.trim());
              setSaved(true);
              setName("");
              setTimeout(() => setSaved(false), 2500);
            } finally {
              setSaving(false);
            }
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name der Vorlage" className="h-9 min-w-0 flex-1 rounded-[7px] border border-line-2 px-2.5 text-[14px] outline-none focus:border-accent focus-visible:outline-none" />
          <Button size="md" variant="secondary" type="submit" loading={saving} className="h-9">
            {saved ? <Check size={15} /> : <Save size={15} />}
          </Button>
        </form>
      </Section>
    </div>
  );
}

export function NotesPanel({ slide, onText }: { slide: Slide; onText: (path: string, v: string) => void }) {
  return (
    <div className="p-4">
      <Field label="Sprechernotizen" value={slide.notes ?? ""} onChange={(v) => onText("notes", v)} multiline rows={12} placeholder="Was du zu dieser Folie sagen möchtest …" />
      <p className="mt-2 text-[12px] text-ink-4">Notizen siehst du im Präsentationsmodus (Taste N) und sie werden in PowerPoint übernommen.</p>
    </div>
  );
}
