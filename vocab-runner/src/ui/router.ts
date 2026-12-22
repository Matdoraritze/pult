// Mini-Router über den URL-Hash (#/listen/abc). Funktioniert ohne Server-Konfiguration – ideal für GitHub Pages.
import { useLayoutEffect, useState } from 'preact/hooks';

export type Route =
  | { name: 'home' }
  | { name: 'play' }
  | { name: 'lists' }
  | { name: 'list'; id: string }
  | { name: 'import'; id: string }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'characters' }
  | { name: 'trophies' };

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'spielen':
      return { name: 'play' };
    case 'listen':
      return parts[1] ? { name: 'list', id: parts[1] } : { name: 'lists' };
    case 'scan':
      return parts[1] ? { name: 'import', id: parts[1] } : { name: 'lists' };
    case 'statistik':
      return { name: 'stats' };
    case 'einstellungen':
      return { name: 'settings' };
    case 'figuren':
      return { name: 'characters' };
    case 'erfolge':
      return { name: 'trophies' };
    default:
      return { name: 'home' };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'home':
      return '#/';
    case 'play':
      return '#/spielen';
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
      return '#/figuren';
    case 'trophies':
      return '#/erfolge';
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
