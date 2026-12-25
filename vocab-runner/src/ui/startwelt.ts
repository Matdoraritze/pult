// Startwelt: Merkzettel und Steuerung der Szene aus index.html, die vor und hinter der Oberfläche läuft, bis die 3D-Welt steht.
import type { Profile } from '../vocab/types';

/** Was die Szene vor dem Lesen der Spielstände wissen muss */
export interface StartHint {
  world: string;
  daytime: string;
  season: string;
  figure: string;
  /** Bewegung reduzieren */
  calm: boolean;
}

declare global {
  interface Window {
    startwelt?: {
      name(hint: Partial<StartHint>, now: Date): string;
      show(hint: Partial<StartHint>): void;
      jump(scene: Element | null): void;
    };
  }
}

const KEY = 'vocab-runner-start';

export const hintOf = (p: Profile): StartHint => ({
  world: p.choice.world,
  daytime: p.settings.daytime,
  season: p.settings.season,
  figure: p.character,
  calm: p.settings.motion === 'less',
});

/** Merkt sich Ort, Tageszeit und Figur für den nächsten Start und zeigt sie gleich, falls die Szene noch zu sehen ist. */
export function keepHint(hint: StartHint) {
  try {
    localStorage.setItem(KEY, JSON.stringify(hint));
  } catch {
    /* ohne Speicher startet das nächste Mal die Stadt */
  }
  window.startwelt?.show(hint);
  // Damit die Szene auch ohne Netz da ist, legt der Service Worker ihre Bilder ab
  const name = window.startwelt?.name(hint, new Date());
  if (name) navigator.serviceWorker?.controller?.postMessage({ keep: [name, hint.figure].map((f) => new URL(`start/${f}.webp`, document.baseURI).href) });
}

const scene = () => (typeof document === 'undefined' ? null : document.getElementById('startwelt'));

/** Zeigt die Szene hinter der Oberfläche oder nimmt sie weg (fade: erst, wenn die 3D-Welt darüber steht). */
export function showScene(on: boolean, fade = 0): () => void {
  const el = scene();
  if (!el) return () => {};
  if (on) {
    el.hidden = false;
    el.classList.remove('weg');
    document.documentElement.classList.add('mit-startwelt');
    return () => {};
  }
  const t = setTimeout(() => {
    el.hidden = true;
    document.documentElement.classList.remove('mit-startwelt');
  }, fade);
  return () => clearTimeout(t);
}

/** Die Straße liegt knapp unter der Oberkante der Karte, die Figur läuft im freien Teil daneben. */
export function placeScene(ground: number, x: number) {
  const el = scene();
  if (!el || el.hidden) return;
  el.style.setProperty('--boden', `${Math.round(ground)}px`);
  el.style.setProperty('--stelle', `${Math.round(x)}px`);
}
