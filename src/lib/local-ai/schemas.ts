// Compact JSON schemas for small local models (grammar-constrained decoding).
import { ICON_NAMES } from "../slides/icons";
import type { LayoutId } from "../slides/types";

const str = { type: "string" } as const;
const obj = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: "object", properties, required, additionalProperties: false });
const arr = (items: unknown, min: number, max: number) => ({ type: "array", items, minItems: min, maxItems: max });

/** Layouts the local generator chooses from for content slides. */
export const CONTENT_LAYOUTS = ["bullets", "cards", "stats", "timeline", "process", "comparison", "image-text", "table"] as const;
export type ContentLayout = (typeof CONTENT_LAYOUTS)[number];

export function outlineSchema(count: number) {
  return obj({
    title: str,
    subtitle: str,
    slides: arr(obj({ title: str, layout: { type: "string", enum: [...CONTENT_LAYOUTS] }, focus: str, imageQuery: str }), count, count),
  });
}

export interface LocalOutline {
  title: string;
  subtitle: string;
  slides: { title: string; layout: ContentLayout; focus: string; imageQuery: string }[];
}

const notes = str;

export const SLIDE_SCHEMAS: Partial<Record<LayoutId, object>> = {
  bullets: obj({ title: str, items: arr(obj({ title: str, text: str }), 3, 5), notes }),
  cards: obj({ title: str, items: arr(obj({ icon: { type: "string", enum: ICON_NAMES }, title: str, text: str }), 3, 4), notes }),
  stats: obj({ title: str, items: arr(obj({ value: str, title: str, text: str }), 2, 3), notes }),
  timeline: obj({ title: str, items: arr(obj({ label: str, title: str, text: str }), 3, 5), notes }),
  process: obj({ title: str, items: arr(obj({ title: str, text: str }), 3, 5), notes }),
  comparison: obj({ title: str, columns: arr(obj({ heading: str, items: arr(str, 3, 4) }), 2, 2), notes }),
  "image-text": obj({ title: str, body: str, items: arr(obj({ text: str }), 0, 2), notes }),
  table: obj({ title: str, table: obj({ headers: arr(str, 2, 3), rows: arr(arr(str, 2, 3), 3, 5) }), notes }),
  summary: obj({ title: str, items: arr(obj({ title: str, text: str }), 3, 4), notes }),
  agenda: obj({ title: str, items: arr(obj({ title: str }), 3, 6) }),
  title: obj({ title: str, subtitle: str }),
  section: obj({ title: str, subtitle: str }),
  quote: obj({ quote: obj({ text: str, author: str, role: str }), notes }),
  chart: obj({ title: str, body: str, notes }),
  "image-full": obj({ title: str, subtitle: str, notes }),
  closing: obj({ title: str, subtitle: str }),
};

/** Writing guidance per layout incl. hard character limits of the design. */
export const LAYOUT_HINTS: Record<string, string> = {
  bullets: "3–5 Punkte. Jeder Punkt: title (max. 40 Zeichen, prägnant) und text (max. 110 Zeichen, ein erklärender Satz).",
  cards: "3–4 gleichrangige Aspekte nebeneinander. icon passend wählen, title max. 26 Zeichen, text max. 95 Zeichen.",
  stats: "2–3 wichtige Zahlen AUS DEM QUELLTEXT. value kurz (z. B. „1789“, „73 %“, „3 Mio.“), title max. 30 Zeichen, text max. 80 Zeichen. Keine erfundenen Zahlen.",
  timeline: "3–5 Ereignisse in zeitlicher Reihenfolge AUS DEM QUELLTEXT. label = Jahr/Datum (max. 12 Zeichen), title max. 24 Zeichen, text max. 70 Zeichen.",
  process: "3–5 aufeinanderfolgende Schritte. title max. 24 Zeichen, text max. 85 Zeichen.",
  comparison: "Genau 2 Spalten (z. B. Vorteile/Nachteile, vorher/nachher). heading max. 26 Zeichen, je 3–4 Punkte mit max. 55 Zeichen.",
  "image-text": "body: 2–3 Sätze, max. 280 Zeichen. Optional 1–2 kurze Punkte (max. 65 Zeichen).",
  table: "Kleine Tabelle mit 2–3 Spalten und 3–5 Zeilen, Zellen max. 40 Zeichen. Nur Fakten aus dem Quelltext.",
  summary: "3–4 Kernaussagen der gesamten Präsentation. title max. 38 Zeichen, text max. 85 Zeichen.",
};
