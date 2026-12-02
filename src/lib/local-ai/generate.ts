"use client";

import type { GenerationSettings, ImageRef, LayoutId, Slide, Theme } from "../slides/types";
import { coerceSlide, newId, repairLayout } from "../slides/validate";
import { sectionNumbers } from "../slides/layout";
import { createDeck, putDeck, type StoredDeck } from "../local/store";
import { findArticle, relevantText, sentences, topicOf, trimTo, type WikiArticle } from "../research/wikipedia";
import { findImage } from "../images/search";
import { generativeImage } from "../images/generative";
import { generateJson, isLocalAiAvailable, loadModel, LocalAiError, type LoadProgress } from "./engine";
import { CONTENT_LAYOUTS, LAYOUT_HINTS, SLIDE_SCHEMAS, outlineSchema, type ContentLayout, type LocalOutline } from "./schemas";
import { resolveTheme } from "./design";
import { autoFit, clampSlide, clip } from "./fit";

export type Stage = "model" | "analyze" | "research" | "structure" | "write" | "design" | "images" | "finalize";

export type GenEvent =
  | { type: "created"; id: string }
  | { type: "stage"; stage: Stage; status: "active" | "done" | "skipped"; message?: string }
  | { type: "model"; progress: number; text: string; fromCache: boolean }
  | { type: "mode"; mode: "ai" | "basic"; reason?: string }
  | { type: "source"; title: string; url: string }
  | { type: "outline"; title: string; slides: { title: string; layout: string }[] }
  | { type: "slide"; index: number; slide: Slide }
  | { type: "theme"; theme: Theme }
  | { type: "image"; index: number; image: ImageRef }
  | { type: "progress"; stage: Stage; done: number; total: number }
  | { type: "done"; id: string }
  | { type: "error"; message: string };

export type CreateSettings = GenerationSettings & { designPreset?: string | null; designPrompt?: string | null };

const AUDIENCE: Record<string, string> = {
  schueler: "Schülerinnen und Schüler: anschaulich, einfache Sprache, Fachbegriffe erklären.",
  studenten: "Studierende: fachlich präzise, Zusammenhänge und Begriffe.",
  lehrer: "Lehrkräfte: didaktisch klar strukturiert.",
  berufstaetige: "Berufstätige: knapp, ergebnisorientiert, praxisnah.",
  allgemein: "Allgemeines Publikum: verständlich, ohne Fachjargon.",
};
const STYLE: Record<string, string> = {
  modern: "Stil: modern, klare Aussagen.",
  minimalistisch: "Stil: minimalistisch, sehr wenig Text.",
  kreativ: "Stil: kreativ, lebendig erzählt.",
  wissenschaftlich: "Stil: wissenschaftlich, sachlich und genau.",
  geschaeftlich: "Stil: geschäftlich, Zahlen und Empfehlungen.",
  akademisch: "Stil: akademisch, Definitionen und Begriffe.",
};

function audienceText(s: CreateSettings) {
  return (s.audience && (AUDIENCE[s.audience] ?? `Zielgruppe: ${s.audience}.`)) || "Zielgruppe: aus dem Thema ableiten.";
}

function eyebrowFor(prompt: string, s: CreateSettings) {
  const cls = prompt.match(/(\d{1,2})\.\s*(klasse|jahrgang|stufe)/i);
  if (cls) return `Klasse ${cls[1]}`;
  const map: Record<string, string> = { schueler: "Unterricht", studenten: "Seminar", lehrer: "Fortbildung", berufstaetige: "Präsentation", allgemein: "Vortrag" };
  return (s.audience && map[s.audience]) || "Präsentation";
}

export function plannedCount(s: CreateSettings) {
  const n = s.slideCount ?? (s.durationMinutes ? Math.round(s.durationMinutes * 0.9 + 2) : 10);
  return Math.max(4, Math.min(25, n));
}

interface Plan {
  kind: "title" | "agenda" | "section" | "content" | "summary" | "closing";
  layout: LayoutId;
  title: string;
  focus: string;
  imageQuery: string;
}

/** Choose layouts with variety; prefer layouts supported by the source text. */
function balanceLayouts(slides: LocalOutline["slides"], noImages: boolean, article: WikiArticle | null): LocalOutline["slides"] {
  const out = slides.map((s) => ({ ...s, layout: (CONTENT_LAYOUTS as readonly string[]).includes(s.layout) ? s.layout : "bullets" })) as LocalOutline["slides"];
  const count: Record<string, number> = {};
  const hasYears = (txt: string) => (txt.match(/\b1[0-9]{3}\b|\b20[0-9]{2}\b/g) ?? []).length >= 3;
  out.forEach((s, i) => {
    if (noImages && s.layout === "image-text") s.layout = "bullets";
    const src = relevantText(article, `${s.title} ${s.focus}`, 2000);
    if ((s.layout === "timeline" || s.layout === "stats") && article && !hasYears(src) && !/\d/.test(src)) s.layout = "bullets";
    const prev = out[i - 1]?.layout;
    if (prev === s.layout || (count[s.layout] ?? 0) >= Math.max(2, Math.ceil(out.length / 4))) {
      const alt: ContentLayout[] = ["bullets", "cards", "process", "image-text", "comparison"];
      const pick = alt.find((a) => a !== prev && (count[a] ?? 0) < 2 && !(noImages && a === "image-text"));
      if (pick) s.layout = pick;
    }
    count[s.layout] = (count[s.layout] ?? 0) + 1;
  });
  return out;
}

function buildPlan(outline: LocalOutline, n: number): Plan[] {
  const plan: Plan[] = [{ kind: "title", layout: "title", title: outline.title, focus: outline.subtitle, imageQuery: outline.slides[0]?.imageQuery || outline.title }];
  const content = outline.slides;
  if (n >= 7) plan.push({ kind: "agenda", layout: "agenda", title: "Überblick", focus: "", imageQuery: "" });
  const sections = n >= 18 ? 3 : n >= 14 ? 2 : 0;
  const groupSize = sections ? Math.ceil(content.length / sections) : content.length;
  content.forEach((c, i) => {
    if (sections && i % groupSize === 0) plan.push({ kind: "section", layout: "section", title: c.title, focus: c.focus, imageQuery: "" });
    plan.push({ kind: "content", layout: c.layout, title: c.title, focus: c.focus, imageQuery: c.imageQuery });
  });
  if (n >= 8) plan.push({ kind: "summary", layout: "summary", title: "Das Wichtigste in Kürze", focus: "", imageQuery: "" });
  plan.push({ kind: "closing", layout: "closing", title: "Vielen Dank!", focus: "", imageQuery: "" });
  return plan;
}

const WRITER_SYSTEM =
  "Du bist ein erfahrener Präsentationsdesigner und schreibst Folieninhalte auf Deutsch. Schreibe kurz, konkret und sachlich korrekt – Stichworte statt langer Sätze. " +
  "Nutze vor allem die Fakten aus dem Quelltext. Erfinde keine Zahlen, Jahreszahlen, Studien oder Zitate. Halte die Zeichenlimits strikt ein. " +
  "notes: 2 natürliche Sätze, was die vortragende Person dazu sagt. Antworte ausschließlich mit JSON.";

function outlineSchemaPrompt(topic: string, prompt: string, s: CreateSettings, k: number, article: WikiArticle | null) {
  return [
    `Anfrage: """${prompt}"""`,
    `Thema: ${topic}`,
    audienceText(s),
    s.style ? STYLE[s.style] ?? `Stil: ${s.style}` : "",
    article ? `Wikipedia-Zusammenfassung:\n${trimTo(article.summary, 1500)}\nAbschnitte des Artikels: ${article.sections.map((x) => x.title).slice(0, 18).join(" | ")}` : "",
    `Plane genau ${k} Inhaltsfolien in sinnvoller Reihenfolge (Titel-, Agenda-, Zusammenfassungs- und Abschlussfolie werden automatisch ergänzt).`,
    "Für jede Folie: title = Aussage als Überschrift (max. 60 Zeichen), layout passend zum Inhalt (bullets = Kernpunkte, cards = 3–4 gleichrangige Aspekte, stats = wichtige Zahlen, timeline = Ereignisse mit Jahreszahlen, process = Ablauf in Schritten, comparison = Gegenüberstellung, image-text = ein Aspekt mit Foto, table = kleine Faktentabelle), focus = worum es auf der Folie geht (1 Satz), imageQuery = 2–4 englische Suchbegriffe für ein passendes Foto.",
    "Abwechslungsreiche Layouts! title der Präsentation: prägnant. subtitle: ein Untertitel (max. 90 Zeichen).",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function fallbackOutline(topic: string, article: WikiArticle | null, k: number): LocalOutline {
  const secs = (article?.sections ?? []).filter((s) => s.text.length > 200);
  const pick = secs.slice(0, k);
  const layouts: ContentLayout[] = ["bullets", "image-text", "cards", "bullets", "timeline", "process", "bullets", "cards"];
  const slides = pick.map((s, i) => {
    const years = (s.text.match(/\b1[0-9]{3}\b|\b20[0-9]{2}\b/g) ?? []).length;
    return { title: clip(s.title, 60) ?? s.title, layout: years >= 3 ? ("timeline" as const) : layouts[i % layouts.length], focus: s.title, imageQuery: `${topic} ${s.title}` };
  });
  while (slides.length < k) slides.push({ title: `${topic}: Aspekt ${slides.length + 1}`, layout: "bullets", focus: topic, imageQuery: topic });
  // A subtitle must stand on its own: skip sentences that start with a pronoun or connective.
  const dangling = /^(Sie|Er|Es|Ihr|Sein|Diese[rsmn]?|Dies|Dabei|Dadurch|Damit|Hierbei|Daher|Deshalb|Außerdem|Zudem|Somit)\b/;
  const noParens = (s: string) => {
    let t = s;
    for (let i = 0; i < 3; i++) t = t.replace(/\s*\([^()]*\)/g, "");
    return t.trim();
  };
  const first = (article ? sentences(article.summary).map(noParens) : []).find((s) => s.length <= 100 && !dangling.test(s));
  return { title: article?.title ?? topic, subtitle: (first && clip(first, 90)) || "Ein Überblick", slides };
}

/** Rule-based slide from Wikipedia text (used without a local model). */
function fallbackSlide(p: Plan, article: WikiArticle | null): Slide {
  const src = relevantText(article, `${p.title} ${p.focus}`, 2400);
  const sents = sentences(src.replace(/^[^:]{1,80}:\s/, ""));
  const short = (x: string) => clip(x, 110) ?? x;
  if (p.layout === "timeline") {
    const ev = sents
      .map((x) => ({ y: x.match(/\b(1[0-9]{3}|20[0-9]{2})\b/)?.[1], x }))
      .filter((e) => e.y)
      .slice(0, 5)
      .sort((a, b) => Number(a.y) - Number(b.y));
    if (ev.length >= 3) return { id: newId(), layout: "timeline", title: p.title, items: ev.map((e) => ({ label: e.y!, title: clip(e.x.split(/[,;:]/)[0].replace(e.y!, "").replace(/^(im jahr|am|im|um)\s+/i, "").trim(), 26) ?? "", text: clip(e.x, 75) })) };
  }
  if (p.layout === "image-text") return { id: newId(), layout: "image-text", title: p.title, body: clip(sents.slice(0, 2).join(" "), 280) };
  if (p.layout === "cards" && sents.length >= 3)
    return { id: newId(), layout: "cards", title: p.title, items: sents.slice(0, 3).map((x, i) => ({ icon: ["lightbulb", "target", "users"][i], title: clip(x.split(/\s+/).slice(0, 3).join(" "), 26), text: clip(x, 95) })) };
  return { id: newId(), layout: "bullets", title: p.title, items: sents.slice(0, 4).map((x) => ({ text: short(x) })) };
}

function schemaFor(layout: LayoutId) {
  return SLIDE_SCHEMAS[layout] ?? SLIDE_SCHEMAS.bullets!;
}

export async function generateLocal(opts: { prompt: string; settings: CreateSettings; emit: (e: GenEvent) => void; signal?: AbortSignal }): Promise<string | null> {
  const { prompt, settings, emit, signal } = opts;
  const topic = topicOf(prompt);
  const theme = await resolveTheme(settings, topic);
  let deck: StoredDeck = await createDeck({ title: topic, prompt, theme, slides: [], settings });
  emit({ type: "created", id: deck.id });
  const save = (patch: Partial<StoredDeck>) => {
    deck = { ...deck, ...patch };
    return putDeck(deck, { silent: true }).catch(() => {});
  };
  try {
    emit({ type: "stage", stage: "analyze", status: "active" });
    const avail = await isLocalAiAvailable();
    emit({ type: "mode", mode: avail.ok ? "ai" : "basic", reason: avail.reason });
    emit({ type: "stage", stage: "analyze", status: "done", message: topic });

    // research and model download in parallel
    emit({ type: "stage", stage: "research", status: "active" });
    // findArticle returns null for "nothing found" and throws when Wikipedia is unreachable or rate-limited
    let researchFailed = false;
    const researchTask = findArticle(topic, "de", signal)
      .catch(() => {
        researchFailed = true;
        return null;
      })
      .then((a) => {
        if (a) emit({ type: "source", title: a.title, url: a.url });
        emit({
          type: "stage",
          stage: "research",
          status: a ? "done" : "skipped",
          message: a ? `Wikipedia: ${a.title}` : researchFailed ? "Wikipedia gerade nicht erreichbar" : "Keine passende Quelle gefunden",
        });
        return a;
      });
    let useAi = avail.ok;
    let modelTask: Promise<void> = Promise.resolve();
    if (useAi) {
      emit({ type: "stage", stage: "model", status: "active" });
      modelTask = loadModel((p: LoadProgress) => emit({ type: "model", ...p }))
        .then(() => emit({ type: "stage", stage: "model", status: "done" }))
        .catch((e) => {
          useAi = false;
          emit({ type: "stage", stage: "model", status: "skipped", message: e instanceof Error ? e.message : "Modell nicht verfügbar" });
          emit({ type: "mode", mode: "basic", reason: e instanceof Error ? e.message : undefined });
        });
    } else emit({ type: "stage", stage: "model", status: "skipped", message: avail.reason });
    const [article] = await Promise.all([researchTask, modelTask]);
    if (!useAi && !article)
      throw new LocalAiError(
        researchFailed
          ? "Wikipedia ist gerade nicht erreichbar (keine Internetverbindung oder zu viele Anfragen). Ohne lokale KI braucht Pult Wikipedia – bitte versuche es in einer Minute noch einmal."
          : "Zu diesem Thema wurde bei Wikipedia nichts gefunden, und die lokale KI ist auf diesem Gerät nicht verfügbar. Bitte formuliere das Thema anders.",
        "unsupported",
      );

    // structure
    const n = plannedCount(settings);
    const fixed = 2 + (n >= 7 ? 1 : 0) + (n >= 8 ? 1 : 0);
    const sections = n >= 18 ? 3 : n >= 14 ? 2 : 0;
    const k = Math.max(2, n - fixed - sections);
    emit({ type: "stage", stage: "structure", status: "active" });
    let outline: LocalOutline;
    if (useAi) {
      try {
        outline = await generateJson<LocalOutline>({
          system: "Du planst professionelle Präsentationen auf Deutsch. Antworte ausschließlich mit JSON.",
          user: outlineSchemaPrompt(topic, prompt, settings, k, article),
          schema: outlineSchema(k),
          maxTokens: 220 + k * 90,
          temperature: 0.4,
          signal,
          onPartial: (p) => {
            const o = p as Partial<LocalOutline>;
            if (o?.slides) emit({ type: "outline", title: o.title ?? topic, slides: o.slides.filter((x) => x?.title).map((x) => ({ title: x.title, layout: x.layout })) });
          },
        });
        if (!outline?.slides?.length) throw new Error("empty outline");
      } catch (e) {
        if (e instanceof LocalAiError && e.code === "aborted") throw e;
        console.warn("[generate] outline failed, using fallback", e);
        outline = fallbackOutline(topic, article, k);
      }
    } else outline = fallbackOutline(topic, article, k);
    outline.title = clip(outline.title || topic, 70) ?? topic;
    outline.slides = balanceLayouts(outline.slides.slice(0, k), settings.images === "none", article);
    while (outline.slides.length < k) outline.slides.push(fallbackOutline(topic, article, k).slides[outline.slides.length]);
    const plan = buildPlan(outline, n);
    emit({ type: "outline", title: outline.title, slides: plan.map((p) => ({ title: p.title, layout: p.layout })) });
    emit({ type: "stage", stage: "structure", status: "done", message: `${plan.length} Folien geplant` });
    await save({ title: outline.title });

    // design
    emit({ type: "stage", stage: "design", status: "active" });
    emit({ type: "theme", theme });
    emit({ type: "stage", stage: "design", status: "done", message: theme.name });

    // images (network) run while the GPU writes
    const images: (ImageRef | null)[] = plan.map(() => null);
    const imgMode = settings.images ?? "auto";
    const wantIdx = plan.map((p, i) => ({ p, i })).filter(({ p }) => imgMode !== "none" && (p.kind === "title" || p.layout === "image-text"));
    const imageTask = (async () => {
      if (!wantIdx.length) {
        emit({ type: "stage", stage: "images", status: "skipped" });
        return;
      }
      emit({ type: "stage", stage: "images", status: "active" });
      emit({ type: "progress", stage: "images", done: 0, total: wantIdx.length });
      const used = new Set<string>();
      let done = 0;
      for (const { p, i } of wantIdx) {
        if (signal?.aborted) return;
        let img: ImageRef | null = null;
        if (imgMode === "ai") img = generativeImage(`${topic} ${p.title}`, theme);
        else {
          try {
            img = await findImage(p.kind === "title" ? `${outline.slides[0]?.imageQuery || topic}` : p.imageQuery || p.title, used, signal);
            if (!img && p.kind === "title") img = await findImage(topic, used, signal);
          } catch {
            img = null;
          }
          if (!img && p.kind === "title") img = generativeImage(topic, theme);
        }
        images[i] = img;
        if (img) emit({ type: "image", index: i, image: img });
        emit({ type: "progress", stage: "images", done: ++done, total: wantIdx.length });
      }
      emit({ type: "stage", stage: "images", status: "done" });
    })();

    // write slides one by one
    emit({ type: "stage", stage: "write", status: "active" });
    const slides: Slide[] = [];
    const contentTitles = plan.filter((p) => p.kind === "content").map((p) => p.title);
    const perSlideMin = settings.durationMinutes ? settings.durationMinutes / Math.max(1, plan.length - 2) : null;
    for (let i = 0; i < plan.length; i++) {
      if (signal?.aborted) throw new LocalAiError("Abgebrochen", "aborted");
      const p = plan[i];
      let slide: Slide;
      if (p.kind === "title") {
        slide = { id: newId(), layout: "title", eyebrow: eyebrowFor(prompt, settings), title: outline.title, subtitle: clip(outline.subtitle, 110), body: `Präsentation · ${new Date().toLocaleDateString("de-DE", { month: "long", year: "numeric" })}`, notes: `Begrüßung. Kurz erklären, worum es in dieser Präsentation über „${outline.title}“ geht und warum das Thema wichtig ist.` };
      } else if (p.kind === "agenda") {
        const secTitles = plan.filter((x) => x.kind === "section").map((x) => x.title);
        const list = (secTitles.length ? secTitles : contentTitles).slice(0, 6);
        slide = { id: newId(), layout: "agenda", title: "Überblick", items: list.map((t) => ({ title: clip(t, 48) })), notes: "Kurzer Überblick über den Ablauf der Präsentation." };
      } else if (p.kind === "section") {
        slide = { id: newId(), layout: "section", title: clip(p.title, 50) ?? p.title, subtitle: clip(p.focus, 90) };
      } else if (p.kind === "closing") {
        slide = {
          id: newId(),
          layout: "closing",
          title: "Vielen Dank!",
          subtitle: "Fragen und Diskussion",
          items: article ? [{ title: "Quelle", text: clip(`Wikipedia: „${article.title}“`, 60) }] : undefined,
          notes: "Für die Aufmerksamkeit bedanken und zu Fragen einladen.",
        };
      } else if (useAi) {
        const isSummary = p.kind === "summary";
        const src = isSummary ? trimTo(article?.summary ?? "", 900) : relevantText(article, `${p.title} ${p.focus}`, 1300);
        try {
          const raw = await generateJson<Record<string, unknown>>({
            system: WRITER_SYSTEM,
            user: [
              `Präsentation: „${outline.title}“. ${audienceText(settings)}`,
              isSummary ? `Inhaltsfolien: ${contentTitles.join(" | ")}` : `Folie ${i + 1} von ${plan.length}: „${p.title}“. Schwerpunkt: ${p.focus}`,
              `Layout „${p.layout}“: ${LAYOUT_HINTS[p.layout] ?? ""}`,
              src ? `Quelltext (Wikipedia):\n${src}` : "Kein Quelltext vorhanden – nutze nur gesichertes Allgemeinwissen.",
            ].join("\n\n"),
            schema: schemaFor(p.layout),
            maxTokens: 520,
            temperature: 0.5,
            signal,
            onPartial: (partial) => {
              const pr = partial as Record<string, unknown>;
              if (pr && typeof pr === "object" && pr.title) emit({ type: "slide", index: i, slide: { ...coerceSlide({ ...pr, layout: p.layout }, p.layout), id: `tmp-${i}` } });
            },
          });
          slide = coerceSlide({ ...raw, layout: p.layout, title: (raw.title as string) || p.title }, p.layout);
          if (isSummary) slide.title = (raw.title as string) || "Das Wichtigste in Kürze";
        } catch (e) {
          if (e instanceof LocalAiError && e.code === "aborted") throw e;
          console.warn("[generate] slide failed, using fallback", e);
          slide = fallbackSlide(p, article);
        }
      } else if (p.kind === "summary") {
        const pts = contentTitles.slice(0, 4).map((t) => ({ title: clip(t, 42), text: clip(sentences(relevantText(article, t, 600))[0] ?? "", 90) }));
        slide = { id: newId(), layout: "summary", title: "Das Wichtigste in Kürze", items: pts };
      } else slide = fallbackSlide(p, article);

      slide = repairLayout(clampSlide({ ...slide, id: slide.id?.startsWith("tmp") ? newId() : slide.id || newId() }));
      if (p.kind === "content" && !slide.title) slide.title = p.title;
      if (perSlideMin && slide.notes && !["title", "closing"].includes(slide.layout)) slide.notes += ` (Zeit: ca. ${perSlideMin < 1 ? "½" : Math.round(perSlideMin)} Min.)`;
      if (p.kind === "content" && article && !slide.source && ["stats", "timeline", "table"].includes(slide.layout)) slide.source = `Quelle: Wikipedia, „${article.title}“`;
      slides[i] = slide;
      emit({ type: "slide", index: i, slide });
      emit({ type: "progress", stage: "write", done: i + 1, total: plan.length });
      void save({ slides: slides.filter(Boolean) });
    }
    emit({ type: "stage", stage: "write", status: "done" });
    await imageTask;

    // finalize: images, variety, fit
    emit({ type: "stage", stage: "finalize", status: "active" });
    let flip = 0;
    let final = slides.map((s, i) => {
      const img = images[i];
      const out: Slide = { ...s };
      if (img) out.image = img;
      if (out.layout === "image-text" && !out.image) out.layout = "bullets";
      if (out.layout === "image-text") out.variant = flip++ % 2;
      if (plan[i].imageQuery && !out.image) out.imageQuery = plan[i].imageQuery;
      return repairLayout(out);
    });
    const secs = sectionNumbers(final);
    let fixedCount = 0;
    final = final.map((s, i) => {
      const r = autoFit(s, theme, { index: i, total: final.length, deckTitle: outline.title, sectionNumber: secs.get(s.id) });
      if (r.changed) fixedCount++;
      return r.slide;
    });
    await save({ title: outline.title, slides: final });
    emit({ type: "stage", stage: "finalize", status: "done", message: fixedCount ? `${fixedCount} ${fixedCount === 1 ? "Folie" : "Folien"} gekürzt` : "Alles passt" });
    emit({ type: "done", id: deck.id });
    return deck.id;
  } catch (e) {
    const msg = e instanceof LocalAiError ? e.message : "Die Präsentation konnte nicht erstellt werden. Bitte versuche es erneut.";
    console.error("[generate]", e);
    if (!deck.slides.length) await putDeck({ ...deck, deleted: true }, { silent: true }).catch(() => {});
    emit({ type: "error", message: msg });
    return deck.slides.length ? deck.id : null;
  }
}
