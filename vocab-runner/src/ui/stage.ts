// Verbindet Oberfläche und 3D-Bühne: meldet der Kamera, welcher Teil des Bildes neben den Bedienelementen frei ist.
// Die Figur steht dann immer ganz im freien Teil – auf kleinen Handys, im Querformat und am Computer.
import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import type { Engine } from '../game/engine';
import { placeScene } from './startwelt';

/** Ab diesem Seitenverhältnis stehen Menü und Figur nebeneinander (gleiche Grenze wie in design.css). */
const WIDE = '(min-aspect-ratio: 5/4)';

/** Endlage eines Elements im Fenster, ohne Auftritt (verschiebt noch, wenn hier gemessen wird) und ohne Scrollen. */
function resting(el: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  return { top: y, bottom: y + el.offsetHeight, right: x + el.offsetWidth };
}

/**
 * @param panel  Bereich mit den Bedienelementen: unten (Hochformat) bzw. links (Querformat)
 * @param bar    Leiste am oberen Rand
 * @param page   Seite, die über der Bühne scrollt: Gemessen wird, wo alles steht, wenn sie ganz oben ist
 */
export function useStageSlot(engine: Engine | null, panel: RefObject<HTMLElement | null>, bar: RefObject<HTMLElement | null>, page?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const measure = () => {
      const p = panel.current && resting(panel.current);
      const b = bar.current ? resting(bar.current) : null;
      const top = (b?.bottom ?? 0) + 6;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (!p || !w || !h) return;
      const wide = matchMedia(WIDE).matches;
      const edge = page?.current ? resting(page.current).right : p.right;
      // Solange die 3D-Welt entsteht, richtet sich die Startwelt nach demselben freien Platz
      if (wide) placeScene(h * 0.2, (edge + w) / 2);
      // auf kleinen Handys steht das Schild mit den Ladeschritten rechts neben der Figur
      else placeScene(h - p.top + 26, w * (h > 700 ? 0.46 : 0.19));
      if (!engine) return;
      if (wide) {
        // Steht die Leiste mit auf der linken Seite, gehört der ganze rechte Teil der Figur
        const beside = !!b && b.right <= p.right + 40;
        engine.rig.setSlot({ x0: edge / w, y0: beside ? 0.06 : top / h, x1: 1, y1: 0.97 });
      } else engine.rig.setSlot({ x0: 0, y0: top / h, x1: 1, y1: Math.max(top / h + 0.15, (p.top - 6) / h) });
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
