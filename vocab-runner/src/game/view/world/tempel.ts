// Tempelhof: der Startplatz der Tempelstadt. Prozessionsweg mit Feuerschalen, dazu je Seite ein Bauwerk –
// Stufenpyramide, Säulengang, Götterköpfe, Mauer mit Tor, Ballspielplatz, Kaskaden, Schrein, Trümmerfeld, Würgefeige.
// Die Bauwerke stehen in Fassadenkoordinaten (x 0–24 nach rechts, z = 0 an der Hofkante, nach hinten negativ).
import { mat4, type P3 } from '../mesh';
import { part, type Kit } from './kit';
import { tufts } from './nature';
import {
  GOLD,
  MOSSY,
  PALE,
  STONE,
  boulder,
  brazier,
  broadleaf,
  causeway,
  column,
  drum,
  fern,
  fire,
  garland,
  giant,
  idol,
  lilies,
  orchid,
  palm,
  pool,
  pyramid,
  ruinWall,
  skyfire,
  stairs,
  stela,
  sunDisc,
  thicket,
  undergrowth,
  verge,
  vines,
  waterfall,
} from './ruinen';
import { FRONT, L, WALK_Y } from './street';

const at = (x: number, y: number, z: number) => mat4.move(x, y, z);

/** Boden des Tempelhofs – für alle Varianten gleich, nie gespiegelt (Feuerschalen!). */
export function hofBase(k: Kit) {
  causeway(k);
  verge(k);
  skyfire(k, -1, -6);
  skyfire(k, 1, -18);
  tufts(k, 14, () => [(k.chance(0.5) ? 1 : -1) * k.r(4.85, 5.1), WALK_Y, -k.r(0.5, 23.5)], [0.14, 0.26]);
}

/** Boden hinter der Hofkante (Fassadenkoordinaten). */
function yard(k: Kit, layer: 'gras' | 'tempelboden' | 'dschungelboden', z0: number, z1 = -0.6, tint = 0xe2eac0, y = 0) {
  k.g.use(layer, { tint }).quad([0, y, z1], [24, y, z1], [24, y, z0], [0, y, z0]);
}

const stufenpyramide = part((k: Kit, big: boolean) => {
  yard(k, 'gras', -34);
  k.g.use('tempelboden', { tint: 0xf4efd8 }).quad([5, 0.012, -0.6], [19, 0.012, -0.6], [19, 0.012, -6], [5, 0.012, -6]);
  k.push(at(0, 0, big ? -5.2 : -4.2));
  if (big) pyramid(k, 12, 22, 20, 5, 2.35, 1.75);
  else pyramid(k, 12, 15, 14, 3, 2.1, 1.7);
  k.pop();
  for (const x of [6.6, 17.4]) brazier(k, x, 0, -1.9, 1.25, 1.1);
  for (const [x, l] of [[1.9, 0.05], [22.1, -0.04]]) stela(k, x, 0, -2.6, 3.1, 1.2, l);
  palm(k, 2.6, 0, -8.5, 7.6, 2.9);
  palm(k, 21.6, 0, -9.5, 8.6, 3);
  undergrowth(k, 9, () => [k.chance(0.5) ? k.r(0.4, 4.6) : k.r(19.4, 23.6), 0, k.r(-5, -1.4)], 1);
  k.push(at(0, 0, big ? -27 : -20));
  thicket(k, 0, 24, 0, 9);
  k.pop();
});

const saeulengang = part((k: Kit) => {
  const g = k.g;
  yard(k, 'tempelboden', -6.2, -0.6, 0xf2eed6);
  yard(k, 'gras', -26, -6.2);
  g.use('tempelstein', { tint: PALE, scale: 0.6 }).bevel(0, 0, -3.1, 24, 0.34, -1.0, 0.05, 'b', 0.6);
  const H = 5.4;
  const y = 0.34;
  for (let i = 0; i < 6; i++) column(k, 2 + i * 4, y, -2.05, i === 4 ? 2.5 : H, 0.46, i === 4);
  // Gebälk über den stehenden Säulen
  g.use('tempelstein', { tint: STONE, scale: 0.7 }).bevel(1.2, y + H, -2.65, 14.8, y + H + 0.6, -1.45, 0.05, '', 0.8).bevel(21.2, y + H, -2.65, 24, y + H + 0.6, -1.45, 0.05, '', 0.8);
  g.use('relief', { tint: PALE, scale: 0.42 }).bevel(1.0, y + H + 0.6, -2.75, 14.4, y + H + 1.42, -1.35, 0.05).bevel(21.6, y + H + 0.6, -2.75, 24, y + H + 1.42, -1.35, 0.05);
  if (!k.far) for (let x = 1.6; x < 14.2; x += 1.6) g.use('metall', GOLD).box(x, y + H + 1.42, -1.7, x + 0.5, y + H + 1.55, -1.34, 'b');
  // Bruchstücke der gestürzten Säule
  drum(k, 17.4, 0.0, -0.95, 0.44, 1.5, 0.4);
  drum(k, 19.8, 0.34, -2.9, 0.44, 1.0, 1.3);
  vines(k, 1.4, 14.2, y + H + 0.1, -1.4, 2.6, 0.9);
  vines(k, 21.4, 23.8, y + H + 0.1, -1.4, 2.2);
  k.push(at(0, 0, -7.4));
  ruinWall(k, 0, 24, 5.2, 0.9, 4);
  vines(k, 3, 21, 4.4, 0.05, 3, 0.7);
  k.pop();
  for (const x of [4, 12]) brazier(k, x, y, -4.3, 1.2);
  palm(k, 17.8, 0, -5.4, 6.6, 2.7);
  undergrowth(k, 9, () => [k.r(14.8, 23.4), 0, k.r(-6.4, -4)], 1);
  k.push(at(0, 0, -13));
  thicket(k, 0, 24, 0, 9.5);
  k.pop();
});

const goetterkoepfe = part((k: Kit) => {
  yard(k, 'gras', -30);
  k.g.use('tempelstein', { tint: STONE, scale: 0.7 }).bevel(2.4, 0, -7.4, 11.6, 0.5, -1.7, 0.07, 'b', 0.6);
  idol(k, 7, 0.45, -4.6, 5.6, 0.06);
  vines(k, 5, 9.4, 5.6, -2.2, 1.7, 0.8);
  for (const x of [3.3, 10.7]) brazier(k, x, 0.5, -2.7, 0.9);
  stela(k, 14.2, 0, -2.4, 3.6, 1.35, 0.06);
  idol(k, 21.8, 0, -3.8, 2.7, -0.2, 0xffb347);
  giant(k, 17.6, 0, -7.6, 15, 5.4);
  boulder(k, 13.2, 0.1, -5.2, 1.3, 0.9, 1.1);
  boulder(k, 23.0, 0.1, -6.8, 1.6, 1.2, 1.3);
  undergrowth(k, 14, () => [k.r(12, 23.6), 0, k.r(-6, -1)], 1.05);
  undergrowth(k, 4, () => [k.r(0.3, 2.1), 0, k.r(-5, -1)], 1.1);
  k.push(at(0, 0, -15));
  thicket(k, 0, 24, 0, 10);
  k.pop();
});

/** Mauer mit prächtigem Tor. */
const mauertor = part((k: Kit) => {
  const g = k.g;
  yard(k, 'tempelboden', -3.4, -0.6, 0xeef0d0);
  yard(k, 'gras', -30, -3.4);
  k.push(at(0, 0, -3.4));
  ruinWall(k, 0, 7.6, 5.0, 1.2, 2);
  ruinWall(k, 16.4, 24, 5.0, 1.2, 3);
  vines(k, 0.6, 7, 4.2, 0.04, 3.2, 0.9);
  vines(k, 17, 23.4, 4.2, 0.04, 3.2, 0.9);
  // Torbau
  g.use('tempelstein', { tint: PALE });
  for (const x of [7.6, 13.6]) {
    g.bevel(x, 0, -2.2, x + 2.8, 6.2, 0.8, 0.07, 'b', 0.55);
    g.use('relief', { tint: PALE, scale: 0.9 }).quad([x + 0.5, 1.3, 0.83], [x + 2.3, 1.3, 0.83], [x + 2.3, 4.9, 0.83], [x + 0.5, 4.9, 0.83]);
    g.use('tempelstein', { tint: PALE });
    g.bevel(x - 0.15, 0, -2.3, x + 2.95, 0.7, 1.0, 0.06, 'b', 0.55);
  }
  g.bevel(7.2, 6.2, -2.4, 16.8, 7.3, 1.1, 0.08, '', 0.8);
  g.use('relief', { tint: PALE, scale: 0.6 }).bevel(7.6, 7.3, -2.1, 16.4, 8.5, 0.8, 0.07, 'b');
  g.use('tempelstein', { tint: STONE, scale: 0.7 });
  for (let i = 0; i < 3; i++) g.bevel(8.4 + i * 1.1, 8.5 + i * 0.6, -1.6, 15.6 - i * 1.1, 9.1 + i * 0.6, 0.3, 0.05, 'b');
  sunDisc(k, 12, 7.5, 0.98, 0.86, 14);
  // Durchgang: dunkle Tiefe mit Treppe und Glut
  stairs(k, 10.4, 13.6, 0, 1.6, -2.2, 1.4, 6);
  g.use('tempelstein', { tint: 0x8b8672 }).quad([10.4, 0, -2.2], [13.6, 0, -2.2], [13.6, 6.2, -2.2], [10.4, 6.2, -2.2], [0.5, 0.5, 0.25, 0.25]);
  fire(k, 11.2, 1.7, -1.7, 0.7);
  fire(k, 12.8, 1.7, -1.7, 0.7);
  k.pop();
  for (const x of [6.4, 17.6]) brazier(k, x, 0, -1.4, 1.3, 1.15);
  undergrowth(k, 6, () => [k.r(0.4, 5.6), 0, k.r(-3, -1.6)], 0.9);
  undergrowth(k, 6, () => [k.r(18.4, 23.6), 0, k.r(-3, -1.6)], 0.9);
  palm(k, 4.4, 0, -7.4, 9, 3);
  palm(k, 20.2, 0, -8, 9.6, 3.1);
  k.push(at(0, 0, -14));
  thicket(k, 0, 24, 0, 10);
  k.pop();
});

/** Ballspielplatz: schräge Ränge, Steinring, Säulen auf der Krone. */
const ballspiel = part((k: Kit) => {
  const g = k.g;
  yard(k, 'gras', -30, -6.6);
  g.use('tempelstein', { tint: STONE });
  g.strip(0, 24, [[-0.6, 0], [-0.6, 1.0], [-1.7, 1.0], [-4.4, 3.0], [-4.4, 5.6], [-7.2, 5.6]], { ao: [0.55, 1, 0.75, 1, 0.75, 1] });
  g.use('tempelstein', { tint: PALE, scale: 0.5 }).bevel(0, 1.0, -1.02, 24, 1.16, -0.5, 0.04, 'lr').bevel(0, 5.6, -4.8, 24, 5.86, -4.2, 0.05, 'lr');
  g.use('relief', { tint: PALE, scale: 0.42 });
  for (let i = 0; i < 4; i++) g.quad([0.5 + i * 6, 0.1, -0.57], [5.5 + i * 6, 0.1, -0.57], [5.5 + i * 6, 0.94, -0.57], [0.5 + i * 6, 0.94, -0.57]);
  g.use('relief', { tint: PALE, scale: 1.0 });
  for (let i = 0; i < 4; i++) g.quad([0.8 + i * 6, 3.3, -4.37], [5.2 + i * 6, 3.3, -4.37], [5.2 + i * 6, 5.3, -4.37], [0.8 + i * 6, 5.3, -4.37]);
  // Steinring über dem Spielfeld
  const ring: P3[] = [];
  const m = k.far ? 9 : 18;
  for (let i = 0; i <= m; i++) ring.push([12, 4.55 + Math.sin((i / m) * 6.2832) * 0.62, -3.1 + Math.cos((i / m) * 6.2832) * 0.62]);
  g.use('tempelstein', { tint: PALE, scale: 0.4 }).tube(ring, 0.2, 8).bevel(11.75, 4.2, -4.5, 12.25, 4.9, -3.6, 0.05, 'k');
  g.use('metall', GOLD).tube(ring.map((p) => [p[0], 4.55 + (p[1] - 4.55) * 0.74, -3.1 + (p[2] + 3.1) * 0.74] as P3), 0.05, 6);
  // kleine Treppen
  for (const x of [5.4, 16.6]) stairs(k, x, x + 2, 1.0, 3.0, -4.35, -1.75, 7);
  for (const x of [2, 9, 15, 22]) column(k, x, 5.6, -6.0, x === 15 ? 1.7 : 3.6, 0.32, x === 15);
  g.use('tempelstein', { tint: STONE, scale: 0.7 }).bevel(1.4, 9.2, -6.5, 9.6, 9.75, -5.5, 0.05, '', 0.8);
  vines(k, 1.6, 9.4, 9.2, -5.5, 2.2, 0.8);
  vines(k, 10, 23.5, 5.7, -4.18, 1.8, 0.5);
  for (const x of [0.9, 23.1]) brazier(k, x, 1.0, -1.25, 0.9, 0.8);
  undergrowth(k, 8, () => [k.r(1, 23), 5.55, k.r(-7, -6.4)], 0.9);
  k.push(at(0, 0, -12));
  thicket(k, 0, 24, 0, 11);
  k.pop();
});

/** Wasserterrassen: drei Stufen, über die ein Bach in ein Becken fällt. */
const kaskaden = part((k: Kit) => {
  const g = k.g;
  yard(k, 'gras', -30, -12.4, 0xe2eac0, 4.4);
  yard(k, 'tempelboden', -3.4, -0.6, 0xeef0d6);
  const step = [[-3.4, 0, 1.5], [-6.4, 1.5, 3.0], [-9.4, 3.0, 4.6]] as const;
  for (const [z, y0, y1] of step) {
    g.use('tempelstein', { tint: STONE }).quad([0, y0 - 0.1, z], [24, y0 - 0.1, z], [24, y1, z], [0, y1, z], [0.6, 0.6, 1, 1]);
    g.use('tempelstein', { tint: PALE, scale: 0.5 });
    for (const [a, b] of [[0, 8.4], [15.6, 24]]) g.bevel(a, y1, z - 0.5, b, y1 + 0.24, z + 0.16, 0.05, 'b' + (a ? 'r' : 'l'));
    g.use('relief', { tint: PALE, scale: 0.5 });
    for (const [a, b] of [[0.8, 7.6], [16.4, 23.2]]) g.quad([a, y0 + 0.22, z + 0.03], [b, y0 + 0.22, z + 0.03], [b, y1 - 0.22, z + 0.03], [a, y1 - 0.22, z + 0.03]);
    // Rinne: Seitenwangen des Bachs
    for (const x of [8.0, 15.4]) g.use('tempelstein', { tint: PALE, scale: 0.5 }).bevel(x, y0 - 0.1, z - 0.4, x + 0.6, y1 + 0.5, z + 0.5, 0.05, 'b', 0.7);
    // Beet oder Rasen auf der Stufe
    for (const [a, b] of [[0, 8.4], [15.6, 24]]) g.use('gras', { tint: 0xe2eac0 }).quad([a, y1 + 0.02, z - 0.5], [b, y1 + 0.02, z - 0.5], [b, y1 + 0.02, z - 3], [a, y1 + 0.02, z - 3]);
    pool(k, 8.4, 15.6, y1 - 0.05, z - 3, z - 0.05);
    waterfall(k, 8.6, 15.4, y0 + (y0 ? -0.05 : 0.18), y1 - 0.02, z + 0.05, 0.42);
  }
  // Becken an der Hofkante
  g.use('tempelstein', { tint: PALE, scale: 0.5 });
  g.bevel(7.4, 0, -0.95, 16.6, 0.5, -0.55, 0.05, 'b', 0.6).bevel(7.4, 0, -3.4, 7.8, 0.5, -0.95, 0.05, 'bf', 0.6).bevel(16.2, 0, -3.4, 16.6, 0.5, -0.95, 0.05, 'bf', 0.6);
  g.use('mosaik', { scale: 0.42, gloss: 0.3 }).quad([7.5, 0.08, -0.54], [16.5, 0.08, -0.54], [16.5, 0.44, -0.54], [7.5, 0.44, -0.54]);
  pool(k, 7.8, 16.2, 0.32, -3.4, -0.95, 0x36b8ae);
  lilies(k, 6, () => [k.r(8.4, 15.6), 0.33, k.r(-1.9, -1.4)]);
  for (const [z, y] of [[-4.9, 1.74], [-7.9, 3.24]]) for (const q of [0, 1]) undergrowth(k, 5, () => [q ? k.r(16.4, 23.6) : k.r(0.4, 7.6), y, z + k.r(-0.9, 0.8)], 0.85);
  for (const x of [3.6, 20.4]) idol(k, x, 0, -2.2, 1.9, 0);
  palm(k, 2.4, 1.7, -5.2, 6.4, 2.7);
  palm(k, 21.8, 3.2, -8.4, 6.8, 2.8);
  boulder(k, 12, 4.4, -13.4, 4.4, 2.6, 2.2);
  k.push(at(0, 4.4, -16));
  thicket(k, 0, 24, 0, 8);
  k.pop();
});

/** Offener Schrein mit Stufendach und goldener Sonne. */
const schrein = part((k: Kit) => {
  const g = k.g;
  yard(k, 'gras', -30);
  for (let i = 0; i < 3; i++) g.use('tempelstein', { tint: i % 2 ? STONE : PALE }).bevel(6 + i * 0.7, i * 0.42, -9.6 + i * 0.7, 18 - i * 0.7, (i + 1) * 0.42, -1.0 - i * 0.7, 0.05, 'b', 0.65);
  const y = 1.26;
  for (const x of [8.6, 15.4]) for (const z of [-3.6, -7.6]) column(k, x, y, z, 4.2, 0.4);
  g.use('tempelstein', { tint: PALE });
  for (let i = 0; i < 4; i++) g.bevel(7.7 + i * 0.85, y + 4.2 + i * 0.66, -8.5 + i * 0.85, 16.3 - i * 0.85, y + 4.86 + i * 0.66, -2.7 - i * 0.85, 0.06, i ? 'b' : '', 0.8);
  g.use('relief', { tint: PALE, scale: 0.3 }).quad([7.8, y + 4.24, -2.68], [16.2, y + 4.24, -2.68], [16.2, y + 4.82, -2.68], [7.8, y + 4.82, -2.68]);
  sunDisc(k, 12, y + 6.1, -4.1, 0.7, 12);
  // Altar mit Kopf
  g.use('relief', { tint: PALE, scale: 0.45 }).bevel(10.8, y, -7, 13.2, y + 0.9, -5.2, 0.05, 'b', 0.6);
  idol(k, 12, y + 0.9, -6.2, 1.9, 0, 0xffb347);
  for (const x of [10, 14]) brazier(k, x, y, -4.2, 0.95, 0.8);
  vines(k, 7.9, 16.1, y + 4.2, -2.75, 1.6, 0.7);
  stairs(k, 10.6, 13.4, 0, 1.26, -2.45, -0.75, 4);
  for (const [x, l] of [[2.6, -0.05], [21.4, 0.05]]) stela(k, x, 0, -3, 3.2, 1.2, l);
  palm(k, 4.6, 0, -6.4, 8, 3);
  palm(k, 19.8, 0, -5.8, 7.2, 2.8);
  giant(k, 21.5, 0, -12.5, 14, 5);
  undergrowth(k, 12, () => [k.chance(0.5) ? k.r(0.4, 5.4) : k.r(18.6, 23.6), 0, k.r(-6, -1)], 1);
  k.push(at(0, 0, -16));
  thicket(k, 0, 24, 0, 9);
  k.pop();
});

/** Trümmerfeld: gestürzte Säulen, Mauerreste, junges Grün. */
const truemmer = part((k: Kit) => {
  const g = k.g;
  yard(k, 'dschungelboden', -28, -0.6, 0xffffff);
  g.use('tempelboden', { tint: 0xe6ecc6 }).quad([4, 0.014, -0.6], [20, 0.014, -0.6], [19, 0.014, -6.2], [6, 0.014, -7]);
  column(k, 4.4, 0, -2.6, 4.8, 0.46);
  column(k, 8.6, 0, -2.6, 1.6, 0.46, true);
  column(k, 16.6, 0, -2.6, 3.1, 0.46, true);
  column(k, 20.8, 0, -2.6, 4.8, 0.46);
  g.use('tempelstein', { tint: MOSSY, scale: 0.7 }).bevel(3.6, 4.8, -3.2, 7.0, 5.4, -2.0, 0.05, '', 0.8).bevel(18.6, 4.8, -3.2, 21.8, 5.4, -2.0, 0.05, '', 0.8);
  drum(k, 10.6, 0, -1.7, 0.45, 1.9, 0.35);
  drum(k, 13.0, 0, -2.6, 0.45, 1.5, -0.5);
  drum(k, 12.0, 0, -4.4, 0.45, 2.3, 1.2);
  k.push(at(0, 0, -8));
  ruinWall(k, 1, 11, 4.2, 1, 7);
  ruinWall(k, 14.6, 23.4, 3.4, 1, 9);
  k.pop();
  vines(k, 3.8, 6.8, 4.9, -1.96, 2, 1);
  vines(k, 18.8, 21.6, 4.9, -1.96, 2.2, 1);
  fern(k, 13.2, 0, -7, 2, 1.4);
  palm(k, 23, 0, -5.4, 7.4, 2.9);
  palm(k, 1.4, 0, -5.8, 6.6, 2.7);
  boulder(k, 15, 0, -5, 1.2, 0.8, 1);
  undergrowth(k, 16, () => [k.r(0.6, 23.4), 0, k.r(-7, -1)], 0.95);
  k.push(at(0, 0, -13));
  thicket(k, 0, 24, 0, 10.5);
  k.pop();
});

/** Würgefeige, die ihre Wurzeln über einen kleinen Tempel legt. */
const wuergefeige = part((k: Kit) => {
  const g = k.g;
  yard(k, 'gras', -30);
  g.use('tempelstein', { tint: STONE }).box(6, 0, -9, 10.6, 4.4, -2.6, 'b', 0.6).box(13.4, 0, -9, 18, 4.4, -2.6, 'b', 0.6).box(10.6, 3.0, -9, 13.4, 4.4, -2.6, '');
  g.use('tempelstein', { tint: 0x6e6a58 }).quad([10.6, 0, -4.4], [13.4, 0, -4.4], [13.4, 3, -4.4], [10.6, 3, -4.4], [0.6, 0.6, 0.3, 0.3]);
  g.use('relief', { tint: PALE, scale: 0.6 }).bevel(5.7, 4.4, -9.2, 18.3, 5.6, -2.3, 0.07, 'b');
  g.use('relief', { tint: PALE, scale: 0.9 }).quad([6.8, 0.9, -2.57], [9.8, 0.9, -2.57], [9.8, 3.6, -2.57], [6.8, 3.6, -2.57]).quad([14.2, 0.9, -2.57], [17.2, 0.9, -2.57], [17.2, 3.6, -2.57], [14.2, 3.6, -2.57]);
  fire(k, 12, 0.3, -3.8, 0.9);
  k.push(at(0, 5.5, 0));
  giant(k, 12.6, 0, -5.6, 11.5, 5.6);
  k.pop();
  // Wurzeln laufen über Dach und Front
  g.use('rinde', { tint: 0xcdbf9f, scale: 1.2 });
  const n = k.far ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const x = 6.4 + (i / (n - 1)) * 11.4 + k.r(-0.25, 0.25);
    const drop = x > 10.4 && x < 13.6 ? k.r(2.4, 3.0) : -0.1;
    const pts: P3[] = [[12.6 + (x - 12.6) * 0.18, 5.9, -5], [12.6 + (x - 12.6) * 0.7, 5.72, -3.2], [x, 5.5, -2.2], [x + k.r(-0.2, 0.2), 4.3, -2.12], [x + k.r(-0.5, 0.5), 2.6, -2.34], [x + k.r(-0.7, 0.7), drop, -2.2]];
    g.tube(pts, 0.24, k.far ? 5 : 7, 0.09);
  }
  vines(k, 6, 18, 5.6, -2.15, 1.7, 0.6);
  stela(k, 3, 0, -2.8, 3.3, 1.2, 0.08);
  stela(k, 21, 0, -2.8, 2.7, 1.1, -0.1);
  boulder(k, 20.4, 0, -6.4, 1.7, 1.3, 1.5);
  broadleaf(k, 19, 0, -3.4, 1.2);
  orchid(k, 5, 0, -2.2, 0.9);
  palm(k, 2, 0, -8, 8.4, 3);
  undergrowth(k, 13, () => [k.chance(0.5) ? k.r(0.4, 5.4) : k.r(18.6, 23.6), 0, k.r(-6, -1)], 1);
  k.push(at(0, 0, -16));
  thicket(k, 0, 24, 0, 10);
  k.pop();
});

/** Torbogen quer über den Weg – hoch genug für Kamera und Antworttafeln. */
const triumphbogen = part((k: Kit) => {
  const g = k.g;
  const z = -12;
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [5.0, 7.6] : [-7.6, -5.0];
    g.use('tempelstein', { tint: PALE });
    g.bevel(a - 0.14, WALK_Y - 0.1, z - 1.6, b + 0.14, 1.1, z + 1.6, 0.06, 'b', 0.55);
    g.bevel(a, 1.1, z - 1.35, b, 9.0, z + 1.35, 0.06, 'b');
    g.use('relief', { tint: PALE, scale: 1.0 }).quad([a + 0.3, 1.6, z + 1.38], [b - 0.3, 1.6, z + 1.38], [b - 0.3, 7.6, z + 1.38], [a + 0.3, 7.6, z + 1.38]);
    g.use('metall', GOLD).box(a - 0.03, 7.9, z - 1.38, b + 0.03, 8.06, z + 1.4, 'b').box(a - 0.03, 1.1, z - 1.38, b + 0.03, 1.22, z + 1.4, 'b');
    // Kragsteine
    g.use('tempelstein', { tint: STONE, scale: 0.7 });
    for (let i = 0; i < 3; i++) {
      const x = 5.0 - i * 0.55;
      g.bevel(s > 0 ? x - 0.55 : -x, 7.9 + i * 0.4, z - 1.1, s > 0 ? x : -x + 0.55, 9.0, z + 1.1, 0.05, s > 0 ? 'rt' : 'lt', 0.8);
    }
    brazier(k, s * 8.6, WALK_Y, z + 0.4, 1.3, 1.1);
  }
  g.use('tempelstein', { tint: PALE }).bevel(-8.0, 9.0, z - 1.6, 8.0, 10.1, z + 1.6, 0.08, '', 0.75);
  g.use('relief', { tint: PALE, scale: 0.65 }).bevel(-7.5, 10.1, z - 1.3, 7.5, 11.4, z + 1.3, 0.07, 'b');
  g.use('tempelstein', { tint: STONE, scale: 0.7 });
  for (let i = 0; i < 3; i++) g.bevel(-5 + i * 1.3, 11.4 + i * 0.7, z - 0.8, 5 - i * 1.3, 12.1 + i * 0.7, z + 0.8, 0.06);
  sunDisc(k, 0, 10.6, z + 1.62, 1.15, 16);
  vines(k, -7.8, -3.2, 9.1, z + 1.65, 2.6, 0.9);
  vines(k, 3.4, 7.8, 9.1, z + 1.65, 2.4, 0.9);
  garland(k, [-4.8, 9.2, z + 1.2], [4.8, 9.2, z + 1.2], 0.5, 0.9);
});

export function buildHof(k: Kit, v: number) {
  k.second = 'lindeA';
  const left = (fn: () => void) => {
    k.facade(-1, FRONT, 0, L, WALK_Y);
    fn();
    k.pop();
  };
  const right = (fn: () => void) => {
    k.facade(1, FRONT, 0, L, WALK_Y);
    fn();
    k.pop();
  };
  switch (v) {
    case 0:
      left(() => stufenpyramide(k, true));
      right(() => saeulengang(k));
      break;
    case 1:
      left(() => goetterkoepfe(k));
      right(() => mauertor(k));
      break;
    case 2:
      left(() => ballspiel(k));
      right(() => ballspiel(k));
      break;
    case 3:
      left(() => kaskaden(k));
      right(() => schrein(k));
      break;
    case 4:
      left(() => truemmer(k));
      right(() => stufenpyramide(k, false));
      triumphbogen(k);
      break;
    default:
      left(() => wuergefeige(k));
      right(() => saeulengang(k));
  }
}
