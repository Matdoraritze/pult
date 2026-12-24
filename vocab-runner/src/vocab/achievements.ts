// Erfolge: Bedingung (Wert ≥ Ziel), Belohnung in Münzen, eigenes Symbol. Rein rechnerisch – gespeichert wird
// in store.ts (profile.achievements: id → Zeitpunkt der Freischaltung).
import { learnDays, levelOf } from '../lernen/stand';
import { STAGES, totalStars } from '../modi/abenteuer';
import { MODES } from '../modi/modi';
import { TREASURES } from '../modi/schaetze';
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
  | 'shirt'
  | 'compass'
  | 'level'
  | 'mask'
  | 'gem'
  | 'exam'
  | 'swords'
  | 'page'
  | 'map'
  | 'sun'
  | 'temple'
  | 'stopwatch'
  | 'bulb'
  | 'globe'
  | 'week'
  | 'crown'
  | 'one'
  | 'helm'
  | 'key'
  | 'stars'
  | 'dice'
  | 'repair'
  | 'peak'
  | 'lens'
  | 'check'
  | 'laurel'
  | 'coinrain'
  | 'nut';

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
  subjects: number;
  level: number;
  bossWins: number;
  chests: number;
  treasures: number;
  exams: number;
  /** beste Note (6, solange keine Prüfung fertig ist) */
  bestGrade: number;
  duels: number;
  stars: number;
  /** Lerntage insgesamt (Pausen zählen nicht dagegen) */
  days: number;
  /** früher falsche Fragen, die jetzt sitzen; schwere Fragen; Fokus-Modus erreicht; Themen „Sicher“ und „Gemeistert“ */
  fixed: number;
  hard: number;
  focus: number;
  safe: number;
  mastered: number;
  worlds: number;
  modes: number;
  bestTimed: number;
  /** eigene Lernmaterialien mit Fragen (ohne Beispiele) */
  materials: number;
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
  focusRuns: number;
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
  { id: 'correct-10', name: 'Guter Start', desc: '10 Fragen richtig beantwortet', icon: 'target', tier: 'bronze', reward: 25, goal: 10, value: (p) => p.correct },
  { id: 'correct-50', name: 'Wissen wächst', desc: '50 Fragen richtig beantwortet', icon: 'books', tier: 'silver', reward: 75, goal: 50, value: (p) => p.correct },
  { id: 'correct-100', name: 'Hundert Treffer', desc: '100 Fragen richtig beantwortet', icon: 'hundred', tier: 'silver', reward: 150, goal: 100, value: (p) => p.correct },
  { id: 'correct-500', name: 'Wissensprofi', desc: '500 Fragen richtig beantwortet', icon: 'cap', tier: 'gold', reward: 400, goal: 500, value: (p) => p.correct },
  { id: 'streak-3', name: 'Dreierserie', desc: '3 richtige Antworten in Folge', icon: 'flame', tier: 'bronze', reward: 20, goal: 3, value: (p) => p.bestStreak },
  { id: 'streak-10', name: 'In Serie', desc: '10 richtige Antworten in Folge', icon: 'flames', tier: 'silver', reward: 150, goal: 10, value: (p) => p.bestStreak },
  { id: 'streak-20', name: 'Unaufhaltsam', desc: '20 richtige Antworten in Folge', icon: 'rocket', tier: 'gold', reward: 300, goal: 20, value: (p) => p.bestStreak },
  { id: 'streak-15', name: 'Goldregen', desc: '15 richtige Antworten in Folge', icon: 'coinrain', tier: 'silver', reward: 200, goal: 15, value: (p) => p.bestStreak },
  { id: 'fixed-10', name: 'Aus Fehlern gelernt', desc: '10 früher falsche Fragen richtig beantwortet', icon: 'repair', tier: 'silver', reward: 100, goal: 10, value: (p) => p.fixed },
  { id: 'fixed-50', name: 'Umgelernt', desc: '50 früher falsche Fragen richtig beantwortet', icon: 'peak', tier: 'gold', reward: 300, goal: 50, value: (p) => p.fixed },
  { id: 'hard-25', name: 'Harte Nüsse', desc: '25 schwere Fragen richtig beantwortet', icon: 'nut', tier: 'silver', reward: 150, goal: 25, value: (p) => p.hard },
  { id: 'focus-1', name: 'Ganz bei der Sache', desc: 'Den Fokus-Modus erreicht', icon: 'lens', tier: 'bronze', reward: 50, goal: 1, value: (p) => p.focus },
  { id: 'safe-1', name: 'Das sitzt', desc: 'Ein Thema bis „Sicher“ gelernt', icon: 'check', tier: 'silver', reward: 75, goal: 1, value: (p) => p.safe },
  { id: 'mastered-3', name: 'Meisterklasse', desc: '3 Themen gemeistert', icon: 'laurel', tier: 'gold', reward: 400, goal: 3, value: (p) => p.mastered },
  { id: 'coins-1000', name: 'Münzsammler', desc: 'Insgesamt 1.000 Münzen gesammelt', icon: 'coins', tier: 'silver', reward: 100, goal: 1000, value: (p) => p.coinsCollected },
  { id: 'coins-10000', name: 'Schatzmeister', desc: 'Insgesamt 10.000 Münzen gesammelt', icon: 'chest', tier: 'gold', reward: 500, goal: 10000, value: (p) => p.coinsCollected },
  { id: 'power-1', name: 'Aufgeladen', desc: 'Das erste Power-up eingesammelt', icon: 'bolt', tier: 'bronze', reward: 25, goal: 1, value: (p) => p.powerups },
  { id: 'power-all', name: 'Werkzeugkasten', desc: 'Vier verschiedene Power-ups eingesammelt', icon: 'grid', tier: 'silver', reward: 100, goal: 4, value: (p) => p.powerKinds.length },
  { id: 'shield-1', name: 'Gerade noch', desc: 'Der Schild hat einen Aufprall abgefangen', icon: 'shield', tier: 'bronze', reward: 50, goal: 1, value: (p) => p.shieldSaves },
  { id: 'score-10000', name: 'Fünfstellig', desc: '10.000 Punkte in einer Runde', icon: 'star', tier: 'silver', reward: 100, goal: 10000, value: (p) => p.highscore },
  { id: 'score-50000', name: 'Rekordjagd', desc: '50.000 Punkte in einer Runde', icon: 'trophy', tier: 'gold', reward: 300, goal: 50000, value: (p) => p.highscore },
  { id: 'distance-1000', name: 'Langstrecke', desc: '1.000 Meter in einer Runde', icon: 'flag', tier: 'silver', reward: 75, goal: 1000, value: (p) => p.bestDistance },
  { id: 'marathon', name: 'Marathon', desc: 'Insgesamt 42,2 Kilometer gelaufen', icon: 'medal', tier: 'gold', reward: 300, goal: 42195, value: (p) => p.totalDistance },
  { id: 'games-10', name: 'Stammgast', desc: '10 Runden gespielt', icon: 'calendar', tier: 'bronze', reward: 50, goal: 10, value: (p) => p.gamesPlayed },
  { id: 'character-1', name: 'Neuer Look', desc: 'Eine weitere Figur freigeschaltet', icon: 'shirt', tier: 'bronze', reward: 25, goal: 1, value: (p) => p.characters - 1 },
  { id: 'correct-1000', name: 'Tausendsassa', desc: '1.000 Fragen richtig beantwortet', icon: 'bulb', tier: 'gold', reward: 600, goal: 1000, value: (p) => p.correct },
  { id: 'subjects-3', name: 'Vielseitig', desc: 'Fragen aus 3 Fächern beantwortet', icon: 'compass', tier: 'bronze', reward: 50, goal: 3, value: (p) => p.subjects },
  { id: 'subjects-6', name: 'Rundum gebildet', desc: 'Fragen aus allen 6 Fächern beantwortet', icon: 'globe', tier: 'gold', reward: 250, goal: 6, value: (p) => p.subjects },
  { id: 'material-1', name: 'Eigener Stoff', desc: 'Aus eigenen Seiten Fragen gemacht', icon: 'page', tier: 'silver', reward: 100, goal: 1, value: (p) => p.materials },
  { id: 'days-3', name: 'Dranbleiben', desc: 'An 3 Tagen gelernt – egal, wann', icon: 'sun', tier: 'bronze', reward: 60, goal: 3, value: (p) => p.days },
  { id: 'days-7', name: 'Sieben Lerntage', desc: 'An 7 Tagen gelernt – Pausen sind erlaubt', icon: 'week', tier: 'gold', reward: 250, goal: 7, value: (p) => p.days },
  { id: 'level-5', name: 'Aufsteiger', desc: 'Level 5 erreicht', icon: 'level', tier: 'silver', reward: 100, goal: 5, value: (p) => p.level },
  { id: 'level-10', name: 'Zweistellig', desc: 'Level 10 erreicht', icon: 'crown', tier: 'gold', reward: 250, goal: 10, value: (p) => p.level },
  { id: 'exam-1', name: 'Prüfling', desc: 'Eine Prüfung bis zum Ende geschrieben', icon: 'exam', tier: 'bronze', reward: 50, goal: 1, value: (p) => p.exams },
  { id: 'exam-top', name: 'Glatte Eins', desc: 'Eine Prüfung mit der Note 1 bestanden', icon: 'one', tier: 'gold', reward: 300, goal: 1, value: (p) => (p.exams && p.bestGrade === 1 ? 1 : 0) },
  { id: 'boss-1', name: 'Wächterbezwinger', desc: 'Den ersten Wächter besiegt', icon: 'mask', tier: 'silver', reward: 100, goal: 1, value: (p) => p.bossWins },
  { id: 'boss-10', name: 'Unbeugsam', desc: '10 Wächter besiegt', icon: 'helm', tier: 'gold', reward: 350, goal: 10, value: (p) => p.bossWins },
  { id: 'chests-10', name: 'Truhenknacker', desc: '10 Truhen geöffnet', icon: 'key', tier: 'silver', reward: 100, goal: 10, value: (p) => p.chests },
  { id: 'treasures-all', name: 'Volle Schatzkammer', desc: 'Jeden Schatz einmal gefunden', icon: 'gem', tier: 'gold', reward: 600, goal: TREASURES.length, value: (p) => p.treasures },
  { id: 'time-10', name: 'Auf die Sekunde', desc: '10 Richtige in einem Zeitrennen', icon: 'stopwatch', tier: 'silver', reward: 100, goal: 10, value: (p) => p.bestTimed },
  { id: 'duel-1', name: 'Handschlag', desc: 'Ein Duell gespielt', icon: 'swords', tier: 'bronze', reward: 50, goal: 1, value: (p) => p.duels },
  { id: 'world-2', name: 'Hinter dem letzten Tunnel', desc: 'Die Versunkene Tempelstadt entdeckt', icon: 'temple', tier: 'silver', reward: 75, goal: 2, value: (p) => p.worlds },
  { id: 'stars-24', name: 'Kartenleser', desc: '24 Sterne im Abenteuer', icon: 'map', tier: 'silver', reward: 200, goal: 24, value: (p) => p.stars },
  { id: 'stars-all', name: 'Die ganze Karte', desc: 'Alle Sterne im Abenteuer', icon: 'stars', tier: 'gold', reward: 600, goal: STAGES.length * 3, value: (p) => p.stars },
  { id: 'modes-all', name: 'Alles ausprobiert', desc: 'Jeden Spielmodus einmal gespielt', icon: 'dice', tier: 'silver', reward: 150, goal: MODES.length, value: (p) => p.modes },
];

export function achievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

export function progressOf(p: Profile, run?: RunProgress, materials = 0): Progress {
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
    subjects: p.subjects.length,
    level: levelOf(p.xp),
    bossWins: p.bossWins,
    chests: p.chests,
    treasures: TREASURES.filter((t) => p.treasures[t.id]).length,
    exams: p.exams.length,
    bestGrade: p.exams.reduce((n, e) => Math.min(n, e.grade), 6),
    duels: p.duels,
    stars: totalStars(p.adventure),
    days: learnDays(p.days),
    fixed: p.fixed,
    hard: p.hard,
    focus: p.focusRuns + (run?.focusRuns ?? 0),
    safe: Object.values(p.topics).filter((t) => (t.goal ?? 0) >= 2).length,
    mastered: Object.values(p.topics).filter((t) => t.goal === 3).length,
    worlds: p.worlds.length,
    modes: p.modes.length,
    bestTimed: Object.entries(p.bests).reduce((n, [k, v]) => (k.startsWith('zeit.') ? Math.max(n, v) : n), 0),
    materials,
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
