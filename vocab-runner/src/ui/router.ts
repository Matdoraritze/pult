// Mini-Router über den URL-Hash (#/listen/abc). Funktioniert ohne Server-Konfiguration – ideal für GitHub Pages.
import { useLayoutEffect, useState } from 'preact/hooks';
import { SUBJECTS } from '../lernen/faecher';
import type { SubjectId } from '../lernen/typen';
import { leave, remember, scrollFor } from './design/passage';

/** Was gespielt wird: die Auswahl der Startseite, eine Etappe, ein Duell oder die eigenen Fehler */
export type PlayWhat = { kind: 'mode' } | { kind: 'stage'; id: string } | { kind: 'duel' } | { kind: 'practice' };

export type Route =
  | { name: 'home' }
  | { name: 'play'; what?: PlayWhat }
  | { name: 'learn'; subject?: SubjectId }
  | { name: 'modes' }
  | { name: 'ghosts' }
  | { name: 'travel' }
  | { name: 'passport' }
  | { name: 'town' }
  | { name: 'adventure' }
  | { name: 'duel'; code?: string }
  | { name: 'treasures' }
  | { name: 'material'; id: string }
  /** step: die Vorschau der Fragen vor dem Speichern */
  | { name: 'upload'; subject: SubjectId; id?: string; step?: 'check' }
  | { name: 'lists' }
  | { name: 'list'; id: string }
  | { name: 'import'; id: string }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'characters'; tab?: 'trails' }
  | { name: 'trophies' }
  /** Lernkarten: alle Stapel, ein Stapel, Lernen damit */
  | { name: 'cards' }
  | { name: 'deck'; id: string }
  | { name: 'study'; id: string }
  /** Mindmaps: Übersicht (new: gleich mit „Neue Mindmap“), Editor */
  | { name: 'maps'; new?: boolean; from?: string }
  | { name: 'map'; id: string }
  | { name: 'collection' }
  | { name: 'exams' }
  | { name: 'exam'; step?: 'run' | 'result'; id?: string }
  | { name: 'oral'; step?: 'run' | 'result'; id?: string }
  | { name: 'quiz'; from?: 'mistakes' }
  | { name: 'mistakes' };

const isSubject = (id: string | undefined): id is SubjectId => SUBJECTS.some((s) => s.id === id);

const decode = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

function parsePlay(parts: string[]): PlayWhat {
  if (parts[1] === 'etappe' && parts[2]) return { kind: 'stage', id: parts[2] };
  if (parts[1] === 'duell') return { kind: 'duel' };
  if (parts[1] === 'ueben') return { kind: 'practice' };
  return { kind: 'mode' };
}

/** „laufend“ oder „ergebnis/<Kennung>“ – für Prüfung und mündliche Prüfung gleich */
function parseStep(parts: string[]): { step?: 'run' | 'result'; id?: string } {
  if (parts[1] === 'laufend') return { step: 'run' };
  if (parts[1] === 'ergebnis' && parts[2]) return { step: 'result', id: parts[2] };
  return {};
}
const stepPath = (r: { step?: 'run' | 'result'; id?: string }) => (r.step === 'run' ? '/laufend' : r.step === 'result' && r.id ? `/ergebnis/${encodeURIComponent(r.id)}` : '');

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode);
  switch (parts[0]) {
    case 'spielen':
      return { name: 'play', what: parsePlay(parts) };
    case 'lernen':
      return { name: 'learn', ...(isSubject(parts[1]) ? { subject: parts[1] } : {}) };
    case 'modus':
      return { name: 'modes' };
    case 'ghost':
      return { name: 'ghosts' };
    case 'reise':
      return { name: 'travel' };
    case 'reisepass':
      return { name: 'passport' };
    case 'stadt':
      return { name: 'town' };
    case 'abenteuer':
      return { name: 'adventure' };
    case 'duell':
      return { name: 'duel', ...(parts[1] ? { code: parts[1] } : {}) };
    case 'schaetze':
      return { name: 'treasures' };
    case 'material':
      return parts[1] ? { name: 'material', id: parts[1] } : { name: 'learn' };
    case 'hochladen':
      return { name: 'upload', subject: isSubject(parts[1]) ? parts[1] : 'geschichte', ...(parts[2] && parts[2] !== 'neu' ? { id: parts[2] } : {}), ...(parts[3] === 'pruefen' ? { step: 'check' as const } : {}) };
    case 'listen':
      return parts[1] ? { name: 'list', id: parts[1] } : { name: 'lists' };
    case 'scan':
      return parts[1] ? { name: 'import', id: parts[1] } : { name: 'lists' };
    case 'statistik':
      return { name: 'stats' };
    case 'einstellungen':
      return { name: 'settings' };
    case 'figuren':
      return { name: 'characters', ...(parts[1] === 'spuren' ? { tab: 'trails' as const } : {}) };
    case 'erfolge':
      return { name: 'trophies' };
    case 'karten':
      if (parts[1] && parts[2] === 'lernen') return { name: 'study', id: parts[1] };
      return parts[1] ? { name: 'deck', id: parts[1] } : { name: 'cards' };
    case 'mindmaps':
      if (parts[1] === 'neu') return { name: 'maps', new: true, ...(parts[2] ? { from: parts[2] } : {}) };
      return parts[1] ? { name: 'map', id: parts[1] } : { name: 'maps' };
    case 'sammlung':
      return { name: 'collection' };
    case 'pruefen':
      return { name: 'exams' };
    case 'pruefung':
      return { name: 'exam', ...parseStep(parts) };
    case 'muendlich':
      return { name: 'oral', ...parseStep(parts) };
    case 'quiz':
      return { name: 'quiz', ...(parts[1] === 'fehler' ? { from: 'mistakes' as const } : {}) };
    case 'fehler':
      return { name: 'mistakes' };
    default:
      return { name: 'home' };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'home':
      return '#/';
    case 'play':
      if (r.what?.kind === 'stage') return `#/spielen/etappe/${r.what.id}`;
      if (r.what?.kind === 'duel') return '#/spielen/duell';
      if (r.what?.kind === 'practice') return '#/spielen/ueben';
      return '#/spielen';
    case 'learn':
      return r.subject ? `#/lernen/${r.subject}` : '#/lernen';
    case 'modes':
      return '#/modus';
    case 'ghosts':
      return '#/ghost';
    case 'travel':
      return '#/reise';
    case 'passport':
      return '#/reisepass';
    case 'town':
      return '#/stadt';
    case 'adventure':
      return '#/abenteuer';
    case 'duel':
      return r.code ? `#/duell/${r.code}` : '#/duell';
    case 'treasures':
      return '#/schaetze';
    case 'material':
      return `#/material/${encodeURIComponent(r.id)}`;
    case 'upload':
      return `#/hochladen/${r.subject}${r.id ? `/${encodeURIComponent(r.id)}` : r.step ? '/neu' : ''}${r.step ? '/pruefen' : ''}`;
    case 'lists':
      return '#/listen';
    case 'list':
      return `#/listen/${encodeURIComponent(r.id)}`;
    case 'import':
      return `#/scan/${encodeURIComponent(r.id)}`;
    case 'stats':
      return '#/statistik';
    case 'settings':
      return '#/einstellungen';
    case 'characters':
      return r.tab ? '#/figuren/spuren' : '#/figuren';
    case 'trophies':
      return '#/erfolge';
    case 'cards':
      return '#/karten';
    case 'deck':
      return `#/karten/${encodeURIComponent(r.id)}`;
    case 'study':
      return `#/karten/${encodeURIComponent(r.id)}/lernen`;
    case 'maps':
      return r.new ? `#/mindmaps/neu${r.from ? `/${encodeURIComponent(r.from)}` : ''}` : '#/mindmaps';
    case 'map':
      return `#/mindmaps/${encodeURIComponent(r.id)}`;
    case 'collection':
      return '#/sammlung';
    case 'exams':
      return '#/pruefen';
    case 'exam':
      return `#/pruefung${stepPath(r)}`;
    case 'oral':
      return `#/muendlich${stepPath(r)}`;
    case 'quiz':
      return r.from ? '#/quiz/fehler' : '#/quiz';
    case 'mistakes':
      return '#/fehler';
  }
}

const stack: string[] = [location.hash || '#/'];
/** Zurück ist unterwegs: Ein zweites Tippen darf nicht noch eine Seite weiter zurückspringen */
let returning = 0;
/** Eben kam `go`: Führt es auf die vorletzte Seite, ist das trotzdem ein Schritt nach vorn */
let ahead = false;

export function go(r: Route, replace = false) {
  const h = href(r);
  if (h === (location.hash || '#/')) return;
  if (replace) {
    const from = stack[stack.length - 1];
    history.replaceState(null, '', h);
    stack[stack.length - 1] = h;
    leave(parse(from), r, from, false);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    ahead = true;
    location.hash = h;
  }
}

/** Abschluss eines Ablaufs aus zwei Seiten (z. B. hochladen, dann Fragen prüfen): Beide weichen der neuen Seite, damit „Zurück“ nicht in den erledigten Ablauf führt. */
let landing: Route | null = null;
export function finishWith(start: Route, r: Route) {
  if (stack.length > 1 && stack[stack.length - 2] === href(start)) {
    landing = r;
    history.back();
  } else go(r, true);
}

/** Zur übergeordneten Seite: per Browser-Zurück, wenn wir von dort kamen – sonst direkt ersetzen. */
export function back(parent: Route) {
  if (performance.now() - returning < 600) return;
  const h = href(parent);
  if (stack.length > 1 && stack[stack.length - 2] === h) {
    returning = performance.now();
    history.back();
  } else go(parent, true);
}

/** Adresse derselben Seite anpassen (z. B. anderes Fach), ohne Seitenwechsel */
export function rename(r: Route) {
  const h = href(r);
  if (h === stack[stack.length - 1]) return;
  history.replaceState(null, '', h);
  stack[stack.length - 1] = h;
}

/** Wie der Rückweg heißt */
const SHORT: Partial<Record<Route['name'], string>> = {
  home: 'Start',
  learn: 'Lernen',
  exams: 'Prüfen',
  stats: 'Fortschritt',
  collection: 'Sammlung',
  modes: 'Spielmodus',
  cards: 'Karten',
  maps: 'Mindmaps',
  lists: 'Listen',
  trophies: 'Trophäen',
  mistakes: 'Fehlerliste',
  material: 'Material',
  deck: 'Stapel',
  map: 'Mindmap',
  adventure: 'Abenteuer',
  travel: 'Lernreise',
};
/** Eine bestimmte Seite oder jede Seite dieser Art, egal mit welchem Fach oder welcher Kennung */
type Parent = Route | 'learn' | 'material' | 'deck' | 'map';

function parentOf([first, ...more]: readonly [Route, ...Parent[]]): Route {
  const h = stack[stack.length - 2];
  if (h === undefined) return first;
  const from = parse(h);
  return [first, ...more].some((p) => (typeof p === 'string' ? p === from.name : href(p) === h)) ? from : first;
}

/** Seiten, die von mehreren Stellen aus erreichbar sind: zurück dorthin, woher man kam, sonst zur ersten. */
export function backTo(...parents: [Route, ...Parent[]]) {
  back(parentOf(parents));
}

/** Dasselbe für die Leiste einer Seite: Der Knopf nennt die Seite, zu der er führt. */
export function wayBack(...parents: [Route, ...Parent[]]): { back: () => void; backLabel: string } {
  return { back: () => backTo(...parents), backLabel: SHORT[parentOf(parents).name] ?? 'Zurück' };
}

export function useRoute(): Route {
  const [r, setR] = useState(() => parse(location.hash));
  // vor dem ersten Bild anmelden, damit kein Seitenwechsel verloren geht
  useLayoutEffect(() => {
    const on = () => {
      returning = 0;
      const forward = ahead;
      ahead = false;
      if (landing) {
        const [to, from] = [landing, stack.pop()!];
        landing = null;
        stack[stack.length - 1] = href(to);
        history.replaceState(null, '', href(to));
        leave(parse(from), to, from, false);
        remember(null);
        return setR(to);
      }
      const h = location.hash || '#/';
      const from = stack[stack.length - 1];
      if (from !== h) {
        const isBack = stack.length > 1 && stack[stack.length - 2] === h;
        leave(parse(from), parse(h), from, isBack);
        remember(isBack ? scrollFor(h) : null);
        if (isBack && !forward) stack.pop();
        else stack.push(h);
      }
      setR(parse(h));
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}
