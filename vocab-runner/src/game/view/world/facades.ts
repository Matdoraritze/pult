// Häuser der Stadt: Altbau mit Stuck, Backstein-Speicher, moderner Wohnbau, Café-Pavillon.
// Alles wird in „Fassadenkoordinaten“ gebaut: x nach rechts, y nach oben, z zur Straße (0 = Wandfläche).
// Die einfache Fassung (k.far) zeigt dasselbe Haus mit weniger Kanten. Die Fassaden stehen der Kamera fast mit der
// Schmalseite gegenüber: Leibungen, Gesimsenden und Balkonseiten sind dort größer im Bild als die Flächen selbst und
// dürfen deshalb in keiner Fassung fehlen.
import { Matrix4 } from 'three';
import type { P2 } from '../mesh';
import { SASH, type LayerName, type Sash } from '../atlas';
import { part, type Kit } from './kit';
import { signRect, type SignName } from './signs';

const TILT = new Matrix4().makeRotationX(-0.22);
const DOWN = [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]] as const;

export interface Hole {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Wandfläche in der Ebene z mit rechteckigen Öffnungen. */
export function wall(k: Kit, x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[] = [], z = 0) {
  const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h.y, h.y + h.h])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
  for (let i = 0; i < ys.length - 1; i++) {
    const a = ys[i];
    const b = ys[i + 1];
    if (b - a < 1e-4) continue;
    const cut = holes.filter((h) => h.y < b - 1e-4 && h.y + h.h > a + 1e-4).sort((p, q) => p.x - q.x);
    let x = x0;
    const lo = a < 0.4 ? 0.7 : 1;
    const put = (p: number, q: number) => q - p > 1e-4 && k.g.quad([p, a, z], [q, a, z], [q, b, z], [p, b, z], [lo, lo, 1, 1]);
    for (const h of cut) {
      put(x, h.x);
      x = Math.max(x, h.x + h.w);
    }
    put(x, x1);
  }
}

export type Lintel = 'keine' | 'flach' | 'gesims' | 'giebel' | 'segment' | 'keil';

export interface WindowStyle {
  wall: LayerName;
  wallTint: number;
  /** Rahmenfarbe */
  frame: number;
  curtain?: number;
  kind?: 'wohnung' | 'buero' | 'laden' | 'cafe';
  sash?: 'zwei' | 'kreuz' | 'sprossen' | 'gitter' | 'voll';
  depth?: number;
  trim?: number;
  trimLayer?: LayerName;
  lintel?: Lintel;
  sill?: boolean;
  shutter?: number;
  flowers?: number | null;
  arch?: boolean;
}

/** Leibung: die vier Innenseiten einer Öffnung. */
export function reveal(k: Kit, h: Hole, d: number, noSill = false) {
  const g = k.g;
  const { x, y } = h;
  const X = x + h.w;
  const Y = y + h.h;
  g.quad([x, y, 0], [x, y, -d], [x, Y, -d], [x, Y, 0], [0.85, 0.6, 0.6, 0.85]);
  g.quad([X, y, -d], [X, y, 0], [X, Y, 0], [X, Y, -d], [0.6, 0.85, 0.85, 0.6]);
  g.quad([x, Y, -d], [X, Y, -d], [X, Y, 0], [x, Y, 0], [0.5, 0.5, 0.75, 0.75]);
  if (!noSill) g.quad([x, y, 0], [X, y, 0], [X, y, -d], [x, y, -d], [0.9, 0.9, 0.7, 0.7]);
}

/** Rahmen für die einfache Fassung: das Glas zeichnet ihn selbst. */
function sashOf(s: WindowStyle): Sash {
  const dark = ((s.frame >> 16) & 255) + ((s.frame >> 8) & 255) + (s.frame & 255) < 300;
  if (s.sash === 'voll') return dark ? SASH.stahlVoll : SASH.voll;
  if (s.sash === 'zwei' || !s.sash) return dark ? SASH.stahlZwei : SASH.zwei;
  return dark ? SASH.stahlGitter : SASH.kreuz;
}

/** Schlichtes Fenster, bündig auf der Wand: für die zweite Reihe und für Wände zwischen zwei Häusern. */
const plainWindow = part((k: Kit, h: Hole, s: WindowStyle) => {
  const g = k.g;
  const { x, y, w } = h;
  const X = x + w;
  const Y = y + h.h;
  k.pane(x, y, 0.012, w, h.h, s.kind ?? 'wohnung', s.curtain ?? 0xf2ece0, 1, sashOf(s));
  if (s.trim !== undefined) {
    g.use(s.trimLayer ?? 'putz', { tint: s.trim });
    const t = 0.13;
    g.quad([x - t, y - t, 0.03], [x, y - t, 0.03], [x, Y + t, 0.03], [x - t, Y + t, 0.03]);
    g.quad([X, y - t, 0.03], [X + t, y - t, 0.03], [X + t, Y + t, 0.03], [X, Y + t, 0.03]);
    // weit oben sieht man von der Straße aus auf die Unterseite
    const hide = y > 11 ? 'klr' : 'kblr';
    if (s.lintel && s.lintel !== 'keine') g.box(x - t, Y, 0, X + t, Y + 0.28, 0.1, hide);
    if (s.sill !== false) g.box(x - t, y - 0.12, 0, X + t, y, 0.09, hide);
  }
  if (s.shutter === undefined) return;
  g.use('holz', { tint: s.shutter });
  g.quad([x - w * 0.5, y, 0.04], [x - 0.02, y, 0.04], [x - 0.02, Y, 0.04], [x - w * 0.5, Y, 0.04]);
  g.quad([X + 0.02, y, 0.04], [X + w * 0.5, y, 0.04], [X + w * 0.5, Y, 0.04], [X + 0.02, Y, 0.04]);
});

/** Fenster mit Leibung, Rahmen, Sprossen, Scheibe, Einfassung, Sturz und Fensterbank. */
export const windowUnit = part((k: Kit, h: Hole, s: WindowStyle) => {
  if (k.plain) return plainWindow(k, h, s);
  const g = k.g;
  const { x, y, w } = h;
  const H = h.h;
  const X = x + w;
  const Y = y + H;
  const mx = (x + X) / 2;
  const kind = s.kind ?? 'wohnung';
  const curtain = s.curtain ?? 0xf2ece0;
  const trimLayer = s.trimLayer ?? 'putz';
  const d = s.depth ?? 0.2;
  g.use(s.wall, { tint: s.wallTint });
  reveal(k, h, d, k.far);
  if (k.far) k.pane(x, y, -d + 0.045, w, H, kind, curtain, 0.94, sashOf(s));
  else {
    // Rahmen
    const f = 0.065;
    const z0 = -d;
    const z1 = -d + 0.07;
    g.use('lack', { tint: s.frame, gloss: 0.3 });
    g.box(x, y, z0, x + f, Y, z1, 'kltb');
    g.box(X - f, y, z0, X, Y, z1, 'krtb');
    g.box(x + f, Y - f, z0, X - f, Y, z1, 'klrt', 0.8);
    g.box(x + f, y, z0, X - f, y + f * 1.2, z1, 'klrb');
    const bar = (a: number, b: number, c: number, e: number, t = 0.05) => g.box(a, b, z0, c, e, z0 + t, 'kbtlr'.replace(c - a > e - b ? 'bt' : 'lr', ''));
    if (s.sash === 'zwei' || !s.sash) bar(mx - 0.04, y + f, mx + 0.04, Y - f, 0.085);
    else if (s.sash === 'kreuz') {
      const ty = y + H * 0.7;
      bar(mx - 0.04, y + f, mx + 0.04, Y - f, 0.085);
      bar(x + f, ty - 0.035, X - f, ty + 0.035, 0.08);
    } else if (s.sash === 'sprossen') {
      const ty = y + H * 0.72;
      bar(mx - 0.045, y + f, mx + 0.045, Y - f, 0.085);
      bar(x + f, ty - 0.035, X - f, ty + 0.035, 0.08);
      for (const q of [0.24, 0.48]) bar(x + f, y + H * q - 0.014, X - f, y + H * q + 0.014, 0.045);
    } else if (s.sash === 'gitter') {
      const nx = Math.max(2, Math.round(w / 0.62));
      const ny = Math.max(2, Math.round(H / 0.62));
      for (let i = 1; i < nx; i++) bar(x + (w * i) / nx - 0.017, y + f, x + (w * i) / nx + 0.017, Y - f, 0.05);
      for (let i = 1; i < ny; i++) bar(x + f, y + (H * i) / ny - 0.017, X - f, y + (H * i) / ny + 0.017, 0.045);
    }
    k.pane(x + f * 0.5, y + f * 0.5, z0 + 0.022, w - f, H - f, kind, curtain, 0.92);
  }
  if (s.sill !== false) {
    g.use('quader', { tint: s.trim ?? 0xd8cdb9 });
    // von der Straße aus sieht man die dunkle Unterseite, also gehört sie auch in die ferne Fassung
    if (k.far) g.box(x - 0.1, y - 0.11, 0, X + 0.1, y - 0.008, 0.12, 'k', 0.92);
    else g.strip(x - 0.1, X + 0.1, [[0, y - 0.13], [0.05, y - 0.1], [0.12, y - 0.06], [0.12, y - 0.015], [-0.03, y]], { caps: true, ao: [0.6, 0.65, 0.8, 1, 1] });
  }
  // Einfassung und Sturz
  if (s.trim !== undefined) {
    const t = 0.14;
    const p = 0.045;
    g.use(trimLayer, { tint: s.trim });
    g.box(x - t, y, 0, x, Y, p, k.far ? 'kbt' : 'kb');
    g.box(X, y, 0, X + t, Y, p, k.far ? 'kbt' : 'kb');
    const L = s.lintel ?? 'flach';
    g.box(x - t, Y, 0, X + t, Y + t, p, k.far ? 'ktblr' : 'k', 0.85);
    const top = Y + t;
    if (k.far && (L === 'gesims' || L === 'giebel' || L === 'segment')) g.box(x - t - 0.1, top + 0.07, 0, X + t + 0.1, top + 0.25, 0.19, 'kt', 0.86);
    else if (L === 'gesims' || L === 'giebel' || L === 'segment') {
      g.strip(x - t - 0.1, X + t + 0.1, [[0, top + 0.02], [0.06, top + 0.06], [0.1, top + 0.1], [0.2, top + 0.16], [0.21, top + 0.22], [0, top + 0.27]], { smooth: 50, caps: true, ao: [0.6, 0.6, 0.7, 0.85, 1, 1] });
      // Konsolen
      for (const cx of [x - t * 0.55, X + t * 0.55]) g.box(cx - 0.055, Y - 0.12, p, cx + 0.055, top + 0.1, 0.15, 'kt', 0.7);
    }
    /** Stirnseiten einer Verdachung von a bis b: Man sieht die Häuser fast von der Seite. */
    const ends = (a: number, b: number, yy: number, z0: number, z1: number, up: number) => {
      g.quad([a, yy, 0], [a, yy, z0], [a, yy + 0.09, z1], [a, yy + up, 0]);
      g.quad([b, yy, z0], [b, yy, 0], [b, yy + up, 0], [b, yy + 0.09, z1]);
    };
    if (L === 'giebel') {
      const a = x - t - 0.08;
      const b = X + t + 0.08;
      const rise = 0.36;
      const y0 = top + 0.27;
      g.tri3([a + 0.1, y0, 0.035], [b - 0.1, y0, 0.035], [mx, y0 + rise - 0.06, 0.035]);
      for (const [p0, p1, q] of [
        [a, mx, 1],
        [mx, b, -1],
      ] as const) {
        const ya = q > 0 ? y0 : y0 + rise;
        const yb = q > 0 ? y0 + rise : y0;
        g.quad([p0, ya, 0.16], [p1, yb, 0.16], [p1, yb + 0.09, 0.19], [p0, ya + 0.09, 0.19]);
        g.quad([p0, ya + 0.09, 0.19], [p1, yb + 0.09, 0.19], [p1, yb + 0.12, 0], [p0, ya + 0.12, 0]);
        g.quad([p1, yb, 0.16], [p0, ya, 0.16], [p0, ya, 0], [p1, yb, 0], 0.55);
      }
      ends(a, b, y0, 0.16, 0.19, 0.12);
    } else if (L === 'segment') {
      const n = k.far ? 4 : 6;
      const y0 = top + 0.27;
      const a = x - t - 0.06;
      const b = X + t + 0.06;
      const at = (i: number): P2 => {
        const q = (i / n) * 2 - 1;
        return [a + ((b - a) * i) / n, y0 + 0.3 * (1 - q * q)];
      };
      for (let i = 0; i < n; i++) {
        const [xa, ya] = at(i);
        const [xb, yb] = at(i + 1);
        g.quad([xa, y0, 0.03], [xb, y0, 0.03], [xb, yb, 0.03], [xa, ya, 0.03]);
        g.quad([xa, ya, 0.15], [xb, yb, 0.15], [xb, yb + 0.09, 0.18], [xa, ya + 0.09, 0.18]);
        g.quad([xa, ya + 0.09, 0.18], [xb, yb + 0.09, 0.18], [xb, yb + 0.11, 0], [xa, ya + 0.11, 0]);
        g.quad([xb, yb, 0.15], [xa, ya, 0.15], [xa, ya, 0.03], [xb, yb, 0.03], 0.55);
      }
      ends(a, b, y0, 0.15, 0.18, 0.11);
    } else if (L === 'keil') {
      g.bevel(mx - 0.11, Y - 0.05, 0.02, mx + 0.11, top + 0.14, 0.12, 0.02, k.far ? 'kt' : 'k');
    }
  }
  if (s.shutter !== undefined) {
    const sw = w * 0.5;
    g.use('holz', { tint: s.shutter, turn: true });
    for (const a of [x - sw - 0.03, X + 0.03]) {
      g.box(a, y + 0.02, 0.01, a + sw, Y - 0.02, 0.055, k.far ? 'ktb' : 'k');
      if (k.far) continue;
      g.box(a + 0.05, y + 0.1, 0.055, a + sw - 0.05, y + H * 0.46, 0.075, 'k');
      g.box(a + 0.05, y + H * 0.54, 0.055, a + sw - 0.05, Y - 0.1, 0.075, 'k');
    }
  }
  if (s.flowers) flowerBox(k, x + 0.04, y, w - 0.08, 0.12, s.flowers);
});

/** Blumenkasten vor dem Fenster. */
export const flowerBox = part((k: Kit, x: number, y: number, w: number, z: number, color: number) => {
  k.g.use('holz', { tint: 0x9a7b5c }).bevel(x, y - 0.02, z - 0.02, x + w, y + 0.16, z + 0.17, 0.015, 'k');
  const n = Math.max(2, Math.round(w / 0.34));
  for (let i = 0; i < n; i++) {
    const cx = x + ((i + 0.5) / n) * w;
    k.card('bluete', [cx, y + 0.3, z + 0.1 + k.r(-0.03, 0.03)], [0.23, 0, k.r(-0.05, 0.05)], [0, 0.19, 0.04], [0, 0.5, 0.86], color, [0.6, 0.6, 1, 1], 0.12, 0.5);
  }
});

/** Schmiedeeisernes Geländer entlang x, dazu die Seitenteile. */
function railing(k: Kit, x0: number, x1: number, y: number, z: number, back: number, style: 'gitter' | 'staebe' = 'gitter', h = 0.95) {
  const n = Math.max(1, Math.round((x1 - x0) / 1.7));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    k.board(style, a, y, z, b - a, h, 0);
    if (!k.far) k.board(style, a, y, z - 0.004, b - a, h, 0, 0x8a8a8a, true);
  }
  const d = z - back;
  // die Seitenteile sieht man von außen und durch das Geländer hindurch auch von innen
  k.at(x0, 0, back, -Math.PI / 2).board(style, 0, y, 0, d, h, 0).board(style, 0, y, -0.004, d, h, 0, 0x8a8a8a, true).pop();
  k.at(x1, 0, z, Math.PI / 2).board(style, 0, y, 0, d, h, 0).board(style, 0, y, -0.004, d, h, 0, 0x8a8a8a, true).pop();
  k.g.use('lack', { tint: 0x2a2c30, gloss: 0.35 });
  k.g.box(x0 - 0.02, y + h - 0.035, z - 0.03, x1 + 0.02, y + h + 0.015, z + 0.03, k.far ? 'kbt' : 'b');
}

/** Balkon mit Platte, Konsolen und Geländer. */
export const balcony = part((k: Kit, x0: number, x1: number, y: number, tint: number, plants: boolean = true) => {
  const g = k.g;
  const out = 1.0;
  g.use('quader', { tint });
  if (k.far) g.strip(x0, x1, [[0, y - 0.24], [out - 0.1, y - 0.16], [out, y - 0.1], [out, y - 0.01], [0, y]], { caps: true, ao: [0.45, 0.7, 1, 1, 0.9] });
  else g.strip(x0, x1, [[0, y - 0.24], [out - 0.16, y - 0.2], [out - 0.05, y - 0.12], [out, y - 0.1], [out, y - 0.01], [0, y]], { caps: true, ao: [0.45, 0.6, 0.8, 1, 1, 0.9] });
  for (const cx of [x0 + 0.22, x1 - 0.22]) {
    if (k.far) g.strip(cx - 0.09, cx + 0.09, [[0, y - 0.85], [0.2, y - 0.55], [0.6, y - 0.22], [0, y - 0.22]], { caps: true, ao: [0.6, 0.6, 0.55, 0.55] });
    else g.strip(cx - 0.09, cx + 0.09, [[0, y - 0.85], [0.1, y - 0.8], [0.2, y - 0.55], [0.55, y - 0.32], [0.62, y - 0.22], [0, y - 0.22]], { caps: true, smooth: 50, ao: [0.6, 0.6, 0.6, 0.6, 0.5, 0.5] });
  }
  railing(k, x0 + 0.04, x1 - 0.04, y, out - 0.05, 0);
  if (!plants) return;
  const c = k.pick([0xff8fa3, 0xffffff, 0xffc857, 0xe8587a]);
  const n = Math.round((x1 - x0) / 0.42);
  for (let i = 0; i < n; i++) k.card('bluete', [x0 + 0.25 + (i * (x1 - x0 - 0.5)) / Math.max(1, n - 1), y + 0.98, out + 0.02], [0.27, 0, 0], [0, 0.2, 0.06], [0, 0.4, 0.9], c, [0.6, 0.6, 1, 1], 0.12, 0.6);
  if (k.chance(0.5)) k.card('efeu', [x1 - 0.35, y + 0.45, out], [0.36, 0, 0], [0, 0.5, 0.05], [0, 0.2, 1], 0xffffff, 0.9, 0.1, 0.4);
});

const AWNINGS = [
  [0xb8382f, 0xf6ead6],
  [0x2e5e4e, 0xf4ecd9],
  [0x27496d, 0xf2ede0],
  [0xd98a2b, 0xfbf0da],
  [0x6b2d3c, 0xf3dfc4],
];

/** Markise: gestreiftes Tuch mit Volant und Gestänge. */
export const awning = part((k: Kit, x0: number, x1: number, y: number, out: number = 1.15, colors: readonly number[] = k.pick(AWNINGS)) => {
  const g = k.g;
  const n = Math.max(5, Math.round((x1 - x0) / 0.36));
  const drop = 0.52;
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    g.use('glatt', { tint: colors[i % 2] });
    if (k.far) {
      g.quad([b, y - drop, out - 0.004], [a, y - drop, out - 0.004], [a, y, 0.014], [b, y, 0.014], 0.5);
      g.quad([a, y - drop, out], [b, y - drop, out], [b, y, 0.02], [a, y, 0.02], [1, 1, 0.92, 0.92]);
      g.quad([a, y - drop - 0.195, out], [b, y - drop - 0.195, out], [b, y - drop, out], [a, y - drop, out]);
      continue;
    }
    // Tuch hängt leicht durch, die Unterseite macht es mit
    g.quad([b, y - drop, out - 0.004], [a, y - drop, out - 0.004], [a, y - drop * 0.42 - 0.004, out * 0.5], [b, y - drop * 0.42 - 0.004, out * 0.5], 0.5);
    g.quad([b, y - drop * 0.42 - 0.004, out * 0.5], [a, y - drop * 0.42 - 0.004, out * 0.5], [a, y, 0.014], [b, y, 0.014], 0.5);
    g.quad([a, y - drop, out], [b, y - drop, out], [b, y - drop * 0.42, out * 0.5], [a, y - drop * 0.42, out * 0.5], [1, 1, 0.98, 0.98]);
    g.quad([a, y - drop * 0.42, out * 0.5], [b, y - drop * 0.42, out * 0.5], [b, y, 0.02], [a, y, 0.02], [0.98, 0.98, 0.9, 0.9]);
    const m = (a + b) / 2;
    g.quad([a, y - drop - 0.17, out], [m, y - drop - 0.22, out], [m, y - drop, out], [a, y - drop, out]);
    g.quad([m, y - drop - 0.22, out], [b, y - drop - 0.17, out], [b, y - drop, out], [m, y - drop, out]);
  }
  g.use('metall', { metal: 1, gloss: 0.2, tint: 0xc9c9cc });
  for (const x of [x0 + 0.05, x1 - 0.05]) g.rod([x, y - drop + 0.02, out - 0.03], [x, y - 0.85, 0], 0.014, 5);
});

/** Kleine Leuchte über dem Ladenschild. */
function signLamp(k: Kit, x: number, y: number) {
  const g = k.g;
  g.use('lack', { tint: 0x222428, gloss: 0.4 });
  if (k.far) {
    g.tube([[x, y, 0], [x, y + 0.14, 0.2], [x, y + 0.02, 0.48]], 0.013, 3);
    g.lathe(x, y - 0.08, 0.48, [[0.085, 0], [0.02, 0.09]], 5);
    g.use('glatt', { tint: 0xffdfae, emit: 0.42 }).quad([x - 0.055, y - 0.082, 0.425], [x + 0.055, y - 0.082, 0.425], [x + 0.055, y - 0.082, 0.535], [x - 0.055, y - 0.082, 0.535], 1, DOWN);
    return;
  }
  g.tube([[x, y, 0], [x, y + 0.14, 0.2], [x, y + 0.12, 0.42], [x, y + 0.02, 0.48]], 0.012, 5);
  g.lathe(x, y - 0.08, 0.48, [[0.085, 0], [0.05, 0.07], [0.015, 0.1]], 8);
  g.use('glatt', { tint: 0xffdfae, emit: 0.42 }).lathe(x, y - 0.075, 0.48, [[0.001, 0], [0.07, 0.004]], 8);
}

export interface ShopStyle {
  sign: SignName;
  frame: number;
  kind?: 'laden' | 'cafe';
  awning?: boolean;
  goods?: 'blumen' | 'obst' | 'buch' | 'tafel' | null;
}

/** Ladenfront im Erdgeschoss, Breite w, Öffnung bis zur Höhe h; Tür rechts oder links. */
export const shopfront = part((k: Kit, x: number, w: number, h: number, s: ShopStyle) => {
  const g = k.g;
  const far = k.far;
  const kind = s.kind ?? 'laden';
  const signH = 0.52;
  const top = h - signH;
  const X = x + w;
  const frame = { tint: s.frame, gloss: 0.35 };
  const doorW = 1.05;
  const left = k.chance(0.5);
  const room = { x, y: 0, w, h: top, seed: k.rng() };
  const goodsAt = x + w * 0.5 + k.r(-0.3, 0.3);
  const dx = left ? x + 0.12 : X - 0.12 - doorW;
  const wx0 = left ? dx + doorW + 0.12 : x + 0.12;
  const wx1 = left ? X - 0.12 : dx - 0.12;
  // Pfosten, Sockel, Gebälk
  g.use('lack', frame);
  for (const px of [x, left ? dx + doorW : dx - 0.12, X - 0.12]) {
    g.bevel(px, 0, -0.16, px + 0.12, top, 0.06, 0.012, 'kbt', 0.7);
  }
  g.bevel(wx0, 0.0, -0.1, wx1, 0.52, 0.02, 0.012, 'kblr', 0.6);
  if (!far) {
    const np = Math.max(1, Math.round((wx1 - wx0) / 0.9));
    for (let i = 0; i < np; i++) {
      const a = wx0 + ((wx1 - wx0) * i) / np;
      const b = wx0 + ((wx1 - wx0) * (i + 1)) / np;
      g.box(a + 0.09, 0.12, 0.02, b - 0.09, 0.42, 0.04, 'k');
    }
    g.strip(wx0, wx1, [[-0.12, 0.52], [0.05, 0.52], [0.06, 0.56], [-0.12, 0.6]], { ao: [0.7, 0.8, 1, 0.8] });
  }
  // Schaufenster: hohe Scheiben, darüber Oberlichter
  const tr = top - 0.52;
  const n = Math.max(1, Math.round((wx1 - wx0) / 1.35));
  if (far) k.pane(wx0, 0.54, -0.1, wx1 - wx0, top - 0.54, kind, 0xffffff, 0.92, 0, room);
  for (let i = 0; i < n; i++) {
    const a = wx0 + ((wx1 - wx0) * i) / n;
    const b = wx0 + ((wx1 - wx0) * (i + 1)) / n;
    if (!far) {
      k.pane(a, 0.58, -0.1, b - a, tr - 0.58, kind, 0xffffff, 0.95, 0, room);
      k.pane(a, tr + 0.06, -0.1, b - a, top - tr - 0.06, kind, 0xffffff, 0.85, 0, room);
    }
    if (i) g.use('lack', frame).box(a - 0.025, 0.56, -0.12, a + 0.025, top, -0.03, 'kbt');
  }
  g.use('lack', frame).box(wx0, tr, -0.12, wx1, tr + 0.06, -0.02, far ? 'klrt' : 'klr');
  // Tür, etwas zurückgesetzt
  const dz = -0.42;
  g.quad([dx, 0, 0], [dx, 0, dz], [dx, top, dz], [dx, top, 0], [0.7, 0.45, 0.45, 0.7]);
  g.quad([dx + doorW, 0, dz], [dx + doorW, 0, 0], [dx + doorW, top, 0], [dx + doorW, top, dz], [0.45, 0.7, 0.7, 0.45]);
  if (far) k.pane(dx, 0.02, dz + 0.02, doorW, top - 0.02, kind, 0xffffff, 0.7, 0, room);
  else {
    g.quad([dx, top, dz], [dx + doorW, top, dz], [dx + doorW, top, 0], [dx, top, 0], 0.45);
    g.box(dx, 0.02, dz, dx + 0.1, 2.2, dz + 0.05, 'kb', 0.7).box(dx + doorW - 0.1, 0.02, dz, dx + doorW, 2.2, dz + 0.05, 'kb', 0.7);
    g.box(dx + 0.1, 0.02, dz, dx + doorW - 0.1, 0.75, dz + 0.05, 'kb', 0.6).box(dx + 0.1, 2.08, dz, dx + doorW - 0.1, 2.2, dz + 0.05, 'k');
    k.pane(dx + 0.1, 0.75, dz + 0.02, doorW - 0.2, 1.33, kind, 0xffffff, 0.85, 0, room);
    k.pane(dx, 2.2, dz + 0.02, doorW, top - 2.2, kind, 0xffffff, 0.7, 0, room);
    g.use('platten', { tint: 0xb9b0a4 }).quad([dx, 0.012, 0], [dx + doorW, 0.012, 0], [dx + doorW, 0.012, dz], [dx, 0.012, dz], [0.7, 0.7, 0.45, 0.45]);
    g.use('metall', { metal: 1, gloss: 0.5, tint: 0xe2b867 }).rod([left ? dx + doorW - 0.16 : dx + 0.16, 0.92, dz + 0.1], [left ? dx + doorW - 0.16 : dx + 0.16, 1.32, dz + 0.1], 0.016, 6);
  }
  // Gesims mit Schild
  g.use('lack', frame).bevel(x, top, -0.12, X, h - 0.06, 0.1, 0.012, far ? 'kt' : 'k', 0.7);
  if (far) g.box(x - 0.04, h - 0.07, 0, X + 0.04, h + 0.045, 0.19, 'k', 0.85);
  else g.strip(x - 0.04, X + 0.04, [[0.08, h - 0.09], [0.14, h - 0.06], [0.2, h - 0.02], [0.2, h + 0.03], [0, h + 0.07]], { caps: true, ao: [0.6, 0.7, 0.9, 1, 1] });
  const sw = Math.min(w - 0.3, 3.4);
  k.board(s.sign, x + (w - sw) / 2, top + 0.045, far ? 0.115 : 0.108, sw, signH - 0.17, 0.42);
  if (w > 3) for (const q of [0.25, 0.75]) signLamp(k, x + w * q, h + 0.1);
  if (s.awning) awning(k, x + 0.1, X - 0.1, top - 0.02);
  if (s.goods) goods(k, goodsAt, s.goods);
});

/** Auslagen vor dem Laden. */
const goods = part((k: Kit, x: number, kind: NonNullable<ShopStyle['goods']>) => {
  const g = k.g;
  if (kind === 'tafel') {
    k.at(x, 0, 0.75, k.r(-0.4, 0.4));
    k.at(0, 0, 0).push(TILT).board('tafel', -0.27, 0.03, 0.05, 0.54, 0.76, 0.1).pop().pop();
    g.use('holz', { tint: 0x7a5434 }).quad([0.27, 0.0, -0.18], [-0.27, 0.0, -0.18], [-0.27, 0.78, 0.0], [0.27, 0.78, 0.0]);
    g.quad([-0.27, 0.0, -0.18], [0.27, 0.0, -0.18], [0.27, 0.78, 0.0], [-0.27, 0.78, 0.0], 0.6);
    k.pop();
    return;
  }
  if (kind === 'obst') {
    for (let i = 0; i < 3; i++) {
      const cx = x + (i - 1) * 0.66;
      k.at(cx, 0, 0.42);
      g.use('holz', { tint: 0xd9b98c });
      g.box(-0.3, 0, -0.22, 0.3, 0.5, 0.22, 'b', 0.6);
      g.quad([-0.3, 0.5, 0.24], [0.3, 0.5, 0.24], [0.3, 0.72, -0.22], [-0.3, 0.72, -0.22]);
      const c = [0xd6452b, 0xf0a92f, 0x86b53c, 0xe8d04a, 0x7a3b6b][Math.floor(k.r(0, 5))];
      g.use('glatt', { tint: c, gloss: 0.45 });
      if (k.far) g.quad([-0.26, 0.58, 0.21], [0.26, 0.58, 0.21], [0.26, 0.79, -0.19], [-0.26, 0.79, -0.19], 0.85);
      else for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) g.lathe(-0.21 + a * 0.14, 0.52 + b * 0.075, 0.16 - b * 0.15, [[0.001, 0], [0.055, 0.03], [0.062, 0.065], [0.04, 0.11], [0.001, 0.125]], 6, { smooth: 90 });
      k.pop();
    }
    return;
  }
  if (kind === 'blumen') {
    for (let i = 0; i < 5; i++) {
      const cx = x + (i - 2) * 0.42 + k.r(-0.05, 0.05);
      const z = 0.38 + (i % 2) * 0.32;
      const hh = 0.3 + 0.18 * ((i * 7) % 3);
      g.use('metall', { metal: 1, tint: 0xb8bcc0 }).lathe(cx, 0, z, [[0.11, 0], [0.14, hh], [0.001, hh - 0.03]], 10, { aoLow: 0.6 });
      const c = k.pick([0xff8fa3, 0xffffff, 0xffd166, 0xd96bd1, 0xff7a59]);
      for (let q = 0; q < 2; q++) {
        const a = q * 1.57 + 0.4;
        k.card('bluete', [cx, hh + 0.2, z], [Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28], [0, 0.26, 0], [0, 0.8, 0.6], c, [0.6, 0.6, 1, 1], 0.1, 0.6);
      }
    }
    return;
  }
  // Büchertisch
  k.at(x, 0, 0.5);
  g.use('holz', { tint: 0xa87c50 }).bevel(-0.6, 0.68, -0.28, 0.6, 0.74, 0.28, 0.015);
  for (const [a, b] of [[-0.54, -0.22], [0.54, -0.22], [-0.54, 0.22], [0.54, 0.22]]) g.box(a - 0.025, 0, b - 0.025, a + 0.025, 0.68, b + 0.025, 'bt', 0.6);
  for (let i = 0; i < 9; i++) {
    const c = k.pick([0xc8553d, 0x2a6f97, 0xe9c46a, 0x588157, 0xf1ede2, 0x6d3b57]);
    g.use('glatt', { tint: c }).block(-0.5 + i * 0.125, 0.74, k.r(-0.12, 0.12), 0.1, k.r(0.05, 0.17), 0.3, k.far ? 'bk' : 'b');
  }
  k.pop();
});

export interface AltbauOptions {
  floors: number;
  tint: number;
  trim?: number;
  wall?: LayerName;
  roof?: 'mansarde' | 'ziegel' | 'flach';
  roofTint?: number;
  shops?: readonly ShopStyle[];
  lintels?: readonly Lintel[];
  sash?: WindowStyle['sash'];
  frame?: number;
  shutter?: number;
  balconies?: readonly (readonly [number, number])[];
  oriel?: number;
  quoins?: boolean;
  depth?: number;
  /** Wandbild auf freien Seitenwänden */
  mural?: SignName;
  /** Ab diesem Obergeschoss genügen schlichte Fenster (hohe Häuser: So weit oben kommt keine Kamera hin) */
  fine?: number;
}

/** Gründerzeithaus: Ladenzone, Stuckfassade mit Gesimsen, Erker, Balkone, Mansarddach mit Gauben. */
export const altbau = part((k: Kit, W: number, o: AltbauOptions): number => {
  const g = k.g;
  const trim = o.trim ?? 0xf6efe0;
  const layer = o.wall ?? 'putz';
  const HG = 3.95;
  const HF = 3.2;
  const H = HG + o.floors * HF;
  const D = o.depth ?? 10;
  const ground = { tint: trim };

  // Erdgeschoss
  const shops = o.shops ?? [];
  const holes: Hole[] = [];
  const doorW = 1.35;
  const pier = 0.55;
  const inner = W - 2 * pier - (shops.length ? doorW + pier * 2 : 0);
  const sw = shops.length ? (inner - (shops.length - 1) * pier) / shops.length : 0;
  let x = pier;
  const doorAt = shops.length > 1 ? 1 : 0;
  const plan: { shop?: ShopStyle; x: number; w: number }[] = [];
  shops.forEach((s, i) => {
    if (i === doorAt) {
      plan.push({ x, w: doorW });
      x += doorW + pier;
    }
    plan.push({ shop: s, x, w: sw });
    x += sw + pier;
  });
  if (shops.length === 1) {
    // Tür rechts neben dem Laden
    plan.length = 0;
    plan.push({ shop: shops[0], x: pier, w: inner }, { x: pier * 2 + inner, w: doorW });
  }
  if (!shops.length) {
    const n = Math.max(3, Math.round(W / 2.3));
    const mid = Math.floor(n / 2);
    for (let i = 0; i < n; i++) plan.push(i === mid ? { x: (W * (i + 0.5)) / n - doorW / 2, w: doorW } : { x: -1 - i, w: 0 });
    for (let i = 0; i < n; i++) if (i !== mid) holes.push({ x: (W * (i + 0.5)) / n - 0.6, y: 1.05, w: 1.2, h: 1.95 });
  }
  for (const p of plan) if (p.w > 0) holes.push({ x: p.x, y: 0, w: p.w, h: p.shop ? 3.3 : 2.95 });
  g.use(shops.length ? 'quader' : layer === 'ziegel' ? 'quader' : 'quader', ground);
  wall(k, 0, W, 0, HG - 0.2, holes);
  if (!k.plain) {
    // Sockel
    g.use('beton', { tint: 0xa89f92 });
    let px = 0;
    for (const h of [...holes.filter((q) => q.y === 0), { x: W, y: 0, w: 0, h: 0 }].sort((a, b) => a.x - b.x)) {
      if (h.x - px > 0.05) {
        if (k.far) g.box(px, 0, 0, h.x, 0.46, 0.07, 'kb', 0.8);
        else g.strip(px, h.x, [[0.07, 0], [0.07, 0.42], [0.0, 0.5]], { caps: true, ao: [0.55, 0.9, 1] });
      }
      px = h.x + h.w;
    }
  }
  for (const p of plan) {
    if (!p.w) continue;
    if (p.shop) {
      g.use('quader', ground);
      reveal(k, { x: p.x, y: 0, w: p.w, h: 3.3 }, 0.16, true);
      shopfront(k, p.x, p.w, 3.3, p.shop);
    } else frontDoor(k, p.x, p.w, 2.95, trim, o.frame ?? 0x5a3a28);
  }
  for (const h of holes)
    if (h.y > 0) windowUnit(k, h, { wall: 'quader', wallTint: trim, frame: 0xf4efe6, sash: o.sash ?? 'kreuz', trim, lintel: 'keil', curtain: k.pick(CURTAINS) });

  // Gurtgesims
  g.use('quader', { tint: trim });
  g.strip(0, W, [[0, HG - 0.2], [0.05, HG - 0.17], [0.09, HG - 0.1], [0.2, HG - 0.02], [0.22, HG + 0.05], [0, HG + 0.12]], { smooth: 40, caps: true, ao: [0.65, 0.65, 0.75, 0.9, 1, 1] });

  // Obergeschosse
  const n = Math.max(2, Math.round(W / 2.15));
  const ax = (i: number) => (W * (i + 0.5)) / n;
  const upper: Hole[] = [];
  const doors = new Set((o.balconies ?? []).map(([f, i]) => `${f}:${i}`));
  const styles: [Hole, WindowStyle, number, number][] = [];
  for (let f = 0; f < o.floors; f++)
    for (let i = 0; i < n; i++) {
      const y = HG + f * HF;
      const isDoor = doors.has(`${f}:${i}`);
      const inOriel = o.oriel === i && f < o.floors;
      const w = 1.12;
      const h: Hole = isDoor ? { x: ax(i) - w / 2, y: y + 0.14, w, h: 2.32 } : { x: ax(i) - w / 2, y: y + 0.82, w, h: f === o.floors - 1 ? 1.55 : 1.8 };
      if (inOriel) continue;
      upper.push(h);
      styles.push([
        h,
        {
          wall: layer,
          wallTint: o.tint,
          frame: 0xf7f3ea,
          sash: isDoor ? 'kreuz' : (o.sash ?? 'kreuz'),
          trim,
          lintel: o.lintels?.[f] ?? (f === 0 ? 'giebel' : f === 1 ? 'gesims' : 'keil'),
          curtain: k.pick(CURTAINS),
          sill: !isDoor,
          shutter: isDoor ? undefined : o.shutter,
          flowers: !isDoor && k.chance(0.22) ? k.pick([0xff8fa3, 0xffffff, 0xffc857, 0xe8587a]) : null,
        },
        f,
        i,
      ]);
    }
  g.use(layer, { tint: o.tint });
  // schlichte Fenster liegen auf der Wand: Für sie bleibt sie zu, sonst blitzte neben der Scheibe ein Spalt
  wall(k, 0, W, HG + 0.1, H, o.fine === undefined ? upper : styles.filter(([, , f]) => f < o.fine!).map(([h]) => h));
  for (const [h, s, f] of styles) {
    if (o.fine !== undefined && f >= o.fine) k.simple(() => windowUnit(k, h, s));
    else windowUnit(k, h, s);
  }
  for (const [f, i] of o.balconies ?? []) balcony(k, ax(i) - 1.0, ax(i) + 1.0, HG + f * HF + 0.12, trim);
  if (o.oriel !== undefined) oriel(k, ax(o.oriel), HG + 0.12, o.floors - 1, HF, o, trim);
  // Eckquader
  if (o.quoins && !k.plain) {
    g.use('quader', { tint: trim });
    for (let y = HG + 0.2, i = 0; y < H - 0.5; y += 0.4, i++) {
      const l = i % 2 ? 0.34 : 0.52;
      g.box(0, y, 0, l, y + 0.36, 0.045, k.far ? 'ktb' : 'k');
      g.box(W - l, y, 0, W, y + 0.36, 0.045, k.far ? 'ktb' : 'k');
    }
  }
  // Traufgesims mit Konsolen
  g.use('quader', { tint: trim });
  g.box(0, H - 0.05, 0, W, H + 0.22, 0.06, 'k', 0.8);
  if (!k.plain) for (let i = 0, m = Math.round(W / 0.62); i < m; i++) g.box((W * (i + 0.5)) / m - 0.08, H + 0.02, 0.06, (W * (i + 0.5)) / m + 0.08, H + 0.24, 0.34, 'kt', 0.6);
  g.strip(-0.05, W + 0.05, [[0, H + 0.21], [0.36, H + 0.24], [0.42, H + 0.32], [0.52, H + 0.4], [0.54, H + 0.5], [0, H + 0.56]], { smooth: 40, caps: true, ao: [0.4, 0.6, 0.85, 1, 1, 1] });
  // Dachrinne und Fallrohr
  if (!k.plain) {
    g.use('blechdach', { tint: 0x9aa4a6, metal: 0.6 });
    const dx = 0.16;
    if (k.far) g.tube([[dx, H + 0.4, 0.4], [dx, H - 0.3, 0.09], [dx, 0.35, 0.09]], 0.05, 6);
    else {
      g.tube([[dx, H + 0.4, 0.4], [dx, H + 0.1, 0.3], [dx, H - 0.3, 0.09], [dx, 2, 0.09], [dx, 0.35, 0.09]], 0.05, 7);
      for (let y = 1; y < H - 1; y += 2.1) g.lathe(dx, y, 0.09, [[0.062, 0], [0.062, 0.05]], 7);
    }
  }
  // Dach
  const roofY = H + 0.52;
  if (o.roof === 'flach') {
    g.use(layer, { tint: o.tint }).box(0, roofY - 0.1, -0.25, W, roofY + 0.7, 0.12, 'b');
    g.use('quader', { tint: trim }).box(-0.03, roofY + 0.7, -0.3, W + 0.03, roofY + 0.8, 0.18, 'k');
    g.use('kies', { tint: 0xbdb5a8 }).quad([0, roofY, -0.25], [W, roofY, -0.25], [W, roofY, -D], [0, roofY, -D]);
  } else {
    const mans = o.roof !== 'ziegel';
    const rise = mans ? 2.5 : 3.4;
    const back = mans ? 1.25 : 3.6;
    g.use(mans ? 'blechdach' : 'dachziegel', { tint: o.roofTint ?? (mans ? 0x6f7a83 : 0xffffff), metal: mans ? 0.35 : 0 });
    g.quad([0, roofY, 0.3], [W, roofY, 0.3], [W, roofY + rise, 0.3 - back], [0, roofY + rise, 0.3 - back], [0.85, 0.85, 1, 1]);
    g.quad([0, roofY + rise, 0.3 - back], [W, roofY + rise, 0.3 - back], [W, roofY + rise + (mans ? 0.5 : -2.6), -D], [0, roofY + rise + (mans ? 0.5 : -2.6), -D]);
    // Giebelseiten
    g.use(layer, { tint: o.tint });
    for (const s of [0, 1]) {
      const a: [number, number, number] = [s * W, roofY, 0.3];
      const b: [number, number, number] = [s * W, roofY + rise, 0.3 - back];
      const c: [number, number, number] = [s * W, roofY + (mans ? rise + 0.5 : rise - 2.6), -D];
      const d: [number, number, number] = [s * W, roofY, -D];
      if (s) g.quad(a, d, c, b);
      else g.quad(d, a, b, c);
    }
    // Gauben
    for (let i = 0; i < n; i++) {
      if (n > 3 && i % 2 === 0 && mans && k.rng() < 0.2) continue;
      if (!mans && i % 2) continue;
      dormer(k, ax(i), roofY + (mans ? 0.35 : 0.75), mans ? 0.05 : -0.55, 1.15, 1.45, trim, o.roofTint ?? (mans ? 0x6f7a83 : 0xffffff), mans);
    }
    // First, Schornsteine
    if (!k.plain) {
      g.use('blechdach', { tint: 0x8a949a, metal: 0.4 }).tube([[0, roofY + rise + 0.03, 0.3 - back], [W / 2, roofY + rise + 0.03, 0.3 - back], [W, roofY + rise + 0.03, 0.3 - back]], 0.07, 6, 0.07, true);
    }
    for (const q of [0.22, 0.8]) chimney(k, W * q + k.r(-0.4, 0.4), roofY + rise - 0.3, 0.3 - back - 1.2);
  }
  sides(k, W, {
    H: H + 0.52,
    D,
    HG,
    HF,
    floors: o.floors,
    trim,
    window: { wall: layer, wallTint: o.tint, frame: 0xf7f3ea, sash: o.sash ?? 'kreuz', trim, lintel: 'gesims', curtain: 0xf0e8da },
    flue: true,
    mural: o.mural,
    ...(o.fine === undefined ? {} : { fineTo: HG + o.fine * HF }),
  });
  return H + 3;
});

const CURTAINS = [0xf6f1e6, 0xefe3cf, 0xe6d5c4, 0xdfe5e2, 0xf3dfd2, 0xd9c8b0];

/** Haustür mit Oberlicht und Stufen. */
const frontDoor = part((k: Kit, x: number, w: number, h: number, trim: number, wood: number) => {
  const g = k.g;
  const X = x + w;
  const top = 2.35;
  if (k.plain) {
    g.use('holz', { tint: wood, turn: true }).quad([x, 0, -0.05], [X, 0, -0.05], [X, h, -0.05], [x, h, -0.05]);
    return;
  }
  g.use('quader', { tint: trim });
  reveal(k, { x, y: 0, w, h }, 0.38, true);
  g.bevel(x - 0.12, 0, 0, X + 0.12, 0.13, 0.34, 0.02, 'kb', 0.7);
  // Wandleuchte
  g.use('glatt', { tint: 0xffe2b5, emit: 0.4 }).lathe(X + 0.26, 2.02, 0.14, [[0.05, 0], [0.08, 0.05], [0.08, 0.25], [0.05, 0.31]], 8);
  if (k.far) {
    g.use('holz', { tint: wood, turn: true, gloss: 0.3 }).quad([x, 0.1, -0.3], [X, 0.1, -0.3], [X, top + 0.09, -0.3], [x, top + 0.09, -0.3], 0.8);
    k.pane(x, top + 0.09, -0.3, w, h - top - 0.09, 'wohnung', 0xefe6d6, 0.75);
    return;
  }
  g.use('quader', { tint: trim }).box(x, 0.13, -0.38, X, 0.15, 0.02, 'kb');
  g.use('holz', { tint: wood, turn: true, gloss: 0.3 });
  const z = -0.36;
  const mx = (x + X) / 2;
  for (const [a, b] of [
    [x, mx - 0.01],
    [mx + 0.01, X],
  ]) {
    g.box(a, 0.15, z, b, top, z + 0.06, 'kb', 0.7);
    g.bevel(a + 0.1, 0.3, z + 0.06, b - 0.1, 0.95, z + 0.09, 0.02, 'k');
    g.bevel(a + 0.1, 1.05, z + 0.06, b - 0.1, 1.25, z + 0.09, 0.02, 'k');
    k.pane(a + 0.12, 1.35, z + 0.066, b - a - 0.24, 0.85, 'wohnung', 0xefe6d6, 0.8);
  }
  g.box(x, top, z, X, top + 0.09, z + 0.1, 'klr');
  k.pane(x + 0.04, top + 0.12, z + 0.03, w - 0.08, h - top - 0.16, 'wohnung', 0xefe6d6, 0.75);
  g.use('metall', { metal: 1, gloss: 0.5, tint: 0xe2b867 }).lathe(mx + 0.09, 1.0, z + 0.1, [[0.001, -0.03], [0.03, -0.015], [0.03, 0.015], [0.001, 0.03]], 8, { smooth: 90 });
  // Halter der Leuchte und Klingelschild
  g.use('lack', { tint: 0x2a2c30, gloss: 0.4 }).box(X + 0.2, 2.35, 0, X + 0.32, 2.42, 0.2, 'k');
  g.use('metall', { metal: 1, tint: 0xd8b56a, gloss: 0.4 }).box(x - 0.32, 1.25, 0, x - 0.2, 1.55, 0.02, 'k');
});

/** Erker: dreiseitiger Vorbau über mehrere Geschosse. */
const oriel = part((k: Kit, cx: number, y0: number, floors: number, HF: number, o: AltbauOptions, trim: number) => {
  const g = k.g;
  const w = 1.5; // Breite der Vorderseite
  const out = 0.75;
  const skew = 0.62;
  const layer = o.wall ?? 'putz';
  const pts: P2[] = [
    [cx - w / 2 - skew, 0],
    [cx - w / 2, out],
    [cx + w / 2, out],
    [cx + w / 2 + skew, 0],
  ];
  const y1 = y0 + floors * HF + 0.55;
  const seg = (a: P2, b: P2, fn: (len: number) => void) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    k.at(a[0], 0, a[1], -Math.atan2(b[1] - a[1], b[0] - a[0]));
    fn(len);
    k.pop();
  };
  for (let i = 0; i < 3; i++)
    seg(pts[i], pts[i + 1], (len) => {
      const holes: Hole[] = [];
      const ww = i === 1 ? 1.06 : 0.56;
      for (let f = 0; f < floors; f++) holes.push({ x: (len - ww) / 2, y: y0 + f * HF + 0.78, w: ww, h: 1.75 });
      g.use(layer, { tint: o.tint });
      wall(k, 0, len, y0, y1, holes);
      for (const h of holes) windowUnit(k, h, { wall: layer, wallTint: o.tint, frame: 0xf7f3ea, sash: i === 1 ? 'kreuz' : 'voll', trim: i === 1 ? trim : undefined, lintel: 'flach', depth: 0.12, curtain: 0xf4eee2 });
      g.use('quader', { tint: trim });
      for (let f = 0; f <= floors; f++) {
        const y = y0 + f * HF + (f === floors ? 0.42 : 0);
        g.strip(-0.03, len + 0.03, [[0, y - 0.08], [0.09, y], [0.1, y + 0.08], [0, y + 0.14]], { caps: true, ao: [0.6, 0.8, 1, 1] });
      }
    });
  // Boden (Kragstein) und Kupferhaube
  g.use('quader', { tint: trim });
  const low = y0 - 0.55;
  const foot: P2[] = pts.map(([x, z]) => [cx + (x - cx) * 0.55, z * 0.3]);
  for (let i = 0; i < 3; i++) g.quad([foot[i][0], low, foot[i][1]], [foot[i + 1][0], low, foot[i + 1][1]], [pts[i + 1][0], y0, pts[i + 1][1]], [pts[i][0], y0, pts[i][1]], [0.5, 0.5, 0.7, 0.7]);
  g.use('blechdach', { tint: 0x86b5a2, metal: 0.2 });
  const peak: [number, number, number] = [cx, y1 + 1.05, 0.02];
  for (let i = 0; i < 3; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const e = 1.1;
    const pa: [number, number, number] = [cx + (a[0] - cx) * e, y1 + 0.02, a[1] * e];
    const pb: [number, number, number] = [cx + (b[0] - cx) * e, y1 + 0.02, b[1] * e];
    const ma: [number, number, number] = [cx + (a[0] - cx) * 0.6, y1 + 0.66, a[1] * 0.6];
    const mb: [number, number, number] = [cx + (b[0] - cx) * 0.6, y1 + 0.66, b[1] * 0.6];
    g.quad(pa, pb, mb, ma);
    g.tri3(ma, mb, peak);
    g.quad(pb, pa, [a[0], y1, a[1]], [b[0], y1, b[1]], 0.55);
  }
});

/** Dachgaube mit Fenster und Verdachung. */
const dormer = part((k: Kit, cx: number, y: number, z: number, w: number, h: number, trim: number, roof: number, metal: boolean) => {
  const g = k.g;
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const back = z - 1.6;
  g.use('putz', { tint: trim });
  if (k.plain) {
    g.box(x0, y, back, x1, y + h, z, 'kbt');
    k.pane(x0 + 0.15, y + 0.15, z + 0.01, w - 0.3, h - 0.3, 'wohnung', 0xf2ece0, 1, SASH.kreuz);
  } else {
    const hole = { x: x0 + 0.17, y: y + 0.16, w: w - 0.34, h: h - 0.34 };
    k.at(0, 0, z);
    wall(k, x0, x1, y, y + h, [hole]);
    windowUnit(k, hole, { wall: 'putz', wallTint: trim, frame: 0xf7f3ea, sash: 'kreuz', depth: 0.1, sill: false });
    k.pop();
    g.use('putz', { tint: trim }).quad([x0, y, back], [x0, y, z], [x0, y + h, z], [x0, y + h, back]).quad([x1, y, z], [x1, y, back], [x1, y + h, back], [x1, y + h, z]);
  }
  g.use(metal ? 'blechdach' : 'dachziegel', { tint: roof, metal: metal ? 0.35 : 0 });
  // Überstand; in der zweiten Reihe ohne, dort gibt es auch keine Untersicht
  const e = k.plain ? 0.02 : 0.12;
  const t = y + h;
  // Satteldach nach vorn, Stirn als Giebel
  g.quad([x0 - e, t, z + e], [cx, t + 0.46, z + e], [cx, t + 0.46, back], [x0 - e, t, back]);
  g.quad([cx, t + 0.46, z + e], [x1 + e, t, z + e], [x1 + e, t, back], [cx, t + 0.46, back]);
  if (!k.plain) {
    // Man schaut von unten herauf: Untersicht und Ortgangbretter des Überstands
    const u = 0.07;
    g.use('putz', { tint: trim });
    g.quad([cx, t + 0.46 - u, z + e], [x0 - e, t - u, z + e], [x0 - e, t - u, back], [cx, t + 0.46 - u, back], 0.6);
    g.quad([x1 + e, t - u, z + e], [cx, t + 0.46 - u, z + e], [cx, t + 0.46 - u, back], [x1 + e, t - u, back], 0.6);
    g.quad([x0 - e, t - u, z + e], [cx, t + 0.46 - u, z + e], [cx, t + 0.46, z + e], [x0 - e, t, z + e]);
    g.quad([cx, t + 0.46 - u, z + e], [x1 + e, t - u, z + e], [x1 + e, t, z + e], [cx, t + 0.46, z + e]);
    g.quad([x0 - e, t - u, back], [x0 - e, t - u, z + e], [x0 - e, t, z + e], [x0 - e, t, back]);
    g.quad([x1 + e, t - u, z + e], [x1 + e, t - u, back], [x1 + e, t, back], [x1 + e, t, z + e]);
  }
  g.use('putz', { tint: trim }).tri3([x0, t - 0.01, z + 0.02], [x1, t - 0.01, z + 0.02], [cx, t + (k.plain ? 0.46 : 0.4), z + 0.02]);
});

function chimney(k: Kit, x: number, y: number, z: number) {
  const g = k.g;
  g.use('ziegel', { tint: 0xf0e4dc }).block(x, y, z, 0.62, 1.75, 0.9, 'b');
  g.use('beton', { tint: 0xc9c0b2 }).block(x, y + 1.75, z, 0.76, 0.12, 1.04);
  if (k.plain) return;
  g.use('lack', { tint: 0xb4684a });
  // Kragen der Töpfe: 3 cm, nur aus der Nähe zu sehen
  for (const [dz, h] of [[-0.2, 0.44], [0.2, 0.36]] as const) g.lathe(x, y + 1.87, z + dz, k.far ? [[0.11, 0], [0.105, h]] : [[0.11, 0], [0.09, h - 0.04], [0.12, h]], 8);
}

interface SideStyle {
  /** Wandhöhe, Tiefe, Höhe des Erdgeschosses und eines Obergeschosses */
  H: number;
  D: number;
  HG: number;
  HF: number;
  floors: number;
  /** Schmuck: Farbe der Gesimse (fehlt = glatte Wand) */
  trim?: number;
  window: WindowStyle;
  /** Kaminzug aus Klinker */
  flue?: boolean;
  mural?: SignName;
  /** Ab dieser Höhe (m) genügen schlichte Fenster */
  fineTo?: number;
}

/** Fensterachsen der Seitenwand, gemessen von der Straße aus (m) */
const SIDE_AXES = [1.9, 4.6, 7.3];

/**
 * Seitenwände. Zwischen zwei Häusern sieht man höchstens den oberen Rand. Wo sie frei stehen (k.open), laufen
 * Sockel und Gesimse herum, es gibt Fenster und manchmal ein gemaltes Wandbild.
 */
const sides = part((k: Kit, W: number, o: SideStyle) => {
  const g = k.g;
  const { D, H, HG, HF } = o;
  const { wall: layer, wallTint: tint } = o.window;
  for (const s of [0, 1] as const) {
    // eigene Ebene: x läuft von außen gesehen nach rechts; die Straße liegt links (s = 1) oder rechts (s = 0)
    k.at(s * W, 0, s ? 0 : -D, s ? Math.PI / 2 : -Math.PI / 2);
    const at = (d: number, w: number) => (s ? d : D - d - w);
    const free = k.open[s];
    const art = free ? o.mural : undefined;
    const holes: Hole[] = [];
    for (let f = art ? 2 : free ? 0 : Math.max(0, o.floors - 1); f < o.floors; f++)
      for (const d of SIDE_AXES) if (d + 1.4 < D && (free || d < 6)) holes.push({ x: at(d, 1), y: HG + f * HF + 0.9, w: 1, h: 1.6 });
    const detail = free && !k.plain;
    g.use(layer, { tint });
    const cut = (h: Hole) => o.fineTo === undefined || h.y <= o.fineTo;
    wall(k, 0, D, 0, H, detail ? holes.filter(cut) : []);
    for (const h of holes)
      if (detail && !cut(h)) k.simple(() => windowUnit(k, h, o.window));
      else (detail ? windowUnit : plainWindow)(k, h, o.window);
    if (art) {
      // Wandbild über zwei Geschosse, gerahmt von einer schmalen Leiste
      const h = 2 * HF - 0.75;
      const w = Math.min(D - 2.6, h * signRect(art).aspect);
      const x = at(1.1, w);
      const y = HG + 0.45;
      k.board(art, x, y, 0.025, w, h, 0);
      g.use('quader', { tint: o.trim ?? 0xe6dac6 });
      for (const q of [y - 0.1, y + h]) g.box(x - 0.1, q, 0, x + w + 0.1, q + 0.1, 0.06, k.far ? 'klr' : 'k');
      for (const q of [x - 0.1, x + w]) g.box(q, y, 0, q + 0.1, y + h, 0.06, 'ktb');
      // Strahler am oberen Rand
      for (const q of [0.25, 0.75]) signLamp(k, x + w * q, y + h + 0.15);
    }
    if (free) {
      if (o.flue) {
        const x = at(D - 1.25, 0.8);
        g.use('ziegel', { tint: 0xf0e0d4 }).box(x, HG + 0.1, 0, x + 0.8, H, 0.2, 'kb', 0.85);
        g.use('quader', { tint: o.trim ?? 0xe6dac6 }).box(x - 0.08, HG + 0.1, 0, x + 0.88, HG + 0.34, 0.28, k.far ? 'kt' : 'k', 0.7);
      }
      if (o.trim !== undefined) {
        g.use('quader', { tint: o.trim });
        g.box(0, HG - 0.18, 0, D, HG + 0.1, 0.12, 'k', 0.75);
        g.box(0, H - 0.42, 0, D, H - 0.16, 0.1, 'k', 0.8).box(0, H - 0.16, 0, D, H, 0.22, 'k', 0.8);
      }
      if (!k.plain) g.use('beton', { tint: 0xa89f92 }).box(0, 0, 0, D, 0.45, 0.07, 'kb', 0.6);
    }
    k.pop();
  }
});

export interface LoftOptions {
  floors: number;
  tint?: number;
  shops?: readonly ShopStyle[];
  steel?: number;
  tank?: boolean;
  depth?: number;
  /** Ab diesem Obergeschoss genügen schlichte Fenster (hohe Häuser) */
  fine?: number;
}

/** Backstein-Speicher: Pfeiler, große Stahlfenster, Klinkerbögen, Wassertank. */
export const loft = part((k: Kit, W: number, o: LoftOptions): number => {
  const g = k.g;
  const brick = { tint: o.tint ?? 0xffffff };
  const steel = o.steel ?? 0x2c3236;
  const HG = 4.2;
  const HF = 3.45;
  const H = HG + o.floors * HF;
  const D = o.depth ?? 11;
  const bays = Math.max(2, Math.round(W / 3.7));
  const bw = W / bays;
  const pw = 0.66;
  const out = 0.16;
  // Felder zwischen den Pfeilern
  const holes: Hole[] = [];
  for (let b = 0; b < bays; b++) {
    for (let f = 0; f < o.floors; f++) holes.push({ x: b * bw + pw / 2 + 0.22, y: HG + f * HF + 0.72, w: bw - pw - 0.44, h: 2.1 });
    holes.push({ x: b * bw + pw / 2 + 0.05, y: 0, w: bw - pw - 0.1, h: 3.45 });
  }
  g.use('ziegel', brick);
  const cut = (h: Hole) => o.fine === undefined || h.y < HG + o.fine * HF;
  wall(k, 0, W, 0, H + 0.6, holes.filter(cut));
  for (const h of holes) {
    if (h.y === 0) continue;
    const style: WindowStyle = { wall: 'ziegel', wallTint: brick.tint, frame: steel, sash: 'gitter', kind: 'buero', depth: 0.24, curtain: 0xe6e0d4, sill: true, trim: undefined };
    if (cut(h)) windowUnit(k, h, style);
    else k.simple(() => windowUnit(k, h, style));
    // Bogen aus hochkant gestellten Klinkern, Kämpfersteine
    const n = k.far ? 4 : 7;
    const yb = h.y + h.h;
    g.use('ziegel', { tint: 0xf2d9c8, turn: true });
    for (let i = 0; i < n; i++) {
      const a = h.x - 0.12 + ((h.w + 0.24) * i) / n;
      const b = h.x - 0.12 + ((h.w + 0.24) * (i + 1)) / n;
      const q = (t: number) => 0.13 * (1 - (((t - h.x + 0.12) / (h.w + 0.24)) * 2 - 1) ** 2);
      g.quad([a, yb, 0.05], [b, yb, 0.05], [b, yb + 0.26 + q(b), 0.05], [a, yb + 0.26 + q(a), 0.05]);
      if (k.far) continue;
      g.quad([b, yb, 0.05], [a, yb, 0.05], [a, yb, 0], [b, yb, 0], 0.6);
      g.quad([a, yb + 0.26 + q(a), 0.05], [b, yb + 0.26 + q(b), 0.05], [b, yb + 0.26 + q(b), 0], [a, yb + 0.26 + q(a), 0]);
    }
    const kt = k.far ? 'ktb' : 'k';
    g.use('quader', { tint: 0xe6dac6 }).box(h.x - 0.24, yb - 0.02, 0, h.x - 0.02, yb + 0.3, 0.08, kt).box(h.x + h.w + 0.02, yb - 0.02, 0, h.x + h.w + 0.24, yb + 0.3, 0.08, kt);
  }
  // Erdgeschoss: Läden
  const shops = o.shops ?? [];
  for (let b = 0; b < bays; b++) {
    const x = b * bw + pw / 2 + 0.05;
    const w = bw - pw - 0.1;
    g.use('ziegel', brick);
    reveal(k, { x, y: 0, w, h: 3.45 }, 0.16, true);
    shopfront(k, x, w, 3.45, shops.length ? { ...shops[b % shops.length] } : { sign: 'rad', frame: steel });
  }
  // Pfeiler vor der Wand
  g.use('ziegel', brick);
  for (let b = 0; b <= bays; b++) {
    const c = b * bw;
    const a = Math.max(0, c - pw / 2);
    const e = Math.min(W, c + pw / 2);
    g.box(a, 0, 0, e, H + 0.1, out, 'kbt', 0.65);
    g.use('quader', { tint: 0xe6dac6 });
    g.bevel(a - 0.03, 0, 0, e + 0.03, 0.55, out + 0.05, 0.025, 'kb', 0.65);
    g.bevel(a - 0.03, HG - 0.42, 0, e + 0.03, HG - 0.16, out + 0.05, 0.025, k.far ? 'kt' : 'k');
    // Zuganker
    g.use('lack', { tint: 0x33302e });
    for (let f = 1; f <= o.floors; f++) {
      const y = HG + f * HF - 0.1;
      const m = (a + e) / 2;
      if (k.far) g.quad([m - 0.09, y - 0.09, out + 0.02], [m + 0.09, y - 0.09, out + 0.02], [m + 0.09, y + 0.09, out + 0.02], [m - 0.09, y + 0.09, out + 0.02]);
      else g.at(m, y, out, 0).lathe(0, -0.02, 0.02, [[0.001, 0], [0.1, 0.002], [0.1, 0.03], [0.001, 0.04]], 8).pop();
    }
    g.use('ziegel', brick);
  }
  // Gurt und Traufe aus versetzten Klinkern
  g.use('quader', { tint: 0xe6dac6 }).strip(0, W, [[0, HG - 0.16], [out + 0.04, HG - 0.12], [out + 0.07, HG - 0.02], [0, HG + 0.06]], { caps: true, ao: [0.6, 0.8, 1, 1] });
  g.use('ziegel', brick);
  g.box(0, H + 0.1, 0, W, H + 0.34, out + 0.02, 'k', 0.8);
  for (let i = 0, m = Math.round(W / 0.42); i < m; i++) g.box((W * (i + 0.5)) / m - 0.09, H + 0.34, 0, (W * (i + 0.5)) / m + 0.09, H + 0.52, out + 0.12, 'kt', 0.6);
  g.box(0, H + 0.52, -0.3, W, H + 1.15, out + 0.14, '', 0.7);
  g.use('quader', { tint: 0xe6dac6 }).box(-0.04, H + 1.15, -0.36, W + 0.04, H + 1.27, out + 0.22, '', 0.8);
  g.use('kies', { tint: 0xaaa296 }).quad([0, H + 0.62, -0.3], [W, H + 0.62, -0.3], [W, H + 0.62, -D], [0, H + 0.62, -D]);
  sides(k, W, { H: H + 0.62, D, HG, HF, floors: o.floors, trim: 0xe6dac6, window: { wall: 'ziegel', wallTint: brick.tint, frame: steel, sash: 'gitter', kind: 'buero', curtain: 0xe6e0d4, trim: 0xe6dac6, lintel: 'flach' }, ...(o.fine === undefined ? {} : { fineTo: HG + o.fine * HF }) });
  if (o.tank) waterTank(k, W * k.r(0.3, 0.7), H + 0.6, -4.2);
  else {
    // Sheddach mit Oberlicht
    for (let i = 0; i < 2; i++) {
      const a = W * (0.12 + i * 0.42);
      const b = a + W * 0.34;
      g.use('blechdach', { tint: 0x7c868c, metal: 0.4 });
      g.quad([a, H + 0.6, -5.4], [b, H + 0.6, -5.4], [b, H + 2.4, -3.0], [a, H + 2.4, -3.0]);
      g.quad([a, H + 0.6, -3.0], [b, H + 0.6, -3.0], [b, H + 2.4, -3.0], [a, H + 2.4, -3.0]);
      k.pane(a + 0.15, H + 0.8, -2.98, b - a - 0.3, 1.45, 'buero', 0xe6e0d4, 1, SASH.stahlGitter);
    }
  }
  return H + 1.3;
});

function waterTank(k: Kit, x: number, y: number, z: number) {
  const g = k.g;
  g.use('lack', { tint: 0x4a3a30 });
  const leg = 1.0;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.rod([x + a * leg, y, z + b * leg], [x + a * leg * 0.85, y + 1.9, z + b * leg * 0.85], 0.06, 5);
  for (const s of [-1, 1]) g.rod([x - leg, y + 0.1, z + s * leg], [x + leg * 0.85, y + 1.8, z + s * leg * 0.85], 0.03, 4).rod([x + leg, y + 0.1, z + s * leg], [x - leg * 0.85, y + 1.8, z + s * leg * 0.85], 0.03, 4);
  g.use('holz', { tint: 0xb58d68, turn: true }).lathe(x, y + 1.9, z, [[0.001, 0], [1.25, 0], [1.3, 0.1], [1.22, 2.3]], 18, { aoLow: 0.7 });
  g.use('blechdach', { tint: 0x8c6a55, metal: 0.2 }).lathe(x, y + 4.2, z, [[1.15, 0], [1.42, 0], [0.7, 0.62], [0.02, 0.95]], 18);
  g.use('metall', { metal: 1, tint: 0x77706a });
  for (const q of [0.35, 1.1, 1.85]) g.lathe(x, y + 1.9 + q, z, [[1.3 - q * 0.03, 0], [1.3 - q * 0.03, 0.05]], 18);
}

export interface ModernOptions {
  floors: number;
  tint?: number;
  wood?: number;
  shops?: readonly ShopStyle[];
  depth?: number;
}

/** Moderner Wohnbau: helle Bänder, raumhohe Fenster, Holzlamellen, Loggien, Dachgarten. */
export const modern = part((k: Kit, W: number, o: ModernOptions): number => {
  const g = k.g;
  const HG = 4.0;
  const HF = 3.1;
  const H = HG + o.floors * HF;
  const D = o.depth ?? 10;
  const white = { tint: o.tint ?? 0xf4f0e8 };
  const wood = { tint: o.wood ?? 0xc58d5a, turn: true };
  const alu = { tint: 0x33373b, gloss: 0.4 };
  // Erdgeschoss: Glasfront, zurückgesetzt, schlanke Stützen
  const shops = o.shops ?? [];
  const back = -0.7;
  g.use('platten', { tint: 0xcfc7bb }).quad([0, 0.01, 0], [W, 0.01, 0], [W, 0.01, back], [0, 0.01, back], [0.8, 0.8, 0.5, 0.5]);
  g.use('beton', { tint: 0xd8d2c8 }).quad([0, HG - 0.35, back], [W, HG - 0.35, back], [W, HG - 0.35, 0], [0, HG - 0.35, 0], [0.4, 0.4, 0.6, 0.6]);
  const ns = Math.max(1, shops.length);
  k.at(0, 0, back);
  for (let i = 0; i < ns; i++) {
    const a = (W * i) / ns + 0.2;
    const w = W / ns - 0.4;
    shopfront(k, a, w, HG - 0.4, shops[i] ?? { sign: 'mode', frame: 0x33373b });
    g.use('beton', white).box(a - 0.2, 0, -0.1, a, HG - 0.3, 0.02, 'kb', 0.6).box(a + w, 0, -0.1, a + w + 0.2, HG - 0.3, 0.02, 'kb', 0.6);
  }
  k.pop();
  g.use('beton', white);
  for (let i = 1; i < ns; i++) g.lathe((W * i) / ns, 0, -0.22, [[0.17, 0], [0.17, HG - 0.35]], 14, { aoLow: 0.6 });
  // An den Enden tragen Wandscheiben: Dort sieht man unter dem Vordach hindurch auf die Seitenwand
  g.box(0, 0, back, 0.2, HG - 0.35, 0, 'kbtl', 0.6).box(W - 0.2, 0, back, W, HG - 0.35, 0, 'kbtr', 0.6);
  // Geschosse
  const n = Math.max(3, Math.round(W / 2.0));
  const cw = W / n;
  for (let f = 0; f < o.floors; f++) {
    const y = HG + f * HF;
    // Deckenband
    g.use('putz', white).bevel(-0.04, y - 0.36, -0.5, W + 0.04, y + 0.06, 0.14, 0.02, 'k', 0.8);
    // Eckprofile
    g.box(0, y + 0.06, -0.12, 0.06, y + HF - 0.36, 0, 'kbtl').box(W - 0.06, y + 0.06, -0.12, W, y + HF - 0.36, 0, 'kbtr');
    const loggia = new Set<number>();
    const lg = (f * 2 + 1) % n;
    loggia.add(lg).add((lg + 1) % n === 0 ? lg - 1 : lg + 1);
    for (let i = 0; i < n; i++) {
      const x0 = i * cw;
      const x1 = x0 + cw;
      const y0 = y + 0.06;
      const y1 = y + HF - 0.36;
      if (loggia.has(i)) {
        const zb = -1.25;
        k.at(0, 0, zb);
        glassWall(k, x0 + 0.02, x1 - 0.02, y0, y1, alu);
        k.pop();
        g.use('putz', { tint: 0xe9e2d6 });
        // Wange zum Nachbarfeld; ihre Kante steht vor dessen Glas
        if (!loggia.has(i - 1)) g.quad([x0, y0, 0], [x0, y0, zb], [x0, y1, zb], [x0, y1, 0], [0.85, 0.5, 0.5, 0.85]);
        if (!loggia.has(i - 1) && i) g.box(x0 - 0.06, y0, -0.12, x0, y1, 0, 'kbtr');
        if (!loggia.has(i + 1)) g.quad([x1, y0, zb], [x1, y0, 0], [x1, y1, 0], [x1, y1, zb], [0.5, 0.85, 0.85, 0.5]);
        if (!loggia.has(i + 1) && i < n - 1) g.box(x1, y0, -0.12, x1 + 0.06, y1, 0, 'kbtl');
        g.quad([x0, y1, zb], [x1, y1, zb], [x1, y1, 0], [x0, y1, 0], [0.4, 0.4, 0.65, 0.65]);
        g.use('holz', { tint: 0xb98f68 }).quad([x0, y0, 0.1], [x1, y0, 0.1], [x1, y0, zb], [x0, y0, zb], [0.9, 0.9, 0.55, 0.55]);
        k.pane(x0, y0 + 0.04, 0.1, cw, 0.92, 'glas', 0xcfe2e2, 1);
        g.use('metall', { metal: 1, gloss: 0.3, tint: 0xc4c8cc }).box(x0, y0 + 0.96, 0.07, x1, y0 + 1.0, 0.13, 'lr');
        if (k.chance(0.7)) {
          const px = x0 + cw * k.r(0.25, 0.75);
          g.use('lack', { tint: k.pick([0xd8d2c6, 0x8c5a3c, 0x40464a]) }).lathe(px, y0, -0.35, k.far ? [[0.15, 0], [0.2, 0.36]] : [[0.15, 0], [0.2, 0.36], [0.17, 0.38], [0.16, 0.33]], 10);
          for (let q = 0; q < 3; q++) {
            const a = q * 1.05 + k.r(0, 1);
            k.card(k.chance(0.5) ? 'farn' : 'lindeB', [px, y0 + 0.82, -0.35], [Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46], [0, 0.46, 0], [0, 0.6, 0.8], 0xffffff, [0.55, 0.55, 1, 1], 0.15, 0.7);
          }
        }
      } else if ((i + f) % 3 === 0) {
        // Holzlamellen
        g.use('holz', wood);
        g.quad([x0, y0, -0.02], [x1, y0, -0.02], [x1, y1, -0.02], [x0, y1, -0.02], 0.7);
        // in der Ferne halb so viele, dafür doppelt so breit
        const m = Math.round(cw / 0.17 / (k.far ? 2 : 1));
        const b = k.far ? 0.075 : 0.035;
        for (let q = 0; q < m; q++) g.box(x0 + (cw * (q + 0.5)) / m - b, y0, -0.02, x0 + (cw * (q + 0.5)) / m + b, y1, 0.07, 'kbt', 0.9);
      } else glassWall(k, x0, x1, y0, y1, alu);
    }
  }
  // Attika und Dachgarten
  g.use('putz', white).bevel(-0.04, H - 0.36, -0.5, W + 0.04, H + 0.5, 0.14, 0.02, '', 0.8);
  g.use('holz', { tint: 0xb98f68 }).quad([0, H, -0.5], [W, H, -0.5], [W, H, -D], [0, H, -D]);
  k.pane(0.1, H + 0.5, 0.04, W - 0.2, 0.55, 'glas', 0xcfe2e2, 1);
  for (let i = 0; i < 6; i++)
    k.own(() => {
      const px = W * ((i + 0.5) / 6) + k.r(-0.4, 0.4);
      const s = k.r(0.7, 1.15);
      for (let q = 0; q < (k.far ? 2 : 3); q++) {
        const a = q * (k.far ? 1.5 : 1.05) + k.r(0, 1);
        k.card(k.pick(['lindeA', 'lindeB', 'farn'] as const), [px, H + 0.45 + s * 0.7, -1.3], [Math.cos(a) * s, 0, Math.sin(a) * s * 0.7], [0, s, 0], [0, 0.6, 0.8], k.pick([0xffffff, 0xe6f0c8]), [0.6, 0.6, 1, 1], 0.3, 0.9);
      }
    });
  // Pergola
  g.use('holz', { tint: 0xa8784c });
  const px0 = W * 0.55;
  const px1 = W * 0.92;
  for (const px of [px0, px1]) for (const z of [-2, -4.6]) g.box(px - 0.06, H, z - 0.06, px + 0.06, H + 2.6, z + 0.06, k.far ? 'bt' : 'b');
  for (let i = 0; i < 9; i++) g.box(px0 - 0.2, H + 2.6, -1.8 - i * 0.36, px1 + 0.2, H + 2.72, -1.74 - i * 0.36, k.far ? 'kt' : '');
  sides(k, W, { H, D, HG, HF, floors: o.floors, trim: white.tint, window: { wall: 'putz', wallTint: white.tint, frame: alu.tint, sash: 'voll', curtain: 0xf3eee4, sill: true } });
  return H + 2;
});

/** Raumhohe Verglasung zwischen zwei Deckenbändern: zwei Flügel, ein Zimmer. */
const glassWall = part((k: Kit, x0: number, x1: number, y0: number, y1: number, alu: { tint: number; gloss: number }) => {
  const g = k.g;
  const w = x1 - x0;
  const mx = x0 + w * 0.5;
  const d = 0.12;
  const room = { x: x0, y: y0, w, h: y1 - y0, seed: k.rng() };
  g.use('lack', alu);
  if (k.far) {
    // Riegel oben und unten zeichnet das Glas, die Pfosten stehen davor
    k.pane(x0, y0, -d + 0.05, w, y1 - y0, 'wohnung', 0xf3eee4, 0.88, SASH.stahlZwei, room);
    g.box(x0, y0, -d, x0 + 0.05, y1, -0.02, 'kbtl').box(x1 - 0.05, y0, -d, x1, y1, -0.02, 'kbtr');
    g.box(mx - 0.03, y0, -d, mx + 0.03, y1, -0.03, 'kbt');
    return;
  }
  g.box(x0, y0, -d, x0 + 0.05, y1, -0.02, 'kbtl').box(x1 - 0.05, y0, -d, x1, y1, -0.02, 'kbtr');
  g.box(x0, y1 - 0.05, -d, x1, y1, -0.02, 'ktlr', 0.7).box(x0, y0, -d, x1, y0 + 0.05, -0.02, 'kblr');
  g.box(mx - 0.03, y0 + 0.05, -d, mx + 0.03, y1 - 0.05, -0.03, 'kbt');
  k.pane(x0, y0, -d + 0.03, w, y1 - y0, 'wohnung', 0xf3eee4, 0.85, SASH.ohne, room);
});

/** Café-Pavillon: Holzrahmen, viel Glas, Gründach; lässt Sonne auf die Straße. */
export const pavilion = part((k: Kit, W: number, sign: SignName, frame: number = 0x2f4a40): number => {
  const g = k.g;
  const H = 3.7;
  const D = 6;
  const n = Math.max(2, Math.round(W / 2.6));
  const cw = W / n;
  g.use('beton', { tint: 0xb7aea1 }).bevel(-0.15, 0, -D, W + 0.15, 0.18, 0.25, 0.02, 'b', 0.7);
  const room = { x: 0, y: 0.1, w: Math.min(W, 7.9), h: H - 0.6, seed: k.rng() };
  for (let i = 0; i < n; i++) {
    const a = i * cw;
    k.pane(a + 0.08, 0.7, -0.06, cw - 0.16, H - 1.3, 'cafe', 0xffffff, 0.95, SASH.ohne, room);
    g.use('holz', { tint: frame, turn: true });
    g.box(a + 0.08, 0.18, -0.08, a + cw - 0.08, 0.7, 0.0, 'kb', 0.7);
    g.box(a + cw * 0.5 - 0.025, 0.7, -0.08, a + cw * 0.5 + 0.025, H - 0.6, -0.02, 'kbt');
    g.box(a + 0.08, 2.35, -0.08, a + cw - 0.08, 2.41, -0.02, k.far ? 'ktblr' : 'k');
  }
  g.use('holz', { tint: frame });
  for (let i = 0; i <= n; i++) g.bevel(i * cw - 0.09, 0.18, -0.12, i * cw + 0.09, H - 0.5, 0.08, 0.015, 'bt', 0.7);
  // Dach mit Überstand
  g.use('holz', { tint: 0xb98a5e }).bevel(-0.5, H - 0.55, -D, W + 0.5, H - 0.22, 0.95, 0.03, '', 0.6);
  g.use('blechdach', { tint: 0x5f6a66, metal: 0.4 }).box(-0.54, H - 0.22, -D, W + 0.54, H - 0.1, 0.99, 'b');
  g.use('gras', { tint: 0xf0f4d8 }).quad([-0.45, H - 0.08, 0.9], [W + 0.45, H - 0.08, 0.9], [W + 0.45, H - 0.08, -D], [-0.45, H - 0.08, -D]);
  g.use('putz', { tint: 0xeee2cc }).box(0, 0.18, -D, W, H - 0.5, -D + 3.2, 'bt', 0.7);
  k.board(sign, W / 2 - 1.7, H - 0.1, 0.9, 3.4, 0.42, 0.5);
  for (let i = 0; i < 9; i++) {
    const px = k.r(-0.2, W + 0.2);
    k.card('gras', [px, H + 0.12, k.r(-3, 0.6)], [0.42, 0, k.r(-0.2, 0.2)], [0, 0.24, 0], [0, 1, 0.2], k.pick([0xffffff, 0xf4e8b0]), [0.6, 0.6, 1, 1], 0.3, 0.8);
  }
  return H;
});
