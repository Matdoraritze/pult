// Layout engine: turns a Slide + Theme into absolutely positioned elements.
// All sizes are in px on a 1920x1080 canvas (1px = 0.5pt in PowerPoint).
import type { El, ImageEl, RenderedSlide, TextEl } from "./elements";
import type { Slide, SlideItem, Theme } from "./types";
import { SLIDE_H, SLIDE_W } from "./types";
import { fitText, measure, textHeight } from "./text";
import { isDark, mix, readableOn } from "./color";

export interface LayoutContext {
  index: number;
  total: number;
  deckTitle: string;
  sectionNumber?: number;
}

const PX = 128; // horizontal page margin
const PT = 104; // top margin
const PB = 112; // bottom margin (footer lives inside)
const CW = SLIDE_W - PX * 2; // content width
const BOTTOM = SLIDE_H - PB;

interface Palette {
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

interface Ctx {
  slide: Slide;
  theme: Theme;
  p: Palette;
  els: El[];
  lc: LayoutContext;
  overflow: boolean;
}

function palette(theme: Theme, slide: Slide): Palette {
  const c = { ...theme.colors };
  if (slide.accent) {
    c.accent = slide.accent;
    c.onAccent = readableOn(slide.accent);
    c.chart = [slide.accent, ...c.chart.slice(1)];
  }
  if (slide.background === "accent") {
    const bg = c.accent;
    const text = c.onAccent;
    return {
      ...c,
      bg,
      text,
      muted: mix(text, bg, 0.28),
      surface: mix(bg, text, 0.1),
      line: mix(bg, text, 0.25),
      accent: text,
      accent2: mix(text, bg, 0.3),
      onAccent: bg,
    };
  }
  if (slide.background === "inverse") {
    const bg = c.text;
    const text = c.bg;
    return { ...c, bg, text, muted: mix(text, bg, 0.35), surface: mix(bg, text, 0.08), line: mix(bg, text, 0.2) };
  }
  return c;
}

// ---------- typography helpers ----------

type Role = "display" | "title" | "itemTitle" | "body" | "lead" | "small" | "label" | "value";

function roleFont(t: Theme, role: Role) {
  switch (role) {
    case "display":
    case "title":
    case "value":
      return { font: t.fonts.heading, weight: t.fonts.headingWeight, lh: t.heading.lineHeight, tracking: t.heading.tracking, upper: !!t.heading.uppercase };
    case "itemTitle":
      return { font: t.fonts.body, weight: 600, lh: 1.22, tracking: -0.01, upper: false };
    case "lead":
      return { font: t.fonts.body, weight: 400, lh: 1.38, tracking: -0.005, upper: false };
    case "body":
      return { font: t.fonts.body, weight: 400, lh: 1.42, tracking: 0, upper: false };
    case "small":
      return { font: t.fonts.body, weight: 400, lh: 1.4, tracking: 0, upper: false };
    case "label":
      return { font: t.fonts.mono ?? "JetBrains Mono", weight: 500, lh: 1.2, tracking: 0.06, upper: true };
  }
}

interface TextOpts {
  role: Role;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  max: number;
  min: number;
  color: string;
  bind?: string;
  align?: TextEl["align"];
  valign?: TextEl["valign"];
  maxLines?: number;
  placeholder?: string;
  weight?: number;
  font?: string;
  lh?: number;
  tracking?: number;
  upper?: boolean;
  opacity?: number;
}

/** Fits text into a box and pushes the element. Returns the used height. */
function text(ctx: Ctx, o: TextOpts): { height: number; size: number } {
  const r = roleFont(ctx.theme, o.role);
  const font = o.font ?? r.font;
  const weight = o.weight ?? r.weight;
  const lh = o.lh ?? r.lh;
  const tracking = o.tracking ?? r.tracking;
  const upper = o.upper ?? r.upper;
  const content = o.text ?? "";
  const fit = fitText({
    text: content || o.placeholder || " ",
    font,
    weight,
    maxSize: o.max,
    minSize: o.min,
    width: o.w,
    height: o.h,
    lineHeight: lh,
    tracking,
    maxLines: o.maxLines,
    uppercase: upper,
  });
  if (fit.overflow && content) ctx.overflow = true;
  ctx.els.push({
    kind: "text",
    x: o.x,
    y: o.y,
    w: o.w,
    h: o.valign && o.valign !== "top" ? o.h : Math.max(fit.height, fit.size * lh),
    text: content,
    font,
    weight,
    size: fit.size,
    color: o.color,
    lineHeight: lh,
    align: o.align ?? "left",
    valign: o.valign ?? "top",
    tracking,
    uppercase: upper,
    bind: o.bind,
    placeholder: o.placeholder,
    overflow: fit.overflow && !!content,
    opacity: o.opacity,
  });
  return { height: fit.height, size: fit.size };
}

/** Height a text would take at a fixed size (no element pushed). */
function hAt(ctx: Ctx, role: Role, s: string, size: number, w: number, weight?: number) {
  const r = roleFont(ctx.theme, role);
  return textHeight(s || " ", r.font, weight ?? r.weight, size, w, r.lh, r.tracking, r.upper);
}

/** Push fixed-size text (already measured). */
function textFixed(ctx: Ctx, role: Role, s: string, x: number, y: number, w: number, size: number, color: string, bind?: string, extra: Partial<TextEl> = {}) {
  const r = roleFont(ctx.theme, role);
  const m = hAt(ctx, role, s, size, w, extra.weight);
  if (!m.wordsFit) ctx.overflow = true;
  ctx.els.push({
    kind: "text",
    x,
    y,
    w,
    h: Math.max(m.height, size * r.lh),
    text: s,
    font: r.font,
    weight: r.weight,
    size,
    color,
    lineHeight: r.lh,
    align: "left",
    valign: "top",
    tracking: r.tracking,
    uppercase: r.upper,
    bind,
    overflow: !m.wordsFit,
    ...extra,
  });
  return m.height;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, radius = 0, extra: Partial<El> = {}) {
  ctx.els.push({ kind: "rect", x, y, w, h, fill, radius, ...extra } as El);
}

function line(ctx: Ctx, x: number, y: number, w: number, h: number, stroke: string, strokeW = 2, opacity?: number) {
  ctx.els.push({ kind: "line", x, y, w, h, stroke, strokeW, opacity });
}

function image(ctx: Ctx, x: number, y: number, w: number, h: number, radius = 0, overlay?: ImageEl["overlay"]) {
  ctx.els.push({
    kind: "image",
    x,
    y,
    w,
    h,
    image: ctx.slide.image,
    radius,
    overlay,
    placeholderFill: ctx.p.surface,
    placeholderInk: ctx.p.muted,
    bind: "image",
  });
}

// ---------- shared blocks ----------

function eyebrow(ctx: Ctx, s: string | undefined, x: number, y: number, w: number, color?: string): number {
  if (!s) return 0;
  const st = ctx.theme.style.eyebrow;
  const col = color ?? ctx.p.accent;
  if (st === "pill") {
    const size = 22;
    const tw = Math.min(w, measure(s, ctx.theme.fonts.body, 600, size, 0.02) * 1.06 + 52);
    rect(ctx, x, y, tw, 44, mix(ctx.p.bg, col, ctx.theme.mode === "dark" ? 0.22 : 0.13), 22);
    ctx.els.push({
      kind: "text", x: x + 22, y: y + 9, w: tw - 30, h: 28, text: s, font: ctx.theme.fonts.body, weight: 600, size,
      color: col, lineHeight: 1.2, align: "left", valign: "top", tracking: 0.02, bind: "eyebrow", uppercase: false,
    });
    return 44;
  }
  const mono = st === "mono";
  ctx.els.push({
    kind: "text", x, y, w, h: 30, text: s,
    font: mono ? ctx.theme.fonts.mono ?? "JetBrains Mono" : ctx.theme.fonts.body,
    weight: mono ? 500 : 700, size: mono ? 21 : 21, color: col, lineHeight: 1.3, align: "left", valign: "top",
    tracking: mono ? 0.08 : 0.14, uppercase: true, bind: "eyebrow",
  });
  return 28;
}

interface TitleOpts {
  x?: number;
  y?: number;
  w?: number;
  max?: number;
  min?: number;
  maxLines?: number;
  align?: "left" | "center";
  showSubtitle?: boolean;
  subtitleMax?: number;
}

/** Eyebrow + title (+ optional subtitle). Returns bottom y. */
function titleBlock(ctx: Ctx, o: TitleOpts = {}): number {
  const x = o.x ?? PX;
  const w = o.w ?? CW;
  let y = o.y ?? PT;
  const dec = ctx.theme.style.decoration;
  if (ctx.slide.eyebrow) {
    y += eyebrow(ctx, ctx.slide.eyebrow, x, y, w) + 26;
  } else if (dec === "bar") {
    rect(ctx, x, y, 56, 8, ctx.p.accent, 0);
    y += 8 + 34;
  }
  const max = o.max ?? 72;
  const min = o.min ?? 44;
  const maxLines = o.maxLines ?? 2;
  const r = roleFont(ctx.theme, "title");
  const res = text(ctx, {
    role: "title",
    text: ctx.slide.title,
    x,
    y,
    w,
    h: max * r.lh * maxLines,
    max,
    min,
    maxLines,
    color: ctx.p.text,
    bind: "title",
    align: o.align,
    placeholder: "Titel",
  });
  y += res.height;
  if (o.showSubtitle && ctx.slide.subtitle) {
    y += 22;
    const sub = text(ctx, {
      role: "lead",
      text: ctx.slide.subtitle,
      x,
      y,
      w: Math.min(w, 1400),
      h: 2 * (o.subtitleMax ?? 32) * 1.4,
      max: o.subtitleMax ?? 32,
      min: 24,
      maxLines: 2,
      color: ctx.p.muted,
      bind: "subtitle",
      align: o.align,
    });
    y += sub.height;
  }
  return y;
}

function footer(ctx: Ctx) {
  if (!ctx.theme.style.footer) return;
  const y = SLIDE_H - 64;
  const font = ctx.theme.fonts.mono ?? "JetBrains Mono";
  const col = ctx.p.muted;
  ctx.els.push({
    kind: "text", x: PX, y, w: 1200, h: 24, text: ctx.lc.deckTitle, font: ctx.theme.fonts.body, weight: 500, size: 18,
    color: col, lineHeight: 1.3, align: "left", valign: "top", tracking: 0.01, opacity: 0.85,
  });
  ctx.els.push({
    kind: "text", x: SLIDE_W - PX - 200, y, w: 200, h: 24, text: String(ctx.lc.index + 1).padStart(2, "0"), font, weight: 500,
    size: 18, color: col, lineHeight: 1.3, align: "right", valign: "top", tracking: 0.04, opacity: 0.85,
  });
}

function decoration(ctx: Ctx, kind: "content" | "cover" = "content") {
  const d = ctx.theme.style.decoration;
  const { p } = ctx;
  if (d === "rule") {
    line(ctx, PX, 56, CW, 0, p.line, 2);
  } else if (d === "corner" && kind === "content") {
    ctx.els.push({ kind: "ellipse", x: SLIDE_W - 150, y: -150, w: 300, h: 300, fill: p.accent, opacity: 0.12 });
  } else if (d === "circle") {
    const s = kind === "cover" ? 760 : 560;
    ctx.els.push({ kind: "ellipse", x: SLIDE_W - s * 0.62, y: SLIDE_H - s * 0.6, w: s, h: s, fill: p.accent, opacity: kind === "cover" ? 0.1 : 0.06 });
  } else if (d === "grid") {
    const cols = 8;
    const rows = 5;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        ctx.els.push({ kind: "ellipse", x: SLIDE_W - PX - i * 34 - 5, y: 52 + j * 34, w: 5, h: 5, fill: p.muted, opacity: 0.35 - i * 0.035 });
      }
  }
}

function marker(ctx: Ctx, x: number, y: number, size: number) {
  const st = ctx.theme.style;
  const lineH = size * 1.22;
  if (st.cards === "outline" && st.radius <= 4) {
    rect(ctx, x, y + lineH / 2 - 1.5, size * 0.55, 3, ctx.p.accent);
  } else {
    const d = Math.max(10, size * 0.32);
    ctx.els.push({ kind: "ellipse", x, y: y + lineH / 2 - d / 2, w: d, h: d, fill: ctx.p.accent });
  }
}

function items(slide: Slide, max: number): SlideItem[] {
  return (slide.items ?? []).slice(0, max);
}

/**
 * Find the largest uniform type scale (between min and max) so a block fits
 * the available height. Scales > 1 let sparse slides use the space well.
 */
function solveScale(heightAt: (s: number) => number, avail: number, minScale = 0.55, maxScale = 1): number {
  let s = maxScale;
  while (s > minScale) {
    if (heightAt(s) <= avail) return s;
    s -= 0.025;
  }
  return minScale;
}

function sizeFor(base: number, min: number, s: number) {
  return Math.max(min, Math.round(base * s));
}

/** Optical vertical placement of a block inside free space (slightly above center). */
function settle(top: number, avail: number, used: number, bias = 0.42, cap = 150) {
  return top + Math.max(0, Math.min(cap, (avail - used) * bias));
}

// ---------- layouts ----------

function layoutTitle(ctx: Ctx) {
  const { slide, theme, p } = ctx;
  const style = theme.style.coverStyle;
  const hasImg = !!slide.image;
  if (style === "overlay" && hasImg) {
    image(ctx, 0, 0, SLIDE_W, SLIDE_H, 0, { color: "#000000", opacity: 0.8, gradient: "left" });
    const white = "#FFFFFF";
    if (slide.eyebrow) eyebrow(ctx, slide.eyebrow, PX, PT, 1000, white);
    const r = roleFont(theme, "display");
    const fit = fitText({ text: slide.title || "Titel", font: r.font, weight: r.weight, maxSize: 124, minSize: 64, width: 1080, height: 124 * r.lh * 3, lineHeight: r.lh, tracking: r.tracking, maxLines: 3, uppercase: r.upper });
    const subH = slide.subtitle ? hAt(ctx, "lead", slide.subtitle, 38, 900).height + 40 : 0;
    let y = (SLIDE_H - fit.height - subH) / 2;
    y += text(ctx, { role: "display", text: slide.title, x: PX, y, w: 1080, h: 124 * r.lh * 3, max: 124, min: 64, maxLines: 3, color: white, bind: "title", placeholder: "Titel der Präsentation" }).height + 40;
    if (slide.subtitle) text(ctx, { role: "lead", text: slide.subtitle, x: PX, y, w: 900, h: 160, max: 38, min: 26, maxLines: 3, color: "#FFFFFF", opacity: 0.86, bind: "subtitle" });
    if (slide.body) text(ctx, { role: "small", text: slide.body, x: PX, y: SLIDE_H - PT - 30, w: 1000, h: 34, max: 24, min: 18, color: "#FFFFFF", opacity: 0.72, bind: "body" });
    return;
  }
  const split = hasImg && style !== "type";
  const inset = theme.style.imageStyle === "inset";
  const textW = split ? 800 : style === "type" ? 1540 : 1220;
  if (split) {
    if (inset) image(ctx, 1000, PT - 24, SLIDE_W - 1000 - PX + 40, SLIDE_H - (PT - 24) * 2, Math.round(theme.style.radius * 1.4));
    else image(ctx, 1000, 0, SLIDE_W - 1000, SLIDE_H, 0);
  } else {
    decoration(ctx, "cover");
    if (style === "type") line(ctx, PX, SLIDE_H - PT - 70, CW, 0, p.line, 2);
    if (hasImg && style === "type") image(ctx, SLIDE_W - PX - 460, PT, 460, 320, theme.style.radius);
    if (!hasImg && theme.style.decoration === "bar") rect(ctx, SLIDE_W - PX - 260, PT, 260, 16, p.accent);
  }
  if (slide.eyebrow) eyebrow(ctx, slide.eyebrow, PX, PT, textW);
  const display = roleFont(theme, "display");
  const maxSize = style === "type" ? 140 : split ? 108 : 124;
  const fit = fitText({ text: slide.title || "Titel", font: display.font, weight: display.weight, maxSize, minSize: 60, width: textW, height: maxSize * display.lh * 3, lineHeight: display.lh, tracking: display.tracking, maxLines: 3, uppercase: display.upper });
  const subH = slide.subtitle ? hAt(ctx, "lead", slide.subtitle, 38, Math.min(textW, 920)).height + 40 : 0;
  const blockH = fit.height + subH;
  let y = style === "type" ? Math.max(PT + 120, SLIDE_H - PT - 120 - blockH) : Math.max(PT + 90, (SLIDE_H - blockH) / 2 - 10);
  const t = text(ctx, { role: "display", text: slide.title, x: PX, y, w: textW, h: maxSize * display.lh * 3, max: maxSize, min: 60, maxLines: 3, color: p.text, bind: "title", placeholder: "Titel der Präsentation" });
  y += t.height + 40;
  if (slide.subtitle) text(ctx, { role: "lead", text: slide.subtitle, x: PX, y, w: Math.min(textW, 920), h: 160, max: 38, min: 26, maxLines: 3, color: p.muted, bind: "subtitle" });
  if (slide.body) text(ctx, { role: "small", text: slide.body, x: PX, y: SLIDE_H - PT - 26, w: textW, h: 34, max: 24, min: 18, color: p.muted, bind: "body" });
}

function layoutSection(ctx: Ctx) {
  const { slide, theme, p } = ctx;
  const num = String(ctx.lc.sectionNumber ?? 1).padStart(2, "0");
  const st = theme.style.sectionStyle;
  const r = roleFont(theme, "display");
  if (st === "number") {
    decoration(ctx, "cover");
    if (slide.image) image(ctx, SLIDE_W - PX - 560, PT + 40, 560, 380, theme.style.radius);
    ctx.els.push({ kind: "text", x: PX - 10, y: 130, w: 900, h: 300, text: num, font: r.font, weight: r.weight, size: 320, color: p.accent, lineHeight: 1, align: "left", valign: "top", tracking: -0.04 });
    line(ctx, PX, 540, CW, 0, p.line, 2);
    let y = 600;
    if (slide.eyebrow) y += eyebrow(ctx, slide.eyebrow, PX, y, 1400) + 22;
    const t = text(ctx, { role: "display", text: slide.title, x: PX, y, w: 1500, h: 250, max: 108, min: 56, maxLines: 2, color: p.text, bind: "title", placeholder: "Kapitel" });
    y += t.height + 26;
    if (slide.subtitle) text(ctx, { role: "lead", text: slide.subtitle, x: PX, y, w: 1200, h: 110, max: 36, min: 24, maxLines: 2, color: p.muted, bind: "subtitle" });
    return;
  }
  // accent / inverse backgrounds are applied via palette
  if (slide.image) image(ctx, SLIDE_W - 720, 0, 720, SLIDE_H, 0);
  const w = slide.image ? 960 : 1440;
  ctx.els.push({ kind: "text", x: PX, y: PT, w: 600, h: 60, text: num, font: theme.fonts.mono ?? "JetBrains Mono", weight: 500, size: 40, color: p.text, lineHeight: 1, align: "left", valign: "top", tracking: 0.04, opacity: 0.75 });
  line(ctx, PX, PT + 74, w, 0, p.text, 2, 0.3);
  const fit = fitText({ text: slide.title || "Kapitel", font: r.font, weight: r.weight, maxSize: 124, minSize: 56, width: w, height: 124 * r.lh * 3, lineHeight: r.lh, tracking: r.tracking, maxLines: 3, uppercase: r.upper });
  const subH = slide.subtitle ? hAt(ctx, "lead", slide.subtitle, 36, Math.min(w, 1100)).height + 32 : 0;
  let y = SLIDE_H - PT - fit.height - subH;
  if (slide.eyebrow) eyebrow(ctx, slide.eyebrow, PX, y - 60, w, p.text);
  const t = text(ctx, { role: "display", text: slide.title, x: PX, y, w, h: 124 * r.lh * 3, max: 124, min: 56, maxLines: 3, color: p.text, bind: "title", placeholder: "Kapitel" });
  y += t.height + 32;
  if (slide.subtitle) text(ctx, { role: "lead", text: slide.subtitle, x: PX, y, w: Math.min(w, 1100), h: 110, max: 36, min: 24, maxLines: 2, color: p.muted, bind: "subtitle" });
}

function layoutAgenda(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  const leftW = 580;
  titleBlock(ctx, { w: leftW, max: 76, min: 48, maxLines: 3 });
  if (slide.subtitle) text(ctx, { role: "lead", text: slide.subtitle, x: PX, y: BOTTOM - 130, w: leftW - 40, h: 130, max: 30, min: 22, maxLines: 3, color: p.muted, bind: "subtitle" });
  const list = items(slide, 7);
  const x0 = 820;
  const w = SLIDE_W - PX - x0;
  const numW = 104;
  const top = PT;
  const avail = BOTTOM - top;
  const n = Math.max(1, list.length);
  const tw = w - numW;
  const rowH = (s: number) =>
    list.reduce((acc, it) => {
      const tH = hAt(ctx, "itemTitle", it.title ?? "", sizeFor(42, 26, s), tw).height;
      const bH = it.text ? hAt(ctx, "small", it.text, sizeFor(28, 19, s), tw).height + 8 : 0;
      return acc + tH + bH;
    }, 0);
  const s = solveScale((sc) => rowH(sc) + (n - 1) * 48 * sc, avail, 0.55, 1.15);
  const gap = n > 1 ? Math.min(110, Math.max(36, (avail - rowH(s)) / (n - 1))) : 0;
  const used = rowH(s) + gap * (n - 1);
  let y = top + Math.max(0, (avail - used) / 2);
  list.forEach((it, i) => {
    const ts = sizeFor(42, 26, s);
    const bs = sizeFor(28, 19, s);
    const tH = hAt(ctx, "itemTitle", it.title ?? "", ts, tw).height;
    const bH = it.text ? hAt(ctx, "small", it.text, bs, tw).height + 8 : 0;
    ctx.els.push({ kind: "text", x: x0, y: y + Math.max(0, (ts * 1.22 - 32) / 2), w: numW, h: 34, text: String(i + 1).padStart(2, "0"), font: theme.fonts.mono ?? "JetBrains Mono", weight: 500, size: 26, color: p.accent, lineHeight: 1.2, align: "left", valign: "top", tracking: 0.02 });
    textFixed(ctx, "itemTitle", it.title ?? "", x0 + numW, y, tw, ts, p.text, `items.${i}.title`);
    if (bH) textFixed(ctx, "small", it.text ?? "", x0 + numW, y + tH + 8, tw, bs, p.muted, `items.${i}.text`);
    y += tH + bH + gap;
    if (i < list.length - 1) line(ctx, x0, y - gap / 2, w, 0, p.line, 2);
  });
}

function sourceLine(ctx: Ctx, x = PX, w = CW) {
  if (!ctx.slide.source) return;
  ctx.els.push({
    kind: "text", x, y: BOTTOM - 24, w: Math.min(w, 1500), h: 28, text: ctx.slide.source, font: ctx.theme.fonts.body, weight: 400, size: 19,
    color: ctx.p.muted, lineHeight: 1.3, align: "left", valign: "top", tracking: 0, bind: "source", opacity: 0.9,
  });
}

function layoutBullets(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  const hasImg = !!slide.image;
  const imgRight = (slide.variant ?? 0) % 2 === 0;
  let x = PX;
  let w = CW;
  if (hasImg) {
    const bleed = theme.style.imageStyle === "bleed";
    const iw = bleed ? 760 : 700;
    if (bleed) image(ctx, imgRight ? SLIDE_W - iw : 0, 0, iw, SLIDE_H);
    else image(ctx, imgRight ? SLIDE_W - PX - iw : PX, PT, iw, BOTTOM - PT, theme.style.radius);
    const imgEdge = bleed ? iw : PX + iw;
    w = SLIDE_W - imgEdge - PX - 110;
    if (!imgRight) x = imgEdge + 110;
  } else decoration(ctx);
  let y = titleBlock(ctx, { x, w: hasImg ? w : Math.min(CW, 1500) });
  y += 60;
  const list = items(slide, hasImg ? 5 : 6);
  const bottom = BOTTOM - (slide.source ? 48 : 0);
  if (list.length === 0) {
    text(ctx, { role: "lead", text: slide.body ?? "", x, y, w: Math.min(w, 1400), h: bottom - y, max: 44, min: 26, color: p.text, bind: "body", placeholder: "Text" });
  } else {
    if (slide.body) {
      const b = text(ctx, { role: "lead", text: slide.body, x, y, w: Math.min(w, 1400), h: 130, max: 34, min: 24, maxLines: 3, color: p.muted, bind: "body" });
      y += b.height + 44;
    }
    const cols = !hasImg && list.length >= 4 ? 2 : 1;
    const colGap = 110;
    const colW = (w - colGap * (cols - 1)) / cols;
    const mk = 40;
    const tw = colW - mk;
    const rows = Math.ceil(list.length / cols);
    const area = bottom - y;
    const anyTitle = list.some((i) => i.title);
    const tBase = 38;
    const bBase = anyTitle ? 30 : 38;
    const rowHeights = (s: number) => {
      const hs: number[] = [];
      for (let r = 0; r < rows; r++) {
        let m = 0;
        for (let c = 0; c < cols; c++) {
          const it = list[r * cols + c];
          if (!it) continue;
          const th = it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(tBase, 24, s), tw).height : 0;
          const bh = it.text ? hAt(ctx, it.title ? "small" : "lead", it.text, sizeFor(bBase, 20, s), tw).height : 0;
          m = Math.max(m, th + bh + (th && bh ? 10 : 0));
        }
        hs.push(m);
      }
      return hs;
    };
    const baseGap = anyTitle ? 52 : 40;
    const s = solveScale((sc) => rowHeights(sc).reduce((a, b) => a + b, 0) + baseGap * sc * (rows - 1), area, 0.55, 1.2);
    const hs = rowHeights(s);
    const textH = hs.reduce((a, b) => a + b, 0);
    const gap = rows > 1 ? Math.min(baseGap * s * 1.9, Math.max(baseGap * s, (area - textH) / (rows - 1) * 0.55)) : 0;
    const used = textH + gap * (rows - 1);
    let ry = settle(y, area, used, 0.3, 90);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const it = list[i];
        if (!it) continue;
        const cx = x + c * (colW + colGap);
        const ts = sizeFor(tBase, 24, s);
        const bs = sizeFor(bBase, 20, s);
        marker(ctx, cx, ry, it.title ? ts : bs);
        let iy = ry;
        if (it.title) iy += textFixed(ctx, "itemTitle", it.title, cx + mk, iy, tw, ts, p.text, `items.${i}.title`) + 10;
        if (it.text) textFixed(ctx, it.title ? "small" : "lead", it.text, cx + mk, iy, tw, bs, it.title ? p.muted : p.text, `items.${i}.text`);
      }
      ry += hs[r] + gap;
    }
  }
  sourceLine(ctx, x, w);
  footer(ctx);
}

function cardBox(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const st = ctx.theme.style;
  const { p } = ctx;
  if (st.cards === "filled") rect(ctx, x, y, w, h, p.surface, st.radius);
  else if (st.cards === "outline") ctx.els.push({ kind: "rect", x, y, w, h, stroke: p.line, strokeW: 2, radius: st.radius });
  else rect(ctx, x, y, w, 5, p.accent, 0);
}

function iconBadge(ctx: Ctx, name: string | undefined, x: number, y: number, size: number) {
  if (!name) return 0;
  const st = ctx.theme.style;
  const { p } = ctx;
  const r = st.radius >= 18 ? size / 2 : Math.min(st.radius, 16);
  rect(ctx, x, y, size, size, mix(st.cards === "filled" ? p.surface : p.bg, p.accent, ctx.theme.mode === "dark" ? 0.2 : 0.13), r);
  const is = size * 0.5;
  ctx.els.push({ kind: "icon", x: x + (size - is) / 2, y: y + (size - is) / 2, w: is, h: is, name, color: p.accent, strokeW: 1.8 });
  return size;
}

function layoutCards(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  if (slide.body) {
    y += 22;
    y += text(ctx, { role: "lead", text: slide.body, x: PX, y, w: 1300, h: 96, max: 32, min: 22, maxLines: 2, color: p.muted, bind: "body" }).height;
  }
  y += 64;
  const list = items(slide, 6);
  const n = Math.max(1, list.length);
  const cols = n <= 4 ? n : 3;
  const rows = Math.ceil(n / cols);
  const gap = 32;
  const cw = (CW - gap * (cols - 1)) / cols;
  const plain = theme.style.cards === "plain";
  const pad = plain ? 0 : cols >= 4 ? 40 : 48;
  const avail = BOTTOM - y;
  const hasIcons = list.some((i) => i.icon);
  const innerW = cw - pad * 2;
  const tBase = cols >= 4 ? 34 : 38;
  const bBase = cols >= 4 ? 27 : 29;
  const iconAt = (s: number) => (hasIcons ? Math.round((cols >= 4 ? 80 : 88) * Math.min(1, s)) : 0);
  const contentH = (it: SlideItem, s: number) =>
    (hasIcons ? iconAt(s) + 40 : 0) +
    (it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(tBase, 22, s), innerW).height + 14 : 0) +
    (it.text ? hAt(ctx, "small", it.text, sizeFor(bBase, 18, s), innerW).height : 0);
  const cardH = (s: number) => Math.max(...list.map((it) => contentH(it, s))) + pad * 2 + (plain ? 36 : 0);
  const s = solveScale((sc) => cardH(sc) * rows + gap * (rows - 1), avail, 0.55, 1.15);
  const ch = Math.min(avail / rows - (rows > 1 ? gap : 0), Math.max(cardH(s), rows === 1 ? Math.min(avail * 0.72, cardH(s) + 80) : 0));
  const used = ch * rows + gap * (rows - 1);
  const top = settle(y, avail, used, 0.35, 80);
  list.forEach((it, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const cx = PX + c * (cw + gap);
    const cy = top + r * (ch + gap);
    cardBox(ctx, cx, cy, cw, ch);
    let iy = cy + pad + (plain ? 36 : 0);
    if (hasIcons) iy += iconBadge(ctx, it.icon ?? "circle-dot", cx + pad, iy, iconAt(s)) + 40;
    if (it.title) iy += textFixed(ctx, "itemTitle", it.title, cx + pad, iy, innerW, sizeFor(tBase, 22, s), p.text, `items.${i}.title`) + 14;
    if (it.text) textFixed(ctx, "small", it.text, cx + pad, iy, innerW, sizeFor(bBase, 18, s), p.muted, `items.${i}.text`);
  });
  footer(ctx);
}

function layoutImageText(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  const left = (slide.variant ?? 0) % 2 === 0;
  const bleed = theme.style.imageStyle === "bleed";
  const iw = bleed ? 880 : 820;
  if (bleed) image(ctx, left ? 0 : SLIDE_W - iw, 0, iw, SLIDE_H);
  else image(ctx, left ? PX : SLIDE_W - PX - iw, PT, iw, BOTTOM - PT, theme.style.radius);
  const imgEdge = bleed ? iw : PX + iw;
  const tx = left ? imgEdge + 110 : PX;
  const tw = SLIDE_W - imgEdge - 110 - PX;
  const list = items(slide, 4);
  const tr = roleFont(theme, "title");
  const tf = fitText({ text: slide.title || "Titel", font: tr.font, weight: tr.weight, maxSize: 66, minSize: 42, width: tw, height: 66 * tr.lh * 3, lineHeight: tr.lh, tracking: tr.tracking, maxLines: 3, uppercase: tr.upper });
  const headH = (slide.eyebrow ? 54 : theme.style.decoration === "bar" ? 42 : 0) + tf.height;
  const blockH = (s: number) =>
    (slide.body ? 40 + hAt(ctx, "lead", slide.body, sizeFor(34, 22, s), tw).height : 0) +
    (list.length ? 44 + list.reduce((a, it) => a + (it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(32, 22, s), tw - 40).height + 6 : 0) + (it.text ? hAt(ctx, it.title ? "small" : "lead", it.text, sizeFor(it.title ? 28 : 31, 19, s), tw - 40).height : 0) + 26 * s, 0) : 0);
  const avail = BOTTOM - PT - headH;
  const s = solveScale(blockH, avail, 0.55, 1.1);
  const total = headH + blockH(s);
  let y = Math.max(PT, PT + (BOTTOM - PT - total) / 2);
  y = titleBlock(ctx, { x: tx, y, w: tw, max: 66, min: 42, maxLines: 3 });
  if (slide.body) {
    y += 40;
    y += textFixed(ctx, "lead", slide.body, tx, y, tw, sizeFor(34, 22, s), p.muted, "body");
  }
  if (list.length) {
    y += 44;
    list.forEach((it, i) => {
      const ts = sizeFor(32, 22, s);
      const bs = sizeFor(it.title ? 28 : 31, 19, s);
      marker(ctx, tx, y, it.title ? ts : bs);
      if (it.title) y += textFixed(ctx, "itemTitle", it.title, tx + 40, y, tw - 40, ts, p.text, `items.${i}.title`) + 6;
      if (it.text) y += textFixed(ctx, it.title ? "small" : "lead", it.text, tx + 40, y, tw - 40, bs, it.title ? p.muted : p.text, `items.${i}.text`);
      y += 26 * s;
    });
  }
}

function layoutImageFull(ctx: Ctx) {
  const { slide } = ctx;
  image(ctx, 0, 0, SLIDE_W, SLIDE_H, 0, { color: "#000000", opacity: 0.82, gradient: "bottom" });
  const white = "#FFFFFF";
  const w = 1400;
  const r = roleFont(ctx.theme, "title");
  const tf = fitText({ text: slide.title || "Titel", font: r.font, weight: r.weight, maxSize: 88, minSize: 52, width: w, height: 88 * r.lh * 2, lineHeight: r.lh, tracking: r.tracking, maxLines: 2, uppercase: r.upper });
  const sub = slide.subtitle ? "subtitle" : slide.body ? "body" : null;
  const subText = sub === "subtitle" ? slide.subtitle! : sub === "body" ? slide.body! : "";
  const subH = sub ? hAt(ctx, "lead", subText, 34, 1200).height + 26 : 0;
  let y = SLIDE_H - PT - tf.height - subH;
  if (slide.eyebrow) eyebrow(ctx, slide.eyebrow, PX, y - 58, w, white);
  y += text(ctx, { role: "title", text: slide.title, x: PX, y, w, h: 88 * r.lh * 2, max: 88, min: 52, maxLines: 2, color: white, bind: "title" }).height + 26;
  if (sub) text(ctx, { role: "lead", text: subText, x: PX, y, w: 1200, h: 110, max: 34, min: 24, maxLines: 2, color: white, opacity: 0.86, bind: sub });
  if (slide.image?.credit) {
    ctx.els.push({ kind: "text", x: SLIDE_W - PX - 600, y: SLIDE_H - 56, w: 600, h: 24, text: "Bild: " + slide.image.credit, font: ctx.theme.fonts.body, weight: 400, size: 16, color: white, lineHeight: 1.3, align: "right", valign: "top", tracking: 0, opacity: 0.6 });
  }
}

function layoutStats(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  if (slide.body) {
    y += 22;
    y += text(ctx, { role: "lead", text: slide.body, x: PX, y, w: 1300, h: 96, max: 32, min: 22, maxLines: 2, color: p.muted, bind: "body" }).height;
  }
  const list = items(slide, 4);
  const n = Math.max(1, list.length);
  const gap = 72;
  const cw = (CW - gap * (n - 1)) / n;
  const bottom = BOTTOM - (slide.source ? 48 : 0);
  const avail = bottom - y - 60;
  const vr = roleFont(theme, "value");
  const valueSize = Math.min(...list.map((it) => fitText({ text: it.value || "0", font: vr.font, weight: vr.weight, maxSize: n <= 2 ? 184 : n === 3 ? 156 : 128, minSize: 56, width: cw - 8, height: 400, lineHeight: 1, tracking: -0.03, maxLines: 1 }).size));
  const blockH = (s: number) =>
    Math.max(...list.map((it) => valueSize + 34 + (it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(36, 22, s), cw).height + 12 : 0) + (it.text ? hAt(ctx, "small", it.text, sizeFor(28, 18, s), cw).height : 0)));
  const s = solveScale(blockH, avail, 0.55, 1.1);
  const bh = blockH(s);
  const top = y + 60 + Math.max(0, (avail - bh) * 0.45);
  list.forEach((it, i) => {
    const cx = PX + i * (cw + gap);
    if (i > 0 && theme.style.cards !== "plain") line(ctx, cx - gap / 2, top, 0, bh, p.line, 2);
    let iy = top;
    ctx.els.push({ kind: "text", x: cx, y: iy, w: cw, h: valueSize * 1.05, text: it.value ?? "", font: vr.font, weight: vr.weight, size: valueSize, color: i === 0 || theme.mode === "dark" ? p.accent : p.text, lineHeight: 1.0, align: "left", valign: "top", tracking: -0.03, bind: `items.${i}.value`, placeholder: "0" });
    iy += valueSize + 34;
    if (theme.style.cards === "plain") rect(ctx, cx, iy - 18, 48, 4, p.accent);
    if (it.title) iy += textFixed(ctx, "itemTitle", it.title, cx, iy, cw, sizeFor(36, 22, s), p.text, `items.${i}.title`) + 12;
    if (it.text) textFixed(ctx, "small", it.text, cx, iy, cw, sizeFor(28, 18, s), p.muted, `items.${i}.text`);
  });
  sourceLine(ctx);
  footer(ctx);
}

function layoutChart(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  y += 60;
  const side = !!(slide.body || (slide.items && slide.items.length));
  const chartW = side ? 1060 : CW;
  const chartH = BOTTOM - y - (slide.source ? 56 : 0);
  const pie = slide.chart && (slide.chart.type === "pie" || slide.chart.type === "doughnut");
  if (slide.chart) {
    ctx.els.push({
      kind: "chart", x: PX, y, w: pie && !side ? Math.min(chartW, 1500) : chartW, h: chartH, chart: slide.chart, colors: p.chart, text: p.text, muted: p.muted, line: p.line, bg: p.bg,
      font: theme.fonts.body, fontSize: pie ? 28 : 24,
    });
  } else {
    rect(ctx, PX, y, chartW, chartH, p.surface, theme.style.radius);
  }
  if (side) {
    const sx = PX + chartW + 100;
    const sw = SLIDE_W - PX - sx;
    let sy = y + 8;
    if (slide.body) sy += text(ctx, { role: "lead", text: slide.body, x: sx, y: sy, w: sw, h: 320, max: 34, min: 22, color: p.text, bind: "body" }).height + 44;
    const list = items(slide, 3);
    const vr = roleFont(theme, "value");
    list.forEach((it, i) => {
      if (sy > BOTTOM - 100) return;
      line(ctx, sx, sy, sw, 0, p.line, 2);
      sy += 26;
      if (it.value) {
        ctx.els.push({ kind: "text", x: sx, y: sy, w: sw, h: 70, text: it.value, font: vr.font, weight: vr.weight, size: 64, color: p.accent, lineHeight: 1.05, align: "left", valign: "top", tracking: -0.02, bind: `items.${i}.value` });
        sy += 78;
      }
      const label = it.title || it.text || "";
      if (label) sy += textFixed(ctx, "small", label, sx, sy, sw, 27, p.muted, it.title ? `items.${i}.title` : `items.${i}.text`) + 26;
    });
  }
  sourceLine(ctx);
  footer(ctx);
}

function layoutTimeline(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  const y0 = titleBlock(ctx, { w: 1500 }) + 60;
  const list = items(slide, 6);
  const n = Math.max(1, list.length);
  const colW = CW / n;
  const inner = colW - 44;
  const vr = roleFont(theme, "value");
  const labelSize = Math.min(...list.map((it) => fitText({ text: it.label || "—", font: vr.font, weight: vr.weight, maxSize: n <= 4 ? 64 : 52, minSize: 26, width: inner, height: 140, lineHeight: 1.05, tracking: -0.02, maxLines: 2 }).size));
  const labH = Math.max(...list.map((it) => hAt(ctx, "value", it.label || "—", labelSize, inner).height));
  const below = (s: number) => Math.max(...list.map((it) => (it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(34, 21, s), inner).height + 12 : 0) + (it.text ? hAt(ctx, "small", it.text, sizeFor(28, 17, s), inner).height : 0)));
  const fixed = labH + 40 + 52;
  const avail = BOTTOM - y0 - fixed;
  const s = solveScale(below, avail, 0.55, 1.15);
  const used = fixed + below(s);
  const top = settle(y0, BOTTOM - y0, used, 0.4, 140);
  const axisY = top + labH + 40;
  line(ctx, PX, axisY, CW, 0, p.line, 3);
  list.forEach((it, i) => {
    const cx = PX + i * colW;
    const lab = it.label ?? "";
    ctx.els.push({ kind: "text", x: cx, y: top, w: inner, h: labH, text: lab, font: vr.font, weight: vr.weight, size: labelSize, color: p.accent, lineHeight: 1.05, align: "left", valign: "bottom", tracking: -0.02, bind: `items.${i}.label`, placeholder: "Jahr" });
    ctx.els.push({ kind: "ellipse", x: cx - 2, y: axisY - 13, w: 26, h: 26, fill: p.bg, stroke: p.accent, strokeW: 6 });
    let iy = axisY + 52;
    if (it.title) iy += textFixed(ctx, "itemTitle", it.title, cx, iy, inner, sizeFor(34, 21, s), p.text, `items.${i}.title`) + 12;
    if (it.text) textFixed(ctx, "small", it.text, cx, iy, inner, sizeFor(28, 17, s), p.muted, `items.${i}.text`);
  });
  footer(ctx);
}

function layoutProcess(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  if (slide.body) {
    y += 22;
    y += text(ctx, { role: "lead", text: slide.body, x: PX, y, w: 1300, h: 96, max: 32, min: 22, maxLines: 2, color: p.muted, bind: "body" }).height;
  }
  y += 70;
  const list = items(slide, 5);
  const n = Math.max(1, list.length);
  const gap = 56;
  const cw = (CW - gap * (n - 1)) / n;
  const circ = 104;
  const avail = BOTTOM - y - circ - 48;
  const below = (s: number) => Math.max(...list.map((it) => (it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(36, 22, s), cw - 8).height + 14 : 0) + (it.text ? hAt(ctx, "small", it.text, sizeFor(29, 18, s), cw - 8).height : 0)));
  const s = solveScale(below, avail, 0.55, 1.15);
  const used = circ + 48 + below(s);
  const top = settle(y, BOTTOM - y, used, 0.38, 120);
  const vr = roleFont(theme, "value");
  list.forEach((it, i) => {
    const cx = PX + i * (cw + gap);
    if (i < n - 1) {
      line(ctx, cx + circ + 24, top + circ / 2, cw + gap - circ - 48 - 30, 0, p.line, 3);
      ctx.els.push({ kind: "icon", x: cx + cw + gap - 58, y: top + circ / 2 - 16, w: 32, h: 32, name: "arrow-right", color: p.muted, strokeW: 2 });
    }
    const rr = theme.style.radius >= 12 ? circ / 2 : theme.style.radius;
    rect(ctx, cx, top, circ, circ, i === 0 ? p.accent : mix(p.bg, p.accent, theme.mode === "dark" ? 0.22 : 0.13), rr);
    ctx.els.push({ kind: "text", x: cx, y: top + (circ - 48) / 2 - 1, w: circ, h: 50, text: String(i + 1), font: vr.font, weight: vr.weight, size: 44, color: i === 0 ? p.onAccent : p.accent, lineHeight: 1.1, align: "center", valign: "top", tracking: 0 });
    let iy = top + circ + 48;
    if (it.title) iy += textFixed(ctx, "itemTitle", it.title, cx, iy, cw - 8, sizeFor(36, 22, s), p.text, `items.${i}.title`) + 14;
    if (it.text) textFixed(ctx, "small", it.text, cx, iy, cw - 8, sizeFor(29, 18, s), p.muted, `items.${i}.text`);
  });
  footer(ctx);
}

function layoutComparison(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  y += 64;
  const cols = (slide.columns ?? []).slice(0, 3);
  const n = Math.max(1, cols.length);
  const gap = 40;
  const cw = (CW - gap * (n - 1)) / n;
  const plain = theme.style.cards === "plain";
  const pad = plain ? 0 : 52;
  const headH = 104;
  const iw = cw - pad * 2 - 48;
  const avail = BOTTOM - y;
  const listH = (s: number) =>
    Math.max(...cols.map((c) => c.items.slice(0, 6).reduce((a, t) => a + hAt(ctx, "small", t, sizeFor(32, 19, s), iw).height + 24 * s, 0)));
  const s = solveScale((sc) => listH(sc) + headH + pad * 2, avail, 0.55, 1.15);
  const h = Math.min(avail, Math.max(listH(s) + headH + pad * 2, avail * 0.62));
  const top = settle(y, avail, h, 0.35, 60);
  cols.forEach((col, i) => {
    const cx = PX + i * (cw + gap);
    const colAccent = i === 0 ? p.accent : i === 1 ? (slide.background === "accent" ? p.muted : p.accent2) : p.muted;
    cardBox(ctx, cx, top, cw, h);
    rect(ctx, cx + pad, top + pad + (plain ? 24 : 0), 44, 7, colAccent);
    text(ctx, { role: "itemTitle", text: col.heading, x: cx + pad, y: top + pad + 30 + (plain ? 24 : 0), w: cw - pad * 2, h: 60, max: 42, min: 24, maxLines: 1, color: p.text, bind: `columns.${i}.heading`, weight: 700 });
    let iy = top + pad + headH + 18 + (plain ? 24 : 0);
    col.items.slice(0, 6).forEach((t, j) => {
      const fs = sizeFor(32, 19, s);
      const is = fs * 0.95;
      ctx.els.push({ kind: "icon", x: cx + pad, y: iy + (fs * 1.4 - is) / 2, w: is, h: is, name: i === 0 ? "check" : i === 1 ? "minus" : "circle-dot", color: colAccent, strokeW: 2.4 });
      iy += textFixed(ctx, "small", t, cx + pad + 48, iy, iw, fs, p.text, `columns.${i}.items.${j}`) + 24 * s;
    });
  });
  footer(ctx);
}

function layoutTable(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  y += 60;
  const tbl = slide.table ?? { headers: [], rows: [] };
  const ncol = Math.max(1, tbl.headers.length, ...tbl.rows.map((r) => r.length));
  const rows = tbl.rows.slice(0, 8);
  const avail = BOTTOM - y - (slide.source ? 52 : 0);
  const weights = Array.from({ length: ncol }, (_, c) => {
    const lens = [tbl.headers[c] ?? "", ...rows.map((r) => r[c] ?? "")].map((s) => s.length);
    return Math.sqrt(Math.max(6, ...lens));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  const colWidths = weights.map((w) => (w / sum) * CW);
  const cellPad = 24;
  const rowHFor = (fs: number) => Math.max(...rows.map((r) => Math.max(...r.map((cell, c) => hAt(ctx, "small", cell, fs, colWidths[c] - cellPad * 2).height)))) + fs * 1.25;
  const headHFor = (fs: number) => Math.max(...tbl.headers.map((h, c) => hAt(ctx, "itemTitle", h, fs, colWidths[c] - cellPad * 2).height)) + fs * 1.3;
  let fs = 32;
  while (fs > 17 && headHFor(fs) + rowHFor(fs) * rows.length > avail) fs -= 1;
  if (headHFor(fs) + rowHFor(fs) * rows.length > avail) ctx.overflow = true;
  const rowHeight = rowHFor(fs);
  const headerHeight = headHFor(fs);
  const filledHeader = theme.style.cards === "filled";
  ctx.els.push({
    kind: "table", x: PX, y, w: CW, h: headerHeight + rowHeight * rows.length, table: { headers: tbl.headers, rows }, colWidths, rowHeight, headerHeight, fontSize: fs,
    font: theme.fonts.body, headerFont: theme.fonts.body, text: p.text, muted: p.muted,
    headerFill: filledHeader ? p.accent : "transparent", headerText: filledHeader ? p.onAccent : p.text,
    zebra: theme.style.cards === "outline" ? null : p.surface, line: p.line, accent: p.accent,
  });
  sourceLine(ctx);
  footer(ctx);
}

function layoutQuote(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  const q = slide.quote ?? { text: slide.title };
  const hasImg = !!slide.image;
  if (hasImg) image(ctx, PX, PT, 620, BOTTOM - PT, theme.style.radius);
  else decoration(ctx, "cover");
  const x = hasImg ? PX + 620 + 120 : PX + 20;
  const w = SLIDE_W - PX - x - (hasImg ? 0 : 140);
  const r = roleFont(theme, "title");
  const weight = Math.min(theme.fonts.headingWeight, 600);
  const qf = fitText({ text: q.text || "Zitat", font: r.font, weight, maxSize: 68, minSize: 36, width: w, height: 470, lineHeight: 1.22, tracking: -0.015 });
  const attrH = (q.author ? 46 : 0) + (q.role ? 36 : 0);
  const markH = 150;
  const total = markH + qf.height + 64 + 34 + attrH;
  let y = Math.max(PT - 20, (SLIDE_H - total) / 2);
  ctx.els.push({ kind: "text", x: x - 6, y, w: 220, h: 200, text: "“", font: r.font, weight: r.weight, size: 260, color: p.accent, lineHeight: 0.9, align: "left", valign: "top", tracking: 0 });
  y += markH;
  y += text(ctx, { role: "title", text: q.text, x, y, w, h: 470, max: 68, min: 36, color: p.text, bind: "quote.text", weight, lh: 1.22, tracking: -0.015, upper: false, placeholder: "Zitat" }).height + 64;
  rect(ctx, x, y, 56, 5, p.accent);
  y += 34;
  if (q.author) y += textFixed(ctx, "itemTitle", q.author, x, y, w, 34, p.text, "quote.author") + 6;
  if (q.role) textFixed(ctx, "small", q.role, x, y, w, 28, p.muted, "quote.role");
}

function layoutSummary(ctx: Ctx) {
  const { slide, p } = ctx;
  decoration(ctx);
  let y = titleBlock(ctx, { w: 1500 });
  if (slide.body) {
    y += 22;
    y += text(ctx, { role: "lead", text: slide.body, x: PX, y, w: 1300, h: 96, max: 32, min: 22, maxLines: 2, color: p.muted, bind: "body" }).height;
  }
  y += 64;
  const list = items(slide, 6);
  const cols = list.length > 3 ? 2 : 1;
  const rows = Math.ceil(list.length / cols);
  const colGap = 110;
  const cw = (CW - colGap * (cols - 1)) / cols;
  const badge = 60;
  const tw = cw - badge - 36;
  const avail = BOTTOM - y;
  const rowHs = (s: number) => {
    const hs: number[] = [];
    for (let r = 0; r < rows; r++) {
      let m = badge;
      for (let c = 0; c < cols; c++) {
        const it = list[r * cols + c];
        if (!it) continue;
        m = Math.max(m, (it.title ? hAt(ctx, "itemTitle", it.title, sizeFor(38, 22, s), tw).height + 10 : 0) + (it.text ? hAt(ctx, "small", it.text, sizeFor(29, 18, s), tw).height : 0));
      }
      hs.push(m);
    }
    return hs;
  };
  const s = solveScale((sc) => rowHs(sc).reduce((a, b) => a + b, 0) + (rows - 1) * 56 * sc, avail, 0.55, 1.2);
  const hs = rowHs(s);
  const textH = hs.reduce((a, b) => a + b, 0);
  const gap = rows > 1 ? Math.min(56 * s * 1.8, Math.max(56 * s, ((avail - textH) / (rows - 1)) * 0.5)) : 0;
  let ry = settle(y, avail, textH + gap * (rows - 1), 0.3, 90);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const it = list[i];
      if (!it) continue;
      const cx = PX + c * (cw + colGap);
      const ts = sizeFor(38, 22, s);
      const by = ry + Math.max(0, (ts * 1.22 - badge) / 2);
      ctx.els.push({ kind: "ellipse", x: cx, y: by, w: badge, h: badge, fill: mix(p.bg, p.accent, ctx.theme.mode === "dark" ? 0.22 : 0.13) });
      ctx.els.push({ kind: "icon", x: cx + 15, y: by + 15, w: 30, h: 30, name: "check", color: p.accent, strokeW: 2.6 });
      let iy = ry;
      if (it.title) iy += textFixed(ctx, "itemTitle", it.title, cx + badge + 36, iy, tw, ts, p.text, `items.${i}.title`) + 10;
      if (it.text) textFixed(ctx, "small", it.text, cx + badge + 36, iy, tw, sizeFor(29, 18, s), p.muted, `items.${i}.text`);
    }
    ry += hs[r] + gap;
  }
  footer(ctx);
}

function layoutClosing(ctx: Ctx) {
  const { slide, p, theme } = ctx;
  const hasImg = !!slide.image;
  if (hasImg) image(ctx, 1080, 0, SLIDE_W - 1080, SLIDE_H, 0);
  else decoration(ctx, "cover");
  const w = hasImg ? 820 : 1300;
  const r = roleFont(theme, "display");
  const fit = fitText({ text: slide.title || "Vielen Dank", font: r.font, weight: r.weight, maxSize: 136, minSize: 64, width: w, height: 136 * r.lh * 2, lineHeight: r.lh, tracking: r.tracking, maxLines: 2, uppercase: r.upper });
  const subH = slide.subtitle ? hAt(ctx, "lead", slide.subtitle, 38, w).height + 36 : 0;
  let y = (SLIDE_H - fit.height - subH) / 2 - 50;
  if (slide.eyebrow) eyebrow(ctx, slide.eyebrow, PX, y - 62, w);
  y += text(ctx, { role: "display", text: slide.title, x: PX, y, w, h: 136 * r.lh * 2, max: 136, min: 64, maxLines: 2, color: p.text, bind: "title", placeholder: "Vielen Dank" }).height + 36;
  if (slide.subtitle) text(ctx, { role: "lead", text: slide.subtitle, x: PX, y, w, h: 160, max: 38, min: 24, maxLines: 3, color: p.muted, bind: "subtitle" });
  const list = items(slide, 4);
  if (list.length) {
    const ly = BOTTOM - 76;
    const shown = list.slice(0, hasImg ? 2 : 4);
    const cw = (hasImg ? w : CW) / shown.length;
    shown.forEach((it, i) => {
      const cx = PX + i * cw;
      ctx.els.push({ kind: "text", x: cx, y: ly, w: cw - 32, h: 28, text: it.title ?? "", font: theme.fonts.mono ?? "JetBrains Mono", weight: 500, size: 20, color: p.accent, lineHeight: 1.3, align: "left", valign: "top", tracking: 0.06, uppercase: true, bind: `items.${i}.title` });
      textFixed(ctx, "small", it.text ?? "", cx, ly + 36, cw - 32, 25, p.text, `items.${i}.text`);
    });
  } else if (slide.body) {
    text(ctx, { role: "small", text: slide.body, x: PX, y: BOTTOM - 64, w, h: 64, max: 24, min: 17, maxLines: 2, color: p.muted, bind: "body" });
  }
}

const LAYOUT_FNS: Record<Slide["layout"], (ctx: Ctx) => void> = {
  title: layoutTitle,
  agenda: layoutAgenda,
  section: layoutSection,
  bullets: layoutBullets,
  cards: layoutCards,
  "image-text": layoutImageText,
  "image-full": layoutImageFull,
  stats: layoutStats,
  chart: layoutChart,
  timeline: layoutTimeline,
  process: layoutProcess,
  comparison: layoutComparison,
  table: layoutTable,
  quote: layoutQuote,
  summary: layoutSummary,
  closing: layoutClosing,
};

export function renderSlide(slide: Slide, theme: Theme, lc: LayoutContext): RenderedSlide {
  let s = slide;
  if (s.layout === "section" && theme.style.sectionStyle !== "number" && !s.background) {
    s = { ...s, background: theme.style.sectionStyle === "inverse" ? "inverse" : "accent" };
  }
  if ((s.layout === "image-full" || s.layout === "image-text") && !s.image) {
    // keep layout, image placeholder will render
  }
  const p = palette(theme, s);
  const ctx: Ctx = { slide: s, theme, p, els: [], lc, overflow: false };
  const fn = LAYOUT_FNS[s.layout] ?? layoutBullets;
  fn(ctx);
  return { bg: p.bg, els: ctx.els, overflow: ctx.overflow };
}

export function sectionNumbers(slides: Slide[]): Map<string, number> {
  const m = new Map<string, number>();
  let n = 0;
  for (const s of slides) if (s.layout === "section") m.set(s.id, ++n);
  return m;
}

export function isDarkBg(hex: string) {
  return isDark(hex);
}
