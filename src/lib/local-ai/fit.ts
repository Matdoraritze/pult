// Post-processing for model output: enforce the design's text limits and
// shrink slides that still overflow their layout.
import type { Slide, Theme } from "../slides/types";
import { renderSlide } from "../slides/layout";

export function clip(s: string | undefined, max: number): string | undefined {
  if (!s) return s;
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:–-]$/, "") + "…";
}

const LIMITS: Record<string, { title: number; itemTitle: number; itemText: number; body: number }> = {
  bullets: { title: 70, itemTitle: 44, itemText: 120, body: 180 },
  cards: { title: 70, itemTitle: 30, itemText: 100, body: 160 },
  stats: { title: 70, itemTitle: 34, itemText: 85, body: 160 },
  timeline: { title: 70, itemTitle: 28, itemText: 75, body: 0 },
  process: { title: 70, itemTitle: 28, itemText: 90, body: 160 },
  comparison: { title: 70, itemTitle: 30, itemText: 60, body: 0 },
  "image-text": { title: 70, itemTitle: 40, itemText: 70, body: 300 },
  table: { title: 70, itemTitle: 40, itemText: 45, body: 0 },
  summary: { title: 60, itemTitle: 42, itemText: 90, body: 160 },
  agenda: { title: 40, itemTitle: 48, itemText: 60, body: 0 },
};

export function clampSlide(s: Slide): Slide {
  const L = LIMITS[s.layout] ?? LIMITS.bullets;
  const out: Slide = { ...s, title: clip(s.title, L.title) ?? "" };
  if (out.body && L.body) out.body = clip(out.body, L.body);
  if (out.items)
    out.items = out.items.map((i) => ({
      ...i,
      title: clip(i.title, L.itemTitle),
      text: clip(i.text, L.itemText),
      value: clip(i.value, 14),
      label: clip(i.label, 14),
    }));
  if (out.columns) out.columns = out.columns.map((c) => ({ heading: clip(c.heading, 30) ?? "", items: c.items.map((x) => clip(x, L.itemText) ?? "").filter(Boolean) }));
  if (out.table) out.table = { headers: out.table.headers.map((h) => clip(h, 30) ?? ""), rows: out.table.rows.map((r) => r.map((c) => clip(c, L.itemText) ?? "")) };
  if (out.notes) out.notes = clip(out.notes, 900);
  return out;
}

/** Shrink content until the slide fits (fewer items, shorter texts). */
export function autoFit(slide: Slide, theme: Theme, ctx: { index: number; total: number; deckTitle: string; sectionNumber?: number }): { slide: Slide; changed: boolean } {
  let s = slide;
  let changed = false;
  for (let round = 0; round < 5; round++) {
    if (!renderSlide(s, theme, ctx).overflow) return { slide: s, changed };
    changed = true;
    if (s.items && s.items.length > 3 && round < 2) {
      s = { ...s, items: s.items.slice(0, s.items.length - 1) };
      continue;
    }
    const f = 0.82;
    s = {
      ...s,
      title: clip(s.title, Math.max(30, Math.floor(s.title.length * f))) ?? s.title,
      body: s.body ? clip(s.body, Math.max(60, Math.floor(s.body.length * f))) : s.body,
      items: s.items?.map((i) => ({ ...i, text: i.text ? clip(i.text, Math.max(40, Math.floor(i.text.length * f))) : i.text })),
      columns: s.columns?.map((c) => ({ ...c, items: c.items.map((x) => clip(x, Math.max(30, Math.floor(x.length * f))) ?? x) })),
    };
  }
  return { slide: s, changed };
}
