// Der eine Knopf zum Loslegen: Beschriftung und Ziel richten sich nach Modus und Inhalt.
import { contentOf, type Content } from '../../lernen/runde';
import type { ModeId } from '../../modi/modi';
import { useStore } from '../../vocab/store';
import { IconPlay, IconPlus } from '../icons';
import { go, type Route } from '../router';

const LABELS: Record<ModeId, string> = {
  lauf: 'Spielen',
  abenteuer: 'Zur Karte',
  boss: 'Kampf beginnen',
  schatz: 'Suche beginnen',
  zeit: 'Rennen starten',
  duell: 'Duell einrichten',
  pruefung: 'Test starten',
};

const TARGETS: Partial<Record<ModeId, Route>> = { abenteuer: { name: 'adventure' }, duell: { name: 'duel' } };

/** Inhalt der aktuellen Auswahl (aktualisiert sich mit Listen, Material und Lernstand). */
export function useContent(): Content {
  const choice = useStore((s) => s.profile.choice);
  useStore((s) => s.profile.activeListId);
  useStore((s) => s.lists);
  useStore((s) => s.materials);
  return contentOf(choice);
}

/** Wo sich ein fehlender Inhalt ergänzen lässt. */
export function fixRoute(c: Content): { label: string; route: Route } {
  if (c.subject === 'vokabeln') return c.list ? { label: 'Vokabeln hinzufügen', route: { name: 'list', id: c.list.id } } : { label: 'Liste anlegen', route: { name: 'lists' } };
  if (c.material) return { label: 'Fragen ergänzen', route: { name: 'material', id: c.material.id } };
  return { label: 'Seiten hinzufügen', route: { name: 'upload', subject: c.subject } };
}

export function StartButton({ loading, disabled }: { loading?: boolean; disabled?: boolean }) {
  const mode = useStore((s) => s.profile.choice.mode);
  const content = useContent();
  if (!content.ready) {
    const fix = fixRoute(content);
    return (
      <button class="btn btn-primary btn-lg btn-block" onClick={() => go(fix.route)}>
        <IconPlus />
        {fix.label}
      </button>
    );
  }
  return (
    <button class="btn btn-primary btn-lg btn-block play-btn" disabled={disabled || loading} onClick={() => go(TARGETS[mode] ?? { name: 'play' })}>
      {loading ? (
        'Wird geladen …'
      ) : (
        <>
          <IconPlay />
          {LABELS[mode]}
        </>
      )}
    </button>
  );
}

/** Leiste am unteren Rand der Auswahlseiten. quiz: dieselbe Auswahl auch ohne Lauf */
export function StartBar({ loading, disabled, quiz }: { loading?: boolean; disabled?: boolean; quiz?: boolean }) {
  const ready = useContent().ready;
  return (
    <div class="start-bar">
      {quiz && ready ? (
        <div class="btn-row">
          <StartButton loading={loading} disabled={disabled} />
          <button class="btn btn-secondary btn-lg" onClick={() => go({ name: 'quiz' })}>
            Quiz
          </button>
        </div>
      ) : (
        <StartButton loading={loading} disabled={disabled} />
      )}
    </div>
  );
}
