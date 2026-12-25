// Echo der Welt: So antwortet die Umgebung auf den Lauf. Ein Stoß läuft als Ring durch Laub, Staub und Flammen, eine Serie
// weckt Fenster und Laternen auf, ein Schub bringt Wind. Alles ist nur Bild: Dieses Modul liest nichts aus der
// Spielmechanik und schreibt nichts hinein, es bekommt gemeldet, was passiert ist. Ohne Zufall – gleicher Lauf, gleiche Welt.
import { Vector4 } from 'three';
import type { PowerKind } from '../config';
import { clamp, damp } from '../util';

/** So viele Stöße laufen gleichzeitig (steht auch im Shader, STIR_GLSL) */
export const STIRS = 3;
/** Tempo der Front (m/s) und Abklingen (1/s) */
const FRONT = 24;
const FADE = 1.7;

/** Wucht der Stöße; negativ: Es zieht zur Figur hin statt von ihr weg */
export const FORCE = {
  jump: 0.35,
  land: 0.65,
  fastLand: 1.1,
  slide: 0.3,
  near: 0.35,
  smash: 0.8,
  gate: 0.5,
  focus: 1.1,
  moment: 1.7,
  shieldHit: 1.2,
  crash: 0.9,
} as const;
export const POWER_FORCE: Record<PowerKind, number> = { magnet: -1.1, shield: 1.0, double: 0.7, boost: 1.5, hammer: 1.2 };
export const comboForce = (level: number) => 0.6 + 0.25 * clamp(level, 1, 4);

/** Wie wach ist die Welt nach so vielen richtigen Antworten in Folge? 0 … knapp 1 */
export const awakeAt = (streak: number) => (streak <= 0 ? 0 : 1 - Math.exp(-streak / 9));

/** Was der Shader liest: dieselben Objekte stehen in shading.ts */
export const STIR = Array.from({ length: STIRS }, () => new Vector4());
/** Wachheit 0–1, kurzes Aufleuchten 0–1, Fahrtwind 0–1, – */
export const ECHO = new Vector4();

interface Wave {
  x: number;
  z: number;
  r: number;
  k: number;
}

export class Echo {
  private waves: Wave[] = Array.from({ length: STIRS }, () => ({ x: 0, z: 0, r: 0, k: 0 }));
  /** Menge (Einstellung „Effekte“, ruhige Bewegung: 0) */
  amount = 1;
  awake = 0;
  flash = 0;
  wind = 0;

  /** Stoß an einer Stelle der Welt. Der neueste steht vorn: Die Sparfassung zeigt nur ihn. */
  stir(x: number, z: number, k: number) {
    if (!this.amount || !k) return;
    const w = this.waves.pop()!;
    w.x = x;
    w.z = z;
    w.r = 0;
    w.k = k * this.amount;
    this.waves.unshift(w);
  }

  /** Lichter blitzen auf: jede Münze ein wenig, ein Münz-Verdoppler ganz */
  spark(k: number) {
    this.flash = Math.min(1, this.flash + k * this.amount);
  }

  /**
   * @param streak Serie, die gerade gilt (in der Prüfung immer 0: Die Welt verrät nichts)
   * @param boost  Schub 0–1
   */
  update(dt: number, streak: number, boost: number) {
    const want = awakeAt(streak);
    // wach wird sie zügig, ruhig erst nach und nach
    this.awake = damp(this.awake, want, want > this.awake ? 2.2 : 0.7, dt);
    this.flash = Math.max(0, this.flash - dt * 1.5);
    this.wind = damp(this.wind, boost * this.amount, boost ? 3 : 1.3, dt);
    this.waves.forEach((w, i) => {
      w.r += FRONT * dt;
      w.k *= Math.exp(-FADE * dt);
      if (Math.abs(w.k) < 0.012) w.k = 0;
      STIR[i].set(w.x, w.z, w.r, w.k);
    });
    ECHO.set(this.awake, this.flash, this.wind, 0);
  }

  /** Stand für Prüfungen */
  get state() {
    return { awake: this.awake, flash: this.flash, wind: this.wind, waves: this.waves.filter((w) => w.k).length, force: Math.max(...this.waves.map((w) => Math.abs(w.k))) };
  }

  /** Neuer Lauf oder Startbildschirm: Alles ist wieder ruhig. */
  reset() {
    for (const w of this.waves) w.k = 0;
    this.flash = 0;
  }
}
