// Test zusammenstellen: Länge nach Stoffumfang und Schwierigkeit – für die Spielmodi und die Materialseite.
import { playable } from '../../lernen/material';
import { testSize, type Content } from '../../lernen/runde';
import { TEST_LENGTHS, TEST_LEVELS, levelPlan, testLength } from '../../lernen/testarten';
import { setChoice, useStore } from '../../vocab/store';
import { Segmented, num, plural } from '../kit';

/** Überlegen, antworten, weiterlaufen: rund 20 Sekunden je Frage */
const minutes = (n: number) => Math.max(1, Math.round((n * 20) / 60));

export function TestOptions({ content }: { content: Content }) {
  const choice = useStore((s) => s.profile.choice);
  const size = testSize(content, choice.test);
  const def = testLength(choice.test);
  const pool = content.material?.cards.filter(playable) ?? [];
  const hard = pool.filter((c) => c.level === 3).length;
  const want = levelPlan(size, choice.testLevel)[2];
  const longest = Math.max(...TEST_LENGTHS.map((t) => testSize(content, t.id)));
  return (
    <div class="test-options">
      <Segmented label="Länge des Tests" value={choice.test} options={TEST_LENGTHS.map((t) => ({ value: t.id, label: t.short }))} onChange={(test) => setChoice({ test })} />
      {content.subject !== 'vokabeln' && <Segmented label="Schwierigkeit des Tests" value={choice.testLevel} options={TEST_LEVELS.map((t) => ({ value: t.id, label: t.name }))} onChange={(testLevel) => setChoice({ testLevel })} />}
      <p class="test-info">
        <b>
          {def.name}: {plural(size, 'Frage', 'Fragen')}, etwa {plural(minutes(size), 'Minute', 'Minuten')}.
        </b>{' '}
        {def.text}
        {content.material && size < 9 && size === longest && choice.test !== 'kurz' && ' Mehr gibt dein Stoff gerade nicht her – Wiederholungen helfen niemandem.'}
        {content.material && want > hard && ` Schwere Fragen gibt es hier nur ${num(hard)}, der Rest kommt aus den anderen Stufen.`}
      </p>
    </div>
  );
}
