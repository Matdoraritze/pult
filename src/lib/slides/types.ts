// Core data model for presentations. One unified slide shape is shared by all
// layouts, so a slide can switch layouts without losing content.

export const LAYOUTS = [
  "title",
  "agenda",
  "section",
  "bullets",
  "cards",
  "image-text",
  "image-full",
  "stats",
  "chart",
  "timeline",
  "process",
  "comparison",
  "table",
  "quote",
  "summary",
  "closing",
] as const;
export type LayoutId = (typeof LAYOUTS)[number];

export interface SlideItem {
  title?: string;
  text?: string;
  /** Big number / value (stats) */
  value?: string;
  /** Short label, e.g. year for timelines */
  label?: string;
  /** Icon name from the curated icon set */
  icon?: string;
}

export interface SlideColumn {
  heading: string;
  items: string[];
}

export type ChartType = "column" | "bar" | "line" | "pie" | "doughnut";

export interface ChartSpec {
  type: ChartType;
  categories: string[];
  series: { name: string; values: number[] }[];
  unit?: string;
}

export interface TableSpec {
  headers: string[];
  rows: string[][];
}

export interface QuoteSpec {
  text: string;
  author?: string;
  role?: string;
}

export type ImageProvider = "wikimedia" | "pexels" | "unsplash" | "openverse" | "upload" | "ai" | "sample";

export interface ImageRef {
  url: string;
  alt?: string;
  credit?: string;
  creditUrl?: string;
  license?: string;
  provider: ImageProvider;
  query?: string;
  width?: number;
  height?: number;
  /** Focal point 0..1 used for cover cropping */
  focalX?: number;
  focalY?: number;
}

export interface Slide {
  id: string;
  layout: LayoutId;
  /** Layout variant, e.g. image left/right */
  variant?: number;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  body?: string;
  items?: SlideItem[];
  columns?: SlideColumn[];
  chart?: ChartSpec;
  table?: TableSpec;
  quote?: QuoteSpec;
  image?: ImageRef | null;
  /** Search query / prompt used for finding or generating an image */
  imageQuery?: string;
  notes?: string;
  source?: string;
  /** Per-slide accent override */
  accent?: string;
  /** Per-slide background treatment */
  background?: "default" | "accent" | "inverse";
}

export interface ThemeColors {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  onAccent: string;
  line: string;
  chart: string[];
}

export interface Theme {
  id: string;
  name: string;
  description?: string;
  mode: "light" | "dark";
  colors: ThemeColors;
  fonts: {
    heading: string;
    body: string;
    headingWeight: number;
    mono?: string;
  };
  heading: {
    uppercase?: boolean;
    tracking: number; // em
    lineHeight: number;
  };
  style: {
    radius: number;
    cards: "outline" | "filled" | "plain";
    titleAlign: "left" | "center";
    decoration: "none" | "rule" | "corner" | "circle" | "grid" | "bar";
    imageStyle: "bleed" | "inset";
    eyebrow: "text" | "mono" | "pill";
    footer: boolean;
    coverStyle: "split" | "overlay" | "type";
    sectionStyle: "accent" | "number" | "inverse";
  };
}

export interface GenerationSettings {
  slideCount?: number | null;
  durationMinutes?: number | null;
  audience?: string | null;
  style?: string | null;
  themeId?: string | null;
  images?: "auto" | "none" | "web" | "ai" | null;
  language?: string | null;
  colorHint?: string | null;
}

export interface Deck {
  title: string;
  slides: Slide[];
  theme: Theme;
}

export const SLIDE_W = 1920;
export const SLIDE_H = 1080;
