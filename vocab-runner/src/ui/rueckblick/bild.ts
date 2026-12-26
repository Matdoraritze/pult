// Wochenrückblick als Bild: Sieben Häuser am Abend, jedes ein Tag, so hoch wie die Zahl der richtigen Antworten.
// Gezeichnet wird hier im Browser; das Bild verlässt das Gerät nur, wenn man es selbst teilt.
import type { HighlightKind, Week } from '../../lernen/rueckblick';
import { weekLabel } from '../../lernen/rueckblick';
import { roundedRect } from '../../pfad';

export const WIDTH = 1080;
export const HEIGHT = 1350;

const INK = '#10282b';
const INK_2 = '#4d6265';
const ORANGE = '#ff6a3d';
const PAPER = '#edf2f0';
const WINDOW = '#ffd98a';

/** Zeichnungen der Höhepunkte, 24 × 24, als Linien */
const GLYPHS: Record<HighlightKind, string> = {
  fehler: 'm5 12.5 4.5 4.5L19 7.5',
  note: 'M7 4h10v16H7zM10 8.5h4M10 12h4M10 15.5h2',
  reise: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5s1.2-6.1 3.6-8.5',
  trophaee: 'M8 4.5h8v5a4 4 0 0 1-8 0zM8 6H5c0 3 1 4.5 3.2 4.8M16 6h3c0 3-1 4.5-3.2 4.8M12 13.5V17M8.5 19.5h7M12 17c-1.5 0-2.5 1-2.5 2.5M12 17c1.5 0 2.5 1 2.5 2.5',
  runde: 'M13 3.5 6 13.5h5l-1 7 7-10h-5z',
  tag: 'M5 20V10l7-5.5L19 10v10zM10 20v-5h4v5',
  mehr: 'M12 19V5.5M6.5 11 12 5.5l5.5 5.5',
  karten: 'M8 7.5h9.5v12H8zM6 16.5V4.5h9',
};

const title = (size: number, weight = 720) => `${weight} ${size}px 'Gabarito Variable', 'Inter Variable', system-ui, sans-serif`;
const body = (size: number, weight = 500) => `${weight} ${size}px 'Inter Variable', system-ui, sans-serif`;

/** Text, der in die Breite passt: erst kleiner, dann mit Auslassung */
function fit(g: CanvasRenderingContext2D, text: string, font: (size: number) => string, size: number, least: number, width: number): string {
  for (let s = size; s >= least; s -= 2) {
    g.font = font(s);
    if (g.measureText(text).width <= width) return text;
  }
  let t = text;
  while (t.length > 4 && g.measureText(`${t}…`).width > width) t = t.slice(0, -1).trimEnd();
  return `${t}…`;
}

function picture(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    // ohne Netz und noch nie geladen: Die Karte entsteht auch ohne Figur
    img.onerror = () => done(null);
    img.src = src;
  });
}

/** Ein Bild der laufenden Figur: zwölf nebeneinander, zwei Reihen (siehe Startseite) */
const FRAME = { w: 280, h: 336, col: 4 };

function sky(g: CanvasRenderingContext2D, ground: number) {
  const s = g.createLinearGradient(0, 0, 0, ground);
  s.addColorStop(0, '#0a3b43');
  s.addColorStop(0.45, '#0e5a61');
  s.addColorStop(0.78, '#3d8f8b');
  s.addColorStop(1, '#f3b77f');
  g.fillStyle = s;
  g.fillRect(0, 0, WIDTH, ground);
  // ein paar Sterne im dunklen Teil, immer dieselben
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) {
    const x = (i * 397 + 71) % WIDTH;
    const y = 26 + ((i * 211) % 330);
    g.globalAlpha = 0.18 + ((i * 7) % 5) * 0.07;
    g.beginPath();
    g.arc(x, y, i % 4 === 0 ? 2.6 : 1.7, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Sonne hinter den Häusern
  const glow = g.createRadialGradient(812, ground - 96, 40, 812, ground - 96, 420);
  glow.addColorStop(0, 'rgba(255, 214, 138, 0.75)');
  glow.addColorStop(1, 'rgba(255, 214, 138, 0)');
  g.fillStyle = glow;
  g.fillRect(0, ground - 520, WIDTH, 520);
  g.fillStyle = '#ffdc94';
  g.beginPath();
  g.arc(812, ground - 96, 104, 0, Math.PI * 2);
  g.fill();
  // ferne Dächer
  g.fillStyle = 'rgba(14, 90, 97, 0.34)';
  for (let x = -20, i = 0; x < WIDTH; i++) {
    const w = 70 + ((i * 53) % 60);
    const h = 60 + ((i * 89) % 95);
    g.fillRect(x, ground - h, w, h);
    x += w + 6;
  }
}

/** Haus für einen Tag. Die ganze Höhe samt Dach entspricht dem Wert. */
function house(g: CanvasRenderingContext2D, x: number, ground: number, w: number, h: number, i: number, best: boolean) {
  const top = ground - h;
  const roof = Math.min(h * 0.3, [38, 14, w / 2, 26][i % 4]);
  g.fillStyle = best ? ORANGE : '#12474e';
  g.beginPath();
  g.moveTo(x, ground);
  g.lineTo(x, top + roof);
  if (i % 4 === 0) g.lineTo(x + w / 2, top); // Giebel
  else if (i % 4 === 1) {
    // Treppengiebel
    g.lineTo(x + w * 0.2, top + roof);
    g.lineTo(x + w * 0.2, top);
    g.lineTo(x + w * 0.8, top);
    g.lineTo(x + w * 0.8, top + roof);
  } else if (i % 4 === 2) g.ellipse(x + w / 2, top + roof, w / 2, roof, 0, Math.PI, 0);
  else g.lineTo(x + w * 0.35, top); // Pult
  g.lineTo(x + w, top + roof);
  g.lineTo(x + w, ground);
  g.closePath();
  g.fill();
  // Licht von der Sonne auf der rechten Seite
  const lit = g.createLinearGradient(x, 0, x + w, 0);
  lit.addColorStop(0, 'rgba(255, 255, 255, 0)');
  lit.addColorStop(1, 'rgba(255, 224, 170, 0.22)');
  g.fillStyle = lit;
  g.fill();
  // Fenster: so viele Reihen, wie ganz hineinpassen
  const [ww, wh, gap] = [18, 24, 14];
  const door = h > 74;
  const from = top + roof + 14;
  const to = ground - (door ? 56 : 12);
  const left = x + (w - 3 * ww - 2 * gap) / 2;
  for (let y = from, r = 0; y + wh <= to; y += wh + 14, r++)
    for (let c = 0; c < 3; c++) {
      const on = (r * 5 + c * 3 + i * 2) % 7 !== 0;
      g.fillStyle = on ? WINDOW : best ? 'rgba(16, 40, 43, 0.34)' : 'rgba(255, 255, 255, 0.12)';
      roundedRect(g, left + c * (ww + gap), y, ww, wh, 4);
      g.fill();
    }
  if (door) {
    g.fillStyle = best ? INK : '#0a3036';
    g.beginPath();
    g.moveTo(x + w / 2 - 15, ground);
    g.lineTo(x + w / 2 - 15, ground - 28);
    g.arc(x + w / 2, ground - 28, 15, Math.PI, 0);
    g.lineTo(x + w / 2 + 15, ground);
    g.fill();
  }
}

/** Tag ohne Antworten: ein Baum im freien Garten */
function tree(g: CanvasRenderingContext2D, x: number, ground: number) {
  g.fillStyle = '#5a4330';
  g.fillRect(x - 5, ground - 34, 10, 34);
  g.fillStyle = '#2f7d5c';
  for (const [dx, dy, r] of [[0, -62, 26], [-19, -44, 19], [19, -45, 19]]) {
    g.beginPath();
    g.arc(x + dx, ground + dy, r, 0, Math.PI * 2);
    g.fill();
  }
}

function brand(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.save();
  g.translate(x, y);
  g.scale(size / 48, size / 48);
  g.fillStyle = ORANGE;
  g.fill(new Path2D('M4 24a20 20 0 0 1 40 0v14a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6Z'));
  g.fillStyle = '#0a3b43';
  g.fill(new Path2D('M14.5 44V24a9.5 9.5 0 0 1 19 0v20Z'));
  g.fillStyle = '#ffffff';
  g.fill(new Path2D('m24 24 1.6 20h-3.2Z'));
  g.restore();
}

/** @param character  Kennung der gewählten Figur */
export async function drawWeek(w: Week, character: string): Promise<HTMLCanvasElement> {
  const [figure] = await Promise.all([picture(`start/${character}.webp`), ...[title(60), body(30), body(30, 700)].map((f) => document.fonts?.load(f).catch(() => null))]);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d')!;
  const ground = 800;
  const panel = 1000;
  const total = w.correct + w.wrong;
  sky(g, ground);

  // Kopf
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffffff';
  g.font = title(46, 680);
  g.fillText('Mein Wochenrückblick', 72, 104);
  g.fillStyle = 'rgba(255, 255, 255, 0.86)';
  g.font = body(30);
  g.fillText(weekLabel(w), 72, 150);
  g.textAlign = 'right';
  g.fillStyle = '#ffffff';
  g.font = title(32, 700);
  g.fillText('Vocab Runner', WIDTH - 72, 102);
  brand(g, WIDTH - 72 - g.measureText('Vocab Runner').width - 58, 68, 44);
  g.textAlign = 'left';
  // die Zahl der Woche
  const big = w.correct.toLocaleString('de-DE');
  g.fillStyle = '#ffffff';
  g.font = title(190, 760);
  g.fillText(big, 66, 338);
  const after = 66 + g.measureText(big).width + 26;
  g.font = title(44, 660);
  g.fillText('richtige', after, 290);
  g.fillText(w.correct === 1 ? 'Antwort' : 'Antworten', after, 338);
  g.fillStyle = 'rgba(255, 255, 255, 0.92)';
  g.font = body(30, 560);
  const facts = [
    ...(total ? [`${Math.round((w.correct / total) * 100)} % richtig`] : []),
    `${w.learnDays} ${w.learnDays === 1 ? 'Lerntag' : 'Lerntage'}`,
    ...(w.runs ? [`${w.runs} ${w.runs === 1 ? 'Runde' : 'Runden'}`] : []),
    ...(w.cards ? [`${w.cards} ${w.cards === 1 ? 'Lernkarte' : 'Lernkarten'}`] : []),
  ];
  g.fillText(facts.join('  ·  '), 72, 396);

  // sieben Tage
  const [hw, gap] = [108, 26];
  const left = (WIDTH - 7 * hw - 6 * gap) / 2;
  const most = Math.max(...w.days.map((d) => d.correct));
  const tallest = 316;
  g.textAlign = 'center';
  w.days.forEach((d, i) => {
    const x = left + i * (hw + gap);
    if (d.correct) {
      const h = Math.max(10, (d.correct / most) * tallest);
      house(g, x, ground, hw, h, i, d.correct === most);
      g.fillStyle = '#ffffff';
      g.font = body(30, 700);
      // Lesbar auch vor Sonne und hellem Himmel
      g.shadowColor = 'rgba(10, 48, 54, 0.75)';
      g.shadowBlur = 12;
      g.fillText(d.correct.toLocaleString('de-DE'), x + hw / 2, ground - h - 14);
      g.shadowBlur = 0;
      g.shadowColor = 'transparent';
    } else if (!d.ahead) tree(g, x + hw / 2, ground);
  });

  // Gehweg mit den Wochentagen, darunter die Laufstrecke mit drei Spuren
  g.fillStyle = '#d6cdbd';
  g.fillRect(0, ground, WIDTH, 52);
  g.fillStyle = 'rgba(16, 40, 43, 0.14)';
  g.fillRect(0, ground, WIDTH, 5);
  w.days.forEach((d, i) => {
    g.fillStyle = d.ahead ? 'rgba(16, 40, 43, 0.62)' : INK;
    g.font = body(28, 660);
    g.fillText(new Date(d.at).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', ''), left + i * (hw + gap) + hw / 2, ground + 37);
  });
  g.fillStyle = '#4c5b5e';
  g.fillRect(0, ground + 52, WIDTH, panel - ground);
  g.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  g.lineWidth = 4;
  g.setLineDash([54, 38]);
  g.beginPath();
  for (const y of [ground + 102, ground + 151]) {
    g.moveTo(y % 60, y);
    g.lineTo(WIDTH, y);
  }
  g.stroke();
  g.setLineDash([]);

  // Karte mit den Höhepunkten
  g.fillStyle = PAPER;
  roundedRect(g, 0, panel, WIDTH, HEIGHT - panel + 80, 44);
  g.fill();

  // Die eigene Figur läuft über die Karte davon
  if (figure) {
    const h = 192;
    const fw = (h * FRAME.w) / FRAME.h;
    g.fillStyle = 'rgba(16, 40, 43, 0.25)';
    g.beginPath();
    g.ellipse(905, panel - 12, 60, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(figure, FRAME.col * FRAME.w, 0, FRAME.w, FRAME.h, 905 - fw / 2, panel - h, fw, h);
  }

  g.textAlign = 'left';
  // in der Mitte der freien Fläche, auch wenn es nur einer ist
  const row = 100;
  const first = panel + (HEIGHT - panel - (w.highlights.length * row - (row - 62))) / 2;
  w.highlights.forEach((hl, i) => {
    const y = first + i * row;
    g.fillStyle = '#0e5a61';
    roundedRect(g, 72, y, 62, 62, 20);
    g.fill();
    g.save();
    g.translate(72 + 13, y + 13);
    g.scale(1.5, 1.5);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke(new Path2D(GLYPHS[hl.kind]));
    g.restore();
    g.fillStyle = INK;
    g.fillText(fit(g, hl.title, (s) => title(s, 700), 36, 28, WIDTH - 72 - 160), 160, y + 28);
    g.fillStyle = INK_2;
    g.fillText(fit(g, hl.text, (s) => body(s), 26, 24, WIDTH - 72 - 160), 160, y + 60);
  });
  return canvas;
}
