// Zeichenhilfe für alle Zeichenflächen: Spielschilder, Mindmap als Bild.

/** Pfad eines Rechtecks mit runden Ecken (roundRect gibt es erst ab Safari 16 und Chrome 99). */
export function roundedRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
