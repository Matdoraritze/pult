import "server-only";
import type { ImageRef, Slide, Theme } from "../slides/types";
import { LAYOUTS } from "../slides/types";
import { coerceSlide, newId, repairLayout } from "../slides/validate";
import { sanitizeTheme } from "../slides/themes";
import { findImage } from "../images/search";
import { EFFORT, streamJson } from "./claude";
import { redesignSchema, slidesSchema, stripEmpty } from "./schemas";
import { SLIDE_ACTIONS, themeSystem, writerSystem } from "./prompts";

export type SlideAction = keyof typeof SLIDE_ACTIONS | "custom" | "layout" | "new";

function deckContext(title: string, slides: Slide[], index: number) {
  return `Presentation: "${title}"\nSlides:\n${slides.map((s, i) => `${i + 1}. [${s.layout}] ${s.title}${i === index ? "   <-- this slide" : ""}`).join("\n")}`;
}

function strip(s: Slide) {
  const { image, ...rest } = s;
  return { ...rest, image: image ? { provider: image.provider, alt: image.alt } : undefined };
}

export async function editSlide(opts: {
  title: string;
  slides: Slide[];
  index: number;
  action: SlideAction;
  instruction?: string;
  layout?: Slide["layout"];
}): Promise<Slide> {
  const { title, slides, index, action } = opts;
  const current = slides[index];
  let task: string;
  if (action === "new") {
    task = `Create ONE new slide that will be inserted after slide ${index + 1}. The user wants: """${opts.instruction ?? "a fitting next slide"}""". Choose the best layout${opts.layout ? ` (use layout "${opts.layout}")` : ""}. It must fit the deck's tone, language and design rules.`;
  } else if (action === "layout") {
    task = `Convert this slide to the layout "${opts.layout}". Restructure the content so it fits that layout perfectly (fill exactly the fields that layout uses). Keep language and message.\nCurrent slide JSON:\n${JSON.stringify(strip(current))}`;
  } else if (action === "custom") {
    task = `Revise this slide according to the user's instruction: """${opts.instruction ?? ""}""". Keep the layout unless the instruction asks otherwise.\nCurrent slide JSON:\n${JSON.stringify(strip(current))}`;
  } else {
    task = `${SLIDE_ACTIONS[action]}\nKeep the layout${action === "visual" ? " unless a better one fits" : ""}.\nCurrent slide JSON:\n${JSON.stringify(strip(current))}`;
  }
  let res: { slides: unknown[] };
  if (process.env.AI_PROVIDER === "mock") {
    res = { slides: [mockEdit(current, action, opts)] };
  } else {
    res = await streamJson<{ slides: unknown[] }>({
      system: writerSystem(),
      user: `${deckContext(title, slides, index)}\n\nTASK: ${task}\nReturn JSON with a "slides" array containing exactly one slide.`,
      schema: slidesSchema,
      effort: EFFORT.small,
      maxTokens: 12000,
    });
  }
  const raw = res?.slides?.[0];
  const fallbackLayout = opts.layout ?? current?.layout ?? "bullets";
  const slide = coerceSlide(stripEmpty((raw ?? {}) as Record<string, unknown>), fallbackLayout);
  if (action === "new") {
    slide.id = newId();
  } else {
    slide.id = current.id;
    slide.image = current.image;
    slide.imageQuery = current.imageQuery;
    if (current.variant !== undefined) slide.variant = current.variant;
    if (!slide.notes && current.notes) slide.notes = current.notes;
  }
  if (action === "layout" && opts.layout) {
    const fixed = repairLayout({ ...slide, layout: opts.layout });
    return fixed;
  }
  return slide;
}

function mockEdit(current: Slide | undefined, action: SlideAction, opts: { instruction?: string; layout?: Slide["layout"] }): Slide {
  if (action === "new") {
    return {
      id: newId(),
      layout: opts.layout ?? "bullets",
      title: opts.instruction ? opts.instruction.slice(0, 60) : "Neue Folie",
      items: [{ title: "Erster Punkt", text: "Kurze Erläuterung." }, { title: "Zweiter Punkt", text: "Kurze Erläuterung." }, { title: "Dritter Punkt", text: "Kurze Erläuterung." }],
    };
  }
  const c = { ...(current as Slide) };
  if (action === "shorten") c.items = c.items?.slice(0, 3).map((i) => ({ ...i, text: i.text?.split(/[.,;]/)[0] }));
  if (action === "improve") c.title = c.title.replace(/[.!]*$/, "");
  if (action === "layout" && opts.layout) c.layout = opts.layout;
  if (action === "custom") c.subtitle = opts.instruction?.slice(0, 80);
  return c;
}

/** Find an image for a new slide if its layout needs one. */
export async function imageForSlide(slide: Slide): Promise<ImageRef | null> {
  if (!["title", "image-text", "image-full"].includes(slide.layout)) return null;
  const q = slide.imageQuery || slide.title;
  if (process.env.AI_PROVIDER === "mock") return { url: "/samples/wind.jpg", provider: "sample", alt: q };
  try {
    return await findImage(q, "stock", new Set());
  } catch {
    return null;
  }
}

export async function redesignDeck(opts: { title: string; slides: Slide[]; theme: Theme; instruction?: string }) {
  if (process.env.AI_PROVIDER === "mock") {
    return { theme: opts.theme, layouts: [] as { index: number; layout: Slide["layout"] }[] };
  }
  const res = await streamJson<{ theme: Record<string, unknown>; layouts: { index: number; layout: string }[] }>({
    system:
      themeSystem() +
      `\n\nAdditionally you may improve the deck's visual rhythm by changing the layouts of some slides (field "layouts", 1-based index). Only change a layout when the slide's existing content fits the new layout without rewriting (e.g. bullets with 3–5 items → cards, process or summary; bullets with chronological items → timeline). Allowed layouts: ${LAYOUTS.join(", ")}.`,
    user: `Presentation "${opts.title}". Current design: ${JSON.stringify({ name: opts.theme.name, colors: opts.theme.colors, fonts: opts.theme.fonts })}.\nUser wish for the new design: """${opts.instruction || "A fresh, more professional and modern look that fits the topic."}"""\nSlides:\n${opts.slides.map((s, i) => `${i + 1}. [${s.layout}] ${s.title} (${s.items?.length ?? 0} items${s.items?.some((x) => x.label) ? ", has labels" : ""}${s.items?.some((x) => x.value) ? ", has values" : ""})`).join("\n")}`,
    schema: redesignSchema,
    effort: EFFORT.small,
    maxTokens: 12000,
  });
  const theme = sanitizeTheme({ ...res.theme, id: "custom" });
  const layouts = (res.layouts ?? [])
    .map((l) => ({ index: Math.round(l.index) - 1, layout: l.layout as Slide["layout"] }))
    .filter((l) => l.index >= 0 && l.index < opts.slides.length && (LAYOUTS as readonly string[]).includes(l.layout))
    .filter((l) => {
      const s = opts.slides[l.index];
      if (["title", "closing"].includes(s.layout)) return false;
      return repairLayout({ ...s, layout: l.layout }).layout === l.layout;
    });
  return { theme, layouts };
}
