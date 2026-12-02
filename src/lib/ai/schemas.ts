// JSON schemas for structured outputs.
// Constraints of the API: every object needs additionalProperties:false, at most
// 24 optional properties and 16 union types per request. Therefore every field is
// REQUIRED here and "unused" is expressed as "" / [] / "none" instead of null.
import { LAYOUTS } from "../slides/types";
import { BUILTIN_THEMES, SLIDE_FONTS } from "../slides/themes";
import { ICON_NAMES } from "../slides/icons";

const str = { type: "string" } as const;
const strArr = { type: "array", items: str } as const;

function obj(properties: Record<string, unknown>) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

export const outlineSchema = obj({
  title: str,
  subtitle: str,
  language: str,
  audience: str,
  tone: str,
  themeId: { type: "string", enum: BUILTIN_THEMES.map((t) => t.id) },
  slides: {
    type: "array",
    items: obj({
      layout: { type: "string", enum: [...LAYOUTS] },
      title: str,
      intent: str,
      keyPoints: strArr,
      imageQuery: str,
      imageSource: { type: "string", enum: ["none", "stock", "archive"] },
    }),
  },
});

export interface OutlineSlide {
  layout: (typeof LAYOUTS)[number];
  title: string;
  intent: string;
  keyPoints: string[];
  imageQuery: string;
  imageSource: "none" | "stock" | "archive";
}
export interface Outline {
  title: string;
  subtitle: string;
  language: string;
  audience: string;
  tone: string;
  themeId: string;
  slides: OutlineSlide[];
}

const slideProps = {
  layout: { type: "string", enum: [...LAYOUTS] },
  eyebrow: str,
  title: str,
  subtitle: str,
  body: str,
  items: {
    type: "array",
    items: obj({ title: str, text: str, value: str, label: str, icon: { type: "string", enum: ["", ...ICON_NAMES] } }),
  },
  columns: { type: "array", items: obj({ heading: str, items: strArr }) },
  chart: obj({
    type: { type: "string", enum: ["none", "column", "bar", "line", "pie", "doughnut"] },
    unit: str,
    categories: strArr,
    series: { type: "array", items: obj({ name: str, values: { type: "array", items: { type: "number" } } }) },
  }),
  table: obj({ headers: strArr, rows: { type: "array", items: strArr } }),
  quote: obj({ text: str, author: str, role: str }),
  source: str,
  notes: str,
};

export const slideSchema = obj(slideProps);

export const slidesSchema = obj({
  slides: { type: "array", items: slideSchema },
});

export const themeSchema = obj({
  name: str,
  description: str,
  mode: { type: "string", enum: ["light", "dark"] },
  colors: obj({
    bg: str,
    surface: str,
    text: str,
    muted: str,
    accent: str,
    accent2: str,
    onAccent: str,
    line: str,
    chart: strArr,
  }),
  fonts: obj({
    heading: { type: "string", enum: [...SLIDE_FONTS] },
    body: { type: "string", enum: [...SLIDE_FONTS] },
    headingWeight: { type: "number", enum: [400, 500, 600, 700, 800] },
  }),
  heading: obj({ uppercase: { type: "boolean" }, tracking: { type: "number" }, lineHeight: { type: "number" } }),
  style: obj({
    radius: { type: "number" },
    cards: { type: "string", enum: ["outline", "filled", "plain"] },
    titleAlign: { type: "string", enum: ["left"] },
    decoration: { type: "string", enum: ["none", "rule", "corner", "circle", "grid", "bar"] },
    imageStyle: { type: "string", enum: ["bleed", "inset"] },
    eyebrow: { type: "string", enum: ["text", "mono", "pill"] },
    footer: { type: "boolean" },
    coverStyle: { type: "string", enum: ["split", "overlay", "type"] },
    sectionStyle: { type: "string", enum: ["accent", "number", "inverse"] },
  }),
});

export const redesignSchema = obj({
  theme: themeSchema,
  layouts: { type: "array", items: obj({ index: { type: "number" }, layout: { type: "string", enum: [...LAYOUTS] } }) },
});

/** Remove empty placeholder values the schema forces the model to emit. */
export function stripEmpty(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === "" || v == null) continue;
    if (Array.isArray(v)) {
      if (!v.length) continue;
      out[k] = v.map((x) => (x && typeof x === "object" && !Array.isArray(x) ? stripEmpty(x as Record<string, unknown>) : x));
      continue;
    }
    if (typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (k === "chart" && (o.type === "none" || !Array.isArray(o.categories) || !o.categories.length)) continue;
      if (k === "table" && (!Array.isArray(o.headers) || !o.headers.length)) continue;
      if (k === "quote" && !o.text) continue;
      out[k] = stripEmpty(o);
      continue;
    }
    out[k] = v;
  }
  return out;
}
