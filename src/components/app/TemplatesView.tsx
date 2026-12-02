"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Plus, Wand2, Pencil, Trash2, ArrowRight } from "lucide-react";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/client/api";
import { BUILTIN_THEMES, SLIDE_FONTS } from "@/lib/slides/themes";
import { isDark, mix, normalizeHex, readableOn } from "@/lib/slides/color";
import { SAMPLE_CLIMATE } from "@/lib/slides/samples";
import type { Slide, Theme } from "@/lib/slides/types";

export interface TemplateItem {
  id: string;
  name: string;
  description?: string | null;
  theme: Theme;
}

const PREVIEW_IDS = ["s1", "s10", "s5", "s6"];
const previewSlides: Slide[] = PREVIEW_IDS.map((id) => SAMPLE_CLIMATE.slides.find((s) => s.id === id)!);

function Preview({ theme, count = 2, width }: { theme: Theme; count?: number; width?: number }) {
  return (
    <div className={clsx("grid gap-1.5", count > 1 && "grid-cols-2")}>
      {previewSlides.slice(0, count).map((s, i) => (
        <div key={s.id} className="overflow-hidden rounded-[4px] ring-1 ring-black/5">
          <SlideCanvas slide={s} theme={theme} index={i} total={16} deckTitle="Klimawandel verstehen" width={width} />
        </div>
      ))}
    </div>
  );
}

export function TemplatesView({ initial, aiAvailable }: { initial: TemplateItem[]; aiAvailable: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [mine, setMine] = useState(initial);
  const [editing, setEditing] = useState<{ id: string | null; name: string; description: string; theme: Theme } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const use = (id: string) => router.push(`/app?theme=${encodeURIComponent(id)}`);

  const save = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      toast("Bitte gib der Vorlage einen Namen.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing.id) {
        await api(`/api/templates/${editing.id}`, { method: "PATCH", body: { name: editing.name, description: editing.description, theme: editing.theme } });
        setMine((xs) => xs.map((x) => (x.id === editing.id ? { ...x, name: editing.name, description: editing.description, theme: { ...editing.theme, id: x.id, name: editing.name } } : x)));
      } else {
        const r = await api<{ template: TemplateItem }>("/api/templates", { body: { name: editing.name, description: editing.description, theme: editing.theme } });
        setMine((xs) => [r.template, ...xs]);
      }
      toast("Vorlage gespeichert", "success");
      setEditing(null);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Speichern fehlgeschlagen", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: TemplateItem) => {
    if (!confirm(`Vorlage „${t.name}“ löschen?`)) return;
    try {
      await api(`/api/templates/${t.id}`, { method: "DELETE" });
      setMine((xs) => xs.filter((x) => x.id !== t.id));
      toast("Vorlage gelöscht", "success");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Löschen fehlgeschlagen", "error");
    }
  };

  const generate = async () => {
    if (aiText.trim().length < 3) return;
    setAiBusy(true);
    try {
      const r = await api<{ theme: Theme }>("/api/ai/theme", { body: { description: aiText.trim() } });
      setAiOpen(false);
      setEditing({ id: null, name: r.theme.name || "Eigene Vorlage", description: r.theme.description ?? aiText.trim().slice(0, 200), theme: r.theme });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Die Vorlage konnte nicht erstellt werden.", "error");
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Vorlagen</h1>
          <p className="mt-1.5 max-w-[560px] text-[14px] text-ink-3">Ein vollständiges Designsystem aus Farben, Schriften und Formen. Wähle eine Vorlage für neue Präsentationen oder erstelle deine eigene.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing({ id: null, name: "", description: "", theme: { ...BUILTIN_THEMES[0], id: "custom", name: "" } })}>
            <Plus size={16} /> Neue Vorlage
          </Button>
          {aiAvailable ? (
            <Button onClick={() => setAiOpen(true)}>
              <Wand2 size={16} /> Mit KI erstellen
            </Button>
          ) : null}
        </div>
      </div>

      <section className="pt-8">
        <h2 className="mb-4 text-[15px] font-semibold">Meine Vorlagen</h2>
        {mine.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-line-2 px-6 py-10 text-center text-[14px] text-ink-3">
            Noch keine eigenen Vorlagen. Erstelle eine – zum Beispiel: <span className="text-ink-2">„minimalistisch, dunkler Hintergrund, weiße Schrift, rote Akzente“</span>.
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((t) => (
              <li key={t.id} className="rounded-[12px] border border-line p-3">
                <Preview theme={t.theme} />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{t.name}</p>
                    {t.description ? <p className="truncate text-[12px] text-ink-3">{t.description}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => setEditing({ id: t.id, name: t.name, description: t.description ?? "", theme: t.theme })} className="rounded-[6px] p-1.5 text-ink-3 hover:bg-canvas hover:text-ink" aria-label="Bearbeiten">
                      <Pencil size={15} />
                    </button>
                    <button onClick={() => remove(t)} className="rounded-[6px] p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger" aria-label="Löschen">
                      <Trash2 size={15} />
                    </button>
                    <Button size="sm" variant="secondary" onClick={() => use(t.id)}>
                      Verwenden
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="pt-12">
        <h2 className="mb-4 text-[15px] font-semibold">Pult-Vorlagen</h2>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {BUILTIN_THEMES.map((t) => (
            <li key={t.id} className="group rounded-[12px] border border-line p-3 transition-colors hover:border-line-2">
              <Preview theme={t} />
              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium">{t.name}</p>
                  <p className="truncate text-[12px] text-ink-3">{t.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button onClick={() => setEditing({ id: null, name: `${t.name} (angepasst)`, description: t.description ?? "", theme: { ...t, id: "custom" } })} className="rounded-[6px] p-1.5 text-ink-3 hover:bg-canvas hover:text-ink" aria-label="Anpassen" title="Als eigene Vorlage anpassen">
                    <Pencil size={15} />
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => use(t.id)}>
                    Verwenden <ArrowRight size={14} />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Dialog open={aiOpen} onClose={() => setAiOpen(false)} title="Vorlage mit KI erstellen" width={520}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAiOpen(false)}>
              Abbrechen
            </Button>
            <Button loading={aiBusy} onClick={generate}>
              Vorlage erstellen
            </Button>
          </>
        }
      >
        <div className="p-5">
          <label className="mb-1.5 block text-[13px] font-medium text-ink-2" htmlFor="tpl-ai">
            Beschreibe das gewünschte Design
          </label>
          <textarea
            id="tpl-ai"
            value={aiText}
            onChange={(e) => setAiText(e.target.value)}
            rows={4}
            autoFocus
            placeholder="z. B. Erstelle eine minimalistische Präsentationsvorlage mit dunklem Hintergrund, weißer Schrift und roten Akzenten."
            className="w-full resize-none rounded-[8px] border border-line-2 p-3 text-[14px] outline-none focus:border-accent focus-visible:outline-none"
          />
          <p className="mt-2 text-[12px] text-ink-4">Du siehst das Ergebnis vor dem Speichern und kannst alles anpassen.</p>
        </div>
      </Dialog>

      {editing ? <ThemeEditor value={editing} onChange={setEditing} onClose={() => setEditing(null)} onSave={save} saving={saving} /> : null}
    </main>
  );
}

function ThemeEditor({
  value,
  onChange,
  onClose,
  onSave,
  saving,
}: {
  value: { id: string | null; name: string; description: string; theme: Theme };
  onChange: (v: { id: string | null; name: string; description: string; theme: Theme }) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const t = value.theme;
  const setT = (patch: Partial<Theme>) => onChange({ ...value, theme: { ...t, ...patch } });
  const setColors = (patch: Partial<Theme["colors"]>) => {
    const c = { ...t.colors, ...patch };
    if (patch.bg || patch.text) {
      c.muted = mix(c.text, c.bg, 0.42);
      c.line = mix(c.bg, c.text, 0.12);
      c.surface = mix(c.bg, c.text, isDark(c.bg) ? 0.08 : 0.045);
    }
    if (patch.accent) {
      c.onAccent = readableOn(c.accent);
      c.chart = [c.accent, ...t.colors.chart.slice(1)];
    }
    if (patch.accent2) c.chart = [c.chart[0], c.accent2, ...t.colors.chart.slice(2)];
    setT({ colors: c, mode: isDark(c.bg) ? "dark" : "light" });
  };
  const setStyle = (patch: Partial<Theme["style"]>) => setT({ style: { ...t.style, ...patch } });
  const sel = "h-9 w-full rounded-[7px] border border-line-2 bg-paper px-2 text-[14px]";
  const lab = "mb-1 block text-[12px] font-medium text-ink-3";
  const colorIn = (label: string, key: keyof Theme["colors"]) => (
    <label className="flex items-center gap-2">
      <input type="color" value={t.colors[key] as string} onChange={(e) => setColors({ [key]: normalizeHex(e.target.value) } as Partial<Theme["colors"]>)} className="h-8 w-9 cursor-pointer rounded-[6px] border border-line-2 bg-paper p-0.5" />
      <span className="text-[13px]">{label}</span>
    </label>
  );
  const preview = useMemo(() => t, [t]);
  return (
    <Dialog open onClose={onClose} title={value.id ? "Vorlage bearbeiten" : "Neue Vorlage"} width={1120}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button loading={saving} onClick={onSave}>
            Vorlage speichern
          </Button>
        </>
      }
    >
      <div className="grid md:grid-cols-[320px_1fr]">
        <div className="space-y-5 border-b border-line p-5 md:border-b-0 md:border-r">
          <div className="space-y-2.5">
            <label className="block">
              <span className={lab}>Name</span>
              <input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} className={clsx(sel, "px-2.5 outline-none focus:border-accent focus-visible:outline-none")} placeholder="z. B. Firmendesign" />
            </label>
            <label className="block">
              <span className={lab}>Beschreibung</span>
              <input value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })} className={clsx(sel, "px-2.5 outline-none focus:border-accent focus-visible:outline-none")} placeholder="optional" />
            </label>
          </div>
          <div>
            <p className={lab}>Farben</p>
            <div className="grid grid-cols-2 gap-2.5">
              {colorIn("Hintergrund", "bg")}
              {colorIn("Text", "text")}
              {colorIn("Akzent", "accent")}
              {colorIn("Zweitfarbe", "accent2")}
              {colorIn("Flächen", "surface")}
              {colorIn("Nebentext", "muted")}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="col-span-2 block">
              <span className={lab}>Schrift Überschriften</span>
              <select value={t.fonts.heading} onChange={(e) => setT({ fonts: { ...t.fonts, heading: e.target.value } })} className={sel}>
                {SLIDE_FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="col-span-2 block">
              <span className={lab}>Schrift Fließtext</span>
              <select value={t.fonts.body} onChange={(e) => setT({ fonts: { ...t.fonts, body: e.target.value } })} className={sel}>
                {SLIDE_FONTS.filter((f) => f !== "JetBrains Mono").map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={lab}>Stärke</span>
              <select value={t.fonts.headingWeight} onChange={(e) => setT({ fonts: { ...t.fonts, headingWeight: Number(e.target.value) } })} className={sel}>
                {[400, 500, 600, 700, 800].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={lab}>Karten</span>
              <select value={t.style.cards} onChange={(e) => setStyle({ cards: e.target.value as Theme["style"]["cards"] })} className={sel}>
                <option value="filled">Gefüllt</option>
                <option value="outline">Kontur</option>
                <option value="plain">Ohne</option>
              </select>
            </label>
            <label className="block">
              <span className={lab}>Titelfolie</span>
              <select value={t.style.coverStyle} onChange={(e) => setStyle({ coverStyle: e.target.value as Theme["style"]["coverStyle"] })} className={sel}>
                <option value="split">Geteilt mit Bild</option>
                <option value="overlay">Bild im Hintergrund</option>
                <option value="type">Typografisch</option>
              </select>
            </label>
            <label className="block">
              <span className={lab}>Kapitelfolien</span>
              <select value={t.style.sectionStyle} onChange={(e) => setStyle({ sectionStyle: e.target.value as Theme["style"]["sectionStyle"] })} className={sel}>
                <option value="accent">Akzentfläche</option>
                <option value="number">Große Nummer</option>
                <option value="inverse">Invertiert</option>
              </select>
            </label>
            <label className="block">
              <span className={lab}>Dekoration</span>
              <select value={t.style.decoration} onChange={(e) => setStyle({ decoration: e.target.value as Theme["style"]["decoration"] })} className={sel}>
                <option value="none">Keine</option>
                <option value="bar">Balken</option>
                <option value="rule">Linie</option>
                <option value="corner">Ecke</option>
                <option value="circle">Kreis</option>
                <option value="grid">Punktraster</option>
              </select>
            </label>
            <label className="block">
              <span className={lab}>Überzeile</span>
              <select value={t.style.eyebrow} onChange={(e) => setStyle({ eyebrow: e.target.value as Theme["style"]["eyebrow"] })} className={sel}>
                <option value="mono">Monospace</option>
                <option value="text">Versal</option>
                <option value="pill">Etikett</option>
              </select>
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 flex justify-between text-[12px] font-medium text-ink-3">
                Eckenradius <span className="tnum">{t.style.radius}px</span>
              </span>
              <input type="range" min={0} max={32} value={t.style.radius} onChange={(e) => setStyle({ radius: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
            </label>
            <label className="col-span-2 flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={!!t.heading.uppercase} onChange={(e) => setT({ heading: { ...t.heading, uppercase: e.target.checked } })} className="h-4 w-4 accent-[var(--accent)]" />
              Überschriften in Großbuchstaben
            </label>
            <label className="col-span-2 flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={t.style.footer} onChange={(e) => setStyle({ footer: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
              Fußzeile mit Seitenzahl
            </label>
            <label className="col-span-2 flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={t.style.imageStyle === "bleed"} onChange={(e) => setStyle({ imageStyle: e.target.checked ? "bleed" : "inset" })} className="h-4 w-4 accent-[var(--accent)]" />
              Bilder randlos (bis zur Folienkante)
            </label>
          </div>
        </div>
        <div className="bg-canvas p-5">
          <p className="mb-3 text-[12px] font-medium text-ink-3">Vorschau</p>
          <Preview theme={preview} count={4} />
        </div>
      </div>
    </Dialog>
  );
}
