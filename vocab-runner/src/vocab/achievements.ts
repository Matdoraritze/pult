// Erfolge: Bedingung (Wert ≥ Ziel), Belohnung in Münzen, eigenes Symbol. Rein rechnerisch – gespeichert wird
// in store.ts (profile.achievements: id → Zeitpunkt der Freischaltung).
import type { Profile } from './types';

export type Tier = 'bronze' | 'silver' | 'gold';
export type BadgeIcon =
  | 'target'
  | 'books'
  | 'hundred'
  | 'cap'
  | 'flame'
  | 'flames'
  | 'rocket'
  | 'coins'
  | 'chest'
  | 'bolt'
  | 'grid'
  | 'shield'
  | 'star'
  | 'trophy'
  | 'flag'
  | 'medal'
  | 'calendar'
  | 'shirt';

/** Gesamtstand, gegen den die Erfolge geprüft werden. */
export interface Progress {
  correct: number;
  coinsCollected: number;
  gamesPlayed: number;
  bestStreak: number;
  highscore: number;
  bestDistance: number;
  totalDistance: number;
  powerups: number;
  powerKinds: string[];
  shieldSaves: number;
  combos: number;
  characters: number;
}

/** Was in der laufenden Runde schon passiert ist (noch nicht im Profil verbucht). */
export interface RunProgress {
  coins: number;
  distance: number;
  score: number;
  bestStreak: number;
  powerups: number;
  powerKinds: string[];
  shieldSaves: number;
  combos: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: BadgeIcon;
  tier: Tier;
  /** Münzen als Belohnung. */
  reward: number;
  goal: number;
  value(p: Progress): number;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'correct-10', name: 'Guter Start', desc: '10 Vokabeln richtig beantwortet', icon: 'target', tier: 'bronze', reward: 25, goal: 10, value: (p) => p.correct },
  { id: 'correct-50', name: 'Wortschatz wächst', desc: '50 Vokabeln richtig beantwortet', icon: 'books', tier: 'silver', reward: 75, goal: 50, value: (p) => p.correct },
  { id: 'correct-100', name: 'Hundert Treffer', desc: '100 Vokabeln richtig beantwortet', icon: 'hundred', tier: 'silver', reward: 150, goal: 100, value: (p) => p.correct },
  { id: 'correct-500', name: 'Vokabel-Profi', desc: '500 Vokabeln richtig beantwortet', icon: 'cap', tier: 'gold', reward: 400, goal: 500, value: (p) => p.correct },
  { id: 'streak-3', name: 'Erste Combo', desc: '3 richtige Antworten in Folge', icon: 'flame', tier: 'bronze', reward: 20, goal: 3, value: (p) => p.bestStreak },
  { id: 'streak-10', name: 'In Serie', desc: '10 richtige Antworten in Folge', icon: 'flames', tier: 'silver', reward: 150, goal: 10, value: (p) => p.bestStreak },
  { id: 'streak-20', name: 'Unaufhaltsam', desc: '20 richtige Antworten in Folge', icon: 'rocket', tier: 'gold', reward: 300, goal: 20, value: (p) => p.bestStreak },
  { id: 'coins-1000', name: 'Münzsammler', desc: 'Insgesamt 1.000 Münzen gesammelt', icon: 'coins', tier: 'silver', reward: 100, goal: 1000, value: (p) => p.coinsCollected },
  { id: 'coins-10000', name: 'Schatzmeister', desc: 'Insgesamt 10.000 Münzen gesammelt', icon: 'chest', tier: 'gold', reward: 500, goal: 10000, value: (p) => p.coinsCollected },
  { id: 'power-1', name: 'Aufgeladen', desc: 'Das erste Power-up eingesammelt', icon: 'bolt', tier: 'bronze', reward: 25, goal: 1, value: (p) => p.powerups },
  { id: 'power-all', name: 'Werkzeugkasten', desc: 'Alle vier Power-up-Arten eingesammelt', icon: 'grid', tier: 'silver', reward: 100, goal: 4, value: (p) => p.powerKinds.length },
  { id: 'shield-1', name: 'Gerade noch', desc: 'Der Schild hat einen Aufprall abgefangen', icon: 'shield', tier: 'bronze', reward: 50, goal: 1, value: (p) => p.shieldSaves },
  { id: 'score-10000', name: 'Fünfstellig', desc: '10.000 Punkte in einer Runde', icon: 'star', tier: 'silver', reward: 100, goal: 10000, value: (p) => p.highscore },
  { id: 'score-50000', name: 'Rekordjagd', desc: '50.000 Punkte in einer Runde', icon: 'trophy', tier: 'gold', reward: 300, goal: 50000, value: (p) => p.highscore },
  { id: 'distance-1000', name: 'Langstrecke', desc: '1.000 Meter in einer Runde', icon: 'flag', tier: 'silver', reward: 75, goal: 1000, value: (p) => p.bestDistance },
  { id: 'marathon', name: 'Marathon', desc: 'Insgesamt 42,2 Kilometer gelaufen', icon: 'medal', tier: 'gold', reward: 300, goal: 42195, value: (p) => p.totalDistance },
  { id: 'games-10', name: 'Stammgast', desc: '10 Runden gespielt', icon: 'calendar', tier: 'bronze', reward: 50, goal: 10, value: (p) => p.gamesPlayed },
  { id: 'character-1', name: 'Neuer Look', desc: 'Eine weitere Figur freigeschaltet', icon: 'shirt', tier: 'bronze', reward: 25, goal: 1, value: (p) => p.characters - 1 },
];

export function achievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

export function progressOf(p: Profile, run?: RunProgress): Progress {
  const kinds = new Set(p.powerKinds);
  for (const k of run?.powerKinds ?? []) kinds.add(k);
  return {
    // richtige Antworten zählt das Profil schon während der Runde mit (recordAnswer)
    correct: p.correct,
    coinsCollected: p.coinsCollected + (run?.coins ?? 0),
    gamesPlayed: p.gamesPlayed,
    bestStreak: Math.max(p.bestStreak, run?.bestStreak ?? 0),
    highscore: Math.max(p.highscore, run?.score ?? 0),
    bestDistance: Math.max(p.bestDistance, run?.distance ?? 0),
    totalDistance: p.totalDistance + (run?.distance ?? 0),
    powerups: p.powerups + (run?.powerups ?? 0),
    powerKinds: [...kinds],
    shieldSaves: p.shieldSaves + (run?.shieldSaves ?? 0),
    combos: p.combos + (run?.combos ?? 0),
    characters: p.characters.length,
  };
}

/** Erfolge, deren Bedingung erfüllt ist, die aber noch nicht freigeschaltet sind. */
export function newlyReached(p: Profile, prog: Progress): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !p.achievements[a.id] && a.value(prog) >= a.goal);
}

/** Fortschritt 0–1 für die Anzeige. */
export function fraction(a: AchievementDef, prog: Progress): number {
  return Math.max(0, Math.min(1, a.value(prog) / a.goal));
}
