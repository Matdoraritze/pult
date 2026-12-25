// Selbst gezeichnete Bilder (Schilder, Tafeln) als Textur.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';

/** Bildbogen auf einer Zeichenfläche. */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, aniso = 4): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.flipY = false;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = aniso;
  return t;
}

export { roundedRect } from '../../pfad';
