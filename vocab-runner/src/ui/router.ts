// Mini-Router über den URL-Hash (#/listen/abc). Funktioniert ohne Server-Konfiguration – ideal für GitHub Pages.
import { useLayoutEffect, useState } from 'preact/hooks';
import { SUBJECTS } from '../lernen/faecher';
import type { SubjectId } from '../lernen/typen';

/** Was gespielt wird: die Auswahl der Startseite, eine Etappe, ein Duell oder die eigenen Fehler */
export type PlayWhat = { kind: 'mode' } | { kind: 'stage'; id: string } | { kind: 'duel' } | { kind: 'practice' };

export type Route =
  | { name: 'home' }
  | { name: 'play'; what?: PlayWhat }
  | { name: 'learn'; subject?: SubjectId }
  | { name: 'modes' }
  | { name: 'ghosts' }
  | { name: 'travel' }
  | { name: 'adventure' }
  | { name: 'duel'; code?: string }
  | { name: 'treasures' }
  | { name: 'material'; id: string }
  | { name: 'upload'; subject: SubjectId; id?: string }
  | { name: 'lists' }
  | { name: 'list'; id: string }
  | { name: 'import'; id: string }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'characters'; tab?: 'trails' }
  | { name: 'trophies' }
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
    case 'abenteuer':
      return { name: 'adventure' };
    case 'duell':
      return { name: 'duel', ...(parts[1] ? { code: parts[1] } : {}) };
    case 'schaetze':
      return { name: 'treasures' };
    case 'material':
      return parts[1] ? { name: 'material', id: parts[1] } : { name: 'learn' };
    case 'hochladen':
      return { name: 'upload', subject: isSubject(parts[1]) ? parts[1] : 'geschichte', ...(parts[2] ? { id: parts[2] } : {}) };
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
    case 'adventure':
      return '#/abenteuer';
    case 'duel':
      return r.code ? `#/duell/${r.code}` : '#/duell';
    case 'treasures':
      return '#/schaetze';
    case 'material':
      return `#/material/${encodeURIComponent(r.id)}`;
    case 'upload':
      return `#/hochladen/${r.subject}${r.id ? `/${encodeURIComponent(r.id)}` : ''}`;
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

export function go(r: Route, replace = false) {
  const h = href(r);
  if (h === (location.hash || '#/')) return;
  if (replace) {
    history.replaceState(null, '', h);
    stack[stack.length - 1] = h;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else location.hash = h;
}

/** Zur übergeordneten Seite: per Browser-Zurück, wenn wir von dort kamen – sonst direkt ersetzen. */
export function back(parent: Route) {
  const h = href(parent);
  if (stack.length > 1 && stack[stack.length - 2] === h) history.back();
  else go(parent, true);
}

/** Seiten, die von mehreren Stellen aus erreichbar sind: zurück dorthin, woher man kam, sonst zur ersten. */
export function backTo(...parents: [Route, ...Route[]]) {
  const from = stack[stack.length - 2];
  back(parents.find((p) => href(p) === from) ?? parents[0]);
}

export function useRoute(): Route {
  const [r, setR] = useState(() => parse(location.hash));
  // vor dem ersten Bild anmelden, damit kein Seitenwechsel verloren geht
  useLayoutEffect(() => {
    const on = () => {
      const h = location.hash || '#/';
      if (stack.length > 1 && stack[stack.length - 2] === h) stack.pop();
      else if (stack[stack.length - 1] !== h) stack.push(h);
      setR(parse(h));
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}
