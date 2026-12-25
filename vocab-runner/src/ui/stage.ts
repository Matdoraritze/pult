// Verbindet Oberfläche und 3D-Bühne: meldet der Kamera, welcher Teil des Bildes neben den Bedienelementen frei ist.
// Die Figur steht dann immer ganz im freien Teil – auf kleinen Handys, im Querformat und am Computer.
import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import type { Engine } from '../game/engine';

/** Ab diesem Seitenverhältnis stehen Menü und Figur nebeneinander (gleiche Grenze wie in design.css). */
const WIDE = '(min-aspect-ratio: 5/4)';

/**
 * @param panel  Bereich mit den Bedienelementen: unten (Hochformat) bzw. links (Querformat)
 * @param bar    Leiste am oberen Rand
 * @param page   Seite, die über der Bühne scrollt: Gemessen wird, wo alles steht, wenn sie ganz oben ist
 */
export function useStageSlot(engine: Engine | null, panel: RefObject<HTMLElement | null>, bar: RefObject<HTMLElement | null>, page?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!engine) return;
    const measure = () => {
      const p = panel.current?.getBoundingClientRect();
      const b = bar.current?.getBoundingClientRect();
      const scrolled = page?.current?.scrollTop ?? 0;
      const top = (b?.bottom ?? 0) + scrolled + 6;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (!p || !w || !h) return;
      if (matchMedia(WIDE).matches) {
        // Steht die Leiste mit auf der linken Seite, gehört der ganze rechte Teil der Figur
        const beside = !!b && b.right <= p.right + 40;
        engine.rig.setSlot({ x0: (page?.current?.getBoundingClientRect().right ?? p.right) / w, y0: beside ? 0.06 : top / h, x1: 1, y1: 0.97 });
      } else engine.rig.setSlot({ x0: 0, y0: top / h, x1: 1, y1: Math.max(top / h + 0.15, (p.top + scrolled - 6) / h) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (panel.current) ro.observe(panel.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [engine]);
}
