// Die beiden Wächter der Boss-Kämpfe: das Dampfross des Bahnhofsviertels und der Steinkopf der Tempelstadt.
// Ursprung ist die Mitte des Kopfes, Blick nach +z (zur Figur). Die Fäuste sind eigene Modelle und schweben daneben.
import type { WorldId } from '../../../modi/welten';
import { mat4, type P3 } from '../mesh';
import type { Kit } from '../world/kit';
import { GOLD, PALE, idol } from '../world/ruinen';

const BRASS = { metal: 1, tint: 0xf0cf88, gloss: 0.45 };
const IRON = { tint: 0x38464c, gloss: 0.4 };
const TAU = Math.PI * 2;

/** Leuchtende Augen je Wächter: Stelle, Größe, Farbe – für die Lichthöfe */
export const GUARDIAN: Record<WorldId, { eyes: readonly P3[]; size: number; color: readonly [number, number, number]; fist: number }> = {
  stadt: { eyes: [[-0.72, 0.42, 1.12], [0.72, 0.42, 1.12]], size: 1.0, color: [1.5, 0.95, 0.4], fist: 2.75 },
  tempel: { eyes: [[-0.78, 0.18, 1.6], [0.78, 0.18, 1.6]], size: 0.9, color: [0.3, 1.35, 1.2], fist: 3.0 },
};

/** Lokomotivgesicht: Rauchkammertür mit Nieten, Scheinwerferaugen, Schornstein, Schienenräumer als Kinn. */
function steamHead(k: Kit) {
  const g = k.g;
  const face = (f: () => void) => {
    k.push(mat4.rotX(Math.PI / 2));
    f();
    k.pop();
  };
  face(() => {
    // Kessel
    g.use('lack', IRON).lathe(0, -1.9, 0, [[0.001, 0], [1.2, 0.05], [1.62, 0.4], [1.68, 2.3], [1.62, 2.62], [1.42, 2.74], [0.001, 2.78]], 34, { smooth: 40 });
    g.use('metall', BRASS).lathe(0, 0.52, 0, [[1.69, 0], [1.76, 0.06], [1.76, 0.2], [1.69, 0.26]], 34, { smooth: 30 });
    g.lathe(0, -1.0, 0, [[1.7, 0], [1.74, 0.05], [1.74, 0.15], [1.7, 0.2]], 34, { smooth: 30 });
    // Türring
    g.lathe(0, 0.8, 0, [[1.32, 0], [1.34, 0.1], [1.22, 0.14], [1.2, 0.02]], 34, { smooth: 30 });
  });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    k.push(mat4.move(Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0.76).multiply(mat4.rotX(Math.PI / 2)));
    g.use('metall', BRASS).lathe(0, 0, 0, [[0.055, 0], [0.045, 0.04], [0.001, 0.055]], 8, { smooth: 60 });
    k.pop();
  }
  // Augen: Scheinwerfer mit Messingrand und Lidern
  for (const s of [-1, 1]) {
    k.push(mat4.move(s * 0.72, 0.42, 0.72).multiply(mat4.rotX(Math.PI / 2)));
    g.use('metall', BRASS).lathe(0, 0, 0, [[0.42, 0], [0.5, 0.22], [0.5, 0.34], [0.42, 0.36], [0.38, 0.24]], 24, { smooth: 35 });
    g.use('glatt', { tint: 0xffc861, emit: 0.46, gloss: 0.8 }).lathe(0, 0, 0, [[0.4, 0.22], [0.28, 0.3], [0.001, 0.34]], 20, { smooth: 80 });
    g.use('glatt', { tint: 0x2a1a10, gloss: 0.7 }).lathe(s * -0.05, 0, 0, [[0.13, 0.33], [0.1, 0.36], [0.001, 0.37]], 14);
    k.pop();
    k.push(mat4.move(s * 0.74, 0.86, 0.95).multiply(mat4.rotZ(s * 0.42)));
    g.use('lack', { tint: 0x263136, gloss: 0.4 }).bevel(-0.58, -0.1, -0.2, 0.58, 0.14, 0.22, 0.05);
    k.pop();
    // Kolben als Backen
    k.push(mat4.move(s * 1.72, -0.35, 0.1).multiply(mat4.rotX(Math.PI / 2)));
    g.use('lack', { tint: 0x8f3a2e, gloss: 0.45 }).lathe(0, -0.7, 0, [[0.001, 0], [0.4, 0.02], [0.42, 1.2], [0.36, 1.3], [0.001, 1.32]], 18, { smooth: 40 });
    g.use('metall', BRASS).lathe(0, 0.42, 0, [[0.43, 0], [0.46, 0.04], [0.46, 0.12], [0.43, 0.16]], 18);
    k.pop();
  }
  // Nase: Verschluss der Tür
  k.push(mat4.move(0, 0.0, 0.86).multiply(mat4.rotX(Math.PI / 2)));
  g.use('metall', BRASS).lathe(0, 0, 0, [[0.24, 0], [0.24, 0.08], [0.12, 0.14], [0.1, 0.3], [0.001, 0.34]], 18, { smooth: 40 });
  k.pop();
  g.use('metall', BRASS);
  for (const a of [0.4, 2.5, 4.6]) g.rod([0, 0, 1.06], [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 1.06], 0.035, 6);
  // Mund: Rost mit Glut
  g.use('lack', { tint: 0x1c2326 }).bevel(-0.78, -1.02, 0.6, 0.78, -0.5, 0.92, 0.06, 'k');
  g.use('glatt', { tint: 0xff6a24, emit: 0.4 }).box(-0.68, -0.94, 0.9, 0.68, -0.58, 0.935, 'k');
  g.use('metall', { metal: 1, tint: 0xc9cbca });
  for (let i = -3; i <= 3; i++) g.box(i * 0.2 - 0.035, -0.98, 0.93, i * 0.2 + 0.035, -0.54, 0.99, 'k');
  // Schienenräumer
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.27;
    g.use('lack', { tint: i % 2 ? 0xe8dcc6 : 0xb5382c, gloss: 0.35 });
    g.tube([[x * 0.82, -1.14, 0.62], [x, -1.62, 0.95 - Math.abs(x) * 0.22], [x * 1.12, -2.0, 1.3 - Math.abs(x) * 0.5]], 0.075, 7);
  }
  g.use('lack', { tint: 0xb5382c, gloss: 0.35 }).bevel(-1.32, -1.24, 0.42, 1.32, -1.08, 0.78, 0.04);
  // Schornstein und Dom
  g.use('lack', IRON).lathe(0, 1.55, -0.1, [[0.42, 0], [0.34, 0.18], [0.32, 0.72], [0.5, 1.02], [0.52, 1.14], [0.42, 1.16], [0.36, 0.9]], 20, { smooth: 40 });
  g.use('metall', BRASS).lathe(0, 2.5, -0.1, [[0.47, 0], [0.55, 0.05], [0.56, 0.14], [0.5, 0.2]], 20, { smooth: 30 });
  g.use('glatt', { tint: 0xff7a2a, emit: 0.35 }).lathe(0, 2.45, -0.1, [[0.36, 0], [0.001, 0.02]], 14);
  g.use('metall', BRASS).lathe(0, 1.6, -1.15, [[0.4, 0], [0.4, 0.3], [0.28, 0.5], [0.001, 0.58]], 18, { smooth: 60 });
}

/** Steinkopf mit Federkrone. */
function stoneHead(k: Kit) {
  const g = k.g;
  k.push(mat4.move(0, -2.2, 0));
  idol(k, 0, 0, 0, 4.2, 0, 0x46ffe0);
  k.pop();
  // Rückseite der Krone und Federn
  const cols = [0xd8432f, 0xf0b040, 0x2f9d94, 0xfff1d6];
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.27;
    const h = 1.75 - Math.abs(i) * 0.1;
    g.use('glatt', { tint: cols[(i + 8) % 4], gloss: 0.25 });
    k.push(mat4.move(Math.sin(a) * 1.55, 1.05 + Math.cos(a) * 0.85, -0.4).multiply(mat4.rotZ(-a)));
    g.bevel(-0.24, 0, -0.07, 0.24, h * 0.7, 0.07, 0.05, 'bt');
    const p: P3[] = [[-0.24, h * 0.7, 0.07], [0.24, h * 0.7, 0.07], [0, h, 0], [-0.24, h * 0.7, -0.07], [0.24, h * 0.7, -0.07]];
    g.tri3(p[0], p[1], p[2]).tri3(p[4], p[3], p[2]).tri3(p[1], p[4], p[2]).tri3(p[3], p[0], p[2]);
    k.pop();
  }
  g.use('metall', GOLD).tube(Array.from({ length: 13 }, (_, i): P3 => {
    const a = (i / 12 - 0.5) * 2.9;
    return [Math.sin(a) * 1.62, 1.0 + Math.cos(a) * 0.9, -0.26];
  }), 0.12, 8, 0.12, true);
  // schwebende Unterseite: Kristall unter dem Kinn
  g.use('glatt', { tint: 0x46ffe0, emit: 0.42, gloss: 0.8 }).lathe(0, -3.1, 0, [[0.001, 0], [0.34, 0.55], [0.22, 0.9]], 6);
  g.use('tempelstein', { tint: PALE, scale: 0.6 }).lathe(0, -2.35, 0, [[0.3, 0], [0.9, 0.25], [1.25, 0.5]], 12);
}

export const buildGuardian = (k: Kit, world: WorldId) => (world === 'tempel' ? stoneHead(k) : steamHead(k));

/** Schwebende Faust, Knöchel nach +z. s = −1 links, 1 rechts */
export function buildFist(k: Kit, world: WorldId, s: number) {
  const g = k.g;
  const temple = world === 'tempel';
  const palm = temple ? ({ layer: 'tempelstein', look: { tint: PALE, scale: 0.5 } } as const) : ({ layer: 'lack', look: IRON } as const);
  const band = temple ? GOLD : BRASS;
  g.use(palm.layer, palm.look).bevel(-0.52, -0.46, -0.5, 0.52, 0.46, 0.34, 0.12);
  for (let i = 0; i < 4; i++) {
    const x = -0.39 + i * 0.26;
    g.use(palm.layer, palm.look).bevel(x - 0.12, -0.3, 0.24, x + 0.12, 0.42, 0.72, 0.07, 'k');
    g.use('metall', band).lathe(x, 0.38, 0.5, [[0.09, 0], [0.08, 0.06], [0.001, 0.1]], 9, { smooth: 60 });
  }
  g.use(palm.layer, palm.look).bevel(s < 0 ? 0.36 : -0.66, -0.34, 0.1, s < 0 ? 0.66 : -0.36, 0.04, 0.78, 0.08);
  k.push(mat4.move(0, 0, -0.5).multiply(mat4.rotX(-Math.PI / 2)));
  g.use('metall', band).lathe(0, 0, 0, [[0.5, 0], [0.54, 0.04], [0.54, 0.2], [0.46, 0.24]], 18, { smooth: 30 });
  if (temple) g.use('glatt', { tint: 0x46ffe0, emit: 0.42, gloss: 0.8 }).lathe(0, 0.2, 0, [[0.34, 0], [0.24, 0.4], [0.001, 0.75]], 6);
  else g.use('metall', { metal: 1, tint: 0xc9cbca }).lathe(0, 0.2, 0, [[0.24, 0], [0.24, 0.7], [0.001, 0.72]], 14);
  k.pop();
}
