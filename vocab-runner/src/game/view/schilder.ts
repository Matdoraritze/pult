// Straßenschilder der Wissensstadt: der Name jedes Themas, emailliert in der Farbe seines Fachs. Die Namen kommen vom
// Lernstand, deshalb malt sie die Seite selbst; Rahmen und Pfosten baut der Worker (world/viertel.ts).
import { Texture, type BufferGeometry, type ShaderMaterial } from 'three';
import { layoutBoardText } from './board-text';
import { canvasTexture, roundedRect } from './canvas';
import { signMaterial } from './materials';
import { Geo } from './mesh';
import { PLATE, PLOTS, PLOT_AT, type PlateText, type TownBlock } from './world/bauplan';

/** Ein Schild im Bildbogen (Bildpunkte) */
const W = 384;
const H = Math.round((W * PLATE.h) / PLATE.w);
const COLS = 4;
const FONT = '"Inter Variable", system-ui, sans-serif';

function draw(g: CanvasRenderingContext2D, x: number, y: number, p: PlateText) {
  g.save();
  g.translate(x, y);
  g.fillStyle = p.color;
  g.fillRect(0, 0, W, H);
  // Wölbung des Emails: oben heller, unten dunkler
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(0,0,0,0.12)');
  v.addColorStop(1, 'rgba(0,0,0,0.34)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 4;
  roundedRect(g, 9, 9, W - 18, H - 18, 12);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const [w, h] = [W - 44, H - 62];
  const { lines, size, sx } = layoutBoardText(
    (t, s) => {
      g.font = `800 ${s}px ${FONT}`;
      return g.measureText(t).width;
    },
    p.title,
    w,
    h,
    { maxSize: 54 },
  );
  g.font = `800 ${size}px ${FONT}`;
  lines.forEach((t, i) => {
    g.save();
    g.translate(W / 2, 19 + h / 2 + (i - (lines.length - 1) / 2) * size * 1.02);
    g.scale(sx, 1);
    g.fillText(t, 0, 0);
    g.restore();
  });
  g.globalAlpha = 0.86;
  let px = 25;
  do g.font = `600 ${px--}px ${FONT}`;
  while (px > 15 && g.measureText(p.sub).width > w);
  g.fillText(p.sub, W / 2, H - 29, w);
  g.restore();
}

export class TownPlates {
  readonly map: { value: Texture } = { value: new Texture() };
  readonly material: ShaderMaterial = signMaterial(this.map);
  private nets = new Map<TownBlock, BufferGeometry>();
  /** Bild oder Netze liegen noch nicht auf der Grafikkarte */
  stale = false;

  /** Alle Schilder neu malen. Netze alter Abschnitte gibt drop frei, sobald sie niemand mehr zeigt. */
  set(blocks: readonly TownBlock[]) {
    const all = blocks.flatMap((b) => b.plates.map((p, i) => ({ b, p, i }))).filter((x) => x.p);
    if (!all.length) return;
    const rows = Math.ceil(all.length / COLS);
    const [w, h] = [COLS * W, rows * H];
    const old = this.map.value;
    this.map.value = canvasTexture(w, h, (g) => all.forEach(({ p }, n) => draw(g, (n % COLS) * W, Math.floor(n / COLS) * H, p!)));
    old.dispose();
    const spot = new Map(all.map(({ b, i }, n) => [`${blocks.indexOf(b)}:${i}`, n]));
    blocks.forEach((b, q) => {
      const g = new Geo(PLOTS * 8);
      for (let i = 0; i < PLOTS; i++) {
        const n = spot.get(`${q}:${i}`);
        if (n === undefined) continue;
        const { side, t } = PLOT_AT[i];
        const x0 = side < 0 ? -PLATE.x - PLATE.w : PLATE.x;
        const x1 = x0 + PLATE.w;
        const y0 = PLATE.y;
        const y1 = y0 + PLATE.h;
        // drei Bildpunkte Rand: So genau sind die Bildorte im Netz nicht
        const u0 = ((n % COLS) * W + 3) / w;
        const u1 = ((n % COLS) * W + W - 3) / w;
        const v0 = (Math.floor(n / COLS) * H + 3) / h;
        const v1 = (Math.floor(n / COLS) * H + H - 3) / h;
        g.raw(0, 0.35, 0, 0.3);
        // Vorderseite für alle, die darauf zulaufen, Rückseite für die Kamera im Menü – beide lesbar
        for (const s of [1, -1]) {
          const z = -(t + PLATE.t) + s * 0.036;
          const [l, r] = s > 0 ? [x0, x1] : [x1, x0];
          const a = g.vert(l, y0, z, 0, 0, s, s, 0, 0, u0, v1);
          const b1 = g.vert(r, y0, z, 0, 0, s, s, 0, 0, u1, v1);
          const c = g.vert(r, y1, z, 0, 0, s, s, 0, 0, u1, v0);
          const d = g.vert(l, y1, z, 0, 0, s, s, 0, 0, u0, v0);
          g.tri(a, b1, c).tri(a, c, d);
        }
      }
      this.nets.get(b)?.dispose();
      this.nets.set(b, g.build());
    });
    this.stale = true;
  }

  net(b: TownBlock): BufferGeometry | undefined {
    return this.nets.get(b);
  }

  /** Netze freigeben, die zu keinem dieser Abschnitte mehr gehören */
  drop(keep: ReadonlySet<TownBlock>) {
    for (const [b, g] of this.nets)
      if (!keep.has(b)) {
        g.dispose();
        this.nets.delete(b);
      }
  }

  dispose() {
    this.drop(new Set());
    this.map.value.dispose();
    this.material.dispose();
  }
}
