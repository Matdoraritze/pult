// Hindernisse zum Überspringen (Absperrung, Gepäckwagen) und zum Unterrutschen (Balken, Baustellenplane).
// Alle tragen Rot-Weiß bzw. Gelb-Schwarz an der Kante, auf die es ankommt – so erkennt man sie sofort.
import { mat4, type P3 } from '../mesh';
import type { Kit } from '../world/kit';

const DARK = { tint: 0x3b3f41, gloss: 0.25 };

/** Warnleuchte mit Tragegriff; das Blinklicht kommt als Lichthof dazu. */
function beacon(k: Kit, x: number, y: number, z: number) {
  const g = k.g;
  g.use('lack', { tint: 0x33373a }).bevel(x - 0.075, y, z - 0.05, x + 0.075, y + 0.09, z + 0.05, 0.015, 'b');
  g.use('glatt', { tint: 0xffb338, emit: 0.42, gloss: 0.7 }).lathe(x, y + 0.09, z, [[0.075, 0], [0.085, 0.05], [0.078, 0.11], [0.045, 0.15], [0.001, 0.165]], 14, { smooth: 60 });
}

export function buildBarrier(k: Kit) {
  const g = k.g;
  const far = k.far;
  // Fußplatten aus schwarzem Gummi, darauf ein Sandsack
  for (const s of [-1, 1]) {
    g.use('lack', { tint: 0x2f2f2f });
    if (far) g.box(s * 0.78 - 0.12, 0, -0.62, s * 0.78 + 0.12, 0.1, 0.22, 'b');
    else g.bevel(s * 0.78 - 0.13, 0, -0.62, s * 0.78 + 0.13, 0.11, 0.22, 0.03, 'b', 0.7);
    g.use('metall', { metal: 1, tint: 0xbfc3c4 });
    g.box(s * 0.78 - 0.028, 0.1, -0.232, s * 0.78 + 0.028, 0.98, -0.176, 'b');
    if (!far) {
      g.use('putz', { tint: 0xc9ad7a, gloss: 0 });
      g.grid(8, 6, (u, v) => {
        const a = u * Math.PI * 2;
        const b = (v - 0.5) * Math.PI;
        const r = Math.pow(Math.cos(b), 0.6);
        return [s * 0.78 - Math.cos(a) * r * 0.15, 0.17 + Math.sin(b) * 0.065 + 0.012 * Math.sin(a * 3), -0.45 - Math.sin(a) * r * 0.16];
      });
    }
  }
  // zwei Bretter mit rot-weißen Feldern
  for (const [y0, y1] of [[0.56, 0.9], [0.2, 0.42]] as const) {
    g.use('holz', { tint: 0xe9e2d6, gloss: 0.2 });
    if (far) g.box(-0.98, y0, -0.2, 0.98, y1, -0.13, 'k');
    else g.bevel(-0.98, y0, -0.2, 0.98, y1, -0.13, 0.012);
    k.board('schranke', -0.965, y0 + 0.015, -0.126, 1.93, y1 - y0 - 0.03, 0.12);
    if (!far) {
      g.use('metall', { metal: 1, tint: 0xd0d2d2 });
      for (const s of [-1, 1]) for (const q of [0.06, y1 - y0 - 0.06]) {
        k.push(mat4.move(s * 0.78, y0 + q, -0.122).multiply(mat4.rotX(Math.PI / 2)));
        g.lathe(0, 0, 0, [[0.022, 0], [0.018, 0.012], [0.001, 0.014]], 8);
        k.pop();
      }
    }
  }
  for (const s of [-1, 1]) beacon(k, s * 0.78, 0.92, -0.2);
}

/** Lederkoffer mit Riemen, Griff und Beschlägen. */
function suitcase(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, tint: number, turn = 0) {
  const g = k.g;
  k.at(x, y, z, turn);
  g.use('lack', { tint, gloss: 0.12 });
  if (k.far) g.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, 'b');
  else {
    g.bevel(-w / 2, 0, -d / 2, w / 2, h, d / 2, 0.035);
    g.use('holz', { tint: 0x6b4327, gloss: 0.3 });
    for (const q of [-0.28, 0.28]) g.box(q * w - 0.02, -0.004, -d / 2 - 0.006, q * w + 0.02, h + 0.006, d / 2 + 0.006);
    g.box(-w / 2 - 0.004, h * 0.62, -d / 2 - 0.004, w / 2 + 0.004, h * 0.62 + 0.012, d / 2 + 0.004);
    g.use('metall', { metal: 1, tint: 0xf0cf88, gloss: 0.4 });
    for (const q of [-0.28, 0.28]) g.box(q * w - 0.028, h * 0.55, d / 2, q * w + 0.028, h * 0.7, d / 2 + 0.014, 'k');
    g.use('holz', { tint: 0x4a2d1a }).tube([[-0.08, h * 0.8, d / 2], [-0.07, h * 0.86, d / 2 + 0.045], [0.07, h * 0.86, d / 2 + 0.045], [0.08, h * 0.8, d / 2]], 0.013, 5);
  }
  k.pop();
}

/** Gepäckwagen vom Bahnhof, quer gestellt und mit Absperrband gesichert. */
export function buildCart(k: Kit) {
  const g = k.g;
  const far = k.far;
  g.use('lack', { tint: 0x2f5f57, gloss: 0.4 });
  if (far) g.box(-0.96, 0.2, -0.56, 0.96, 0.3, 0.06, '');
  else g.bevel(-0.96, 0.2, -0.56, 0.96, 0.29, 0.06, 0.02, '', 0.8);
  g.use('holz', { tint: 0xb79a78, turn: true }).box(-0.92, 0.29, -0.53, 0.92, 0.31, 0.03, 'b');
  // Räder
  for (const s of [-1, 1])
    for (const z of [-0.44, -0.06]) {
      k.push(mat4.move(s * 0.72, 0.12, z).multiply(mat4.rotZ(-s * Math.PI / 2)));
      g.use('lack', { tint: 0x2b2b2b }).lathe(0, -0.03, 0, [[0.12, 0], [0.12, 0.06], [0.1, 0.07]], 14);
      g.use('metall', { metal: 1, tint: 0xd8d8d4 }).lathe(0, -0.03, 0, [[0.09, 0.05], [0.03, 0.07], [0.001, 0.08]], 10);
      k.pop();
    }
  // Messingbügel an den Enden
  g.use('metall', { metal: 1, tint: 0xf0cf88, gloss: 0.45 });
  for (const s of [-1, 1]) g.tube([[s * 0.92, 0.3, 0.02], [s * 0.92, 0.84, 0.02], [s * 0.92, 0.9, -0.05], [s * 0.92, 0.9, -0.46], [s * 0.92, 0.84, -0.53], [s * 0.92, 0.3, -0.53]], 0.022, 7);
  suitcase(k, -0.5, 0.31, -0.25, 0.66, 0.3, 0.44, 0xa4552f, 0.08);
  suitcase(k, 0.28, 0.31, -0.24, 0.74, 0.34, 0.46, 0x2f5f7d, -0.05);
  suitcase(k, -0.36, 0.61, -0.26, 0.54, 0.24, 0.36, 0xd9a441, -0.12);
  suitcase(k, 0.4, 0.65, -0.26, 0.5, 0.2, 0.34, 0x8d3a3a, 0.16);
  if (!far) {
    // Hutschachtel
    g.use('lack', { tint: 0xe8dcc6, gloss: 0.1 }).lathe(0.05, 0.31, -0.02, [[0.15, 0], [0.15, 0.17], [0.16, 0.17], [0.16, 0.22], [0.001, 0.222]], 18);
    g.use('lack', { tint: 0xb23b3b }).lathe(0.05, 0.4, -0.02, [[0.152, 0], [0.152, 0.03]], 18);
  }
  // rot-weiße Leiste an der Vorderkante
  k.board('schranke', -0.95, 0.205, 0.066, 1.9, 0.09, 0.12);
  // Absperrband von Bügel zu Bügel
  k.board('schranke', -0.92, 0.8, 0.045, 1.84, 0.09, 0.12);
}

function post(k: Kit, x: number) {
  const g = k.g;
  const z = -0.25;
  g.use('beton', { tint: 0xd0cabf });
  if (k.far) g.box(x - 0.2, 0, z - 0.24, x + 0.2, 0.26, z + 0.24, 'b');
  else g.bevel(x - 0.21, 0, z - 0.25, x + 0.21, 0.28, z + 0.25, 0.04, 'b', 0.7);
  g.use('lack', DARK);
  // Doppel-T-Pfosten
  g.box(x - 0.075, 0.26, z + 0.055, x + 0.075, 2.95, z + 0.075, 'b').box(x - 0.075, 0.26, z - 0.075, x + 0.075, 2.95, z - 0.055, 'b').box(x - 0.012, 0.26, z - 0.06, x + 0.012, 2.95, z + 0.06, 'btkf');
  if (!k.far) for (const y of [0.32, 1.22, 1.9, 2.82]) g.box(x - 0.1, y, z - 0.1, x + 0.1, y + 0.025, z + 0.1);
}

/** Durchfahrtssperre: gepolsterter Balken in Warnfarben, darüber ein Signalkasten. */
export function buildOverhead(k: Kit) {
  const g = k.g;
  const far = k.far;
  for (const s of [-1, 1]) post(k, s * 1.13);
  // Balken
  g.use('lack', { tint: 0xe3b23a, gloss: 0.35 });
  if (far) g.box(-1.06, 1.28, -0.42, 1.06, 1.8, -0.08, '');
  else {
    const p: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = (-i / 16) * Math.PI * 2;
      const c = Math.cos(a);
      const q = Math.sin(a);
      p.push([Math.sign(c) * Math.pow(Math.abs(c), 0.5) * 0.17, Math.sign(q) * Math.pow(Math.abs(q), 0.5) * 0.26]);
    }
    k.push(mat4.move(-1.06, 1.54, -0.25).multiply(mat4.rotY(Math.PI / 2)));
    g.extrude(p, 0, 2.12, { closed: true, smooth: 60, caps: true });
    k.pop();
  }
  k.board('warn', -1.05, 1.34, -0.072, 2.1, 0.4, 0.3);
  // Oberer Träger, Aufhängung
  g.use('lack', DARK);
  g.box(-1.22, 2.78, -0.34, 1.22, 2.95, -0.16, 'k').box(-1.22, 1.86, -0.31, 1.22, 1.93, -0.19, 'k');
  if (!far) {
    for (const x of [-0.95, -0.63, 0.63, 0.95]) g.rod([x, 1.93, -0.25], [x > 0 ? x - 0.16 : x + 0.16, 2.78, -0.25], 0.014, 5);
    // Ketten halten den Balken
    g.use('metall', { metal: 1, tint: 0xc9cbca });
    for (const x of [-0.8, 0.8]) g.rod([x, 1.78, -0.25], [x, 1.88, -0.25], 0.02, 5);
  }
  // Schild: Pfeil nach unten
  g.use('lack', { tint: 0x2a2e30 });
  if (far) g.box(-0.42, 1.98, -0.32, 0.42, 2.74, -0.2, 'k');
  else g.bevel(-0.43, 1.97, -0.33, 0.43, 2.75, -0.2, 0.03);
  k.board('drunter', -0.38, 2.0, -0.194, 0.76, 0.7, 0.6);
  for (const s of [-1, 1]) {
    g.use('glatt', { tint: 0xff5a3c, emit: 0.4 });
    if (far) g.box(s * 0.72 - 0.07, 2.28, -0.22, s * 0.72 + 0.07, 2.42, -0.16);
    else {
      k.push(mat4.move(s * 0.72, 2.36, -0.2).multiply(mat4.rotX(Math.PI / 2)));
      g.lathe(0, 0, 0, [[0.085, 0.02], [0.06, 0.055], [0.001, 0.07]], 14, { smooth: 70 });
      g.use('lack', { tint: 0x2a2e30 }).lathe(0, -0.08, 0, [[0.12, 0], [0.12, 0.13], [0.1, 0.14], [0.085, 0.1]], 14);
      k.pop();
    }
  }
}

/** Baustelle: Gerüst mit gespannter Plane, die bis auf Hüfthöhe herunterhängt. */
export function buildTarp(k: Kit) {
  const g = k.g;
  const far = k.far;
  g.use('metall', { metal: 1, tint: 0xb9bcbd });
  for (const s of [-1, 1]) {
    g.rod([s * 1.13, 0.05, -0.1], [s * 1.13, 3.05, -0.1], 0.035, 8).rod([s * 1.13, 0.05, -0.75], [s * 1.13, 3.05, -0.75], 0.035, 8);
    g.rod([s * 1.13, 2.9, -0.1], [s * 1.13, 2.9, -0.75], 0.03, 7).rod([s * 1.13, 1.0, -0.1], [s * 1.13, 1.9, -0.75], 0.024, 6);
    if (!far) {
      for (const z of [-0.1, -0.75]) g.lathe(s * 1.13, 0, z, [[0.13, 0], [0.13, 0.02], [0.05, 0.05], [0.05, 0.12]], 10);
      g.use('lack', { tint: 0xe08a2c });
      for (const z of [-0.1, -0.75]) for (const y of [1.0, 2.9]) g.bevel(s * 1.13 - 0.055, y - 0.05, z - 0.055, s * 1.13 + 0.055, y + 0.05, z + 0.055, 0.015);
      g.use('metall', { metal: 1, tint: 0xb9bcbd });
    }
  }
  g.rod([-1.2, 2.9, -0.1], [1.2, 2.9, -0.1], 0.03, 7).rod([-1.2, 1.36, -0.1], [1.2, 1.36, -0.1], 0.026, 7).rod([-1.2, 2.9, -0.75], [1.2, 2.9, -0.75], 0.03, 7);
  // Bohlen oben
  g.use('holz', { tint: 0xc3a27c, turn: false });
  for (const z of [-0.72, -0.5, -0.28]) g.box(-1.2, 2.95, z, 1.2, 3.0, z + 0.2);
  // Plane mit Falten
  g.use('lack', { tint: 0xe2643a, gloss: 0 });
  const wave = (u: number, v: number) => 0.035 * Math.sin(u * 16 + v * 2) * (1 - v) + 0.05 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI);
  g.grid(far ? 4 : 18, far ? 1 : 5, (u, v) => [-1.06 + 2.12 * u, 1.36 + 1.52 * v, -0.06 + wave(u, v)], (_u, v) => 0.8 + 0.2 * v);
  g.grid(far ? 4 : 18, far ? 1 : 4, (u, v) => [1.06 - 2.12 * u, 1.36 + 1.52 * v, -0.075 + wave(1 - u, v)], () => 0.6);
  k.board('baustelle', -0.72, 2.0, 0.035, 1.44, 0.6, 0.3);
  // Kante in Warnfarben: hier geht es drunter durch
  k.board('warn', -1.08, 1.27, -0.02, 2.16, 0.19, 0.4);
  g.use('lack', { tint: 0x2b2b2b }).box(-1.08, 1.27, -0.13, 1.08, 1.46, -0.024, 'k');
  if (!far) {
    g.use('lack', { tint: 0xf3e9d8 });
    for (let i = 0; i <= 8; i++) {
      const x = -1.0 + i * 0.25;
      g.tube([[x, 2.86, -0.04], [x, 2.92, -0.055], [x, 2.92, -0.14], [x, 2.86, -0.13]] as P3[], 0.008, 4);
    }
  }
  for (const s of [-1, 1]) beacon(k, s * 0.9, 3.0, -0.2);
}
