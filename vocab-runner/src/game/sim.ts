// Der eigentliche Spielablauf – ohne Grafik. Die Darstellung (view/) liest diesen Zustand und die Ereignisse.
import {
  INVULNERABLE_TIME,
  KEEP_BEHIND,
  LANE_X,
  LIVES,
  QUIZ,
  SCORE,
  SPAWN_AHEAD,
  TEMPO,
  VIEW_AHEAD,
  multiplierFor,
  speedAt,
  type TempoPreset,
} from './config';
import { QuizPlan, type GateSlot, type QuizProvider } from './quiz';
import { Runner, type Action, type RunnerEvent } from './runner';
import { Spawner, testHit, type Coin, type Obstacle } from './track';
import { clamp, makeRng, smoothstep } from './util';
import type { Tempo } from '../vocab/types';

export type SimEvent =
  | { type: 'coin'; coin: Coin }
  | { type: 'gate-armed'; gate: GateSlot }
  | { type: 'question'; gate: GateSlot }
  | { type: 'answer'; gate: GateSlot }
  | { type: 'bump'; o: Obstacle }
  | { type: 'crash'; o: Obstacle; livesLeft: number }
  | { type: 'recover'; cleared: Obstacle[] }
  | { type: 'over' }
  | { type: 'runner'; e: RunnerEvent };

export interface SimOptions {
  tempo: Tempo;
  /** Sekunden zwischen zwei Fragen. */
  interval: number;
  seed: number;
  quiz: QuizProvider | null;
  lives?: number;
  /** Hindernisse erzeugen (false z. B. für den Hintergrund des Startbildschirms). */
  obstacles?: boolean;
  keepPath?: boolean;
}

export interface AnswerLog {
  gate: GateSlot;
  at: number;
}

const SUBSTEP = 1 / 120;
const CRASH_TIME = 1.25;

export class GameSim {
  readonly runner = new Runner();
  readonly spawner: Spawner;
  readonly plan: QuizPlan;
  readonly preset: TempoPreset;
  readonly events: SimEvent[] = [];
  readonly answers: AnswerLog[] = [];

  /** Zurückgelegte Strecke (= Position auf der Strecke). */
  P = 0;
  prevP = 0;
  /** Laufzeit (Spielzeit ohne Stürze). */
  t = 0;
  /** Echtzeit seit Start (ohne Pausen). */
  clock = 0;
  speed: number;
  speedMul = 1;
  timeScale = 1;
  state: 'running' | 'crashed' | 'over' = 'running';
  score = 0;
  coins = 0;
  streak = 0;
  bestStreak = 0;
  correct = 0;
  wrong = 0;
  lives: number;
  invulnerable = 0;
  crashT = 0;
  /** Echtzeit seit Beginn des Lernmoments (−1 = keiner). */
  learnT = -1;
  private bumpCool = 0;
  private overSent = false;

  constructor(private opts: SimOptions) {
    this.preset = TEMPO[opts.tempo];
    this.speed = this.preset.v0;
    this.lives = opts.lives ?? LIVES;
    const rng = makeRng(opts.seed);
    this.plan = new QuizPlan(
      { interval: opts.interval, lead: QUIZ.lead, firstAt: Math.min(QUIZ.firstAt, opts.interval), clearBefore: QUIZ.clearBefore, clearAfter: QUIZ.clearAfter },
      (t) => this.distanceAfter(t),
      (s) => this.expectedSpeed(s),
    );
    this.spawner = new Spawner(
      rng,
      {
        speedAt: (s) => this.expectedSpeed(s),
        difficultyAt: (s) => clamp(this.expectedTime(s) / 150, 0, 1),
        reserved: (a, b) => (opts.quiz ? this.plan.reserved(a, b) : null),
        gateIn: (a, b) => !!opts.quiz && this.plan.gateIn(a, b),
      },
      { keepPath: opts.keepPath },
    );
    this.refill();
  }

  get multiplier() {
    return multiplierFor(this.streak);
  }

  /** Zeit, zu der die Figur voraussichtlich s erreicht. */
  expectedTime(s: number) {
    return this.t + Math.max(0, s - this.P) / Math.max(this.speed, this.preset.v0);
  }

  expectedSpeed(s: number) {
    return speedAt(this.expectedTime(s), this.preset);
  }

  private distanceAfter(t: number) {
    let s = 0;
    for (let x = 0; x < t; x += 0.1) s += speedAt(x, this.preset) * Math.min(0.1, t - x);
    return s;
  }

  input(a: Action) {
    if (this.state !== 'running') return;
    this.runner.input(a);
  }

  step(realDt: number) {
    const rdt = Math.min(Math.max(realDt, 0), 1 / 20);
    this.clock += rdt;
    this.updateLearn(rdt);
    const dt = rdt * this.timeScale;

    if (this.state === 'over') return;
    if (this.state === 'crashed') {
      this.crashT += rdt;
      this.speed *= Math.exp(-14 * rdt);
      this.runner.update(dt);
      this.drainRunner();
      if (this.crashT >= CRASH_TIME) {
        if (this.lives > 0) this.recover();
        else if (!this.overSent) {
          this.overSent = true;
          this.state = 'over';
          this.events.push({ type: 'over' });
        }
      }
      return;
    }

    const n = Math.max(1, Math.ceil(dt / SUBSTEP));
    const h = dt / n;
    for (let i = 0; i < n && this.state === 'running'; i++) this.substep(h);
    this.refill();
  }

  private refill() {
    if (this.opts.quiz) this.plan.ensure(this.P + SPAWN_AHEAD + 320);
    if (this.opts.obstacles !== false) this.spawner.fill(this.P + SPAWN_AHEAD);
    else this.fillCoinsOnly();
    this.spawner.prune(this.P);
    this.plan.prune(this.P, KEEP_BEHIND);
  }

  private fillCoinsOnly() {
    // Startbildschirm: keine Hindernisse, nur ab und zu Münzen
    const sp = this.spawner;
    while (sp.frontier < this.P + SPAWN_AHEAD) {
      const lane = Math.floor(((sp.frontier * 7.31) % 3 + 3) % 3);
      for (let i = 0; i < 6; i++) sp.coins.push({ id: -Math.floor(sp.frontier * 10 + i), s: sp.frontier + i * 2.1, lane, y: 0.95, taken: false });
      sp.frontier += 34;
    }
  }

  private substep(h: number) {
    this.t += h;
    this.speedMul = Math.min(1, this.speedMul + h * 0.55);
    // nach Sturz/Anstoßen: zügig, aber ohne Ruck wieder auf Tempo (ease-out)
    const m = 1 - (1 - this.speedMul) * (1 - this.speedMul);
    this.speed = speedAt(this.t, this.preset) * m;
    this.prevP = this.P;
    this.P += this.speed * h;
    this.runner.update(h);
    this.drainRunner();
    this.score += this.speed * h * SCORE.perMeter * this.multiplier;
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - h);
    if (this.bumpCool > 0) this.bumpCool -= h;
    this.collide();
    this.collect();
    this.gates();
  }

  private drainRunner() {
    const ev = this.runner.events;
    for (const e of ev) this.events.push({ type: 'runner', e });
    ev.length = 0;
  }

  private collide() {
    if (this.invulnerable > 0) return;
    const r = this.runner;
    for (const o of this.spawner.obstacles) {
      if (o.hit) continue;
      const hit = testHit(o, this.P, this.prevP, r.x, r.y, r.height);
      if (!hit) continue;
      if (hit.frontal) {
        o.hit = true;
        this.crash(o);
        return;
      }
      if (this.bumpCool <= 0) {
        this.bumpCool = 0.45;
        r.bounceBack();
        this.drainRunner();
        this.speedMul = Math.min(this.speedMul, 0.6);
        this.events.push({ type: 'bump', o });
      }
    }
  }

  private crash(o: Obstacle) {
    this.state = 'crashed';
    this.crashT = 0;
    this.lives -= 1;
    this.streak = 0;
    this.learnT = -1;
    this.timeScale = 1;
    this.events.push({ type: 'crash', o, livesLeft: this.lives });
  }

  private recover() {
    const v = speedAt(this.t, this.preset);
    const cleared = this.spawner.clear(this.P - 4, this.P + v * 2.8, this.P);
    this.state = 'running';
    this.invulnerable = INVULNERABLE_TIME;
    this.speedMul = 0.3;
    const lane = this.runner.nearestLane;
    this.runner.reset(lane);
    this.events.push({ type: 'recover', cleared });
  }

  private collect() {
    const r = this.runner;
    const lo = this.P - 0.9;
    const hi = this.P + 0.9;
    for (const c of this.spawner.coins) {
      if (c.taken || c.s < lo || c.s > hi) continue;
      if (Math.abs(r.x - LANE_X[c.lane]) > 0.9) continue;
      if (c.y < r.y - 0.35 || c.y > r.y + r.height + 0.35) continue;
      c.taken = true;
      this.coins += 1;
      this.score += SCORE.coin;
      this.events.push({ type: 'coin', coin: c });
    }
  }

  private gates() {
    const q = this.opts.quiz;
    if (!q) return;
    for (const g of this.plan.gates) {
      if (g.state === 'planned' && g.s - this.P < VIEW_AHEAD - 8) {
        g.question = q.next();
        g.state = 'armed';
        if (g.question) this.events.push({ type: 'gate-armed', gate: g });
      }
      if (g.state === 'armed' && g.question && g.s - this.P <= this.plan.askDistance(this.speed)) {
        g.state = 'asked';
        this.events.push({ type: 'question', gate: g });
      }
      if ((g.state === 'armed' || g.state === 'asked') && this.prevP < g.s && this.P >= g.s) {
        g.state = 'passed';
        if (!g.question) continue;
        g.chosen = this.runner.nearestLane;
        g.correct = g.chosen === g.question.correctIndex;
        if (g.correct) {
          this.streak += 1;
          this.correct += 1;
          this.bestStreak = Math.max(this.bestStreak, this.streak);
          this.score += SCORE.correct * this.multiplier;
          this.spawner.bonusTrail(g.chosen, g.s + 3.2, 7);
        } else {
          this.streak = 0;
          this.wrong += 1;
          this.learnT = 0;
        }
        this.answers.push({ gate: g, at: this.clock });
        q.answered(g.question, g.chosen, g.correct);
        this.events.push({ type: 'answer', gate: g });
      }
    }
  }

  /** Zeitlupe beim Lernmoment: kurz abbremsen, halten, sanft wieder beschleunigen. */
  private updateLearn(rdt: number) {
    if (this.learnT < 0) {
      this.timeScale = 1;
      return;
    }
    this.learnT += rdt;
    const a = 0.18;
    const hold = QUIZ.learnHold;
    const b = 0.6;
    const slow = QUIZ.learnSlow;
    const t = this.learnT;
    if (t < a) this.timeScale = 1 - (1 - slow) * smoothstep(0, a, t);
    else if (t < a + hold) this.timeScale = slow;
    else if (t < a + hold + b) this.timeScale = slow + (1 - slow) * smoothstep(a + hold, a + hold + b, t);
    else {
      this.timeScale = 1;
      this.learnT = -1;
    }
  }

  /** Dauer des Lernmoments in Echtzeit (für die Anzeige). */
  static learnDuration() {
    return 0.18 + QUIZ.learnHold + 0.6;
  }
}
