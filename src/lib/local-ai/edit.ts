"use client";

import type { LayoutId, Slide } from "../slides/types";
import { coerceSlide, newId, repairLayout } from "../slides/validate";
import { findArticle, relevantText, topicOf } from "../research/wikipedia";
import { generateJson, loadModel, type LoadProgress } from "./engine";
import { LAYOUT_HINTS, SLIDE_SCHEMAS } from "./schemas";
import { clampSlide } from "./fit";

export const SLIDE_ACTIONS: Record<string, string> = {
  improve: "Verbessere die Folie: klarere Kernaussage, bessere Formulierungen, konkretere Inhalte. Thema beibehalten.",
  shorten: "Kürze die Folie deutlich: weniger Wörter, gleiche Botschaft.",
  expand: "Ergänze mehr Substanz: konkretere Fakten oder ein Beispiel – innerhalb der Zeichenlimits.",
  simplify: "Schreibe in einfacherer Sprache für ein junges Publikum und erkläre Fachbegriffe.",
  formal: "Formuliere sachlicher und professioneller.",
  visual: "Gestalte den Inhalt übersichtlicher und prägnanter für eine visuelle Darstellung.",
};

const SYSTEM =
  "Du bist ein erfahrener Präsentationsdesigner und überarbeitest Folien auf Deutsch. Kurz, konkret, sachlich korrekt. Erfinde keine Zahlen oder Zitate. Halte die Zeichenlimits strikt ein. Antworte ausschließlich mit JSON.";

function strip(s: Slide) {
  const { image: _image, id: _id, imageQuery: _q, variant: _v, accent: _a, background: _b, ...rest } = s;
  void _image;
  void _id;
  void _q;
  void _v;
  void _a;
  void _b;
  return rest;
}

const ACTION_LAYOUT: Partial<Record<LayoutId, LayoutId>> = { title: "title", section: "section", closing: "closing", agenda: "agenda", quote: "quote", chart: "chart", "image-full": "image-full" };

export async function editSlideLocal(o: {
  deckTitle: string;
  slides: Slide[];
  index: number;
  action: string;
  instruction?: string;
  layout?: LayoutId;
  onProgress?: (p: LoadProgress) => void;
}): Promise<Slide> {
  await loadModel(o.onProgress);
  const current = o.slides[o.index];
  const outline = o.slides.map((s, i) => `${i + 1}. ${s.title}`).join(" | ");
  if (o.action === "new") {
    const layout = o.layout ?? guessLayout(o.instruction ?? "");
    let source = "";
    try {
      const a = await findArticle(topicOf(`${o.instruction} ${o.deckTitle}`));
      source = relevantText(a, o.instruction ?? "", 1100);
    } catch {
      /* offline is fine */
    }
    const raw = await generateJson<Record<string, unknown>>({
      system: SYSTEM,
      user: [
        `Präsentation: „${o.deckTitle}“. Folien: ${outline}`,
        `Erstelle EINE neue Folie zum Thema: ${o.instruction}`,
        `Layout „${layout}“: ${LAYOUT_HINTS[layout] ?? "Titel und passende Inhalte."}`,
        source ? `Quelltext (Wikipedia):\n${source}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      schema: SLIDE_SCHEMAS[layout] ?? SLIDE_SCHEMAS.bullets!,
      maxTokens: 520,
    });
    return repairLayout(clampSlide({ ...coerceSlide({ ...raw, layout }, layout), id: newId() }));
  }
  const layout = o.action === "layout" && o.layout ? o.layout : current.layout;
  const schemaLayout = ACTION_LAYOUT[layout] ?? layout;
  const task =
    o.action === "layout"
      ? `Wandle die Folie in das Layout „${layout}“ um. ${LAYOUT_HINTS[layout] ?? ""} Inhalt und Aussage beibehalten.`
      : o.action === "custom"
        ? `Überarbeite die Folie nach dieser Anweisung: ${o.instruction}`
        : SLIDE_ACTIONS[o.action] ?? SLIDE_ACTIONS.improve;
  const raw = await generateJson<Record<string, unknown>>({
    system: SYSTEM,
    user: [
      `Präsentation: „${o.deckTitle}“.`,
      `Aktuelle Folie (JSON): ${JSON.stringify(strip(current))}`,
      `Aufgabe: ${task}`,
      LAYOUT_HINTS[layout] ? `Layout „${layout}“: ${LAYOUT_HINTS[layout]}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    schema: SLIDE_SCHEMAS[schemaLayout] ?? SLIDE_SCHEMAS.bullets!,
    maxTokens: 520,
  });
  const next = coerceSlide({ ...strip(current), ...raw, layout }, layout);
  return repairLayout(
    clampSlide({
      ...next,
      id: current.id,
      image: current.image,
      imageQuery: current.imageQuery,
      variant: current.variant,
      accent: current.accent,
      background: current.background,
      notes: next.notes || current.notes,
      eyebrow: next.eyebrow ?? current.eyebrow,
    }),
  );
}

export function guessLayout(text: string): LayoutId {
  const t = text.toLowerCase();
  if (/vergleich|gegenüber|vs\.?|vorteile|nachteile|pro und contra/.test(t)) return "comparison";
  if (/zeitstrahl|zeitachse|geschichte|chronolog|entwicklung von|ablauf der jahre/.test(t)) return "timeline";
  if (/schritt|prozess|ablauf|anleitung|wie funktioniert/.test(t)) return "process";
  if (/zahlen|statistik|fakten in zahlen|kennzahl/.test(t)) return "stats";
  if (/tabelle|übersicht über/.test(t)) return "table";
  if (/drei|vier|aspekte|bereiche|säulen|arten/.test(t)) return "cards";
  return "bullets";
}
