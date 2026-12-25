// Ghost in der Auswertung: Vergleich mit dem früheren Lauf und das Aufheben des eigenen.
import { useMemo, useState } from 'preact/hooks';
import { characterById } from '../../game/characters';
import { TapeCurve, type Duel, type Tape } from '../../game/ghost';
import { MAX_GHOSTS, MIN_GHOST_METRES, findGhost, ghostBook, raceTime, saveGhost, setRival, type SavedGhost } from '../../modi/geister';
import type { Plan } from '../../modi/plan';
import { worldDef } from '../../modi/welten';
import { IconCheck, IconGhost } from '../icons';
import { Sheet, Switch, num } from '../kit';
import type { RaceExtras } from '../play/Auswertung';
import { Avatar } from './Avatar';

const TEMPO_NAME = { relaxed: 'Entspannt', normal: 'Normal', fast: 'Schnell' } as const;
export const dayText = (at: number) => (at ? new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Strecke und Zeit groß, Bedingungen klein */
export const ghostTitle = (g: SavedGhost) => `${num(g.tape.distance)} m in ${raceTime(g.tape.time)} min`;
export const ghostFacts = (g: SavedGhost) => [worldDef(g.world).short, TEMPO_NAME[g.tempo], `${g.correct} richtig`, dayText(g.at)].filter(Boolean).join(' · ');

export function GhostText({ g }: { g: SavedGhost }) {
  return (
    <>
      <Avatar of={characterById(g.character)} size={44} />
      <span class="row-main">
        <span class="row-title">{ghostTitle(g)}</span>
        <span class="row-sub wrap">{ghostFacts(g)}</span>
      </span>
    </>
  );
}

const seconds = (s: number) => `${(Math.round(Math.abs(s) * 10) / 10).toLocaleString('de-DE')} s`;

/** Vorsprung über der gemeinsamen Strecke: oben war die Figur früher da, unten der Ghost. */
function LeadLine({ mine, ghost, at }: { mine: Tape; ghost: Tape; at: number }) {
  const { line, area, top } = useMemo(() => {
    const a = new TapeCurve(mine);
    const b = new TapeCurve(ghost);
    const n = 48;
    const lead = Array.from({ length: n + 1 }, (_, i) => {
      const P = (at * i) / n;
      return (b.timeAt(P) ?? ghost.time) - (a.timeAt(P) ?? mine.time);
    });
    const top = Math.max(...lead.map(Math.abs));
    const max = Math.max(1, top);
    const pts = lead.map((v, i) => `${((i / n) * 300).toFixed(1)} ${(30 - (v / max) * 26).toFixed(1)}`);
    return { line: `M${pts.join('L')}`, area: `M0 30L${pts.join('L')}L300 30Z`, top };
  }, [mine, ghost, at]);
  // Durchweg gleichauf: Eine flache Linie sagt nichts
  if (top < 0.3) return null;
  return (
    <figure class="lead">
      <svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label={`Vorsprung entlang der Strecke, höchstens ${seconds(top)}`}>
        <defs>
          <clipPath id="lead-up">
            <path d="M0 0H300V30H0Z" />
          </clipPath>
          <clipPath id="lead-down">
            <path d="M0 30H300V60H0Z" />
          </clipPath>
        </defs>
        <path class="up" d={area} clip-path="url(#lead-up)" />
        <path class="down" d={area} clip-path="url(#lead-down)" />
        <path class="zero" d="M0 30H300" />
        <path class="line" d={line} />
      </svg>
      <figcaption>
        <span>Start</span>
        <span>du vorn oben, Ghost vorn unten</span>
        <span>{num(at)} m</span>
      </figcaption>
    </figure>
  );
}

function Compare({ duel, mine, ghost }: { duel: Duel; mine: Tape; ghost: Tape }) {
  const m = Math.round(Math.abs(duel.metres));
  const max = Math.max(mine.distance, ghost.distance);
  const bar = (name: string, tape: Tape, cls: string) => (
    <div class={`race-bar ${cls}`}>
      <span>{name}</span>
      <i style={`--w:${((tape.distance / max) * 100).toFixed(1)}%`} />
      <b>{num(tape.distance)} m</b>
    </div>
  );
  return (
    <div class="race">
      <h4>{duel.won ? 'Du warst besser als dein Ghost' : m < 1 && Math.abs(duel.seconds) < 0.05 ? 'Genau gleich' : 'Diesmal war der Ghost weiter'}</h4>
      {bar('Du', mine, 'me')}
      {bar('Ghost', ghost, 'ghost')}
      <p>
        {m >= 1 && `${num(m)} m ${duel.metres > 0 ? 'weiter' : 'kürzer'} gelaufen. `}
        {Math.abs(duel.seconds) >= 0.05 ? `Bei ${num(duel.at)} m warst du ${seconds(duel.seconds)} ${duel.seconds > 0 ? 'früher' : 'später'} da.` : `Bei ${num(duel.at)} m wart ihr gleichauf.`}
      </p>
      {duel.at >= 60 && <LeadLine mine={mine} ghost={ghost} at={duel.at} />}
    </div>
  );
}

/** Nach einem freien Lauf: Vergleich, Bestzeit und Speichern als Ghost. */
export function GhostResult({ race, plan, score, correct }: { race: RaceExtras; plan: Plan; score: number; correct: number }) {
  const ghosts = ghostBook.use((b) => b.ghosts);
  const rivalId = ghostBook.use((b) => b.rival);
  const [saved, setSaved] = useState<string | null>(null);
  const [choose, setChoose] = useState(false);
  const old = plan.ghost && findGhost(plan.ghost.id);
  const long = race.tape.distance >= MIN_GHOST_METRES;
  if (!long && !race.duel) return null;

  const save = (replace?: string) => {
    const g = saveGhost({ ...race.key, at: Date.now(), character: race.character, score, correct, tape: race.tape }, replace);
    if (!g) return setChoose(true);
    setChoose(false);
    setSaved(g.id);
    setRival(g.id);
  };
  const mine = saved && ghosts.some((g) => g.id === saved);

  return (
    <>
      <h3 class="section-title">Ghost</h3>
      <div class="group ghost-result">
        {race.duel && plan.ghost && <Compare duel={race.duel} mine={race.tape} ghost={plan.ghost.tape} />}
        {race.best && (
          <div class="row">
            <span class="row-main">
              <span class="row-title">Neue Bestzeit über {num(race.best.metres)} m</span>
              <span class="row-sub wrap">
                {raceTime(race.best.time)} min{race.best.before ? `, bisher ${raceTime(race.best.before)} min` : ''} · Tempo {TEMPO_NAME[race.key.tempo]}
              </span>
            </span>
          </div>
        )}
        {mine ? (
          <>
            <div class="row" role="status">
              <span class="row-main">
                <span class="row-title">Als Ghost gespeichert</span>
              </span>
              <IconCheck class="ghost-ok" />
            </div>
            <label class="row" for="ghost-next">
              <span class="row-main">
                <span class="row-title">Beim nächsten Lauf dabei</span>
                <span class="row-sub wrap">Dieselbe Strecke, dein Lauf als Gegner</span>
              </span>
              <Switch id="ghost-next" label="Beim nächsten Lauf dabei" checked={rivalId === saved} onChange={(v) => setRival(v ? saved : null)} />
            </label>
          </>
        ) : (
          long && (
            <div class="row ghost-save">
              <span class="row-icon ghost-icon">
                <IconGhost />
              </span>
              <span class="row-main">
                <span class="row-title">Diesen Lauf aufheben</span>
                <span class="row-sub wrap">Dann kannst du auf derselben Strecke gegen dich selbst laufen.</span>
              </span>
              <span class="ghost-btns">
                <button class="btn btn-secondary btn-sm" onClick={() => save()}>
                  Als Ghost speichern
                </button>
                {old && (
                  <button class="btn btn-secondary btn-sm" onClick={() => save(old.id)}>
                    Alten Ghost ersetzen
                  </button>
                )}
              </span>
            </div>
          )
        )}
      </div>
      <Sheet open={choose} onClose={() => setChoose(false)} title="Welchen Ghost ersetzen?">
        <p class="sheet-text">Mehr als {MAX_GHOSTS} Ghosts passen nicht in die Liste. Der gewählte wird durch diesen Lauf ersetzt.</p>
        <div class="group sheet-group">
          {ghosts.map((g) => (
            <button class="row" key={g.id} onClick={() => save(g.id)}>
              <GhostText g={g} />
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
