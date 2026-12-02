"use client";

// Native, editable PowerPoint export. Uses the same layout engine as the web
// renderer, so positions and font sizes match the design exactly.
import type { ChartEl, El, ImageEl, TableEl, TextEl } from "../slides/elements";
import type { Slide, Theme } from "../slides/types";
import { SLIDE_W } from "../slides/types";
import { renderSlide, sectionNumbers } from "../slides/layout";
import { bare } from "../slides/color";
import { iconSvg } from "../slides/icons";
import { imageSrc } from "../slides/image-url";
import { scaleY } from "../slides/chart";

const IN = 13.333 / SLIDE_W; // inches per px
const PT = 0.5; // points per px (1920px = 960pt)

const inch = (px: number) => Math.round(px * IN * 10000) / 10000;

function colorAndAlpha(c: string): { color: string; transparency?: number } {
  // supports #RRGGBB and #RRGGBBAA
  const h = c.replace("#", "");
  if (h.length === 8) {
    const a = parseInt(h.slice(6, 8), 16) / 255;
    return { color: h.slice(0, 6).toUpperCase(), transparency: Math.round((1 - a) * 100) };
  }
  return { color: bare(c) };
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/** Crop (cover + focal point), round corners and bake overlays into a bitmap. */
async function prepareImage(el: ImageEl): Promise<string | null> {
  if (!el.image?.url) return null;
  try {
    const img = await loadImage(imageSrc(el.image.url));
    const scale = Math.min(2, Math.max(1, 1600 / el.w));
    const W = Math.round(el.w * scale);
    const H = Math.round(el.h * scale);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    const r = (el.radius ?? 0) * scale;
    if (r > 0) {
      ctx.beginPath();
      ctx.roundRect(0, 0, W, H, r);
      ctx.clip();
    }
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    const fx = el.image.focalX ?? 0.5;
    const fy = el.image.focalY ?? 0.5;
    ctx.drawImage(img, (W - dw) * fx, (H - dh) * fy, dw, dh);
    if (el.overlay) {
      const o = el.overlay;
      const rgb = o.color.replace("#", "");
      const rr = parseInt(rgb.slice(0, 2), 16);
      const gg = parseInt(rgb.slice(2, 4), 16);
      const bb = parseInt(rgb.slice(4, 6), 16);
      const rgba = (a: number) => `rgba(${rr},${gg},${bb},${a})`;
      let g: CanvasGradient | string;
      if (o.gradient === "bottom") {
        g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0.25, rgba(0));
        g.addColorStop(0.55, rgba(o.opacity * 0.55));
        g.addColorStop(1, rgba(o.opacity));
      } else if (o.gradient === "left") {
        g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, rgba(o.opacity));
        g.addColorStop(0.4, rgba(o.opacity * 0.75));
        g.addColorStop(0.85, rgba(o.opacity * 0.1));
        g.addColorStop(1, rgba(o.opacity * 0.1));
      } else g = rgba(o.opacity);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    return r > 0 ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
  } catch {
    return null;
  }
}

const iconCache = new Map<string, string>();
async function iconPng(name: string, color: string, strokeW: number, px: number): Promise<string> {
  const key = `${name}|${color}|${strokeW}|${px}`;
  if (iconCache.has(key)) return iconCache.get(key)!;
  const size = Math.max(64, Math.round(px * 3));
  const svg = iconSvg(name, color, strokeW, size);
  const img = await loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  c.getContext("2d")!.drawImage(img, 0, 0, size, size);
  const url = c.toDataURL("image/png");
  iconCache.set(key, url);
  return url;
}

type PptxNs = typeof import("pptxgenjs").default;
type Pres = InstanceType<PptxNs>;
type PSlide = ReturnType<Pres["addSlide"]>;

function addText(s: PSlide, el: TextEl) {
  if (!el.text) return;
  const text = el.uppercase ? el.text.toLocaleUpperCase("de-DE") : el.text;
  const c = colorAndAlpha(el.color);
  const transparency = el.opacity !== undefined ? Math.round((1 - el.opacity) * 100) : c.transparency;
  s.addText(text, {
    x: inch(el.x),
    y: inch(el.y),
    w: inch(el.w * 1.015),
    h: inch(Math.max(el.h, el.size * el.lineHeight)),
    fontFace: el.font,
    fontSize: Math.round(el.size * PT * 10) / 10,
    bold: el.weight >= 600,
    italic: !!el.italic,
    color: c.color,
    transparency,
    align: el.align,
    valign: el.valign,
    margin: [0, 0, 0, 0],
    lineSpacing: Math.round(el.size * el.lineHeight * PT * 10) / 10,
    charSpacing: el.tracking ? Math.round(el.tracking * el.size * PT * 100) / 100 : undefined,
    fit: "none",
    wrap: true,
    paraSpaceAfter: 0,
    paraSpaceBefore: 0,
  });
}

function addChart(pres: Pres, s: PSlide, el: ChartEl) {
  const ch = el.chart;
  const pie = ch.type === "pie" || ch.type === "doughnut";
  const series = (pie ? ch.series.slice(0, 1) : ch.series).map((se) => ({ name: se.name, labels: ch.categories, values: ch.categories.map((_, i) => se.values[i] ?? 0) }));
  const type = ch.type === "line" ? pres.ChartType.line : ch.type === "pie" ? pres.ChartType.pie : ch.type === "doughnut" ? pres.ChartType.doughnut : pres.ChartType.bar;
  const fs = Math.round(el.fontSize * PT);
  const colors = el.colors.map(bare);
  const multi = series.length > 1;
  const axis = pie ? null : scaleY(ch.series.flatMap((x) => x.values), ch.type !== "line");
  const fmt = ch.unit === "%" ? '#,##0.#" %"' : ch.unit ? `#,##0.#" ${ch.unit.replace(/"/g, "")}"` : "#,##0.#";
  s.addChart(type, series, {
    x: inch(el.x),
    y: inch(el.y),
    w: inch(el.w),
    h: inch(el.h),
    chartColors: pie ? colors : colors.slice(0, Math.max(1, series.length)),
    barDir: ch.type === "bar" ? "bar" : "col",
    barGapWidthPct: 70,
    holeSize: 58,
    showLegend: pie || multi,
    legendPos: pie ? "r" : "t",
    legendFontSize: fs,
    legendColor: bare(el.text),
    legendFontFace: el.font,
    showValue: !multi || pie,
    showPercent: false,
    dataLabelFontSize: fs - 1,
    dataLabelColor: pie ? "FFFFFF" : bare(el.text),
    dataLabelFontFace: el.font,
    dataLabelFormatCode: fmt,
    dataLabelPosition: pie ? "bestFit" : ch.type === "line" ? "t" : "outEnd",
    catAxisLabelColor: bare(el.text),
    catAxisLabelFontSize: fs,
    catAxisLabelFontFace: el.font,
    valAxisLabelColor: bare(el.muted),
    valAxisLabelFontSize: fs - 1,
    valAxisLabelFontFace: el.font,
    valAxisLabelFormatCode: "#,##0.#",
    valGridLine: { color: bare(el.line), size: 1, style: "dash" },
    catGridLine: { style: "none" },
    valAxisLineShow: false,
    valAxisMinVal: axis ? axis.bottom : undefined,
    valAxisMaxVal: axis ? axis.top : undefined,
    catAxisLineShow: true,
    lineSize: 3,
    lineDataSymbol: "circle",
    lineDataSymbolSize: 8,
    plotArea: { fill: { color: bare(el.bg) } },
  });
}

type Border = { type: "none" | "solid"; pt?: number; color?: string };
const borders = (bottom: Border): [Border, Border, Border, Border] => [{ type: "none" }, { type: "none" }, bottom, { type: "none" }];

function addTable(s: PSlide, el: TableEl) {
  const fs = Math.round(el.fontSize * PT * 10) / 10;
  const filled = el.headerFill !== "transparent";
  const header = el.table.headers.map((h) => ({
    text: h,
    options: {
      bold: true,
      color: bare(el.headerText),
      fill: filled ? { color: bare(el.headerFill) } : undefined,
      border: borders(filled ? { type: "none" } : { type: "solid", pt: 1.5, color: bare(el.accent) }),
    },
  }));
  const rows = el.table.rows.map((r, ri) =>
    el.colWidths.map((_, ci) => ({
      text: r[ci] ?? "",
      options: {
        bold: ci === 0,
        color: bare(el.text),
        fill: el.zebra && ri % 2 === 1 ? { color: bare(el.zebra) } : undefined,
        border: borders({ type: "solid", pt: 0.75, color: bare(el.line) }),
      },
    })),
  );
  s.addTable([header, ...rows], {
    x: inch(el.x),
    y: inch(el.y),
    w: inch(el.w),
    colW: el.colWidths.map(inch),
    rowH: [inch(el.headerHeight), ...rows.map(() => inch(el.rowHeight))],
    fontFace: el.font,
    fontSize: fs,
    margin: [0, inch(24), 0, inch(24)], // inches (pptxgenjs >= 3.8)
    valign: "middle",
  });
}

export async function exportPptx(deck: { title: string; slides: Slide[]; theme: Theme }, onProgress?: (done: number, total: number) => void) {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pres = new PptxGenJS();
  pres.defineLayout({ name: "PULT_16x9", width: 13.333, height: 7.5 });
  pres.layout = "PULT_16x9";
  pres.title = deck.title;
  pres.company = "Erstellt mit Pult";
  pres.theme = { headFontFace: deck.theme.fonts.heading, bodyFontFace: deck.theme.fonts.body };
  const secs = sectionNumbers(deck.slides);
  for (let i = 0; i < deck.slides.length; i++) {
    const slide = deck.slides[i];
    const r = renderSlide(slide, deck.theme, { index: i, total: deck.slides.length, deckTitle: deck.title, sectionNumber: secs.get(slide.id) });
    const s = pres.addSlide();
    s.background = { color: bare(r.bg) };
    for (const el of r.els as El[]) {
      switch (el.kind) {
        case "rect": {
          const radius = el.radius ?? 0;
          const fill = el.fill ? colorAndAlpha(el.fill) : null;
          s.addShape(radius > 0 ? pres.ShapeType.roundRect : pres.ShapeType.rect, {
            x: inch(el.x),
            y: inch(el.y),
            w: inch(el.w),
            h: inch(el.h),
            fill: fill ? { color: fill.color, transparency: el.opacity !== undefined ? Math.round((1 - el.opacity) * 100) : fill.transparency } : { type: "none" },
            line: el.stroke ? { color: bare(el.stroke), width: (el.strokeW ?? 2) * PT } : { type: "none" },
            rectRadius: radius > 0 ? Math.min(1, radius / (Math.min(el.w, el.h) / 2)) : undefined,
          });
          break;
        }
        case "ellipse": {
          const fill = el.fill ? colorAndAlpha(el.fill) : null;
          s.addShape(pres.ShapeType.ellipse, {
            x: inch(el.x),
            y: inch(el.y),
            w: inch(el.w),
            h: inch(el.h),
            fill: fill ? { color: fill.color, transparency: el.opacity !== undefined ? Math.round((1 - el.opacity) * 100) : fill.transparency } : { type: "none" },
            line: el.stroke ? { color: bare(el.stroke), width: (el.strokeW ?? 2) * PT } : { type: "none" },
          });
          break;
        }
        case "line": {
          // thin rectangles render more predictably than line shapes
          const horizontal = el.h === 0;
          s.addShape(pres.ShapeType.rect, {
            x: inch(horizontal ? el.x : el.x - el.strokeW / 2),
            y: inch(horizontal ? el.y - el.strokeW / 2 : el.y),
            w: inch(horizontal ? el.w : el.strokeW),
            h: inch(horizontal ? el.strokeW : el.h),
            fill: { color: bare(el.stroke), transparency: el.opacity !== undefined ? Math.round((1 - el.opacity) * 100) : undefined },
            line: { type: "none" },
          });
          break;
        }
        case "text":
          addText(s, el);
          break;
        case "image": {
          const data = await prepareImage(el);
          if (data) {
            s.addImage({ data, x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h), altText: el.image?.alt ?? "" });
          } else {
            s.addShape(pres.ShapeType.rect, { x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h), fill: { color: bare(el.placeholderFill) }, line: { type: "none" } });
          }
          break;
        }
        case "icon": {
          try {
            const data = await iconPng(el.name, el.color, el.strokeW, el.w);
            s.addImage({ data, x: inch(el.x), y: inch(el.y), w: inch(el.w), h: inch(el.h) });
          } catch {
            /* skip icon */
          }
          break;
        }
        case "chart":
          addChart(pres, s, el);
          break;
        case "table":
          addTable(s, el);
          break;
      }
    }
    const credit = slide.image?.credit ? `\n\nBild: ${slide.image.credit}${slide.image.creditUrl ? ` (${slide.image.creditUrl})` : ""}` : "";
    if (slide.notes || credit) s.addNotes((slide.notes ?? "") + credit);
    onProgress?.(i + 1, deck.slides.length);
  }
  const fileName = `${(deck.title || "Präsentation").replace(/[\\/:*?"<>|]+/g, "").slice(0, 80).trim() || "Praesentation"}.pptx`;
  await pres.writeFile({ fileName, compression: true });
}
