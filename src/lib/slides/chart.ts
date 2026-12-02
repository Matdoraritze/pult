// Chart geometry -> simple primitives rendered as SVG on the web.
// (The PowerPoint export uses native, editable charts instead.)
import type { ChartEl } from "./elements";
import { measure } from "./text";

export type Prim =
  | { t: "rect"; x: number; y: number; w: number; h: number; fill: string; r?: number; opacity?: number }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; sw: number; dash?: string; opacity?: number }
  | { t: "path"; d: string; fill?: string; stroke?: string; sw?: number; opacity?: number }
  | { t: "circle"; cx: number; cy: number; r: number; fill: string; stroke?: string; sw?: number }
  | { t: "text"; x: number; y: number; text: string; size: number; fill: string; anchor?: "start" | "middle" | "end"; weight?: number; baseline?: "auto" | "middle" | "hanging" };

const nf = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
export function fmt(v: number, unit?: string) {
  const s = nf.format(v);
  if (!unit) return s;
  if (unit === "%") return s + " %";
  if (unit.length <= 3 && /^[€$£]/.test(unit)) return s + " " + unit;
  return s + " " + unit;
}

function niceStep(range: number, ticks: number) {
  const raw = range / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * mag;
}

export function scaleY(values: number[], zero = true) {
  const vmax = Math.max(...values);
  const vmin = Math.min(...values);
  let max = Math.max(0, vmax);
  let min = Math.min(0, vmin);
  if (!zero && vmin > 0 && vmin > (vmax - vmin) * 1.2) {
    // line charts: focus on the data range instead of forcing a zero baseline
    const pad = (vmax - vmin) * 0.25 || vmax * 0.1;
    min = vmin - pad;
    max = vmax + pad * 0.4;
  }
  const step = niceStep(max - min || 1, 4);
  const top = Math.ceil(max / step) * step || step;
  const bottom = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = bottom; v <= top + step * 0.001; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { top, bottom, ticks };
}

function truncate(s: string, maxW: number, font: string, size: number) {
  if (measure(s, font, 400, size) <= maxW) return s;
  let t = s;
  while (t.length > 1 && measure(t + "…", font, 400, size) > maxW) t = t.slice(0, -1);
  return t + "…";
}

export function chartPrims(el: ChartEl): Prim[] {
  const { chart, w, h, colors, text, muted, line, font } = el;
  const fs = el.fontSize;
  const out: Prim[] = [];
  const series = chart.series.filter((s) => s.values.length).slice(0, 4);
  const cats = chart.categories.slice(0, 12);
  if (!series.length || !cats.length) return out;
  const multi = series.length > 1;
  let top = 0;
  if (multi && chart.type !== "pie" && chart.type !== "doughnut") {
    // legend
    let lx = 0;
    series.forEach((s, i) => {
      out.push({ t: "rect", x: lx, y: 4, w: 18, h: 18, fill: colors[i % colors.length], r: 4 });
      out.push({ t: "text", x: lx + 28, y: 13, text: s.name, size: fs, fill: muted, baseline: "middle" });
      lx += 28 + measure(s.name, font, 400, fs) + 40;
    });
    top = 56;
  }

  if (chart.type === "pie" || chart.type === "doughnut") {
    const vals = series[0].values.slice(0, cats.length).map((v) => Math.max(0, v));
    const sum = vals.reduce((a, b) => a + b, 0) || 1;
    const r = Math.min(h / 2 - 8, w * 0.28);
    const cx = r + 8;
    const cy = h / 2;
    let a0 = -Math.PI / 2;
    vals.forEach((v, i) => {
      const a1 = a0 + (v / sum) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const x0 = cx + r * Math.cos(a0);
      const y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1 - 0.0001);
      const y1 = cy + r * Math.sin(a1 - 0.0001);
      if (chart.type === "doughnut") {
        const ri = r * 0.58;
        const xi0 = cx + ri * Math.cos(a1 - 0.0001);
        const yi0 = cy + ri * Math.sin(a1 - 0.0001);
        const xi1 = cx + ri * Math.cos(a0);
        const yi1 = cy + ri * Math.sin(a0);
        out.push({ t: "path", d: `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} L${xi0},${yi0} A${ri},${ri} 0 ${large} 0 ${xi1},${yi1} Z`, fill: colors[i % colors.length], stroke: el.bg, sw: 4 });
      } else {
        out.push({ t: "path", d: `M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} Z`, fill: colors[i % colors.length], stroke: el.bg, sw: 4 });
      }
      a0 = a1;
    });
    // legend right
    const lx = cx + r + 80;
    const rowH = Math.min(78, (h - 20) / vals.length);
    const ly0 = cy - (rowH * vals.length) / 2;
    vals.forEach((v, i) => {
      const y = ly0 + i * rowH + rowH / 2;
      out.push({ t: "rect", x: lx, y: y - 11, w: 22, h: 22, fill: colors[i % colors.length], r: 5 });
      out.push({ t: "text", x: lx + 40, y, text: truncate(cats[i] ?? "", w - lx - 240, font, fs + 2), size: fs + 2, fill: text, baseline: "middle" });
      const label = chart.unit === "%" ? fmt(v, "%") : chart.unit ? fmt(v, chart.unit) : `${Math.round((v / sum) * 100)} %`;
      out.push({ t: "text", x: w, y, text: label, size: fs + 2, fill: text, anchor: "end", baseline: "middle", weight: 600 });
    });
    return out;
  }

  const all = series.flatMap((s) => s.values);
  const sc = scaleY(all, chart.type !== "line");
  const span = sc.top - sc.bottom || 1;

  if (chart.type === "bar") {
    const labelW = Math.min(w * 0.3, Math.max(...cats.map((c) => measure(c, font, 400, fs))) + 24);
    const plotX = labelW;
    const valueW = 120;
    const plotW = w - plotX - valueW;
    const n = cats.length;
    const band = (h - top) / n;
    const barH = Math.min(56, (band * 0.66) / series.length);
    const x0 = plotX + ((0 - sc.bottom) / span) * plotW;
    cats.forEach((c, i) => {
      const yb = top + i * band + (band - barH * series.length) / 2;
      out.push({ t: "text", x: plotX - 20, y: top + i * band + band / 2, text: truncate(c, labelW - 24, font, fs), size: fs, fill: text, anchor: "end", baseline: "middle" });
      series.forEach((s, k) => {
        const v = s.values[i] ?? 0;
        const xv = plotX + ((v - sc.bottom) / span) * plotW;
        const x = Math.min(x0, xv);
        out.push({ t: "rect", x, y: yb + k * barH, w: Math.max(2, Math.abs(xv - x0)), h: barH - 6, fill: colors[k % colors.length], r: 4 });
        if (!multi || series.length <= 2)
          out.push({ t: "text", x: Math.max(xv, x0) + 14, y: yb + k * barH + (barH - 6) / 2, text: fmt(v, chart.unit), size: fs, fill: muted, baseline: "middle", weight: 600 });
      });
    });
    out.push({ t: "line", x1: x0, y1: top, x2: x0, y2: h, stroke: line, sw: 2 });
    return out;
  }

  // column + line share a vertical value axis
  const axisW = Math.max(...sc.ticks.map((t) => measure(fmt(t), font, 400, fs - 2))) + 20;
  const plotX = axisW;
  const plotW = w - plotX;
  const labelH = 48;
  const plotY = top + 16;
  const plotH = h - plotY - labelH;
  const yOf = (v: number) => plotY + plotH - ((v - sc.bottom) / span) * plotH;
  sc.ticks.forEach((t) => {
    const y = yOf(t);
    out.push({ t: "line", x1: plotX, y1: y, x2: w, y2: y, stroke: line, sw: t === 0 ? 2 : 1.5, dash: t === 0 ? undefined : "4 6" });
    out.push({ t: "text", x: plotX - 16, y, text: fmt(t), size: fs - 2, fill: muted, anchor: "end", baseline: "middle" });
  });
  const n = cats.length;
  const band = plotW / n;
  const maxLabelW = band - 8;
  const labelSize = Math.max(14, Math.min(fs, ...cats.map((c) => (measure(c, font, 400, fs) > maxLabelW ? Math.floor((fs * maxLabelW) / measure(c, font, 400, fs)) : fs))));
  cats.forEach((c, i) => {
    out.push({ t: "text", x: plotX + band * i + band / 2, y: plotY + plotH + 30, text: truncate(c, band - 6, font, labelSize), size: labelSize, fill: text, anchor: "middle", baseline: "middle" });
  });
  if (chart.type === "column") {
    const groupW = Math.min(band * 0.68, 46 * series.length + 80);
    const bw = groupW / series.length;
    cats.forEach((_, i) => {
      series.forEach((s, k) => {
        const v = s.values[i] ?? 0;
        const x = plotX + band * i + (band - groupW) / 2 + k * bw;
        const y1 = yOf(Math.max(v, 0));
        const y0 = yOf(Math.min(v, 0));
        out.push({ t: "rect", x: x + 3, y: y1, w: bw - 6, h: Math.max(2, y0 - y1), fill: colors[k % colors.length], r: Math.min(6, (bw - 6) / 4) });
        if (!multi) out.push({ t: "text", x: x + bw / 2, y: y1 - 18, text: fmt(v, chart.unit), size: fs - 1, fill: text, anchor: "middle", baseline: "middle", weight: 600 });
      });
    });
  } else {
    series.forEach((s, k) => {
      const pts = cats.map((_, i) => [plotX + band * i + band / 2, yOf(s.values[i] ?? 0)] as const);
      const col = colors[k % colors.length];
      if (!multi) {
        const base = yOf(sc.bottom);
        const area = `M${pts[0][0]},${base} ` + pts.map((p) => `L${p[0]},${p[1]}`).join(" ") + ` L${pts[pts.length - 1][0]},${base} Z`;
        out.push({ t: "path", d: area, fill: col, opacity: 0.1 });
      }
      out.push({ t: "path", d: "M" + pts.map((p) => `${p[0]},${p[1]}`).join(" L"), stroke: col, sw: 5, fill: "none" });
      pts.forEach((p, i) => {
        out.push({ t: "circle", cx: p[0], cy: p[1], r: 8, fill: el.bg, stroke: col, sw: 4 });
        if (!multi && (n <= 8 || i === n - 1 || i === 0)) out.push({ t: "text", x: p[0], y: p[1] - 30, text: fmt(s.values[i] ?? 0, chart.unit), size: fs - 2, fill: text, anchor: "middle", baseline: "middle", weight: 600 });
      });
    });
  }
  return out;
}
