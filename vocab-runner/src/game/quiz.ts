// Zeitplan der Vokabelfragen – reine Logik.
// Tore werden im Voraus entlang der Strecke eingeplant (damit dort keine Hindernisse entstehen).
// Abstand zweier Tore = Geschwindigkeit × Intervall → die Fragen erscheinen etwa alle „Intervall“ Sekunden.

export interface Question {
  /** Fragetext, z. B. „Was bedeutet das englische Wort“. */
  caption: string;
  /** Gefragtes Wort, z. B. „knowledge“. */
  prompt: string;
  /** Drei Antworten: links, Mitte, rechts. */
  answers: string[];
  correctIndex: number;
  /** Sprache der Antworten und des gefragten Wortes, z. B. „de“ (für die Worttrennung). */
  lang?: string;
  promptLang?: string;
  /** Zweite Chance: Diese Frage ging in derselben Runde schon einmal daneben */
  again?: boolean;
  /** Beliebige Zusatzdaten des Anbieters (Listen-/Eintrags-ID …). */
  meta?: unknown;
}

export interface QuizProvider {
  next(): Question | null;
  answered(q: Question, chosenIndex: number, correct: boolean): void;
}

export type GateState = 'planned' | 'armed' | 'asked' | 'passed';

export interface GateSlot {
  id: number;
  s: number;
  /** Geschwindigkeit, mit der die Sperrzone berechnet wurde. */
  v: number;
  state: GateState;
  question: Question | null;
  chosen: number;
  correct: boolean;
  /** Überlegungsphase: noch nicht dort, die Figur steht, sie läuft weiter */
  hold: 'ahead' | 'waiting' | 'done';
  /** Anteil der Überlegungszeit, der beim Loslaufen übrig war (0–1) */
  quick: number;
}

export interface QuizTiming {
  interval: number;
  lead: number;
  firstAt: number;
  clearBefore: number;
  clearAfter: number;
}

export class QuizPlan {
  gates: GateSlot[] = [];
  private nextId = 1;

  constructor(
    private timing: QuizTiming,
    /** Erwartete Position nach t Sekunden Laufzeit (für das erste Tor). */
    private sAtTime: (t: number) => number,
    /** Erwartete Geschwindigkeit bei Position s. */
    private speedAtS: (s: number) => number,
  ) {}

  /** Plant Tore bis mindestens upTo. */
  ensure(upTo: number) {
    let guard = 0;
    while (guard++ < 50) {
      const last = this.gates[this.gates.length - 1];
      if (last && last.s > upTo) return;
      const s = last ? last.s + this.speedAtS(last.s) * this.timing.interval : this.sAtTime(this.timing.firstAt + this.timing.lead);
      const v = this.speedAtS(s);
      this.gates.push({ id: this.nextId++, s, v, state: 'planned', question: null, chosen: -1, correct: false, hold: 'ahead', quick: 0 });
    }
  }

  zoneOf(g: GateSlot): { s0: number; s1: number } {
    return { s0: g.s - g.v * this.timing.clearBefore, s1: g.s + g.v * this.timing.clearAfter };
  }

  reserved(s0: number, s1: number): { s0: number; s1: number } | null {
    for (const g of this.gates) {
      const z = this.zoneOf(g);
      if (z.s0 < s1 && z.s1 > s0) return z;
    }
    return null;
  }

  gateIn(s0: number, s1: number): boolean {
    return this.gates.some((g) => g.s > s0 - 6 && g.s < s1 + 6);
  }

  /** Nicht mehr benötigte Tore entfernen. */
  prune(playerS: number, behind: number) {
    this.gates = this.gates.filter((g) => g.s > playerS - behind || g.state !== 'passed');
  }

  /** Abstand, ab dem die Frage oben erscheint. */
  askDistance(v: number) {
    return v * this.timing.lead;
  }

  setInterval(sec: number) {
    this.timing.interval = sec;
  }
}
