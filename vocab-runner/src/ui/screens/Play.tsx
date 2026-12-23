// Spielbildschirm: HUD, Fragekarte über dem Spiel, Lernmoment, Pause und Rundenende.
// Die eigentlichen Antworttore stehen in der 3D-Welt (engine/gates) – hier ist nur die Anzeige oben.
import type { JSX, SVGAttributes } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CHARACTERS } from '../../game/characters';
import { LIVES, streakMoment, type ComboBonus, type PowerKind, type StreakMoment } from '../../game/config';
import type { Engine, HudState, RunResult } from '../../game/engine';
import type { GateSlot } from '../../game/quiz';
import { cardText, type Measure } from '../../game/view/board-text';
import { softHyphens } from '../../game/view/silben';
import { achievementById, type AchievementDef } from '../../vocab/achievements';
import { activeList, finishRun, getState, grantAchievements, updateSettings, useStore } from '../../vocab/store';
import type { RunSummary } from '../../vocab/types';
import { IconArrow, IconBoost, IconCheck, IconDouble, IconFlame, IconInfo, IconMagnet, IconMusic, IconPause, IconShieldFill, IconSound, IconSoundOff, IconX } from '../icons';
import { Sheet, num } from '../kit';
import { Badge } from '../parts/Badge';
import { canPlay, createQuizProvider, type QuestionMeta, type QuizSession } from '../quiz-provider';
import { back, go } from '../router';
import type { EngineState } from './Home';

interface QView {
  id: number;
  caption: string;
  prompt: string;
  promptLang?: string;
  labels: string[];
  lang?: string;
  full: string[];
  correctIndex: number;
  legend: boolean;
  result: null | 'good' | 'bad';
  chosen: number;
  out: boolean;
}

const LANE_NAMES = ['Links', 'Mitte', 'Rechts'];
/** So lange stehen Ergebnis und Bonus einer großen Serie (etwas länger als die Zeitlupe). */
const MOMENT_MS = 2700;
const EMPTY_HUD: HudState = { score: 0, coins: 0, multiplier: 1, streak: 0, lives: LIVES, distance: 0, powers: [], comboPrev: 0, comboNext: 3, lane: 1, hold: null, timeLeft: null, answered: 0, boss: null, keys: 0, chests: 0 };

/** Beschreibungen bewusst kurz: Sie müssen auf dem Handy neben die Combo-Anzeige passen. */
const POWER_META: Record<PowerKind, { name: string; desc: string; color: string; Icon: (p: SVGAttributes<SVGSVGElement>) => JSX.Element }> = {
  magnet: { name: 'Magnet', desc: 'holt Münzen', color: '#ff453a', Icon: IconMagnet },
  shield: { name: 'Schild', desc: 'schützt einmal', color: '#0a84ff', Icon: IconShieldFill },
  double: { name: 'Münzen ×2', desc: 'zählen doppelt', color: '#ffb800', Icon: IconDouble },
  boost: { name: 'Turbo', desc: 'Punkte ×2', color: '#bf5af2', Icon: IconBoost },
};

/** Combo-Stufe für Farbe und Effekt der Anzeige: 0 unter 3, 1 ab 3, 2 ab 5, 3 ab 10, 4 (goldene Serie) ab 30 in Folge. */
const comboLevel = (streak: number) => (streak >= 30 ? 4 : streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0);

/** Große Serien stehen als goldene Zahl in der Welt – in der Anzeige deshalb als Wort. */
const SERIES: Record<number, string> = { 10: 'Zehn', 20: 'Zwanzig', 30: 'Dreißig', 50: 'Fünfzig', 100: 'Hundert' };

interface Banner extends ComboBonus {
  moment: StreakMoment | null;
}

interface Toast<T> {
  id: number;
  data: T;
}

export function Play(props: { engine: Engine | null; engineState: EngineState; graphicsLost: boolean }) {
  const { engine, engineState, graphicsLost } = props;
  const gamesPlayed = useStore((s) => s.profile.gamesPlayed);
  const [hud, setHud] = useState<HudState>(EMPTY_HUD);
  const [q, setQ] = useState<QView | null>(null);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [hint, setHint] = useState<null | 'in' | 'out'>(null);
  const [vignette, setVignette] = useState<{ kind: 'good' | 'bad'; on: boolean }>({ kind: 'good', on: false });
  const [floats, setFloats] = useState<{ id: number; text: string }[]>([]);
  const [life, setLife] = useState<{ id: number; text: string } | null>(null);
  const [fresh, setFresh] = useState<Partial<Record<PowerKind, { id: number; first: boolean }>>>({});
  const [banner, setBanner] = useState<Toast<Banner> | null>(null);
  const [lost, setLost] = useState<Toast<number> | null>(null);
  const [ach, setAch] = useState<Toast<AchievementDef> | null>(null);
  const [runUnlocks, setRunUnlocks] = useState<AchievementDef[]>([]);

  const run = useRef<{ quiz: QuizSession; listId: string; finished: boolean } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const qTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const floatId = useRef(0);
  const achQueue = useRef<AchievementDef[]>([]);
  const lastCheck = useRef(0);
  const achBusy = useRef(false);
  const seenKinds = useRef(new Set<string>());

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

  const nextId = () => ++floatId.current;

  /** Erfolgsmeldungen nacheinander zeigen (am unteren Rand, verdeckt weder Frage noch Strecke vor der Figur). */
  const pumpAch = () => {
    if (achBusy.current || !mounted.current) return;
    const next = achQueue.current.shift();
    if (!next) return;
    achBusy.current = true;
    const id = nextId();
    setAch({ id, data: next });
    engine?.sfx.achievement();
    later(() => setAch((a) => (a?.id === id ? null : a)), 2800);
    later(() => {
      achBusy.current = false;
      pumpAch();
    }, 3100);
  };

  /** Erfolge sofort freischalten, sobald ihre Bedingung erfüllt ist (nicht erst am Rundenende). */
  const checkAchievements = () => {
    if (!engine || !run.current || run.current.finished) return;
    const got = grantAchievements(engine.runProgress());
    if (!got.length) return;
    setRunUnlocks((u) => [...u, ...got]);
    achQueue.current.push(...got);
    pumpAch();
  };

  /** Lauf speichern (Highscore, Münzen …). Mehrfachaufrufe werden ignoriert. */
  const save = (r: RunResult): RunSummary | null => {
    const cur = run.current;
    if (!cur || cur.finished) return null;
    cur.finished = true;
    const summary = finishRun({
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
      powerups: r.powerups,
      powerKinds: r.powerKinds,
      shieldSaves: r.shieldSaves,
      combos: r.combos,
      comboCoins: r.comboCoins,
    });
    const late = (summary.unlocked ?? []).map(achievementById).filter((a): a is AchievementDef => !!a);
    if (late.length) setRunUnlocks((u) => [...u, ...late]);
    return summary;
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
      promptLang: qs.promptLang,
      labels: qs.answers,
      lang: qs.lang,
      full: meta?.full ?? qs.answers,
      correctIndex: qs.correctIndex,
      legend: true,
      result: null,
      chosen: -1,
      out: false,
    });
  };

  const showAnswer = (g: GateSlot, info: { streak: number; multiplier: number; points: number }) => {
    setQ((cur) => (cur && cur.id === g.id ? { ...cur, result: g.correct ? 'good' : 'bad', chosen: g.chosen, legend: false } : cur));
    // Große Serie: Der Moment gehört der Welt – kein grüner Rand und keine Punkte vor der goldenen Zahl
    const big = g.correct && !!streakMoment(info.streak);
    if (!big) {
      setVignette({ kind: g.correct ? 'good' : 'bad', on: true });
      later(() => setVignette((v) => ({ ...v, on: false })), g.correct ? 520 : 1300);
    }
    if (g.correct && !big) {
      const id = nextId();
      setFloats((f) => [...f, { id, text: `+${num(info.points)}` }]);
      later(() => setFloats((f) => f.filter((x) => x.id !== id)), 1150);
    }
    checkAchievements();
    // Ergebnis stehen lassen, dann ausblenden (falsch: länger – kurzer Lernmoment)
    if (qTimer.current) clearTimeout(qTimer.current);
    qTimer.current = setTimeout(
      () => {
        setQ((cur) => (cur && cur.id === g.id ? { ...cur, out: true } : cur));
        qTimer.current = setTimeout(() => setQ((cur) => (cur && cur.id === g.id ? null : cur)), 320);
      },
      big ? MOMENT_MS - 320 : g.correct ? 1500 : 3300,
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
    setFresh({});
    setBanner(null);
    setLost(null);
    setAch(null);
    setRunUnlocks([]);
    achQueue.current = [];
    achBusy.current = false;
    seenKinds.current = new Set(getState().profile.powerKinds);
    lastCheck.current = 0;
    const quiz = createQuizProvider(list.id, settings.direction);
    run.current = { quiz, listId: list.id, finished: false };
    if (gamesPlayed < 3) {
      setHint('in');
      later(() => setHint((h) => (h === 'in' ? 'out' : h)), 7000);
      later(() => setHint((h) => (h === 'out' ? null : h)), 7500);
    } else setHint(null);

    engine.cb = {
      onHud: (h) => {
        setHud(h);
        // Münzen, Strecke, Punkte: etwa jede Sekunde prüfen
        if (h.distance - lastCheck.current >= 15) {
          lastCheck.current = h.distance;
          checkAchievements();
        }
      },
      onQuestion: showQuestion,
      onBoardsReadable: (g) => setQ((cur) => (cur && cur.id === g.id && !cur.result ? { ...cur, legend: false } : cur)),
      onAnswer: showAnswer,
      onCrash: (left) => {
        if (left <= 0) return;
        const id = nextId();
        setLife({ id, text: left === 1 ? 'Letztes Leben' : `Noch ${left} Leben` });
        later(() => setLife((l) => (l?.id === id ? null : l)), 1700);
      },
      onPower: (kind) => {
        const id = nextId();
        // beim allerersten Mal etwas länger und mit kurzer Erklärung
        const first = !seenKinds.current.has(kind);
        seenKinds.current.add(kind);
        setFresh((f) => ({ ...f, [kind]: { id, first } }));
        later(() => setFresh((f) => (f[kind]?.id === id ? { ...f, [kind]: undefined } : f)), first ? 3200 : 1700);
        checkAchievements();
      },
      onPowerEnd: (kind, used) => {
        if (kind === 'shield' && used) {
          const id = nextId();
          setLife({ id, text: 'Der Schild hat dich geschützt' });
          later(() => setLife((l) => (l?.id === id ? null : l)), 1600);
          checkAchievements();
        }
      },
      onCombo: (bonus, moment) => {
        const id = nextId();
        setBanner({ id, data: { ...bonus, moment } });
        // endet mit der Ergebniskarte darüber, sonst würde das Schild beim Verschwinden der Karte hochspringen
        later(() => setBanner((b) => (b?.id === id ? null : b)), moment ? MOMENT_MS : 1800);
        checkAchievements();
      },
      onComboLost: (streak) => {
        const id = nextId();
        setLost({ id, data: streak });
        later(() => setLost((l) => (l?.id === id ? null : l)), 1300);
      },
      onOver: (r) => {
        const s = save(r);
        // kurz die Szene wirken lassen, dann die Auswertung
        later(() => mounted.current && s && setSummary(s), 900);
        // Rekord: Glocken, sobald der Schlussakkord verklungen ist
        if (s?.newHighscore) later(() => engine.sfx.record(), 1900);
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
      haptics: settings.haptics,
      think: settings.think,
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
    if (engineState === 'failed' || engineState === 'broken') go({ name: 'home' }, true);
  }, [engineState]);

  // Große Serie: Die goldene Zahl in der Welt bleibt unter Ergebniskarte und Bonuszeile
  const mid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!engine || !banner?.data.moment) return;
    const box = mid.current?.getBoundingClientRect();
    engine.covered = box && box.left < innerWidth * 0.45 && box.right > innerWidth * 0.55 ? box.bottom + 6 : 0;
  }, [engine, banner]);

  /** Unterkante der Fragekarte: Die Tafeln stehen beim Überlegen darunter, nicht dahinter. */
  const setCard = (bottom: number) => {
    if (engine) engine.cardBottom = bottom;
  };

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
  // Die Steuerungshilfe der ersten Läufe macht Platz, solange dort Power-ups oder eine Erfolgsmeldung stehen
  const showHint = hint && !ach && !hud.powers.length && !hud.hold;
  const on = (kind: PowerKind) => hud.powers.some((p) => p.kind === kind);

  return (
    <div class={`play${ach ? ' has-toast' : ''}${hud.powers.length ? ' has-powers' : ''}${hud.hold ? ' holding' : ''}`} aria-label="Spiel">
      <div class="hud">
        <div class="hud-top">
          <div class="hud-score">
            <span class={`hud-pill hud-points${on('boost') ? ' boosted' : ''}`} aria-label={`Punkte: ${hud.score}`}>
              {num(hud.score)}
              {on('boost') && <b class="times">×2</b>}
            </span>
          </div>
          <div class="hud-right">
            <span class={`hud-pill${on('double') ? ' doubled' : ''}`} aria-label={`Münzen: ${hud.coins}`}>
              <i class="coin" />
              {num(hud.coins)}
              {on('double') && <b class="times">×2</b>}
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

        {/* Karten untereinander am oberen Rand: Dort liegt nur Himmel, die Strecke bleibt frei */}
        <div class="hud-mid" ref={mid}>
          {q && <QuestionCard q={q} lane={hud.lane} onSize={setCard} />}
          {banner?.data.moment && (
            <div class={`moment-line stage-${banner.data.moment.stage}`} key={banner.id} role="status">
              <b>{SERIES[banner.data.streak] ?? banner.data.streak} in Folge</b>
              <span>+{num(banner.data.points)} Punkte</span>
              <span>
                <i class="coin" />+{banner.data.coins}
              </span>
            </div>
          )}
          {banner && !banner.data.moment && (
            <div class={`combo-banner level-${banner.data.level}`} key={banner.id} role="status">
              <span class="cb-title">
                <IconFlame />
                Combo {banner.data.streak}
              </span>
              <span class="cb-sub">
                +{num(banner.data.points)} Punkte · +{banner.data.coins} Münzen
              </span>
            </div>
          )}
          {life && (
            <div class="toast-life" key={life.id} role="status">
              {life.text}
            </div>
          )}
        </div>

        <div class="hud-bottom">
          <div class="hud-powers" aria-label="Aktive Power-ups">
            {hud.powers.map((p) => {
              const meta = POWER_META[p.kind];
              const f = fresh[p.kind];
              return (
                <div
                  key={p.kind}
                  class={`power-chip${f ? ' fresh' : ''}${f?.first ? ' first' : ''}${p.left < 3 ? ' ending' : ''}`}
                  style={`--c:${meta.color};--p:${(p.left / p.total).toFixed(3)}`}
                  aria-label={`${meta.name}: noch ${Math.ceil(p.left)} Sekunden`}
                >
                  <span class="power-ring">
                    <span class="power-core">
                      <meta.Icon />
                    </span>
                  </span>
                  <span class="power-text">
                    <b>{meta.name}</b>
                    <small>{f?.first ? meta.desc : `${Math.ceil(p.left)} s`}</small>
                  </span>
                </div>
              );
            })}
          </div>
          <Combo hud={hud} lost={lost} />
        </div>
      </div>

      {hud.hold && <Think left={hud.hold.left} total={hud.hold.total} touch={touch} teach={gamesPlayed < 6} />}

      <div class={`vignette ${vignette.kind}${vignette.on ? ' on' : ''}`} />
      {floats.map((f) => (
        <div class="float-score" key={f.id}>
          {f.text}
        </div>
      ))}
      {ach && (
        <div class="ach-toast" key={ach.id} role="status">
          <Badge a={ach.data} size={38} />
          <span class="ach-text">
            <small>Erfolg freigeschaltet</small>
            <b>{ach.data.name}</b>
          </span>
          {ach.data.reward > 0 && (
            <span class="ach-reward">
              <i class="coin" />+{ach.data.reward}
            </span>
          )}
        </div>
      )}
      {showHint && (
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

      <Sheet open={paused && !summary} onClose={resume} title="Pause" dismissible={!graphicsLost}>
        <p class="sheet-text">
          {num(hud.score)} Punkte · {num(hud.coins)} Münzen
        </p>
        {graphicsLost && (
          <p class="notice pause-notice" role="status">
            <IconInfo />
            <span>
              <b>3D-Grafik unterbrochen.</b> Dein Gerät hat sie angehalten. Meist ist sie nach wenigen Sekunden wieder da. „Runde beenden“ sichert Punkte und Münzen.
            </span>
          </p>
        )}
        <PauseSound engine={engine} />
        <div class="stack">
          <button class="btn btn-primary btn-block btn-lg" data-autofocus disabled={graphicsLost} onClick={resume}>
            Weiter
          </button>
          <button class="btn btn-secondary btn-block" disabled={graphicsLost} onClick={restart}>
            Neu starten
          </button>
          <button class="btn btn-plain btn-block" onClick={quitRun}>
            Runde beenden
          </button>
        </div>
      </Sheet>

      <Sheet open={!!summary} dismissible={false} class="summary-sheet">
        {summary && <Summary s={summary} unlocks={runUnlocks} onAgain={restart} onDone={done} />}
      </Sheet>
    </div>
  );
}

/** Ton und Musik mitten im Spiel umschalten, ohne den Lauf zu verlassen. */
function PauseSound({ engine }: { engine: Engine | null }) {
  const { sound, music, volume } = useStore((s) => s.profile.settings);
  return (
    <div class="toggles" role="group" aria-label="Ton">
      <button
        aria-pressed={sound ? 'true' : 'false'}
        onClick={() => {
          updateSettings({ sound: !sound });
          engine?.sfx.set({ sound: !sound, volume, music });
          if (!sound) engine?.sfx.preview();
        }}
      >
        {sound ? <IconSound /> : <IconSoundOff />}
        {sound ? 'Ton an' : 'Ton aus'}
      </button>
      <button aria-pressed={sound && music ? 'true' : 'false'} disabled={!sound} onClick={() => updateSettings({ music: !music })}>
        <IconMusic />
        {sound && music ? 'Musik an' : 'Musik aus'}
      </button>
    </div>
  );
}

/** Combo-Anzeige unten rechts: Flamme, Anzahl in Folge, Multiplikator und Weg bis zur nächsten Combo-Stufe. */
function Combo({ hud, lost }: { hud: HudState; lost: Toast<number> | null }) {
  const showLost = !!lost && hud.streak === 0;
  if (hud.streak === 0 && !showLost) return null;
  const streak = showLost ? lost!.data : hud.streak;
  const level = showLost ? 0 : comboLevel(streak);
  const pct = showLost ? 0 : ((streak - hud.comboPrev) / Math.max(1, hud.comboNext - hud.comboPrev)) * 100;
  const label = showLost ? 'Combo vorbei' : streak >= 3 ? 'Combo' : 'in Folge';
  return (
    <div class={`hud-combo level-${level}${showLost ? ' lost' : ''}`} key={showLost ? `lost-${lost!.id}` : 'combo'} aria-label={`${streak} richtig in Folge`}>
      <IconFlame class="combo-flame" />
      <span class="combo-count" key={streak}>
        {streak}
      </span>
      <span class="combo-meta">
        <span class="combo-label">
          {label}
          {!showLost && hud.multiplier > 1 && <b>×{hud.multiplier}</b>}
        </span>
        <span class="combo-bar">
          <i style={`width:${pct.toFixed(1)}%`} />
        </span>
        {!showLost && <span class="combo-next">noch {hud.comboNext - streak} bis Combo {hud.comboNext}</span>}
      </span>
    </div>
  );
}

let ruler: CanvasRenderingContext2D | null | undefined;
/** Textbreite in der Schrift der Fragekarte. */
const cardWidth: Measure = (text, size) => {
  if (ruler === undefined) {
    ruler = document.createElement('canvas').getContext('2d');
    if (ruler) ruler.font = `650 100px ${getComputedStyle(document.body).fontFamily}`;
  }
  return ((ruler?.measureText(text).width ?? text.length * 60) * size) / 100;
};

/** Überlegungsphase: ruhiger Countdown am unteren Rand, samt Hinweis, wie es weitergeht. */
function Think({ left, total, touch, teach }: { left: number; total: number; touch: boolean; teach: boolean }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const n = Math.max(1, Math.ceil(left));
  return (
    <div class={`think${left <= 3 ? ' soon' : ''}`}>
      <span class="think-ring" role="timer" aria-label={`Noch ${n} Sekunden`}>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r={r} />
          <circle class="left" cx="18" cy="18" r={r} stroke-dasharray={c.toFixed(1)} stroke-dashoffset={(c * (1 - left / total)).toFixed(2)} />
        </svg>
        <b>{n}</b>
      </span>
      <span class="think-text">
        <b>{touch ? 'Tippen und los' : 'Leertaste oder Klick'}</b>
        {teach && <small>{touch ? 'Wischen wählt das Tor' : 'Pfeiltasten wählen das Tor'}</small>}
      </span>
    </div>
  );
}

/** Ab dieser Länge stehen die Antworten untereinander statt nebeneinander. */
const LONG_ANSWER = 24;

function QuestionCard({ q, lane, onSize }: { q: QView; lane: number; onSize: (bottom: number) => void }) {
  const rows = q.full.some((a) => a.length > LONG_ANSWER);
  const size = q.prompt.length > 84 ? ' tiny' : q.prompt.length > 40 ? ' small' : '';
  const cls = `qcard${q.result ? ` ${q.result}` : ''}${q.out ? ' out' : ''}${rows ? ' rows' : ''}${size}`;
  const question = !q.caption.trim().endsWith('?') && !/[?.!:]$/.test(q.prompt.trim());
  // Gekürzt wird nur auf der Tafel, hier steht jede Antwort ganz
  const answers = useMemo(() => q.full.map((a) => cardText(cardWidth, a, q.lang)), [q.labels]);
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    // Handy im Querformat: Die Karte steht links neben den Tafeln
    onSize(box.left < innerWidth * 0.4 && box.right > innerWidth * 0.6 ? box.bottom : 0);
  }, [q.labels, q.result]);
  const prompt = useMemo(() => {
    const text = softHyphens(q.prompt, q.promptLang);
    // breitestes Stück, das nicht umbrechen kann (in Vielfachen der Schriftgröße), samt Fragezeichen
    const pieces = `${text}${question ? '?' : ''}`.replace(/\u00ad/g, '-').replace(/([-/])(?=\S)/g, '$1 ').split(/\s+/);
    return { text, wide: Math.max(1, ...pieces.map((p) => cardWidth(p, 1))) };
  }, [q.labels]);
  const word = useRef<HTMLDivElement>(null);
  const legend = useRef<HTMLDivElement>(null);
  // Browser ohne cqi (vor Safari 16): Breiten selbst messen
  useLayoutEffect(() => {
    if (CSS.supports('width', '1cqi')) return;
    const unit = (el: Element | null | undefined) => `${(el?.clientWidth ?? 300) / 100}px`;
    word.current?.style.setProperty('--unit', unit(word.current));
    legend.current?.style.setProperty('--unit', unit(legend.current.querySelector('span')));
  }, [q.labels]);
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
          <span>{softHyphens(q.prompt, q.promptLang)}</span>
          <span class="eq">=</span>
          <span>{softHyphens(correct, q.lang)}</span>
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
    <div class={cls} role="status" aria-live="polite" ref={card}>
      <div class="q-caption">{q.caption}</div>
      <div class="q-word" ref={word}>
        <div class="q-prompt" style={`--wide:${prompt.wide.toFixed(2)}`}>
          {prompt.text}
          {question && <span class="q-mark">?</span>}
        </div>
      </div>
      <div ref={legend} class={`q-legend${q.legend ? '' : ' faded'}`} aria-label="Antworten">
        {answers.map((a, i) => (
          <div key={i} class={i === lane ? 'on' : ''}>
            <small>{LANE_NAMES[i]}</small>
            <span style={`--one:${a.one.toFixed(2)};--two:${a.two.toFixed(2)}`}>
              <b>{a.text}</b>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Summary({ s, unlocks, onAgain, onDone }: { s: RunSummary; unlocks: AchievementDef[]; onAgain: () => void; onDone: () => void }) {
  const profile = useStore((st) => st.profile);
  const mins = Math.floor(s.durationSec / 60);
  const secs = String(s.durationSec % 60).padStart(2, '0');
  const seen = new Set<string>();
  const earned = unlocks.filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)));
  const achCoins = earned.reduce((n, a) => n + a.reward, 0);
  // nächste Figur, die man sich jetzt leisten kann
  const affordable = CHARACTERS.find((c) => !profile.characters.includes(c.id) && c.price <= profile.coins);
  return (
    <div class="summary">
      <div class="summary-head">
        {s.newHighscore ? <span class="badge">Neuer Rekord</span> : <span class="summary-eyebrow">{s.rank && s.rank <= 3 ? `Platz ${s.rank} deiner Bestenliste` : 'Runde beendet'}</span>}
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

      {(earned.length > 0 || (s.comboCoins ?? 0) > 0 || affordable) && (
        <>
          <h3 class="section-title">Belohnungen</h3>
          <div class="group reward-list">
            {(s.comboCoins ?? 0) > 0 && (
              <div class="row reward-row">
                <span class="reward-icon combo">
                  <IconFlame />
                </span>
                <span class="row-main">
                  <span class="row-title">Combo-Bonus</span>
                  <span class="row-sub">{s.combos === 1 ? '1 Combo-Stufe erreicht' : `${s.combos} Combo-Stufen erreicht`}</span>
                </span>
                <span class="reward-coins">
                  <i class="coin" />+{s.comboCoins}
                </span>
              </div>
            )}
            {earned.map((a) => (
              <div class="row reward-row" key={a.id}>
                <Badge a={a} size={36} />
                <span class="row-main">
                  <span class="row-title">{a.name}</span>
                  <span class="row-sub wrap">{a.desc}</span>
                </span>
                {a.reward > 0 && (
                  <span class="reward-coins">
                    <i class="coin" />+{a.reward}
                  </span>
                )}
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
          {achCoins > 0 && <p class="footnote">Belohnungen für Erfolge sind schon in deinem Geldbeutel.</p>}
        </>
      )}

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
