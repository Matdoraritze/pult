"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  ImagePlus,
  LayoutTemplate,
  MoreHorizontal,
  Palette,
  Play,
  Plus,
  Redo2,
  StickyNote,
  Trash2,
  Undo2,
  Wand2,
  X,
  Check,
  CloudOff,
  TriangleAlert,
  Presentation,
} from "lucide-react";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { Popover, MenuItem } from "@/components/ui/Popover";
import { Button, Spinner } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/client/errors";
import { saveTemplate as storeTemplate, type StoredDeck } from "@/lib/local/store";
import { editSlideLocal } from "@/lib/local-ai/edit";
import { isLocalAiAvailable } from "@/lib/local-ai/engine";
import { redesignTheme } from "@/lib/local-ai/design";
import type { ImageRef, LayoutId, Slide, Theme } from "@/lib/slides/types";
import { renderSlide, sectionNumbers } from "@/lib/slides/layout";
import { blankSlide, LAYOUT_INFO } from "@/lib/slides/blank";
import { useDeck } from "./useDeck";
import { Thumbnails } from "./Thumbnails";
import { DesignPanel, LayoutPicker, NotesPanel, SlidePanel } from "./Inspector";
import { ImagePicker } from "./ImagePicker";

export interface EditorProps {
  deck: StoredDeck;
  userTemplates: { id: string; name: string; theme: Theme }[];
}

type Tab = "slide" | "design" | "notes";

const AI_ACTIONS: { id: string; label: string; hint: string }[] = [
  { id: "improve", label: "Verbessern", hint: "Klarere Aussage, bessere Formulierung" },
  { id: "shorten", label: "Kürzen", hint: "Weniger Text, gleiche Botschaft" },
  { id: "expand", label: "Ausführlicher", hint: "Mehr Fakten und Beispiele" },
  { id: "simplify", label: "Einfacher", hint: "Leichter verständlich" },
  { id: "formal", label: "Formeller", hint: "Sachlicher, professioneller Ton" },
  { id: "visual", label: "Visueller gestalten", hint: "Passenderes Layout wählen" },
];

function contentFits(s: Slide, layout: LayoutId) {
  const items = s.items ?? [];
  switch (layout) {
    case "chart":
      return !!s.chart;
    case "table":
      return !!s.table;
    case "comparison":
      return (s.columns?.length ?? 0) >= 2;
    case "quote":
      return !!s.quote?.text;
    case "stats":
      return items.filter((i) => i.value).length >= 2;
    case "timeline":
      return items.filter((i) => i.label).length >= 2;
    case "cards":
    case "process":
    case "summary":
    case "agenda":
      return items.length >= 2;
    default:
      return true;
  }
}

function mergeBlank(s: Slide, layout: LayoutId): Slide {
  const b = blankSlide(layout);
  const items = s.items && s.items.length >= 2 ? s.items : b.items;
  return {
    ...b,
    ...s,
    layout,
    items:
      layout === "stats" && items && !items.some((i) => i.value)
        ? items.map((i, k) => ({ ...i, value: b.items?.[k]?.value ?? "0" }))
        : layout === "timeline" && items && !items.some((i) => i.label)
          ? items.map((i, k) => ({ ...i, label: b.items?.[k]?.label ?? String(k + 1) }))
          : items,
    chart: s.chart ?? b.chart,
    table: s.table ?? b.table,
    columns: s.columns && s.columns.length >= 2 ? s.columns : b.columns,
    quote: s.quote ?? (layout === "quote" ? { text: s.body || s.title, author: "", role: "" } : undefined),
  };
}

export function Editor(props: EditorProps) {
  const router = useRouter();
  const toast = useToast();
  const deck = useDeck(props.deck);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [aiNote, setAiNote] = useState<string | null>(null);
  useEffect(() => {
    isLocalAiAvailable().then((r) => {
      setAiAvailable(r.ok);
      if (!r.ok) setAiNote(r.reason ?? null);
    });
  }, []);
  const { slides, theme, current } = deck;
  const slide = slides[current];
  const [tab, setTab] = useState<Tab>("slide");
  const [sheet, setSheet] = useState<Tab | null>(null);
  const [picker, setPicker] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [layoutBusy, setLayoutBusy] = useState<LayoutId | null>(null);
  const [newDialog, setNewDialog] = useState(false);
  const [exporting, setExporting] = useState<{ kind: "pptx" | "pdf"; done: number; total: number } | null>(null);
  const [userTemplates, setUserTemplates] = useState(props.userTemplates);
  const exportRef = useRef<HTMLDivElement>(null);
  const [renderExport, setRenderExport] = useState(false);
  const secs = useMemo(() => sectionNumbers(slides), [slides]);
  const overflow = useMemo(() => (slide ? renderSlide(slide, theme, { index: current, total: slides.length, deckTitle: deck.title, sectionNumber: secs.get(slide.id) }).overflow : false), [slide, theme, current, slides.length, deck.title, secs]);

  const runAi = useCallback(
    async (action: string, opts: { instruction?: string; layout?: LayoutId } = {}) => {
      if (!aiAvailable) {
        toast(aiNote ? `Lokale KI nicht verfügbar: ${aiNote}` : "Die lokale KI ist auf diesem Gerät nicht verfügbar.", "error");
        throw new Error("unavailable");
      }
      setAiBusy(action);
      let announced = false;
      try {
        const slide = await editSlideLocal({
          deckTitle: deck.title,
          slides,
          index: current,
          action,
          ...opts,
          onProgress: (p) => {
            if (!p.fromCache && !announced) {
              announced = true;
              toast("Das KI-Modell wird einmalig heruntergeladen …", "info");
            }
          },
        });
        if (action === "new") {
          deck.insertSlide(current, slide);
          toast("Neue Folie eingefügt", "success");
        } else {
          deck.replaceSlide(current, slide);
          toast(action === "layout" ? "Layout umgewandelt" : "Folie überarbeitet – mit ⌘Z rückgängig machen", "success");
        }
      } catch (e) {
        toast(errorMessage(e, "Die KI-Aktion ist fehlgeschlagen."), "error");
        throw e;
      } finally {
        setAiBusy(null);
      }
    },
    [deck, current, slides, aiAvailable, aiNote, toast],
  );

  const changeLayout = async (layout: LayoutId) => {
    if (!slide || slide.layout === layout) return;
    if (contentFits(slide, layout)) {
      deck.patchSlide(current, { layout });
      return;
    }
    if (aiAvailable) {
      setLayoutBusy(layout);
      try {
        await runAi("layout", { layout });
      } catch {
        deck.patchSlide(current, (s) => mergeBlank(s, layout));
      } finally {
        setLayoutBusy(null);
      }
    } else deck.patchSlide(current, (s) => mergeBlank(s, layout));
  };

  const doExport = async (kind: "pptx" | "pdf") => {
    if (exporting) return;
    setExporting({ kind, done: 0, total: slides.length });
    try {
      await deck.flush();
      if (kind === "pptx") {
        const { exportPptx } = await import("@/lib/export/pptx");
        await exportPptx({ title: deck.title, slides, theme }, (done, total) => setExporting({ kind, done, total }));
      } else {
        setRenderExport(true);
        await new Promise((r) => setTimeout(r, 400));
        const nodes = Array.from(exportRef.current?.querySelectorAll<HTMLElement>("[data-slide-stage]") ?? []);
        const { exportPdf } = await import("@/lib/export/pdf");
        await exportPdf(deck.title, nodes, (done, total) => setExporting({ kind, done, total }));
      }
      toast(kind === "pptx" ? "PowerPoint-Datei heruntergeladen" : "PDF heruntergeladen", "success");
    } catch (e) {
      console.error(e);
      toast("Der Export ist fehlgeschlagen. Bitte versuche es erneut.", "error");
    } finally {
      setExporting(null);
      setRenderExport(false);
    }
  };

  const present = async () => {
    await deck.flush();
    router.push(`/app/present/?id=${props.deck.id}&start=${current}`);
  };

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        if (e.shiftKey) deck.redo();
        else deck.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y" && !typing) {
        e.preventDefault();
        deck.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        deck.flush();
        return;
      }
      if (typing || document.querySelector("dialog[open]")) return;
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        deck.duplicateSlide(current);
      } else if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        deck.setCurrent(current + 1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        deck.setCurrent(current - 1);
      } else if ((e.key === "Delete" || e.key === "Backspace") && slides.length > 1) {
        e.preventDefault();
        deck.deleteSlide(current);
        toast("Folie gelöscht – mit ⌘Z wiederherstellen", "info");
      } else if (e.key === "F5" || (mod && e.key === "Enter")) {
        e.preventDefault();
        present();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, current, slides.length]);

  const saveTemplate = async (name: string) => {
    try {
      const t = await storeTemplate({ name, theme });
      setUserTemplates((xs) => [{ id: t.id, name: t.name, theme: t.theme }, ...xs]);
      deck.setTheme(t.theme);
      toast(`Vorlage „${name}“ gespeichert`, "success");
    } catch (e) {
      toast(errorMessage(e, "Speichern fehlgeschlagen"), "error");
      throw e;
    }
  };

  const redesign = async (instruction: string) => {
    const t = redesignTheme(theme, instruction);
    // refresh the visual rhythm: alternate list-like layouts where the content allows it
    const cycle: LayoutId[] = ["cards", "process", "bullets"];
    let k = 0;
    deck.applyAll((st) => ({
      ...st,
      theme: t,
      slides: st.slides.map((sl) => {
        if (sl.layout === "bullets" && (sl.items?.length ?? 0) >= 3 && (sl.items?.length ?? 0) <= 4 && !sl.image) {
          const l = cycle[k++ % cycle.length];
          return contentFits(sl, l) ? { ...sl, layout: l } : sl;
        }
        return sl;
      }),
    }));
    toast(`Neu gestaltet: „${t.name}“ – mit ⌘Z rückgängig machen`, "success");
  };

  const onPickImage = (img: ImageRef) => deck.patchSlide(current, { image: img });

  const panel = (t: Tab) =>
    t === "slide" && slide ? (
      <SlidePanel slide={slide} theme={theme} onText={(p, v) => deck.setText(current, p, v)} onPatch={(p) => deck.patchSlide(current, p)} onLayout={changeLayout} layoutBusy={layoutBusy} onPickImage={() => setPicker(true)} />
    ) : t === "design" ? (
      <DesignPanel theme={theme} userTemplates={userTemplates} onTheme={deck.setTheme} onSaveTemplate={saveTemplate} onRedesign={redesign} aiAvailable />
    ) : slide ? (
      <NotesPanel slide={slide} onText={(p, v) => deck.setText(current, p, v)} />
    ) : null;

  if (!slide) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas p-6 text-center">
        <div>
          <p className="text-[15px] font-medium">Diese Präsentation hat noch keine Folien.</p>
          <Button className="mt-4" onClick={() => deck.insertSlide(-1, blankSlide("title"))}>
            Erste Folie anlegen
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas">
      {/* top bar */}
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-paper px-2 sm:gap-2 sm:px-3">
        <Link href="/app/" onClick={() => deck.flush()} className="rounded-[7px] p-2 text-ink-3 hover:bg-canvas hover:text-ink" aria-label="Zur Übersicht">
          <ArrowLeft size={18} />
        </Link>
        <TitleInput value={deck.title} onChange={deck.setTitle} />
        <SaveIndicator state={deck.save} onRetry={() => deck.flush()} />
        <div className="ml-auto flex items-center gap-1">
          <div className="hidden items-center sm:flex">
            <IconBtn label="Rückgängig (⌘Z)" onClick={deck.undo} disabled={!deck.canUndo}>
              <Undo2 size={17} />
            </IconBtn>
            <IconBtn label="Wiederholen (⇧⌘Z)" onClick={deck.redo} disabled={!deck.canRedo}>
              <Redo2 size={17} />
            </IconBtn>
          </div>
          <Popover
            align="end"
            width={250}
            trigger={({ toggle, ref }) => (
              <button ref={ref} onClick={toggle} disabled={!!exporting} className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-line-2 bg-paper px-2.5 text-[14px] font-medium hover:bg-canvas disabled:opacity-60 sm:px-3">
                {exporting ? <Spinner /> : <Download size={16} />}
                <span className="hidden sm:inline">{exporting ? `${exporting.done}/${exporting.total}` : "Exportieren"}</span>
                <ChevronDown size={14} className="hidden text-ink-4 sm:block" />
              </button>
            )}
          >
            {(close) => (
              <div>
                <MenuItem icon={<Presentation size={15} />} hint=".pptx" onClick={() => (close(), doExport("pptx"))}>
                  PowerPoint
                </MenuItem>
                <MenuItem icon={<FileText size={15} />} hint=".pdf" onClick={() => (close(), doExport("pdf"))}>
                  PDF
                </MenuItem>
                <p className="px-2.5 pb-1 pt-2 text-[11px] leading-[1.45] text-ink-4">Die PowerPoint-Datei bleibt vollständig bearbeitbar. Für exakte Schriften die verwendeten Google Fonts installieren.</p>
              </div>
            )}
          </Popover>
          <Button size="sm" onClick={present} className="h-9 px-3" aria-label="Präsentieren">
            <Play size={15} fill="currentColor" />
            <span className="hidden sm:inline">Präsentieren</span>
          </Button>
        </div>
      </header>

      {deck.save === "conflict" ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#f1d9a8] bg-[#fff8eb] px-4 py-2 text-[13px] text-[#7a4a00]">
          <TriangleAlert size={15} />
          Diese Präsentation wurde in einem anderen Fenster geändert.
          <button className="font-medium underline underline-offset-2" onClick={deck.reload}>
            Neu laden
          </button>
          <button className="font-medium underline underline-offset-2" onClick={() => deck.forceSave()}>
            Meine Version behalten
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* thumbnails (desktop) */}
        <aside className="hidden w-[214px] shrink-0 flex-col border-r border-line bg-canvas md:flex">
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 thin-scroll">
            <Thumbnails
              slides={slides}
              theme={theme}
              title={deck.title}
              current={current}
              onSelect={deck.setCurrent}
              onMove={deck.moveSlide}
              onDuplicate={deck.duplicateSlide}
              onDelete={(i) => deck.deleteSlide(i)}
              orientation="vertical"
              width={164}
            />
          </div>
          <div className="border-t border-line p-3">
            <NewSlideButton theme={theme} onBlank={(l) => deck.insertSlide(current, blankSlide(l))} onAi={() => setNewDialog(true)} />
          </div>
        </aside>

        {/* stage */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-paper/70 px-3 py-2 [scrollbar-width:none]">
            <Popover
              width={300}
              trigger={({ toggle, ref }) => (
                <button ref={ref} onClick={toggle} aria-label="KI-Aktionen" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium text-ink hover:bg-canvas">
                  {aiBusy && aiBusy !== "layout" ? <Spinner className="text-accent" /> : <Wand2 size={15} className="text-accent" />}
                  KI
                  <ChevronDown size={13} className="text-ink-4" />
                </button>
              )}
            >
              {(close) => <AiMenu close={close} busy={aiBusy} onAction={(a, instruction) => runAi(a, { instruction }).catch(() => {})} onNew={() => (close(), setNewDialog(true))} />}
            </Popover>
            <span className="mx-1 h-5 w-px bg-line" />
            <Popover
              width={330}
              trigger={({ toggle, ref }) => (
                <button ref={ref} onClick={toggle} aria-label="Layout ändern" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] text-ink-2 hover:bg-canvas hover:text-ink">
                  {layoutBusy ? <Spinner /> : <LayoutTemplate size={15} />}
                  {LAYOUT_INFO.find((l) => l.id === slide.layout)?.label}
                  <ChevronDown size={13} className="text-ink-4" />
                </button>
              )}
            >
              {(close) => (
                <div className="p-1.5">
                  <LayoutPicker
                    value={slide.layout}
                    theme={theme}
                    busy={layoutBusy}
                    onPick={(l) => {
                      close();
                      changeLayout(l);
                    }}
                  />
                </div>
              )}
            </Popover>
            <button onClick={() => setPicker(true)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] text-ink-2 hover:bg-canvas hover:text-ink">
              <ImagePlus size={15} /> Bild
            </button>
            <button onClick={() => (setTab("design"), setSheet("design"))} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] text-ink-2 hover:bg-canvas hover:text-ink lg:hidden">
              <Palette size={15} /> Design
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-0.5">
              {overflow ? (
                <span className="mr-1 hidden items-center gap-1 rounded-[6px] bg-[#fff4e5] px-2 py-1 text-[12px] text-warn sm:inline-flex" title="Der Text passt nicht vollständig in das Layout">
                  <TriangleAlert size={13} /> Zu viel Text
                </span>
              ) : null}
              <IconBtn label="Folie duplizieren (⌘D)" onClick={() => deck.duplicateSlide(current)}>
                <Copy size={16} />
              </IconBtn>
              <IconBtn label="Folie löschen" onClick={() => deck.deleteSlide(current)} disabled={slides.length <= 1}>
                <Trash2 size={16} />
              </IconBtn>
            </div>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-3 sm:p-6 lg:p-10">
            <div className="w-full max-w-[1180px]">
              <div className="overflow-hidden rounded-[6px] shadow-[0_1px_3px_rgba(12,13,16,0.08),0_20px_50px_-20px_rgba(12,13,16,0.3)] ring-1 ring-black/5">
                <SlideCanvas
                  key={slide.id}
                  slide={slide}
                  theme={theme}
                  index={current}
                  total={slides.length}
                  deckTitle={deck.title}
                  sectionNumber={secs.get(slide.id)}
                  editable
                  showOverflow
                  onTextChange={(p, v) => deck.setText(current, p, v)}
                  onImageClick={() => setPicker(true)}
                />
              </div>
              <div className="mt-3 flex items-center justify-between text-[12px] text-ink-4">
                <span className="hidden sm:inline">Klicke auf einen Text, um ihn zu bearbeiten.</span>
                <div className="flex items-center gap-1 sm:ml-auto">
                  <IconBtn label="Vorherige Folie" onClick={() => deck.setCurrent(current - 1)} disabled={current === 0}>
                    <ChevronLeft size={16} />
                  </IconBtn>
                  <span className="font-mono tnum">
                    {current + 1} / {slides.length}
                  </span>
                  <IconBtn label="Nächste Folie" onClick={() => deck.setCurrent(current + 1)} disabled={current >= slides.length - 1}>
                    <ChevronRight size={16} />
                  </IconBtn>
                </div>
              </div>
            </div>
          </div>
          {/* thumbnails (mobile) */}
          <div className="shrink-0 border-t border-line bg-paper md:hidden">
            <div className="flex items-center gap-2 overflow-x-auto px-3 py-2.5 [scrollbar-width:none]">
              <Thumbnails
                slides={slides}
                theme={theme}
                title={deck.title}
                current={current}
                onSelect={deck.setCurrent}
                onMove={deck.moveSlide}
                onDuplicate={deck.duplicateSlide}
                onDelete={(i) => deck.deleteSlide(i)}
                orientation="horizontal"
                width={104}
              />
              <NewSlideButton compact theme={theme} onBlank={(l) => deck.insertSlide(current, blankSlide(l))} onAi={() => setNewDialog(true)} />
            </div>
            <nav className="grid grid-cols-3 border-t border-line pb-[env(safe-area-inset-bottom)]">
              {(
                [
                  ["slide", "Inhalt", <MoreHorizontal key="i" size={17} />],
                  ["design", "Design", <Palette key="d" size={17} />],
                  ["notes", "Notizen", <StickyNote key="n" size={17} />],
                ] as const
              ).map(([id, label, icon]) => (
                <button key={id} onClick={() => setSheet(id)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-ink-2">
                  {icon}
                  {label}
                </button>
              ))}
            </nav>
          </div>
        </main>

        {/* inspector (desktop) */}
        <aside className="hidden w-[340px] shrink-0 flex-col border-l border-line bg-paper lg:flex">
          <div className="flex shrink-0 gap-1 border-b border-line px-3 pt-2">
            {(
              [
                ["slide", "Folie"],
                ["design", "Design"],
                ["notes", "Notizen"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={clsx("-mb-px border-b-2 px-3 py-2.5 text-[13px]", tab === id ? "border-ink font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink")}>
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto thin-scroll">{panel(tab)}</div>
        </aside>
      </div>

      {/* bottom sheet (tablet / mobile) */}
      {sheet ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button className="absolute inset-0 bg-black/30" aria-label="Schließen" onClick={() => setSheet(null)} />
          <div className="anim-in absolute inset-x-0 bottom-0 flex max-h-[78dvh] flex-col rounded-t-[16px] bg-paper shadow-lg md:inset-x-auto md:right-3 md:top-3 md:bottom-3 md:w-[380px] md:max-h-none md:rounded-[14px]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex gap-1">
                {(
                  [
                    ["slide", "Folie"],
                    ["design", "Design"],
                    ["notes", "Notizen"],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} onClick={() => setSheet(id)} className={clsx("rounded-[7px] px-2.5 py-1 text-[13px]", sheet === id ? "bg-canvas font-medium" : "text-ink-3")}>
                    {label}
                  </button>
                ))}
              </div>
              <button onClick={() => setSheet(null)} className="rounded-md p-1 text-ink-3" aria-label="Schließen">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)] thin-scroll">{panel(sheet)}</div>
          </div>
        </div>
      ) : null}

      <ImagePicker key={picker ? `open-${current}` : "closed"} open={picker} onClose={() => setPicker(false)} onPick={onPickImage} initialQuery={slide.image?.query || slide.imageQuery || slide.title} theme={theme} />
      <NewSlideDialog
        open={newDialog}
        onClose={() => setNewDialog(false)}
        busy={aiBusy === "new"}
        onSubmit={async (instruction, layout) => {
          try {
            await runAi("new", { instruction, layout: layout ?? undefined });
            setNewDialog(false);
          } catch {
            /* toast shown */
          }
        }}
      />

      {/* hidden full-size render for PDF export */}
      {renderExport ? (
        <div ref={exportRef} aria-hidden style={{ position: "fixed", left: -30000, top: 0, width: 1920, pointerEvents: "none" }}>
          {slides.map((s, i) => (
            <SlideCanvas key={s.id} slide={s} theme={theme} index={i} total={slides.length} deckTitle={deck.title} sectionNumber={secs.get(s.id)} width={1920} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function IconBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} title={label} aria-label={label} className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-ink-3 hover:bg-canvas hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent">
      {children}
    </button>
  );
}

function TitleInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [v, setV] = useState(value);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- follow external title changes (undo, reload)
  useEffect(() => setV(value), [value]);
  return (
    <input
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const t = v.trim() || "Unbenannte Präsentation";
        setV(t);
        if (t !== value) onChange(t);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      maxLength={200}
      aria-label="Titel der Präsentation"
      className="h-9 min-w-0 max-w-[420px] flex-1 truncate rounded-[7px] border border-transparent bg-transparent px-2 text-[15px] font-medium outline-none hover:border-line focus:border-accent focus-visible:outline-none"
    />
  );
}

function SaveIndicator({ state, onRetry }: { state: string; onRetry: () => void }) {
  const map: Record<string, React.ReactNode> = {
    saved: (
      <>
        <Check size={14} /> Gespeichert
      </>
    ),
    dirty: <>Änderungen …</>,
    saving: (
      <>
        <Spinner className="h-3.5 w-3.5" /> Speichert
      </>
    ),
    error: (
      <button onClick={onRetry} className="inline-flex items-center gap-1 text-danger underline underline-offset-2">
        <CloudOff size={14} /> Nicht gespeichert – erneut versuchen
      </button>
    ),
    offline: (
      <>
        <CloudOff size={14} /> Offline – wird später gespeichert
      </>
    ),
    conflict: <span className="text-warn">Konflikt</span>,
  };
  return <span className="hidden shrink-0 items-center gap-1 text-[12px] text-ink-4 md:inline-flex" aria-live="polite">{map[state]}</span>;
}

function AiMenu({ close, busy, onAction, onNew }: { close: () => void; busy: string | null; onAction: (a: string, instruction?: string) => void; onNew: () => void }) {
  const [instr, setInstr] = useState("");
  return (
    <div>
      <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">Diese Folie</p>
      {AI_ACTIONS.map((a) => (
        <button
          key={a.id}
          disabled={!!busy}
          onClick={() => {
            close();
            onAction(a.id);
          }}
          className="flex w-full items-center justify-between gap-3 rounded-[7px] px-2.5 py-1.5 text-left hover:bg-canvas disabled:opacity-50"
        >
          <span className="text-[14px]">{a.label}</span>
          <span className="truncate text-[12px] text-ink-4">{a.hint}</span>
        </button>
      ))}
      <form
        className="mt-1 border-t border-line p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!instr.trim()) return;
          close();
          onAction("custom", instr.trim());
        }}
      >
        <input
          value={instr}
          onChange={(e) => setInstr(e.target.value)}
          placeholder="Eigene Anweisung, z. B. „Füge ein Beispiel hinzu“"
          className="h-9 w-full rounded-[7px] border border-line-2 px-2.5 text-[13px] outline-none focus:border-accent focus-visible:outline-none"
        />
      </form>
      <div className="border-t border-line p-1">
        <MenuItem icon={<Plus size={15} />} onClick={onNew}>
          Neue Folie mit KI …
        </MenuItem>
      </div>
    </div>
  );
}

function NewSlideButton({ theme, onBlank, onAi, compact }: { theme: Theme; onBlank: (l: LayoutId) => void; onAi: () => void; compact?: boolean }) {
  return (
    <Popover
      width={330}
      align="start"
      trigger={({ toggle, ref }) =>
        compact ? (
          <button ref={ref} onClick={toggle} className="flex h-[59px] w-12 shrink-0 items-center justify-center rounded-[6px] border border-dashed border-line-2 text-ink-3" aria-label="Neue Folie">
            <Plus size={18} />
          </button>
        ) : (
          <button ref={ref} onClick={toggle} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-line-2 bg-paper text-[13px] font-medium text-ink hover:bg-canvas">
            <Plus size={15} /> Neue Folie
          </button>
        )
      }
    >
      {(close) => (
        <div className="p-1">
          <button onClick={() => (close(), onAi())} className="mb-2 flex w-full items-center gap-2 rounded-[8px] bg-accent-soft px-3 py-2.5 text-left text-[14px] font-medium text-accent-ink hover:bg-[#e3e7ff]">
            <Wand2 size={16} /> Mit KI erstellen …
          </button>
          <p className="px-1 pb-2 text-[12px] text-ink-3">Oder leere Folie mit Layout:</p>
          <LayoutPicker
            value={"__" as LayoutId}
            theme={theme}
            onPick={(l) => {
              close();
              onBlank(l);
            }}
          />
        </div>
      )}
    </Popover>
  );
}

function NewSlideDialog({ open, onClose, onSubmit, busy }: { open: boolean; onClose: () => void; onSubmit: (instruction: string, layout: LayoutId | null) => void; busy: boolean }) {
  const [text, setText] = useState("");
  const [layout, setLayout] = useState<LayoutId | null>(null);
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fresh form each time the dialog opens
      setText("");
      setLayout(null);
    }
  }, [open]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Neue Folie mit KI"
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button loading={busy} onClick={() => text.trim().length > 2 && onSubmit(text.trim(), layout)}>
            Folie erstellen
          </Button>
        </>
      }
    >
      <div className="space-y-4 p-5">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Worum soll es auf der Folie gehen?</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            autoFocus
            placeholder="z. B. Vergleich von Wind- und Solarenergie"
            className="w-full resize-none rounded-[8px] border border-line-2 p-3 text-[14px] outline-none focus:border-accent focus-visible:outline-none"
          />
        </label>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Layout</span>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setLayout(null)} className={clsx("h-8 rounded-[7px] border px-2.5 text-[13px]", layout === null ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:bg-canvas")}>
              KI entscheidet
            </button>
            {LAYOUT_INFO.filter((l) => !["title", "closing"].includes(l.id)).map((l) => (
              <button key={l.id} onClick={() => setLayout(l.id)} className={clsx("h-8 rounded-[7px] border px-2.5 text-[13px]", layout === l.id ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:bg-canvas")}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
