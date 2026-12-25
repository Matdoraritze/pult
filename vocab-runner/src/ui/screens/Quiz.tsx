// Quiz ohne Lauf: zehn Fragen zum gewählten Stoff oder die eigenen Fehler. Nach jeder Antwort steht da, warum. Eine Serie
// richtiger Antworten bringt Bonuspunkte; sie endet bei einem Fehler, sonst bei nichts – es gibt hier keine Uhr.
import '../lernseiten.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Engine } from '../../game/engine';
import type { Question } from '../../game/quiz';
import { captionOf, dueMistakes, mistakeKey, mistakes, noteOpen, openMistakes, questionOfMistake, removeMistakes, restoreMistakes, setOrigin, type Mistake } from '../../lernen/fehler';
import type { QuestionMeta, QuizSession } from '../../lernen/quelle';
import { createSession, practiceSession, topicLabel } from '../../lernen/runde';
import { answer, bonusPercent, celebrated, milestoneSize, newRun, type Points, type Run } from '../../lernen/serie';
import { levelOf } from '../../lernen/stand';
import type { Place } from '../../lernen/wissen';
import { getState, noteStreak, recordAnswer, settleLearning, startAnswers, useStore } from '../../vocab/store';
import type { AnswerRecord } from '../../vocab/types';
import type { SelfCheck } from '../../pruefung/aufgaben';
import { ArtGate } from '../bilder';
import { isCalm } from '../bewegung';
import { IconAgain, IconBulb, IconCheck, IconX } from '../icons';
import { Screen, num, plural, toast } from '../kit';
import { Explain, useExplainer } from '../parts/Erklaerung';
import { Sparks } from '../parts/Funken';
import { Compare, SelfButtons } from '../parts/Selbst';
import { StreakBar, StreakGates } from '../parts/Serie';
import { fixRoute, useContent } from '../parts/Start';
import { backTo, go } from '../router';
import { practise, practised } from '../lernseiten';

const ROUND = 10;

/** Eine Karte im Stapel: Frage mit Auswahl oder – wo es keine Auswahl gibt – Aufdecken und selbst einschätzen */
type Card = { kind: 'wahl'; q: Question } | { kind: 'offen'; m: Mistake };
interface Seen {
  card: Card;
  rec: AnswerRecord;
  points: Points | null;
}

export default function Quiz({ from, engine }: { from?: 'mistakes'; engine: Engine | null }) {
  const [round, setRound] = useState(0);
  return <Round key={`${from ?? ''}${round}`} own={from === 'mistakes'} engine={engine} onAgain={() => setRound(round + 1)} />;
}

function Round({ own, engine, onAgain }: { own: boolean; engine: Engine | null; onAgain: () => void }) {
  const content = useContent();
  const { streak: show, streakSound, sound } = useStore((s) => s.profile.settings);
  const best = useStore((s) => s.profile.bestStreak);
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState<Run>(newRun);
  const [seen, setSeen] = useState<Seen[]>([]);
  const [now, setNow] = useState<{ pick: number; points: Points | null; lost: number; milestone: number | null } | null>(null);
  const [end, setEnd] = useState<{ record: boolean; level: number | null; coins: number } | null>(null);
  const start = useRef({ level: levelOf(getState().profile.xp), best });
  const session = useRef<QuizSession | null>(null);
  const open = useRef<Mistake[]>([]);
  const total = useRef(ROUND);
  const top = useRef<HTMLDivElement>(null);
  const booked = useRef(false);

  // Runde zusammenstellen
  useEffect(() => {
    let gone = false;
    setOrigin('quiz');
    (async () => {
      if (own) {
        const items = mistakes.get().items;
        const keys = practised();
        const picked = keys ? items.filter((m) => keys.includes(m.key)) : dueMistakes(items, Date.now()).length ? dueMistakes(items, Date.now()) : openMistakes(items);
        const list = picked.slice(0, ROUND);
        const qs: Question[] = [];
        for (const m of list) {
          const words = getState().lists.find((l) => l.id === m.listId);
          const q = questionOfMistake(m, qs.length, words);
          if (q) qs.push(q);
          else open.current.push({ ...m, caption: captionOf(m, words) });
        }
        session.current = practiceSession(qs);
        total.current = list.length;
      } else if (content.ready) session.current = await createSession(content, getState().profile.choice.level);
      if (!gone) setCard(draw());
    })().catch((err) => {
      console.error(err);
      if (!gone) setFailed(true);
    });
    return () => {
      gone = true;
      setOrigin('lauf');
      // Verlassen ohne Abschluss: Was beantwortet ist, zählt trotzdem
      if (!booked.current) settleLearning(start.current.level);
    };
  }, []);

  function draw(): Card | null {
    const q = session.current?.next();
    if (q) return { kind: 'wahl', q };
    const m = open.current.shift();
    return m ? { kind: 'offen', m } : null;
  }

  const place: Place = card?.kind === 'wahl' ? placeOf(card.q.meta as QuestionMeta) : card?.kind === 'offen' ? { subject: card.m.subject, topic: card.m.topic, listId: card.m.listId } : { subject: content.subject, topic: '' };
  const explainer = useExplainer([place]);

  const settle = (c: Card, pick: number, rec: AnswerRecord) => {
    const level = rec.level;
    const a = answer(run, rec.correct, level);
    setRun(a.run);
    setNow({ pick, points: a.points, lost: a.lost, milestone: a.milestone && celebrated(a.milestone, show) ? a.milestone : null });
    setSeen([...seen, { card: c, rec, points: a.points }]);
    if (rec.correct) noteStreak(a.run.streak);
    if (engine && sound && streakSound) {
      engine.sfx.stayAwake(3);
      if (!rec.correct) engine.sfx.wrong();
      else if (a.milestone && celebrated(a.milestone, show)) engine.sfx.combo(milestoneSize(a.milestone));
      else engine.sfx.correct(a.run.streak);
    }
  };
  const choose = (i: number) => {
    if (!card || card.kind !== 'wahl' || now) return;
    const ok = i === card.q.correctIndex;
    session.current!.answered(card.q, i, ok);
    const rec = session.current!.records[session.current!.records.length - 1];
    settle(card, i, rec);
  };
  const judge = (m: Mistake, text: string, self: SelfCheck) => {
    const ok = self === 'sicher';
    const rec: AnswerRecord = { listId: m.listId, entryId: m.entryId, prompt: m.prompt, correctAnswer: m.answer, chosen: ok ? m.answer : text, correct: ok, asked: m.asked, at: Date.now(), subject: m.subject, topic: m.topic, ...(m.level ? { level: m.level } : {}), ...(m.explain ? { explain: m.explain } : {}), ...(m.where ? { where: m.where } : {}) };
    if (m.open) noteOpen({ id: m.entryId, subject: m.subject, topic: m.topic, prompt: m.prompt, model: m.answer, terms: m.open, level: m.level ?? 2, ...(m.where ? { where: m.where } : {}) }, text, ok, 'quiz');
    else recordAnswer(rec);
    settle({ kind: 'offen', m }, 0, rec);
  };

  const finish = () => {
    booked.current = true;
    const before = start.current.level;
    const got = settleLearning(before);
    got.unlocked.slice(0, 1).forEach((a) => toast(`Erfolg freigeschaltet: ${a.name}`));
    setEnd({ record: run.best > start.current.best, level: got.level > before ? got.level : null, coins: got.coins });
    top.current?.closest('.screen')?.scrollTo({ top: 0 });
  };
  const next = () => {
    // Eigene Fehler: bis der Stapel leer ist. Sonst sind es zehn Fragen, dazu kommt höchstens noch die zweite Chance.
    const c = !own && seen.length >= ROUND ? null : draw();
    if (!c) return finish();
    setNow(null);
    setCard(c);
    top.current?.closest('.screen')?.scrollTo({ top: 0 });
  };
  const leave = () => (own ? backTo({ name: 'mistakes' }, { name: 'exams' }) : backTo({ name: 'exams' }, { name: 'home' }, { name: 'learn' }, { name: 'learn', subject: content.subject }));

  // Tasten 1 bis 3 wählen, Eingabe geht weiter (der Knopf hat dann den Fokus)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      const i = '123'.indexOf(e.key);
      if (i >= 0 && e.key) choose(i);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (end) return <Summary run={run} seen={seen} end={end} own={own} onAgain={onAgain} onLeave={leave} />;

  if (failed || card === null || (!own && !content.ready)) {
    const fix = fixRoute(content);
    return (
      <Screen title={own ? 'Fehler üben' : 'Quiz'} back={leave} class="tone-quiz">
        <div class="empty">
          <ArtGate />
          {own ? (
            <>
              <h3>Nichts zu üben</h3>
              <p>In deiner Fehlerliste steht gerade keine offene Aufgabe.</p>
              <button class="btn btn-primary" onClick={() => go({ name: 'quiz' }, true)}>
                Neues Quiz starten
              </button>
            </>
          ) : failed ? (
            <>
              <h3>Die Fragen fehlen noch</h3>
              <p>Sie konnten nicht geladen werden. Mit Internetverbindung klappt es, danach geht es auch ohne.</p>
              <button class="btn btn-primary" onClick={onAgain}>
                Noch einmal versuchen
              </button>
            </>
          ) : (
            <>
              <h3>Hier fehlt noch Stoff</h3>
              <p>{content.missing}. Danach kann das Quiz beginnen.</p>
              <button class="btn btn-primary" onClick={() => go(fix.route)}>
                {fix.label}
              </button>
            </>
          )}
        </div>
      </Screen>
    );
  }

  const count = Math.max(total.current, seen.length + (now ? 0 : 1));
  const at = seen.length - (now ? 1 : 0);
  return (
    <div class="screen desk quiz tone-quiz">
      <div class="desk-top" ref={top}>
        <button class="icon-btn" onClick={() => (seen.length ? finish() : leave())} aria-label={seen.length ? 'Quiz beenden' : 'Zurück'}>
          <IconX />
        </button>
        <span class="desk-count">
          <b>{own ? 'Fehler üben' : 'Quiz'}</b> {at + 1} von {count}
        </span>
        <span class="quiz-points tabular" aria-label={`${run.base + run.bonus} Punkte`}>
          {num(run.base + run.bonus)}
          <small> P.</small>
        </span>
      </div>
      <div class="desk-lane" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <i key={i} class={`${seen[i] ? (seen[i].rec.correct ? 'good' : 'bad') : ''}${i === at ? ' here' : ''}`} />
        ))}
      </div>
      <div class="desk-body one">
        <StreakBar streak={run.streak} best={Math.max(best, run.best)} />
        {!card ? (
          <span class="skeleton" style="height:320px" role="status" aria-label="Wird geladen" />
        ) : card.kind === 'wahl' ? (
          <Choice key={seen.length - (now ? 1 : 0)} q={card.q} pick={now?.pick ?? null} onPick={choose} />
        ) : (
          <Reveal key={card.m.key} m={card.m} done={!!now} onJudge={(text, self) => judge(card.m, text, self)} />
        )}
        {now && card && (
          <Feedback
            now={now}
            streak={run.streak}
            rec={seen[seen.length - 1].rec}
            best={Math.max(best, run.best)}
            explain={card.kind === 'wahl' || !card.m.open ? <Explain run={explainer} place={place} asked={{ ...seen[seen.length - 1].rec }} chosen={card.kind === 'wahl'} /> : null}
          />
        )}
      </div>
      {now && (
        <div class="desk-bar one">
          <button class="btn btn-primary btn-lg" ref={(b) => b?.focus({ preventScroll: true })} onClick={next}>
            {!own && seen.length >= ROUND ? 'Zum Ergebnis' : 'Weiter'}
          </button>
        </div>
      )}
    </div>
  );
}

const placeOf = (m: QuestionMeta): Place => ({ subject: m.subject, topic: m.topic, listId: m.listId });

function Choice({ q, pick, onPick }: { q: Question; pick: number | null; onPick: (i: number) => void }) {
  const meta = q.meta as QuestionMeta;
  const texts = meta.full ?? q.answers;
  return (
    <article class="desk-item">
      {q.again && <p class="desk-kind"><span class="badge">Zweite Chance</span></p>}
      {q.caption && <p class="desk-caption">{q.caption}</p>}
      <h1 id="frage" lang={q.promptLang}>
        {q.prompt}
      </h1>
      <div class="options" role="group" aria-labelledby="frage">
        {texts.map((t, i) => {
          const state = pick === null ? '' : i === q.correctIndex ? ' good' : i === pick ? ' bad' : ' rest';
          return (
            <button key={i} class={`option${state}`} disabled={pick !== null} onClick={() => onPick(i)} lang={q.lang}>
              <span class="option-gate">{state === ' good' ? <IconCheck /> : state === ' bad' ? <IconX /> : i + 1}</span>
              <span>{t}</span>
            </button>
          );
        })}
      </div>
    </article>
  );
}

/** Frage ohne Auswahl: überlegen, aufdecken, selbst einschätzen */
function Reveal({ m, done, onJudge }: { m: Mistake; done: boolean; onJudge: (text: string, self: SelfCheck) => void }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  return (
    <article class="desk-item">
      <p class="desk-kind">
        <span class="badge">{m.open ? 'Offene Frage' : 'Aus dem Kopf'}</span>
      </p>
      {m.caption && <p class="desk-caption">{m.caption}</p>}
      <h1 id="frage">{m.prompt}</h1>
      {!shown ? (
        <>
          <textarea class="field desk-field" aria-labelledby="frage" placeholder="Schreib auf, was du weißt. Das hilft beim Vergleichen." value={text} onInput={(e) => setText(e.currentTarget.value)} />
          <button class="btn btn-primary btn-block section-gap" onClick={() => setShown(true)}>
            {text.trim() ? 'Vergleichen' : 'Lösung zeigen'}
          </button>
        </>
      ) : (
        <>
          <Compare text={text} model={m.answer} terms={m.open ?? []} />
          {!done && <SelfButtons onPick={(s) => onJudge(text, s)} />}
        </>
      )}
    </article>
  );
}

function Feedback(p: { now: { points: Points | null; lost: number; milestone: number | null }; streak: number; best: number; rec: AnswerRecord; explain: preact.ComponentChildren }) {
  const { now, rec, streak } = p;
  const [more, setMore] = useState(!rec.correct);
  const [out, setOut] = useState<Mistake[] | null>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'auto' : 'smooth' });
  }, []);
  return (
    <section class={`feedback ${rec.correct ? 'good' : 'bad'}`} ref={box} role="status">
      {now.milestone && (
        <p class="milestone" key={now.milestone}>
          <Sparks streak={now.milestone} />
          <span class="milestone-gate">{now.milestone}</span>
          <span>
            <b>{now.milestone} in Folge</b>
            <small>Ab jetzt gibt es {bonusPercent(streak)} % Bonus auf jede richtige Antwort.</small>
          </span>
        </p>
      )}
      <div class="feedback-head">
        <h2>{rec.correct ? (rec.fixed ? 'Richtig, diesmal sitzt es' : 'Richtig') : 'Noch nicht'}</h2>
        {now.points && (
          <p class="feedback-points tabular">
            +{num(now.points.total)}
            {now.points.bonus > 0 && (
              <small>
                {num(now.points.base)} und {num(now.points.bonus)} Serienbonus
              </small>
            )}
          </p>
        )}
      </div>
      {!rec.correct && (
        <p class="feedback-right">
          Richtig ist <b>{rec.correctAnswer}</b>.
        </p>
      )}
      {more
        ? p.explain
        : p.explain && (
            <button class="explain-toggle" onClick={() => setMore(true)}>
              <IconBulb />
              Warum?
            </button>
          )}
      {!rec.correct && (
        <p class="feedback-foot">
          {now.lost >= 3 ? `Die Serie von ${now.lost} ist zu Ende, eine neue beginnt sofort. Deine beste bleibt ${p.best}. ` : ''}
          {out ? 'Nicht in der Fehlerliste.' : 'Steht jetzt in deiner Fehlerliste.'}{' '}
          <button
            onClick={() => {
              if (out) {
                restoreMistakes(out);
                setOut(null);
              } else setOut(removeMistakes([mistakeKey(rec)]));
            }}
          >
            {out ? 'Doch aufnehmen' : 'Nicht aufnehmen'}
          </button>
        </p>
      )}
    </section>
  );
}

function Summary({ run, seen, end, own, onAgain, onLeave }: { run: Run; seen: Seen[]; end: { record: boolean; level: number | null; coins: number }; own: boolean; onAgain: () => void; onLeave: () => void }) {
  const wrong = useMemo(() => [...new Map(seen.filter((s) => !s.rec.correct).map((s) => [mistakeKey(s.rec), s])).values()], []);
  const places = wrong.map((s): Place => ({ subject: s.rec.subject ?? 'vokabeln', topic: s.rec.topic ?? '', listId: s.rec.listId }));
  const explainer = useExplainer(places);
  const n = run.correct + run.wrong;
  const left = own ? dueMistakes(mistakes.get().items, Date.now()).length : 0;
  useEffect(() => startAnswers(), []);
  return (
    <Screen title="Ergebnis" large={false} back={onLeave} class="tone-quiz">
      <header class="report-head">
        <div class="report-gate">
          <small>richtig</small>
          <b>{run.correct}</b>
        </div>
        <div class="report-main">
          <h1>{run.wrong === 0 && n > 0 ? 'Alles richtig' : run.correct >= n * 0.7 ? 'Das meiste sitzt' : 'Gut geübt'}</h1>
          <p class="report-points">
            <b>
              {run.correct} von {plural(n, 'Antwort', 'Antworten')} richtig
            </b>
          </p>
          {end.level && (
            <p class="report-sub">
              Level {end.level} erreicht{end.coins ? `, dazu ${num(end.coins)} Münzen` : ''}
            </p>
          )}
        </div>
      </header>

      <dl class="panel sums">
        <div>
          <dt>Punkte für Antworten</dt>
          <dd>{num(run.base)}</dd>
        </div>
        <div>
          <dt>Bonus für Serien</dt>
          <dd>{num(run.bonus)}</dd>
        </div>
        <div class="total">
          <dt>Zusammen</dt>
          <dd>{num(run.base + run.bonus)}</dd>
        </div>
      </dl>
      <div class="panel best-streak">
        <span>
          <b>{run.best}</b> in Folge
          <small>{end.record ? 'Deine neue beste Serie' : `Beste bisher: ${getState().profile.bestStreak}`}</small>
        </span>
        <StreakGates best={run.best} />
      </div>

      <div class="report-actions">
        <button
          class="btn btn-primary btn-block"
          onClick={() => {
            if (own) practise(null);
            if (own && !left && !openMistakes(mistakes.get().items).length) go({ name: 'quiz' }, true);
            else onAgain();
          }}
        >
          {own ? (left ? `Weiter üben, noch ${left} dran` : 'Noch eine Runde') : 'Noch zehn Fragen'}
        </button>
        {!own && wrong.length > 0 && (
          <button
            class="btn btn-secondary btn-block"
            onClick={() => {
              practise(wrong.map((s) => mistakeKey(s.rec)));
              go({ name: 'quiz', from: 'mistakes' }, true);
            }}
          >
            <IconAgain />
            {wrong.length === 1 ? 'Den Fehler gleich üben' : `Die ${wrong.length} Fehler gleich üben`}
          </button>
        )}
        <button class="btn btn-plain btn-block" onClick={onLeave}>
          Fertig
        </button>
      </div>

      {wrong.length > 0 && (
        <>
          <h2 class="section-title">Zum Nachlesen</h2>
          <ol class="answers">
            {wrong.map((s, i) => (
              <Missed key={i} rec={s.rec} open={s.card.kind === 'offen' && !!s.card.m.open}>
                {!(s.card.kind === 'offen' && s.card.m.open) && <Explain run={explainer} place={places[i]} asked={s.rec} chosen={s.card.kind === 'wahl'} />}
              </Missed>
            ))}
          </ol>
        </>
      )}
    </Screen>
  );
}

function Missed({ rec, open: long, children }: { rec: AnswerRecord; open: boolean; children: preact.ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return (
    <li class="answer bad">
      <button class="answer-head" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}>
        <span class="num-gate">
          <IconX />
        </span>
        <span class="row-main">
          <b>{rec.prompt}</b>
          <small>{topicLabel(rec.topic ?? '')}</small>
        </span>
      </button>
      {open && (
        <div class="answer-body">
          <dl class="part">
            {rec.chosen && !long && (
              <div class="said">
                <dt>Deine Antwort</dt>
                <dd>{rec.chosen}</dd>
              </div>
            )}
            <div class="right">
              <dt>{long ? 'Musterantwort' : 'Richtig'}</dt>
              <dd>{rec.correctAnswer}</dd>
            </div>
          </dl>
          {children}
        </div>
      )}
    </li>
  );
}
