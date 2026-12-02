import type { GenerationSettings } from "../slides/types";
import { BUILTIN_THEMES } from "../slides/themes";
import { ICON_NAMES } from "../slides/icons";

export const LAYOUT_GUIDE = `
LAYOUTS (choose deliberately; vary them so consecutive slides rarely share a layout):
- "title": cover. title (≤ 60 chars), subtitle (≤ 110 chars), eyebrow (context label such as subject/occasion, ≤ 40 chars), body = small meta line (e.g. "Referat · März 2026"). Gets an image.
- "agenda": overview of the chapters. items[].title (≤ 45 chars) + items[].text (≤ 60 chars). 3–6 items.
- "section": chapter divider. title (≤ 40 chars) + subtitle (≤ 90 chars). Use for decks with ≥ 9 slides, 2–4 times.
- "bullets": key points. items[] with title (≤ 40 chars) + text (≤ 120 chars), 3–6 items; OR items with only text (≤ 90 chars) for simple lists. Optional body intro (≤ 160 chars). May get an image (then max 4 items).
- "cards": 3–4 parallel concepts side by side, each with icon, title (≤ 28 chars) and text (≤ 100 chars).
- "image-text": one idea explained next to a large image. body (≤ 300 chars) + optional 2–3 items (text only, ≤ 70 chars each). Needs an image.
- "image-full": full-bleed image with a strong statement. title (≤ 70 chars) + subtitle (≤ 110 chars). Needs an image. Use sparingly (max 1–2 per deck).
- "stats": 2–4 key figures. items[].value (short: "+1,2 °C", "73 %", "1789", "4,5 Mrd."), items[].title (≤ 32 chars), items[].text (≤ 80 chars). Add a source line.
- "chart": data visualization. chart.type column|bar|line|pie|doughnut, chart.categories (≤ 10), chart.series (1–3 series, numbers only), chart.unit. Optional body = key takeaway (≤ 200 chars) and up to 2 items with value+title as highlights. Add a source line. ONLY with real, well-established data.
- "timeline": 3–6 chronological events. items[].label = date/year (≤ 12 chars), items[].title (≤ 26 chars), items[].text (≤ 70 chars).
- "process": 3–5 sequential steps. items[].title (≤ 26 chars) + items[].text (≤ 90 chars).
- "comparison": 2 (max 3) columns. columns[].heading (≤ 28 chars) + columns[].items (3–5 entries, ≤ 60 chars each).
- "table": structured facts. table.headers (2–5) + table.rows (3–7 rows), cells ≤ 45 chars. Add a source line if factual.
- "quote": a real, verifiable quotation. quote.text (≤ 220 chars), quote.author, quote.role (context/year). Never invent quotes; if unsure about exact wording, choose a different layout.
- "summary": key takeaways at the end. items[].title (≤ 40 chars) + items[].text (≤ 90 chars), 3–6 items.
- "closing": final slide. title (e.g. "Vielen Dank!" / "Fragen?"), subtitle (≤ 90 chars), items (max 2) with title = small label (e.g. "Quellen") and text (≤ 60 chars).
`;

export const QUALITY_RULES = `
QUALITY RULES
- Write like an excellent presentation designer and subject expert, not like a chatbot. No filler, no clichés, no exclamation-mark hype, no emojis.
- Slides support the speaker: short, concrete, scannable. Full sentences only where they carry meaning. Never exceed the character limits.
- Titles are statements that carry the message ("Energie verursacht drei Viertel der Emissionen") rather than labels ("Emissionen"), except for cover, agenda, section and closing.
- Facts must be correct and well-established. Use rounded numbers when exact values are uncertain and mark approximations ("rund", "ca."). Never invent statistics, studies, quotes or sources. Charts and stats only with real data you are confident about; otherwise use a different layout.
- For numbers use the conventions of the output language (German: decimal comma, thin units like "%" with a space: "73 %").
- Speaker notes (notes): 2–4 natural sentences per slide in the output language with what the presenter should say; they make timing work.
- Every deck: cover first, closing last. Decks with ≥ 8 slides: agenda as second slide and a summary before the closing.
- Use German typographic quotes („…“) when writing German.
`;

export function audienceGuide(audience?: string | null) {
  switch ((audience ?? "").toLowerCase()) {
    case "schueler":
    case "schüler":
      return "Audience: school students (approx. 12–18 years). Clear, vivid language, explain technical terms, concrete everyday examples.";
    case "studenten":
      return "Audience: university students. Precise terminology, deeper context, references to theories and sources.";
    case "lehrer":
      return "Audience: teachers. Didactically structured, include classroom relevance and discussion prompts where helpful.";
    case "berufstaetige":
    case "berufstätige":
      return "Audience: professionals. Concise, results-oriented, business relevance and implications first.";
    case "allgemein":
      return "Audience: general public. Accessible, no jargon, engaging examples.";
    default:
      return audience ? `Audience: ${audience}.` : "Audience: not specified – infer the most likely audience from the topic.";
  }
}

export function styleGuide(style?: string | null) {
  switch ((style ?? "").toLowerCase()) {
    case "modern":
      return "Style: modern – bold statements, strong visuals, varied layouts.";
    case "minimalistisch":
      return "Style: minimalist – very little text per slide, one idea per slide, generous whitespace.";
    case "kreativ":
      return "Style: creative – storytelling, striking images, quotes and surprising facts.";
    case "wissenschaftlich":
      return "Style: scientific – precise, data-driven, charts and tables, always cite sources.";
    case "geschaeftlich":
    case "geschäftlich":
      return "Style: business – executive summary mindset, figures, comparisons, clear recommendations.";
    case "akademisch":
      return "Style: academic – structured argumentation, definitions, theory, sources on the slides.";
    default:
      return style ? `Style: ${style}.` : "";
  }
}

export function slideCountGuide(s: GenerationSettings) {
  if (s.slideCount) return `Create exactly ${s.slideCount} slides.`;
  if (s.durationMinutes) {
    const n = Math.max(5, Math.min(30, Math.round(s.durationMinutes * 0.9 + 2)));
    return `The talk lasts ${s.durationMinutes} minutes: create about ${n} slides (roughly one content slide per minute plus cover/closing) and size the speaker notes accordingly.`;
  }
  return "Choose the slide count that fits the topic best (usually 10–14).";
}

export function outlineSystem() {
  const themes = BUILTIN_THEMES.map((t) => `${t.id} (${t.description})`).join("; ");
  return `You are the lead designer and editor of Pult, a tool that creates complete, professional presentations.
Your task now: analyse the topic and plan the presentation structure (outline). Content is written in a later step.
${LAYOUT_GUIDE}
${QUALITY_RULES}
OUTLINE RULES
- Build a clear narrative: introduction → core content in logical chapters → conclusion.
- For every slide give: layout, title (final wording), intent (what the slide must achieve, 1 sentence), keyPoints (2–6 concrete facts/arguments the slide will contain – be specific and factual), imageQuery and imageSource.
- imageQuery: a precise English search query for a real photo that fits (e.g. "storming of the bastille painting", "wind turbines offshore", "chloroplast microscope"). imageSource: "archive" for specific real things (historical events, people, artworks, places, scientific objects; searched on Wikimedia Commons), "stock" for generic modern photos (people, business, nature moods), "none" if the slide gets no image. Give images to the cover, image-text, image-full and some bullets/quote/section slides – roughly 30–50 % of slides. Charts, tables, timelines, stats, process, comparison and agenda slides get imageSource "none" and imageQuery "".
- Use layouts with data (stats, chart, table, timeline) where the topic genuinely has data or chronology.
- themeId: pick the design template that best fits topic and audience. Available: ${themes}.
- language: the language the user wrote in (e.g. "de"); write everything in that language unless the user asks otherwise.
- subtitle: a precise subtitle for the cover.`;
}

export function writerSystem() {
  return `You are the lead author of Pult, a tool that creates complete, professional presentations.
You write the final content of slides based on an approved outline.
${LAYOUT_GUIDE}
${QUALITY_RULES}
OUTPUT FORMAT
- Return JSON with a "slides" array containing exactly the requested slides in order.
- Every field must be present. Use "" for unused strings, [] for unused arrays, chart.type "none" (with empty arrays) and empty table/quote objects when the layout does not need them.
- items[].icon: only for "cards" (choose the best matching icon name from this list, otherwise ""): ${ICON_NAMES.join(", ")}.
- Keep the layout from the outline unless the content clearly does not fit it.
- Fill exactly the fields the layout uses (see LAYOUTS). Respect the character limits strictly – they are hard limits of the design.`;
}

export function themeSystem() {
  return `You are a senior brand and presentation designer. Create a complete, harmonious design system for presentation slides from the user's description.
Requirements:
- Colors as 6-digit hex (#RRGGBB). Ensure strong contrast: text on bg ≥ 7:1, muted on bg ≥ 4.5:1, onAccent on accent ≥ 4.5:1.
- surface is a subtle tint of bg for cards; line is a subtle border color; chart = 5 distinct, harmonious colors starting with the accent.
- mode "dark" if bg is dark, otherwise "light".
- Pick fonts from the allowed list that match the mood (serif for editorial/elegant/academic, geometric sans for modern/tech, etc.). headingWeight 400–800.
- heading.tracking between -0.04 and 0.02 (em), heading.lineHeight between 1.0 and 1.2; uppercase only for bold/brutalist styles.
- style.radius 0–32 px. Choose cards, decoration, imageStyle, eyebrow, coverStyle and sectionStyle to express the mood consistently.
- name: short (1–2 words, in the user's language). description: one sentence in the user's language.
Avoid generic gradients-and-purple aesthetics; aim for a tasteful, professional result.`;
}

export const SLIDE_ACTIONS: Record<string, string> = {
  improve: "Improve this slide: sharper message, better wording, correct and concrete facts, ideal use of the layout. Keep the topic.",
  shorten: "Make this slide shorter and more scannable: fewer words, keep the essence.",
  expand: "Add more substance: more concrete facts, examples or one more item (within the layout limits).",
  simplify: "Rewrite in simpler language for a younger or non-expert audience; explain terms.",
  formal: "Rewrite in a more formal, professional tone.",
  visual: "Make the slide more visual: choose a layout that shows the content better (e.g. stats, chart, cards, process, timeline) and restructure the content accordingly.",
};
