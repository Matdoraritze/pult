// Bildbogen für Schilder, Plakate, Geländer und Uhren – einmal gezeichnet, von allen Abschnitten benutzt.
import type { CanvasTexture } from 'three';
import { canvasTexture } from '../canvas';

const W = 1024;
const H = 1280;

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
interface Item {
  w: number;
  h: number;
  draw: Draw;
}

const font = (px: number, weight = 700) => `${weight} ${px}px "Inter Variable", system-ui, sans-serif`;

function fit(g: CanvasRenderingContext2D, text: string, px: number, weight: number, max: number, space = '0px') {
  (g as unknown as { letterSpacing: string }).letterSpacing = space;
  do {
    g.font = font(px, weight);
    px -= 2;
  } while (g.measureText(text).width > max && px > 10);
}

/** Ladenschild: Fläche, feine Linie, Schriftzug. */
const shop =
  (text: string, bg: string, fg: string, style: 'groß' | 'weit' | 'fein' = 'groß'): Draw =>
  (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(255,255,255,0.10)');
    v.addColorStop(1, 'rgba(0,0,0,0.16)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.globalAlpha = 0.55;
    g.lineWidth = 2;
    g.strokeRect(7, 7, w - 14, h - 14);
    g.globalAlpha = 1;
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const t = style === 'groß' ? text : text.toUpperCase();
    fit(g, t, style === 'fein' ? 26 : 38, style === 'fein' ? 500 : 750, w - 60, style === 'groß' ? '0px' : style === 'weit' ? '6px' : '9px');
    g.fillText(t, w / 2, h / 2 + 2);
  };

/** Schräge Warnstreifen. */
const stripes =
  (a: string, b: string): Draw =>
  (g, w, h) => {
    g.fillStyle = b;
    g.fillRect(0, 0, w, h);
    g.fillStyle = a;
    const n = 7;
    const s = w / n;
    for (let i = -1; i <= n; i++) {
      g.beginPath();
      g.moveTo(i * s, h);
      g.lineTo(i * s + s / 2, h);
      g.lineTo(i * s + s / 2 + h * 0.8, 0);
      g.lineTo(i * s + h * 0.8, 0);
      g.fill();
    }
    // Gebrauchsspuren
    g.globalAlpha = 0.1;
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 2 ? '#000' : '#fff';
      g.fillRect((i * 97) % w, (i * 53) % h, 3 + ((i * 31) % 16), 1);
    }
    g.globalAlpha = 1;
  };

const poster =
  (bg: string, fg: string, title: string, sub: string, art: (g: CanvasRenderingContext2D, w: number, h: number) => void): Draw =>
  (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    art(g, w, h);
    g.restore();
    g.fillStyle = fg;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    fit(g, title, 22, 800, w - 20);
    g.fillText(title, 10, h - 26);
    fit(g, sub, 11, 500, w - 20);
    g.fillText(sub, 10, h - 11);
  };

const circle = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};

function clock(g: CanvasRenderingContext2D, w: number) {
  const r = w / 2;
  g.clearRect(0, 0, w, w);
  circle(g, r, r, r - 1, '#fbf8f0');
  g.strokeStyle = '#1d1d1f';
  g.lineCap = 'butt';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const big = i % 5 === 0;
    g.lineWidth = big ? 5 : 1.6;
    g.beginPath();
    g.moveTo(r + Math.sin(a) * (r - 6), r - Math.cos(a) * (r - 6));
    g.lineTo(r + Math.sin(a) * (r - (big ? 20 : 11)), r - Math.cos(a) * (r - (big ? 20 : 11)));
    g.stroke();
  }
  const hand = (a: number, l: number, lw: number, c = '#1d1d1f') => {
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(r - Math.sin(a) * 10, r + Math.cos(a) * 10);
    g.lineTo(r + Math.sin(a) * l, r - Math.cos(a) * l);
    g.stroke();
  };
  hand(((10 + 9 / 60) / 12) * Math.PI * 2, r * 0.52, 7);
  hand((9 / 60) * Math.PI * 2, r * 0.78, 5);
  hand((34 / 60) * Math.PI * 2, r * 0.76, 2, '#d5342b');
  circle(g, r, r, 5, '#d5342b');
}

/** Schmiedeeisernes Geländer (ein Feld, wiederholbar). */
const railing =
  (style: 'jugendstil' | 'staebe'): Draw =>
  (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#26282b';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(0, 6);
    g.lineTo(w, 6);
    g.moveTo(0, h - 8);
    g.lineTo(w, h - 8);
    g.stroke();
    if (style === 'staebe') {
      g.lineWidth = 6;
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        g.moveTo(((i + 0.5) / 8) * w, 4);
        g.lineTo(((i + 0.5) / 8) * w, h - 6);
        g.stroke();
      }
      return;
    }
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, 26);
    g.lineTo(w, 26);
    for (const x of [0, w / 2, w]) {
      g.moveTo(x, 4);
      g.lineTo(x, h - 6);
    }
    g.stroke();
    g.lineWidth = 5;
    for (const cx of [w * 0.25, w * 0.75])
      for (const s of [-1, 1]) {
        g.beginPath();
        for (let q = 0; q <= 26; q++) {
          const a = (q / 26) * Math.PI * 2.4;
          const r = 4 + q * 0.92;
          const x = cx + s * (w * 0.115 - Math.cos(a) * r * 0.75) - s * 2;
          const y = h * 0.44 + Math.sin(a) * r * 1.02;
          if (q) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
        g.beginPath();
        g.moveTo(cx, h - 10);
        g.quadraticCurveTo(cx + s * w * 0.1, h * 0.86, cx + s * w * 0.2, h * 0.66);
        g.stroke();
      }
  };

const plate =
  (bg: string, fg: string, text: string, arrow = 0): Draw =>
  (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textBaseline = 'middle';
    g.textAlign = arrow ? 'left' : 'center';
    fit(g, text, h * 0.62, 700, w - (arrow ? h * 1.5 : 24));
    g.fillText(text, arrow ? h * 1.15 : w / 2, h / 2 + 2);
    if (arrow) {
      g.strokeStyle = fg;
      g.lineWidth = h * 0.1;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const x = h * 0.58;
      const y = h / 2;
      const s = h * 0.24;
      g.beginPath();
      g.moveTo(x - s * arrow, y);
      g.lineTo(x + s * arrow, y);
      g.moveTo(x + s * arrow - s * 0.7 * arrow, y - s * 0.75);
      g.lineTo(x + s * arrow, y);
      g.lineTo(x + s * arrow - s * 0.7 * arrow, y + s * 0.75);
      g.stroke();
    }
  };

const ITEMS = {
  baecker: { w: 512, h: 64, draw: shop('Bäckerei Sommer', '#7a3f22', '#fbe6c4') },
  buch: { w: 512, h: 64, draw: shop('Buchhandlung', '#1f3d36', '#f0e3c0', 'weit') },
  cafe: { w: 512, h: 64, draw: shop('Café Morgenrot', '#b4442f', '#fff3e0') },
  blumen: { w: 512, h: 64, draw: shop('Blumen', '#2f5d3a', '#f6f0da', 'weit') },
  eis: { w: 512, h: 64, draw: shop('Eis & Sorbet', '#f3cfd0', '#8c2f45') },
  rad: { w: 512, h: 64, draw: shop('Radwerk', '#20304a', '#f2c14e', 'weit') },
  apotheke: { w: 512, h: 64, draw: shop('Apotheke', '#f4f1ea', '#b3261e') },
  musik: { w: 512, h: 64, draw: shop('Musikhaus', '#3b2a4a', '#f1d9b0', 'weit') },
  markt: { w: 512, h: 64, draw: shop('Obst & Gemüse', '#4a6b2a', '#fff6dc') },
  mode: { w: 512, h: 64, draw: shop('Atelier Nord', '#1d1d1f', '#f2ede4', 'fein') },
  optik: { w: 512, h: 64, draw: shop('Augenblick', '#0f4c5c', '#e9f3f2', 'fein') },
  papier: { w: 512, h: 64, draw: shop('Papier & Tinte', '#e8dcc4', '#2b3a55') },
  hotel: { w: 512, h: 64, draw: shop('Hotel Linde', '#5b1f2a', '#f1d59a', 'weit') },
  kino: { w: 512, h: 64, draw: shop('Lichtspiele', '#a3231d', '#ffe9b0', 'weit') },
  p1: {
    w: 128,
    h: 184,
    draw: poster('#f0b429', '#2a1c06', 'Sommer', 'Konzerte am Fluss', (g, w, h) => {
      circle(g, w * 0.62, h * 0.36, 42, '#e2582a');
      g.fillStyle = '#1f4e79';
      for (let i = 0; i < 5; i++) g.fillRect(0, h * 0.52 + i * 11, w, 5);
    }),
  },
  p2: {
    w: 128,
    h: 184,
    draw: poster('#123a4a', '#eaf6f4', 'Museum', 'Neue Ausstellung', (g, w, h) => {
      g.fillStyle = '#e9c46a';
      g.fillRect(18, 22, 40, 90);
      circle(g, w * 0.66, h * 0.3, 27, '#e76f51');
      g.fillStyle = '#2a9d8f';
      g.beginPath();
      g.moveTo(40, h * 0.66);
      g.lineTo(112, h * 0.66);
      g.lineTo(76, h * 0.36);
      g.fill();
    }),
  },
  p3: {
    w: 128,
    h: 184,
    draw: poster('#e9ebee', '#1d1d1f', 'Lesen', 'Stadtbibliothek', (g, _w, h) => {
      const c = ['#d1495b', '#edae49', '#00798c', '#30638e', '#003d5b'];
      for (let i = 0; i < 5; i++) {
        g.fillStyle = c[i];
        g.fillRect(16 + i * 20, h * 0.62 - 60 - ((i * 37) % 40), 17, 60 + ((i * 37) % 40));
      }
    }),
  },
  p4: {
    w: 128,
    h: 184,
    draw: poster('#c8553d', '#fff1e0', 'Stadtlauf', '10 km durch die Stadt', (g, w, h) => {
      g.strokeStyle = '#f6d8b0';
      g.lineWidth = 7;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(w * 0.1, h * 0.72, 26 + i * 19, -1.45, 0);
        g.stroke();
      }
    }),
  },
  p5: {
    w: 128,
    h: 184,
    draw: poster('#dfe7d8', '#24401f', 'Markt', 'Jeden Samstag', (g, w, h) => {
      circle(g, w * 0.34, h * 0.36, 25, '#d6452b');
      circle(g, w * 0.62, h * 0.3, 21, '#f0b429');
      circle(g, w * 0.6, h * 0.5, 24, '#6a9a3a');
    }),
  },
  p6: {
    w: 128,
    h: 184,
    draw: poster('#231942', '#f7e9ff', 'Nachttheater', 'Premiere', (g, w, h) => {
      circle(g, w * 0.6, h * 0.34, 34, '#f4d58d');
      circle(g, w * 0.74, h * 0.29, 30, '#231942');
    }),
  },
  uhr: { w: 160, h: 160, draw: clock },
  gitter: { w: 256, h: 128, draw: railing('jugendstil') },
  staebe: { w: 256, h: 128, draw: railing('staebe') },
  tafel: {
    w: 96,
    h: 128,
    draw: (g, w, h) => {
      g.fillStyle = '#5b3d26';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#23302b';
      g.fillRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#f4f1e6';
      g.textAlign = 'center';
      g.font = font(17, 700);
      g.fillText('Heute', w / 2, 32);
      g.font = font(12, 500);
      ['Kaffee', 'Kuchen', 'Limonade'].forEach((t, i) => g.fillText(t, w / 2, 58 + i * 21));
    },
  },
  gleis1: { w: 256, h: 48, draw: plate('#173a63', '#ffffff', 'Gleis 1', -1) },
  gleis2: { w: 256, h: 48, draw: plate('#173a63', '#ffffff', 'Gleis 2', 1) },
  ausgang: { w: 256, h: 48, draw: plate('#173a63', '#ffd84d', 'Ausgang', 1) },
  flucht: { w: 128, h: 48, draw: plate('#0b7a45', '#f3fff8', 'Ausgang', 1) },
  linie: { w: 256, h: 48, draw: plate('#16181b', '#ffb52e', '3  Stadtpark') },
  st0: { w: 384, h: 56, draw: plate('#173a63', '#ffffff', 'Wortstadt Hbf') },
  tunnel: { w: 256, h: 48, draw: plate('#2c241a', '#f3d79a', 'Schlossberg · 1908') },
  st1: { w: 384, h: 56, draw: plate('#173a63', '#ffffff', 'Am Stadtpark') },
  st2: { w: 384, h: 56, draw: plate('#173a63', '#ffffff', 'Rathausplatz') },
  st3: { w: 384, h: 56, draw: plate('#173a63', '#ffffff', 'Alte Brücke') },
  // Züge und Hindernisse
  ziel1: { w: 256, h: 48, draw: plate('#141618', '#ffb52e', '3  Altstadt') },
  ziel2: { w: 256, h: 48, draw: plate('#141618', '#ffb52e', '7  Hafen') },
  ziel3: { w: 256, h: 48, draw: plate('#141618', '#ffb52e', '12  Bibliothek') },
  schranke: { w: 256, h: 40, draw: stripes('#c8281e', '#fbf7ef') },
  warn: { w: 256, h: 44, draw: stripes('#1d1c1a', '#f7bd27') },
  baustelle: {
    w: 256,
    h: 104,
    draw: (g, w, h) => {
      g.fillStyle = '#fff3e2';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#c8401d';
      g.fillRect(0, 0, w, 12);
      g.fillRect(0, h - 12, w, 12);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fit(g, 'Baustelle', 50, 800, w - 26);
      g.fillText('Baustelle', w / 2, h / 2 + 3);
    },
  },
  drunter: {
    w: 128,
    h: 118,
    draw: (g, w, h) => {
      g.fillStyle = '#1c62b0';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 5;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(w / 2 - 13, 22);
      g.lineTo(w / 2 + 13, 22);
      g.lineTo(w / 2 + 13, 56);
      g.lineTo(w / 2 + 34, 56);
      g.lineTo(w / 2, 96);
      g.lineTo(w / 2 - 34, 56);
      g.lineTo(w / 2 - 13, 56);
      g.fill();
    },
  },
  mal2: {
    w: 96,
    h: 96,
    draw: (g, w, h) => {
      g.clearRect(0, 0, w, h);
      circle(g, w / 2, h / 2, 46, '#f3d79a');
      circle(g, w / 2, h / 2, 40, '#7c1f1a');
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = font(46, 850);
      g.fillText('×2', w / 2, h / 2 + 3);
    },
  },
  nummer: {
    w: 72,
    h: 72,
    draw: (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#f7dfa4';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = font(38, 800);
      g.fillText('108', w / 2, h / 2);
    },
  },
} satisfies Record<string, Item>;

export type SignName = keyof typeof ITEMS;

interface Rect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  aspect: number;
}
const rects = new Map<SignName, Rect & { x: number; y: number }>();

// einfache Regalpackung, einmal beim Laden
{
  const names = (Object.keys(ITEMS) as SignName[]).sort((a, b) => ITEMS[b].h - ITEMS[a].h || ITEMS[b].w - ITEMS[a].w);
  let x = 0;
  let y = 0;
  let row = 0;
  for (const n of names) {
    const { w, h } = ITEMS[n];
    if (x + w > W) {
      x = 0;
      y += row + 4;
      row = 0;
    }
    if (y + h > H) throw new Error(`Bildbogen voll: ${n}`);
    const e = 0.75;
    rects.set(n, { x, y, u0: (x + e) / W, v0: (y + e) / H, u1: (x + w - e) / W, v1: (y + h - e) / H, aspect: w / h });
    x += w + (w === 512 || w === 256 ? 0 : 4);
    row = Math.max(row, h);
  }
}

export const signRect = (n: SignName): Rect => rects.get(n)!;

export function signTexture(): CanvasTexture {
  return canvasTexture(W, H, (g) => {
    for (const n of Object.keys(ITEMS) as SignName[]) {
      const r = rects.get(n)!;
      const it = ITEMS[n];
      g.save();
      g.translate(r.x, r.y);
      g.beginPath();
      g.rect(0, 0, it.w, it.h);
      g.clip();
      it.draw(g, it.w, it.h);
      g.restore();
    }
  });
}
