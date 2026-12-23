// Level als Ring mit Zahl – überall gleich: Start, Fortschritt, Rundenende.
import { levelInfo } from '../../lernen/stand';

export function LevelRing({ xp, size = 40, class: cls }: { xp: number; size?: number; class?: string }) {
  const l = levelInfo(xp);
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <span class={`level-ring${cls ? ` ${cls}` : ''}`} style={`--size:${size}px`} role="img" aria-label={`Level ${l.level}, ${Math.round(l.fraction * 100)} Prozent bis Level ${l.level + 1}`}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} />
        <circle class="done" cx="20" cy="20" r={r} stroke-dasharray={c.toFixed(1)} stroke-dashoffset={(c * (1 - Math.max(0.02, l.fraction))).toFixed(1)} />
      </svg>
      <b>{l.level}</b>
    </span>
  );
}
