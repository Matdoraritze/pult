// Lichtpunkt: Glasflächen fangen unter der Maus Licht. Ein einziger Zuhörer für die ganze Seite, höchstens ein Mal je Bild.
import { useEffect } from 'preact/hooks';
import type { QualityName } from '../../game/view/quality';
import type { GlassChoice } from '../../vocab/types';

const GLASS = '.kachel, .choice-row, .subject, .mode, .trophy, .stapel, .char-card, .group button.row, .btn';

export function useSheen(calm: boolean) {
  useEffect(() => {
    if (calm || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let queued = 0;
    let last: PointerEvent | null = null;
    const on = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      queued ||= requestAnimationFrame(() => {
        queued = 0;
        const el = (last?.target as Element | null)?.closest?.<HTMLElement>(GLASS);
        if (!el || !last) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty('--gx', `${Math.round(last.clientX - r.left)}px`);
        el.style.setProperty('--gy', `${Math.round(last.clientY - r.top)}px`);
      });
    };
    document.documentElement.classList.add('glanz-an');
    addEventListener('pointermove', on, { passive: true });
    return () => {
      document.documentElement.classList.remove('glanz-an');
      cancelAnimationFrame(queued);
      removeEventListener('pointermove', on);
    };
  }, [calm]);
}

const supported = () => typeof CSS !== 'undefined' && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'));

/** Volles oder leichtes Glas? „Automatisch“ richtet sich nach Browser, Gerät und dem Wunsch nach weniger Transparenz. */
export function glassFor(choice: GlassChoice, quality: QualityName | null, can: boolean, reduced: boolean): 'voll' | 'leicht' {
  if (!can) return 'leicht';
  if (choice !== 'auto') return choice === 'full' ? 'voll' : 'leicht';
  return reduced || quality === 'low' ? 'leicht' : 'voll';
}

export function useGlass(choice: GlassChoice, quality: QualityName | null) {
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-transparency: reduce)');
    const apply = () => void (document.documentElement.dataset.glas = glassFor(choice, quality, supported(), q.matches));
    apply();
    q.addEventListener('change', apply);
    return () => q.removeEventListener('change', apply);
  }, [choice, quality]);
}
