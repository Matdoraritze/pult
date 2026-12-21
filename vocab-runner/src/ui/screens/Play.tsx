// Spielbildschirm: HUD, Fragekarte über dem Spiel, Lernmoment, Pause und Rundenende.
// Die eigentlichen Antworttore stehen in der 3D-Welt (engine/gates) – hier ist nur die Anzeige oben.
import { useEffect, useRef, useState } from 'preact/hooks';
import { LIVES } from '../../game/config';
import type { Engine, HudState, RunResult } from '../../game/engine';
import type { GateSlot } from '../../game/quiz';
import { activeList, finishRun, getState, useStore } from '../../vocab/store';
import type { RunSummary } from '../../vocab/types';
import { IconArrow, IconCheck, IconPause, IconX } from '../icons';
import { Sheet, num } from '../kit';
import { canPlay, createQuizProvider, type QuestionMeta, type QuizSession } from '../quiz-provider';
import { back, go } from '../router';
import type { EngineState } from './Home';

interface QView {
  id: number;
  caption: string;
  prompt: string;
  labels: string[];
  full: string[];
  correctIndex: number;
  legend: boolean;
  result: null | 'good' | 'bad';
  chosen: number;
  out: boolean;
}

const LANE_NAMES = ['Links', 'Mitte', 'Rechts'];
const EMPTY_HUD: HudState = { score: 0, coins: 0, multiplier: 1, streak: 0, lives: LIVES, distance: 0 };

export function Play(props: { engine: Engine | null; engineState: EngineState }) {
  const { engine, engineState } = props;
  const gamesPlayed = useStore((s) => s.profile.gamesPlayed);
  const [hud, setHud] = useState<HudState>(EMPTY_HUD);
  const [q, setQ] = useState<QView | null>(null);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [hint, setHint] = useState<null | 'in' | 'out'>(null);
  const [vignette, setVignette] = useState<{ kind: 'good' | 'bad'; on: boolean }>({ kind: 'good', on: false });
  const [floats, setFloats] = useState<{ id: number; text: string }[]>([]);
  const [life, setLife] = useState<{ id: number; text: string } | null>(null);
  const [multKey, setMultKey] = useState(0);

  const run = useRef<{ quiz: QuizSession; listId: string; finished: boolean } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const qTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const lastMult = useRef(1);
  const floatId = useRef(0);

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
    return t;
  };
  const clearTimers = () => {
    for (const t of timers.current) clearTimeout(t);
    timers.current.clear();
    if (qTimer.current) clearTimeout(qTimer.current);
    qTimer.current = null;
  };

  /** Lauf speichern (Highscore, Münzen …). Mehrfachaufrufe werden ignoriert. */
  const save = (r: RunResult): RunSummary | null => {
    const cur = run.current;
    if (!cur || cur.finished) return null;
    cur.finished = true;
    return finishRun({
      score: r.score,
      coins: r.coins,
      distance: r.distance,
      correct: r.correct,
      wrong: r.wrong,
      bestStreak: r.bestStreak,
      durationSec: r.durationSec,
      answers: cur.quiz.records,
      listId: cur.listId,
      endedAt: Date.now(),
    });
  };

  const showQuestion = (g: GateSlot) => {
    const qs = g.question!;
    const meta = qs.meta as QuestionMeta;
    if (qTimer.current) clearTimeout(qTimer.current);
    qTimer.current = null;
    setQ({
      id: g.id,
      caption: qs.caption,
      prompt: qs.prompt,
      labels: qs.answers,
      full: meta?.full ?? qs.answers,
      correctIndex: qs.correctIndex,
      legend: true,
      result: null,
      chosen: -1,
      out: false,
    });
  };

  const showAnswer = (g: GateSlot, info: { streak: number; multiplier: number }) => {
    setQ((cur) => (cur && cur.id === g.id ? { ...cur, result: g.correct ? 'good' : 'bad', chosen: g.chosen, legend: false } : cur));
    setVignette({ kind: g.correct ? 'good' : 'bad', on: true });
    later(() => setVignette((v) => ({ ...v, on: false })), g.correct ? 520 : 1300);
    if (g.correct) {
      const id = ++floatId.current;
      setFloats((f) => [...f, { id, text: `+${num(150 * info.multiplier)}` }]);
      later(() => setFloats((f) => f.filter((x) => x.id !== id)), 1150);
    }
    if (info.multiplier > lastMult.current) setMultKey((k) => k + 1);
    lastMult.current = info.multiplier;
    // Ergebnis stehen lassen, dann ausblenden (falsch: länger – kurzer Lernmoment)
    if (qTimer.current) clearTimeout(qTimer.current);
    qTimer.current = setTimeout(
      () => {
        setQ((cur) => (cur && cur.id === g.id ? { ...cur, out: true } : cur));
        qTimer.current = setTimeout(() => setQ((cur) => (cur && cur.id === g.id ? null : cur)), 320);
      },
      g.correct ? 1500 : 3300,
    );
  };

  const start = () => {
    if (!engine) return;
    const list = activeList();
    if (!list || !canPlay(list)) {
      go({ name: 'home' }, true);
      return;
    }
    // aktuelle Einstellungen direkt aus dem Speicher (nicht aus einem älteren Render)
    const settings = getState().profile.settings;
    clearTimers();
    setHud(EMPTY_HUD);
    setQ(null);
    setPaused(false);
    setSummary(null);
    setFloats([]);
    setLife(null);
    lastMult.current = 1;
    const quiz = createQuizProvider(list.id, settings.direction);
    run.current = { quiz, listId: list.id, finished: false };
    if (gamesPlayed < 3) {
      setHint('in');
      later(() => setHint((h) => (h === 'in' ? 'out' : h)), 7000);
      later(() => setHint((h) => (h === 'out' ? null : h)), 7500);
    } else setHint(null);

    engine.cb = {
      onHud: (h) => setHud(h),
      onQuestion: showQuestion,
      onBoardsReadable: (g) => setQ((cur) => (cur && cur.id === g.id && !cur.result ? { ...cur, legend: false } : cur)),
      onAnswer: showAnswer,
      onCrash: (left) => {
        if (left <= 0) return;
        const id = Date.now();
        setLife({ id, text: left === 1 ? 'Letztes Leben' : `Noch ${left} Leben` });
        later(() => setLife((l) => (l?.id === id ? null : l)), 1700);
      },
      onOver: (r) => {
        const s = save(r);
        // kurz die Szene wirken lassen, dann die Auswertung
        later(() => mounted.current && s && setSummary(s), 900);
      },
      onPauseChange: (p) => setPaused(p),
      onFirstAction: () => {
        setHint((h) => (h === 'in' ? 'out' : h));
        later(() => setHint((h) => (h === 'out' ? null : h)), 450);
      },
    };
    engine.startRun({
      tempo: settings.tempo,
      interval: settings.questionInterval,
      quiz,
      sound: settings.sound,
      haptics: settings.haptics,
    });
  };

  useEffect(() => {
    mounted.current = true;
    if (!engine || engineState !== 'ready') return;
    start();
    return () => {
      mounted.current = false;
      clearTimers();
      // Verlassen über „Zurück“ mitten im Lauf: Fortschritt trotzdem sichern
      if (run.current && !run.current.finished) save(engine.quit());
      run.current = null;
      engine.cb = {};
      engine.startAttract();
    };
  }, [engine, engineState]);

  useEffect(() => {
    if (engineState === 'failed') go({ name: 'home' }, true);
  }, [engineState]);

  const resume = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engine?.resume();
  };
  const restart = () => {
    if (!engine) return;
    if (run.current && !run.current.finished) save(engine.quit());
    start();
  };
  const quitRun = () => {
    if (!engine) return;
    const s = save(engine.quit());
    setPaused(false);
    if (s) setSummary(s);
    else back({ name: 'home' });
  };
  const done = () => back({ name: 'home' });

  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  return (
    <div class="play" aria-label="Spiel">
      <div class="hud">
        <div class="hud-top">
          <div class="hud-score">
            <span class="hud-pill hud-points" aria-label={`Punkte: ${hud.score}`}>
              {num(hud.score)}
            </span>
            {hud.multiplier > 1 && (
              <span class="hud-pill hud-mult bump" key={multKey} aria-label={`Multiplikator ${hud.multiplier}`}>
                ×{hud.multiplier}
              </span>
            )}
          </div>
          <div class="hud-right">
            <span class="hud-pill" aria-label={`Münzen: ${hud.coins}`}>
              <i class="coin" />
              {num(hud.coins)}
            </span>
            <span class="hud-pill hud-lives" aria-label={`Leben: ${hud.lives}`}>
              {Array.from({ length: LIVES }, (_, i) => (
                <i key={i} class={i < hud.lives ? '' : 'lost'} />
              ))}
            </span>
            <button class="hud-pill hud-pause" onClick={() => engine?.pause()} aria-label="Pause">
              <IconPause />
            </button>
          </div>
        </div>

        {q && <QuestionCard q={q} />}
      </div>

      <div class={`vignette ${vignette.kind}${vignette.on ? ' on' : ''}`} />
      {floats.map((f) => (
        <div class="float-score" key={f.id}>
          {f.text}
        </div>
      ))}
      {life && (
        <div class="toast-life" key={life.id}>
          {life.text}
        </div>
      )}
      {hint && (
        <div class={`hint${hint === 'out' ? ' out' : ''}`} aria-hidden="true">
          <div>
            <span class="hint-icons">
              <IconArrow to="left" />
              <IconArrow to="right" />
            </span>
            Spurwechsel
          </div>
          <div>
            <IconArrow to="up" />
            Springen
          </div>
          <div>
            <IconArrow to="down" />
            Rutschen
          </div>
          <p class="hint-caption">{touch ? 'Wischen in alle Richtungen' : 'Pfeiltasten oder W A S D · Pause mit Esc'}</p>
        </div>
      )}

      <Sheet open={paused && !summary} onClose={resume} title="Pause">
        <p class="sheet-text">
          {num(hud.score)} Punkte · {num(hud.coins)} Münzen
        </p>
        <div class="stack">
          <button class="btn btn-primary btn-block btn-lg" data-autofocus onClick={resume}>
            Weiter
          </button>
          <button class="btn btn-secondary btn-block" onClick={restart}>
            Neu starten
          </button>
          <button class="btn btn-plain btn-block" onClick={quitRun}>
            Runde beenden
          </button>
        </div>
      </Sheet>

      <Sheet open={!!summary} dismissible={false} class="summary-sheet">
        {summary && <Summary s={summary} onAgain={restart} onDone={done} />}
      </Sheet>
    </div>
  );
}

function QuestionCard({ q }: { q: QView }) {
  const cls = `qcard${q.result ? ` ${q.result}` : ''}${q.out ? ' out' : ''}`;
  const question = !q.caption.trim().endsWith('?');
  if (q.result) {
    const good = q.result === 'good';
    const correct = q.full[q.correctIndex];
    return (
      <div class={cls} role="status" aria-live="polite">
        <div class="q-result">
          {good ? <IconCheck /> : <IconX />}
          {good ? 'Richtig' : 'Nicht ganz'}
        </div>
        <div class="q-answer">
          <span>{q.prompt}</span>
          <span class="eq">=</span>
          <span>{correct}</span>
        </div>
        {!good && q.chosen >= 0 && (
          <div class="q-chosen">
            Gewählt: <s>{q.full[q.chosen]}</s>
          </div>
        )}
      </div>
    );
  }
  return (
    <div class={cls} role="status" aria-live="polite">
      <div class="q-caption">{q.caption}</div>
      <div class="q-prompt">
        {q.prompt}
        {question && <span class="q-mark">?</span>}
      </div>
      <div class={`q-legend${q.legend ? '' : ' faded'}`} aria-label="Antworten">
        {q.labels.map((a, i) => (
          <div key={i}>
            <small>{LANE_NAMES[i]}</small>
            <span>{a}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Summary({ s, onAgain, onDone }: { s: RunSummary; onAgain: () => void; onDone: () => void }) {
  const mins = Math.floor(s.durationSec / 60);
  const secs = String(s.durationSec % 60).padStart(2, '0');
  return (
    <div class="summary">
      <div class="summary-head">
        {s.newHighscore ? <span class="badge">Neuer Rekord</span> : <span class="summary-eyebrow">Runde beendet</span>}
        <div class="summary-score">{num(s.score)}</div>
        <div class="muted">
          Punkte · {num(s.distance)} m · {mins}:{secs} min
        </div>
      </div>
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
      </div>
      {s.answers.length > 0 ? (
        <>
          <h3 class="section-title">Diese Runde</h3>
          <ul class="answer-list">
            {s.answers.map((a, i) => (
              <li key={i}>
                {a.correct ? <IconCheck class="mark ok" /> : <IconX class="mark no" />}
                <span class="pair">
                  <span>
                    {a.prompt} <span class="muted">=</span> {a.correctAnswer}
                  </span>
                  {!a.correct && <small>Gewählt: {a.chosen}</small>}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p class="sheet-text center">Lauf beim nächsten Mal bis zum ersten Tor – dort wartet die erste Vokabel.</p>
      )}
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={onDone}>
          Fertig
        </button>
        <button class="btn btn-primary" data-autofocus onClick={onAgain}>
          Nochmal
        </button>
      </div>
    </div>
  );
}
