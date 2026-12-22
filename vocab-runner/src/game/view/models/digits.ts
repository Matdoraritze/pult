// Ziffern wie Folienballons: Ein Strang mit ovalem Querschnitt wird entlang weicher Bögen gezogen, dahinter liegt
// derselbe Strang breiter und flacher als farbiger Rand. Alle Maße in Ziffernhöhen (1 = von oben bis unten).
import { BufferAttribute, BufferGeometry } from 'three';

export interface Digits {
  glyphs: Record<string, BufferGeometry>;
  /** halbe Breite je Zeichen */
  half: Record<string, number>;
}

type P2 = readonly [number, number];
/** L = Gerade, Q = Bogen über einen Stützpunkt, O = Ring (Mitte, Halbachsen) */
type Stroke = readonly ['L', P2, P2] | readonly ['Q', P2, P2, P2] | readonly ['O', P2, P2];

const T = 0.388;
const GLYPHS: Record<string, readonly Stroke[]> = {
  '0': [['O', [0, 0], [0.228, T]]],
  '1': [['L', [0.05, -T], [0.05, T]], ['Q', [-0.17, 0.2], [-0.02, 0.27], [0.05, T]]],
  '2': [['Q', [-0.215, 0.18], [-0.205, T], [0, T]], ['Q', [0, T], [0.222, T], [0.222, 0.165]], ['Q', [0.222, 0.165], [0.222, 0.01], [-0.205, -T]], ['L', [-0.205, -T], [0.235, -T]]],
  '3': [['Q', [-0.205, 0.255], [-0.165, T], [0, T]], ['Q', [0, T], [0.205, T], [0.205, 0.215]], ['Q', [0.205, 0.215], [0.205, 0.035], [-0.03, 0.035]], ['Q', [-0.03, 0.035], [0.23, 0.035], [0.23, -0.175]], ['Q', [0.23, -0.175], [0.23, -T], [0, -T]], ['Q', [0, -T], [-0.185, -T], [-0.225, -0.235]]],
  '4': [['L', [0.085, T], [-0.24, -0.13]], ['L', [-0.24, -0.13], [0.265, -0.13]], ['L', [0.105, 0.36], [0.105, -T]]],
  '5': [['L', [0.205, T], [-0.165, T]], ['L', [-0.165, T], [-0.195, 0.03]], ['Q', [-0.195, 0.03], [-0.09, 0.115], [0.02, 0.115]], ['Q', [0.02, 0.115], [0.232, 0.105], [0.232, -0.13]], ['Q', [0.232, -0.13], [0.232, -T], [0, -T]], ['Q', [0, -T], [-0.165, -T], [-0.222, -0.255]]],
  '6': [['Q', [0.14, T], [-0.226, 0.29], [-0.226, -0.148]], ['Q', [-0.226, -0.148], [-0.226, -T], [0, -T]], ['Q', [0, -T], [0.226, -T], [0.226, -0.148]], ['Q', [0.226, -0.148], [0.226, 0.092], [0.01, 0.092]], ['Q', [0.01, 0.092], [-0.13, 0.092], [-0.205, -0.02]]],
  '7': [['L', [-0.215, T], [0.215, T]], ['Q', [0.215, T], [0.01, 0.04], [-0.075, -T]]],
  '8': [['O', [0, 0.203], [0.188, 0.185]], ['O', [0, -0.165], [0.226, 0.223]]],
  '9': [['Q', [-0.14, -T], [0.226, -0.29], [0.226, 0.148]], ['Q', [0.226, 0.148], [0.226, T], [0, T]], ['Q', [0, T], [-0.226, T], [-0.226, 0.148]], ['Q', [-0.226, 0.148], [-0.226, -0.092], [-0.01, -0.092]], ['Q', [-0.01, -0.092], [0.13, -0.092], [0.205, 0.02]]],
  '×': [['L', [-0.17, -0.17], [0.17, 0.17]], ['L', [-0.17, 0.17], [0.17, -0.17]]],
};

/** Gold vorn, Rand dahinter: halbe Breite, halbe Tiefe, Lage nach hinten, Punkte rundherum */
const LAYERS = [
  { r: 0.112, depth: 0.105, z: 0, around: 16 },
  { r: 0.155, depth: 0.085, z: -0.055, around: 10 },
] as const;

interface Path {
  closed: boolean;
  /** x, y, Richtung x, Richtung y */
  pts: [number, number, number, number][];
}

/** Punkt und Richtung auf einem Strich, u von 0 bis 1. */
function on(s: Stroke, u: number): [number, number, number, number] {
  let x: number, y: number, dx: number, dy: number;
  if (s[0] === 'O') {
    // etwas voller als eine Ellipse (Superellipse), damit das Loch gleichmäßig schmal bleibt
    const a = (0.5 - u) * Math.PI * 2;
    const c = Math.cos(a);
    const n = Math.sin(a);
    const e = 2.2;
    const k = (Math.abs(c) ** e + Math.abs(n) ** e) ** (-1 / e);
    x = s[1][0] + n * k * s[2][0];
    y = s[1][1] + c * k * s[2][1];
    // Tangente: senkrecht zum Gradienten der Umrissgleichung
    const px = (x - s[1][0]) / s[2][0];
    const py = (y - s[1][1]) / s[2][1];
    const gx = (Math.sign(px) * Math.abs(px) ** (e - 1)) / s[2][0];
    const gy = (Math.sign(py) * Math.abs(py) ** (e - 1)) / s[2][1];
    dx = -gy;
    dy = gx;
  } else if (s[0] === 'L') {
    dx = s[2][0] - s[1][0];
    dy = s[2][1] - s[1][1];
    x = s[1][0] + dx * u;
    y = s[1][1] + dy * u;
  } else {
    const v = 1 - u;
    x = v * v * s[1][0] + 2 * u * v * s[2][0] + u * u * s[3][0];
    y = v * v * s[1][1] + 2 * u * v * s[2][1] + u * u * s[3][1];
    dx = 2 * v * (s[2][0] - s[1][0]) + 2 * u * (s[3][0] - s[2][0]);
    dy = 2 * v * (s[2][1] - s[1][1]) + 2 * u * (s[3][1] - s[2][1]);
  }
  const l = Math.hypot(dx, dy) || 1;
  return [x, y, dx / l, dy / l];
}

/** Striche, die weich ineinander übergehen, werden ein Strang; Ecken bleiben zwei Stränge mit runden Enden. */
function paths(strokes: readonly Stroke[]): Path[] {
  const out: Path[] = [];
  for (const s of strokes) {
    // erst dicht abtasten, dann so ausdünnen, dass enge Bögen mehr Punkte behalten
    const raw = Array.from({ length: 97 }, (_, i) => on(s, i / 96));
    const pts: Path['pts'] = [raw[0]];
    let len = 0;
    let turn = 0;
    for (let i = 1; i < raw.length; i++) {
      const [ax, ay, adx, ady] = raw[i - 1];
      const [bx, by, bdx, bdy] = raw[i];
      len += Math.hypot(bx - ax, by - ay);
      turn += Math.abs(Math.atan2(adx * bdy - ady * bdx, adx * bdx + ady * bdy));
      if (i === raw.length - 1 || len / 0.13 + turn / 0.2 >= 1) {
        pts.push(raw[i]);
        len = turn = 0;
      }
    }
    if (s[0] === 'O') {
      pts.pop();
      out.push({ closed: true, pts });
      continue;
    }
    const last = out[out.length - 1];
    const end = last && !last.closed ? last.pts[last.pts.length - 1] : null;
    const flow = end && Math.hypot(end[0] - pts[0][0], end[1] - pts[0][1]) < 1e-6 && end[2] * pts[0][2] + end[3] * pts[0][3] > 0.97;
    if (flow) last.pts.push(...pts.slice(1));
    else out.push({ closed: false, pts });
  }
  return out;
}

function glyph(strokes: readonly Stroke[]): { geometry: BufferGeometry; half: number } {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  let half = 0.1;
  LAYERS.forEach(({ r, depth, z, around }, kind) => {
    for (const { closed, pts } of paths(strokes)) {
      const first = pos.length / 3;
      let rings = 0;
      /** Ring um den Strang; lift 0–1 führt am offenen Ende in die runde Kappe */
      const ring = ([x, y, dx, dy]: Path['pts'][number], lift: number, way: number) => {
        const s = Math.sqrt(Math.max(0, 1 - lift * lift));
        for (let i = 0; i < around; i++) {
          const a = (i / around) * Math.PI * 2;
          const c = Math.cos(a);
          const n = Math.sin(a);
          // quer zur Laufrichtung (dy, −dx), nach vorn z
          const px = x + dy * c * r * s + dx * way * lift * r;
          const py = y - dx * c * r * s + dy * way * lift * r;
          pos.push(px, py, z + n * depth * s);
          const nx = (dy * c * s + dx * way * lift) / r;
          const ny = (-dx * c * s + dy * way * lift) / r;
          const nz = (n * s) / depth;
          const l = Math.hypot(nx, ny, nz) || 1;
          nrm.push(nx / l, ny / l, nz / l, kind);
          half = Math.max(half, Math.abs(px));
        }
        rings++;
      };
      const cap = [0.999, 0.92, 0.7, 0.38];
      if (!closed) for (const c of cap) ring(pts[0], c, -1);
      for (const p of pts) ring(p, 0, 1);
      if (!closed) for (const c of [...cap].reverse()) ring(pts[pts.length - 1], c, 1);
      const spans = closed ? rings : rings - 1;
      for (let j = 0; j < spans; j++)
        for (let i = 0; i < around; i++) {
          const a = first + j * around + i;
          const b = first + j * around + ((i + 1) % around);
          const c = first + ((j + 1) % rings) * around + i;
          const d = first + ((j + 1) % rings) * around + ((i + 1) % around);
          idx.push(a, d, b, a, c, d);
        }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  // w: 0 = Gold, 1 = Rand
  geometry.setAttribute('aNrm', new BufferAttribute(new Float32Array(nrm), 4));
  geometry.setIndex(idx);
  return { geometry, half };
}

export function buildDigits(): Digits {
  const d: Digits = { glyphs: {}, half: {} };
  for (const [ch, s] of Object.entries(GLYPHS)) {
    const { geometry, half } = glyph(s);
    d.glyphs[ch] = geometry;
    d.half[ch] = half;
  }
  return d;
}
