// Hauptnavigation: fünf Bereiche, auf dem Handy unten, im Querformat und am Computer links.
import { useLayoutEffect } from 'preact/hooks';
import { dueMistakes, mistakes } from '../../lernen/fehler';
import { CHARACTERS } from '../../game/characters';
import { useStore } from '../../vocab/store';
import { Mark } from '../bilder';
import { IconBook, IconExam, IconGates, IconRise, IconShelf } from '../icons';
import { plural } from '../kit';
import { go, type Route } from '../router';

const AREAS = [
  { id: 'home', name: 'Start', icon: IconGates, route: { name: 'home' } },
  { id: 'learn', name: 'Lernen', icon: IconBook, route: { name: 'learn' } },
  { id: 'exams', name: 'Prüfen', icon: IconExam, route: { name: 'exams' } },
  { id: 'stats', name: 'Fortschritt', icon: IconRise, route: { name: 'stats' } },
  { id: 'collection', name: 'Sammlung', icon: IconShelf, route: { name: 'collection' } },
] as const satisfies readonly { id: Route['name']; name: string; icon: unknown; route: Route }[];

/** Auf diesen Seiten ist die Navigation zu sehen. Alles andere liegt eine Ebene tiefer und hat einen Weg zurück. */
export const hasDock = (r: Route) => AREAS.some((a) => a.id === r.name);

export function Dock({ route }: { route: Route }) {
  useLayoutEffect(() => {
    document.documentElement.dataset.dock = '';
    return () => void delete document.documentElement.dataset.dock;
  }, []);
  const due = mistakes.use((b) => dueMistakes(b.items, Date.now()).length);
  const canUnlock = useStore((s) => CHARACTERS.some((c) => !s.profile.characters.includes(c.id) && c.price <= s.profile.coins));
  return (
    <nav class="dock" aria-label="Bereiche">
      <span class="dock-brand">
        <Mark />
      </span>
      <i class="dock-linse" style={`--i:${AREAS.findIndex((a) => a.id === route.name)}`} aria-hidden="true" />
      {AREAS.map(({ id, name, icon: Icon, route: to }) => {
        const n = id === 'exams' ? due : 0;
        const news = id === 'collection' && canUnlock;
        return (
          <button key={id} aria-current={route.name === id ? 'page' : undefined} aria-label={n ? `${name}, ${plural(n, 'Fehler', 'Fehler')} zum Wiederholen` : news ? `${name}, neue Figur verfügbar` : undefined} onClick={() => go(to)}>
            <span class="gate">
              <Icon />
              {n > 0 && <i class="dot">{n > 99 ? '99' : n}</i>}
              {news && <i class="dot small" />}
            </span>
            {name}
          </button>
        );
      })}
    </nav>
  );
}
