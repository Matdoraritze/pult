// Ghosts verwalten: gegen wen es beim nächsten freien Lauf geht, löschen, loslaufen.
import { MILESTONES } from '../../game/ghost';
import { MAX_GHOSTS, deleteGhost, ghostBook, ghostUsable, raceTime, restoreGhost, setRival, type SavedGhost } from '../../modi/geister';
import { worldDef } from '../../modi/welten';
import { setChoice, useStore } from '../../vocab/store';
import type { Tempo } from '../../vocab/types';
import { IconGhost, IconPlay, IconPlus, IconTrash } from '../icons';
import { Screen, num, toast } from '../kit';
import { GhostText } from '../parts/Ghost';
import { fixRoute, useContent } from '../parts/Start';
import { back, go } from '../router';
import type { EngineState } from './Home';

const TEMPI: [Tempo, string][] = [
  ['relaxed', 'Entspannt'],
  ['normal', 'Normal'],
  ['fast', 'Schnell'],
];

export function Ghosts({ engineState }: { engineState: EngineState }) {
  const { ghosts, rival, times } = ghostBook.use((b) => b);
  const worlds = useStore((s) => s.profile.worlds);
  const content = useContent();
  const loading = engineState === 'loading';
  const rows = TEMPI.map(([id, name]) => ({ name, best: MILESTONES.filter((m) => times[`${id}.${m}`]).map((m) => ({ m, t: times[`${id}.${m}`] })) })).filter((r) => r.best.length);

  const remove = (g: SavedGhost, i: number) => {
    const was = rival === g.id;
    deleteGhost(g.id);
    toast('Ghost gelöscht', { label: 'Rückgängig', run: () => restoreGhost(g, i, was) }, 6000);
  };
  const start = () => {
    setChoice({ mode: 'lauf' });
    go({ name: 'play' });
  };

  return (
    <Screen title="Ghost" back={() => back({ name: 'modes' })} backLabel="Spielmodus" class="has-bar">
      <p class="subtitle">Lauf gegen dich selbst: Ein gespeicherter Lauf ist als durchsichtige Figur auf derselben Strecke unterwegs. Er stößt nirgends an und hält dich nicht auf.</p>

      {ghosts.length ? (
        <>
          <h2 class="section-title">Beim nächsten freien Lauf</h2>
          <div class="group ghost-list" role="radiogroup" aria-label="Ghost für den nächsten freien Lauf">
            <button class={`row pick${rival ? '' : ' on'}`} role="radio" aria-checked={rival ? 'false' : 'true'} onClick={() => setRival(null)}>
              <span class="ghost-none">
                <IconGhost />
              </span>
              <span class="row-main row-title">Ohne Ghost</span>
              <span class="radio" aria-hidden="true" />
            </button>
            {ghosts.map((g, i) => {
              const ok = ghostUsable(g, worlds);
              const on = rival === g.id && ok;
              return (
                <div class="row ghost-row" key={g.id}>
                  <button class={`pick${on ? ' on' : ''}`} role="radio" aria-checked={on ? 'true' : 'false'} disabled={!ok} onClick={() => setRival(g.id)}>
                    <GhostText g={g} />
                    <span class="radio" aria-hidden="true" />
                  </button>
                  <button class="icon-btn" onClick={() => remove(g, i)} aria-label={`Ghost löschen: ${num(g.tape.distance)} Meter`}>
                    <IconTrash />
                  </button>
                  {!ok && <p class="ghost-old">{worlds.includes(g.world) ? 'Die Strecken wurden seitdem umgebaut. Dieser Lauf passt nicht mehr dazu.' : `${worldDef(g.world).name} ist noch nicht freigeschaltet.`}</p>}
                </div>
              );
            })}
          </div>
          <p class="section-note">
            Mit Ghost gelten Welt, Tempo und Frageabstand der Aufnahme, damit der Vergleich fair ist. {ghosts.length} von {MAX_GHOSTS} Plätzen belegt.
          </p>
        </>
      ) : (
        <div class="empty ghost-empty">
          <IconGhost />
          <h3>Noch kein Ghost</h3>
          <p>Lauf eine Runde im freien Lauf. Am Ende kannst du sie als Ghost speichern.</p>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <h2 class="section-title">Bestzeiten im freien Lauf</h2>
          <div class="group">
            {rows.map((r) => (
              <div class="row ghost-times" key={r.name}>
                <span class="row-title">{r.name}</span>
                <dl>
                  {r.best.map(({ m, t }) => (
                    <div key={m}>
                      <dt>{num(m)} m</dt>
                      <dd>{raceTime(t)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </>
      )}

      <div class="start-bar">
        {content.ready ? (
          <button class="btn btn-primary btn-lg btn-block" disabled={loading || engineState !== 'ready'} onClick={start}>
            <IconPlay />
            {loading ? 'Wird geladen …' : rival ? 'Gegen den Ghost laufen' : 'Freien Lauf starten'}
          </button>
        ) : (
          <button class="btn btn-primary btn-lg btn-block" onClick={() => go(fixRoute(content).route)}>
            <IconPlus />
            {fixRoute(content).label}
          </button>
        )}
      </div>
    </Screen>
  );
}
