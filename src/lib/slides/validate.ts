import { z } from "zod";
import { LAYOUTS, type ImageRef, type Slide, type SlideItem } from "./types";
import { ICON_NAMES } from "./icons";

const str = (max: number) => z.string().max(max);

export const imageRefSchema = z.object({
  url: str(2048),
  alt: str(300).optional(),
  credit: str(300).optional(),
  creditUrl: str(2048).optional(),
  license: str(120).optional(),
  provider: z.enum(["wikimedia", "pexels", "unsplash", "openverse", "upload", "ai", "sample"]),
  query: str(300).optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  focalX: z.number().min(0).max(1).optional(),
  focalY: z.number().min(0).max(1).optional(),
});

export const slideSchema = z.object({
  id: str(64),
  layout: z.enum(LAYOUTS),
  variant: z.number().int().min(0).max(9).optional(),
  eyebrow: str(120).optional(),
  title: str(400),
  subtitle: str(600).optional(),
  body: str(3000).optional(),
  items: z
    .array(z.object({ title: str(300).optional(), text: str(1200).optional(), value: str(60).optional(), label: str(80).optional(), icon: str(40).optional() }))
    .max(12)
    .optional(),
  columns: z.array(z.object({ heading: str(200), items: z.array(str(500)).max(10) })).max(4).optional(),
  chart: z
    .object({
      type: z.enum(["column", "bar", "line", "pie", "doughnut"]),
      categories: z.array(str(120)).max(24),
      series: z.array(z.object({ name: str(120), values: z.array(z.number()).max(24) })).max(6),
      unit: str(20).optional(),
    })
    .optional(),
  table: z.object({ headers: z.array(str(200)).max(8), rows: z.array(z.array(str(400)).max(8)).max(16) }).optional(),
  quote: z.object({ text: str(800), author: str(200).optional(), role: str(200).optional() }).optional(),
  image: imageRefSchema.nullable().optional(),
  imageQuery: str(300).optional(),
  notes: str(6000).optional(),
  source: str(400).optional(),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  background: z.enum(["default", "accent", "inverse"]).optional(),
});

export const slidesSchema = z.array(slideSchema).max(60);

export function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function s(v: unknown, max: number): string | undefined {
  if (typeof v !== "string" && typeof v !== "number") return undefined;
  const t = String(v).replace(/\s+\n/g, "\n").trim();
  return t ? t.slice(0, max) : undefined;
}

/** Lenient cleanup for AI generated slides: never throws, fixes what it can. */
export function coerceSlide(raw: unknown, fallbackLayout: Slide["layout"] = "bullets"): Slide {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const layout = (LAYOUTS as readonly string[]).includes(String(r.layout)) ? (r.layout as Slide["layout"]) : fallbackLayout;
  const slide: Slide = { id: s(r.id, 64) ?? newId(), layout, title: s(r.title, 400) ?? "" };
  const eyebrow = s(r.eyebrow, 120);
  if (eyebrow) slide.eyebrow = eyebrow;
  const subtitle = s(r.subtitle, 600);
  if (subtitle) slide.subtitle = subtitle;
  const body = s(r.body, 3000);
  if (body) slide.body = body;
  if (Array.isArray(r.items)) {
    const items: SlideItem[] = r.items.slice(0, 8).map((it) => {
      const o = (it && typeof it === "object" ? it : { text: it }) as Record<string, unknown>;
      const item: SlideItem = {};
      const t = s(o.title, 300);
      const x = s(o.text, 1200);
      const v = s(o.value, 60);
      const l = s(o.label, 80);
      const ic = s(o.icon, 40);
      if (t) item.title = t;
      if (x) item.text = x;
      if (v) item.value = v;
      if (l) item.label = l;
      if (ic && ICON_NAMES.includes(ic)) item.icon = ic;
      return item;
    });
    const nonEmpty = items.filter((i) => Object.keys(i).length > 0);
    if (nonEmpty.length) slide.items = nonEmpty;
  }
  if (Array.isArray(r.columns)) {
    const cols = r.columns
      .slice(0, 3)
      .map((c) => {
        const o = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
        return {
          heading: s(o.heading, 200) ?? "",
          items: Array.isArray(o.items) ? (o.items.map((x) => s(x, 500)).filter(Boolean) as string[]).slice(0, 6) : [],
        };
      })
      .filter((c) => c.heading || c.items.length);
    if (cols.length) slide.columns = cols;
  }
  if (r.chart && typeof r.chart === "object") {
    const c = r.chart as Record<string, unknown>;
    const type = ["column", "bar", "line", "pie", "doughnut"].includes(String(c.type)) ? (c.type as "column") : "column";
    const categories = Array.isArray(c.categories) ? (c.categories.map((x) => s(x, 120) ?? "").slice(0, 12) as string[]) : [];
    const series = Array.isArray(c.series)
      ? c.series.slice(0, 4).map((se) => {
          const o = (se && typeof se === "object" ? se : {}) as Record<string, unknown>;
          const values = Array.isArray(o.values) ? o.values.slice(0, categories.length).map((v) => (Number.isFinite(Number(String(v).replace(",", "."))) ? Number(String(v).replace(",", ".")) : 0)) : [];
          return { name: s(o.name, 120) ?? "", values };
        })
      : [];
    if (categories.length && series.some((x) => x.values.length)) {
      slide.chart = { type, categories, series, unit: s(c.unit, 20) };
    }
  }
  if (r.table && typeof r.table === "object") {
    const t = r.table as Record<string, unknown>;
    const headers = Array.isArray(t.headers) ? (t.headers.map((h) => s(h, 200) ?? "").slice(0, 6) as string[]) : [];
    const rows = Array.isArray(t.rows)
      ? t.rows.slice(0, 8).map((row) => (Array.isArray(row) ? row.slice(0, Math.max(headers.length, 1)).map((x) => s(x, 400) ?? "") : []))
      : [];
    if (headers.length && rows.length) slide.table = { headers, rows };
  }
  if (r.quote && typeof r.quote === "object") {
    const q = r.quote as Record<string, unknown>;
    const text = s(q.text, 800);
    if (text) slide.quote = { text, author: s(q.author, 200), role: s(q.role, 200) };
  }
  if (r.image && typeof r.image === "object") {
    const parsed = imageRefSchema.safeParse(r.image);
    if (parsed.success) slide.image = parsed.data as ImageRef;
  }
  const iq = s(r.imageQuery, 300);
  if (iq) slide.imageQuery = iq;
  const notes = s(r.notes, 6000);
  if (notes) slide.notes = notes;
  const source = s(r.source, 400);
  if (source) slide.source = source;
  if (typeof r.variant === "number" && Number.isInteger(r.variant)) slide.variant = Math.max(0, Math.min(9, r.variant));
  if (r.background === "accent" || r.background === "inverse") slide.background = r.background;
  return repairLayout(slide);
}

/** Make sure a slide's layout has the data it needs; otherwise pick a compatible layout. */
export function repairLayout(slide: Slide): Slide {
  const n = slide.items?.length ?? 0;
  switch (slide.layout) {
    case "chart":
      if (!slide.chart) return { ...slide, layout: n ? "bullets" : "bullets" };
      break;
    case "table":
      if (!slide.table) return { ...slide, layout: "bullets" };
      break;
    case "comparison":
      if (!slide.columns || slide.columns.length < 2) {
        if (n) return { ...slide, layout: "bullets" };
      }
      break;
    case "quote":
      if (!slide.quote) return { ...slide, layout: slide.body ? "bullets" : "section" };
      break;
    case "stats":
      if (!slide.items?.some((i) => i.value)) return { ...slide, layout: n ? "cards" : "bullets" };
      break;
    case "timeline":
      if (n < 2) return { ...slide, layout: "bullets" };
      break;
    case "cards":
    case "process":
    case "summary":
    case "agenda":
      if (n < 2) return { ...slide, layout: "bullets" };
      break;
  }
  return slide;
}
