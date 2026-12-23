// Spielmodi: was sie ausmacht und welche Regeln sie der Simulation geben.
export type ModeId = 'lauf' | 'pruefung' | 'boss' | 'schatz' | 'duell' | 'abenteuer' | 'zeit';

export interface ModeDef {
  id: ModeId;
  name: string;
  /** eine Zeile für die Auswahl */
  tagline: string;
  /** zwei, drei Sätze: So geht’s */
  how: string;
}

export const MODES: readonly ModeDef[] = [
  { id: 'lauf', name: 'Freier Lauf', tagline: 'Drei Leben, so weit du kommst', how: 'Lauf, weich Hindernissen aus und nimm das Tor mit der richtigen Antwort. Drei Leben, kein Ende.' },
  { id: 'abenteuer', name: 'Abenteuer', tagline: 'Etappen durch alle Welten', how: 'Etappe für Etappe durch Stadt und Tempelstadt. Sterne sammeln, neue Bereiche freischalten, am Ende jedes Kapitels wartet ein Wächter.' },
  { id: 'boss', name: 'Boss-Kampf', tagline: 'Richtige Antworten sind deine Angriffe', how: 'Ein Wächter schwebt vor dir her. Jede richtige Antwort trifft ihn – schnelle Antworten und Serien treffen härter. Falsche Antworten kosten dich ein Herz.' },
  { id: 'schatz', name: 'Schatzsuche', tagline: 'Schlüssel sammeln, Truhen öffnen', how: 'Auf der Strecke liegen Schlüssel. Mit Schlüssel und richtiger Antwort öffnet sich die Truhe hinter dem Tor. Ein paar Schätze findest du nur hier.' },
  { id: 'zeit', name: 'Zeitrennen', tagline: 'So viele Treffer wie möglich', how: 'Die Uhr läuft. Jede richtige Antwort zählt, falsche kosten fünf Sekunden. Wer schnell sicher ist, tippt früher los.' },
  { id: 'duell', name: 'Duell', tagline: 'Zu zweit, dieselben Fragen', how: 'Ihr lauft nacheinander dieselben Fragen – am selben Gerät oder über einen Link. Wer mehr richtig hat und besser läuft, gewinnt.' },
  { id: 'pruefung', name: 'Prüfung', tagline: 'Probetest mit Note und Auswertung', how: 'Eine feste Zahl Fragen, keine Hindernisse und keine Lösungen unterwegs. Am Ende gibt es Note, Auswertung und die Themen, die du üben solltest.' },
];

export const mode = (id: string | null | undefined): ModeDef => MODES.find((m) => m.id === id) ?? MODES[0];

/** Rundenlänge im Zeitrennen, wählbar */
export const TIME_CHOICES = [60, 120, 180] as const;
export const EXAM_CHOICES = [10, 15, 20, 30] as const;
export const DUEL_QUESTIONS = 10;
/** Strafe im Zeitrennen in Sekunden */
export const TIME_PENALTY = 5;
