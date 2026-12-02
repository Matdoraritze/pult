"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import type { ChartSpec, LayoutId, Slide, SlideItem, TableSpec } from "@/lib/slides/types";
import { ICON_NAMES, ICONS } from "@/lib/slides/icons";
import { Popover } from "@/components/ui/Popover";

export const FIELD_MAP: Record<
  LayoutId,
  { eyebrow?: boolean; subtitle?: boolean; body?: boolean; items?: (keyof SlideItem)[]; maxItems?: number; columns?: boolean; chart?: boolean; table?: boolean; quote?: boolean; source?: boolean }
> = {
  title: { eyebrow: true, subtitle: true, body: true },
  agenda: { eyebrow: true, subtitle: true, items: ["title", "text"], maxItems: 7 },
  section: { eyebrow: true, subtitle: true },
  bullets: { eyebrow: true, body: true, items: ["title", "text"], maxItems: 6, source: true },
  cards: { eyebrow: true, body: true, items: ["icon", "title", "text"], maxItems: 6 },
  "image-text": { eyebrow: true, body: true, items: ["title", "text"], maxItems: 4 },
  "image-full": { eyebrow: true, subtitle: true },
  stats: { eyebrow: true, body: true, items: ["value", "title", "text"], maxItems: 4, source: true },
  chart: { eyebrow: true, body: true, chart: true, items: ["value", "title"], maxItems: 3, source: true },
  timeline: { eyebrow: true, items: ["label", "title", "text"], maxItems: 6 },
  process: { eyebrow: true, body: true, items: ["title", "text"], maxItems: 5 },
  comparison: { eyebrow: true, columns: true },
  table: { eyebrow: true, table: true, source: true },
  quote: { quote: true },
  summary: { eyebrow: true, body: true, items: ["title", "text"], maxItems: 6 },
  closing: { eyebrow: true, subtitle: true, body: true, items: ["title", "text"], maxItems: 4 },
};

const ITEM_LABEL: Record<string, string> = { title: "Titel", text: "Text", value: "Wert", label: "Datum / Label", icon: "Icon" };

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Text input that keeps local state while typing to avoid cursor jumps. */
export function Field({
  label,
  value,
  onChange,
  multiline,
  placeholder,
  rows = 3,
  className,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  rows?: number;
  className?: string;
}) {
  const [local, setLocal] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setLocal(value);
  }, [value]);
  const cls = "w-full rounded-[7px] border border-line-2 bg-paper px-2.5 text-[14px] text-ink outline-none transition-colors focus:border-accent focus-visible:outline-none";
  const common = {
    value: local,
    placeholder,
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false;
      if (local !== value) onChange(local);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setLocal(e.target.value);
      onChange(e.target.value);
    },
  };
  return (
    <label className={clsx("block", className)}>
      {label ? <span className="mb-1 block text-[12px] font-medium text-ink-3">{label}</span> : null}
      {multiline ? <textarea {...common} rows={rows} className={clsx(cls, "resize-y py-2 leading-[1.45]")} /> : <input {...common} className={clsx(cls, "h-9")} />}
    </label>
  );
}

export function IconSelect({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return (
    <Popover
      width={300}
      trigger={({ toggle, ref }) => (
        <button ref={ref} type="button" onClick={toggle} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-line-2 hover:bg-canvas" aria-label="Icon wählen">
          <IconGlyph name={value || "circle-dot"} />
        </button>
      )}
    >
      {(close) => (
        <div className="grid grid-cols-8 gap-1 p-1">
          {ICON_NAMES.map((n) => (
            <button
              key={n}
              type="button"
              title={n}
              onClick={() => (onChange(n), close())}
              className={clsx("flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-canvas", value === n && "bg-accent-soft text-accent")}
            >
              <IconGlyph name={n} />
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

export function IconGlyph({ name, size = 17 }: { name: string; size?: number }) {
  const node = ICONS[name] ?? ICONS["circle-dot"];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {node.map(([tag, attrs], i) => {
        const Tag = tag as unknown as "path";
        return <Tag key={i} {...(attrs as Record<string, string>)} />;
      })}
    </svg>
  );
}

export function ItemsEditor({
  slide,
  fields,
  max,
  onChange,
  onText,
}: {
  slide: Slide;
  fields: (keyof SlideItem)[];
  max: number;
  onChange: (items: SlideItem[]) => void;
  onText: (path: string, v: string) => void;
}) {
  const items = slide.items ?? [];
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="group rounded-[9px] border border-line bg-canvas/40 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[11px] text-ink-4">{String(i + 1).padStart(2, "0")}</span>
            <div className="flex gap-0.5 text-ink-4">
              <button type="button" onClick={() => move(i, -1)} className="rounded p-1 hover:bg-paper hover:text-ink" aria-label="Nach oben">
                <ArrowUp size={13} />
              </button>
              <button type="button" onClick={() => move(i, 1)} className="rounded p-1 hover:bg-paper hover:text-ink" aria-label="Nach unten">
                <ArrowDown size={13} />
              </button>
              <button type="button" onClick={() => onChange(items.filter((_, k) => k !== i))} className="rounded p-1 hover:bg-paper hover:text-danger" aria-label="Entfernen">
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex gap-2">
              {fields.includes("icon") ? <IconSelect value={it.icon} onChange={(v) => onText(`items.${i}.icon`, v)} /> : null}
              {fields.includes("value") ? <Field value={it.value ?? ""} onChange={(v) => onText(`items.${i}.value`, v)} placeholder={ITEM_LABEL.value} className="w-28 shrink-0" /> : null}
              {fields.includes("label") ? <Field value={it.label ?? ""} onChange={(v) => onText(`items.${i}.label`, v)} placeholder={ITEM_LABEL.label} className="w-28 shrink-0" /> : null}
              {fields.includes("title") ? <Field value={it.title ?? ""} onChange={(v) => onText(`items.${i}.title`, v)} placeholder={ITEM_LABEL.title} className="min-w-0 flex-1" /> : null}
            </div>
            {fields.includes("text") ? <Field value={it.text ?? ""} onChange={(v) => onText(`items.${i}.text`, v)} placeholder={ITEM_LABEL.text} multiline rows={2} /> : null}
          </div>
        </div>
      ))}
      {items.length < max ? (
        <button
          type="button"
          onClick={() => onChange([...items, { title: fields.includes("title") ? "Neuer Punkt" : undefined, text: fields.includes("text") ? "" : undefined, value: fields.includes("value") ? "0" : undefined, label: fields.includes("label") ? "Datum" : undefined, icon: fields.includes("icon") ? "circle-dot" : undefined }])}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-line-2 text-[13px] text-ink-3 hover:border-ink-4 hover:text-ink"
        >
          <Plus size={14} /> Punkt hinzufügen
        </button>
      ) : null}
    </div>
  );
}

export function ColumnsEditor({ slide, onChange }: { slide: Slide; onChange: (cols: NonNullable<Slide["columns"]>) => void }) {
  const cols = slide.columns ?? [];
  return (
    <div className="space-y-3">
      {cols.map((c, i) => (
        <div key={i} className="rounded-[9px] border border-line bg-canvas/40 p-2.5">
          <div className="flex gap-2">
            <Field value={c.heading} onChange={(v) => onChange(cols.map((x, k) => (k === i ? { ...x, heading: v } : x)))} placeholder="Überschrift" className="flex-1" />
            {cols.length > 1 ? (
              <button type="button" onClick={() => onChange(cols.filter((_, k) => k !== i))} className="rounded p-2 text-ink-4 hover:text-danger" aria-label="Spalte entfernen">
                <Trash2 size={14} />
              </button>
            ) : null}
          </div>
          <Field
            className="mt-2"
            multiline
            rows={4}
            value={c.items.join("\n")}
            onChange={(v) => onChange(cols.map((x, k) => (k === i ? { ...x, items: v.split("\n").map((t) => t.trimStart()).filter((t, idx, arr) => t || idx < arr.length - 1).slice(0, 6) } : x)))}
            placeholder="Ein Punkt pro Zeile"
          />
        </div>
      ))}
      {cols.length < 3 ? (
        <button type="button" onClick={() => onChange([...cols, { heading: "Neue Spalte", items: ["Punkt"] }])} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-line-2 text-[13px] text-ink-3 hover:text-ink">
          <Plus size={14} /> Spalte hinzufügen
        </button>
      ) : null}
    </div>
  );
}

export function ChartEditor({ chart, onChange }: { chart?: ChartSpec; onChange: (c: ChartSpec) => void }) {
  const c: ChartSpec = chart ?? { type: "column", categories: ["A", "B", "C"], series: [{ name: "Wert", values: [1, 2, 3] }] };
  const set = (patch: Partial<ChartSpec>) => onChange({ ...c, ...patch });
  const pie = c.type === "pie" || c.type === "doughnut";
  const series = pie ? c.series.slice(0, 1) : c.series;
  const num = (v: string) => {
    const n = Number(v.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_96px] gap-2">
        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-ink-3">Diagrammtyp</span>
          <select value={c.type} onChange={(e) => set({ type: e.target.value as ChartSpec["type"] })} className="h-9 w-full rounded-[7px] border border-line-2 bg-paper px-2 text-[14px]">
            <option value="column">Säulen</option>
            <option value="bar">Balken</option>
            <option value="line">Linie</option>
            <option value="pie">Kreis</option>
            <option value="doughnut">Ring</option>
          </select>
        </label>
        <Field label="Einheit" value={c.unit ?? ""} onChange={(v) => set({ unit: v })} placeholder="%" />
      </div>
      <div className="overflow-x-auto rounded-[8px] border border-line thin-scroll">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-canvas">
              <th className="px-2 py-1.5 text-left font-medium text-ink-3">Kategorie</th>
              {series.map((s, si) => (
                <th key={si} className="px-1 py-1">
                  <input
                    value={s.name}
                    onChange={(e) => set({ series: c.series.map((x, k) => (k === si ? { ...x, name: e.target.value } : x)) })}
                    className="h-7 w-20 rounded-[5px] border border-transparent bg-transparent px-1 text-right font-medium text-ink-2 hover:border-line-2 focus:border-accent focus:bg-paper focus-visible:outline-none"
                    aria-label="Name der Datenreihe"
                  />
                </th>
              ))}
              <th className="w-7" />
            </tr>
          </thead>
          <tbody>
            {c.categories.map((cat, ci) => (
              <tr key={ci} className="border-t border-line">
                <td className="px-1 py-0.5">
                  <input
                    value={cat}
                    onChange={(e) => set({ categories: c.categories.map((x, k) => (k === ci ? e.target.value : x)) })}
                    className="h-7 w-full min-w-[90px] rounded-[5px] border border-transparent bg-transparent px-1 hover:border-line-2 focus:border-accent focus:bg-paper focus-visible:outline-none"
                    aria-label="Kategorie"
                  />
                </td>
                {series.map((s, si) => (
                  <td key={si} className="px-1 py-0.5">
                    <input
                      defaultValue={String(s.values[ci] ?? 0).replace(".", ",")}
                      inputMode="decimal"
                      onBlur={(e) => set({ series: c.series.map((x, k) => (k === si ? { ...x, values: c.categories.map((_, j) => (j === ci ? num(e.target.value) : (x.values[j] ?? 0))) } : x)) })}
                      className="h-7 w-20 rounded-[5px] border border-transparent bg-transparent px-1 text-right tnum hover:border-line-2 focus:border-accent focus:bg-paper focus-visible:outline-none"
                      aria-label="Wert"
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    onClick={() => set({ categories: c.categories.filter((_, k) => k !== ci), series: c.series.map((x) => ({ ...x, values: x.values.filter((_, k) => k !== ci) })) })}
                    className="p-1 text-ink-4 hover:text-danger"
                    aria-label="Zeile entfernen"
                  >
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        {c.categories.length < 12 ? (
          <button type="button" onClick={() => set({ categories: [...c.categories, "Neu"], series: c.series.map((x) => ({ ...x, values: [...x.values, 0] })) })} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-[7px] border border-dashed border-line-2 text-[12px] text-ink-3 hover:text-ink">
            <Plus size={13} /> Zeile
          </button>
        ) : null}
        {!pie && c.series.length < 3 ? (
          <button type="button" onClick={() => set({ series: [...c.series, { name: `Reihe ${c.series.length + 1}`, values: c.categories.map(() => 0) }] })} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-[7px] border border-dashed border-line-2 text-[12px] text-ink-3 hover:text-ink">
            <Plus size={13} /> Datenreihe
          </button>
        ) : null}
        {!pie && c.series.length > 1 ? (
          <button type="button" onClick={() => set({ series: c.series.slice(0, -1) })} className="flex h-8 items-center justify-center rounded-[7px] border border-line-2 px-2 text-[12px] text-ink-3 hover:text-danger">
            Reihe entfernen
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function TableEditor({ table, onChange }: { table?: TableSpec; onChange: (t: TableSpec) => void }) {
  const t: TableSpec = table ?? { headers: ["A", "B"], rows: [["", ""]] };
  const ncol = t.headers.length;
  const cell = "h-7 w-full min-w-[80px] rounded-[5px] border border-transparent bg-transparent px-1 hover:border-line-2 focus:border-accent focus:bg-paper focus-visible:outline-none";
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-[8px] border border-line thin-scroll">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-canvas">
              {t.headers.map((h, i) => (
                <th key={i} className="px-1 py-1">
                  <input value={h} onChange={(e) => onChange({ ...t, headers: t.headers.map((x, k) => (k === i ? e.target.value : x)) })} className={clsx(cell, "font-semibold")} aria-label="Spaltenüberschrift" />
                </th>
              ))}
              <th className="w-7" />
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, ri) => (
              <tr key={ri} className="border-t border-line">
                {Array.from({ length: ncol }).map((_, ci) => (
                  <td key={ci} className="px-1 py-0.5">
                    <input
                      value={r[ci] ?? ""}
                      onChange={(e) => onChange({ ...t, rows: t.rows.map((row, k) => (k === ri ? Array.from({ length: ncol }, (_, j) => (j === ci ? e.target.value : (row[j] ?? ""))) : row)) })}
                      className={cell}
                      aria-label="Zelle"
                    />
                  </td>
                ))}
                <td>
                  <button type="button" onClick={() => onChange({ ...t, rows: t.rows.filter((_, k) => k !== ri) })} className="p-1 text-ink-4 hover:text-danger" aria-label="Zeile entfernen">
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        {t.rows.length < 8 ? (
          <button type="button" onClick={() => onChange({ ...t, rows: [...t.rows, Array(ncol).fill("")] })} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-[7px] border border-dashed border-line-2 text-[12px] text-ink-3 hover:text-ink">
            <Plus size={13} /> Zeile
          </button>
        ) : null}
        {ncol < 5 ? (
          <button type="button" onClick={() => onChange({ headers: [...t.headers, "Neu"], rows: t.rows.map((r) => [...r, ""]) })} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-[7px] border border-dashed border-line-2 text-[12px] text-ink-3 hover:text-ink">
            <Plus size={13} /> Spalte
          </button>
        ) : null}
        {ncol > 1 ? (
          <button type="button" onClick={() => onChange({ headers: t.headers.slice(0, -1), rows: t.rows.map((r) => r.slice(0, ncol - 1)) })} className="flex h-8 items-center rounded-[7px] border border-line-2 px-2 text-[12px] text-ink-3 hover:text-danger">
            Spalte entfernen
          </button>
        ) : null}
      </div>
    </div>
  );
}
