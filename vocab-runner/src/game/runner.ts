// Bewegung der Spielfigur – reine Logik ohne Grafik (testbar).
// Spurwechsel über eine kritisch gedämpfte Feder, Sprung als Wurfparabel, Rutschen mit fester Dauer,
// Eingabepuffer kurz vor der Landung, Schnellfall durch Wischen nach unten in der Luft.
import { LANE_X, MOVE, PLAYER } from './config';
import { clamp, smoothDamp } from './util';

export type Action = 'left' | 'right' | 'jump' | 'slide';
export type RunnerEvent = 'lane' | 'edge' | 'jump' | 'land' | 'slide' | 'bump';

const G = (8 * MOVE.jumpHeight) / (MOVE.jumpTime * MOVE.jumpTime);
const V0 = (4 * MOVE.jumpHeight) / MOVE.jumpTime;

export class Runner {
  /** Zielspur 0–2. */
  lane = 1;
  /** Spur vor dem letzten Wechsel (für das Zurückprallen nach seitlichem Anstoßen). */
  fromLane = 1;
  x: number = LANE_X[1];
  vx = 0;
  y = 0;
  vy = 0;
  airborne = false;
  fastFall = false;
  slideLeft = 0;
  /** Zeit seit Sprungbeginn bzw. seit der Landung (für Animationen). */
  airTime = 0;
  groundTime = 1;
  stumble = 0;
  private buffered: { a: Action; t: number } | null = null;
  readonly events: RunnerEvent[] = [];

  reset(lane = 1) {
    this.lane = this.fromLane = lane;
    this.x = LANE_X[lane];
    this.vx = this.y = this.vy = 0;
    this.airborne = this.fastFall = false;
    this.slideLeft = this.stumble = 0;
    this.airTime = 0;
    this.groundTime = 1;
    this.buffered = null;
    this.events.length = 0;
  }

  get sliding() {
    return this.slideLeft > 0 && !this.airborne;
  }

  /** Höhe der Trefferbox. */
  get height() {
    return this.sliding ? PLAYER.slideHeight : PLAYER.height;
  }

  /** Spur, die der aktuellen x-Position am nächsten liegt. */
  get nearestLane() {
    let best = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(this.x - LANE_X[i]) < Math.abs(this.x - LANE_X[best])) best = i;
    return best;
  }

  input(a: Action) {
    if (a === 'left' || a === 'right') this.changeLane(a === 'left' ? -1 : 1);
    else if (a === 'jump') {
      if (!this.jump()) this.buffered = { a, t: MOVE.bufferTime };
    } else this.slide();
  }

  private changeLane(dir: -1 | 1) {
    const next = clamp(this.lane + dir, 0, 2);
    if (next === this.lane) {
      this.events.push('edge');
      return;
    }
    this.fromLane = this.lane;
    this.lane = next;
    this.events.push('lane');
  }

  private jump(): boolean {
    if (this.airborne) return false;
    this.slideLeft = 0;
    this.vy = V0;
    this.airborne = true;
    this.fastFall = false;
    this.airTime = 0;
    this.events.push('jump');
    return true;
  }

  private slide() {
    if (this.airborne) {
      // in der Luft: schnell nach unten, dann direkt rutschen
      this.fastFall = true;
      this.vy = Math.min(this.vy, -MOVE.fastFallSpeed);
      this.buffered = { a: 'slide', t: 0.45 };
      return;
    }
    this.slideLeft = MOVE.slideTime;
    this.events.push('slide');
  }

  /** Nach seitlichem Anstoßen zurück in die vorige Spur. */
  bounceBack() {
    const back = this.fromLane;
    this.fromLane = this.lane;
    this.lane = back;
    this.vx *= -0.35;
    this.stumble = 0.5;
    this.events.push('bump');
  }

  /** @param steer Zeitschritt für den Spurwechsel – in Zeitlupe größer als dt, damit die Steuerung direkt bleibt */
  update(dt: number, steer = dt) {
    [this.x, this.vx] = smoothDamp(this.x, LANE_X[this.lane], this.vx, MOVE.laneSmooth, steer);
    if (this.stumble > 0) this.stumble = Math.max(0, this.stumble - dt);

    if (this.airborne) {
      this.airTime += dt;
      this.vy -= G * (this.fastFall ? 2.4 : 1) * dt;
      this.y += this.vy * dt;
      // nur im Fallen: Ein Bild ohne vergangene Zeit darf einen eben begonnenen Sprung nicht gleich wieder beenden
      if (this.y <= 0 && this.vy <= 0) {
        this.y = 0;
        this.vy = 0;
        this.airborne = false;
        this.fastFall = false;
        this.groundTime = 0;
        this.events.push('land');
        const b = this.buffered;
        this.buffered = null;
        if (b && b.t > 0) {
          if (b.a === 'jump') this.jump();
          else if (b.a === 'slide') {
            this.slideLeft = MOVE.slideTime;
            this.events.push('slide');
          }
        }
      }
    } else {
      this.groundTime += dt;
      if (this.slideLeft > 0) this.slideLeft = Math.max(0, this.slideLeft - dt);
    }
    if (this.buffered) {
      this.buffered.t -= dt;
      if (this.buffered.t <= 0) this.buffered = null;
    }
  }
}

export const JUMP_GRAVITY = G;
export const JUMP_VELOCITY = V0;
