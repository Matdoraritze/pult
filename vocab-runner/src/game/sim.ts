// Der eigentliche Spielablauf – ohne Grafik. Die Darstellung (view/) liest diesen Zustand und die Ereignisse.
import {
  BOOST,
  INVULNERABLE_TIME,
  KEEP_BEHIND,
  LANE_X,
  LIVES,
  MAGNET_RANGE,
  POWER,
  POWER_FACTOR,
  POWER_KINDS,
  QUIZ,
  SCORE,
  SHIELD_GRACE,
  SLOWMO,
  SPAWN_AHEAD,
  TEMPO,
  VIEW_AHEAD,
  comboBonus,
  multiplierFor,
  speedAt,
  streakMoment,
  type ComboBonus,
  type PowerKind,
  type StreakMoment,
  type TempoPreset,
} from './config';
import { QuizPlan, type GateSlot, type QuizProvider } from './quiz';
import { Runner, type Action, type RunnerEvent } from './runner';
import { Spawner, testHit, type Coin, type Obstacle, type PowerUp } from './track';
import { clamp, makeRng, smoothstep } from './util';
import type { Tempo } from '../vocab/types';

export type SimEvent =
  /** value: so viele Münzen zählt sie (2 mit Münz-Multiplikator); magnet: vom Magneten herangezogen. */
  | { type: 'coin'; coin: Coin; value: number; magnet: boolean }
  | { type: 'power'; kind: PowerKind; p: PowerUp }
  | { type: 'power-end'; kind: PowerKind; used: boolean }
  /** Der Schild hat einen Aufprall abgefangen (das Hindernis ist weg). */
  | { type: 'shield-hit'; o: Obstacle }
  | { type: 'combo'; bonus: ComboBonus }
  /** 10, 20, 30 … richtige Antworten in Folge: kurze Zeitlupe. */
  | { type: 'moment'; moment: StreakMoment }
  /** Falsche Antwort beendet eine Combo (ab 3 richtigen in Folge). */
  | { type: 'combo-lost'; streak: number }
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
  /** Tempofaktor des Geschwindigkeitsboosts (1 = normal). */
  pace = 1;
  private boostT = 0;
  /** Steht gerade eine Frage im Raum? */
  private asked = false;
  /** Laufende Zeitlupe: Lernmoment nach einer falschen Antwort oder große Serie. */
  private slowmo: { t: number; delay: number; ease: number; hold: number; back: number; scale: number } | null = null;
  /** Große Serie: solange sie gefeiert wird (0–1, für Kamera und Licht). */
  momentK = 0;
  moment: StreakMoment | null = null;
  /** Restzeit der Power-ups (Sekunden Spielzeit, 0 = aus). */
  readonly power: Record<PowerKind, number> = { magnet: 0, shield: 0, double: 0, boost: 0 };
  powerupsCollected = 0;
  shieldSaves = 0;
  /** Erreichte Combo-Stufen und die dadurch gewonnenen Münzen. */
  combos = 0;
  comboCoins = 0;
  /** Münzen, die der Magnet herangezogen hat. */
  magnetCoins = 0;
  private grace = 0;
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

  /** Punktefaktor durch den Punkte-Booster. */
  get boost() {
    return this.power.boost > 0 ? POWER_FACTOR.boost : 1;
  }

  /** Münzen pro eingesammelter Münze (Münz-Multiplikator). */
  get coinValue() {
    return this.power.double > 0 ? POWER_FACTOR.double : 1;
  }

  /** Zeit, zu der die Figur voraussichtlich s erreicht. */
  expectedTime(s: number) {
    return this.t + Math.max(0, s - this.P) / Math.max(this.plainSpeed, this.preset.v0);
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
    this.updateSlowmo(rdt);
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
    // Zeitlupe bremst die Welt, nicht die Steuerung: Spurwechsel laufen fast in normalem Tempo
    const steer = h * Math.max(1, SLOWMO.steer / this.timeScale);
    for (let i = 0; i < n && this.state === 'running'; i++) this.substep(h, steer);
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
    // Startbildschirm und Figurenauswahl: freie Strecke. Die Kamera steht dort vor der Figur – Münzen auf dem Weg
    // würden direkt an der Kamera vorbeifliegen und die Figur verdecken.
    this.spawner.frontier = Math.max(this.spawner.frontier, this.P + SPAWN_AHEAD);
  }

  private substep(h: number, steer: number) {
    this.t += h;
    this.speedMul = Math.min(1, this.speedMul + h * 0.55);
    // nach Sturz/Anstoßen: zügig, aber ohne Ruck wieder auf Tempo (ease-out)
    const m = 1 - (1 - this.speedMul) * (1 - this.speedMul);
    const base = speedAt(this.t, this.preset);
    this.updatePace(h, base);
    this.speed = base * m * this.pace;
    this.prevP = this.P;
    this.P += this.speed * h;
    this.runner.update(h, steer);
    this.drainRunner();
    this.score += this.speed * h * SCORE.perMeter * this.multiplier * this.boost;
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - h);
    if (this.grace > 0) this.grace = Math.max(0, this.grace - h);
    if (this.bumpCool > 0) this.bumpCool -= h;
    this.tickPowers(h);
    this.collide();
    this.collect();
    this.gates();
  }

  /** Geschwindigkeitsboost: kräftiger Antritt, dann gleichmäßig schneller; vor einem Tor nimmt er Tempo heraus. */
  private updatePace(h: number, base: number) {
    let goal = 1;
    if (this.power.boost > 0) {
      this.boostT += h;
      goal = Math.min(BOOST.pace + BOOST.burst * Math.exp(-this.boostT / BOOST.burstTime), Math.max(BOOST.asked, BOOST.limit / base));
      if (this.asked) goal = Math.min(goal, BOOST.asked);
    }
    this.pace += (goal - this.pace) * (1 - Math.exp(-h / (goal > this.pace ? BOOST.rise : BOOST.fall)));
    if (goal === 1 && this.pace < 1.002) this.pace = 1;
  }

  /** Tempo ohne Boost – danach richten sich Vorlauf der Fragen und Planung der Strecke. */
  private get plainSpeed() {
    return this.speed / this.pace;
  }

  private drainRunner() {
    const ev = this.runner.events;
    for (const e of ev) this.events.push({ type: 'runner', e });
    ev.length = 0;
  }

  private tickPowers(h: number) {
    for (const k of POWER_KINDS) {
      if (this.power[k] <= 0) continue;
      this.power[k] = Math.max(0, this.power[k] - h);
      if (this.power[k] === 0) this.events.push({ type: 'power-end', kind: k, used: false });
    }
  }

  /** Power-up einschalten (nochmals eingesammelt: Zeit beginnt von vorn). */
  activate(kind: PowerKind) {
    this.power[kind] = POWER[kind].duration;
    if (kind === 'boost') this.boostT = 0;
  }

  private collide() {
    if (this.invulnerable > 0 || this.grace > 0) return;
    const r = this.runner;
    for (const o of this.spawner.obstacles) {
      if (o.hit) continue;
      const hit = testHit(o, this.P, this.prevP, r.x, r.y, r.height);
      if (!hit) continue;
      if (hit.frontal) {
        o.hit = true;
        if (this.power.shield > 0) {
          // Schild fängt den Aufprall ab: Hindernis zerplatzt, kein Leben weg, Schild ist verbraucht
          this.power.shield = 0;
          this.shieldSaves++;
          this.grace = SHIELD_GRACE;
          this.spawner.obstacles = this.spawner.obstacles.filter((x) => x !== o);
          this.events.push({ type: 'shield-hit', o }, { type: 'power-end', kind: 'shield', used: true });
          return;
        }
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
    // Die Combo hängt nur an den Antworten: ein Sturz beendet sie nicht (nur eine falsche Antwort).
    this.slowmo = null;
    this.momentK = 0;
    this.moment = null;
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
    const magnet = this.power.magnet > 0;
    const mlo = this.P - MAGNET_RANGE.behind;
    const mhi = this.P + MAGNET_RANGE.ahead;
    for (const c of this.spawner.coins) {
      if (c.taken) continue;
      let pulled = false;
      const touch = c.s >= lo && c.s <= hi && Math.abs(r.x - LANE_X[c.lane]) <= 0.9 && c.y >= r.y - 0.35 && c.y <= r.y + r.height + 0.35;
      if (!touch) {
        if (!magnet || c.s < mlo || c.s > mhi) continue;
        pulled = true;
      }
      c.taken = true;
      const value = this.coinValue;
      this.coins += value;
      if (pulled) this.magnetCoins += value;
      this.score += SCORE.coin * value * this.boost;
      this.events.push({ type: 'coin', coin: c, value, magnet: pulled });
    }
    for (const p of this.spawner.powerups) {
      if (p.taken || p.s < lo || p.s > hi) continue;
      if (Math.abs(r.x - LANE_X[p.lane]) > 0.95) continue;
      if (p.y < r.y - 0.5 || p.y > r.y + r.height + 0.5) continue;
      p.taken = true;
      this.powerupsCollected++;
      this.activate(p.kind);
      this.events.push({ type: 'power', kind: p.kind, p });
    }
  }

  private gates() {
    const q = this.opts.quiz;
    if (!q) return;
    this.asked = false;
    const lead = this.plan.askDistance(this.plainSpeed * Math.min(this.pace, BOOST.asked));
    for (const g of this.plan.gates) {
      if (g.state === 'planned' && g.s - this.P < VIEW_AHEAD - 8) {
        g.question = q.next();
        g.state = 'armed';
        if (g.question) this.events.push({ type: 'gate-armed', gate: g });
      }
      if (g.state === 'armed' && g.question && g.s - this.P <= lead) {
        g.state = 'asked';
        this.events.push({ type: 'question', gate: g });
      }
      if ((g.state === 'armed' || g.state === 'asked') && this.prevP < g.s && this.P >= g.s) {
        g.state = 'passed';
        if (!g.question) continue;
        g.chosen = this.runner.nearestLane;
        g.correct = g.chosen === g.question.correctIndex;
        let combo: ComboBonus | null = null;
        let moment: StreakMoment | null = null;
        if (g.correct) {
          this.streak += 1;
          this.correct += 1;
          this.bestStreak = Math.max(this.bestStreak, this.streak);
          this.score += SCORE.correct * this.multiplier * this.boost;
          this.spawner.bonusTrail(g.chosen, g.s + 3.2, 7);
          combo = comboBonus(this.streak);
          if (combo) {
            this.combos++;
            this.comboCoins += combo.coins;
            this.coins += combo.coins;
            this.score += combo.points * this.boost;
          }
          moment = streakMoment(this.streak);
          if (moment) {
            this.moment = moment;
            this.slowmo = { t: 0, delay: SLOWMO.delay, ease: SLOWMO.ease, hold: moment.hold, back: SLOWMO.back, scale: moment.slow };
          }
        } else {
          if (this.streak >= 3) this.events.push({ type: 'combo-lost', streak: this.streak });
          this.streak = 0;
          this.wrong += 1;
          this.slowmo = { t: 0, delay: 0, ease: 0.18, hold: QUIZ.learnHold, back: 0.6, scale: QUIZ.learnSlow };
        }
        this.answers.push({ gate: g, at: this.clock });
        q.answered(g.question, g.chosen, g.correct);
        this.events.push({ type: 'answer', gate: g });
        if (combo) this.events.push({ type: 'combo', bonus: combo });
        if (moment) this.events.push({ type: 'moment', moment });
      }
      if (g.state === 'asked') this.asked = true;
    }
  }

  /** Zeitlupe (Lernmoment, große Serie): kurz abbremsen, halten, sanft wieder beschleunigen. */
  private updateSlowmo(rdt: number) {
    const m = this.slowmo;
    if (!m) {
      this.timeScale = 1;
      return;
    }
    m.t += rdt;
    const t = m.t - m.delay;
    const end = m.ease + m.hold;
    // 0 = normales Tempo, 1 = ganz langsam
    const k = t < end ? smoothstep(0, m.ease, t) : 1 - smoothstep(end, end + m.back, t);
    this.timeScale = 1 - (1 - m.scale) * k;
    if (this.moment) this.momentK = k;
    if (t >= end + m.back) {
      this.timeScale = 1;
      this.slowmo = null;
      this.momentK = 0;
      this.moment = null;
    }
  }
}
