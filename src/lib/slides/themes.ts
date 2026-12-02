import type { Theme } from "./types";
import { hexToHsl, hslToHex, isDark, mix, normalizeHex, readableOn } from "./color";

// Curated design templates. Each one is a complete, reusable design system.
export const BUILTIN_THEMES: Theme[] = [
  {
    id: "kobalt",
    name: "Kobalt",
    description: "Klar und modern. Weißer Grund, kräftiges Kobaltblau.",
    mode: "light",
    colors: {
      bg: "#FFFFFF",
      surface: "#F4F5F8",
      text: "#0E1016",
      muted: "#5B606E",
      accent: "#2E44F0",
      accent2: "#00A389",
      onAccent: "#FFFFFF",
      line: "#E1E3EA",
      chart: ["#2E44F0", "#00A389", "#F2A516", "#E2485B", "#8C5CF0"],
    },
    fonts: { heading: "Schibsted Grotesk", body: "Schibsted Grotesk", headingWeight: 700, mono: "JetBrains Mono" },
    heading: { tracking: -0.025, lineHeight: 1.06 },
    style: {
      radius: 14,
      cards: "filled",
      titleAlign: "left",
      decoration: "bar",
      imageStyle: "bleed",
      eyebrow: "mono",
      footer: true,
      coverStyle: "split",
      sectionStyle: "accent",
    },
  },
  {
    id: "papier",
    name: "Papier",
    description: "Editorial und warm. Serifen-Überschriften auf Papierton.",
    mode: "light",
    colors: {
      bg: "#F6F3EC",
      surface: "#EDE8DD",
      text: "#1C1A16",
      muted: "#6A645A",
      accent: "#1F5C4A",
      accent2: "#B5562F",
      onAccent: "#F6F3EC",
      line: "#DCD5C7",
      chart: ["#1F5C4A", "#B5562F", "#C9A227", "#4F6D8F", "#8A6A9E"],
    },
    fonts: { heading: "Fraunces", body: "Instrument Sans", headingWeight: 600, mono: "JetBrains Mono" },
    heading: { tracking: -0.02, lineHeight: 1.08 },
    style: {
      radius: 4,
      cards: "outline",
      titleAlign: "left",
      decoration: "rule",
      imageStyle: "inset",
      eyebrow: "text",
      footer: true,
      coverStyle: "split",
      sectionStyle: "number",
    },
  },
  {
    id: "nacht",
    name: "Nacht",
    description: "Dunkel und technisch. Leuchtendes Lindgrün als Akzent.",
    mode: "dark",
    colors: {
      bg: "#0D0F13",
      surface: "#171A21",
      text: "#F1F2EE",
      muted: "#9A9FAB",
      accent: "#C6F35A",
      accent2: "#6EA8FF",
      onAccent: "#0D0F13",
      line: "#272B35",
      chart: ["#C6F35A", "#6EA8FF", "#FF8A5B", "#B794FF", "#4FD1C5"],
    },
    fonts: { heading: "Space Grotesk", body: "Space Grotesk", headingWeight: 700, mono: "JetBrains Mono" },
    heading: { tracking: -0.03, lineHeight: 1.04 },
    style: {
      radius: 12,
      cards: "filled",
      titleAlign: "left",
      decoration: "grid",
      imageStyle: "inset",
      eyebrow: "mono",
      footer: true,
      coverStyle: "overlay",
      sectionStyle: "number",
    },
  },
  {
    id: "ozean",
    name: "Ozean",
    description: "Ruhiges Blau, sachlich und vertrauenswürdig.",
    mode: "light",
    colors: {
      bg: "#F3F7FC",
      surface: "#FFFFFF",
      text: "#0A1E36",
      muted: "#4F6480",
      accent: "#1565D8",
      accent2: "#0FA3B1",
      onAccent: "#FFFFFF",
      line: "#D5E1EF",
      chart: ["#1565D8", "#0FA3B1", "#7FB4F5", "#F29F3D", "#5B4FD6"],
    },
    fonts: { heading: "DM Sans", body: "DM Sans", headingWeight: 700, mono: "JetBrains Mono" },
    heading: { tracking: -0.025, lineHeight: 1.08 },
    style: {
      radius: 18,
      cards: "filled",
      titleAlign: "left",
      decoration: "circle",
      imageStyle: "inset",
      eyebrow: "pill",
      footer: true,
      coverStyle: "split",
      sectionStyle: "accent",
    },
  },
  {
    id: "wald",
    name: "Wald",
    description: "Natürliches Grün mit hellem, freundlichem Grund.",
    mode: "light",
    colors: {
      bg: "#F2F5F0",
      surface: "#FFFFFF",
      text: "#13261B",
      muted: "#54675A",
      accent: "#2B7A4B",
      accent2: "#D58A2B",
      onAccent: "#FFFFFF",
      line: "#D6E0D6",
      chart: ["#2B7A4B", "#D58A2B", "#7BB37F", "#3E7CA6", "#A4573B"],
    },
    fonts: { heading: "Manrope", body: "Manrope", headingWeight: 800, mono: "JetBrains Mono" },
    heading: { tracking: -0.03, lineHeight: 1.06 },
    style: {
      radius: 20,
      cards: "filled",
      titleAlign: "left",
      decoration: "corner",
      imageStyle: "inset",
      eyebrow: "text",
      footer: true,
      coverStyle: "split",
      sectionStyle: "accent",
    },
  },
  {
    id: "kontrast",
    name: "Kontrast",
    description: "Schwarz-Weiß, große Typografie, kompromisslos klar.",
    mode: "light",
    colors: {
      bg: "#FFFFFF",
      surface: "#F2F2F2",
      text: "#000000",
      muted: "#555555",
      accent: "#000000",
      accent2: "#7A7A7A",
      onAccent: "#FFFFFF",
      line: "#000000",
      chart: ["#000000", "#7A7A7A", "#B5B5B5", "#3D3D3D", "#D9D9D9"],
    },
    fonts: { heading: "Archivo", body: "Archivo", headingWeight: 800, mono: "JetBrains Mono" },
    heading: { uppercase: true, tracking: -0.02, lineHeight: 1.0 },
    style: {
      radius: 0,
      cards: "outline",
      titleAlign: "left",
      decoration: "rule",
      imageStyle: "bleed",
      eyebrow: "mono",
      footer: true,
      coverStyle: "type",
      sectionStyle: "inverse",
    },
  },
  {
    id: "akademie",
    name: "Akademie",
    description: "Wissenschaftlich und seriös. Serifen, klare Raster, Quellenangaben.",
    mode: "light",
    colors: {
      bg: "#FFFFFF",
      surface: "#F5F3F1",
      text: "#1A1A1A",
      muted: "#5E5A57",
      accent: "#8E1F1B",
      accent2: "#2F4F6F",
      onAccent: "#FFFFFF",
      line: "#DDD8D3",
      chart: ["#8E1F1B", "#2F4F6F", "#C58B3A", "#6B8F71", "#7A5C8F"],
    },
    fonts: { heading: "Source Serif 4", body: "IBM Plex Sans", headingWeight: 600, mono: "JetBrains Mono" },
    heading: { tracking: -0.01, lineHeight: 1.1 },
    style: {
      radius: 2,
      cards: "outline",
      titleAlign: "left",
      decoration: "rule",
      imageStyle: "inset",
      eyebrow: "text",
      footer: true,
      coverStyle: "type",
      sectionStyle: "number",
    },
  },
  {
    id: "studio",
    name: "Studio",
    description: "Kreativ und mutig. Warme Töne, große Formen.",
    mode: "light",
    colors: {
      bg: "#FFF6EC",
      surface: "#FFFFFF",
      text: "#221A14",
      muted: "#6E5F52",
      accent: "#FF5A2E",
      accent2: "#3A2BD9",
      onAccent: "#FFFFFF",
      line: "#F0DCC8",
      chart: ["#FF5A2E", "#3A2BD9", "#FFB627", "#18A57B", "#E2559C"],
    },
    fonts: { heading: "Outfit", body: "Outfit", headingWeight: 700, mono: "JetBrains Mono" },
    heading: { tracking: -0.035, lineHeight: 1.02 },
    style: {
      radius: 28,
      cards: "filled",
      titleAlign: "left",
      decoration: "circle",
      imageStyle: "inset",
      eyebrow: "pill",
      footer: false,
      coverStyle: "split",
      sectionStyle: "accent",
    },
  },
  {
    id: "graphit",
    name: "Graphit",
    description: "Dunkles Grau für Business-Präsentationen.",
    mode: "dark",
    colors: {
      bg: "#1B1D22",
      surface: "#24272E",
      text: "#F3F4F6",
      muted: "#A3A8B3",
      accent: "#6FA8FF",
      accent2: "#F5B04C",
      onAccent: "#0E1320",
      line: "#353944",
      chart: ["#6FA8FF", "#F5B04C", "#5CD6A8", "#F27979", "#B69CFF"],
    },
    fonts: { heading: "Inter", body: "Inter", headingWeight: 700, mono: "JetBrains Mono" },
    heading: { tracking: -0.03, lineHeight: 1.06 },
    style: {
      radius: 10,
      cards: "filled",
      titleAlign: "left",
      decoration: "bar",
      imageStyle: "inset",
      eyebrow: "mono",
      footer: true,
      coverStyle: "overlay",
      sectionStyle: "number",
    },
  },
  {
    id: "salbei",
    name: "Salbei",
    description: "Minimalistisch, viel Weißraum, gedämpfte Farben.",
    mode: "light",
    colors: {
      bg: "#FAFAF7",
      surface: "#F0F1EC",
      text: "#222420",
      muted: "#6B6F66",
      accent: "#5F7A57",
      accent2: "#B07D5B",
      onAccent: "#FFFFFF",
      line: "#E2E4DC",
      chart: ["#5F7A57", "#B07D5B", "#9DB496", "#6D7F95", "#C9A86A"],
    },
    fonts: { heading: "Newsreader", body: "Hanken Grotesk", headingWeight: 500, mono: "JetBrains Mono" },
    heading: { tracking: -0.015, lineHeight: 1.1 },
    style: {
      radius: 6,
      cards: "plain",
      titleAlign: "left",
      decoration: "none",
      imageStyle: "inset",
      eyebrow: "text",
      footer: false,
      coverStyle: "type",
      sectionStyle: "number",
    },
  },
  {
    id: "mitternacht",
    name: "Mitternacht",
    description: "Elegantes Nachtblau mit goldenen Akzenten.",
    mode: "dark",
    colors: {
      bg: "#0B1630",
      surface: "#13214A",
      text: "#F4F1EA",
      muted: "#A9B1C7",
      accent: "#D9B45A",
      accent2: "#7FA6E8",
      onAccent: "#0B1630",
      line: "#24345F",
      chart: ["#D9B45A", "#7FA6E8", "#E58A6F", "#6CC4A6", "#B79BE0"],
    },
    fonts: { heading: "Playfair Display", body: "DM Sans", headingWeight: 600, mono: "JetBrains Mono" },
    heading: { tracking: -0.01, lineHeight: 1.1 },
    style: {
      radius: 8,
      cards: "outline",
      titleAlign: "left",
      decoration: "rule",
      imageStyle: "inset",
      eyebrow: "text",
      footer: true,
      coverStyle: "overlay",
      sectionStyle: "number",
    },
  },
  {
    id: "signal",
    name: "Signal",
    description: "Energisch und auffällig. Weiß mit Signalrot.",
    mode: "light",
    colors: {
      bg: "#FFFFFF",
      surface: "#F6F4F3",
      text: "#111111",
      muted: "#5F5A58",
      accent: "#E5322D",
      accent2: "#1F2937",
      onAccent: "#FFFFFF",
      line: "#E8E3E1",
      chart: ["#E5322D", "#1F2937", "#F59E8C", "#8C8582", "#F2B33D"],
    },
    fonts: { heading: "Funnel Display", body: "Instrument Sans", headingWeight: 700, mono: "JetBrains Mono" },
    heading: { tracking: -0.03, lineHeight: 1.04 },
    style: {
      radius: 0,
      cards: "plain",
      titleAlign: "left",
      decoration: "bar",
      imageStyle: "bleed",
      eyebrow: "mono",
      footer: true,
      coverStyle: "split",
      sectionStyle: "accent",
    },
  },
];

export const DEFAULT_THEME_ID = "kobalt";

export function getBuiltinTheme(id: string | null | undefined): Theme | undefined {
  return BUILTIN_THEMES.find((t) => t.id === id);
}

export const SLIDE_FONTS = [
  "Schibsted Grotesk",
  "Inter",
  "Manrope",
  "DM Sans",
  "Space Grotesk",
  "IBM Plex Sans",
  "Archivo",
  "Instrument Sans",
  "Outfit",
  "Hanken Grotesk",
  "Funnel Display",
  "Fraunces",
  "Playfair Display",
  "Source Serif 4",
  "Newsreader",
  "JetBrains Mono",
] as const;

/** Maps the user facing quick choices to a template. */
export const DESIGN_PRESETS: Record<string, string> = {
  hell: "kobalt",
  dunkel: "nacht",
  blau: "ozean",
  gruen: "wald",
  schwarzweiss: "kontrast",
};

export const STYLE_PRESETS: Record<string, string> = {
  modern: "kobalt",
  minimalistisch: "salbei",
  kreativ: "studio",
  wissenschaftlich: "akademie",
  geschaeftlich: "graphit",
  akademisch: "akademie",
};

/** Build a complete theme from a single accent color and a light/dark base. */
export function themeFromAccent(accentInput: string, mode: "light" | "dark", base?: Theme): Theme {
  const accent = normalizeHex(accentInput, "#2E44F0");
  const [h, s] = hexToHsl(accent);
  const template = base ?? (mode === "dark" ? getBuiltinTheme("nacht")! : getBuiltinTheme("kobalt")!);
  const bg = mode === "dark" ? hslToHex(h, Math.min(s, 22), 7) : hslToHex(h, Math.min(s, 30), 98.5);
  const surface = mode === "dark" ? hslToHex(h, Math.min(s, 20), 12) : hslToHex(h, Math.min(s, 25), 95);
  const text = mode === "dark" ? "#F3F3F1" : hslToHex(h, 25, 9);
  const muted = mode === "dark" ? mix(text, bg, 0.38) : mix(text, bg, 0.42);
  const line = mode === "dark" ? mix(bg, text, 0.14) : mix(bg, text, 0.11);
  const accent2 = hslToHex((h + 150) % 360, Math.min(70, s), mode === "dark" ? 62 : 42);
  const chart = [
    accent,
    accent2,
    hslToHex((h + 40) % 360, 70, mode === "dark" ? 65 : 50),
    hslToHex((h + 210) % 360, 45, mode === "dark" ? 68 : 45),
    mix(accent, bg, 0.45),
  ];
  return {
    ...template,
    id: "custom",
    name: "Eigene Farbe",
    description: undefined,
    mode,
    colors: {
      bg,
      surface,
      text,
      muted,
      accent,
      accent2,
      onAccent: readableOn(accent),
      line,
      chart,
    },
  };
}

/** Defensive normalization of themes coming from storage, users or the AI. */
export function sanitizeTheme(input: unknown, fallbackId = DEFAULT_THEME_ID): Theme {
  const base = getBuiltinTheme(fallbackId) ?? BUILTIN_THEMES[0];
  if (!input || typeof input !== "object") return base;
  const t = input as Partial<Theme>;
  const c: Partial<Theme["colors"]> = t.colors ?? {};
  const bg = normalizeHex(c.bg ?? "", base.colors.bg);
  const mode: Theme["mode"] = isDark(bg) ? "dark" : "light";
  const text = normalizeHex(c.text ?? "", readableOn(bg));
  const accent = normalizeHex(c.accent ?? "", base.colors.accent);
  const fonts = t.fonts ?? base.fonts;
  const validFont = (f: unknown, fb: string) =>
    typeof f === "string" && (SLIDE_FONTS as readonly string[]).includes(f) ? f : fb;
  const chart = Array.isArray(c.chart) && c.chart.length >= 3 ? c.chart.slice(0, 6).map((x) => normalizeHex(String(x), accent)) : [accent, normalizeHex(c.accent2 ?? "", base.colors.accent2), mix(accent, bg, 0.4), mix(text, bg, 0.5), mix(accent, text, 0.5)];
  const style = { ...base.style, ...(t.style ?? {}) };
  return {
    id: typeof t.id === "string" ? t.id : base.id,
    name: typeof t.name === "string" ? t.name.slice(0, 60) : base.name,
    description: typeof t.description === "string" ? t.description.slice(0, 200) : undefined,
    mode,
    colors: {
      bg,
      surface: normalizeHex(c.surface ?? "", mix(bg, text, 0.05)),
      text,
      muted: normalizeHex(c.muted ?? "", mix(text, bg, 0.4)),
      accent,
      accent2: normalizeHex(c.accent2 ?? "", base.colors.accent2),
      onAccent: normalizeHex(c.onAccent ?? "", readableOn(accent)),
      line: normalizeHex(c.line ?? "", mix(bg, text, 0.12)),
      chart,
    },
    fonts: {
      heading: validFont(fonts.heading, base.fonts.heading),
      body: validFont(fonts.body, base.fonts.body),
      headingWeight: [400, 500, 600, 700, 800].includes(Number(fonts.headingWeight)) ? Number(fonts.headingWeight) : 700,
      mono: "JetBrains Mono",
    },
    heading: {
      uppercase: !!t.heading?.uppercase,
      tracking: clampNum(t.heading?.tracking, -0.05, 0.05, base.heading.tracking),
      lineHeight: clampNum(t.heading?.lineHeight, 0.95, 1.3, base.heading.lineHeight),
    },
    style: {
      radius: clampNum(style.radius, 0, 40, 12),
      cards: pick(style.cards, ["outline", "filled", "plain"], base.style.cards),
      titleAlign: pick(style.titleAlign, ["left", "center"], "left"),
      decoration: pick(style.decoration, ["none", "rule", "corner", "circle", "grid", "bar"], base.style.decoration),
      imageStyle: pick(style.imageStyle, ["bleed", "inset"], base.style.imageStyle),
      eyebrow: pick(style.eyebrow, ["text", "mono", "pill"], base.style.eyebrow),
      footer: typeof style.footer === "boolean" ? style.footer : true,
      coverStyle: pick(style.coverStyle, ["split", "overlay", "type"], base.style.coverStyle),
      sectionStyle: pick(style.sectionStyle, ["accent", "number", "inverse"], base.style.sectionStyle),
    },
  };
}

function clampNum(v: unknown, min: number, max: number, fb: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fb;
  return Math.max(min, Math.min(max, n));
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fb: T): T {
  return allowed.includes(v as T) ? (v as T) : fb;
}
