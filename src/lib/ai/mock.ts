import "server-only";
// Offline generator used for local development and automated tests
// (AI_PROVIDER=mock). It walks through the same stages and events as the
// real pipeline so the whole product can be tested without an API key.
import type { GenerateInput, Stage } from "./generate";
import type { ImageRef, Slide, Theme } from "../slides/types";
import { DEFAULT_THEME_ID, getBuiltinTheme } from "../slides/themes";
import { SAMPLE_CLIMATE } from "../slides/samples";
import { newId } from "../slides/validate";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SPEED = Number(process.env.MOCK_SPEED ?? 1);

function topicOf(prompt: string) {
  const t = prompt
    .replace(/^(bitte\s+)?(erstelle|mache|generiere|baue)\s+(mir\s+)?(eine\s+)?(präsentation|vortrag|folien)\s+(über|zu|zum|zur)\s+/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  return (t || prompt).slice(0, 70).replace(/^./, (c) => c.toUpperCase());
}

function genericDeck(topic: string): Slide[] {
  return [
    { id: newId(), layout: "title", eyebrow: "Präsentation", title: topic, subtitle: `Überblick, Hintergründe und Bedeutung`, body: "Demo-Inhalt (Offline-Modus)" },
    { id: newId(), layout: "agenda", title: "Überblick", items: [{ title: "Einführung", text: "Worum es geht" }, { title: "Hintergründe", text: "Wie alles zusammenhängt" }, { title: "Zahlen und Fakten", text: "Was wir wissen" }, { title: "Fazit", text: "Das Wichtigste" }] },
    { id: newId(), layout: "section", title: "Einführung", subtitle: `Was ${topic} ausmacht` },
    { id: newId(), layout: "bullets", title: `Warum ${topic} wichtig ist`, items: [{ title: "Relevanz", text: "Das Thema betrifft viele Bereiche des Alltags und der Gesellschaft." }, { title: "Aktualität", text: "Neue Entwicklungen machen es zu einem viel diskutierten Thema." }, { title: "Zusammenhänge", text: "Wer die Grundlagen kennt, versteht aktuelle Debatten besser." }] },
    { id: newId(), layout: "cards", title: "Drei zentrale Aspekte", items: [{ icon: "lightbulb", title: "Grundlagen", text: "Die wichtigsten Begriffe und Ideen im Überblick." }, { icon: "users", title: "Menschen", text: "Wer beteiligt ist und welche Rolle sie spielen." }, { icon: "trending-up", title: "Entwicklung", text: "Wie sich das Thema verändert hat." }] },
    { id: newId(), layout: "process", title: "So läuft es ab", items: [{ title: "Ausgangslage", text: "Die Bedingungen zu Beginn." }, { title: "Veränderung", text: "Was den Wandel auslöst." }, { title: "Ergebnis", text: "Wie die Situation heute aussieht." }] },
    { id: newId(), layout: "image-text", eyebrow: "Beispiel", title: "Ein Blick auf ein konkretes Beispiel", body: "Ein anschauliches Beispiel macht abstrakte Zusammenhänge greifbar und hilft dem Publikum, sich die Inhalte zu merken.", items: [{ text: "Konkrete Situation beschreiben" }, { text: "Bezug zum Thema herstellen" }] },
    { id: newId(), layout: "comparison", title: "Chancen und Herausforderungen", columns: [{ heading: "Chancen", items: ["Neue Möglichkeiten", "Mehr Wissen", "Bessere Lösungen"] }, { heading: "Herausforderungen", items: ["Hoher Aufwand", "Offene Fragen", "Unterschiedliche Interessen"] }] },
    { id: newId(), layout: "summary", title: "Das Wichtigste in Kürze", items: [{ title: "Grundlagen verstehen", text: "Begriffe und Zusammenhänge kennen." }, { title: "Entwicklung einordnen", text: "Veränderungen über die Zeit nachvollziehen." }, { title: "Eigene Meinung bilden", text: "Argumente abwägen und begründen." }] },
    { id: newId(), layout: "closing", title: "Vielen Dank!", subtitle: "Fragen und Diskussion" },
  ];
}

const SAMPLE_IMAGES: ImageRef[] = [
  { url: "/samples/earth.jpg", provider: "sample", alt: "Erde", credit: "NASA" },
  { url: "/samples/wind.jpg", provider: "sample", alt: "Windräder", credit: "Wikimedia Commons" },
  { url: "/samples/arctic.jpg", provider: "sample", alt: "Eisbär", credit: "Wikimedia Commons" },
];

export async function mockGenerate(ctx: GenerateInput & { preferred: Theme | null; setProgress: (s: Stage, d?: number, t?: number) => Promise<unknown> }) {
  const { prompt, settings, emit } = ctx;
  const step = (ms: number) => wait(ms / SPEED);
  const climate = /klima|climate/i.test(prompt);
  const topic = climate ? SAMPLE_CLIMATE.title : topicOf(prompt);
  let slides: Slide[] = (climate ? SAMPLE_CLIMATE.slides : genericDeck(topic)).map((s) => ({ ...s, id: newId(), image: undefined }));
  const want = settings.slideCount ?? (settings.durationMinutes ? Math.round(settings.durationMinutes * 0.9 + 2) : null);
  if (want && want < slides.length) slides = [...slides.slice(0, Math.max(1, want - 1)), slides[slides.length - 1]].slice(0, want);
  if (want && want > slides.length) {
    const extra: Slide[] = [];
    for (let k = slides.length; k < want; k++) extra.push({ id: newId(), layout: "bullets", title: `Vertiefung ${k - slides.length + 1}`, items: [{ text: "Weiterer Aspekt des Themas" }, { text: "Beispiel und Einordnung" }, { text: "Bedeutung für das Publikum" }] });
    slides = [...slides.slice(0, -1), ...extra, slides[slides.length - 1]];
  }
  slides.forEach((s) => (s.notes ??= `Sprechernotiz zu „${s.title}“.`));

  emit({ type: "stage", stage: "analyze", status: "active" });
  await step(600);
  emit({ type: "stage", stage: "analyze", status: "done" });
  emit({ type: "stage", stage: "research", status: "active" });
  ctx.setProgress("research");
  for (const q of [`${topic} Fakten`, `${topic} aktuelle Zahlen`]) {
    await step(450);
    emit({ type: "research", query: q });
  }
  emit({ type: "stage", stage: "research", status: "done" });
  emit({ type: "stage", stage: "structure", status: "active" });
  ctx.setProgress("structure");
  for (let i = 1; i <= slides.length; i++) {
    await step(70);
    emit({ type: "outline", title: topic, slides: slides.slice(0, i).map((s) => ({ title: s.title, layout: s.layout })) });
  }
  emit({ type: "stage", stage: "structure", status: "done" });

  emit({ type: "stage", stage: "write", status: "active" });
  emit({ type: "stage", stage: "design", status: "active" });
  const theme = ctx.preferred ?? getBuiltinTheme(climate ? "kobalt" : DEFAULT_THEME_ID)!;
  emit({ type: "theme", theme });
  emit({ type: "stage", stage: "design", status: "done", message: theme.name });
  ctx.setProgress("write", 0, slides.length);
  for (let i = 0; i < slides.length; i++) {
    await step(160);
    emit({ type: "slide", index: i, slide: slides[i] });
    emit({ type: "progress", stage: "write", done: i + 1, total: slides.length });
  }
  emit({ type: "stage", stage: "write", status: "done" });

  const wanted = settings.images === "none" ? [] : slides.map((s, i) => ({ s, i })).filter(({ s }) => ["title", "image-text", "image-full"].includes(s.layout));
  if (wanted.length) {
    emit({ type: "stage", stage: "images", status: "active" });
    let d = 0;
    for (const { i } of wanted) {
      await step(180);
      const img = SAMPLE_IMAGES[(i + (climate ? 0 : 1)) % SAMPLE_IMAGES.length];
      slides[i].image = climate && i === 0 ? SAMPLE_IMAGES[0] : climate && slides[i].layout === "image-text" ? SAMPLE_IMAGES[2] : img;
      emit({ type: "image", index: i, image: slides[i].image! });
      emit({ type: "progress", stage: "images", done: ++d, total: wanted.length });
    }
    emit({ type: "stage", stage: "images", status: "done" });
  } else {
    emit({ type: "stage", stage: "images", status: "skipped" });
    slides.forEach((s) => {
      if (s.layout === "image-text") s.layout = "bullets";
      if (s.layout === "image-full") s.layout = "section";
    });
  }
  emit({ type: "stage", stage: "finalize", status: "active" });
  await step(400);
  emit({ type: "stage", stage: "finalize", status: "done", message: "Alles passt" });
  return { title: topic, slides, theme };
}
