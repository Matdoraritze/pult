"use client";

// Theme decisions without a server: presets, user templates, and a rule-based
// interpreter for free-text design descriptions ("dunkel mit roten Akzenten").
import type { GenerationSettings, Theme } from "../slides/types";
import { BUILTIN_THEMES, DESIGN_PRESETS, STYLE_PRESETS, getBuiltinTheme, themeFromAccent } from "../slides/themes";
import { getTemplate } from "../local/store";

const COLORS: [RegExp, string][] = [
  [/dunkelrot|bordeaux|weinrot/, "#8E1F1B"],
  [/rot\b|rote[nmrs]?\b|\bred\b/, "#E0362C"],
  [/orange/, "#F26B1D"],
  [/gold|golden/, "#C9A227"],
  [/gelb|yellow/, "#E5B300"],
  [/mint|türkis|petrol|teal/, "#0E9C8F"],
  [/dunkelgrün|tannengrün/, "#1F5C4A"],
  [/grün|green/, "#2B8A57"],
  [/hellblau|himmelblau/, "#3B8FE8"],
  [/dunkelblau|marine|navy/, "#1D3A8A"],
  [/blau|blue/, "#2E5BEA"],
  [/lila|violett|purple/, "#7A4CE0"],
  [/pink|magenta/, "#E2559C"],
  [/braun|beige|erdig|holz/, "#8A5A35"],
  [/grau|grey|gray/, "#5E6470"],
];

/** Interpret a German/English design description into a complete theme. */
export function themeFromDescription(desc: string): Theme {
  const d = desc.toLowerCase();
  const dark = /dunk|schwarz(?!-weiß)|nacht|dark|black/.test(d) && !/weiße[rn]? hintergrund|heller hintergrund/.test(d);
  const mono = /schwarz-?weiß|schwarz und weiß|monochrom|black and white/.test(d);
  let base: Theme = dark ? getBuiltinTheme("nacht")! : getBuiltinTheme("kobalt")!;
  if (/minimal|schlicht|ruhig|clean/.test(d)) base = getBuiltinTheme(dark ? "graphit" : "salbei")!;
  if (/elegant|edel|luxus|klassisch/.test(d)) base = getBuiltinTheme(dark ? "mitternacht" : "papier")!;
  if (/verspielt|kreativ|bunt|fröhlich|playful/.test(d)) base = getBuiltinTheme("studio")!;
  if (/wissenschaft|akadem|seriös|uni/.test(d)) base = getBuiltinTheme("akademie")!;
  if (/technisch|tech|futur|modern/.test(d) && dark) base = getBuiltinTheme("nacht")!;
  if (mono) return { ...getBuiltinTheme("kontrast")!, id: "custom", name: "Eigene Vorlage", description: desc.slice(0, 120) };
  const hit = COLORS.find(([re]) => re.test(d));
  const accent = hit ? hit[1] : base.colors.accent;
  const t = themeFromAccent(accent, dark ? "dark" : "light", base);
  if (/weiße? schrift|weißer text/.test(d) && dark) t.colors.text = "#FFFFFF";
  if (/serif|zeitung|editorial/.test(d)) t.fonts = { ...t.fonts, heading: "Fraunces", headingWeight: 600 };
  if (/rund|weich|soft/.test(d)) t.style = { ...t.style, radius: 24 };
  if (/eckig|kantig|streng/.test(d)) t.style = { ...t.style, radius: 0 };
  return { ...t, id: "custom", name: "Eigene Vorlage", description: desc.slice(0, 120) };
}

const TOPIC_THEMES: [RegExp, string][] = [
  [/geschicht|revolution|krieg|reich|antike|mittelalter|epoche|kaiser|könig|histor/, "papier"],
  [/klima|umwelt|natur|wald|pflanz|photosynth|ökolog|tier|biolog|nachhaltig/, "wald"],
  [/ozean|meer|wasser|wetter|himmel|raumfahrt|weltall|planet/, "ozean"],
  [/künstliche intelligenz|\bki\b|computer|software|digital|technik|internet|robot|daten|programm/, "nacht"],
  [/wirtschaft|inflation|finanz|markt|unternehmen|business|marketing|management|bank|aktie/, "graphit"],
  [/physik|chemie|mathe|medizin|studie|forschung|wissenschaft/, "akademie"],
  [/kunst|musik|design|film|literatur|kultur|mode/, "studio"],
  [/politik|demokratie|recht|gesetz|wahl|gesellschaft/, "kobalt"],
];

export function themeForTopic(topic: string): Theme {
  const t = topic.toLowerCase();
  const hit = TOPIC_THEMES.find(([re]) => re.test(t));
  return getBuiltinTheme(hit ? hit[1] : "kobalt")!;
}

/** Resolve the theme from explicit user choices, falling back to the topic. */
export async function resolveTheme(s: GenerationSettings & { designPreset?: string | null; designPrompt?: string | null }, topic: string): Promise<Theme> {
  if (s.themeId) {
    const b = getBuiltinTheme(s.themeId);
    if (b) return b;
    const t = await getTemplate(s.themeId).catch(() => null);
    if (t) return t.theme;
  }
  if (s.colorHint && /^#?[0-9a-f]{6}$/i.test(s.colorHint)) return themeFromAccent(s.colorHint.startsWith("#") ? s.colorHint : "#" + s.colorHint, s.designPreset === "dunkel" ? "dark" : "light");
  if (s.designPrompt) return themeFromDescription(s.designPrompt);
  if (s.designPreset && DESIGN_PRESETS[s.designPreset]) return getBuiltinTheme(DESIGN_PRESETS[s.designPreset])!;
  if (s.style && STYLE_PRESETS[s.style]) return getBuiltinTheme(STYLE_PRESETS[s.style])!;
  return themeForTopic(topic);
}

/** Pick a different template for "neu gestalten", optionally steered by a wish. */
export function redesignTheme(current: Theme, wish?: string): Theme {
  if (wish && wish.trim().length > 2) return themeFromDescription(wish);
  const pool = BUILTIN_THEMES.filter((t) => t.id !== current.id);
  return pool[Math.floor(Math.random() * pool.length)];
}
