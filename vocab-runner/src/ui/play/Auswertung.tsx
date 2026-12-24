// Ende einer Runde: Ergebnis je Spielmodus, Erfahrung und Belohnungen, Antworten zum Nachlesen.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { CHARACTERS } from '../../game/characters';
import type { Duel, Tape } from '../../game/ghost';
import { subject } from '../../lernen/faecher';
import { recentRate, levelInfo, levelOf, levelReward } from '../../lernen/stand';
import { STAGES, isOpen, starReward, stageById } from '../../modi/abenteuer';
import type { NewBest, TrackKey } from '../../modi/geister';
import { setPractice, type Plan } from '../../modi/plan';
import { GRADE_NAMES, SAFE, missedOf } from '../../modi/pruefung';
import { duplicateCoins, treasureById } from '../../modi/schaetze';
import { worldDef } from '../../modi/welten';
import type { AchievementDef } from '../../vocab/achievements';
import { setChoice, useStore } from '../../vocab/store';
import type { Booked } from '../../reise/reise';
import type { AnswerRecord, ExamResult, RunSummary } from '../../vocab/types';
import { IconCheck, IconFlame, IconStar, IconX } from '../icons';
import { num, plural } from '../kit';
import { Badge } from '../parts/Badge';
import { LevelRing } from '../parts/Level';
import { GhostResult } from '../parts/Ghost';
import { TripLine } from '../parts/Reise';
import { PlacePicture } from '../parts/Orte';
import { Treasure } from '../parts/Schatz';
import { back, go } from '../router';

/** Aufnahme eines freien Laufs */
export interface RaceExtras {
  tape: Tape;
  key: Omit<TrackKey, 'track'>;
  character: string;
  best: NewBest | null;
  /** gegen den Ghost gelaufen */
  duel: Duel | null;
}

export interface RunExtras {
  plan: Plan;
  race?: RaceExtras;
  unlocks: AchievementDef[];
  xpBefore: number;
  /** In dieser Runde hat sich eine neue Welt geöffnet */
  newWorld: boolean;
  /** auf der Lernreise gutgeschrieben */
  trip?: Booked | null;
}

interface Props {
  s: RunSummary;
  extras: RunExtras;
  onAgain: () => void;
  onDone: () => void;
}

const minutes = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Fehler dieser Runde üben */
function usePractice({ plan }: RunExtras, s: RunSummary) {
  const missed = missedOf(plan.asked, s.answers);
  if (!missed.length) return null;
  return {
    count: missed.length,
    start: () => {
      setPractice(plan.content, missed);
      go({ name: 'play', what: { kind: 'practice' } }, true);
    },
  };
}

export function Stars({ n, animate }: { n: number; animate?: boolean }) {
  return (
    <span class={`stars${animate ? ' animate' : ''}`} role="img" aria-label={`${n} von 3 Sternen`}>
      {[1, 2, 3].map((i) => (
        <IconStar key={i} class={i <= n ? 'on' : ''} style={animate ? `--i:${i}` : undefined} />
      ))}
    </span>
  );
}

export function Summary({ s, extras, onAgain, onDone }: Props) {
  const { plan } = extras;
  const practice = usePractice(extras, s);
  const stage = plan.stage;
  const next = stage && s.result?.won ? STAGES[STAGES.findIndex((x) => x.id === stage.id) + 1] : undefined;
  const adventure = useStore((st) => st.profile.adventure);
  const canNext = !!next && isOpen(next.id, adventure);
  return (
    <div class="summary">
      <Head s={s} extras={extras} />
      {!plan.practice && (
        <div class="summary-stats">
          <div>
            <b>
              <i class="coin" /> {num(s.coins)}
            </b>
            <span>Münzen</span>
          </div>
          <div>
            <b class="ok">{s.correct}</b>
            <span>Richtig</span>
          </div>
          <div>
            <b class="no">{s.wrong}</b>
            <span>Falsch</span>
          </div>
          <div>
            <b>{s.bestStreak}</b>
            <span>Beste Serie</span>
          </div>
          <div>
            <b>{s.combos ?? 0}</b>
            <span>Combos</span>
          </div>
          <div>
            <b>{s.powerups ?? 0}</b>
            <span>Power-ups</span>
          </div>
        </div>
      )}
      {extras.race && <GhostResult race={extras.race} plan={plan} score={s.score} correct={s.correct} />}
      {extras.trip && <TripLine booked={extras.trip} />}
      <Experience s={s} extras={extras} />
      <Rewards s={s} extras={extras} />

      {s.answers.length > 0 ? (
        <>
          <h3 class="section-title">Diese Runde</h3>
          <AnswerList of={s.answers} />
        </>
      ) : (
        <p class="sheet-text center">Lauf beim nächsten Mal bis zum ersten Tor – dort wartet die erste Frage.</p>
      )}
      {practice && !plan.practice && (
        <button class="btn btn-secondary btn-block practice-btn" onClick={practice.start}>
          {practice.count === 1 ? 'Den Fehler üben' : `${practice.count} Fehler üben`}
        </button>
      )}
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={onDone}>
          {stage ? 'Zur Karte' : 'Fertig'}
        </button>
        {canNext ? (
          <button class="btn btn-primary" data-autofocus onClick={() => go({ name: 'play', what: { kind: 'stage', id: next!.id } }, true)}>
            Nächste Etappe
          </button>
        ) : (
          <button class="btn btn-primary" data-autofocus onClick={onAgain}>
            Nochmal
          </button>
        )}
      </div>
    </div>
  );
}

/** Kopf der Auswertung: das, worauf es in diesem Modus ankommt */
function Head({ s, extras: { plan } }: { s: RunSummary; extras: RunExtras }) {
  const r = s.result;
  const facts = `${num(s.distance)} m · ${minutes(s.durationSec)} min`;
  if (plan.practice)
    return (
      <Hero eyebrow="Fehler üben" big={r?.won ? 'Alles sitzt' : `${s.correct} von ${plan.rules.goal}`} small sub={r?.won ? `${plural(plan.rules.goal ?? 0, 'Frage', 'Fragen')} geklärt · ${plural(s.answers.length, 'Antwort', 'Antworten')} gebraucht` : 'Der Rest wartet beim nächsten Mal.'} />
    );
  if (plan.stage) {
    const st = plan.stage;
    return (
      <div class="summary-head">
        <span class="summary-eyebrow">{r?.won ? 'Etappe geschafft' : 'Noch nicht geschafft'}</span>
        <Stars n={r?.stars ?? 0} animate />
        <div class="summary-title">{st.name}</div>
        <div class="muted">{r?.won ? ((r.stars ?? 0) === 3 ? 'Ohne einen einzigen Fehler!' : (r.stars ?? 0) === 2 ? 'Für drei Sterne: ohne Fehler ins Ziel.' : 'Höchstens zwei Fehler bringen zwei Sterne, keiner drei.') : st.text}</div>
      </div>
    );
  }
  if (plan.mode === 'boss')
    return (
      <div class="summary-head">
        <span class={r?.won ? 'badge' : 'summary-eyebrow'}>{r?.won ? 'Sieg' : 'Boss-Kampf'}</span>
        <div class="summary-title big">{r?.won ? `${plan.guardian} ist besiegt` : `${plan.guardian} steht noch`}</div>
        {!r?.won && (
          <div class="boss-rest" aria-label={`Noch ${Math.round((r?.bossLeft ?? 0) * 100)} Prozent Lebenskraft`}>
            <i style={`width:${((r?.bossLeft ?? 0) * 100).toFixed(1)}%`} />
          </div>
        )}
        <div class="muted">{r?.won ? 'Beim nächsten Mal kommt er stärker zurück.' : `Er hat noch ${Math.round((r?.bossLeft ?? 0) * 100)} % Lebenskraft. Serien und schnelle Antworten treffen härter.`}</div>
      </div>
    );
  if (plan.mode === 'schatz') {
    const n = r?.treasures?.length ?? 0;
    return <Hero eyebrow={r?.won ? 'Alle Truhen geöffnet' : 'Schatzsuche'} big={plural(n, 'Schatz', 'Schätze')} small sub={n ? facts : 'Ohne Schlüssel bleibt die Truhe zu – sie liegen auf der Strecke.'} />;
  }
  if (plan.mode === 'zeit')
    return <Hero badge={r?.newBest ? 'Neuer Bestwert' : undefined} eyebrow={`Zeitrennen · ${plan.rules.seconds} Sekunden`} big={num(s.correct)} sub={`richtige Antworten${r?.best && !r.newBest ? ` · Bestwert ${r.best}` : ''}`} />;
  return <Hero badge={s.newHighscore ? 'Neuer Rekord' : undefined} eyebrow={s.rank && s.rank <= 3 ? `Platz ${s.rank} deiner Bestenliste` : 'Runde beendet'} big={num(s.score)} sub={`Punkte · ${facts}`} />;
}

const Hero = ({ badge, eyebrow, big, small, sub }: { badge?: string; eyebrow: string; big: string; small?: boolean; sub: ComponentChildren }) => (
  <div class="summary-head">
    {badge ? <span class="badge">{badge}</span> : <span class="summary-eyebrow">{eyebrow}</span>}
    <div class={small ? 'summary-title big' : 'summary-score'}>{big}</div>
    <div class="muted">{sub}</div>
  </div>
);

/** Erfahrung: Der Balken wächst vom Stand vor der Runde bis zum neuen – über Levelgrenzen hinweg. */
function Experience({ s, extras }: { s: RunSummary; extras: RunExtras }) {
  const gained = s.xp ?? 0;
  const [xp, setXp] = useState(extras.xpBefore);
  useEffect(() => {
    if (!gained) return;
    let id = 0;
    const t0 = performance.now() + 500;
    const ms = 1300;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      setXp(extras.xpBefore + gained * (1 - (1 - k) ** 3));
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, []);
  if (!gained) return null;
  const l = levelInfo(xp);
  const up = levelOf(extras.xpBefore + gained) > levelOf(extras.xpBefore);
  return (
    <div class={`xp-gain${up ? ' up' : ''}`}>
      <LevelRing xp={xp} size={46} />
      <span class="xp-main">
        <span class="xp-line">
          <b>{up && xp >= extras.xpBefore + gained - 0.5 ? `Level ${l.level} erreicht` : `Level ${l.level} · ${l.title}`}</b>
          <span class="xp-plus">+{num(gained)} EP</span>
        </span>
        <span class="xp-bar">
          <i style={`width:${(l.fraction * 100).toFixed(1)}%`} />
        </span>
        <small>
          noch {num(Math.ceil(l.span - l.into))} EP bis Level {l.level + 1}
        </small>
      </span>
    </div>
  );
}

function Rewards({ s, extras }: { s: RunSummary; extras: RunExtras }) {
  const profile = useStore((st) => st.profile);
  const seen = new Set<string>();
  const earned = extras.unlocks.filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)));
  const before = levelOf(extras.xpBefore);
  const after = levelOf(extras.xpBefore + (s.xp ?? 0));
  const levels = Array.from({ length: after - before }, (_, i) => before + 1 + i);
  const levelCoins = levels.reduce((n, l) => n + levelReward(l), 0);
  const stage = stageById(s.result?.stage);
  const starCoins = stage ? starReward(stage, s.result?.starsBefore ?? 0, s.result?.stars ?? 0) : 0;
  // jedes Fundstück einmal, mit der Zahl der Münzen, die es gebracht hat
  const fresh = new Set(s.result?.newTreasures);
  const found = (s.result?.treasures ?? []).map(treasureById).filter((t) => !!t);
  const shown = [...new Set(found)].map((t) => {
    const n = found.filter((x) => x === t).length;
    const isNew = fresh.has(t.id);
    return { t, isNew, n, coins: (isNew ? t.coins : 0) + (n - (isNew ? 1 : 0)) * duplicateCoins(t) };
  });
  // nächste Figur, die man sich jetzt leisten kann
  const affordable = CHARACTERS.find((c) => !profile.characters.includes(c.id) && c.price <= profile.coins);
  const world = worldDef('tempel');
  const combo = s.comboCoins ?? 0;
  if (!(earned.length || combo || affordable || levels.length || starCoins || shown.length || extras.newWorld)) return null;
  return (
    <>
      <h3 class="section-title">Belohnungen</h3>
      {extras.newWorld && (
        <button
          class="world-unlocked"
          onClick={() => {
            setChoice({ world: world.id });
            back({ name: 'home' });
          }}
        >
          <PlacePicture of="tempel" />
          <span class="world-text">
            <small>Neue Spielwelt freigeschaltet</small>
            <b>{world.name}</b>
          </span>
          <span class="world-go">Hin</span>
        </button>
      )}
      <div class="group reward-list">
        {shown.map(({ t, isNew, n, coins }) => (
          <div class="row reward-row" key={t.id}>
            <Treasure of={t} size={40} />
            <span class="row-main">
              <span class="row-title">
                {t.name}
                {n > 1 ? ` ×${n}` : ''}
              </span>
              <span class="row-sub wrap">{isNew ? t.text : 'Hattest du schon – dafür gibt es Münzen.'}</span>
            </span>
            <Coins n={coins} />
          </div>
        ))}
        {starCoins > 0 && (
          <div class="row reward-row">
            <span class="reward-icon star">
              <IconStar />
            </span>
            <span class="row-main">
              <span class="row-title">{plural((s.result?.stars ?? 0) - (s.result?.starsBefore ?? 0), 'neuer Stern', 'neue Sterne')}</span>
              <span class="row-sub">{stage!.name}</span>
            </span>
            <Coins n={starCoins} />
          </div>
        )}
        {levels.length > 0 && (
          <div class="row reward-row">
            <span class="reward-icon level">{after}</span>
            <span class="row-main">
              <span class="row-title">Level {after} erreicht</span>
              <span class="row-sub">{levelInfo(extras.xpBefore + (s.xp ?? 0)).title}</span>
            </span>
            <Coins n={levelCoins} />
          </div>
        )}
        {combo > 0 && (
          <div class="row reward-row">
            <span class="reward-icon combo">
              <IconFlame />
            </span>
            <span class="row-main">
              <span class="row-title">Combo-Bonus</span>
              <span class="row-sub">{s.combos === 1 ? '1 Combo-Stufe erreicht' : `${s.combos} Combo-Stufen erreicht`}</span>
            </span>
            <Coins n={combo} />
          </div>
        )}
        {earned.map((a) => (
          <div class="row reward-row" key={a.id}>
            <Badge a={a} size={36} />
            <span class="row-main">
              <span class="row-title">{a.name}</span>
              <span class="row-sub wrap">{a.desc}</span>
            </span>
            {a.reward > 0 && <Coins n={a.reward} />}
          </div>
        ))}
        {affordable && (
          <button class="row reward-row" onClick={() => go({ name: 'characters' })}>
            <span class="reward-icon unlock">
              <i class="coin" />
            </span>
            <span class="row-main">
              <span class="row-title">{affordable.name} freischalten</span>
              <span class="row-sub wrap">
                {num(profile.coins)} Münzen reichen für {affordable.name} ({num(affordable.price)})
              </span>
            </span>
            <span class="reward-go">Ansehen</span>
          </button>
        )}
      </div>
      <p class="footnote">Belohnungen sind schon in deinem Geldbeutel.</p>
    </>
  );
}

const Coins = ({ n }: { n: number }) => (
  <span class="reward-coins">
    <i class="coin" />+{num(n)}
  </span>
);

/** „Welche Tierklasse? Frosch“ – ganze Fragen stehen für sich */
export const question = (caption: string, prompt: string) => (/\?$/.test(prompt) ? prompt : `${caption}${/[?:.!]$/.test(caption) ? '' : ':'} ${prompt}`);

/** Antworten zum Nachlesen: Vokabeln als Paar, andere Fächer mit Frage, Antwort und Begründung. */
export function AnswerList({ of }: { of: readonly AnswerRecord[] }) {
  return (
    <ul class="answer-list">
      {of.map((a, i) => (
        <li key={i}>
          {a.correct ? <IconCheck class="mark ok" /> : <IconX class="mark no" />}
          <span class="pair">
            {a.caption ? (
              <>
                <span class="a-question">{question(a.caption, a.prompt)}</span>
                <span class="a-answer">{a.correctAnswer}</span>
              </>
            ) : (
              <span>
                {a.prompt} <span class="muted">=</span> {a.correctAnswer}
              </span>
            )}
            {!a.correct && a.chosen && <small>Gewählt: {a.chosen}</small>}
            {!a.correct && a.explain && <small class="a-why">{a.explain}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Auswertung einer Prüfung: Note, Themen, Fehler zuerst. */
export function ExamReport({ exam, complete, s, extras, onAgain, onDone }: Props & { exam: ExamResult; complete: boolean }) {
  const practice = usePractice(extras, s);
  const [showRight, setShowRight] = useState(false);
  const wrong = s.answers.filter((a) => !a.correct);
  const right = s.answers.filter((a) => a.correct);
  const pct = exam.total ? Math.round((exam.correct / exam.total) * 100) : 0;
  const weak = exam.topics.filter((t) => t.correct / t.total < SAFE);
  const stats = useStore((st) => st.profile.topics);
  return (
    <div class="summary exam">
      <div class="summary-head">
        <span class="summary-eyebrow">{complete ? `Prüfung · ${subject(exam.subject).name}` : 'Abgebrochen – ohne Wertung'}</span>
        <div class={`grade g${exam.grade}`}>
          <b>{exam.grade}</b>
          <span>{GRADE_NAMES[exam.grade]}</span>
        </div>
        <div class="exam-score">
          {exam.correct} von {exam.total} richtig <span class="muted">· {pct} %</span>
        </div>
        <div class="muted">{minutes(s.durationSec)} min</div>
      </div>

      <h3 class="section-title">Themen</h3>
      <div class="group exam-topics">
        {exam.topics.map((t) => {
          const share = t.correct / t.total;
          return (
            <div class="row" key={t.id}>
              <span class="row-main">
                <span class="exam-topic">
                  <span class="row-title">{t.name}</span>
                  <span class="tabular">
                    {t.correct}/{t.total}
                  </span>
                </span>
                <span class={`exam-bar${share < 0.5 ? ' bad' : share < SAFE ? ' mid' : ''}`}>
                  <i style={`width:${Math.max(3, share * 100)}%`} />
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <p class="exam-advice">
        {weak.length ? (
          <>
            <b>Das solltest du üben:</b> {weak.map((t) => t.name).join(', ')}.
            {stats[weak[0].id] && stats[weak[0].id].seen > 6 && ` Zuletzt lag „${weak[0].name}“ insgesamt bei ${Math.round(recentRate(stats[weak[0].id]) * 100)} %.`}
          </>
        ) : wrong.length ? (
          <>
            <b>Alle Themen sitzen.</b> Schau dir noch die einzelnen Fehler an.
          </>
        ) : (
          <b>Fehlerfrei – besser geht es nicht.</b>
        )}
      </p>

      {wrong.length > 0 && (
        <>
          <h3 class="section-title">Falsch beantwortet</h3>
          <AnswerList of={wrong} />
        </>
      )}
      {right.length > 0 && (
        <>
          <h3 class="section-title">Richtig beantwortet</h3>
          {showRight ? (
            <AnswerList of={right} />
          ) : (
            <button class="btn btn-secondary btn-block btn-sm" onClick={() => setShowRight(true)}>
              {plural(right.length, 'richtige Antwort', 'richtige Antworten')} anzeigen
            </button>
          )}
        </>
      )}

      {extras.trip && <TripLine booked={extras.trip} />}
      <Experience s={s} extras={extras} />
      <Rewards s={s} extras={extras} />

      {practice && (
        <button class="btn btn-accent btn-block practice-btn" onClick={practice.start}>
          {practice.count === 1 ? 'Den Fehler üben' : `${practice.count} Fehler üben`}
        </button>
      )}
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={onDone}>
          Fertig
        </button>
        <button class="btn btn-primary" data-autofocus={!practice} onClick={onAgain}>
          Neue Prüfung
        </button>
      </div>
    </div>
  );
}
