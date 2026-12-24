// Aus der Auswahl (Fach, Modus, Etappe, Duell) wird ein Lauf: Regeln, Fragen, Ort und Vorspann.
import type { RunRules } from '../game/config';
import type { Question } from '../game/quiz';
import { contentOf, createSession, drawTest, fixedSession, practiceSession, type Content } from '../lernen/runde';
import type { QuizSession } from '../lernen/quelle';
import { testLength, type TestLength } from '../lernen/testarten';
import { getState } from '../vocab/store';
import type { Tempo } from '../vocab/types';
import { chapterOf, stageById, type Region, type Stage } from './abenteuer';
import type { Duel } from './duell';
import { rival, type SavedGhost } from './geister';
import { mode as modeDef, TIME_PENALTY, type ModeId } from './modi';
import type { WorldId } from './welten';

export type Target = { kind: 'mode' } | { kind: 'stage'; id: string } | { kind: 'duel' } | { kind: 'practice' };

export interface Plan {
  mode: ModeId;
  content: Content;
  session: QuizSession;
  /** Fragen, die schon gestellt wurden (für „Fehler üben“) */
  asked: Question[];
  rules: RunRules;
  tempo: Tempo;
  interval: number;
  think: number;
  seed?: number;
  world: WorldId;
  region: Region | null;
  clearSky: boolean;
  stage?: Stage;
  duel?: Duel;
  practice?: boolean;
  practiceTitle?: string;
  /** Prüfung: gewählte Länge */
  test?: TestLength;
  /** Name des Gegners */
  guardian?: string;
  /** Freier Lauf: Er wird aufgenommen und kann danach ein Ghost werden */
  record?: boolean;
  /** Gegen diesen früheren Lauf */
  ghost?: SavedGhost;
  /** Titelkarte vor dem Start (freier Lauf: keine) */
  intro?: { eyebrow: string; title: string; text: string };
}

/** Fragen, die gleich geübt werden sollen (kommt von der Auswertung). */
let practice: { content: Content; questions: Question[]; title: string } | null = null;
export function setPractice(content: Content, questions: Question[], title = 'Fehler üben') {
  practice = { content, questions, title };
}

/** Laufendes Duell (bleibt bis zum Verlassen der Seite). */
let duel: Duel | null = null;
export const currentDuel = () => duel;
export function setDuel(d: Duel | null) {
  duel = d;
}

const GUARDIANS: Record<WorldId, string> = { stadt: 'Der Bahnhofswächter', tempel: 'Der steinerne Wächter' };
/** Lebenskraft des Wächters im freien Boss-Kampf: Mit jedem Sieg wird er zäher. */
export const bossStrength = (wins: number) => 120 + 20 * Math.min(8, wins);

/** Merkt sich nebenbei, welche Fragen gestellt wurden. */
function remember(session: QuizSession, asked: Question[]): QuizSession {
  return {
    retry: session.retry,
    get records() {
      return session.records;
    },
    next: () => session.next(),
    answered(q, chosen, correct) {
      asked.push(q);
      session.answered(q, chosen, correct);
    },
  };
}

/** null: Es fehlt etwas (keine Fragen, Etappe gibt es nicht, kein Duell offen). */
export async function makePlan(target: Target): Promise<Plan | null> {
  const { choice, settings, bossWins, worlds } = getState().profile;
  const asked: Question[] = [];
  const base = { tempo: settings.tempo, interval: settings.questionInterval, think: settings.think as number, region: null, clearSky: false, asked };
  const world: WorldId = worlds.includes(choice.world) ? choice.world : 'stadt';

  if (target.kind === 'practice') {
    if (!practice?.questions.length) return null;
    const n = practice.questions.length;
    return {
      ...base,
      mode: 'lauf',
      practice: true,
      content: practice.content,
      session: practiceSession(practice.questions),
      rules: { goal: n, lives: Infinity },
      interval: Math.min(8, base.interval),
      world,
      practiceTitle: practice.title,
      intro: { eyebrow: practice.title, title: n === 1 ? 'Eine Frage' : `${n} Fragen`, text: 'Jede Frage kommt so lange wieder, bis du sie einmal richtig hast.' },
    };
  }

  if (target.kind === 'duel') {
    if (!duel) return null;
    const d = duel;
    const name = d.names[d.turn];
    const content: Content = { subject: d.subject, title: d.title, topics: [], ready: true };
    return {
      ...base,
      mode: 'duell',
      duel: d,
      content,
      // Am selben Gerät lernt nur die erste Person für diesen Spielstand mit
      session: remember(fixedSession(d.questions, d.remote || d.turn === 0), asked),
      rules: { questions: d.questions.length, lives: Infinity },
      tempo: 'normal',
      interval: 8,
      think: 7,
      seed: d.seed,
      world: d.world,
      intro: { eyebrow: `Duell · ${d.title}`, title: name || 'Los geht’s', text: `${d.questions.length} Fragen. Mehr richtige Antworten gewinnen, bei Gleichstand zählen die Punkte.` },
    };
  }

  const content = contentOf(choice);
  if (!content.ready) return null;

  if (target.kind === 'stage') {
    const stage = stageById(target.id);
    if (!stage) return null;
    const ch = chapterOf(stage.id);
    const level = choice.level === 'auto' && content.subject !== 'vokabeln' ? stage.level : choice.level;
    const rules: RunRules =
      stage.kind === 'boss'
        ? { boss: stage.goal, wrongCostsLife: true }
        : stage.kind === 'schatz'
          ? { treasure: true, chests: stage.goal }
          : stage.kind === 'zeit'
            ? { goal: stage.goal, seconds: stage.seconds, penalty: TIME_PENALTY, lives: Infinity }
            : { goal: stage.goal };
    return {
      ...base,
      mode: 'abenteuer',
      stage,
      content,
      session: remember(await createSession(content, level), asked),
      rules,
      interval: intervalFor(stage.kind, base.interval),
      world: stage.world,
      region: stage.region,
      clearSky: stage.kind === 'boss',
      guardian: stage.kind === 'boss' ? stage.name : undefined,
      intro: { eyebrow: ch.name, title: stage.name, text: stage.text },
    };
  }

  const m = choice.mode === 'abenteuer' || choice.mode === 'duell' ? 'lauf' : choice.mode;
  const def = modeDef(m);
  if (m === 'pruefung') {
    const questions = await drawTest(content, choice.test, choice.testLevel);
    if (questions.length < 3) return null;
    const sim = choice.test === 'simulation';
    return {
      ...base,
      mode: m,
      content,
      session: remember(fixedSession(questions), asked),
      rules: { questions: questions.length, quiet: true, secret: true, lives: Infinity },
      tempo: 'relaxed',
      interval: 5,
      think: 20,
      world,
      test: choice.test,
      intro: {
        eyebrow: `${testLength(choice.test).name} · ${content.title}`,
        title: `${questions.length} Fragen`,
        text: sim ? 'Von leicht nach schwer. Schwere Fragen bringen mehr Punkte, die Note kommt am Ende.' : 'Ohne Hindernisse und ohne Lösungen unterwegs. Die Auswertung kommt am Ende.',
      },
    };
  }
  const session = remember(await createSession(content, choice.level), asked);
  if (m === 'boss')
    return {
      ...base,
      mode: m,
      content,
      session,
      rules: { boss: bossStrength(bossWins), wrongCostsLife: true },
      interval: intervalFor('boss', base.interval),
      world,
      clearSky: true,
      guardian: GUARDIANS[world],
      intro: { eyebrow: bossWins ? `Boss-Kampf · Stufe ${Math.min(9, bossWins + 1)}` : 'Boss-Kampf', title: GUARDIANS[world], text: 'Richtige Antworten treffen ihn, falsche kosten dich ein Herz.' },
    };
  if (m === 'schatz')
    return { ...base, mode: m, content, session, rules: { treasure: true, chests: 5 }, interval: intervalFor('schatz', base.interval), world, intro: { eyebrow: def.name, title: 'Fünf Truhen', text: 'Schlüssel einsammeln, dann das richtige Tor nehmen.' } };
  if (m === 'zeit')
    return {
      ...base,
      mode: m,
      content,
      session,
      rules: { seconds: choice.seconds, penalty: TIME_PENALTY, lives: Infinity },
      interval: intervalFor('zeit', base.interval),
      world,
      intro: { eyebrow: def.name, title: `${choice.seconds} Sekunden`, text: 'Jede richtige Antwort zählt. Falsche kosten fünf Sekunden.' },
    };
  const free: Plan = { ...base, mode: 'lauf', content, session, rules: {}, world, record: true };
  const g = rival(worlds);
  // Vergleichen lässt sich nur dieselbe Strecke: Ort, Tempo und Fragenabstand kommen dann aus der Aufnahme
  return g ? { ...free, ghost: g, seed: g.seed, tempo: g.tempo, interval: g.interval, think: g.think, world: g.world } : free;
}

/** Abstand der Tore: Bei Zeitrennen und Wächter folgen die Fragen dichter, die Schatzsuche braucht Platz für Schlüssel. */
function intervalFor(kind: Stage['kind'], wish: number): number {
  switch (kind) {
    case 'zeit':
      return 6;
    case 'boss':
      return Math.min(8, wish);
    case 'schatz':
      return Math.max(10, wish);
    default:
      return wish;
  }
}
