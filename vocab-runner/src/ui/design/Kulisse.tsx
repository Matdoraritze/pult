// Weiches Licht hinter allen Seiten: Es stammt aus der Spielwelt, die auf der Startseite gerade zu sehen ist. Verlässt man
// sie, wird die Welt unscharf statt zu verschwinden – die Glasflächen der Seiten stehen davor.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Engine } from '../../game/engine';
import { backdrop, brightness, type Pixels } from './kulisse';

/** Letztes Bild der Welt; bleibt über Seitenwechsel hinweg erhalten */
let latest: Pixels | null = null;

const isDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** Bild der Welt holen; schlägt es fehl (Grafik weg, Speicher knapp), bleibt der ruhige Verlauf aus dem Stylesheet. */
function shoot(engine: Engine | null): Pixels | null {
  try {
    return engine?.picture() ?? null;
  } catch (err) {
    console.warn('Kulisse nicht verfügbar', err);
    return null;
  }
}

function paint(canvas: HTMLCanvasElement, p: Pixels) {
  canvas.width = p.w;
  canvas.height = p.h;
  const ctx = canvas.getContext('2d');
  const img = ctx?.createImageData(p.w, p.h);
  if (!ctx || !img) return;
  img.data.set(p.data);
  ctx.putImageData(img, 0, 0);
}

/**
 * @param on     Eine Seite liegt über der Bühne
 * @param ready  Die Spielwelt steht
 * @param stamp  ändert sich, wenn die Welt anders aussieht (Ort, Tageszeit, Wetter)
 */
export function Kulisse({ engine, on, ready, stamp }: { engine: Engine | null; on: boolean; ready: boolean; stamp: string }) {
  const layers = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)];
  const [front, setFront] = useState(0);
  const [filled, setFilled] = useState(false);
  const frontRef = useRef(0);

  const show = (p: Pixels | null, swap: boolean) => {
    if (!p) return;
    latest = p;
    const next = swap ? 1 - frontRef.current : frontRef.current;
    const canvas = layers[next].current;
    if (!canvas) return;
    paint(canvas, backdrop(p, isDark()));
    frontRef.current = next;
    setFront(next);
    setFilled(true);
  };

  // Beim Verlassen der Bühne: genau das Bild, das eben noch zu sehen war
  useLayoutEffect(() => {
    if (on && ready) show(shoot(engine) ?? latest, false);
  }, [on, ready, engine]);
  // Ort, Tageszeit oder Wetter geändert, während eine Seite offen ist: weich überblenden, sobald die Welt umgebaut ist
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!on || !ready || !engine) return;
    let alive = true;
    const t = setTimeout(() => void engine.settled().then(() => alive && show(shoot(engine), true)), 60);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [stamp]);
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)');
    const again = () => show(latest, true);
    q.addEventListener('change', again);
    return () => q.removeEventListener('change', again);
  }, []);

  return (
    <div class={`kulisse${on ? ' on' : ''}${filled ? ' filled' : ''}`} aria-hidden="true">
      {layers.map((ref, i) => (
        <canvas key={i} ref={ref} class={i === front ? 'front' : ''} width={2} height={2} />
      ))}
      <i />
    </div>
  );
}

/** Wie hell ist es hinter der Startkarte? Danach richtet sich, wie dicht ihr Glas sein muss, damit Text lesbar bleibt. */
export function useGlassDepth(engine: Engine | null, ready: boolean, panel: { current: HTMLElement | null }, stamp: string) {
  useEffect(() => {
    if (!engine || !ready) return;
    const measure = () => {
      const p = shoot(engine);
      const r = panel.current?.getBoundingClientRect();
      if (!p || !r || !innerWidth || !innerHeight) return;
      latest = p;
      const box = { x0: Math.max(0, r.left / innerWidth), y0: Math.max(0, r.top / innerHeight), x1: Math.min(1, r.right / innerWidth), y1: Math.min(1, r.bottom / innerHeight) };
      document.documentElement.style.setProperty('--hinten', brightness(p, box).toFixed(3));
    };
    let alive = true;
    const t = setTimeout(() => void engine.settled().then(() => alive && measure()), 80);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [engine, ready, stamp]);
}
