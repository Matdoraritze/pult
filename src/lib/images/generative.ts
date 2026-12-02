// Locally generated abstract graphics (no AI service, no cost). Used when the
// user chooses "Grafiken" instead of photos, or when no fitting photo exists.
import type { ImageRef, Theme } from "../slides/types";
import { mix } from "../slides/color";

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function hash(str: string) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function generativeImage(seedText: string, theme: Theme): ImageRef {
  const r = rng(hash(seedText));
  const { accent, accent2, bg, text } = theme.colors;
  const base = theme.mode === "dark" ? mix(bg, accent, 0.18) : mix(bg, accent, 0.1);
  const W = 1600;
  const H = 1000;
  const shapes: string[] = [];
  const variant = Math.floor(r() * 3);
  if (variant === 0) {
    for (let i = 0; i < 7; i++) {
      const cx = r() * W;
      const cy = r() * H;
      const rad = 120 + r() * 420;
      const col = [accent, accent2, mix(accent, bg, 0.5), mix(accent2, bg, 0.4)][i % 4];
      shapes.push(`<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${rad.toFixed(0)}" fill="${col}" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`);
    }
  } else if (variant === 1) {
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * H + r() * 60;
      const amp = 40 + r() * 120;
      const col = i % 2 ? accent : accent2;
      shapes.push(
        `<path d="M0 ${y.toFixed(0)} C ${W * 0.3} ${(y - amp).toFixed(0)}, ${W * 0.6} ${(y + amp).toFixed(0)}, ${W} ${(y - amp / 2).toFixed(0)} L ${W} ${H} L 0 ${H} Z" fill="${col}" opacity="${(0.08 + r() * 0.14).toFixed(2)}"/>`,
      );
    }
  } else {
    const n = 8;
    const s = W / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < Math.ceil(H / s); j++) {
        const v = r();
        const col = v < 0.3 ? accent : v < 0.5 ? accent2 : v < 0.75 ? mix(accent, bg, 0.65) : base;
        const kind = r();
        const x = i * s;
        const y = j * s;
        if (kind < 0.4) shapes.push(`<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.42}" fill="${col}"/>`);
        else if (kind < 0.7) shapes.push(`<path d="M${x} ${y} h${s} v${s} Z" fill="${col}"/>`);
        else shapes.push(`<rect x="${x + s * 0.1}" y="${y + s * 0.1}" width="${s * 0.8}" height="${s * 0.8}" rx="${s * 0.2}" fill="${col}"/>`);
      }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${base}"/>${shapes.join("")}<rect width="${W}" height="${H}" fill="${text}" opacity="0.02"/></svg>`;
  return {
    url: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
    provider: "ai",
    alt: "Abstrakte Grafik",
    credit: "Grafik: lokal erzeugt",
    width: W,
    height: H,
    query: seedText.slice(0, 200),
  };
}
