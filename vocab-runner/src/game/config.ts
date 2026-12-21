// Alle Spielwerte an einer Stelle. Längen in Metern (Welteinheiten), Zeiten in Sekunden.
import type { Tempo } from '../vocab/types';

/** x-Mitte der drei Spuren (links, Mitte, rechts). */
export const LANE_X = [-2.5, 0, 2.5] as const;
export const LANE_SPACING = 2.5;

/** Länge eines Weltabschnitts. */
export const CHUNK_LEN = 24;
/** So weit voraus existiert die Welt (Nebel endet kurz davor). */
export const VIEW_AHEAD = 175;
/** So weit voraus werden Hindernisse und Münzen erzeugt. */
export const SPAWN_AHEAD = 140;
/** So weit hinter der Figur bleibt alles stehen (Kamera schaut von hinten). */
export const KEEP_BEHIND = 30;

export const PLAYER = {
  halfW: 0.32,
  halfD: 0.28,
  height: 1.72,
  slideHeight: 0.78,
};

export const MOVE = {
  /** Sprunghöhe der Füße und Dauer eines Sprungs. */
  jumpHeight: 1.5,
  jumpTime: 0.72,
  /** Schnellfall, wenn man in der Luft nach unten wischt. */
  fastFallSpeed: 16,
  slideTime: 0.74,
  /** Spurwechsel: Glättungszeit des kritisch gedämpften Federwegs. */
  laneSmooth: 0.07,
  /** Eingaben kurz vor der Landung werden gemerkt. */
  bufferTime: 0.16,
  landSquash: 0.14,
};

export interface TempoPreset {
  v0: number;
  vmax: number;
  /** Zeitkonstante der Beschleunigung. */
  tau: number;
}

export const TEMPO: Record<Tempo, TempoPreset> = {
  relaxed: { v0: 10.5, vmax: 17, tau: 170 },
  normal: { v0: 12.5, vmax: 21.5, tau: 140 },
  fast: { v0: 14.5, vmax: 25, tau: 110 },
};

export function speedAt(t: number, p: TempoPreset): number {
  return p.v0 + (p.vmax - p.v0) * (1 - Math.exp(-Math.max(0, t) / p.tau));
}

export const QUIZ = {
  /** Frage erscheint so viele Sekunden, bevor man die Tore erreicht. */
  lead: 5.4,
  /** Erste Frage nach … Sekunden (bei Intervall 10). */
  firstAt: 7,
  /** Hindernisfreie Zone vor und nach den Toren (Sekunden bei aktueller Geschwindigkeit). */
  clearBefore: 2.6,
  clearAfter: 2.0,
  /** Lernmoment bei falscher Antwort (Echtzeit). */
  learnHold: 1.25,
  learnSlow: 0.22,
};

export const LIVES = 3;
export const INVULNERABLE_TIME = 2.2;
/** Hindernisfreier Anlauf am Start. */
export const START_CLEAR = 55;

export const SCORE = {
  perMeter: 1,
  coin: 10,
  correct: 150,
  /** Multiplikator nach richtigen Antworten in Folge. */
  multiplierSteps: [0, 2, 4, 6, 9],
};

export function multiplierFor(streak: number): number {
  let m = 1;
  for (let i = 1; i < SCORE.multiplierSteps.length; i++) if (streak >= SCORE.multiplierSteps[i]) m = i + 1;
  return m;
}

// ---------------------------------------------------------------- Power-ups

export type PowerKind = 'magnet' | 'shield' | 'double' | 'boost';
export const POWER_KINDS: readonly PowerKind[] = ['magnet', 'shield', 'double', 'boost'];

export const POWER: Record<PowerKind, { duration: number; weight: number }> = {
  /** Zieht Münzen aus allen Spuren in der Nähe an. */
  magnet: { duration: 10, weight: 0.3 },
  /** Fängt einen Aufprall ab und ist danach verbraucht (sonst nach Ablauf der Zeit). */
  shield: { duration: 30, weight: 0.2 },
  /** Jede Münze zählt doppelt. */
  double: { duration: 15, weight: 0.25 },
  /** Doppelte Punkte (Strecke, Münzen, Antworten). */
  boost: { duration: 12, weight: 0.25 },
};

/** Abstände der Power-ups auf der Strecke (Meter): erstes nach first, danach alle gapMin–gapMax. */
export const POWER_SPAWN = { first: 150, gapMin: 240, gapMax: 420 };
/** Reichweite des Magneten: so weit vor bzw. hinter der Figur, in allen Spuren. */
export const MAGNET_RANGE = { ahead: 8, behind: 1 };
export const POWER_FACTOR = { double: 2, boost: 2 };
/** Nach einem abgefangenen Aufprall kurz keine Treffer (sonst gleich das nächste Hindernis). */
export const SHIELD_GRACE = 0.8;

// ---------------------------------------------------------------- Combos

export interface ComboBonus {
  /** Richtige Antworten in Folge. */
  streak: number;
  /** Stufe 1–3 (für die Stärke der Effekte). */
  level: 1 | 2 | 3;
  points: number;
  coins: number;
}

/** Bonus bei 3, 5 und 10 richtigen Antworten in Folge – danach alle 5 weiteren. */
export function comboBonus(streak: number): ComboBonus | null {
  if (streak === 3) return { streak, level: 1, points: 300, coins: 5 };
  if (streak === 5) return { streak, level: 2, points: 600, coins: 10 };
  if (streak === 10) return { streak, level: 3, points: 1500, coins: 25 };
  if (streak > 10 && streak % 5 === 0) return { streak, level: 3, points: 1000, coins: 15 };
  return null;
}

/** Nächste Combo-Stufe (für die Fortschrittsanzeige). */
export function nextComboAt(streak: number): number {
  if (streak < 3) return 3;
  if (streak < 5) return 5;
  if (streak < 10) return 10;
  return (Math.floor(streak / 5) + 1) * 5;
}

/** Vorige Combo-Stufe (Startpunkt der Fortschrittsanzeige). */
export function prevComboAt(streak: number): number {
  if (streak < 3) return 0;
  if (streak < 5) return 3;
  if (streak < 10) return 5;
  return Math.floor(streak / 5) * 5;
}
