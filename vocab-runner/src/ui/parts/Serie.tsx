// Antwortserie als Spur mit Toren: Jedes Tor steht für einen Meilenstein und leuchtet, sobald er erreicht ist.
import { MILESTONES, bonusPercent, nextMilestone, prevMilestone } from '../../lernen/serie';

/** Kurze Spur zum nächsten Meilenstein – für die Anzeige während einer Runde */
export function StreakBar({ streak, best }: { streak: number; best: number }) {
  const from = prevMilestone(streak);
  const to = nextMilestone(streak);
  const bonus = bonusPercent(streak);
  return (
    <div class={`streak${streak ? ' on' : ''}`} role="img" aria-label={`Antwortserie ${streak}${bonus ? `, ${bonus} Prozent Bonus` : ''}. Nächster Meilenstein bei ${to}. Beste Serie ${best}.`}>
      <span class="streak-count" key={streak}>
        {streak}
      </span>
      <span class="streak-lane">
        <span class="streak-info">
          <span>{streak === 0 ? 'Serie' : bonus ? `Serie · +${bonus} % Punkte` : 'Serie'}</span>
          <span>{best > 0 ? `Beste ${best}` : ''}</span>
        </span>
        <span class="lane">
          <i style={`transform:scaleX(${Math.max(0, (streak - from) / (to - from))})`} />
        </span>
      </span>
      <span class="streak-gate">{to}</span>
    </div>
  );
}

/** Alle Tore nebeneinander – für Ergebnis und Fortschritt */
export function StreakGates({ best }: { best: number }) {
  return (
    <div class="gates-row" role="img" aria-label={best ? `Beste Serie: ${best} richtige Antworten in Folge` : 'Noch keine Serie'}>
      {MILESTONES.map((m) => (
        <span key={m} class={`mini-gate${best >= m ? ' on' : ''}`}>
          {m}
        </span>
      ))}
    </div>
  );
}
