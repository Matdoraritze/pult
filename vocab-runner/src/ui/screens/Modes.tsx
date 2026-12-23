// Spielmodus und Welt wählen. Der gewählte Modus klappt auf und zeigt, wie er funktioniert und was sich einstellen lässt.
import { STAGES, nextStage, totalStars } from '../../modi/abenteuer';
import { EXAM_CHOICES, MODES, TIME_CHOICES, type ModeId } from '../../modi/modi';
import { bossStrength } from '../../modi/plan';
import { GRADE_NAMES } from '../../modi/pruefung';
import { TREASURES } from '../../modi/schaetze';
import { setChoice, useStore } from '../../vocab/store';
import type { Profile } from '../../vocab/types';
import { Screen, Segmented, num, plural } from '../kit';
import { WorldPicker } from '../parts/Orte';
import { StartBar } from '../parts/Start';
import { back } from '../router';
import { MODE_COLORS, ModeTile } from '../symbole';
import type { EngineState } from './Home';

export function Modes({ engineState }: { engineState: EngineState }) {
  const profile = useStore((s) => s.profile);
  const { choice } = profile;
  const ownWorld = choice.mode === 'abenteuer';
  return (
    <Screen title="Spielmodus" back={() => back({ name: 'home' })} backLabel="Start" class="has-bar">
      <div class="modes" role="radiogroup" aria-label="Spielmodus">
        {MODES.map((m) => {
          const on = choice.mode === m.id;
          return (
            <div key={m.id} class={`mode${on ? ' on' : ''}`} style={`--tile:${MODE_COLORS[m.id]}`}>
              <button class="mode-head" role="radio" aria-checked={on ? 'true' : 'false'} onClick={() => setChoice({ mode: m.id })}>
                <ModeTile id={m.id} size={46} />
                <span class="row-main">
                  <span class="row-title">{m.name}</span>
                  <span class="row-sub">{m.tagline}</span>
                </span>
                <span class="radio" aria-hidden="true" />
              </button>
              {on && (
                <div class="mode-body">
                  <p>{m.how}</p>
                  <Options id={m.id} profile={profile} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <h2 class="section-title">Spielwelt</h2>
      {ownWorld && <p class="section-note above">Im Abenteuer bestimmt die Etappe die Welt. Deine Auswahl gilt für alle anderen Modi.</p>}
      <WorldPicker />
      <StartBar loading={engineState === 'loading'} disabled={engineState === 'failed' || engineState === 'broken'} />
    </Screen>
  );
}

function Options({ id, profile }: { id: ModeId; profile: Profile }) {
  const { choice } = profile;
  switch (id) {
    case 'lauf':
      return <Facts items={[['Rekord', profile.highscore ? `${num(profile.highscore)} Punkte` : 'noch keiner'], ['Weitester Lauf', `${num(profile.bestDistance)} m`]]} />;
    case 'abenteuer':
      return (
        <Facts
          items={[
            ['Sterne', `${totalStars(profile.adventure)} von ${STAGES.length * 3}`],
            ['Als Nächstes', nextStage(profile.adventure).name],
          ]}
        />
      );
    case 'boss':
      return (
        <Facts
          items={[
            ['Besiegt', `${num(profile.bossWins)}-mal`],
            ['Lebenskraft', num(bossStrength(profile.bossWins))],
          ]}
        />
      );
    case 'schatz':
      return (
        <Facts
          items={[
            ['Gefunden', `${TREASURES.filter((t) => profile.treasures[t.id]).length} von ${TREASURES.length} Schätzen`],
            ['Geöffnet', plural(profile.chests, 'Truhe', 'Truhen')],
          ]}
        />
      );
    case 'zeit':
      return (
        <>
          <Segmented label="Dauer" value={choice.seconds} options={TIME_CHOICES.map((s) => ({ value: s as number, label: `${s} s` }))} onChange={(seconds) => setChoice({ seconds })} />
          <Facts items={[['Bestwert', profile.bests[`zeit.${choice.seconds}`] ? `${profile.bests[`zeit.${choice.seconds}`]} richtig in ${choice.seconds} s` : 'noch keiner']]} />
        </>
      );
    case 'pruefung': {
      const last = profile.exams[0];
      return (
        <>
          <Segmented label="Zahl der Fragen" value={choice.questions} options={EXAM_CHOICES.map((n) => ({ value: n as number, label: `${n} Fragen` }))} onChange={(questions) => setChoice({ questions })} />
          <Facts items={[['Letzte Prüfung', last ? `Note ${last.grade}, ${GRADE_NAMES[last.grade]} (${last.title})` : 'noch keine']]} />
        </>
      );
    }
    case 'duell':
      return <Facts items={[['Gespielt', plural(profile.duels, 'Duell', 'Duelle')]]} />;
  }
}

const Facts = ({ items }: { items: [string, string][] }) => (
  <dl class="facts">
    {items.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
