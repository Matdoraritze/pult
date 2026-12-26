// Spielbildschirm: HUD, Fragekarte über dem Spiel, Lernmoment, Pause und Rundenende – für alle Spielmodi.
// Die eigentlichen Antworttore stehen in der 3D-Welt (engine/gates) – hier ist nur die Anzeige oben.
import type { JSX, SVGAttributes } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { TRAILS, type TrailDef, type TrailId } from '../../game/spuren';
import { LIVES, streakMoment, type ComboBonus, type EffectKind, type StreakMoment } from '../../game/config';
import type { Engine, HudState, LoadStep, RunResult } from '../../game/engine';
import type { GateSlot } from '../../game/quiz';
import type { RewindPhase } from '../../game/view/rueckspulen';
import type { QuestionMeta } from '../../lernen/quelle';
import { learnedAs, topicName } from '../../lernen/runde';
import { goalsBetween, levelOf, type GoalDef } from '../../lernen/stand';
import { restHint } from '../../lernen/pause';
import { starsFor } from '../../modi/abenteuer';
import { currentDuel, makePlan, setDuel, type Plan } from '../../modi/plan';
import { againstGhost, noteTimes } from '../../modi/geister';
import { evaluate } from '../../modi/pruefung';
import { drawTreasure, duplicateCoins, treasureById, type TreasureDef } from '../../modi/schaetze';
import { addLearning } from '../../reise/reise';
import { achievementById, type AchievementDef } from '../../vocab/achievements';
import { canSpeakLang } from '../../vocab/speech';
import { readAloud, silence } from '../../vocab/vorlesen';
import type { LangCode } from '../../vocab/types';
import { celebrated } from '../../lernen/serie';
import { addExam, finishRun, getState, grantAchievements, grantTrails, updateSettings, useStore } from '../../vocab/store';
import type { ExamResult, ModeResult, Profile, RunSummary } from '../../vocab/types';
import { IconArrow, IconBoost, IconCheck, IconChest, IconClock, IconDouble, IconFlame, IconFocus, IconHammer, IconInfo, IconKey, IconMagnet, IconMusic, IconPause, IconShieldFill, IconSound, IconSoundOff } from '../icons';
import { Sheet, num } from '../kit';
import { BossBar, Combo, GhostPill, Intro, Tape, clock, type Toast } from '../play/Anzeigen';
import { ExamReport, Summary, type RaceExtras, type RunExtras } from '../play/Auswertung';
import { isLongCard, QuestionCard, Think, type Hearing, type QView } from '../play/Karte';
import { Badge } from '../parts/Badge';
import { LoadScreen, useHold } from '../parts/Ladebild';
import { noQuestions } from '../parts/Nachladen';
import { GoalMark } from '../parts/Lernziel';
import { Treasure } from '../parts/Schatz';
import { useBigCube } from '../parts/Wuerfel';
import { TrailIcon } from '../parts/Spur';
import { back, go, type PlayWhat, type Route } from '../router';
import type { EngineState } from './Home';

/** So lange stehen Ergebnis und Bonus einer großen Serie (etwas länger als die Zeitlupe). */
const MOMENT_MS = 2700;
/** Mindestdauer der Titelkarte */
const INTRO_MS = 1900;
const EMPTY_HUD: HudState = { score: 0, coins: 0, multiplier: 1, streak: 0, lives: LIVES, distance: 0, powers: [], comboPrev: 0, comboNext: 2, focus: null, saved: 0, lane: 1, hold: null, timeLeft: null, answered: 0, boss: null, keys: 0, chests: 0, ghost: null };

/** Beschreibungen bewusst kurz: Sie müssen auf dem Handy neben die Combo-Anzeige passen. */
const POWER_META: Record<EffectKind, { name: string; desc: string; color: string; Icon: (p: SVGAttributes<SVGSVGElement>) => JSX.Element }> = {
  magnet: { name: 'Magnet', desc: 'holt Münzen', color: '#ff453a', Icon: IconMagnet },
  shield: { name: 'Schild', desc: 'schützt einmal', color: '#0a84ff', Icon: IconShieldFill },
  double: { name: 'Münzen ×2', desc: 'zählen doppelt', color: '#ffb800', Icon: IconDouble },
  boost: { name: 'Turbo', desc: 'Punkte ×2', color: '#bf5af2', Icon: IconBoost },
  hammer: { name: 'Hammer', desc: 'zerschlägt Türkises', color: '#14b8a6', Icon: IconHammer },
  focus: { name: 'Fokus', desc: 'Bahn frei, ×2', color: '#2fd9c4', Icon: IconFocus },
};

/** Große Serien stehen als goldene Zahl in der Welt – in der Anzeige deshalb als Wort. */
const SERIES: Record<number, string> = { 10: 'Zehn', 20: 'Zwanzig', 30: 'Dreißig', 50: 'Fünfzig', 100: 'Hundert' };

interface Banner extends ComboBonus {
  moment: StreakMoment | null;
}

/** Meldung am unteren Rand: Erfolg oder Fundstück */
type News = { kind: 'achievement'; def: AchievementDef } | { kind: 'goal'; name: string; goal: GoalDef; coins: number } | { kind: 'trail'; def: TrailDef } | { kind: 'treasure'; def: TreasureDef; again: boolean };

interface Outcome {
  summary: RunSummary;
  extras: RunExtras;
  exam?: { result: ExamResult; complete: boolean };
}

export function Play(props: { what: PlayWhat; engine: Engine | null; engineState: EngineState; loaded: readonly LoadStep[]; graphicsLost: boolean }) {
  const { what, engine, engineState, graphicsLost } = props;
  const gamesPlayed = useStore((s) => s.profile.gamesPlayed);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [intro, setIntro] = useState<null | 'in' | 'out'>(null);
  /** Welt, Strecke oder Ghost brauchen noch einen Moment (mit Titelkarte überbrückt die den Weg) */
  const [waiting, setWaiting] = useState(false);
  const showWait = useHold(waiting && !intro);
  const [hud, setHud] = useState<HudState>(EMPTY_HUD);
  const [q, setQ] = useState<QView | null>(null);
  const [paused, setPaused] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [hint, setHint] = useState<null | 'in' | 'out'>(null);
  const [vignette, setVignette] = useState<{ kind: 'good' | 'bad'; on: boolean }>({ kind: 'good', on: false });
  /** Nach einem Fehler läuft das Bild zurück (Phase) – die Spielwelt gibt den Takt vor */
  const [rewind, setRewind] = useState<RewindPhase | null>(null);
  const [floats, setFloats] = useState<{ id: number; text: string }[]>([]);
  const [life, setLife] = useState<{ id: number; text: string } | null>(null);
  const [fresh, setFresh] = useState<Partial<Record<EffectKind, { id: number; first: boolean }>>>({});
  const [banner, setBanner] = useState<Toast<Banner> | null>(null);
  const [lost, setLost] = useState<Toast<number> | null>(null);
  const [news, setNews] = useState<Toast<News> | null>(null);
  const [hit, setHit] = useState<Toast<{ damage: number; crit: boolean }> | null>(null);
  const [penalty, setPenalty] = useState(0);
  const [finish, setFinish] = useState<{ won: boolean; text: string } | null>(null);

  const run = useRef<{ plan: Plan; finished: boolean; xp: number; coins: number; level: number; worlds: number; unlocks: AchievementDef[]; treasures: string[]; topics: Profile['topics']; told: Profile['topics']; trails: TrailDef[]; trailsBefore: readonly TrailId[]; lastXp: number } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const qTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const starts = useRef(0);
  const floatId = useRef(0);
  const newsQueue = useRef<News[]>([]);
  /** bis dahin steht die Erklärung eines neuen Power-ups in der Zeile der Meldungen */
  const explaining = useRef(0);
  const lastCheck = useRef(0);
  const newsBusy = useRef(false);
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
  const say = (text: string, ms: number) => {
    const id = nextId();
    setLife({ id, text });
    later(() => setLife((l) => (l?.id === id ? null : l)), ms);
  };

  /** Hörmodus: das Fremdwort vorlesen. Ist nichts zu hören, steht es stattdessen auf der Karte. */
  const [heard, setHeard] = useState<{ id: number; speaking: boolean; shown: boolean; note: string | null }>({ id: -1, speaking: false, shown: false, note: null });
  const hearing = (id: number, patch: Partial<typeof heard>) => setHeard((h) => ({ ...(h.id === id ? h : { id, speaking: false, shown: false, note: null }), ...patch }));
  const sayWord = (v: QView, slow = false) => {
    const s = getState().profile.settings;
    if (!s.sound || s.volume <= 0) return hearing(v.id, { shown: true, speaking: false, note: 'Der Ton ist aus, deshalb steht das Wort hier.' });
    readAloud(v.prompt, v.promptLang as LangCode, s, {
      slow,
      onStart: () => hearing(v.id, { speaking: true, note: null }),
      onEnd: () => hearing(v.id, { speaking: false }),
      onFail: () => hearing(v.id, { speaking: false, shown: true, note: 'Gerade ist keine Stimme zu hören, deshalb steht das Wort hier.' }),
    });
  };

  /** Erfolge und Funde nacheinander zeigen (am unteren Rand, verdeckt weder Frage noch Strecke vor der Figur). */
  const pumpNews = () => {
    if (newsBusy.current || !mounted.current) return;
    // Erst die Erklärung eines neuen Power-ups, dann die Meldung: Beide teilen sich die unterste Zeile
    const wait = explaining.current - Date.now();
    if (wait > 0 && newsQueue.current.length) {
      later(pumpNews, wait + 60);
      return;
    }
    const next = newsQueue.current.shift();
    if (!next) return;
    newsBusy.current = true;
    const id = nextId();
    setNews({ id, data: next });
    if (next.kind !== 'treasure') engine?.sfx.achievement();
    later(() => setNews((a) => (a?.id === id ? null : a)), 2800);
    later(() => {
      newsBusy.current = false;
      pumpNews();
    }, 3100);
  };

  /** Erfolge sofort freischalten, sobald ihre Bedingung erfüllt ist (nicht erst am Rundenende). */
  const checkAchievements = () => {
    const cur = run.current;
    // Während einer Prüfung soll nichts verraten, ob eine Antwort richtig war
    if (!engine || !cur || cur.finished || cur.plan.rules.secret) return;
    const progress = engine.runProgress();
    const topics = getState().profile.topics;
    const goals = topics === cur.told ? [] : goalsBetween(cur.told, topics);
    cur.told = topics;
    const trails = grantTrails(progress.bestStreak);
    const got = grantAchievements(progress);
    if (!got.length && !goals.length && !trails.length) return;
    cur.unlocks.push(...got);
    cur.trails.push(...trails);
    newsQueue.current.push(
      ...goals.map((g) => ({ kind: 'goal' as const, name: topicName(g.id)?.name ?? '', goal: g.goal, coins: g.coins })),
      ...trails.map((def) => ({ kind: 'trail' as const, def })),
      ...got.map((def) => ({ kind: 'achievement' as const, def })),
    );
    pumpNews();
  };

  const modeResult = (p: Plan, r: RunResult, treasures: string[]): ModeResult | undefined => {
    if (p.stage) return { won: r.won, stage: p.stage.id, stars: starsFor(r.won, r.wrong), ...(treasures.length ? { treasures } : {}) };
    if (p.mode === 'boss') return { won: r.won, bossLeft: Math.max(0, 1 - r.damage / (p.rules.boss ?? 1)) };
    if (p.mode === 'schatz') return { won: r.won, treasures };
    if (p.mode === 'zeit') return { won: r.won, seconds: p.rules.seconds, best: r.correct };
    return { won: r.won };
  };

  /** Lauf speichern (Highscore, Münzen …). Mehrfachaufrufe werden ignoriert. */
  const save = (r: RunResult, complete: boolean): Outcome | null => {
    const cur = run.current;
    if (!cur || cur.finished) return null;
    cur.finished = true;
    const p = cur.plan;
    const records = p.session.records;
    let exam: Outcome['exam'];
    let coins = r.coins;
    if (p.mode === 'pruefung' && records.length) {
      const total = complete ? (p.rules.questions ?? records.length) : records.length;
      const result = evaluate(p.content.subject, p.content.title, total, records, (id) => topicName(id)?.name ?? p.content.title, Date.now(), p.test);
      exam = { result, complete };
      if (complete) coins += result.correct * 5 + ([0, 100, 60, 30][result.grade] ?? 0);
    }
    // Aufnahme des Laufs: Bestzeiten festhalten, der Rest entscheidet sich in der Auswertung
    const tape = p.record ? engine?.tape() : null;
    const race: RaceExtras | undefined =
      tape && tape.distance > 1
        ? {
            tape,
            best: noteTimes(tape, p.tempo),
            duel: p.ghost ? againstGhost(tape, p.ghost) : null,
            key: { seed: engine!.runSeed, tempo: p.tempo, interval: p.interval, think: p.think, world: p.world },
            character: getState().profile.character,
          }
        : undefined;
    const summary = finishRun({
      score: r.score,
      coins,
      distance: r.distance,
      correct: r.correct,
      wrong: r.wrong,
      bestStreak: r.bestStreak,
      durationSec: r.durationSec,
      answers: records,
      listId: p.content.list?.id ?? '',
      endedAt: Date.now(),
      powerups: r.powerups,
      powerKinds: r.powerKinds,
      shieldSaves: r.shieldSaves,
      combos: r.combos,
      comboCoins: r.comboCoins,
      comboPoints: r.comboPoints,
      focusRuns: r.focusRuns,
      mode: p.mode,
      subject: p.content.subject,
      world: p.world,
      xp: getState().profile.xp - cur.xp,
      levelBefore: cur.level,
      result: modeResult(p, r, cur.treasures),
    });
    if (exam?.complete) addExam(exam.result);
    // Lernreise: Jede Runde mit mindestens einer Antwort zählt mit ihrer Spielzeit
    const trip = records.length ? addLearning(r.durationSec, 'runde', learnedAs(p.content)) : null;
    const { topics, trails } = getState().profile;
    // auch, was erst mit dem Ende der Runde dazukam
    for (const t of TRAILS) if (trails.includes(t.id) && !cur.trailsBefore.includes(t.id) && !cur.trails.includes(t)) cur.trails.push(t);
    cur.unlocks.push(...(summary.unlocked ?? []).map(achievementById).filter((a): a is AchievementDef => !!a));
    return { summary, exam, extras: { plan: p, race, trip, unlocks: cur.unlocks, xpBefore: cur.xp, purse: { before: cur.coins, after: getState().profile.coins }, goals: goalsBetween(cur.topics, topics), trails: cur.trails, rest: restHint(r.durationSec), newWorld: getState().profile.worlds.length > cur.worlds } };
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
      explain: meta?.explain,
      pair: meta?.subject === 'vokabeln',
      listen: getState().profile.settings.listen && meta?.subject === 'vokabeln' && meta.asked === 'term' && canSpeakLang(qs.promptLang),
      legend: true,
      again: !!qs.again,
      retry: !!run.current?.plan.session.retry && !qs.again,
      result: null,
      chosen: -1,
      out: false,
    });
  };

  const showAnswer = (g: GateSlot, info: { streak: number; multiplier: number; points: number }) => {
    const p = run.current?.plan;
    const secret = !!p?.rules.secret;
    const now = getState().profile.xp;
    const xp = run.current ? now - run.current.lastXp : 0;
    if (run.current) run.current.lastXp = now;
    setQ((cur) => (cur && cur.id === g.id ? { ...cur, result: secret ? 'noted' : g.correct ? 'good' : 'bad', chosen: g.chosen, legend: false, xp } : cur));
    // Große Serie: Der Moment gehört der Welt – kein grüner Rand und keine Punkte vor der goldenen Zahl
    const big = !secret && getState().profile.settings.streak !== 'aus' && g.correct && !!streakMoment(info.streak);
    if (!big && !secret) {
      setVignette({ kind: g.correct ? 'good' : 'bad', on: true });
      later(() => setVignette((v) => ({ ...v, on: false })), g.correct ? 520 : 1300);
    }
    // Beim Wächter zählt der Schaden, nicht die Punkte
    if (g.correct && !big && !secret && !p?.rules.boss) {
      const id = nextId();
      setFloats((f) => [...f, { id, text: `+${num(info.points)}` }]);
      later(() => setFloats((f) => f.filter((x) => x.id !== id)), 1150);
    }
    if (!g.correct && p?.rules.penalty) setPenalty(nextId());
    checkAchievements();
    // Ergebnis stehen lassen, dann ausblenden (falsch: länger – kurzer Lernmoment)
    if (qTimer.current) clearTimeout(qTimer.current);
    qTimer.current = setTimeout(
      () => {
        setQ((cur) => (cur && cur.id === g.id ? { ...cur, out: true } : cur));
        qTimer.current = setTimeout(() => setQ((cur) => (cur && cur.id === g.id ? null : cur)), 320);
      },
      // Beim Wächter macht die Karte schnell Platz, damit man den Treffer sieht
      big ? MOMENT_MS - 320 : secret ? 1000 : g.correct ? (p?.rules.boss ? 450 : 1500) : 3300,
    );
  };

  /** Truhe offen: Fundstück ziehen und zeigen */
  const openChest = () => {
    const cur = run.current;
    if (!cur) return;
    const found = { ...getState().profile.treasures };
    for (const id of cur.treasures) found[id] = (found[id] ?? 0) + 1;
    const def = drawTreasure(cur.plan.world, found, Math.random);
    newsQueue.current.push({ kind: 'treasure', def, again: !!found[def.id] });
    cur.treasures.push(def.id);
    pumpNews();
  };

  const finishText = (p: Plan, won: boolean): string => {
    if (p.rules.boss) return won ? 'Besiegt!' : 'Geschlagen';
    if (p.mode === 'pruefung') return 'Abgabe';
    if (p.mode === 'duell') return 'Im Ziel';
    if (p.rules.seconds && !(won && p.rules.goal)) return 'Zeit um';
    return won ? 'Geschafft!' : 'Vorbei';
  };

  const start = async () => {
    if (!engine) return;
    const turn = ++starts.current;
    const stale = () => turn !== starts.current || !mounted.current;
    clearTimers();
    let p: Plan | null = null;
    try {
      p = await makePlan(what);
    } catch (err) {
      if (!stale()) noQuestions(err);
    }
    if (stale()) return;
    if (!p) {
      go(what.kind === 'stage' ? { name: 'adventure' } : what.kind === 'duel' ? { name: 'duel' } : { name: 'home' }, true);
      return;
    }
    // aktuelle Einstellungen direkt aus dem Speicher (nicht aus einem älteren Render)
    const { settings, xp, coins, powerKinds, worlds, topics, trails, focusRuns } = getState().profile;
    run.current = { plan: p, finished: false, xp, coins, level: levelOf(xp), worlds: worlds.length, unlocks: [], treasures: [], topics, told: topics, trails: [], trailsBefore: trails, lastXp: xp };
    setPlan(p);
    setHud({ ...EMPTY_HUD, lives: p.rules.lives ?? LIVES, timeLeft: p.rules.seconds ?? null, boss: p.rules.boss ? 1 : null });
    setQ(null);
    setPaused(false);
    setOutcome(null);
    setFloats([]);
    setLife(null);
    setFresh({});
    setBanner(null);
    setLost(null);
    setRewind(null);
    setNews(null);
    setHit(null);
    setPenalty(0);
    setFinish(null);
    setHint(null);
    newsQueue.current = [];
    newsBusy.current = false;
    seenKinds.current = new Set(focusRuns ? [...powerKinds, 'focus'] : powerKinds);
    lastCheck.current = 0;

    setIntro(p.intro ? 'in' : null);
    setWaiting(true);
    await Promise.all([
      engine.travel(p.world, p.region, p.clearSky).then(() => (p.ghost ? engine.prepareGhost(p.ghost.character) : undefined)),
      p.intro ? new Promise((r) => setTimeout(r, INTRO_MS)) : null,
    ]).catch((err) => console.warn('Vorbereitung unvollständig', err));
    if (stale()) return;
    setWaiting(false);
    if (p.intro) {
      setIntro('out');
      later(() => setIntro((i) => (i === 'out' ? null : i)), 500);
    }
    if (gamesPlayed < 3 && !p.rules.quiet) {
      setHint('in');
      later(() => setHint((h) => (h === 'in' ? 'out' : h)), 7000);
      later(() => setHint((h) => (h === 'out' ? null : h)), 7500);
    }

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
        if (left <= 0 || left === Infinity) return;
        say(left === 1 ? 'Letztes Leben' : `Noch ${left} Leben`, 1700);
      },
      onKey: () => say('Schlüssel gefunden', 1400),
      onChest: (open) => (open ? openChest() : say('Verschlossen – dir fehlt ein Schlüssel', 2000)),
      onBossHit: (damage, _left, crit) => {
        const id = nextId();
        setHit({ id, data: { damage, crit } });
        later(() => setHit((x) => (x?.id === id ? null : x)), 1300);
      },
      onBossStrike: (left) => {
        if (left > 0) say(left === 1 ? 'Getroffen – letztes Leben' : `Getroffen – noch ${left} Leben`, 1900);
      },
      onFinish: (won) => {
        setFinish({ won, text: finishText(p, won) });
        setLife(null);
      },
      onPower: (kind) => {
        const id = nextId();
        // beim allerersten Mal etwas länger und mit kurzer Erklärung
        const first = !seenKinds.current.has(kind);
        seenKinds.current.add(kind);
        if (first) explaining.current = Date.now() + 3200;
        setFresh((f) => ({ ...f, [kind]: { id, first } }));
        later(() => setFresh((f) => (f[kind]?.id === id ? { ...f, [kind]: undefined } : f)), first ? 3200 : 1700);
        checkAchievements();
      },
      onPowerEnd: (kind, used) => {
        if (kind === 'shield' && used) {
          say('Der Schild hat dich geschützt', 1600);
          checkAchievements();
        }
      },
      onCombo: (bonus, moment) => {
        if (celebrated(bonus.streak, getState().profile.settings.streak)) {
          const id = nextId();
          setBanner({ id, data: { ...bonus, moment } });
          // endet mit der Ergebniskarte darüber, sonst würde das Schild beim Verschwinden der Karte hochspringen
          later(() => setBanner((b) => (b?.id === id ? null : b)), moment ? MOMENT_MS : 1800);
        }
        checkAchievements();
      },
      onComeback: (streak) => say(`Serie gerettet: wieder ${streak} in Folge`, 2000),
      onRewind: setRewind,
      onComboLost: (streak) => {
        const id = nextId();
        setLost({ id, data: streak });
        later(() => setLost((l) => (l?.id === id ? null : l)), 1300);
      },
      onOver: (r) => {
        const o = save(r, true);
        if (!o) return;
        if (p.duel) {
          const d = currentDuel();
          if (d) {
            const runs: typeof d.runs = [...d.runs];
            runs[d.turn] = { name: d.names[d.turn], correct: r.correct, score: Math.round(r.score), coins: r.coins, chosen: r.answers.map((a) => String(a.gate.chosen)).join('') };
            setDuel({ ...d, runs, turn: d.turn === 0 ? 1 : d.turn });
          }
          go({ name: 'duel' }, true);
          return;
        }
        // Ziel erreicht: Der Ruf stand schon beim Auslaufen da. Sturz: kurz die Szene wirken lassen
        later(() => mounted.current && setOutcome(o), p.rules.questions || p.rules.goal || p.rules.seconds || p.rules.boss ? 250 : 900);
        // Rekord: Glocken, sobald der Schlussakkord verklungen ist
        if (o.summary.newHighscore || o.summary.result?.newBest) later(() => engine.sfx.record(), 1900);
      },
      onPauseChange: (on) => setPaused(on),
      onGhostBeaten: () => say('Weiter als dein Ghost!', 2200),
      onFirstAction: () => {
        setHint((h) => (h === 'in' ? 'out' : h));
        later(() => setHint((h) => (h === 'out' ? null : h)), 450);
      },
    };
    engine.startRun({ tempo: p.tempo, interval: p.interval, quiz: p.session, haptics: settings.haptics, think: p.think, rules: settings.streak === 'aus' ? { ...p.rules, plain: true } : p.rules, seed: p.seed, record: p.record, ghost: p.ghost?.tape });
    // Während der Titelkarte in eine andere App gewechselt: Der Lauf wartet, bis jemand da ist
    if (document.visibilityState === 'hidden') engine.pause();
  };

  useEffect(() => {
    mounted.current = true;
    if (!engine || engineState !== 'ready') return;
    void start();
    return () => {
      mounted.current = false;
      clearTimers();
      // Verlassen über „Zurück“ mitten im Lauf: Fortschritt trotzdem sichern
      if (run.current && !run.current.finished && run.current.plan.session.records.length) save(engine.quit(), false);
      run.current = null;
      engine.cb = {};
      engine.startAttract();
    };
  }, [engine, engineState]);

  useEffect(() => {
    if (engineState === 'failed' || engineState === 'broken') go({ name: 'home' }, true);
  }, [engineState]);

  // Neue Frage (oder weiter nach der Pause): kurz nach dem Frageton vorlesen
  useEffect(() => {
    if (!q?.listen || q.result || paused) return;
    const t = setTimeout(() => sayWord(q), 450);
    return () => clearTimeout(t);
  }, [q?.id, paused]);
  // Nach der Antwort noch einmal hören – nun steht das Wort daneben. In der Prüfung bleibt es still.
  useEffect(() => {
    if (q?.listen && (q.result === 'good' || q.result === 'bad')) sayWord(q);
  }, [q?.result]);
  useEffect(() => {
    if (paused || outcome) silence();
  }, [paused, outcome]);
  useEffect(() => silence, []);
  useEffect(() => {
    if (!q?.listen || q.result || paused) return;
    const key = (e: KeyboardEvent) => {
      if ((e.key === 'r' || e.key === 'R') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) sayWord(q);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [q?.id, q?.result, paused]);

  const now = q && heard.id === q.id ? heard : null;
  const hear: Hearing | undefined =
    q?.listen && !q.result
      ? {
          speaking: !!now?.speaking,
          shown: !!now?.shown,
          note: now?.note ?? null,
          onRepeat: (slow) => sayWord(q, slow),
          onShow: () => hearing(q.id, { shown: true }),
        }
      : undefined;

  // Große Serie: Die goldene Zahl in der Welt bleibt unter Ergebniskarte und Bonuszeile
  const mid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!engine || !banner?.data.moment) return;
    const box = mid.current?.getBoundingClientRect();
    engine.covered = box && box.left < innerWidth * 0.45 && box.right > innerWidth * 0.55 ? box.bottom + 6 : 0;
  }, [engine, banner]);

  /** Unterkante der Fragekarte: Die Tafeln stehen beim Überlegen darunter, nicht dahinter. */
  const setCard = (bottom: number, side: number) => {
    if (!engine) return;
    engine.cardBottom = bottom;
    engine.cardSide = side;
  };

  const resume = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engine?.resume();
  };
  const restart = () => {
    if (!engine) return;
    if (run.current && !run.current.finished) save(engine.quit(), false);
    void start();
  };
  /** Wohin es nach der Runde geht */
  const parent: Route = what.kind === 'stage' ? { name: 'adventure' } : what.kind === 'duel' ? { name: 'duel' } : { name: 'home' };
  const quitRun = () => {
    if (!engine) return;
    const o = save(engine.quit(), false);
    setPaused(false);
    // Eine abgebrochene Prüfung ohne Antworten oder ein abgebrochenes Duell hat nichts auszuwerten
    if (o && what.kind !== 'duel' && (o.summary.answers.length || !o.extras.plan.rules.secret)) setOutcome(o);
    else back(parent);
  };
  const done = () => back(parent);
  // Solange der Eiswürfel groß zu sehen ist, wartet das Pausenmenü darunter
  const cube = useBigCube();

  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // Die Steuerungshilfe der ersten Läufe macht Platz, solange dort Power-ups oder eine Erfolgsmeldung stehen
  const showHint = hint && !news && !hud.ghost && !hud.powers.length && !hud.hold && !finish;
  const on = (kind: EffectKind) => hud.powers.some((p) => p.kind === kind);
  const factor = (on('boost') ? 2 : 1) * (on('focus') ? 2 : 1);
  const rules = plan?.rules ?? {};
  const secret = !!rules.secret;
  const total = rules.questions;

  return (
    <div class={`play${news ? ' has-toast' : ''}${hud.powers.length ? ' has-powers' : ''}${hud.hold ? ' holding' : ''}${intro === 'in' ? ' waiting' : ''}${finish || outcome ? ' endet' : ''}${q && !finish && isLongCard(q) ? ' long-card' : ''}`} aria-label="Spiel">
      <div class={`leinwand${intro === 'in' || finish || outcome ? ' zu' : ''}`} aria-hidden="true" />
      <div class="hud">
        <div class="hud-top">
          <div class="hud-score">
            {rules.seconds ? (
              <span class={`hud-pill hud-time${(hud.timeLeft ?? 99) <= 10 ? ' low' : ''}`} role="timer" aria-label={`Noch ${Math.ceil(hud.timeLeft ?? 0)} Sekunden`}>
                <IconClock />
                {clock(Math.ceil(hud.timeLeft ?? 0))}
                {penalty > 0 && !!rules.penalty && (
                  <i class="time-penalty" key={penalty}>
                    −{rules.penalty} s
                  </i>
                )}
              </span>
            ) : null}
            {rules.goal && !plan?.practice ? (
              <span class="hud-pill hud-goal" aria-label={`${hudCorrect(hud, plan)} von ${rules.goal} richtigen Antworten`}>
                <IconCheck />
                {hudCorrect(hud, plan)}
                <small>/{rules.goal}</small>
              </span>
            ) : plan?.practice ? (
              <span class="hud-pill hud-goal" aria-label={`${hudCorrect(hud, plan)} von ${rules.goal} geübt`}>
                <IconCheck />
                {hudCorrect(hud, plan)}
                <small>/{rules.goal}</small>
              </span>
            ) : rules.chests ? (
              <>
                <span class="hud-pill hud-goal" aria-label={`${hud.chests} von ${rules.chests} Truhen geöffnet`}>
                  <IconChest />
                  {hud.chests}
                  <small>/{rules.chests}</small>
                </span>
                <span class={`hud-pill hud-keys${hud.keys ? ' have' : ''}`} key={hud.keys} aria-label={`Schlüssel: ${hud.keys}`}>
                  <IconKey />
                  {hud.keys}
                </span>
              </>
            ) : total ? (
              <span class="hud-pill hud-goal" aria-label={`Frage ${Math.min(total, hud.answered + 1)} von ${total}`}>
                Frage {Math.min(total, hud.answered + 1)}
                <small>/{total}</small>
              </span>
            ) : rules.seconds ? (
              <span class="hud-pill hud-goal" aria-label={`${hudCorrect(hud, plan)} richtig`}>
                <IconCheck />
                {hudCorrect(hud, plan)}
              </span>
            ) : (
              <span class={`hud-pill hud-points${factor > 1 ? ' boosted' : ''}${floats.length ? ' gain' : ''}`} aria-label={`Punkte: ${hud.score}`}>
                {num(hud.score)}
                {factor > 1 && <b class="times">×{factor}</b>}
              </span>
            )}
          </div>
          <div class="hud-right">
            {!rules.quiet && (
              <span class={`hud-pill${on('double') ? ' doubled' : ''}`} aria-label={`Münzen: ${hud.coins}`}>
                <i class="coin" />
                {num(hud.coins)}
                {on('double') && <b class="times">×2</b>}
              </span>
            )}
            {rules.lives !== Infinity && (
              <span class="hud-pill hud-lives" aria-label={`Leben: ${hud.lives}`}>
                {Array.from({ length: LIVES }, (_, i) => (
                  <i key={i} class={i < hud.lives ? '' : 'lost'} />
                ))}
              </span>
            )}
            <button class="hud-pill hud-pause" onClick={() => engine?.pause()} aria-label="Pause">
              <IconPause />
            </button>
          </div>
        </div>

        {/* Karten untereinander am oberen Rand: Dort liegt nur Himmel, die Strecke bleibt frei */}
        <div class="hud-mid" ref={mid}>
          {hud.boss !== null && !intro && <BossBar name={plan?.guardian ?? 'Wächter'} left={hud.boss} hit={hit} />}
          {q && !finish && <QuestionCard q={q} lane={hud.lane} hear={hear} onSize={setCard} />}
          {banner?.data.moment && (
            <div class={`moment-line stage-${banner.data.moment.stage}`} key={banner.id} role="status">
              <b>{SERIES[banner.data.streak] ?? banner.data.streak} in Folge</b>
              <span>+{num(banner.data.points)} Punkte</span>
              <span>
                <i class="coin" />+{banner.data.coins}
              </span>
            </div>
          )}
          {banner && !banner.data.moment && !finish && (
            <div class={`combo-banner level-${banner.data.level}`} key={banner.id} role="status">
              <span class="cb-title">
                <IconFlame />
                {`${banner.data.streak} in Folge`}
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
            {hud.ghost && <GhostPill of={hud.ghost} />}
            {hud.powers.map((p) => {
              const meta = POWER_META[p.kind];
              const f = fresh[p.kind];
              const low = p.left < 3;
              return (
                <div
                  key={p.kind}
                  class={`power-chip${f ? ' fresh' : ''}${f?.first ? ' first' : ''}${low ? ' ending' : ''}`}
                  style={`--c:${meta.color};--p:${(p.left / p.total).toFixed(3)}`}
                  aria-label={`${meta.name}: noch ${Math.ceil(p.left)} Sekunden`}
                >
                  <span class="power-ring">
                    <span class="power-core">
                      {low ? <b class="power-last">{Math.ceil(p.left)}</b> : <meta.Icon />}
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
          {!secret && <Combo hud={hud} lost={lost} retry={!!plan?.session.retry} />}
        </div>
      </div>

      {engineState === 'loading' ? <LoadScreen done={props.loaded} onBack={() => go({ name: 'home' }, true)} /> : showWait && <LoadScreen text={plan?.ghost ? 'Dein Ghost geht an den Start' : 'Die Strecke wird vorbereitet'} />}
      {hud.hold && <Think left={hud.hold.left} total={hud.hold.total} touch={touch} teach={gamesPlayed < 6} />}
      {intro && plan?.intro && <Intro plan={plan} out={intro === 'out'} />}

      <div class={`vignette ${vignette.kind}${vignette.on ? ' on' : ''}`} />
      {rewind && !finish && !outcome && <Tape phase={rewind} />}
      {floats.map((f) => (
        <div class={`float-score${rules.goal || rules.seconds ? '' : ' fly'}`} key={f.id}>
          {f.text}
        </div>
      ))}
      {finish && !outcome && (
        <div class={`finish-call${finish.won ? ' won' : ''}`} role="status">
          {finish.text}
        </div>
      )}
      {news && <NewsCard key={news.id} news={news.data} />}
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

      <Sheet open={paused && !outcome && !cube} onClose={resume} title="Pause" dismissible={!graphicsLost}>
        <p class="sheet-text">{secret && total ? `Frage ${Math.min(total, hud.answered + 1)} von ${total}` : `${num(hud.score)} Punkte · ${num(hud.coins)} Münzen`}</p>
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
            {secret ? 'Prüfung abbrechen' : 'Runde beenden'}
          </button>
        </div>
      </Sheet>

      <Sheet open={!!outcome} dismissible={false} class="summary-sheet">
        {outcome?.exam ? (
          <ExamReport exam={outcome.exam.result} complete={outcome.exam.complete} s={outcome.summary} extras={outcome.extras} onAgain={restart} onDone={done} />
        ) : (
          outcome && <Summary s={outcome.summary} extras={outcome.extras} onAgain={restart} onDone={done} />
        )}
      </Sheet>
    </div>
  );
}

/** Bisher richtige Antworten: Die Serie allein reicht nicht, deshalb aus den gestellten Fragen gezählt. */
const hudCorrect = (_hud: HudState, plan: Plan | null) => plan?.session.records.filter((r) => r.correct).length ?? 0;

function NewsCard({ news }: { news: News }) {
  if (news.kind === 'achievement')
    return (
      <div class="ach-toast" role="status">
        <Badge a={news.def} size={38} />
        <span class="ach-text">
          <small>Trophäe freigeschaltet</small>
          <b>{news.def.name}</b>
        </span>
        {news.def.reward > 0 && (
          <span class="ach-reward">
            <i class="coin" />+{news.def.reward}
          </span>
        )}
      </div>
    );
  if (news.kind === 'goal')
    return (
      <div class="ach-toast goal-toast" role="status">
        <GoalMark stage={news.goal.stage} size={38} />
        <span class="ach-text">
          <small>Lernziel: {news.goal.name}</small>
          <b>{news.name}</b>
        </span>
        <span class="ach-reward">
          <i class="coin" />+{news.coins}
        </span>
      </div>
    );
  if (news.kind === 'trail')
    return (
      <div class="ach-toast" role="status">
        <TrailIcon id={news.def.id} size={38} />
        <span class="ach-text">
          <small>Neue Laufspur</small>
          <b>{news.def.name}</b>
        </span>
      </div>
    );
  const def = treasureById(news.def.id) ?? news.def;
  return (
    <div class={`ach-toast treasure-toast${news.again ? '' : ' new'}`} role="status">
      <Treasure of={def} size={44} />
      <span class="ach-text">
        <small>{news.again ? 'Schon bekannt' : def.rarity === 'legendär' ? 'Legendärer Fund' : 'Neuer Schatz'}</small>
        <b>{def.name}</b>
      </span>
      <span class="ach-reward">
        <i class="coin" />+{news.again ? duplicateCoins(def) : def.coins}
      </span>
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
