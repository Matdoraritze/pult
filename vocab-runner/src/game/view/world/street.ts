// Straßenraum: Gleisbetten, Gehwege, Laternen, Bänke, Räder, Autos, Haltestellen … Alles in Abschnittskoordinaten:
// x quer (−links, +rechts), y hoch, z nach hinten negativ (Strecke t = −z).
import { STREET_LAMP } from '../../config';
import { mat4, type P2, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import type { SignName } from './signs';
import { bush, linden, treePit } from './nature';
import { awning } from './facades';

const ROT = mat4.rotX(Math.PI / 2);

export const L = 24;
export const LANES = [-2.5, 0, 2.5] as const;
export const GAUGE = 0.72;
export const WALK_Y = 0.2;
/** Fahrbahnrand, Bordstein, Hausfront */
export const EDGE = 4.15;
export const FRONT = 7.95;

// ---------------------------------------------------------------- Gleise

/** Rillenschiene, bündig im Pflaster. */
export function groovedRails(k: Kit, t0: number, t1: number) {
  const g = k.g;
  for (const l of LANES)
    for (const s of [-1, 1]) {
      const x = l + s * GAUGE;
      g.use('metall', { metal: 0.6, gloss: 0.15, tint: 0xe4ddd2 });
      g.extrude([[x + 0.05, -0.004], [x + 0.041, 0.016], [x - 0.041, 0.016], [x - 0.05, -0.004]], -t1, -t0);
      // Rille auf der Innenseite
      g.use('lack', { tint: 0x4e4742 });
      const i = x - s * 0.07;
      g.quad([i - 0.024, 0.004, -t0], [i + 0.024, 0.004, -t0], [i + 0.024, 0.004, -t1], [i - 0.024, 0.004, -t1], 0.6);
      if (k.far) continue;
      g.use('metall', { metal: 1, gloss: 0.1, tint: 0x8d8078 });
      const o = i - s * 0.036;
      g.quad([o - 0.014, 0.012, -t0], [o + 0.014, 0.012, -t0], [o + 0.014, 0.012, -t1], [o - 0.014, 0.012, -t1]);
    }
}

/** Vignolschiene auf Schwellen: Kopf blank gefahren, Steg und Fuß rostig. */
export function openRails(k: Kit, t0: number, t1: number, y = 0) {
  const g = k.g;
  const top = y + 0.15;
  for (const l of LANES)
    for (const s of [-1, 1]) {
      const x = l + s * GAUGE;
      g.use('metall', { metal: 0.8, gloss: 0.3, tint: 0xe9e4dc });
      g.extrude([[x + 0.036, top - 0.012], [x + 0.028, top], [x - 0.028, top], [x - 0.036, top - 0.012]], -t1, -t0, { smooth: 50 });
      g.use('lack', { tint: 0x63483a });
      // Stirn: Am Anfang der offenen Strecke blickt man auf das Ende der Schiene
      g.quad([x - 0.036, y, -t0], [x + 0.036, y, -t0], [x + 0.036, top, -t0], [x - 0.036, top, -t0], 0.8);
      if (k.far) {
        g.quad([x - 0.036, y, -t0], [x - 0.036, top - 0.012, -t0], [x - 0.036, top - 0.012, -t1], [x - 0.036, y, -t1], 0.7);
        g.quad([x + 0.036, top - 0.012, -t0], [x + 0.036, y, -t0], [x + 0.036, y, -t1], [x + 0.036, top - 0.012, -t1], 0.7);
        continue;
      }
      const foot = (q: number): P2[] => [[x + q * 0.07, y + 0.004], [x + q * 0.064, y + 0.022], [x + q * 0.014, y + 0.04], [x + q * 0.012, top - 0.05], [x + q * 0.036, top - 0.036], [x + q * 0.036, top - 0.012]];
      g.extrude(foot(1), -t1, -t0, { smooth: 40, ao: [0.4, 0.55, 0.5, 0.6, 0.9, 1] });
      g.extrude(foot(-1).reverse(), -t1, -t0, { smooth: 40, ao: [1, 0.9, 0.6, 0.5, 0.55, 0.4] });
    }
}

/** Schwellen mit Schienenbefestigung. */
export function sleepers(k: Kit, t0: number, t1: number, y: number, kind: 'beton' | 'holz' = 'beton') {
  const g = k.g;
  const step = 0.6;
  for (let t = t0 + step / 2; t < t1; t += step) {
    for (const l of LANES) {
      const j = kind === 'holz' ? k.r(-0.03, 0.03) : 0;
      g.use(kind, { tint: kind === 'holz' ? k.pick([0x8f7a68, 0x7d6b5c, 0x9a8674]) : 0xbdb5aa, turn: false });
      if (k.far) {
        // Oberseite und die dem Läufer zugewandte Kante
        g.box(l - 1.12 + j, y - 0.045, -t - 0.12, l + 1.12 + j, y, -t + 0.12, 'bklr', 0.72);
        continue;
      }
      g.box(l - 1.12 + j, y - 0.09, -t - 0.12, l + 1.12 + j, y, -t + 0.12, 'bk', 0.55);
      g.use('lack', { tint: 0x6a5140 });
      for (const s of [-1, 1]) {
        const x = l + s * GAUGE;
        g.box(x - 0.13, y, -t - 0.07, x + 0.13, y + 0.018, -t + 0.07, 'bk', 0.7);
        for (const q of [-1, 1]) g.box(x + q * 0.1 - 0.018, y + 0.018, -t - 0.02, x + q * 0.1 + 0.018, y + 0.05, -t + 0.02, 'bk');
      }
    }
  }
}

/** Schotterbett mit leichten Buckeln. */
export function ballast(k: Kit, t0: number, t1: number, x0 = -EDGE, x1 = EDGE, y = -0.035) {
  const g = k.g;
  g.use('schotter');
  if (k.far) {
    g.quad([x0, y, -t0], [x1, y, -t0], [x1, y, -t1], [x0, y, -t1], 0.9);
    return;
  }
  const nz = Math.round((t1 - t0) / 1.2);
  // Mulden unter den Schwellen, Hügel zwischen den Gleisen
  g.grid(12, nz, (u, v) => {
    const x = x0 + (x1 - x0) * u;
    const near = Math.min(...LANES.map((l) => Math.abs(x - l)));
    const hump = 0.05 * Math.max(0, near - 0.95);
    const n = v === 0 || v === 1 ? 0 : (Math.sin(x * 7.1 + v * 91) + Math.sin(x * 3.3 - v * 57)) * 0.007;
    return [x, y + hump + n, -t0 - (t1 - t0) * v];
  }, (u) => (u < 0.02 || u > 0.98 ? 0.6 : 0.95));
}

/** Pflasterstraße mit Gleisen: Platten im Gleis, Kleinpflaster dazwischen, Rinnen am Rand. */
export function streetBed(k: Kit, t0 = 0, t1 = L) {
  const g = k.g;
  const strip = (x0: number, x1: number, y = 0, ao0 = 1, ao1 = 1) => g.quad([x0, y, -t0], [x1, y, -t0], [x1, y, -t1], [x0, y, -t1], [ao0, ao1, ao1, ao0]);
  const w = GAUGE + 0.13;
  g.use('pflaster', { tint: 0xcfc7bd });
  strip(-EDGE + 0.32, -2.5 - w);
  strip(-2.5 + w, -w);
  strip(w, 2.5 - w);
  strip(2.5 + w, EDGE - 0.32);
  g.use('platten', { tint: 0xbfb8ae });
  for (const l of LANES) strip(l - w, l + w, 0.002);
  // Rinne
  g.use('beton', { tint: 0x9c968e });
  strip(-EDGE, -EDGE + 0.32, -0.012, 0.55, 0.85);
  strip(EDGE - 0.32, EDGE, -0.012, 0.85, 0.55);
  if (!k.far)
    for (const l of LANES) {
      // Fugen zwischen den Gleisplatten
      g.use('lack', { tint: 0x4a443e });
      for (let t = t0 + 1; t < t1; t += 2) g.quad([l - w, 0.004, -t + 0.012], [l + w, 0.004, -t + 0.012], [l + w, 0.004, -t - 0.012], [l - w, 0.004, -t - 0.012], 0.6);
    }
  groovedRails(k, t0, t1);
}

/** Gehweg mit Bordstein, Plattenbahn und Pflasterstreifen. */
export function sidewalk(k: Kit, side: number, t0 = 0, t1 = L, front = FRONT) {
  const g = k.g;
  const s = side;
  const y = WALK_Y;
  const q = (x0: number, x1: number, yy: number, a0 = 1, a1 = 1) => {
    // Viereck immer von links nach rechts (gesehen in Laufrichtung)
    const lo = Math.min(s * x0, s * x1);
    const hi = Math.max(s * x0, s * x1);
    const [l, r] = s > 0 ? [a0, a1] : [a1, a0];
    g.quad([lo, yy, -t0], [hi, yy, -t0], [hi, yy, -t1], [lo, yy, -t1], [l, r, r, l]);
  };
  // Bordstein mit Fase
  g.use('beton', { tint: 0xd6d1c9 });
  const e = EDGE;
  if (s > 0) g.extrude([[e, y - 0.03], [e, -0.02]], -t1, -t0, { ao: [1, 0.55] });
  else g.extrude([[-e, -0.02], [-e, y - 0.03]], -t1, -t0, { ao: [0.55, 1] });
  if (!k.far) {
    const p: P2[] = s > 0 ? [[e + 0.03, y], [e, y - 0.03]] : [[-e, y - 0.03], [-e - 0.03, y]];
    g.extrude(p, -t1, -t0);
  }
  q(e + (k.far ? 0 : 0.03), e + 0.2, y);
  // Stirnseite: Der Abschnitt davor kann tiefer liegen oder eine schmalere Einfassung haben
  const lo = Math.min(s * e, s * (front + 0.5));
  g.quad([lo, -0.02, -t0], [lo + front + 0.5 - e, -0.02, -t0], [lo + front + 0.5 - e, y, -t0], [lo, y, -t0], [0.55, 0.55, 1, 1]);
  g.use('pflaster', { tint: 0xbdb5ab });
  q(e + 0.2, e + 0.72, y);
  g.use('platten', { tint: 0xd9d0c4 });
  q(e + 0.72, front - 0.42, y);
  g.use('pflaster', { tint: 0xd6cbbb });
  q(front - 0.42, front + 0.5, y, 0.95, 0.55);
  if (k.far) return;
  g.use('lack', { tint: 0x4a443e });
  for (let t = t0 + 0.5; t < t1; t += 1) {
    const lo = Math.min(s * e, s * (e + 0.2));
    g.quad([lo, y + 0.0015, -t + 0.006], [lo + 0.2, y + 0.0015, -t + 0.006], [lo + 0.2, y + 0.0015, -t - 0.006], [lo, y + 0.0015, -t - 0.006], 0.6);
  }
}

/** Zebrastreifen über Gleise und Fahrbahn mit abgesenktem Bord. */
export function crossing(k: Kit, t: number, w = 3) {
  const g = k.g;
  g.use('lack', { tint: 0xf4f1ea, gloss: 0 });
  for (let x = -3.7; x < 3.8; x += 0.94) g.quad([x, 0.018, -t + w / 2], [x + 0.48, 0.018, -t + w / 2], [x + 0.48, 0.018, -t - w / 2], [x, 0.018, -t - w / 2]);
}

export function manhole(k: Kit, x: number, y: number, z: number) {
  k.g.use('riffel', { metal: 0.8, tint: 0x8c8782 }).lathe(x, y, z, k.far ? [[0.355, 0.006], [0.001, 0.013]] : [[0.36, 0.004], [0.34, 0.012], [0.001, 0.013]], 18);
}

// ---------------------------------------------------------------- Möbel

/** Bogenlaterne: Mast am Bordstein, Leuchte über der Fahrbahn (STREET_LAMP). */
export function lamp(k: Kit, side: number, z: number, y = WALK_Y) {
  const g = k.g;
  const px = side * 4.62;
  const hx = side * STREET_LAMP.x;
  // Unterkante des Schirms, Ansatz des Bogens
  const hy = STREET_LAMP.y - 0.34;
  const by = hy + 0.26;
  const iron = { tint: 0x2f3a38, gloss: 0.42 };
  g.use('lack', iron);
  // Bogen mit Zierschnecke
  const arc = (n: number): P3[] => Array.from({ length: n + 1 }, (_, i) => [(px + hx) / 2 + Math.cos((i / n) * Math.PI) * (px - hx) * 0.5, by + Math.sin((i / n) * Math.PI) * 0.62, z]);
  const curl = (n: number): P3[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI * 2.6;
      const r = 0.2 * (1 - (i / n) * 0.8);
      return [px - side * (0.24 - Math.cos(a) * r), by - 0.08 + Math.sin(a) * r, z];
    });
  if (k.far) {
    g.lathe(px, y, z, [[0.19, 0], [0.135, 0.18], [0.14, 0.62], [0.066, 0.95], [0.046, by - y - 0.17]], 12, { aoLow: 0.5 });
    g.tube(arc(7), 0.034, 5, 0.026).tube(curl(7), 0.016, 3, 0.01);
    g.lathe(px, by - 0.22, z, [[0.05, 0], [0.07, 0.1], [0.036, 0.25], [0.001, 0.38]], 10, { smooth: 90 });
  } else {
    g.lathe(px, y, z, [[0.19, 0], [0.19, 0.1], [0.15, 0.16], [0.13, 0.55], [0.15, 0.6], [0.1, 0.68], [0.075, 0.95]], 12, { aoLow: 0.5 });
    g.lathe(px, y + 0.95, z, [[0.066, 0], [0.046, by - y - 1.12]], 10);
    for (const q of [1.6, 3.2, 4.8]) g.lathe(px, y + q, z, [[0.06, -0.03], [0.085, 0], [0.06, 0.03]], 10, { smooth: 90 });
    g.tube(arc(10), 0.034, 7, 0.026).tube(curl(12), 0.016, 5, 0.01);
    g.lathe(px, by - 0.22, z, [[0.05, 0], [0.075, 0.1], [0.03, 0.22], [0.045, 0.28], [0.001, 0.38]], 10, { smooth: 90 });
  }
  // Leuchtenkopf
  g.use('lack', iron);
  g.lathe(hx, hy, z, [[0.2, 0], [0.27, 0.03], [0.24, 0.1], [0.12, 0.22], [0.05, 0.3]], 12, { smooth: 60 });
  g.use('glatt', { tint: 0xffe3b4, emit: 0.42 });
  g.lathe(hx, hy, z, [[0.001, -0.13], [0.12, -0.11], [0.19, -0.03], [0.2, 0.01]], 12, { smooth: 90 });
}

/** Parkbank aus Holzlatten mit gusseisernen Wangen, Sitzrichtung zur Straße. */
export function bench(k: Kit, side: number, x: number, y: number, z: number, len = 1.7) {
  const g = k.g;
  k.at(x, y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  g.use('holz', { tint: 0xc98f58, gloss: 0.15 });
  const h = len / 2;
  if (k.far) {
    g.box(-h, 0.42, -0.19, h, 0.455, 0.25);
    for (let i = 0; i < 3; i++) g.box(-h, 0.56 + i * 0.12, -0.265 - i * 0.03, h, 0.655 + i * 0.12, -0.23 - i * 0.03, 'b');
    g.use('lack', { tint: 0x2b302e, gloss: 0.35 });
    for (const sx of [-h + 0.16, h - 0.16]) {
      g.tube([[sx, 0, 0.24], [sx, 0.41, 0.24]], 0.022, 4).tube([[sx, 0, -0.3], [sx, 0.4, -0.12]], 0.022, 4).tube([[sx, 0.4, -0.16], [sx, 0.92, -0.345]], 0.022, 4);
      g.tube([[sx, 0.62, -0.26], [sx, 0.66, 0.02], [sx, 0.44, 0.22]], 0.018, 4);
    }
  } else {
    for (let i = 0; i < 4; i++) g.bevel(-h, 0.42, -0.19 + i * 0.115, h, 0.455, -0.095 + i * 0.115, 0.008);
    for (let i = 0; i < 3; i++) {
      const yy = 0.56 + i * 0.12;
      const zz = -0.245 - i * 0.03;
      g.bevel(-h, yy, zz - 0.02, h, yy + 0.095, zz + 0.015, 0.008);
    }
    g.use('lack', { tint: 0x2b302e, gloss: 0.35 });
    for (const sx of [-h + 0.16, h - 0.16]) {
      g.tube([[sx, 0, 0.24], [sx, 0.22, 0.2], [sx, 0.41, 0.24], [sx, 0.41, -0.16], [sx, 0.62, -0.27], [sx, 0.92, -0.345]], 0.022, 6);
      g.tube([[sx, 0, -0.3], [sx, 0.2, -0.2], [sx, 0.4, -0.12]], 0.022, 6);
      g.tube([[sx, 0.62, -0.26], [sx, 0.66, 0.02], [sx, 0.62, 0.2], [sx, 0.44, 0.22]], 0.018, 6);
    }
  }
  k.pop();
}

/** Papierkorb. */
export function bin(k: Kit, x: number, y: number, z: number) {
  const g = k.g;
  g.use('lack', { tint: 0x33453f, gloss: 0.35 }).lathe(x, y, z, [[0.2, 0.08], [0.24, 0.14], [0.26, 0.8], [0.28, 0.84], [0.25, 0.88], [0.18, 0.86], [0.17, 0.6]], 14, { aoLow: 0.5 });
  g.use('metall', { metal: 1, tint: 0xcfcfd2 }).lathe(x, y, z, k.far ? [[0.262, 0.5], [0.262, 0.58]] : [[0.255, 0.5], [0.262, 0.52], [0.262, 0.56], [0.255, 0.58]], 14);
}

/** Briefkasten. */
export function mailbox(k: Kit, side: number, x: number, y: number, z: number) {
  const g = k.g;
  g.use('lack', { tint: 0x5a5d60 }).box(x - 0.05, y, z - 0.05, x + 0.05, y + 0.62, z + 0.05, 'bt', 0.6);
  g.use('lack', { tint: 0xf3b81f, gloss: 0.45 }).bevel(x - 0.17, y + 0.6, z - 0.24, x + 0.17, y + 1.22, z + 0.24, 0.035);
  g.use('lack', { tint: 0x26282a });
  const f = x - side * 0.172;
  if (!k.far) g.box(Math.min(f, f - side * 0.012), y + 1.02, z - 0.16, Math.max(f, f - side * 0.012), y + 1.06, z + 0.16);
}

export function hydrant(k: Kit, x: number, y: number, z: number) {
  const g = k.g;
  g.use('lack', { tint: 0xc8362b, gloss: 0.45 });
  g.lathe(x, y, z, [[0.17, 0], [0.17, 0.05], [0.115, 0.09], [0.11, 0.55], [0.14, 0.58], [0.14, 0.64], [0.1, 0.72], [0.04, 0.8], [0.03, 0.86], [0.001, 0.87]], 14, { aoLow: 0.5, smooth: 50 });
  g.tube([[x - 0.19, y + 0.44, z], [x + 0.19, y + 0.44, z]], 0.05, 8, 0.05, true);
  g.tube([[x, y + 0.4, z], [x, y + 0.4, z + 0.18]], 0.06, 8, 0.06, true);
}

/** Pflanzkübel mit Busch. */
export function planter(k: Kit, x: number, y: number, z: number, s = 0.42, blossom?: number) {
  const g = k.g;
  g.use('beton', { tint: 0xd8d0c4 }).lathe(x, y, z, [[s * 0.74, 0], [s, 0.46], [s * 1.06, 0.48], [s * 1.06, 0.56], [s * 0.93, 0.56], [s * 0.9, 0.48]], 16, { aoLow: 0.5 });
  g.use('erde').lathe(x, y + 0.49, z, [[s * 0.92, 0], [0.001, 0.03]], 10);
  bush(k, x, y + 0.42, z, s * 1.15, 0.72, undefined, blossom);
}

/** Poller mit Kugelkopf. */
export function bollard(k: Kit, x: number, y: number, z: number) {
  k.g.use('lack', { tint: 0x2b312f, gloss: 0.4 }).lathe(x, y, z, [[0.075, 0], [0.075, 0.08], [0.05, 0.12], [0.045, 0.78], [0.07, 0.8], [0.05, 0.84], [0.07, 0.9], [0.05, 0.97], [0.001, 0.99]], k.far ? 5 : 10, { smooth: 60, aoLow: 0.5 });
}

/** Litfaßsäule mit Plakaten. */
export function adPillar(k: Kit, x: number, y: number, z: number) {
  const g = k.g;
  g.use('beton', { tint: 0x9aa39c }).lathe(x, y, z, [[0.66, 0], [0.66, 0.22], [0.58, 0.28]], 22, { aoLow: 0.55 });
  g.use('putz', { tint: 0xeee8da }).lathe(x, y + 0.28, z, [[0.56, 0], [0.56, 2.5]], 22);
  g.use('blechdach', { tint: 0x7f9f92, metal: 0.2 }).lathe(x, y + 2.78, z, [[0.58, 0], [0.72, 0.03], [0.72, 0.1], [0.5, 0.28], [0.16, 0.44], [0.08, 0.62], [0.001, 0.8]], 22, { smooth: 60 });
  const posters: SignName[] = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  const n = 5;
  const o = Math.floor(k.r(0, 6));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    // in der Ferne ist die Säule eckig, die Plakate liegen dort etwas weiter außen
    const r = k.far ? 0.59 : 0.572;
    k.at(x, y + 0.62, z, a).bow(posters[(i + o) % 6], r, 0.62, 0.95, 0.12).pop();
    k.at(x, y + 1.62, z, a + 0.62).bow(posters[(i * 2 + o + 1) % 6], r, 0.62, 0.95, 0.12).pop();
  }
}

const BIKES = [0x2f6fd0, 0xd8482f, 0x26323a, 0x3e8e6e, 0xf0b43a, 0xe9e4d8];

/** Fahrrad, an z ausgerichtet. */
export const bicycle = part((k: Kit, x: number, y: number, z: number, rot: number, tint: number = k.pick(BIKES)) => {
  const g = k.g;
  k.at(x, y, z, rot);
  const r = 0.34;
  for (const wz of [-0.52, 0.52]) {
    const ring: P3[] = [];
    const m = k.far ? 9 : 16;
    for (let i = 0; i <= m; i++) ring.push([0, r + Math.cos((i / m) * Math.PI * 2) * r, wz + Math.sin((i / m) * Math.PI * 2) * r]);
    g.use('lack', { tint: 0x1d1f21, gloss: 0.1 }).tube(ring, 0.021, 5);
    if (k.far) continue;
    g.use('metall', { metal: 1, tint: 0xd8dadd });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      g.rod([0, r + Math.cos(a) * 0.32, wz + Math.sin(a) * 0.32], [0, r - Math.cos(a) * 0.32, wz - Math.sin(a) * 0.32], 0.004, 3);
    }
  }
  g.use('lack', { tint, gloss: 0.5 });
  const rear: P3 = [0, r, -0.52];
  const crank: P3 = [0, r - 0.04, -0.06];
  const seat: P3 = [0, 0.86, -0.22];
  const head: P3 = [0, 0.8, 0.32];
  const front: P3 = [0, r, 0.52];
  for (const [a, b] of [[rear, crank], [crank, seat], [seat, head], [crank, head], [rear, seat], [head, front]] as const) g.rod(a, b, 0.016, 5);
  g.rod(head, [0, 1.0, 0.27], 0.014, 5);
  g.use('metall', { metal: 1, tint: 0xcfd2d5 }).tube([[-0.25, 1.0, 0.12], [-0.2, 1.03, 0.25], [0, 1.0, 0.28], [0.2, 1.03, 0.25], [0.25, 1.0, 0.12]], 0.012, 5);
  g.use('lack', { tint: 0x5a3a26 }).bevel(-0.07, 0.88, -0.36, 0.07, 0.94, -0.1, 0.02);
  g.use('holz', { tint: 0xb98a5a }).box(-0.15, 0.72, 0.4, 0.15, 0.92, 0.62, 'b');
  k.pop();
});

export function bikeStand(k: Kit, x: number, y: number, z: number, n = 3) {
  const g = k.g;
  for (let i = 0; i < n; i++) {
    const zz = z - i * 0.78;
    g.use('metall', { metal: 1, tint: 0xb9bdc1 }).tube([[x - 0.32, y, zz], [x - 0.32, y + 0.7, zz], [x - 0.2, y + 0.82, zz], [x + 0.2, y + 0.82, zz], [x + 0.32, y + 0.7, zz], [x + 0.32, y, zz]], 0.022, 6);
    if (k.chance(0.8)) bicycle(k, x, y, zz + 0.1, Math.PI / 2 + k.r(-0.06, 0.06));
  }
}

/** Cafétisch mit Stühlen und Sonnenschirm. */
export function cafeSet(k: Kit, x: number, y: number, z: number, parasol = 0) {
  const g = k.g;
  g.use('lack', { tint: 0x2f3433, gloss: 0.3 }).lathe(x, y, z, [[0.2, 0], [0.2, 0.02], [0.03, 0.06], [0.03, 0.7]], 10);
  g.use('holz', { tint: 0xe0bb8a, gloss: 0.2 }).lathe(x, y + 0.7, z, [[0.33, 0], [0.34, 0.015], [0.34, 0.03], [0.001, 0.032]], 16);
  if (k.far) {
    g.use('glatt', { tint: 0xffffff, gloss: 0.7 }).block(x + 0.12, y + 0.73, z + 0.05, 0.09, 0.06, 0.09, 'bk').block(x - 0.13, y + 0.73, z - 0.08, 0.09, 0.06, 0.09, 'bk');
    for (const a of [0.2, 3.3]) {
      k.at(x + Math.sin(a) * 0.62, y, z + Math.cos(a) * 0.62, a + Math.PI);
      g.use('holz', { tint: 0xd9a066, gloss: 0.2 }).box(-0.2, 0.43, -0.19, 0.2, 0.46, 0.2).box(-0.19, 0.62, -0.235, 0.19, 0.86, -0.205);
      g.use('lack', { tint: 0x2f3433, gloss: 0.3 });
      for (const [a0, b0] of [[-0.17, -0.18], [0.17, -0.18], [-0.17, 0.17], [0.17, 0.17]]) g.rod([a0, b0 < 0 ? 0.84 : 0.43, b0], [a0 * 1.1, 0, b0 * 1.15], 0.012, 3);
      k.pop();
    }
  } else {
    g.use('glatt', { tint: 0xffffff, gloss: 0.7 }).lathe(x + 0.12, y + 0.73, z + 0.05, [[0.06, 0], [0.065, 0.006], [0.025, 0.012], [0.04, 0.07], [0.035, 0.07], [0.03, 0.03]], 10).lathe(x - 0.13, y + 0.73, z - 0.08, [[0.06, 0], [0.065, 0.006], [0.025, 0.012], [0.04, 0.07], [0.035, 0.07], [0.03, 0.03]], 10);
    for (const a of [0.2, 3.3]) {
      k.at(x + Math.sin(a) * 0.62, y, z + Math.cos(a) * 0.62, a + Math.PI);
      g.use('holz', { tint: 0xd9a066, gloss: 0.2 }).bevel(-0.2, 0.43, -0.19, 0.2, 0.46, 0.2, 0.012).bevel(-0.19, 0.62, -0.235, 0.19, 0.86, -0.205, 0.012);
      g.use('lack', { tint: 0x2f3433, gloss: 0.3 });
      for (const [a0, b0] of [[-0.17, -0.18], [0.17, -0.18], [-0.17, 0.17], [0.17, 0.17]]) g.rod([a0, 0.43, b0], [a0 * 1.1, 0, b0 * 1.15], 0.012, 4);
      for (const a0 of [-0.17, 0.17]) g.rod([a0, 0.43, -0.18], [a0, 0.84, -0.225], 0.012, 4);
      k.pop();
    }
  }
  if (parasol) {
    g.use('holz', { tint: 0xe5c79c }).rod([x, y + 0.7, z], [x, y + 2.5, z], 0.024, 6);
    const seg = 8;
    const R = 1.25;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const b = ((i + 1) / seg) * Math.PI * 2;
      const p = (q: number, r: number, h: number): P3 => [x + Math.cos(q) * r, y + h, z - Math.sin(q) * r];
      g.use('glatt', { tint: i % 2 ? 0xf7efdf : parasol });
      g.quad(p(a, R, 2.06), p(b, R, 2.06), p(b, R * 0.5, 2.36), p(a, R * 0.5, 2.36), 0.98);
      g.tri3(p(a, R * 0.5, 2.36), p(b, R * 0.5, 2.36), p(a, 0, 2.52));
      g.quad(p(a, R, 1.9), p(b, R, 1.9), p(b, R, 2.06), p(a, R, 2.06));
      if (k.far) continue;
      g.quad(p(b, R, 2.055), p(a, R, 2.055), p(a, 0.02, 2.5), p(b, 0.02, 2.5), 0.45);
    }
  }
}

const CARS = [0xc93a2c, 0x2c5f8d, 0xe8e4da, 0x31574b, 0xe0a32e, 0x54616b, 0x8d2f3e, 0x9fc1c4];

/**
 * Kleinwagen mit gerundeter Karosserie, Fahrtrichtung +z (gedreht über rot).
 */
export const car = part((k: Kit, x: number, y: number, z: number, rot: number, tint: number = k.pick(CARS)) => {
  const g = k.g;
  k.at(x, y, z, rot);
  const paint = { tint, gloss: 0.62 };
  const hw = 0.86;
  // Seitenlinie (z, y) der Karosserie: Haube, Scheibe, Dach, Heck
  const body: P2[] = [
    [2.0, 0.3], [2.04, 0.46], [1.98, 0.66], [1.86, 0.76], [1.2, 0.88], [0.98, 0.92],
    [-1.62, 0.95], [-1.92, 0.86], [-2.0, 0.6], [-1.98, 0.32],
  ];
  const roof: P2[] = [[0.98, 0.92], [0.36, 1.4], [0.1, 1.48], [-0.9, 1.49], [-1.3, 1.4], [-1.66, 0.95]];
  // Querschnitt: Flanken wölben sich, Dach zieht ein
  const ring = (p: P2, w: number): P3[] => [[-w, p[1], p[0]], [w, p[1], p[0]]];
  g.use('lack', paint);
  const wide = (yy: number) => hw * (yy < 0.6 ? 0.97 : yy < 0.96 ? 1 - (yy - 0.6) * 0.12 : 0.955 - (yy - 0.96) * 0.38);
  const deck = (pts: P2[]) => {
    const ns: P2[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const dz = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dz, dy) || 1;
      ns.push([dy / l, -dz / l]);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const nm = (o: number): P3 => {
        const p = ns[i];
        const q = ns[o] ?? p;
        const d = p[0] * q[0] + p[1] * q[1];
        const m: P2 = d > 0.55 ? [p[0] + q[0], p[1] + q[1]] : p;
        const l = Math.hypot(m[0], m[1]) || 1;
        return [0, m[1] / l, m[0] / l];
      };
      const n0 = nm(i - 1);
      const n1 = nm(i + 1);
      const [a0, a1] = ring(a, wide(a[1]));
      const [b0, b1] = ring(b, wide(b[1]));
      g.quad(a0, a1, b1, b0, undefined, [n0, n0, n1, n1]);
    }
  };
  deck(body);
  // Dach: Scheiben vorn und hinten, dazwischen Blech
  deck(roof.slice(1, 5));
  const glassPane = (a: P2, b: P2) => {
    const wa = wide(a[1]) - 0.05;
    const wb = wide(b[1]) - 0.05;
    const n: P3 = (() => {
      const dz = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dz, dy);
      return [0, -dz / l, dy / l];
    })();
    const G = k.glass;
    G.raw(5, k.rng(), 1.4 / 8, 0.6 / 8, 0x2c3a42);
    const v = (px: number, p: P2, u: number, vv: number) => G.vert(px, p[1] + 0.004, p[0] + 0.004 * Math.sign(n[2]), n[0], n[1], n[2], 1, 0, 0, u, vv);
    const i0 = v(-wa, a, 0, 0);
    const i1 = v(wa, a, 1.4, 0);
    const i2 = v(wb, b, 1.4, -0.6);
    const i3 = v(-wb, b, 0, -0.6);
    G.tri(i0, i1, i2).tri(i0, i2, i3);
    g.use('lack', { tint: 0x1b2024, gloss: 0.5 }).quad([-wide(a[1]), a[1], a[0]], [wide(a[1]), a[1], a[0]], [wide(b[1]), b[1], b[0]], [-wide(b[1]), b[1], b[0]]);
  };
  glassPane(roof[0], roof[1]);
  glassPane(roof[4], roof[5]);
  // Flanken
  for (const s of [-1, 1]) {
    g.use('lack', paint);
    const P = (p: P2, w = wide(p[1])): P3 => [s * w, p[1], p[0]];
    const q = (a: P3, b: P3, c: P3, d: P3, n?: readonly P3[]) => (s > 0 ? g.quad(a, b, c, d, undefined, n) : g.quad(b, a, d, c, undefined, n && [n[1], n[0], n[3], n[2]]));
    const lowN: P3 = [s * 0.96, -0.28, 0];
    const midN: P3 = [s, 0.05, 0];
    const topN: P3 = [s * 0.86, 0.5, 0];
    // drei Bänder: Schweller, Tür, Schulter – unterbrochen von den Radhäusern
    const cuts = [2.0, 1.72, 0.98, -0.9, -1.64, -1.98];
    for (let i = 0; i < cuts.length - 1; i++) {
      const z0 = cuts[i];
      const z1 = cuts[i + 1];
      const wheel = i === 1 || i === 3;
      const yTop = (zz: number) => (zz > 0.98 ? 0.92 - ((zz - 0.98) / 1.02) * 0.24 : zz < -1.62 ? 0.95 - ((-1.62 - zz) / 0.38) * 0.2 : 0.94);
      if (!wheel) q(P([z0, 0.3]), P([z1, 0.3]), P([z1, 0.62]), P([z0, 0.62]), [lowN, lowN, midN, midN]);
      else {
        const zc = (z0 + z1) / 2;
        const seg = k.far ? 4 : 8;
        for (let j = 0; j < seg; j++) {
          const a0 = (j / seg) * Math.PI;
          const a1 = ((j + 1) / seg) * Math.PI;
          const R = 0.37;
          const e0: P2 = [zc + Math.cos(a0) * R, 0.3 + Math.sin(a0) * R * 0.86];
          const e1: P2 = [zc + Math.cos(a1) * R, 0.3 + Math.sin(a1) * R * 0.86];
          q(P(e0), P(e1), P([e1[0], 0.64]), P([e0[0], 0.64]), [midN, midN, midN, midN]);
          g.use('lack', { tint: 0x15171a });
          q([s * wide(0.6), e1[1], e1[0]], [s * wide(0.6), e0[1], e0[0]], [s * 0.55, e0[1], e0[0]], [s * 0.55, e1[1], e1[0]]);
          g.use('lack', paint);
        }
      }
      const y0 = wheel ? 0.64 : 0.62;
      q(P([z0, y0]), P([z1, y0]), P([z1, yTop(z1)]), P([z0, yTop(z0)]), [midN, midN, topN, topN]);
    }
    // Seitenfenster und Säulen
    g.use('lack', { tint: 0x1b2024, gloss: 0.5 });
    const n: P3 = [s * 0.94, 0.34, 0];
    const at = (zz: number, yy: number): P3 => [s * wide(yy), yy, zz];
    q(at(0.98, 0.92), at(-1.66, 0.95), at(-1.3, 1.4), at(0.36, 1.4), [n, n, n, n]);
    q(at(0.36, 1.4), at(-1.3, 1.4), at(-0.9, 1.49), at(0.1, 1.48), [n, n, n, n]);
    const G = k.glass;
    for (const [zA, zB, zC, zD] of [
      [0.8, -0.28, -0.28, 0.28],
      [-0.36, -1.44, -1.2, -0.36],
    ]) {
      G.raw(5, k.rng(), 1 / 8, 0.5 / 8, 0x2c3a42);
      const v = (zz: number, yy: number, u: number, vv: number) => G.vert(s * (wide(yy) + 0.006), yy, zz, n[0], n[1], n[2], 0, 0, -s, u, vv);
      const i0 = v(zA, 0.96, 0, 0);
      const i1 = v(zB, 0.96, 1, 0);
      const i2 = v(zC, 1.37, 1, -0.5);
      const i3 = v(zD, 1.37, 0, -0.5);
      if (s > 0) G.tri(i0, i1, i2).tri(i0, i2, i3);
      else G.tri(i0, i2, i1).tri(i0, i3, i2);
    }
    // Räder
    for (const zc of [1.35, -1.27]) {
      const m = k.far ? 8 : 16;
      k.at(s * 0.76, 0.32, zc);
      const wh = (r0: number, r1: number, x0: number, x1: number) => {
        for (let j = 0; j < m; j++) {
          const a0 = (j / m) * Math.PI * 2;
          const a1 = ((j + 1) / m) * Math.PI * 2;
          const p = (a: number, r: number, xx: number): P3 => [s * xx, Math.sin(a) * r, Math.cos(a) * r];
          q(p(a0, r0, x0), p(a1, r0, x0), p(a1, r1, x1), p(a0, r1, x1));
        }
      };
      g.use('lack', { tint: 0x1a1b1d, gloss: 0 });
      wh(0.32, 0.32, 0.12, -0.12);
      wh(0.2, 0.32, 0.125, 0.12);
      g.use('metall', { metal: 1, gloss: 0.4, tint: 0xd6d9dc });
      wh(0.001, 0.2, 0.09, 0.125);
      if (!k.far) {
        g.use('lack', { tint: 0x33373b });
        for (let j = 0; j < 5; j++) {
          const a = (j / 5) * Math.PI * 2;
          const p = (da: number, r: number): P3 => [s * (0.1 + r * 0.17), Math.sin(a + da) * r, Math.cos(a + da) * r];
          q(p(-0.2, 0.16), p(0.2, 0.16), p(0.3, 0.07), p(-0.3, 0.07));
        }
      }
      k.pop();
    }
    g.use('lack', paint).bevel(Math.min(s * 0.88, s * 1.04), 0.93, 0.6, Math.max(s * 0.88, s * 1.04), 1.05, 0.72, 0.02);
    if (!k.far) {
      g.use('lack', { tint: 0x24282b, gloss: 0.4 });
      for (const zz of [-0.18, -1.0]) g.box(Math.min(s * 0.835, s * 0.86), 0.78, zz - 0.08, Math.max(s * 0.835, s * 0.86), 0.81, zz + 0.08);
      // Fugen der Türen
      g.use('lack', { tint: 0x15171a });
      for (const zz of [0.62, -0.32, -1.1]) q([s * 0.862, 0.36, zz], [s * 0.862, 0.36, zz - 0.012], [s * 0.838, 0.92, zz - 0.012], [s * 0.838, 0.92, zz]);
    }
    // Lampen
    g.use('glatt', { tint: 0xfff4dc, gloss: 0.8, emit: 0.16 }).bevel(Math.min(s * 0.5, s * 0.78), 0.58, 1.9, Math.max(s * 0.5, s * 0.78), 0.74, 2.0, 0.02, 'k');
    g.use('glatt', { tint: 0xd22a22, gloss: 0.8, emit: 0.14 }).bevel(Math.min(s * 0.55, s * 0.8), 0.62, -2.0, Math.max(s * 0.55, s * 0.8), 0.8, -1.93, 0.02, 'f');
  }
  g.use('lack', { tint: 0x202427, gloss: 0.3 });
  g.bevel(-0.84, 0.26, 1.88, 0.84, 0.44, 2.09, 0.03, 'k').bevel(-0.84, 0.28, -2.06, 0.84, 0.46, -1.9, 0.03, 'f');
  g.bevel(-0.36, 0.5, 1.96, 0.36, 0.64, 2.05, 0.015, k.far ? 'kbtlr' : 'k');
  g.use('glatt', { tint: 0xf2f2ee }).box(-0.24, 0.3, 2.09, 0.24, 0.4, 2.1, k.far ? 'kbtlr' : 'k').box(-0.24, 0.32, -2.07, 0.24, 0.42, -2.06, k.far ? 'fbtlr' : 'f');
  // Schatten unter dem Wagen
  g.use('lack', { tint: 0x1a1a1a }).quad([-0.8, 0.012, 1.95], [0.8, 0.012, 1.95], [0.8, 0.012, -1.95], [-0.8, 0.012, -1.95], 0.35);
  k.pop();
});

/** Haltestelle: Glasdach, Rückwand mit Plakat, Bank, Anzeiger. */
export function shelter(k: Kit, side: number, x: number, z: number, name: SignName) {
  const g = k.g;
  k.at(x, WALK_Y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  const w = 3.6;
  const h = w / 2;
  const steel = { tint: 0x2f3a3d, gloss: 0.45 };
  g.use('lack', steel);
  for (const px of [-h, 0, h]) g.bevel(px - 0.035, 0, -0.62, px + 0.035, 2.42, -0.55, 0.01, 'bt', 0.6);
  g.box(-h, 2.36, -0.66, h, 2.46, 0.66, 'b');
  for (const px of [-h, h - 0.06]) g.box(px, 2.3, -0.6, px + 0.06, 2.38, 0.62);
  k.pane(-h + 0.04, 0.3, -0.58, h - 0.08, 1.95, 'glas', 0xcfe0e0);
  k.pane(0.04, 0.3, -0.58, h - 0.08, 1.95, 'glas', 0xcfe0e0);
  g.use('glatt', { tint: 0xfff3d8, emit: 0.3 }).quad([-h + 0.3, 2.35, -0.05], [h - 0.3, 2.35, -0.05], [h - 0.3, 2.35, 0.1], [-h + 0.3, 2.35, 0.1]);
  g.use('holz', { tint: 0xcf9a63, gloss: 0.15 }).bevel(-h + 0.2, 0.44, -0.5, 0.3, 0.49, -0.12, 0.012);
  g.use('lack', steel).box(-h + 0.4, 0, -0.34, -h + 0.46, 0.44, -0.28, 'bt').box(0.05, 0, -0.34, 0.11, 0.44, -0.28, 'bt');
  k.board('p2', 0.62, 0.55, -0.56, 0.95, 1.36, 0.4);
  k.board(name, -1.25, 2.12, 0.665, 2.5, 0.36, 0.45);
  k.board('linie', -h + 0.1, 1.86, -0.54, 1.3, 0.24, 0.7);
  k.pop();
}

/** Verkehrsampel. */
export function trafficLight(k: Kit, side: number, x: number, z: number) {
  const g = k.g;
  const y = WALK_Y;
  g.use('lack', { tint: 0x2b302f, gloss: 0.35 }).lathe(x, y, z, [[0.1, 0], [0.1, 0.12], [0.055, 0.2], [0.05, 3.3]], 10, { aoLow: 0.5 });
  g.bevel(x - 0.15, y + 2.45, z + 0.05, x + 0.15, y + 3.35, z + 0.3, 0.03);
  for (let i = 0; i < 3; i++) {
    const c = [0xff3b2f, 0xffb020, 0x35d07a][2 - i];
    const on = i === 0;
    const yy = y + 2.6 + i * 0.27;
    k.at(x, yy, z + 0.3);
    g.push(ROT).use('glatt', { tint: on ? c : 0x3a2e28, emit: on ? 0.5 : 0, gloss: 0.6 }).lathe(0, 0, 0, [[0.095, 0], [0.07, 0.025], [0.001, 0.04]], 12, { smooth: 90 }).pop();
    if (!k.far) g.use('lack', { tint: 0x1d2120 }).box(-0.12, 0.09, 0, 0.12, 0.11, 0.16);
    k.pop();
  }
  void side;
}

/** Straßenbaum mit Baumscheibe, schmale Krone – hält die Sicht auf die Tore frei. */
export function streetTree(k: Kit, side: number, z: number, h = k.r(5.6, 6.8), w = k.r(1.15, 1.4)) {
  const x = side * 5.55;
  treePit(k, x, WALK_Y, z, 0.62);
  linden(k, x, WALK_Y, z, h, w);
}

/**
 * Aufhängung für Wimpel und Lichter, wo keine Hauswand steht: gedrechselter Mast mit Kugel.
 * Beide Ketten hängen so hoch, dass sie nie vor den Antworttafeln liegen (tiefster Punkt über 6,7 m).
 */
function mast(k: Kit, side: number, z: number, h: number) {
  const g = k.g;
  const x = side * (FRONT - 0.35);
  g.use('lack', { tint: 0x2f4a40, gloss: 0.4 });
  g.lathe(x, WALK_Y, z, k.far ? [[0.2, 0], [0.14, 0.18], [0.14, 0.86], [0.082, 0.98], [0.055, h - WALK_Y + 0.1]] : [[0.2, 0], [0.2, 0.12], [0.13, 0.2], [0.12, 0.8], [0.15, 0.86], [0.085, 0.96], [0.055, h - WALK_Y + 0.1]], 12, { aoLow: 0.5 });
  g.use('metall', { metal: 1, tint: 0xe2b867, gloss: 0.4 }).lathe(x, h + 0.28, z, k.far ? [[0.001, -0.1], [0.115, 0.02], [0.001, 0.14]] : [[0.001, -0.1], [0.09, -0.05], [0.11, 0.02], [0.08, 0.1], [0.001, 0.14]], 12, { smooth: 90 });
}

/** Lichterkette quer über die Straße. poles: Seiten ohne Hauswand (−1 links, 1 rechts) */
export function lights(k: Kit, z: number, poles: readonly number[] = [], y0 = 7.9) {
  const g = k.g;
  const n = 22;
  const sag = 0.8;
  const pts: P3[] = [];
  const x0 = poles.includes(-1) ? FRONT - 0.35 : FRONT;
  const x1 = poles.includes(1) ? FRONT - 0.35 : FRONT;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    pts.push([u < 0 ? u * x0 : u * x1, y0 - sag * (1 - u * u), z]);
  }
  for (const s of poles) mast(k, s, z, y0);
  g.use('lack', { tint: 0x1f2224 });
  g.tube(k.far ? pts.filter((_, i) => i % 2 === 0) : pts, 0.011, 3);
  g.use('glatt', { tint: 0xffd694, emit: 0.55 });
  for (let i = 1; i < n; i++) {
    // auf die Entfernung sind die Birnen nur noch Lichtpunkte
    if (k.far) g.block(pts[i][0], pts[i][1] - 0.125, pts[i][2], 0.078, 0.092, 0.078, 'tk');
    else g.lathe(pts[i][0], pts[i][1] - 0.13, pts[i][2], [[0.001, 0], [0.048, 0.05], [0.03, 0.1], [0.012, 0.12]], 7, { smooth: 90 });
  }
}

/** Wimpelkette quer über die Straße. poles: Seiten ohne Hauswand (−1 links, 1 rechts) */
export function pennants(k: Kit, z: number, poles: readonly number[] = [], y0 = 8.2) {
  const g = k.g;
  const n = 26;
  const colors = [0xd8482f, 0xf0b43a, 0x2f7f86, 0xf4efe2, 0x3a5f9a];
  const half = (u: number) => (poles.includes(u < 0 ? -1 : 1) ? FRONT - 0.35 : FRONT);
  const at = (u: number): P3 => [u * half(u), y0 - 0.8 * (1 - u * u), z];
  const pts: P3[] = [];
  const m = k.far ? 8 : 14;
  for (let i = 0; i <= m; i++) pts.push(at((i / m) * 2 - 1));
  for (const s of poles) mast(k, s, z, y0);
  g.use('lack', { tint: 0x5a4c40 }).tube(pts, 0.009, 3);
  for (let i = 0; i < n; i++) {
    const a = at(((i + 0.1) / n) * 2 - 1);
    const b = at(((i + 0.9) / n) * 2 - 1);
    const m: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.42, z + k.r(-0.09, 0.09)];
    g.use('glatt', { tint: colors[i % 5] }).tri3(a, m, b).tri3(b, m, a);
  }
}

/** Marktstand mit gestreiftem Dach. */
export function stall(k: Kit, side: number, x: number, z: number) {
  const g = k.g;
  k.at(x, WALK_Y, z, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  g.use('holz', { tint: 0xc99a66 });
  for (const px of [-1.1, 1.1]) for (const pz of [-0.55, 0.55]) g.box(px - 0.035, 0, pz - 0.035, px + 0.035, 2.35, pz + 0.035, 'b');
  g.bevel(-1.15, 0.78, -0.55, 1.15, 0.86, 0.6, 0.012);
  g.box(-1.12, 0.1, 0.5, 1.12, 0.78, 0.54, 'b', 0.6);
  k.at(0, 0, -0.6);
  awning(k, -1.25, 1.25, 2.75, 1.5);
  k.pop();
  for (let i = 0; i < 4; i++) {
    const cx = -0.84 + i * 0.56;
    g.use('holz', { tint: 0xe0bd8d }).box(cx - 0.25, 0.86, -0.1, cx + 0.25, 0.98, 0.5, 'b');
    g.use('glatt', { tint: [0xd6452b, 0xf0a92f, 0x86b53c, 0xb23a6b][i], gloss: 0.4 });
    if (k.far) g.box(cx - 0.21, 0.98, -0.04, cx + 0.21, 1.06, 0.46, 'b', 0.85);
    else for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) g.lathe(cx - 0.15 + a * 0.15, 0.95, 0.02 + b * 0.19, [[0.001, 0], [0.07, 0.03], [0.075, 0.08], [0.001, 0.14]], 6, { smooth: 90 });
  }
  k.pop();
}
