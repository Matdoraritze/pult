"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, Clock, Image as ImageIcon, Layers, Palette, Shapes, Users, Check, CornerDownLeft } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { Button } from "@/components/ui/Button";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { BUILTIN_THEMES, getBuiltinTheme } from "@/lib/slides/themes";
import type { Slide, Theme } from "@/lib/slides/types";
import { AUDIENCES, DESIGN_QUICK, DURATION_OPTIONS, EXAMPLES, IMAGE_OPTIONS, SLIDE_OPTIONS, STYLES, type CreateSettings } from "@/lib/client/create-options";
import { PENDING_KEY } from "@/lib/client/pending";
import { listTemplates, subscribe } from "@/lib/local/store";

const PREVIEW_SLIDE: Slide = { id: "p", layout: "title", title: "Titel", subtitle: "Untertitel" };

export interface UserTemplate {
  id: string;
  name: string;
  theme: Theme;
}

export function CreateBox({
  initialThemeId,
  autoFocus,
  compact,
}: {
  initialThemeId?: string | null;
  autoFocus?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  useEffect(() => {
    const load = () => listTemplates().then((ts) => setUserTemplates(ts.map((t) => ({ id: t.id, name: t.name, theme: t.theme })))).catch(() => {});
    load();
    return subscribe((kind) => kind === "templates" && load());
  }, []);
  const [prompt, setPrompt] = useState("");
  const [s, setS] = useState<CreateSettings>({ images: "auto", themeId: initialThemeId ?? null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(220, Math.max(compact ? 64 : 88, el.scrollHeight)) + "px";
  }, [prompt, compact]);

  const set = (patch: Partial<CreateSettings>) => setS((p) => ({ ...p, ...patch }));

  const submit = () => {
    const text = prompt.trim();
    if (text.length < 3) {
      setError("Beschreibe kurz, worum es in der Präsentation gehen soll.");
      ta.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ prompt: text, settings: s, at: Date.now() }));
    router.push("/app/new/");
  };

  const designLabel = useMemo(() => {
    if (s.themeId) return getBuiltinTheme(s.themeId)?.name ?? userTemplates.find((t) => t.id === s.themeId)?.name ?? "Vorlage";
    if (s.designPrompt) return "Eigene Beschreibung";
    if (s.colorHint) return "Eigene Farbe";
    if (s.designPreset) return DESIGN_QUICK.find((d) => d.id === s.designPreset)?.label ?? null;
    return null;
  }, [s, userTemplates]);

  return (
    <div className="w-full">
      <div
        className={clsx(
          "rounded-[16px] border border-line-2 bg-paper shadow-md transition-[border-color,box-shadow] focus-within:border-[#b9bdf9] focus-within:shadow-[0_0_0_4px_rgba(46,68,240,0.08),var(--shadow-md)]",
        )}
      >
        <label htmlFor="create-prompt" className="sr-only">
          Thema der Präsentation
        </label>
        <textarea
          id="create-prompt"
          ref={ta}
          value={prompt}
          autoFocus={autoFocus}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          maxLength={4000}
          placeholder="z. B. Die Französische Revolution für eine 9. Klasse – Ursachen, Verlauf und Folgen"
          className={clsx(
            "block w-full resize-none bg-transparent px-5 pt-4 focus-visible:outline-none text-[17px] leading-[1.5] text-ink outline-none placeholder:text-ink-4 sm:text-[18px]",
            compact ? "min-h-16" : "min-h-[88px]",
          )}
        />
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3 pt-1 sm:flex-nowrap">
          <div className="-mx-0.5 flex w-full min-w-0 flex-1 flex-wrap items-center gap-1 px-0.5 sm:w-auto sm:flex-nowrap sm:overflow-x-auto [scrollbar-width:none]">
            <Chip icon={<Layers size={15} />} label="Folien" value={s.slideCount ? `${s.slideCount} Folien` : null} width={240}>
              {(close) => (
                <OptionList
                  options={[{ id: null, label: "Automatisch", hint: "Passend zum Thema" }, ...SLIDE_OPTIONS.map((n) => ({ id: n, label: `${n} Folien` }))]}
                  value={s.slideCount ?? null}
                  onPick={(v) => {
                    set({ slideCount: v as number | null });
                    close();
                  }}
                  custom={{ label: "Individuelle Anzahl", type: "number", min: 3, max: 40, suffix: "Folien", onSet: (v) => (set({ slideCount: Number(v) }), close()) }}
                />
              )}
            </Chip>
            <Chip icon={<Clock size={15} />} label="Dauer" value={s.durationMinutes ? `${s.durationMinutes} Min.` : null} width={240}>
              {(close) => (
                <OptionList
                  options={[{ id: null, label: "Automatisch" }, ...DURATION_OPTIONS.map((n) => ({ id: n, label: `${n} Minuten` }))]}
                  value={s.durationMinutes ?? null}
                  onPick={(v) => {
                    set({ durationMinutes: v as number | null });
                    close();
                  }}
                  custom={{ label: "Individuelle Dauer", type: "number", min: 1, max: 120, suffix: "Minuten", onSet: (v) => (set({ durationMinutes: Number(v) }), close()) }}
                  footer={s.slideCount && s.durationMinutes ? "Die Folienanzahl hat Vorrang; die Dauer bestimmt die Sprechernotizen." : undefined}
                />
              )}
            </Chip>
            <Chip icon={<Users size={15} />} label="Zielgruppe" value={s.audience ? (AUDIENCES.find((a) => a.id === s.audience)?.label ?? s.audience) : null} width={260}>
              {(close) => (
                <OptionList
                  options={[{ id: null, label: "Automatisch", hint: "Aus dem Thema abgeleitet" }, ...AUDIENCES]}
                  value={s.audience ?? null}
                  onPick={(v) => {
                    set({ audience: v as string | null });
                    close();
                  }}
                  custom={{ label: "Eigene Zielgruppe", type: "text", placeholder: "z. B. Elternabend", onSet: (v) => (set({ audience: String(v) }), close()) }}
                />
              )}
            </Chip>
            <Chip icon={<Shapes size={15} />} label="Stil" value={s.style ? (STYLES.find((x) => x.id === s.style)?.label ?? s.style) : null} width={280}>
              {(close) => (
                <OptionList
                  options={[{ id: null, label: "Automatisch" }, ...STYLES]}
                  value={s.style ?? null}
                  onPick={(v) => {
                    set({ style: v as string | null });
                    close();
                  }}
                />
              )}
            </Chip>
            <Chip icon={<Palette size={15} />} label="Design" value={designLabel} width={420}>
              {(close) => <DesignPicker s={s} set={set} close={close} userTemplates={userTemplates} />}
            </Chip>
            <Chip icon={<ImageIcon size={15} />} label="Bilder" value={s.images && s.images !== "auto" ? IMAGE_OPTIONS.find((o) => o.id === s.images)?.label ?? null : null} width={300}>
              {(close) => (
                <OptionList
                  options={IMAGE_OPTIONS}
                  value={s.images ?? "auto"}
                  onPick={(v) => {
                    set({ images: v as CreateSettings["images"] });
                    close();
                  }}
                />
              )}
            </Chip>
          </div>
          <Button onClick={submit} loading={busy} size="md" className="mt-1 w-full shrink-0 pl-4 pr-3.5 sm:ml-auto sm:mt-0 sm:w-auto" aria-label="Präsentation erstellen">
            Erstellen
            <ArrowRight size={16} />
          </Button>
        </div>
      </div>
      {error ? <p className="mt-2 px-1 text-[13px] text-danger">{error}</p> : null}
      {!compact ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-1 gap-y-1.5 px-1 text-[13px] text-ink-3">
          <span className="mr-1">Beispiele:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setPrompt(`Erstelle eine Präsentation über ${ex === "Klimawandel" ? "den Klimawandel" : ex === "Photosynthese" ? "die Photosynthese" : ex === "Künstliche Intelligenz" ? "künstliche Intelligenz" : ex}.`);
                ta.current?.focus();
              }}
              className="rounded-full border border-line px-2.5 py-1 text-ink-2 transition-colors hover:border-line-2 hover:bg-canvas"
            >
              {ex}
            </button>
          ))}
          <span className="ml-auto hidden items-center gap-1 text-ink-4 md:inline-flex">
            <CornerDownLeft size={13} /> zum Starten
          </span>
        </div>
      ) : null}
    </div>
  );
}

function Chip({ icon, label, value, width, children }: { icon: ReactNode; label: string; value: string | null; width: number; children: (close: () => void) => ReactNode }) {
  return (
    <Popover
      width={width}
      trigger={({ toggle, ref, open }) => (
        <button
          ref={ref}
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={clsx(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] transition-colors",
            value ? "bg-accent-soft text-accent-ink" : "text-ink-3 hover:bg-canvas hover:text-ink",
            open && !value && "bg-canvas text-ink",
          )}
        >
          <span className={value ? "text-accent" : "text-ink-4"}>{icon}</span>
          <span className={value ? "font-medium" : undefined}>{value ?? label}</span>
        </button>
      )}
    >
      {children}
    </Popover>
  );
}

interface Opt {
  id: string | number | null;
  label: string;
  hint?: string;
}

function OptionList({
  options,
  value,
  onPick,
  custom,
  footer,
}: {
  options: Opt[];
  value: string | number | null;
  onPick: (v: string | number | null) => void;
  custom?: { label: string; type: "number" | "text"; min?: number; max?: number; suffix?: string; placeholder?: string; onSet: (v: string | number) => void };
  footer?: string;
}) {
  const [val, setVal] = useState("");
  const isCustom = value !== null && !options.some((o) => o.id === value);
  return (
    <div>
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          onClick={() => onPick(o.id)}
          className="flex w-full items-start gap-2 rounded-[7px] px-2.5 py-2 text-left hover:bg-canvas"
        >
          <span className="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center text-accent">{value === o.id ? <Check size={15} strokeWidth={2.4} /> : null}</span>
          <span className="min-w-0">
            <span className="block text-[14px] text-ink">{o.label}</span>
            {o.hint ? <span className="block text-[12px] text-ink-3">{o.hint}</span> : null}
          </span>
        </button>
      ))}
      {custom ? (
        <form
          className="mt-1 border-t border-line px-2.5 pb-1.5 pt-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!val.trim()) return;
            if (custom.type === "number") {
              const n = Math.round(Number(val));
              if (!Number.isFinite(n)) return;
              custom.onSet(Math.max(custom.min ?? 1, Math.min(custom.max ?? 999, n)));
            } else custom.onSet(val.trim().slice(0, 100));
          }}
        >
          <label className="mb-1.5 block text-[12px] font-medium text-ink-3">
            {custom.label}
            {isCustom ? <span className="ml-1 text-accent">· aktiv: {value}</span> : null}
          </label>
          <div className="flex gap-1.5">
            <div className="flex h-8 min-w-0 flex-1 items-center rounded-[7px] border border-line-2 px-2 focus-within:border-accent">
              <input
                value={val}
                onChange={(e) => setVal(e.target.value)}
                type={custom.type}
                inputMode={custom.type === "number" ? "numeric" : undefined}
                min={custom.min}
                max={custom.max}
                placeholder={custom.placeholder ?? (custom.min ? `${custom.min}–${custom.max}` : "")}
                className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
              />
              {custom.suffix ? <span className="text-[12px] text-ink-4">{custom.suffix}</span> : null}
            </div>
            <Button size="sm" type="submit" variant="secondary">
              OK
            </Button>
          </div>
        </form>
      ) : null}
      {footer ? <p className="px-2.5 pb-1 pt-2 text-[12px] text-ink-3">{footer}</p> : null}
    </div>
  );
}

function DesignPicker({
  s,
  set,
  close,
  userTemplates,
}: {
  s: CreateSettings;
  set: (p: Partial<CreateSettings>) => void;
  close: () => void;
  userTemplates: UserTemplate[];
}) {
  const [color, setColor] = useState(s.colorHint ?? "#2E44F0");
  const [desc, setDesc] = useState(s.designPrompt ?? "");
  const clear = { themeId: null, designPreset: null, colorHint: null, designPrompt: null };
  const all: { id: string; name: string; theme: Theme }[] = [...userTemplates, ...BUILTIN_THEMES.map((t) => ({ id: t.id, name: t.name, theme: t }))];
  return (
    <div className="p-1">
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => (set(clear), close())}
          className={clsx("h-8 rounded-[7px] border px-2.5 text-[13px]", !s.themeId && !s.designPreset && !s.colorHint && !s.designPrompt ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:bg-canvas")}
        >
          Automatisch
        </button>
        {DESIGN_QUICK.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => (set({ ...clear, designPreset: d.id }), close())}
            className={clsx("inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 text-[13px]", s.designPreset === d.id && !s.themeId ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:bg-canvas")}
          >
            <span className="relative h-3.5 w-3.5 overflow-hidden rounded-full border border-black/10" style={{ background: d.swatch[0] }}>
              <span className="absolute bottom-0 right-0 h-2 w-2 rounded-tl-full" style={{ background: d.swatch[1] }} />
            </span>
            {d.label}
          </button>
        ))}
      </div>
      <p className="mb-2 mt-3.5 px-0.5 text-[12px] font-medium text-ink-3">Vorlagen</p>
      <div className="grid grid-cols-3 gap-2">
        {all.map((t) => (
          <button key={t.id} type="button" onClick={() => (set({ ...clear, themeId: t.id }), close())} className="group text-left">
            <div className={clsx("overflow-hidden rounded-[6px] ring-1 transition", s.themeId === t.id ? "ring-2 ring-accent" : "ring-line group-hover:ring-line-2")}>
              <SlideCanvas slide={PREVIEW_SLIDE} theme={t.theme} index={0} total={1} deckTitle="" width={124} />
            </div>
            <span className="mt-1 block truncate text-[12px] text-ink-2">{t.name}</span>
          </button>
        ))}
      </div>
      <div className="mt-3.5 grid gap-3 border-t border-line pt-3.5 sm:grid-cols-[auto_1fr]">
        <div>
          <p className="mb-1.5 text-[12px] font-medium text-ink-3">Eigene Farbe</p>
          <div className="flex items-center gap-1.5">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded-[6px] border border-line-2 bg-paper p-0.5" aria-label="Akzentfarbe" />
            <Button size="sm" variant="secondary" onClick={() => (set({ ...clear, colorHint: color }), close())}>
              Übernehmen
            </Button>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (desc.trim().length > 2) {
              set({ ...clear, designPrompt: desc.trim() });
              close();
            }
          }}
        >
          <p className="mb-1.5 text-[12px] font-medium text-ink-3">Design beschreiben (KI)</p>
          <div className="flex gap-1.5">
            <input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="z. B. dunkel mit roten Akzenten"
              className="h-8 min-w-0 flex-1 rounded-[7px] border border-line-2 px-2 text-[14px] outline-none focus:border-accent"
            />
            <Button size="sm" variant="secondary" type="submit">
              OK
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
