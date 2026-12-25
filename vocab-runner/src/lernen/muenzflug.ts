// Ablauf des Münzflugs in der Auswertung: wie viele Münzen fliegen, wann jede losfliegt und wie weit die Zahl schon ist.

export interface Flight {
  /** Abflug und Dauer (ms) */
  delay: number;
  ms: number;
  /** So weit springt sie am Anfang zur Seite und nach oben (px) */
  x: number;
  y: number;
}

const rand = (n: number) => {
  const x = Math.sin(n * 91.345) * 47453.5453;
  return x - Math.floor(x);
};
/** Anteil der Flugdauer, nach dem die Münze im Beutel ankommt */
const IN = 0.97;

/** Münzen für diesen Zuwachs: wenige bei wenig, nie mehr als sechzehn */
export function flock(gain: number): Flight[] {
  if (gain <= 0) return [];
  const n = Math.min(16, gain, Math.max(3, Math.round(Math.sqrt(gain) * 1.25)));
  return Array.from({ length: n }, (_, i) => ({
    delay: Math.round(i * Math.min(85, 1000 / n)),
    ms: Math.round(640 + 120 * rand(i + 0.5)),
    x: Math.round((rand(i * 3.1 + 1) - 0.35) * 64),
    y: Math.round(-12 - 26 * rand(i * 5.3 + 2)),
  }));
}

/** t Millisekunden nach dem ersten Abflug: gelandete Münzen und Anteil des Zuwachses, den die Zahl schon zeigt */
export function landed(coins: readonly Flight[], t: number): { count: number; share: number } {
  if (!coins.length) return { count: 0, share: 1 };
  const at = coins.map((c) => c.delay + c.ms * IN);
  const count = at.filter((x) => x <= t).length;
  const last = Math.max(...at);
  if (t >= last) return { count: coins.length, share: 1 };
  // Zwischen zwei Landungen läuft die Zahl weiter, statt zu springen; vor der ersten bleibt sie stehen
  const first = Math.min(...at);
  const lead = 60;
  return { count, share: Math.max(0, Math.min(1, (t - first + lead) / (last - first + lead))) };
}
