// Steht irgendwo ein Bauteil offen? Flächen sind nur von vorn zu sehen: Fehlt eine Stirnseite oder zeigt sie nach innen,
// blickt man durch das Bauteil hindurch. Ein kleiner Zeichner ohne Grafikkarte prüft das aus den Augen des Läufers: An
// jedem Bildpunkt muss die vorderste Fläche ihre Vorderseite zeigen.
import { Matrix4 } from 'three';
import { expect, it } from 'vitest';
import { CameraRig } from '../../src/game/view/camera';
import { baseOf, keyOf, townKey } from '../../src/game/view/world/names';
import { buildKit } from '../../src/game/view/world/parts';
import { VARIANTS, ZoneSequence, kindsOf, type ChunkInfo } from '../../src/game/view/world/sequence';

/** Länge eines Abschnitts, Wechsel auf die genaue Fassung in der niedrigen Stufe, Sichtweite (m) */
const L = 24;
const NEAR = 34;
const VIEW = 170;
/** Hochformat eines Handys, halbe Auflösung */
const [W, H] = [195, 422];
/** Näher an der Kamera wird abgeschnitten */
const CUT = 0.2;

interface Net {
  key: string;
  pos: Float32Array;
  idx: Uint32Array;
  /** Schilder haben durchsichtige Ecken: Ihre Rückseite zählt nicht. */
  oneSided: boolean;
}

const cache = new Map<string, Net[]>();
function nets(key: string): Net[] {
  let list = cache.get(key);
  if (!list) {
    const kit = buildKit(key);
    list = (['g', 'glass', 'water', 'sign'] as const)
      .filter((part) => kit[part].ni)
      .map((part) => {
        const b = kit[part].build();
        return { key: `${key} ${part}`, pos: b.attributes.position.array as Float32Array, idx: b.index!.array as Uint32Array, oneSided: part === 'sign' };
      });
    cache.set(key, list);
  }
  return list;
}

/** Tiefe (1/Abstand) und die Rückseite, die dort vorn liegt (0 = Vorderseite oder Himmel) */
const depth = new Float32Array(W * H);
const open = new Int32Array(W * H);
let backs: string[] = [];

function draw(m: Matrix4, net: Net, s0: number, mirror: boolean) {
  const e = m.elements;
  const n = net.pos.length / 3;
  const v = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = mirror ? -net.pos[i * 3] : net.pos[i * 3];
    const y = net.pos[i * 3 + 1];
    const z = net.pos[i * 3 + 2] - s0;
    v[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
    v[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    v[i * 3 + 2] = e[3] * x + e[7] * y + e[11] * z + e[15];
  }
  for (let t = 0; t < net.idx.length; t += 3) {
    const raw = [0, 1, 2].map((q) => net.idx[t + q] * 3);
    if (raw.every((i) => v[i + 2] < CUT)) continue;
    let p = raw.map((i) => [v[i], v[i + 1], v[i + 2]]);
    if (p.some((q) => q[2] < CUT))
      p = p.flatMap((a, i) => {
        const b = p[(i + 1) % 3];
        const f = (CUT - a[2]) / (b[2] - a[2]);
        const cut = a[2] < CUT !== b[2] < CUT ? [[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, CUT]] : [];
        return a[2] < CUT ? cut : [a, ...cut];
      });
    const s = p.map(([x, y, w]) => [(x / w + 1) * 0.5 * W, (1 - y / w) * 0.5 * H, 1 / w]);
    for (let f = 1; f + 1 < s.length; f++) {
      const [a, b, c] = [s[0], s[f], s[f + 1]];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      // Bildzeilen laufen nach unten: vorn heißt negative Fläche, im gespiegelten Abschnitt umgekehrt
      const back = mirror ? area < 0 : area > 0;
      if (Math.abs(area) < 1e-6 || (back && net.oneSided)) continue;
      let id = 0;
      const y1 = Math.min(H - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
      const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5));
      const x1 = Math.min(W - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5));
      for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const w = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const d = u * a[2] + w * b[2] + (1 - u - w) * c[2];
          const i = y * W + x;
          // liegen zwei Lagen Rücken an Rücken (Wimpel), zählt die vordere
          if (d <= depth[i] * (back ? 1.00002 : 0.9999)) continue;
          depth[i] = Math.max(d, depth[i]);
          if (back && !id) id = backs.push(`${net.key} bei ${[0, 1, 2].map((q) => net.pos[raw[0] + q].toFixed(1)).join(' ')}`);
          open[i] = back ? id : 0;
        }
    }
  }
}

it.each(['stadt', 'tempel'] as const)('%s: kein Bauteil steht offen, überall ist die Vorderseite zu sehen', (world) => {
  const rig = new CameraRig();
  rig.setView(W / H, 844);
  rig.attract = rig.attractTarget = 0;
  const route = new ZoneSequence(1, world);
  route.calm = false; // sonst kommen keine Tunnel vor
  const chunks: ChunkInfo[] = [];
  // jeder dritte Abschnitt am Startplatz gehört der Wissensstadt (siehe World.settle)
  const plans = ['070.171.272.373', '470.571.030.140', '010.120.-.360', '-.420.-.-'];
  let home = 0;
  const more = () => {
    const c = route.next(chunks.length * L);
    const mine = (c.kind === 'city' || c.kind === 'hof') && home++ % 3 === 2;
    const v = Math.floor(home / 3) % plans.length;
    chunks.push(mine ? { ...c, kind: world === 'stadt' ? 'viertel' : 'tempelviertel', variant: v, mirror: false, block: { plan: plans[v], plates: [] } } : c);
  };
  const body = (c: ChunkInfo, far: boolean) => (c.block ? townKey(c.kind, c.block.plan, far) : keyOf(c.kind, c.variant, far));
  while (chunks.length < 9) more();
  const all = kindsOf(world).reduce((n, k) => n + VARIANTS[k], 0) + plans.length;
  const seen = new Set<string>();
  let sum = 0;
  let views = 0;
  for (let n = 0; seen.size < all; n++) {
    expect(n, 'jeder Abschnitt kommt irgendwann vor').toBeLessThan(400);
    more();
    const here = `${chunks[n].kind}${chunks[n].variant}`;
    if (seen.has(here)) continue;
    seen.add(here);
    for (const [i, at] of [-10, 2, 14].entries()) {
      const s = Math.max(20, n * L + at);
      const lane = [-2.5, 2.5, 0][(i + seen.size) % 3];
      for (let q = 0; q < 120; q++) rig.update(1 / 30, lane, 0, s, 0.3, false);
      rig.cam.updateMatrixWorld();
      const eye = -rig.cam.position.z;
      const m = new Matrix4().multiplyMatrices(rig.cam.projectionMatrix, rig.cam.matrixWorld.clone().invert());
      depth.fill(0);
      open.fill(0);
      backs = [];
      for (const c of chunks) {
        if (c.s0 + L < eye || c.s0 > eye + VIEW) continue;
        const far = Math.max(c.s0 - eye, eye - c.s0 - L) > NEAR;
        const base = baseOf(c.kind);
        for (const net of nets(body(c, far))) draw(m, net, c.s0, c.mirror);
        if (base) for (const net of nets(keyOf(base, 0, far))) draw(m, net, c.s0, false);
      }
      const spots = new Map<number, number>();
      for (const id of open) if (id) spots.set(id, (spots.get(id) ?? 0) + 1);
      const px = [...spots.values()].reduce((a, b) => a + b, 0);
      const worst = [...spots].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, k]) => `${k} Bildpunkte: ${backs[id - 1]}`);
      // einzelne Bildpunkte an Umrissen bleiben immer übrig (gemessen: höchstens 12 von 82 290, im Mittel 2)
      expect(px, `${here}, ${at} m: offen\n${worst.join('\n')}\n`).toBeLessThan(30);
      sum += px;
      views++;
    }
  }
  // Ranken, Stufen und Zinnen der Tempelstadt haben viel mehr Umriss (gemessen: Viertel 2, Tempelstadt 8)
  expect(sum / views, 'offene Bildpunkte im Mittel').toBeLessThan(world === 'stadt' ? 5 : 10);
}, 60_000);
