// Übergänge zwischen den Bereichen. Raummodell: Tiefer gehen heißt, durch die Scheibe zu treten – die alte Seite kommt
// einem entgegen und vergeht, die neue steht schon dahinter. Zurück ist derselbe Weg rückwärts.
//
// Die neue Seite ist vom ersten Moment an echt und bedienbar. Was verschwindet, ist nur ein Abbild der alten, das niemand
// anklicken, vorlesen oder mit der Tastatur erreichen kann. Darum gibt es weder Wartezeit noch leere Zwischenbilder.
import { useLayoutEffect } from 'preact/hooks';
import type { Route } from '../router';

export type Way = 'tiefer' | 'zurueck' | 'daneben' | 'davor';

/** Dauer in ms: Das Alte geht schneller, als das Neue kommt */
export const LEAVES = 210;
export const ENTERS = 420;
const COMES = 'cubic-bezier(0.22, 0.9, 0.24, 1)';
const GOES = 'cubic-bezier(0.4, 0, 0.7, 0.3)';

/** Wie tief eine Seite liegt */
const DEPTH: Record<Route['name'], number> = {
  home: 0,
  learn: 1,
  exams: 1,
  stats: 1,
  collection: 1,
  modes: 2,
  settings: 2,
  lists: 2,
  cards: 2,
  maps: 2,
  exam: 2,
  oral: 2,
  quiz: 2,
  mistakes: 2,
  characters: 2,
  treasures: 2,
  trophies: 2,
  travel: 2,
  town: 2,
  passport: 3,
  adventure: 2,
  duel: 2,
  ghosts: 3,
  upload: 3,
  material: 3,
  list: 3,
  deck: 3,
  map: 3,
  import: 4,
  study: 4,
  play: 5,
};

/** Bereiche der Hauptnavigation liegen nebeneinander, in dieser Reihenfolge */
const ROW: readonly Route['name'][] = ['learn', 'exams', 'stats', 'collection'];

export function wayBetween(from: Route['name'], to: Route['name'], back: boolean): Way {
  const [a, b] = [ROW.indexOf(from), ROW.indexOf(to)];
  if (a >= 0 && b >= 0) return b < a ? 'davor' : 'daneben';
  if (back) return 'zurueck';
  const d = DEPTH[to] - DEPTH[from];
  return d > 0 ? 'tiefer' : d < 0 ? 'zurueck' : 'daneben';
}

/** Abbilder sehr großer Seiten kosten mehr, als sie bringen */
const MAX_NODES = 1600;
const PAGE = '.screen, .home, .chars';

let way: Way = 'tiefer';
let calm = () => false;
let tap = { x: 0.5, y: 0.5, at: -1e9 };
let changed = -1e9;
let last: Element | null = null;
const scrolls = new Map<string, number>();
let restore: number | null = null;

const page = () => document.querySelector<HTMLElement>(`#app > :is(${PAGE})`);

/** Unterschied zwischen den Ebenen: Maßstab und Versatz. Nebeneinander heißt in Richtung der Navigation: unten quer, am Rand längs. */
const shift = (w: Way): { out: Keyframe; in: Keyframe } => {
  if (w === 'tiefer') return { out: { transform: 'scale(1.055)' }, in: { transform: 'scale(0.955)' } };
  if (w === 'zurueck') return { out: { transform: 'scale(0.95)' }, in: { transform: 'scale(1.045)' } };
  const axis = matchMedia('(min-aspect-ratio: 5/4)').matches ? 'Y' : 'X';
  const s = w === 'daneben' ? 1 : -1;
  return { out: { transform: `translate${axis}(${-28 * s}px)` }, in: { transform: `translate${axis}(${36 * s}px)` } };
};

/** Abbild der alten Seite: gleiche Gestalt, aber ohne Kennungen, Fokus und Klicks */
function ghostOf(el: HTMLElement): HTMLElement | null {
  if (el.getElementsByTagName('*').length > MAX_NODES) return null;
  const copy = el.cloneNode(true) as HTMLElement;
  const scroll = el.scrollTop;
  for (const n of [copy, ...copy.querySelectorAll('[id], [name], [for], [aria-live], [role="status"]')]) for (const a of ['id', 'name', 'for', 'aria-live', 'role']) n.removeAttribute(a);
  copy.classList.add('abgang');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  // Zeichenflächen werden beim Kopieren leer
  const from = el.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((c, i) => {
    try {
      if (from[i].width && from[i].height) c.getContext('2d')?.drawImage(from[i], 0, 0);
    } catch {
      /* Fläche gehört WebGL: bleibt leer */
    }
  });
  if (scroll) {
    // statt zu scrollen verschieben: So bleiben die festen Leisten an ihrem Platz
    const inner = copy.querySelector<HTMLElement>('.screen-inner');
    if (inner) Object.assign(inner.style, { position: 'relative', top: `${-scroll}px` });
    const nav = copy.querySelector<HTMLElement>('.nav');
    if (nav) Object.assign(nav.style, { position: 'relative', top: `${scroll}px` });
  }
  return copy;
}

const origin = () => (performance.now() - tap.at < 700 ? `${tap.x}px ${tap.y}px` : '50% 42%');

/** Unmittelbar vor dem Seitenwechsel (router.ts): Abbild aufhängen und gehen lassen. */
export function leave(from: Route, to: Route, fromHref: string, back: boolean) {
  const el = page();
  if (el) scrolls.set(fromHref, el.scrollTop);
  way = wayBetween(from.name, to.name, back);
  changed = performance.now();
  if (!el || calm() || from.name === to.name) return;
  const ghost = ghostOf(el);
  if (!ghost) return;
  for (const old of document.querySelectorAll('.abgang')) old.remove();
  document.body.append(ghost);
  if (el.classList.contains('home')) ghost.scrollTop = el.scrollTop; // hier gibt es keine festen Leisten
  const plain = el.classList.contains('home') || el.classList.contains('chars');
  ghost.style.transformOrigin = origin();
  const go = ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, ...(plain && way === 'tiefer' ? { transform: 'scale(1.03)' } : shift(way).out) }], { duration: LEAVES, easing: GOES, fill: 'forwards' });
  const done = () => ghost.remove();
  go.onfinish = done;
  go.oncancel = done;
  setTimeout(done, LEAVES + 260); // falls der Browser im Hintergrund keine Animationen abspielt
}

export const scrollFor = (href: string) => scrolls.get(href) ?? 0;

/** Beim Zurückgehen dort weiterlesen, wo man war */
export function remember(top: number | null) {
  restore = top;
}

function enter(el: HTMLElement) {
  if (restore) {
    el.scrollTop = restore;
    // Manche Seiten bekommen ihre Höhe erst ein Bild später
    const top = restore;
    if (el.scrollTop < top) requestAnimationFrame(() => el.isConnected && (el.scrollTop = top));
  }
  restore = null;
  if (!el.classList.contains('screen')) return; // Start und Figuren: Leiste und Scheibe kommen einzeln herein (glas.css)
  if (calm()) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    return;
  }
  // Feste Leisten richten sich nach dem Fenster. Eine verschobene Seite würde sie mitnehmen – dort nur einblenden.
  const fixed = el.classList.contains('has-bar') && el.scrollTop > 0;
  el.style.transformOrigin = origin();
  const move = el.animate(fixed ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, ...shift(way).in }, { opacity: 1, offset: 0.55 }, { opacity: 1, transform: 'none' }], { duration: ENTERS, easing: COMES });
  move.onfinish = () => (el.style.transformOrigin = '');
}

/** Im App-Rahmen: jede wirklich neue Seite einmal hereinholen */
export function usePassage(href: string, isCalm: () => boolean) {
  calm = isCalm;
  useLayoutEffect(() => {
    const el = page();
    if (!el || el === last) return;
    const first = last === null;
    last = el;
    if (!first) enter(el);
  }, [href]);
}

/**
 * Doppelklick: Der zweite Klick trifft sonst, was auf der neuen Seite zufällig an derselben Stelle liegt. Nur dieser eine
 * wird verworfen – jede andere Eingabe wirkt sofort.
 */
export function strayClick(e: { detail: number; clientX: number; clientY: number }, now = performance.now()): boolean {
  return e.detail >= 2 && now - changed < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 24;
}

export function watchTaps() {
  addEventListener('pointerdown', (e) => {
    if (e.detail < 2 && performance.now() - changed > 400) tap = { x: e.clientX, y: e.clientY, at: performance.now() };
    else tap.at = performance.now();
  }, { capture: true, passive: true });
  addEventListener('click', (e) => {
    if (!strayClick(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
