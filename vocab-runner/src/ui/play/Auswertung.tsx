// Ende einer Runde: Ergebnis je Spielmodus, Erfahrung und Belohnungen, Antworten zum Nachlesen.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { CHARACTERS } from '../../game/characters';
import type { Duel, Tape } from '../../game/ghost';
import type { TrailDef } from '../../game/spuren';
import { subject } from '../../lernen/faecher';
import { topicName, topicPractice } from '../../lernen/runde';
import type { Place } from '../../lernen/wissen';
import { GOALS, XP_BY_LEVEL, XP_FIXED, goalsBetween, levelInfo, levelOf, levelReward, nextGoal, recentRate } from '../../lernen/stand';
import { testLength } from '../../lernen/testarten';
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
import { IconBulb, IconCheck, IconClock, IconFlame, IconFocus, IconRetry, IconStar, IconX } from '../icons';
import { num, plural } from '../kit';
import { noQuestions } from '../parts/Nachladen';
import { Badge } from '../parts/Badge';
import { Wallet, type Purse } from '../parts/Geldbeutel';
import { GoalMark } from '../parts/Lernziel';
import { Explain, useExplainer } from '../parts/Erklaerung';
import { LevelRing } from '../parts/Level';
import { GhostResult } from '../parts/Ghost';
import { TripLine } from '../parts/Reise';
import { PlacePicture } from '../parts/Orte';
import { Treasure } from '../parts/Schatz';
import { TrailIcon } from '../parts/Spur';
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
  /** Geldbeutel vor und nach der Runde, samt Belohnungen */
  purse: Purse;
  /** neu erreichte Lernziele und Laufspuren */
  goals: ReturnType<typeof goalsBetween>;
  trails: TrailDef[];
  /** So viele Minuten am Stück gelernt: Zeit für einen Pausenhinweis (0 = keiner) */
  rest: number;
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
            <span>Meilensteine</span>
          </div>
          <div>
            <b>{s.powerups ?? 0}</b>
            <span>Power-ups</span>
          </div>
        </div>
      )}
      <Wallet purse={extras.purse} collected={s.coins} />
      {extras.race && <GhostResult race={extras.race} plan={plan} score={s.score} correct={s.correct} />}
      {extras.trip && <TripLine booked={extras.trip} />}
      <Experience s={s} extras={extras} />
      <Learned s={s} extras={extras} />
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
        <>
          <button class="btn btn-secondary btn-block practice-btn" onClick={practice.start}>
            {practice.count === 1 ? 'Den Fehler üben' : `${practice.count} Fehler üben`}
          </button>
          <button class="btn btn-plain btn-block" onClick={() => go({ name: 'mistakes' })}>
            Fehlerliste öffnen
          </button>
        </>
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
      <Hero eyebrow={plan.practiceTitle ?? 'Fehler üben'} big={r?.won ? 'Alles sitzt' : `${s.correct} von ${plan.rules.goal}`} small sub={r?.won ? `${plural(plan.rules.goal ?? 0, 'Frage', 'Fragen')} geklärt · ${plural(s.answers.length, 'Antwort', 'Antworten')} gebraucht` : 'Der Rest wartet beim nächsten Mal.'} />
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
        <div class="muted">{r?.won ? 'Beim nächsten Mal kommt er stärker zurück.' : `Er hat noch ${Math.round((r?.bossLeft ?? 0) * 100)} % Lebenskraft. Serien und schnelle Antworten treffen härter.`}</div>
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

/** Was in dieser Runde beim Lernen vorangegangen ist: Umgelerntes, Schweres, Ausdauer und das nächste Lernziel. */
function Learned({ s, extras }: { s: RunSummary; extras: RunExtras }) {
  const topics = useStore((st) => st.profile.topics);
  const fixed = s.answers.filter((a) => a.fixed).length;
  const hard = s.answers.filter((a) => a.correct && a.level === 3).length;
  const focus = s.focusRuns ?? 0;
  // Das Lernziel, das von den gerade geübten Themen am nächsten ist
  const near = [...new Set(s.answers.map((a) => a.topic ?? ''))]
    .flatMap((id) => {
      const t = topics[id];
      const next = t && nextGoal(t);
      const name = next && topicName(id)?.name;
      return next && name ? [{ id, name, stage: t.goal ?? 0, next }] : [];
    })
    .sort((a, b) => b.next.fraction - a.next.fraction)[0];
  const Row = ({ icon, kind, title, sub, xp }: { icon: ComponentChildren; kind: string; title: string; sub: string; xp?: number }) => (
    <div class="row reward-row">
      <span class={`reward-icon ${kind}`}>{icon}</span>
      <span class="row-main">
        <span class="row-title">{title}</span>
        <span class="row-sub wrap">{sub}</span>
      </span>
      {!!xp && <span class="reward-xp">+{xp} EP</span>}
    </div>
  );
  if (!(fixed || hard || focus || s.stay || near || extras.goals.length || extras.rest)) return null;
  return (
    <>
      <h3 class="section-title">Dein Lernen</h3>
      <div class="group reward-list">
        {extras.goals.map((g) => (
          <div class="row reward-row" key={g.id}>
            <GoalMark stage={g.goal.stage} size={38} />
            <span class="row-main">
              <span class="row-title">{topicName(g.id)?.name}</span>
              <span class="row-sub">{`Lernziel „${g.goal.name}“ erreicht`}</span>
            </span>
            <Coins n={g.coins} />
          </div>
        ))}
        {fixed > 0 && <Row icon={<IconRetry />} kind="fixed" title={fixed === 1 ? 'Eine Frage umgelernt' : `${fixed} Fragen umgelernt`} sub="Früher falsch, jetzt gewusst" xp={fixed * XP_FIXED} />}
        {hard > 0 && <Row icon={<IconBulb />} kind="hard" title={plural(hard, 'schwere Frage', 'schwere Fragen')} sub="Schweres bringt mehr Erfahrung" xp={hard * (XP_BY_LEVEL[3] - XP_BY_LEVEL[1])} />}
        {focus > 0 && <Row icon={<IconFocus />} kind="focus" title={focus === 1 ? 'Fokus-Modus erreicht' : `${focus}-mal im Fokus-Modus`} sub="Mit richtigen Antworten gefüllt" />}
        {!!s.stay && <Row icon={<IconCheck />} kind="stay" title="Drangeblieben" sub={`${s.answers.length} Fragen in einer Runde, egal ob richtig oder falsch`} xp={s.stay} />}
        {near && (
          <div class="row reward-row">
            <GoalMark stage={near.stage} size={38} />
            <span class="row-main">
              <span class="row-title">{near.name}</span>
              <span class="goal-bar" aria-hidden="true">
                <i style={`width:${Math.max(4, near.next.fraction * 100).toFixed(0)}%`} />
              </span>
              <span class="row-sub wrap">{`Bis „${GOALS[near.next.goal.stage - 1].name}“: ${near.next.left}`}</span>
            </span>
          </div>
        )}
      </div>
      {extras.rest > 0 && (
        <p class="notice rest-hint">
          <IconClock />
          <span>
            <b>{`${extras.rest} Minuten am Stück gelernt.`}</b> Jetzt hilft eine Pause: Verteilt bleibt mehr hängen. Alles ist gespeichert, du verpasst nichts.
          </span>
        </p>
      )}
    </>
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
  if (!(earned.length || combo || affordable || levels.length || starCoins || shown.length || extras.newWorld || extras.trails.length)) return null;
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
              <span class="row-title">Serienbonus</span>
              <span class="row-sub wrap">
                {s.combos === 1 ? 'Ein Meilenstein' : `${s.combos} Meilensteine`}
                {s.comboPoints ? `, davon ${num(s.comboPoints)} Punkte im Ergebnis` : ''}
              </span>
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
        {extras.trails.map((t) => (
          <button class="row reward-row" key={t.id} onClick={() => go({ name: 'characters', tab: 'trails' })}>
            <TrailIcon id={t.id} size={36} />
            <span class="row-main">
              <span class="row-title">{`Laufspur „${t.name}“`}</span>
              <span class="row-sub wrap">{t.how}</span>
            </span>
            <span class="reward-go">Ansehen</span>
          </button>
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
    </>
  );
}

const Coins = ({ n }: { n: number }) => (
  <span class="reward-coins">
    <i class="coin" />+{num(n)}
  </span>
);

/** „Welche Tierklasse? Frosch“ – ganze Fragen stehen für sich */
export const question = (caption: string, prompt: string) => (/[?…]$/.test(prompt) ? prompt : `${caption}${/[?:.!]$/.test(caption) ? '' : ':'} ${prompt}`);

/** Antworten zum Nachlesen: Vokabeln als Paar, andere Fächer mit Frage, Antwort und Begründung. */
export function AnswerList({ of }: { of: readonly AnswerRecord[] }) {
  const wrong = of.filter((a) => !a.correct);
  const places = wrong.map((a): Place => ({ subject: a.subject ?? 'vokabeln', topic: a.topic ?? '', ...(a.listId ? { listId: a.listId } : {}) }));
  const run = useExplainer(places);
  return (
    <ul class="answer-list">
      {of.map((a, i) => (
        <li key={i} class={a.correct ? '' : 'missed'}>
          {a.correct ? <IconCheck class="mark ok" /> : <IconX class="mark no" />}
          <div class="pair">
            {a.caption || a.where ? (
              <>
                <span class="a-question">{a.where ? a.prompt : question(a.caption!, a.prompt)}</span>
                <span class="a-answer">{a.correctAnswer}</span>
              </>
            ) : (
              <span>
                {a.prompt} <span class="muted">=</span> {a.correctAnswer}
              </span>
            )}
            {!a.correct && a.chosen && <small>Gewählt: {a.chosen}</small>}
            {!a.correct && <Explain run={run} place={places[wrong.indexOf(a)]} asked={a} chosen={!!a.chosen} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

type ExamTopic = ExamResult['topics'][number];
const share = (t: ExamTopic) => t.correct / t.total;

function TopicBars({ of }: { of: readonly ExamTopic[] }) {
  return (
    <div class="group exam-topics">
      {of.map((t) => (
        <div class="row" key={t.id}>
          <span class="row-main">
            <span class="exam-topic">
              <span class="row-title">{t.name}</span>
              <span class="tabular">
                {t.correct}/{t.total}
              </span>
            </span>
            <span class={`exam-bar${share(t) < 0.5 ? ' bad' : share(t) < SAFE ? ' mid' : ''}`}>
              <i style={`width:${Math.max(3, share(t) * 100)}%`} />
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Auswertung eines Tests: Note, was sitzt und was nicht, Fehler mit Fundstelle, was jetzt hilft. */
export function ExamReport({ exam, complete, s, extras, onAgain, onDone }: Props & { exam: ExamResult; complete: boolean }) {
  const practice = usePractice(extras, s);
  const { content } = extras.plan;
  const [showRight, setShowRight] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrong = s.answers.filter((a) => !a.correct);
  const right = s.answers.filter((a) => a.correct);
  const got = exam.maxPoints ? exam.points! / exam.maxPoints : exam.total ? exam.correct / exam.total : 0;
  const weak = exam.topics.filter((t) => share(t) < SAFE);
  const safe = exam.topics.filter((t) => share(t) >= SAFE);
  const stats = useStore((st) => st.profile.topics);
  const drill = async () => {
    setBusy(true);
    const list = await topicPractice(content, weak.map((t) => t.id)).catch(noQuestions);
    setBusy(false);
    if (!list?.length) return;
    setPractice(content, list, weak.length === 1 ? weak[0].name : 'Schwierige Themen');
    go({ name: 'play', what: { kind: 'practice' } }, true);
  };
  return (
    <div class="summary exam">
      <div class="summary-head">
        <span class="summary-eyebrow">{complete ? `${extras.plan.test ? testLength(extras.plan.test).name : 'Test'} · ${subject(exam.subject).name}` : 'Abgebrochen – ohne Wertung'}</span>
        <div class={`grade g${exam.grade}`}>
          <b>{exam.grade}</b>
          <span>{GRADE_NAMES[exam.grade]}</span>
        </div>
        <div class="exam-score">
          {exam.maxPoints ? `${exam.points} von ${plural(exam.maxPoints, 'Punkt', 'Punkten')}` : `${exam.correct} von ${exam.total} richtig`} <span class="muted">· {Math.round(got * 100)} %</span>
        </div>
        <div class="muted">
          {exam.maxPoints ? `${exam.correct} von ${exam.total} Fragen richtig · ` : ''}
          {minutes(s.durationSec)} min
        </div>
      </div>

      {weak.length > 0 && (
        <>
          <h3 class="section-title">Das solltest du wiederholen</h3>
          <TopicBars of={weak} />
          <p class="exam-advice">
            {content.material ? `Lies in „${content.title}“ noch einmal nach: die Fundstellen stehen unten bei jedem Fehler.` : 'Eine kurze Übungsrunde nur mit diesen Themen bringt am meisten – am besten morgen noch einmal.'}
            {stats[weak[0].id]?.seen > 6 && ` „${weak[0].name}“ lag zuletzt insgesamt bei ${Math.round(recentRate(stats[weak[0].id]) * 100)} %.`}
          </p>
          <button class="btn btn-accent btn-block practice-btn" disabled={busy} onClick={() => void drill()}>
            {weak.length === 1 ? `„${weak[0].name}“ üben` : 'Diese Themen üben'}
          </button>
        </>
      )}
      {safe.length > 0 && (
        <>
          <h3 class="section-title">Das sitzt</h3>
          <TopicBars of={safe} />
        </>
      )}
      {!weak.length && (
        <p class="exam-advice">
          <b>{wrong.length ? 'Alle Themen sitzen.' : 'Fehlerfrei – besser geht es nicht.'}</b> {wrong.length ? 'Schau dir noch die einzelnen Fehler an.' : ''}
        </p>
      )}

      {wrong.length > 0 && (
        <>
          <h3 class="section-title">Falsch beantwortet</h3>
          <AnswerList of={wrong} />
          {practice && (
            <button class="btn btn-secondary btn-block practice-btn" onClick={practice.start}>
              {practice.count === 1 ? 'Den Fehler üben' : `${practice.count} Fehler üben`}
            </button>
          )}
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

      <Wallet purse={extras.purse} collected={s.coins} />
      {extras.trip && <TripLine booked={extras.trip} />}
      <Experience s={s} extras={extras} />
      <Learned s={s} extras={extras} />
      <Rewards s={s} extras={extras} />

      <div class="btn-row">
        <button class="btn btn-secondary" onClick={onDone}>
          Fertig
        </button>
        <button class="btn btn-primary" data-autofocus={!weak.length} onClick={onAgain}>
          Neuer Test
        </button>
      </div>
    </div>
  );
}
