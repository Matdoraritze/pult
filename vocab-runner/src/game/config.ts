// Alle Spielwerte an einer Stelle. Längen in Metern (Welteinheiten), Zeiten in Sekunden.
import type { Tempo } from '../vocab/types';

/** x-Mitte der drei Spuren (links, Mitte, rechts). */
export const LANE_X = [-2.5, 0, 2.5] as const;
export const LANE_SPACING = 2.5;

/** Länge eines Weltabschnitts. */
export const CHUNK_LEN = 24;
/** Leuchten der Straßenlaternen: über der Sichtlinie Kamera → Antworttafeln, damit sie nie vor den Wörtern hängen. */
export const STREET_LAMP = { x: 3.7, y: 6.75 } as const;
/** Abstand der Häuserzeilen von der Mitte (m): So weit weg stehen sie auch im Spiegelbild der Pfützen */
export const FACADE = 7.95;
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

/** Strecke nach t Sekunden ungestörtem Lauf (Fläche unter speedAt). */
export function distanceAt(t: number, p: TempoPreset): number {
  return p.vmax * t - (p.vmax - p.v0) * p.tau * (1 - Math.exp(-t / p.tau));
}

/** Umkehrung: Wann käme ein ungestörter Lauf bei s an? Hängt nur von s ab – so entsteht aus einer Zahl immer dieselbe Strecke. */
export function timeAt(s: number, p: TempoPreset): number {
  if (s <= 0) return 0;
  let t = s / p.v0;
  for (let i = 0; i < 12; i++) {
    const d = (distanceAt(t, p) - s) / speedAt(t, p);
    t -= d;
    if (Math.abs(d) < 1e-9) break;
  }
  return t;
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

/** Überlegungsphase: Die Figur bremst, bleibt vor den Toren stehen und läuft auf ein Tippen (oder von selbst) weiter. */
export const THINK = {
  /** so weit vor den Toren bleibt sie stehen (m) */
  stop: 9.5,
  /** Bremsweg: Tempo = k · Abstand^p. Die Verzögerung nimmt dabei bis zum Stand stetig ab – kein Ruck am Ende. */
  k: 4.2,
  p: 0.62,
  /** Die Frage erscheint so viele Sekunden, bevor das Bremsen beginnt. */
  lead: 0.55,
  /** Anlaufen nach dem Tippen bzw. von selbst (Sekunden bis volles Tempo) – von selbst bleibt Zeit, die Spur zu wechseln */
  goTap: 0.55,
  goAuto: 1.05,
};

/** Strecke, auf der sie aus dem Tempo v zum Stehen kommt */
export const brakeDistance = (v: number) => (v / THINK.k) ** (1 / THINK.p);

/** Regeln einer Runde. Ohne Angaben: freier Lauf mit drei Leben. */
export interface RunRules {
  /** Infinity = Stürze kosten nichts */
  lives?: number;
  /** Eine falsche Antwort kostet ein Leben (Boss) */
  wrongCostsLife?: boolean;
  /** Die Runde endet nach so vielen Fragen … */
  questions?: number;
  /** … nach so vielen Sekunden (die Uhr läuft auch beim Überlegen) … */
  seconds?: number;
  /** … oder ist geschafft nach so vielen richtigen Antworten */
  goal?: number;
  /** … bzw. so vielen geöffneten Truhen */
  chests?: number;
  /** Zeitstrafe für eine falsche Antwort (s) */
  penalty?: number;
  /** Lebenskraft des Wächters */
  boss?: number;
  /** Schlüssel auf der Strecke, Truhen hinter den Toren */
  treasure?: boolean;
  /** Keine Hindernisse, Münzen und Power-ups (Prüfung) */
  quiet?: boolean;
  /** Nicht zeigen, ob eine Antwort stimmt (Prüfung) */
  secret?: boolean;
  /** Serien nicht feiern (Einstellung): keine Zeitlupe bei zehn in Folge. Punkte und Münzen bleiben gleich. */
  plain?: boolean;
}

/** Schaden am Wächter: Grundwert, Zuschlag je Antwort in Folge und für schnelles Antworten. */
export const BOSS = { hit: 10, streak: 2, streakMax: 5, quick: 8, /** ab diesem Schaden ist es ein Volltreffer */ crit: 22 };

export function bossDamage(streak: number, quick: number): number {
  return Math.round(BOSS.hit + BOSS.streak * Math.min(BOSS.streakMax, Math.max(0, streak - 1)) + BOSS.quick * Math.min(1, Math.max(0, quick)));
}

/** Truhen: so weit hinter dem Tor, neben der gewählten Spur; sie öffnet sich im Vorbeilaufen. */
export const CHEST = { after: 15, side: 1.25, open: 7 };
/** Am Ziel: Auslaufen und Jubeln, bevor die Auswertung kommt (s) */
export const FINISH_TIME = 2.1;

export const LIVES = 3;
export const INVULNERABLE_TIME = 2.2;
/** Hindernisfreier Anlauf am Start. */
export const START_CLEAR = 55;

export const SCORE = {
  perMeter: 1,
  coin: 10,
  correct: 150,
  /** zerschlagene Kiste (dazu SMASH.coins Münzen) */
  smash: 25,
  /** Multiplikator nach richtigen Antworten in Folge. */
  multiplierSteps: [0, 2, 4, 6, 9],
};

export function multiplierFor(streak: number): number {
  let m = 1;
  for (let i = 1; i < SCORE.multiplierSteps.length; i++) if (streak >= SCORE.multiplierSteps[i]) m = i + 1;
  return m;
}

// ---------------------------------------------------------------- Power-ups

export type PowerKind = 'magnet' | 'shield' | 'double' | 'boost' | 'hammer';
export const POWER_KINDS: readonly PowerKind[] = ['magnet', 'shield', 'double', 'boost', 'hammer'];
/** Alles, was eine Restzeit hat: Power-ups von der Strecke und der Fokus-Modus, den man sich mit richtigen Antworten verdient */
export type EffectKind = PowerKind | 'focus';
export const EFFECT_KINDS: readonly EffectKind[] = [...POWER_KINDS, 'focus'];

export const POWER: Record<PowerKind, { duration: number; weight: number }> = {
  /** Zieht Münzen aus allen Spuren in der Nähe an. */
  magnet: { duration: 10, weight: 0.3 },
  /** Fängt einen Aufprall ab und ist danach verbraucht (sonst nach Ablauf der Zeit). */
  shield: { duration: 30, weight: 0.2 },
  /** Jede Münze zählt doppelt. */
  double: { duration: 15, weight: 0.25 },
  /** Geschwindigkeitsboost: schneller laufen und doppelte Punkte (Strecke, Münzen, Antworten). */
  boost: { duration: 12, weight: 0.25 },
  /** Zerschlägt Kisten und Krüge, die sonst wie jedes Hindernis im Weg stehen. Alles andere bleibt hart. */
  hammer: { duration: 12, weight: 0.22 },
};

/** Zerbrechliches: Münzen je Stück und so viele Sekunden hinter einem Hammer steht mehr davon herum. */
export const SMASH = { coins: 2, rich: 11 };

/** So wirkt der Geschwindigkeitsboost. */
export const BOOST = {
  /** Tempo während des Boosts und zusätzlicher Antritt am Anfang (klingt ab) */
  pace: 1.25,
  burst: 0.35,
  burstTime: 0.45,
  /** Steht eine Frage im Raum, läuft die Figur fast normal: Die Antworten bleiben genauso lange lesbar. */
  asked: 1.04,
  /** Schneller wird niemand (m/s) – sonst bliebe spät im Lauf zu wenig Zeit zum Ausweichen */
  limit: 27.5,
  /** Glättung beim Anziehen und beim Nachlassen (Sekunden) */
  rise: 0.18,
  fall: 0.45,
};

/** Abstände der Power-ups auf der Strecke (Meter): erstes nach first, danach alle gapMin–gapMax. */
export const POWER_SPAWN = { first: 150, gapMin: 240, gapMax: 420 };
/** Reichweite des Magneten: so weit vor bzw. hinter der Figur, in allen Spuren. */
export const MAGNET_RANGE = { ahead: 8, behind: 1 };
export const POWER_FACTOR = { double: 2, boost: 2, focus: 2 };
/** Nach einem abgefangenen Aufprall kurz keine Treffer (sonst gleich das nächste Hindernis). */
export const SHIELD_GRACE = 0.8;

/**
 * Fokus-Modus: Jede richtige Antwort füllt ein Feld, eine falsche leert nur eines – niemand fängt von vorn an. Sind alle
 * voll, ist die Bahn eine Weile frei von Hindernissen und Punkte zählen doppelt. Auf Fragen und Überlegungszeit hat er
 * keinen Einfluss; die Uhr steht, solange die Figur vor den Toren wartet.
 */
export const FOCUS = { need: 5, duration: 18, retry: 2 };

/** Goldregen nach 15 in Folge: so weit hinter dem Tor beginnt er, so lang ist er (m) */
export const GOLD_RAIN = { after: 6, length: 62, spacing: 2.4 };

// ---------------------------------------------------------------- Combos

export interface ComboBonus {
  /** Richtige Antworten in Folge. */
  streak: number;
  /** Stufe 1–4 (für die Stärke der Effekte): Start, besonders, spektakulär, Goldregen */
  level: 1 | 2 | 3 | 4;
  points: number;
  coins: number;
}

/** Bonus bei 3, 5, 10 und 15 richtigen Antworten in Folge (dieselben Stufen wie im Quiz) – danach alle 5 weiteren. */
export function comboBonus(streak: number): ComboBonus | null {
  if (streak === 3) return { streak, level: 1, points: 150, coins: 3 };
  if (streak === 5) return { streak, level: 2, points: 600, coins: 10 };
  if (streak === 10) return { streak, level: 3, points: 1500, coins: 25 };
  if (streak === 15) return { streak, level: 4, points: 2000, coins: 40 };
  if (streak > 15 && streak % 5 === 0) return { streak, level: 3, points: 1000, coins: 15 };
  return null;
}

/** Zeitlupe nach einer großen Serie. Zeiten in echten Sekunden. */
export interface StreakMoment {
  streak: number;
  /** 1 = zehn in Folge, 2 = zwanzig (größer), 3 = dreißig und mehr (besondere Belohnung) */
  stage: 1 | 2 | 3;
  /** so langsam läuft das Spiel (1 = normal) */
  slow: number;
  /** so lange bleibt es langsam (dazu kommen Abbremsen und Anlaufen) */
  hold: number;
}

/** Selten, damit es etwas Besonderes bleibt: bei 10, 20 und 30, danach nur noch alle 50. */
export function streakMoment(streak: number): StreakMoment | null {
  if (streak === 10) return { streak, stage: 1, slow: 0.3, hold: 0.85 };
  if (streak === 20) return { streak, stage: 2, slow: 0.26, hold: 1.05 };
  if (streak === 30 || (streak > 30 && streak % 50 === 0)) return { streak, stage: 3, slow: 0.22, hold: 1.3 };
  return null;
}

/** Zeitlupe: erst ist die Figur ein Stück durch das Tor, dann bremst die Zeit sanft und läuft sanft wieder an. */
export const SLOWMO = { delay: 0.22, ease: 0.22, back: 0.7, steer: 0.72 };

/**
 * Knapp ausgewichen: Spätestens so viele Sekunden, bevor das Hindernis da war, ist die Figur aus dem Weg gewesen
 * (Spurwechsel), abgesprungen oder gerutscht. Alles darüber ist ganz normales Ausweichen.
 * Darauf folgt eine sehr kurze Zeitlupe (Zeiten in echten Sekunden), höchstens alle „every“ Sekunden.
 */
export const NEAR = { side: 0.16, jump: 0.2, slide: 0.13, every: 8, slow: 0.42, ease: 0.07, hold: 0.26, back: 0.42 };

/** Nächste Combo-Stufe (für die Fortschrittsanzeige). */
export function nextComboAt(streak: number): number {
  if (streak < 3) return 3;
  if (streak < 5) return 5;
  return (Math.floor(streak / 5) + 1) * 5;
}

/** Vorige Combo-Stufe (Startpunkt der Fortschrittsanzeige). */
export function prevComboAt(streak: number): number {
  if (streak < 3) return 0;
  if (streak < 5) return 3;
  return Math.floor(streak / 5) * 5;
}
