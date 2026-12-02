import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import type { GenerationSettings, ImageRef, Slide, Theme } from "../slides/types";
import { DEFAULT_THEME_ID, DESIGN_PRESETS, STYLE_PRESETS, getBuiltinTheme, sanitizeTheme, themeFromAccent } from "../slides/themes";
import { coerceSlide, newId } from "../slides/validate";
import { renderSlide, sectionNumbers } from "../slides/layout";
import { resolveTheme } from "../presentations";
import { findImage } from "../images/search";
import { aiImagesAvailable, generateAiImage } from "../images/ai";
import { AiError, EFFORT, research, streamJson } from "./claude";
import { outlineSchema, slidesSchema, stripEmpty, themeSchema, type Outline, type OutlineSlide } from "./schemas";
import { audienceGuide, outlineSystem, slideCountGuide, styleGuide, themeSystem, writerSystem } from "./prompts";
import { mockGenerate } from "./mock";

export type Stage = "analyze" | "research" | "structure" | "write" | "design" | "images" | "finalize";

export type GenEvent =
  | { type: "created"; id: string }
  | { type: "stage"; stage: Stage; status: "active" | "done" | "skipped"; message?: string }
  | { type: "research"; query: string }
  | { type: "outline"; title: string; slides: { title: string; layout: string }[] }
  | { type: "slide"; index: number; slide: Slide }
  | { type: "theme"; theme: Theme }
  | { type: "image"; index: number; image: ImageRef }
  | { type: "progress"; stage: Stage; done: number; total: number }
  | { type: "done"; id: string }
  | { type: "error"; message: string; code?: string };

export interface GenerateInput {
  userId: string;
  prompt: string;
  settings: GenerationSettings & { designPrompt?: string | null; designPreset?: string | null };
  emit: (e: GenEvent) => void;
}

const IMAGE_LAYOUTS = new Set(["title", "image-text", "image-full"]);

/** Decide the theme from explicit user choices (null = let the AI choose). */
async function themeFromSettings(s: GenerateInput["settings"], userId: string): Promise<Theme | null> {
  if (s.themeId) {
    const t = await resolveTheme(s.themeId, userId);
    if (t) return t;
  }
  if (s.colorHint && /^#?[0-9a-f]{6}$/i.test(s.colorHint)) {
    const dark = s.designPreset === "dunkel";
    return themeFromAccent(s.colorHint.startsWith("#") ? s.colorHint : "#" + s.colorHint, dark ? "dark" : "light");
  }
  if (s.designPreset && DESIGN_PRESETS[s.designPreset]) return getBuiltinTheme(DESIGN_PRESETS[s.designPreset]) ?? null;
  if (s.style && STYLE_PRESETS[s.style]) return getBuiltinTheme(STYLE_PRESETS[s.style]) ?? null;
  return null;
}

export async function generateTheme(description: string): Promise<Theme> {
  const raw = await streamJson<Record<string, unknown>>({
    system: themeSystem(),
    user: `Design description: ${description}`,
    schema: themeSchema,
    effort: EFFORT.small,
    maxTokens: 12000,
  });
  return sanitizeTheme({ ...raw, id: "custom" });
}

function settingsText(s: GenerateInput["settings"]) {
  return [
    audienceGuide(s.audience),
    styleGuide(s.style),
    slideCountGuide(s),
    s.durationMinutes ? `Speaking time: ${s.durationMinutes} minutes in total.` : "",
    s.images === "none" ? "The user wants NO images: set imageSource to \"none\" everywhere and do not use image-text or image-full layouts." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function outlineText(o: Outline) {
  return o.slides
    .map((s, i) => `${i + 1}. [${s.layout}] ${s.title}\n   intent: ${s.intent}\n   key points: ${s.keyPoints.join(" | ")}`)
    .join("\n");
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function pool<T>(items: T[], n: number, fn: (t: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

export async function generatePresentation(input: GenerateInput): Promise<string> {
  const { userId, prompt, settings, emit } = input;
  const preferred = await themeFromSettings(settings, userId);
  const [row] = await db
    .insert(schema.presentations)
    .values({
      userId,
      title: prompt.slice(0, 120),
      prompt,
      theme: preferred ?? getBuiltinTheme(DEFAULT_THEME_ID)!,
      slides: [],
      settings,
      status: "generating",
      progress: { stage: "analyze", done: 0, total: 0 },
    })
    .returning({ id: schema.presentations.id });
  const id = row.id;
  emit({ type: "created", id });

  const setProgress = (stage: Stage, done = 0, total = 0, message?: string) =>
    db.update(schema.presentations).set({ progress: { stage, done, total, message } }).where(eq(schema.presentations.id, id)).catch(() => {});

  try {
    let result: { title: string; slides: Slide[]; theme: Theme };
    if (process.env.AI_PROVIDER === "mock") {
      result = await mockGenerate({ ...input, preferred, setProgress });
    } else {
      result = await realGenerate({ ...input, preferred, setProgress });
    }
    await db
      .update(schema.presentations)
      .set({ title: result.title.slice(0, 200), slides: result.slides, theme: result.theme, status: "ready", progress: null, updatedAt: new Date() })
      .where(eq(schema.presentations.id, id));
    emit({ type: "done", id });
    return id;
  } catch (e) {
    const message = e instanceof AiError ? e.message : "Die Präsentation konnte nicht erstellt werden. Bitte versuche es erneut.";
    console.error("[generate]", e);
    await db
      .update(schema.presentations)
      .set({ status: "failed", progress: { stage: "finalize", done: 0, total: 0, error: message } })
      .where(eq(schema.presentations.id, id))
      .catch(() => {});
    emit({ type: "error", message, code: e instanceof AiError ? e.code : undefined });
    return id;
  }
}

interface Ctx extends GenerateInput {
  preferred: Theme | null;
  setProgress: (stage: Stage, done?: number, total?: number, message?: string) => Promise<unknown>;
}

async function realGenerate(ctx: Ctx): Promise<{ title: string; slides: Slide[]; theme: Theme }> {
  const { prompt, settings, emit, userId } = ctx;
  const sText = settingsText(settings);

  // 1 + 2: analyse & research
  emit({ type: "stage", stage: "analyze", status: "active" });
  let notes = "";
  let analyzeDone = false;
  const finishAnalyze = () => {
    if (!analyzeDone) {
      analyzeDone = true;
      emit({ type: "stage", stage: "analyze", status: "done" });
    }
  };
  if (process.env.AI_RESEARCH !== "0") {
    let searched = false;
    notes = await research(prompt, sText, (q) => {
      if (!searched) {
        searched = true;
        finishAnalyze();
        emit({ type: "stage", stage: "research", status: "active" });
        ctx.setProgress("research");
      }
      emit({ type: "research", query: q });
    });
    if (searched) emit({ type: "stage", stage: "research", status: "done" });
    else emit({ type: "stage", stage: "research", status: "skipped" });
  } else {
    emit({ type: "stage", stage: "research", status: "skipped" });
  }

  // 3: structure
  let structureActive = false;
  const startStructure = () => {
    if (structureActive) return;
    structureActive = true;
    finishAnalyze();
    emit({ type: "stage", stage: "structure", status: "active" });
    ctx.setProgress("structure");
  };
  const outline = await streamJson<Outline>({
    system: outlineSystem(),
    user: `Topic / request from the user:\n"""${prompt}"""\n\n${sText}\n\n${notes ? `RESEARCH NOTES (current facts with sources – prefer these):\n${notes}` : ""}`,
    schema: outlineSchema,
    effort: EFFORT.outline,
    maxTokens: 24000,
    onWriting: startStructure,
    onPartial: (p) => {
      const o = p as Partial<Outline>;
      if (!o?.slides) return;
      startStructure();
      emit({ type: "outline", title: o.title ?? "", slides: o.slides.filter((s) => s?.title).map((s) => ({ title: s.title, layout: s.layout })) });
    },
  });
  startStructure();
  if (!outline?.slides?.length) throw new AiError("Die Gliederung konnte nicht erstellt werden.", "invalid_output");
  if (settings.slideCount && outline.slides.length > settings.slideCount) outline.slides = outline.slides.slice(0, settings.slideCount);
  emit({ type: "outline", title: outline.title, slides: outline.slides.map((s) => ({ title: s.title, layout: s.layout })) });
  emit({ type: "stage", stage: "structure", status: "done" });

  const n = outline.slides.length;
  const slides: (Slide | null)[] = Array(n).fill(null);
  const images: (ImageRef | null)[] = Array(n).fill(null);

  // 4 (write) ‖ 5 (design) ‖ 6 (images) in parallel
  emit({ type: "stage", stage: "write", status: "active" });
  emit({ type: "progress", stage: "write", done: 0, total: n });
  ctx.setProgress("write", 0, n);
  let written = 0;
  const markWritten = (i: number, raw: unknown) => {
    if (slides[i]) return;
    const s = coerceSlide(stripEmpty((raw ?? {}) as Record<string, unknown>), outline.slides[i].layout);
    s.id = newId();
    if (!s.title) s.title = outline.slides[i].title;
    slides[i] = s;
    written++;
    emit({ type: "slide", index: i, slide: s });
    emit({ type: "progress", stage: "write", done: written, total: n });
  };

  const header = `Presentation: "${outline.title}" – ${outline.subtitle}\nUser request: """${prompt}"""\nAudience: ${outline.audience}. Tone: ${outline.tone}. Output language: ${outline.language}.\n${sText}\n\nAPPROVED OUTLINE:\n${outlineText(outline)}\n\n${notes ? `RESEARCH NOTES:\n${notes}\n\n` : ""}`;
  const size = n <= 8 ? 4 : n <= 16 ? 4 : 5;
  const groups = chunk(
    outline.slides.map((s, i) => ({ s, i })),
    size,
  );

  const writeTask = pool(groups, 5, async (group) => {
    const first = group[0].i;
    const last = group[group.length - 1].i;
    const res = await streamJson<{ slides: unknown[] }>({
      system: writerSystem(),
      user: `${header}Write slides ${first + 1} to ${last + 1} now (${group.length} slides, in this order: ${group.map((g) => `${g.i + 1}. [${g.s.layout}] ${g.s.title}`).join("; ")}).`,
      schema: slidesSchema,
      effort: EFFORT.write,
      maxTokens: 32000,
      onPartial: (p) => {
        const arr = (p as { slides?: unknown[] })?.slides;
        if (!Array.isArray(arr)) return;
        for (let k = 0; k < arr.length - 1 && k < group.length; k++) markWritten(group[k].i, arr[k]);
      },
    });
    const arr = Array.isArray(res?.slides) ? res.slides : [];
    group.forEach((g, k) => markWritten(g.i, arr[k] ?? { layout: g.s.layout, title: g.s.title, items: g.s.keyPoints.map((t) => ({ text: t })) }));
  }).then(() => {
    emit({ type: "stage", stage: "write", status: "done" });
  });

  const designTask = (async (): Promise<Theme> => {
    emit({ type: "stage", stage: "design", status: "active" });
    let theme: Theme;
    if (ctx.preferred) theme = ctx.preferred;
    else if (settings.designPrompt) {
      try {
        theme = await generateTheme(settings.designPrompt);
      } catch (e) {
        console.warn("[generate] theme generation failed", e);
        theme = getBuiltinTheme(outline.themeId) ?? getBuiltinTheme(DEFAULT_THEME_ID)!;
      }
    } else theme = getBuiltinTheme(outline.themeId) ?? getBuiltinTheme(DEFAULT_THEME_ID)!;
    emit({ type: "theme", theme });
    emit({ type: "stage", stage: "design", status: "done", message: theme.name });
    return theme;
  })();

  const imageTask = (async () => {
    const mode = settings.images ?? "auto";
    const wanted = outline.slides.map((s, i) => ({ s, i })).filter(({ s }) => mode !== "none" && s.imageSource !== "none" && s.imageQuery);
    if (!wanted.length) {
      emit({ type: "stage", stage: "images", status: "skipped" });
      return;
    }
    emit({ type: "stage", stage: "images", status: "active" });
    emit({ type: "progress", stage: "images", done: 0, total: wanted.length });
    const used = new Set<string>();
    let done = 0;
    const useAi = mode === "ai" && aiImagesAvailable();
    await pool(wanted, 4, async ({ s, i }: { s: OutlineSlide; i: number }) => {
      try {
        images[i] = useAi ? await generateAiImage(userId, `${s.imageQuery} (${s.title})`) : await findImage(s.imageQuery, s.imageSource === "archive" ? "archive" : "stock", used);
        if (!images[i] && useAi === false && mode === "ai") images[i] = null;
      } catch (e) {
        console.warn("[generate] image failed", s.imageQuery, e instanceof Error ? e.message : e);
      }
      done++;
      if (images[i]) emit({ type: "image", index: i, image: images[i]! });
      emit({ type: "progress", stage: "images", done, total: wanted.length });
    });
    emit({ type: "stage", stage: "images", status: "done" });
  })();

  const [, theme] = await Promise.all([writeTask, designTask, imageTask]);

  // 7: finalize & quality check
  emit({ type: "stage", stage: "finalize", status: "active" });
  ctx.setProgress("finalize");
  let final: Slide[] = slides.map((s, i) => {
    const slide = s ?? coerceSlide({ layout: outline.slides[i].layout, title: outline.slides[i].title, items: outline.slides[i].keyPoints.map((t) => ({ text: t })) });
    const img = images[i];
    if (img) slide.image = img;
    if (!slide.image) {
      if (slide.layout === "image-full") slide.layout = "section";
      if (slide.layout === "image-text") slide.layout = slide.items?.length ? "bullets" : "bullets";
    }
    if (!slide.image && outline.slides[i].imageQuery) slide.imageQuery = outline.slides[i].imageQuery;
    return slide;
  });
  // alternate image side for consecutive image-text slides
  let flip = 0;
  final.forEach((s) => {
    if (s.layout === "image-text" || (s.layout === "bullets" && s.image)) s.variant = flip++ % 2;
  });

  const overflowing = findOverflow(final, theme, outline.title);
  if (overflowing.length) {
    try {
      const res = await streamJson<{ slides: unknown[] }>({
        system: writerSystem(),
        user: `${header}QUALITY CHECK: the following slides contain too much text for their layout. Rewrite each one more concisely (same layout, same message, clearly shorter texts, fewer items if necessary). Return them in this order.\n\n${JSON.stringify(overflowing.map((i) => ({ ...final[i], image: undefined })))}`,
        schema: slidesSchema,
        effort: EFFORT.small,
        maxTokens: 16000,
      });
      overflowing.forEach((idx, k) => {
        const raw = res?.slides?.[k];
        if (!raw) return;
        const fixed = coerceSlide(stripEmpty(raw as Record<string, unknown>), final[idx].layout);
        final[idx] = { ...fixed, id: final[idx].id, image: final[idx].image, imageQuery: final[idx].imageQuery, variant: final[idx].variant, notes: fixed.notes || final[idx].notes };
      });
    } catch (e) {
      console.warn("[generate] quality pass failed", e);
    }
  }
  final = final.map((s) => ({ ...s }));
  emit({
    type: "stage",
    stage: "finalize",
    status: "done",
    message: overflowing.length ? `${overflowing.length} ${overflowing.length === 1 ? "Folie" : "Folien"} gestrafft` : "Alles passt",
  });
  return { title: outline.title || prompt.slice(0, 80), slides: final, theme };
}

export function findOverflow(slides: Slide[], theme: Theme, title: string): number[] {
  const secs = sectionNumbers(slides);
  const out: number[] = [];
  slides.forEach((s, i) => {
    const r = renderSlide(s, theme, { index: i, total: slides.length, deckTitle: title, sectionNumber: secs.get(s.id) });
    if (r.overflow) out.push(i);
  });
  return out;
}

export { IMAGE_LAYOUTS };
