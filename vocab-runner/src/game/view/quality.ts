// Grafikstufen: was das Gerät leisten muss. „Automatisch“ schätzt nach der Grafikkarte und lernt aus der Bildrate.
export type QualityName = 'low' | 'medium' | 'high';
export type { Graphics as GraphicsSetting } from '../../vocab/types';

export interface Quality {
  name: QualityName;
  /** Bildpunkte je Punkt: höchstens, mindestens */
  ratio: number;
  minRatio: number;
  /** Kantenlänge der Oberflächenbilder */
  tex: number;
  /** Schärfe der Oberflächen im flachen Winkel (Abtastungen) */
  aniso: number;
  /** Reliefs (Normalen) */
  relief: boolean;
  /** Schattenkarte: Breite, Höhe, Abtastpunkte */
  shadow: { w: number; h: number; taps: number } | null;
  samples: number;
  bloom: boolean;
  shafts: boolean;
  /** Reichweite der genauen Fassung (m) */
  near: number;
  /** Menge an Teilchen */
  particles: number;
}

export const QUALITY: Record<QualityName, Quality> = {
  low: { name: 'low', ratio: 1.5, minRatio: 0.85, tex: 256, aniso: 2, relief: false, shadow: null, samples: 4, bloom: false, shafts: false, near: 34, particles: 0.5 },
  medium: { name: 'medium', ratio: 2, minRatio: 1, tex: 512, aniso: 4, relief: true, shadow: { w: 896, h: 1792, taps: 2 }, samples: 4, bloom: true, shafts: false, near: 52, particles: 0.8 },
  high: { name: 'high', ratio: 2, minRatio: 1, tex: 512, aniso: 8, relief: true, shadow: { w: 1280, h: 2560, taps: 5 }, samples: 4, bloom: true, shafts: true, near: 74, particles: 1 },
};

/** Zeichenzeit je Bild (ms), die beim Start angepeilt wird, und ab der selbst die kleinste Auflösung nicht reicht */
export const FRAME_GOAL = 10;
export const FRAME_LIMIT = 19;

/**
 * Auflösung für den Start aus zwei Messungen: bei größter und kleinster Auflösung. Ein Teil der Zeit ist fest
 * (Dreiecke, Schatten), der Rest wächst mit der Zahl der Bildpunkte.
 */
export function startRatio(full: number, small: number, max: number, min: number): number {
  if (full <= FRAME_GOAL || max <= min) return max;
  const k = (full - small) / (max * max - min * min);
  if (k <= 0) return min;
  const fixed = small - k * min * min;
  const r = Math.sqrt(Math.max(0, FRAME_GOAL - fixed) / k);
  return Math.min(max, Math.max(min, Math.floor(r * 8) / 8));
}

const ORDER: QualityName[] = ['low', 'medium', 'high'];
const KEY = 'vocab-runner-grafik';

/** Name der Grafikkarte, soweit der Browser ihn verrät. */
export function gpuName(gl: WebGL2RenderingContext | WebGLRenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
}

/** Erste Schätzung nach Grafikkarte, Prozessorkernen und Arbeitsspeicher. */
export function guess(gpu: string, cores = 4, memory = 4): QualityName {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'low';
  const num = (re: RegExp) => Number(re.exec(g)?.[1] ?? 0);
  let q: QualityName = 'medium';
  if (/apple/.test(g)) q = 'high';
  else if (/adreno/.test(g)) {
    const n = num(/adreno[^0-9]*(\d+)/);
    q = n >= 700 || (n >= 640 && n < 700 && n % 100 >= 40) ? 'high' : n >= 610 ? 'medium' : 'low';
  } else if (/immortalis/.test(g)) q = 'high';
  else if (/mali/.test(g)) {
    const n = num(/mali-g(\d+)/);
    q = n >= 710 || n === 78 || n === 77 ? 'high' : n >= 68 || n === 57 ? 'medium' : 'low';
  } else if (/xclipse/.test(g)) q = 'high';
  else if (/powervr/.test(g)) q = 'low';
  else if (/nvidia|geforce|radeon|\bamd\b|\barc\b|iris/.test(g)) q = 'high';
  else if (/intel/.test(g)) q = 'medium';
  if (q === 'high' && (cores <= 4 || memory <= 3) && !/apple|nvidia|geforce|radeon/.test(g)) q = 'medium';
  if (q === 'medium' && (cores <= 2 || memory <= 1)) q = 'low';
  return q;
}

/** Beim letzten Besuch gelernte Stufe (nur kleiner als die Schätzung, nie größer). */
export function autoQuality(gl: WebGL2RenderingContext | WebGLRenderingContext): QualityName {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const first = guess(gpuName(gl), nav.hardwareConcurrency || 4, nav.deviceMemory ?? 4);
  try {
    const learned = localStorage.getItem(KEY) as QualityName | null;
    if (learned && ORDER.includes(learned) && ORDER.indexOf(learned) < ORDER.indexOf(first)) return learned;
  } catch {
    /* kein Speicher verfügbar */
  }
  return first;
}

/** Stufe merken, wenn es zu langsam war. */
export function learn(q: QualityName) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* kein Speicher verfügbar */
  }
}

export const below = (q: QualityName): QualityName | null => (q === 'high' ? 'medium' : q === 'medium' ? 'low' : null);
