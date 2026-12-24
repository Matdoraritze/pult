// Abzeichen der Lernziele: Geübt, Sicher, Gemeistert – ein Ring, der sich mit jeder Stufe weiter schließt.
import { GOALS, type GoalStage } from '../../lernen/stand';

const COLORS = ['#c7c7cc', '#5ac8fa', '#34c759', '#ffb800'] as const;

export function GoalMark({ stage, size = 30 }: { stage: GoalStage; size?: number }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <svg class="goal-mark" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={stage ? `Lernziel ${GOALS[stage - 1].name} erreicht` : 'Noch kein Lernziel erreicht'}>
      <circle cx="16" cy="16" r={r} fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="3.6" />
      {stage > 0 && <circle cx="16" cy="16" r={r} fill="none" stroke={COLORS[stage]} stroke-width="3.6" stroke-linecap="round" stroke-dasharray={`${(c * stage) / 3 - (stage === 3 ? 0 : 3)} ${c}`} transform="rotate(-90 16 16)" />}
      {stage === 3 ? (
        <path d="m16 8.6 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L16 8.6Z" fill={COLORS[3]} />
      ) : stage === 2 ? (
        <path d="m10.8 16.4 3.5 3.5 6.9-7.5" fill="none" stroke={COLORS[2]} stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      ) : (
        <circle cx="16" cy="16" r="3.4" fill={COLORS[stage]} />
      )}
    </svg>
  );
}
