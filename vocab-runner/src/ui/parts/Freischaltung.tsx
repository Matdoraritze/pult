// Neue Trophäe außerhalb einer Runde (im Lauf zeigt Play.tsx sie selbst): eine nach der anderen, mit dem Grund daneben.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ACHIEVEMENTS, type AchievementDef } from '../../vocab/achievements';
import { useStore } from '../../vocab/store';
import { go } from '../router';
import { Trophaee } from './Trophaee';

const SHOWN = 5200;

export function UnlockHost({ quiet }: { quiet: boolean }) {
  const got = useStore((s) => s.profile.achievements);
  const ready = useStore((s) => s.ready);
  const known = useRef<Record<string, number> | null>(null);
  const [queue, setQueue] = useState<AchievementDef[]>([]);

  useEffect(() => {
    if (!ready) return;
    const before = known.current;
    known.current = got;
    if (!before || quiet) return;
    // Nur, was gerade eben passiert ist: Eine eingespielte Sicherung bringt alte Trophäen mit
    const now = Date.now();
    const fresh = ACHIEVEMENTS.filter((a) => got[a.id] && !before[a.id] && now - got[a.id] < 4000);
    if (fresh.length) setQueue((q) => [...q, ...fresh]);
  }, [got, ready, quiet]);

  const a = queue[0];
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), SHOWN);
    return () => clearTimeout(t);
  }, [a]);
  if (!a || quiet) return null;
  return (
    <div class="freischaltung" key={a.id} role="status">
      <button class="freischaltung-text" onClick={() => setQueue((q) => q.slice(1))} aria-label={`Trophäe freigeschaltet: ${a.name}. ${a.desc}. Meldung schließen`}>
        <Trophaee a={a} now />
        <span class="row-main">
          <small>Trophäe freigeschaltet</small>
          <b>{a.name}</b>
          <small>{a.desc}</small>
        </span>
      </button>
      <button
        class="freischaltung-zu"
        onClick={() => {
          setQueue([]);
          go({ name: 'trophies' });
        }}
      >
        Ansehen
      </button>
    </div>
  );
}
