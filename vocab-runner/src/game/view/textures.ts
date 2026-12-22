// Prozedurale Texturen (auf Canvas gezeichnet) – keine Bilddateien nötig, scharf in jeder Auflösung.
import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { makeRng } from '../util';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finish(c: HTMLCanvasElement, repeat = false, anisotropy = 4): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.minFilter = LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/**
 * Gleisbett einer Spur: Schotter mit Betonschwellen. Kachel = 2,5 m breit × 2,4 m lang (4 Schwellen).
 */
export function trackTexture(anisotropy: number): Texture {
  const W = 512, H = 512;
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  const rng = makeRng(42);
  g.fillStyle = '#857e75';
  g.fillRect(0, 0, W, H);
  // Schotter: viele kleine Steine in warmen Grautönen
  for (let i = 0; i < 9000; i++) {
    const x = rng() * W, y = rng() * H;
    const l = 100 + rng() * 50;
    g.fillStyle = `rgb(${l + 8},${l + 3},${l - 4})`;
    const r = 0.8 + rng() * 2.2;
    g.beginPath();
    g.ellipse(x, y, r * (0.8 + rng() * 0.6), r, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // leichte Abdunklung zur Spurmitte hin (Ölspur) und zu den Rändern
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, 'rgba(30,28,26,0.25)');
  grad.addColorStop(0.12, 'rgba(30,28,26,0)');
  grad.addColorStop(0.5, 'rgba(30,28,26,0.12)');
  grad.addColorStop(0.88, 'rgba(30,28,26,0)');
  grad.addColorStop(1, 'rgba(30,28,26,0.25)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // Schwellen
  const sleepers = 4;
  const sw = W * (2.2 / 2.5);
  const sx = (W - sw) / 2;
  const sh = H * (0.22 / 2.4);
  for (let i = 0; i < sleepers; i++) {
    const y = (i + 0.5) * (H / sleepers) - sh / 2;
    g.fillStyle = 'rgba(40,34,28,0.22)';
    g.fillRect(sx + 2, y + 5, sw, sh);
    const sg = g.createLinearGradient(0, y, 0, y + sh);
    sg.addColorStop(0, '#aaa298');
    sg.addColorStop(0.5, '#a0988d');
    sg.addColorStop(1, '#8f877c');
    g.fillStyle = sg;
    g.fillRect(sx, y, sw, sh);
    // Schienenbefestigungen
    g.fillStyle = '#5b5f65';
    for (const fx of [0.5 - 0.72 / 2.5, 0.5 + 0.72 / 2.5]) g.fillRect(fx * W - 9, y + sh * 0.2, 18, sh * 0.6);
  }
  return finish(c, true, anisotropy);
}

/** Weicher, runder Schatten. */
export function blobTexture(): Texture {
  const c = canvas(128, 128);
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/** Weiches Leuchten (Mitte hell, zum Rand ganz durchsichtig) – z. B. Tageslicht am Tunnelausgang. */
export function glowTexture(): Texture {
  const c = canvas(128, 128);
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/** Weicher Punkt für Partikel. */
export function dotTexture(): Texture {
  const c = canvas(64, 64);
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

export const STATION_NAMES = ['Westhafen', 'Marktplatz', 'Nordpark', 'Kanalstraße', 'Lindenhof', 'Uferweg', 'Sternwarte', 'Hauptbahnhof'];

/** Stationsschilder (8 Namen untereinander) – Atlas für eine einzige Textur. */
export function stationSignAtlas(fontFamily: string): Texture {
  const W = 1024, rowH = 128;
  const c = canvas(W, rowH * STATION_NAMES.length);
  const g = c.getContext('2d')!;
  STATION_NAMES.forEach((name, i) => {
    const y = i * rowH;
    g.fillStyle = '#1f4f8f';
    g.fillRect(0, y, W, rowH);
    g.fillStyle = '#2a63ad';
    g.fillRect(0, y, W, 10);
    g.fillStyle = '#ffffff';
    g.font = `700 70px ${fontFamily}`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillText(name, W / 2, y + rowH / 2 + 4);
  });
  return finish(c, false, 8);
}
