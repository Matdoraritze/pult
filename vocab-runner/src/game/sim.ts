// Der eigentliche Spielablauf – ohne Grafik. Die Darstellung (view/) liest diesen Zustand und die Ereignisse.
import {
  BOOST,
  BOSS,
  CHEST,
  EFFECT_KINDS,
  FINISH_TIME,
  FOCUS,
  GOLD_RAIN,
  INVULNERABLE_TIME,
  KEEP_BEHIND,
  LANE_X,
  LIVES,
  MAGNET_RANGE,
  MOVE,
  NEAR,
  PLAYER,
  POWER,
  POWER_FACTOR,
  QUIZ,
  SCORE,
  SHIELD_GRACE,
  SLOWMO,
  SMASH,
  SPAWN_AHEAD,
  TEMPO,
  THINK,
  VIEW_AHEAD,
  bossDamage,
  brakeDistance,
  comboBonus,
  multiplierFor,
  speedAt,
  streakMoment,
  timeAt,
  type ComboBonus,
  type EffectKind,
  type PowerKind,
  type RunRules,
  type StreakMoment,
  type TempoPreset,
} from './config';
import { GhostRecorder, Mark } from './ghost';
import { QuizPlan, type GateSlot, type QuizProvider } from './quiz';
import { Runner, type Action, type RunnerEvent } from './runner';
import { SPEC, Spawner, breakable, nearEdge, testHit, type Coin, type KeyItem, type Obstacle, type PowerUp } from './track';
import { clamp, makeRng, smoothstep } from './util';
import type { Tempo } from '../vocab/types';

export type SimEvent =
  /** value: so viele Münzen zählt sie (2 mit Münz-Multiplikator); magnet: vom Magneten herangezogen. */
  | { type: 'coin'; coin: Coin; value: number; magnet: boolean }
  | { type: 'power'; kind: PowerKind; p: PowerUp }
  | { type: 'power-end'; kind: EffectKind; used: boolean }
  /** läuft gleich ab: noch 3, 2, 1 Sekunden */
  | { type: 'power-low'; kind: EffectKind; left: number }
  /** Fokus-Modus beginnt; die Hindernisse voraus lösen sich auf */
  | { type: 'focus'; cleared: Obstacle[] }
  /** Zweite Chance genutzt: Die verlorene Serie ist wieder da (streak = neue Serie) */
  | { type: 'comeback'; streak: number; saved: number }
  /** 15 in Folge: Münzen auf allen Spuren */
  | { type: 'gold-rain'; from: number; to: number; cleared: Obstacle[] }
  /** Der Schild hat einen Aufprall abgefangen (das Hindernis ist weg). */
  | { type: 'shield-hit'; o: Obstacle }
  /** Mit dem Hammer zerschlagen (das Hindernis ist weg). n: das wievielte mit diesem Hammer */
  | { type: 'smash'; o: Obstacle; coins: number; n: number }
  /** Im letzten Moment ausgewichen. slow: dazu läuft eine kurze Zeitlupe. dir: Seite der Figur gegenüber dem Hindernis */
  | { type: 'near'; o: Obstacle; how: 'lane' | 'jump' | 'slide'; dir: -1 | 0 | 1; slow: boolean }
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
  /** Überlegungsphase: Die Figur steht vor den Toren … */
  | { type: 'hold'; gate: GateSlot }
  /** … und läuft weiter – angetippt oder nach Ablauf der Zeit. */
  | { type: 'go'; gate: GateSlot; tapped: boolean }
  /** letzte drei Sekunden der Überlegungszeit */
  | { type: 'tick'; left: number }
  | { type: 'key'; key: KeyItem }
  /** Truhe hinter dem Tor: aufgestellt, geöffnet (mit Schlüssel) oder verschlossen geblieben */
  | { type: 'chest'; chest: Chest }
  | { type: 'chest-open'; chest: Chest }
  | { type: 'chest-locked'; chest: Chest }
  | { type: 'boss-hit'; damage: number; left: number; crit: boolean }
  /** falsche Antwort: Der Wächter schlägt zurück */
  | { type: 'boss-strike'; livesLeft: number }
  | { type: 'boss-down' }
  /** Die Runde ist zu Ende (Ziel, Zeit, letzte Frage): Die Figur läuft aus. */
  | { type: 'finish'; won: boolean }
  | { type: 'over' }
  | { type: 'runner'; e: RunnerEvent };

/** Truhe der Schatzsuche, neben der Spur (x). */
export interface Chest {
  id: number;
  s: number;
  x: number;
  hasKey: boolean;
  state: 'shut' | 'open' | 'locked';
}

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
  /** Überlegungszeit vor den Toren in Sekunden (0 = nicht anhalten) */
  think?: number;
  rules?: RunRules;
  /** Dieselbe Zahl (seed) ergibt immer dieselbe Strecke, egal wie gelaufen wird (für den Ghost). */
  fixed?: boolean;
  /** Lauf aufnehmen */
  record?: boolean;
  /** Zeitlupe bei knappem Ausweichen (false = nie) */
  dodge?: boolean;
}

export interface AnswerLog {
  gate: GateSlot;
  at: number;
}

const SUBSTEP = 1 / 120;
const CRASH_TIME = 1.25;

/** Zeitlupe: Lernmoment nach einer falschen Antwort, große Serie oder knappes Ausweichen */
interface Slowmo {
  why: 'learn' | 'streak' | 'near';
  t: number;
  delay: number;
  ease: number;
  hold: number;
  back: number;
  scale: number;
}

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
  /** Rennzeit: läuft beim Überlegen und nach Stürzen mit, aber nicht in Pausen und in Zeitlupe nur langsam. */
  raceT = 0;
  readonly recorder: GhostRecorder | null;
  speed: number;
  speedMul = 1;
  timeScale = 1;
  state: 'running' | 'crashed' | 'finished' | 'over' = 'running';
  readonly rules: RunRules;
  /** Überlegungszeit (0 = aus) */
  readonly think: number;
  /** Die Figur steht vor den Toren: so viele Sekunden bleiben */
  hold: { gate: GateSlot; left: number } | null = null;
  /** Anlaufen nach der Überlegungsphase */
  private start: { t: number; time: number } | null = null;
  /** verbleibende Rundenzeit (Zeitrennen), sonst null */
  timeLeft: number | null;
  bossMax: number;
  bossHp: number;
  keys = 0;
  chestsOpened = 0;
  readonly chests: Chest[] = [];
  /** Runde geschafft? (steht fest, sobald sie zu Ende ist) */
  won = false;
  private finishT = 0;
  private asks = 0;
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
  private slowmo: Slowmo | null = null;
  /** Knapp ausgewichen: Stärke der Zeitlupe (0–1, für die Kamera). */
  nearK = 0;
  private lastNear = -1e9;
  /** Spielzeit, zu der die Figur zuletzt in der Bahn jeder Spur war */
  private readonly inLane = [-1e9, 0, -1e9];
  /** Große Serie: solange sie gefeiert wird (0–1, für Kamera und Licht). */
  momentK = 0;
  moment: StreakMoment | null = null;
  /** Restzeit der Power-ups (Sekunden Spielzeit, 0 = aus). */
  readonly power: Record<EffectKind, number> = { magnet: 0, shield: 0, double: 0, boost: 0, hammer: 0, focus: 0 };
  /** Zerschlagene Kisten: insgesamt und mit dem laufenden Hammer */
  smashed = 0;
  private smashRow = 0;
  /** gefüllte Felder bis zum Fokus-Modus */
  focus = 0;
  focusRuns = 0;
  /** Serie, die eine falsche Antwort unterbrochen hat – die zweite Chance bringt sie zurück */
  saved = 0;
  /** Antworten ohne Unterbrechung (für die beste Serie: Dort zählt die zweite Chance nicht) */
  private pure = 0;
  powerupsCollected = 0;
  shieldSaves = 0;
  /** Erreichte Combo-Stufen und die dadurch gewonnenen Münzen. */
  combos = 0;
  comboCoins = 0;
  /** Punkte aus Combo-Stufen (steht in der Auswertung getrennt) */
  comboPoints = 0;
  /** Münzen, die der Magnet herangezogen hat. */
  magnetCoins = 0;
  private grace = 0;
  private bumpCool = 0;
  private overSent = false;

  constructor(private opts: SimOptions) {
    this.preset = TEMPO[opts.tempo];
    this.speed = this.preset.v0;
    this.rules = opts.rules ?? {};
    this.think = opts.quiz ? (opts.think ?? 0) : 0;
    this.lives = opts.lives ?? this.rules.lives ?? LIVES;
    this.timeLeft = this.rules.seconds ?? null;
    this.bossMax = this.bossHp = this.rules.boss ?? 0;
    this.recorder = opts.record ? new GhostRecorder() : null;
    const rng = makeRng(opts.seed);
    this.plan = new QuizPlan(
      { interval: opts.interval, lead: this.think ? this.thinkLead(this.preset.v0) / this.preset.v0 : QUIZ.lead, firstAt: Math.min(QUIZ.firstAt, opts.interval), clearBefore: QUIZ.clearBefore, clearAfter: QUIZ.clearAfter },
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
      { keepPath: opts.keepPath, keys: this.rules.treasure, start: this.rules.quiet ? Infinity : undefined, powerups: !this.rules.quiet },
    );
    this.refill();
  }

  get multiplier() {
    return multiplierFor(this.streak);
  }

  /** Punktefaktor durch Punkte-Booster und Fokus-Modus. */
  get boost() {
    return (this.power.boost > 0 ? POWER_FACTOR.boost : 1) * (this.power.focus > 0 ? POWER_FACTOR.focus : 1);
  }

  /** Münzen pro eingesammelter Münze (Münz-Multiplikator). */
  get coinValue() {
    return this.power.double > 0 ? POWER_FACTOR.double : 1;
  }

  /** Zeit, zu der die Figur voraussichtlich s erreicht. */
  expectedTime(s: number) {
    // Feste Strecke: Der Plan darf nicht davon abhängen, wie schnell gerade gelaufen wird
    if (this.opts.fixed) return timeAt(s, this.preset);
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
    if (this.hold) {
      // Im Stand: seitlich wechselt die Spur, nach oben heißt „los“, Rutschen gibt es nicht
      if (a === 'jump') this.go();
      else if (a !== 'slide') this.act(a);
      return;
    }
    this.act(a);
  }

  /** Startspur: Die Runde beginnt dort, wo die Figur gerade läuft. Der Ghost muss es wissen, sonst liefe er zuerst in der Mitte. */
  startIn(lane: number) {
    this.runner.reset(lane);
    this.recorder?.mark(0, Mark.up, lane);
  }

  private act(a: Action) {
    const lane = this.runner.lane;
    this.runner.input(a);
    if (a === 'jump' || a === 'slide') this.recorder?.mark(this.raceT, Mark[a]);
    else if (this.runner.lane !== lane) this.recorder?.mark(this.raceT, Mark.lane, this.runner.lane);
  }

  /** Tippen: Überlegungsphase beenden und sofort loslaufen. Ergebnis: Stand die Figur? */
  go(tapped = true): boolean {
    const h = this.hold;
    if (!h) return false;
    this.hold = null;
    h.gate.hold = 'done';
    h.gate.quick = tapped ? clamp(h.left / this.think, 0, 1) : 0;
    this.start = { t: 0, time: tapped ? THINK.goTap : THINK.goAuto };
    this.speedMul = 1;
    this.recorder?.mark(this.raceT, Mark.go);
    this.events.push({ type: 'go', gate: h.gate, tapped });
    return true;
  }

  /** So weit vor dem Tor erscheint die Frage, wenn die Figur davor stehen bleibt. */
  private thinkLead(v: number) {
    return THINK.stop + brakeDistance(v) + v * THINK.lead;
  }

  /** Runde beenden: Die Figur läuft aus, dann folgt „over“. */
  private finish(won: boolean) {
    if (this.state !== 'running') return;
    this.won = won;
    this.state = 'finished';
    this.finishT = 0;
    this.hold = null;
    this.endSlowmo();
    this.events.push({ type: 'finish', won });
  }

  step(realDt: number) {
    const rdt = Math.min(Math.max(realDt, 0), 1 / 20);
    this.clock += rdt;
    this.updateSlowmo(rdt);
    const dt = rdt * this.timeScale;

    if (this.state === 'over') return;
    if (this.state === 'running' && this.timeLeft !== null) {
      this.timeLeft = Math.max(0, this.timeLeft - rdt);
      if (this.timeLeft === 0) this.finish(this.rules.goal ? this.correct >= this.rules.goal : true);
    }
    if (this.state === 'finished') {
      this.finishT += rdt;
      this.speed *= Math.exp(-1.9 * rdt);
      this.prevP = this.P;
      this.P += this.speed * rdt;
      this.runner.update(rdt);
      this.drainRunner();
      this.openChests();
      if (this.finishT >= FINISH_TIME) {
        this.state = 'over';
        this.events.push({ type: 'over' });
      }
      return;
    }
    if (this.state === 'crashed') {
      this.raceT += dt;
      this.recorder?.sample(this.raceT, this.P);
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
    for (let i = 0; i < n && this.state === 'running'; i++) {
      this.raceT += h;
      this.substep(h, steer);
    }
    this.recorder?.sample(this.raceT, this.P);
    this.refill();
  }

  private refill() {
    if (this.opts.quiz) this.plan.ensure(this.P + SPAWN_AHEAD + 320);
    if (this.opts.obstacles !== false && !this.rules.quiet) this.spawner.fill(this.P + SPAWN_AHEAD);
    else this.fillCoinsOnly();
    this.spawner.prune(this.P);
    this.plan.prune(this.P, KEEP_BEHIND);
  }

  private fillCoinsOnly() {
    if (this.rules.quiet) return;
    // Startbildschirm und Figurenauswahl: freie Strecke. Die Kamera steht dort vor der Figur – Münzen auf dem Weg
    // würden direkt an der Kamera vorbeifliegen und die Figur verdecken.
    this.spawner.frontier = Math.max(this.spawner.frontier, this.P + SPAWN_AHEAD);
  }

  private substep(h: number, steer: number) {
    if (this.hold) {
      this.wait(h, steer);
      return;
    }
    this.t += h;
    this.speedMul = Math.min(1, this.speedMul + h * 0.55);
    // nach Sturz/Anstoßen: zügig, aber ohne Ruck wieder auf Tempo (ease-out)
    const m = 1 - (1 - this.speedMul) * (1 - this.speedMul);
    const base = speedAt(this.t, this.preset);
    this.updatePace(h, base);
    this.speed = base * m * this.pace;
    if (this.start) {
      // Antritt: aus dem Stand kräftig los, sanft ins Lauftempo
      this.start.t += h;
      const k = Math.min(1, this.start.t / this.start.time);
      this.speed *= Math.max(0.08, 1 - (1 - k) * (1 - k));
      if (k >= 1) this.start = null;
    }
    const stop = this.think ? this.stopAhead() : null;
    if (stop) this.speed = Math.min(this.speed, stop.v);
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
    this.openChests();
    this.gates();
    if (stop && stop.d - this.speed * h < 0.004 && this.state === 'running') {
      this.speed = 0;
      this.hold = { gate: stop.gate, left: this.think };
      stop.gate.hold = 'waiting';
      this.recorder?.mark(this.raceT, Mark.hold);
      this.events.push({ type: 'hold', gate: stop.gate });
    }
  }

  /** Nächster Haltepunkt: Abstand und das Tempo, mit dem die Figur dort weich zum Stehen kommt. */
  private stopAhead() {
    const gate = this.plan.gates.find((g) => g.state === 'asked' && g.hold === 'ahead');
    if (!gate) return null;
    const d = Math.max(0, gate.s - THINK.stop - this.P);
    return { gate, d, v: 0.05 + THINK.k * d ** THINK.p };
  }

  /** Überlegungsphase: Die Welt steht, nur Spurwechsel und die Uhr laufen. */
  private wait(h: number, steer: number) {
    const w = this.hold!;
    this.speed = 0;
    this.prevP = this.P;
    this.runner.update(h, steer);
    this.drainRunner();
    const before = Math.ceil(w.left);
    w.left = Math.max(0, w.left - h);
    const now = Math.ceil(w.left);
    if (now < before && now >= 1 && now <= 3) this.events.push({ type: 'tick', left: now });
    if (w.left === 0) this.go(false);
  }

  /** Truhen öffnen sich, sobald die Figur nah genug ist. */
  private openChests() {
    for (const c of this.chests) {
      if (c.state !== 'shut' || c.s - this.P > CHEST.open) continue;
      c.state = c.hasKey ? 'open' : 'locked';
      if (c.hasKey) this.chestsOpened++;
      this.events.push({ type: c.hasKey ? 'chest-open' : 'chest-locked', chest: c });
      if (c.hasKey && this.rules.chests && this.chestsOpened >= this.rules.chests) this.finish(true);
    }
    while (this.chests.length && this.chests[0].s < this.P - KEEP_BEHIND) this.chests.shift();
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
    for (const k of EFFECT_KINDS) {
      if (this.power[k] <= 0) continue;
      const was = this.power[k];
      this.power[k] = Math.max(0, was - h);
      if (this.power[k] > 0) {
        // noch drei, zwei, eins
        if (was <= 3 + h && Math.ceil(was) !== Math.ceil(this.power[k])) this.events.push({ type: 'power-low', kind: k, left: Math.ceil(this.power[k]) });
        continue;
      }
      if (k === 'focus') this.spawner.calm = false;
      this.events.push({ type: 'power-end', kind: k, used: false });
    }
  }

  /** Power-up einschalten (nochmals eingesammelt: Zeit beginnt von vorn). */
  activate(kind: PowerKind) {
    this.power[kind] = POWER[kind].duration;
    if (kind === 'boost') this.boostT = 0;
    if (kind === 'hammer') this.smashRow = 0;
  }

  private collide() {
    const r = this.runner;
    // Bis eben in der Bahn eines Hindernisses? Daran misst sich, wie knapp ein Spurwechsel war.
    for (let l = 0; l < 3; l++) if (Math.abs(r.x - LANE_X[l]) < SPEC.tram.halfW + PLAYER.halfW) this.inLane[l] = this.t;
    if (this.power.hammer > 0) this.smash();
    if (this.invulnerable > 0 || this.grace > 0) return;
    for (const o of this.spawner.obstacles) {
      if (o.hit) continue;
      const hit = testHit(o, this.P, this.prevP, r.x, r.y, r.height);
      if (!hit) {
        this.checkNear(o);
        continue;
      }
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
        this.recorder?.mark(this.raceT, Mark.bump, r.lane);
        this.drainRunner();
        this.speedMul = Math.min(this.speedMul, 0.6);
        this.events.push({ type: 'bump', o });
      }
    }
  }

  /** Hammer: Was zerbrechlich ist und berührt wird, zerspringt und ist sofort weg – auch für die Trefferprüfung. */
  private smash() {
    const r = this.runner;
    const gone = this.spawner.obstacles.filter((o) => breakable(o.kind) && !o.hit && testHit(o, this.P, this.prevP, r.x, r.y, r.height));
    if (!gone.length) return;
    this.spawner.obstacles = this.spawner.obstacles.filter((o) => !gone.includes(o));
    for (const o of gone) {
      o.hit = true;
      const coins = SMASH.coins * this.coinValue;
      this.smashed++;
      this.coins += coins;
      this.score += SCORE.smash * this.boost;
      this.events.push({ type: 'smash', o, coins, n: ++this.smashRow });
    }
  }

  /** Das Hindernis ist gerade auf gleicher Höhe, ohne zu treffen: Kam das Ausweichen im letzten Moment? */
  private checkNear(o: Obstacle) {
    const front = PLAYER.halfD;
    if (this.P + front < nearEdge(o, this.P) || this.prevP + front >= nearEdge(o, this.prevP)) return;
    const r = this.runner;
    const spec = SPEC[o.kind];
    const inWay = Math.abs(r.x - LANE_X[o.lane]) < spec.halfW + PLAYER.halfW;
    let how: 'lane' | 'jump' | 'slide' | null = null;
    if (!inWay) {
      if (r.lane !== o.lane && this.t - this.inLane[o.lane] <= NEAR.side) how = 'lane';
    } else if (r.airborne) {
      if (r.airTime <= NEAR.jump && r.vy > 0) how = 'jump';
    } else if (r.sliding && MOVE.slideTime - r.slideLeft <= NEAR.slide) how = 'slide';
    if (!how) return;
    const slow = this.mayDodge();
    if (slow) {
      this.lastNear = this.clock;
      this.slowmo = { why: 'near', t: 0, delay: 0, ease: NEAR.ease, hold: NEAR.hold, back: NEAR.back, scale: NEAR.slow };
    }
    this.events.push({ type: 'near', o, how, dir: how === 'lane' ? (r.x > LANE_X[o.lane] ? 1 : -1) : 0, slow });
  }

  /**
   * Zeitlupe nur, wo sie nichts verfälscht: nicht gegen die Uhr, nicht in der Prüfung, nicht während oder kurz vor einer
   * Frage und nicht in eine andere Zeitlupe hinein. Dazwischen liegt immer eine Pause, damit es etwas Besonderes bleibt.
   */
  private mayDodge(): boolean {
    if (!this.opts.dodge || this.slowmo || this.asked || this.timeLeft !== null || this.rules.quiet || this.rules.secret) return false;
    if (this.clock - this.lastNear < NEAR.every) return false;
    const lead = this.think ? this.thinkLead(this.speed) : this.plan.askDistance(this.plainSpeed);
    return !this.plan.gates.some((g) => g.state !== 'passed' && g.s > this.P && g.s - this.P < lead + this.speed);
  }

  private crash(o: Obstacle) {
    this.state = 'crashed';
    this.crashT = 0;
    this.lives -= 1;
    // Die Combo hängt nur an den Antworten: ein Sturz beendet sie nicht (nur eine falsche Antwort).
    this.endSlowmo();
    this.recorder?.mark(this.raceT, Mark.crash);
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
    this.recorder?.mark(this.raceT, Mark.up, lane);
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
    for (const k of this.spawner.keys) {
      if (k.taken || k.s < lo || k.s > hi) continue;
      if (Math.abs(r.x - LANE_X[k.lane]) > 0.95 || k.y < r.y - 0.5 || k.y > r.y + r.height + 0.5) continue;
      k.taken = true;
      this.keys = Math.min(3, this.keys + 1);
      this.events.push({ type: 'key', key: k });
    }
  }

  private gates() {
    const q = this.opts.quiz;
    if (!q) return;
    this.asked = false;
    const lead = this.think ? this.thinkLead(this.speed) : this.plan.askDistance(this.plainSpeed * Math.min(this.pace, BOOST.asked));
    for (const g of this.plan.gates) {
      if (this.state !== 'running') return;
      if (g.state === 'planned' && g.s - this.P < VIEW_AHEAD - 8) {
        g.question = this.rules.questions !== undefined && this.asks >= this.rules.questions ? null : q.next();
        if (g.question) this.asks++;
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
          this.pure += 1;
          this.correct += 1;
          this.bestStreak = Math.max(this.bestStreak, this.pure);
          const saved = g.question.again && !this.rules.secret ? this.saved : 0;
          this.streak += saved;
          // wer schneller sicher ist, bekommt etwas mehr
          this.score += SCORE.correct * this.multiplier * this.boost * (1 + 0.5 * g.quick);
          if (!this.rules.quiet) this.spawner.bonusTrail(g.chosen, g.s + 3.2, 7);
          if (saved) {
            this.saved = 0;
            this.events.push({ type: 'comeback', streak: this.streak, saved });
          }
          combo = this.rules.secret ? null : comboBonus(this.streak);
          if (combo) {
            this.combos++;
            this.comboCoins += combo.coins;
            this.coins += combo.coins;
            this.score += combo.points * this.boost;
            this.comboPoints += combo.points * this.boost;
          }
          moment = this.rules.secret || this.rules.plain ? null : streakMoment(this.streak);
          if (moment) {
            this.moment = moment;
            this.slowmo = { why: 'streak', t: 0, delay: SLOWMO.delay, ease: SLOWMO.ease, hold: moment.hold, back: SLOWMO.back, scale: moment.slow };
          }
        } else {
          if (this.streak >= 2) {
            this.saved = g.question.again ? 0 : Math.max(this.saved, this.streak);
            if (!this.rules.secret) this.events.push({ type: 'combo-lost', streak: this.streak });
          }
          if (g.question.again) this.saved = 0;
          this.streak = 0;
          this.pure = 0;
          this.wrong += 1;
          if (!this.rules.secret) this.slowmo = { why: 'learn', t: 0, delay: 0, ease: 0.18, hold: QUIZ.learnHold, back: 0.6, scale: QUIZ.learnSlow };
          if (this.timeLeft !== null && this.rules.penalty) this.timeLeft = Math.max(0.01, this.timeLeft - this.rules.penalty);
        }
        this.answers.push({ gate: g, at: this.clock });
        q.answered(g.question, g.chosen, g.correct);
        this.events.push({ type: 'answer', gate: g });
        if (combo) this.events.push({ type: 'combo', bonus: combo });
        if (combo?.level === 4) this.goldRain(g.s);
        this.fillFocus(g);
        if (moment) this.events.push({ type: 'moment', moment });
        this.applyRules(g);
      }
      if (g.state === 'asked') this.asked = true;
    }
  }

  /** 15 in Folge: Hinter dem Tor liegt die ganze Strecke voller Münzen. */
  private goldRain(gate: number) {
    if (this.rules.quiet) return;
    const next = this.plan.gates.find((x) => x.s > gate + 1);
    const from = gate + GOLD_RAIN.after;
    const to = Math.min(from + GOLD_RAIN.length, next ? next.s - next.v * 1.1 : Infinity);
    if (to - from < 12) return;
    this.events.push({ type: 'gold-rain', from, to, cleared: this.spawner.goldRain(from, to, this.P, GOLD_RAIN.spacing) });
  }

  private fillFocus(g: GateSlot) {
    if (this.rules.quiet || this.power.focus > 0) return;
    this.focus = clamp(this.focus + (!g.correct ? -1 : g.question!.again ? FOCUS.retry : 1), 0, FOCUS.need);
    if (this.focus < FOCUS.need) return;
    this.focus = 0;
    this.focusRuns++;
    this.power.focus = FOCUS.duration;
    this.spawner.calm = true;
    this.events.push({ type: 'focus', cleared: this.spawner.clear(this.P + 2, Infinity, this.P) });
  }

  /** Folgen einer Antwort in den besonderen Spielmodi und Ende der Runde. */
  private applyRules(g: GateSlot) {
    const r = this.rules;
    if (this.bossMax > 0) {
      if (g.correct) {
        const damage = bossDamage(this.streak, g.quick);
        this.bossHp = Math.max(0, this.bossHp - damage);
        this.events.push({ type: 'boss-hit', damage, left: this.bossHp / this.bossMax, crit: damage >= BOSS.crit });
        if (this.bossHp === 0) {
          this.events.push({ type: 'boss-down' });
          return this.finish(true);
        }
      } else if (r.wrongCostsLife) {
        this.lives -= 1;
        this.events.push({ type: 'boss-strike', livesLeft: this.lives });
        if (this.lives <= 0) return this.finish(false);
      }
    }
    if (r.treasure && g.correct) {
      const lane = g.chosen;
      const chest: Chest = { id: g.id, s: g.s + CHEST.after, x: LANE_X[lane] + (lane === 0 ? 1 : lane === 2 ? -1 : g.id % 2 ? 1 : -1) * CHEST.side, hasKey: this.keys > 0, state: 'shut' };
      if (chest.hasKey) this.keys--;
      this.chests.push(chest);
      this.events.push({ type: 'chest', chest });
    }
    if (r.goal && this.correct >= r.goal) return this.finish(true);
    if (r.questions && this.answers.length >= r.questions) this.finish(true);
  }

  /** Zeitlupe (Lernmoment, große Serie, knappes Ausweichen): kurz abbremsen, halten, sanft wieder beschleunigen. */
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
    this.momentK = m.why === 'streak' ? k : 0;
    this.nearK = m.why === 'near' ? k : 0;
    if (t >= end + m.back) this.endSlowmo();
  }

  /** Wieder normales Tempo – nach Ablauf und bei allem, was eine Zeitlupe unterbricht. */
  private endSlowmo() {
    this.slowmo = null;
    this.timeScale = 1;
    this.momentK = 0;
    this.nearK = 0;
    this.moment = null;
  }
}
