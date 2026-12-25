// Tests zusammenstellen: jedes Thema nach Gewicht, die gewünschte Mischung der Stufen, verschiedene Fragearten.
// Lieber ein kürzerer Test als Wiederholungen: Gibt der Stoff nicht mehr her, bleibt er kurz.
import type { Question } from '../game/quiz';
import { nearTwin } from './abdeckung';
import { playable, type Card, type Material } from './material';
import type { QuestionMeta } from './quelle';
import { levelPlan, type TestLevel } from './testarten';
import type { Level } from './typen';

function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Gibt es zu wenige Fragen einer Stufe, rückt die nächstgelegene nach: Ein schwerer Test füllt sich mit mittleren, nicht mit leichten. */
export function fitPlan(plan: readonly number[], have: readonly number[]): number[] {
  const need = [...plan];
  for (const [i, order] of [[2, [1, 0]], [0, [1, 2]], [1, plan[2] > plan[0] ? [2, 0] : [0, 2]]] as const) {
    let over = Math.max(0, need[i] - have[i]);
    for (const k of order) {
      const move = Math.min(over, Math.max(0, have[k] - need[k]));
      need[i] -= move;
      need[k] += move;
      over -= move;
    }
  }
  return need;
}

/**
 * Fragen für einen Test aus dem eigenen Material. Jede Runde nimmt die Frage, die am meisten beiträgt: neue Inhalte,
 * ein Thema, das noch zu kurz kommt, die gewünschte Stufe, eine andere Bauart als zuletzt.
 * @param last  wann eine Karte zuletzt dran war (0 = nie) – ein neuer Test soll nicht derselbe sein
 */
export function composeTest(m: Material, count: number, level: TestLevel, rng: () => number = Math.random, last: (c: Card) => number = () => 0): Card[] {
  const pool = m.cards.filter(playable);
  const topicOf = (c: Card) => c.topic ?? c.kind;
  const size = new Map((m.topics ?? []).map((t) => [t.id, t.facts ?? 0]));
  const ids = [...new Set(pool.map(topicOf))];
  const gewicht = (id: string) => Math.max(1, size.get(id) || pool.filter((c) => topicOf(c) === id).length);
  const all = ids.reduce((n, id) => n + gewicht(id), 0);
  const quota = new Map(ids.map((id) => [id, Math.max(0.7, (gewicht(id) / all) * count)]));
  const need = fitPlan(levelPlan(count, level), [1, 2, 3].map((l) => pool.filter((c) => c.level === l).length));
  const newest = Math.max(0, ...pool.map(last));
  const noise = new Map(pool.map((c) => [c, rng() * 1.6]));
  const chosen: Card[] = [];
  const asked = new Map<string, number>();
  const used = new Map<string, number>();
  const forms = new Map<string, number>();
  const got = [0, 0, 0];
  const value = (c: Card): number => {
    const facts = c.facts ?? [c.id];
    const fresh = facts.filter((f) => !asked.has(f)).length;
    const left = need[c.level - 1] - got[c.level - 1];
    const seen = last(c);
    return (
      (left > 0 ? 3 : -2.5) +
      Math.min(2, fresh) * 1.4 -
      (asked.has(facts[0]) ? 6 : 0) +
      Math.max(-3, Math.min(2, quota.get(topicOf(c))! - (used.get(topicOf(c)) ?? 0))) * 1.7 -
      (forms.get(c.form ?? c.kind) ?? 0) * 0.35 -
      (c.weak ? 1.2 : 0) -
      (c.form === 'luecke' ? 0.8 : 0) +
      // selbst geschriebene und geänderte Fragen hat jemand für wichtig gehalten
      (c.kind === 'eigene' || c.edited ? 1.2 : 0) -
      (seen && newest - seen < 36e5 ? 1.5 : 0) +
      noise.get(c)!
    );
  };
  while (chosen.length < count) {
    let best: Card | null = null;
    let top = -Infinity;
    for (const c of pool) {
      if (chosen.includes(c)) continue;
      const v = value(c);
      if (v > top && !chosen.some((x) => nearTwin(x, c))) {
        top = v;
        best = c;
      }
    }
    if (!best) break;
    chosen.push(best);
    for (const f of best.facts ?? [best.id]) asked.set(f, (asked.get(f) ?? 0) + 1);
    used.set(topicOf(best), (used.get(topicOf(best)) ?? 0) + 1);
    forms.set(best.form ?? best.kind, (forms.get(best.form ?? best.kind) ?? 0) + 1);
    got[best.level - 1]++;
  }
  return chosen;
}

/** Reihenfolge: Die Simulation steigert sich; sonst eine leichte Frage zum Einstieg, dann gemischt und Themen im Wechsel. */
export function orderTest<T extends { level: Level; topic?: string }>(list: readonly T[], rising: boolean, rng: () => number = Math.random): T[] {
  const mixed = shuffle(list, rng);
  if (rising) return mixed.sort((a, b) => a.level - b.level);
  const out: T[] = [];
  const easy = mixed.reduce<T | undefined>((a, b) => (!a || b.level < a.level ? b : a), undefined);
  if (easy) out.push(...mixed.splice(mixed.indexOf(easy), 1));
  while (mixed.length) {
    const before = out[out.length - 1].topic;
    const i = mixed.findIndex((c) => c.topic !== before);
    out.push(...mixed.splice(Math.max(0, i), 1));
  }
  return out;
}

/** Plätze der richtigen Antwort: jeder Platz gleich oft, nie dreimal hintereinander derselbe, sonst zufällig. */
export function balancedSlots(n: number, rng: () => number = Math.random): number[] {
  const lanes = shuffle([0, 1, 2], rng);
  const a = shuffle(Array.from({ length: n }, (_, i) => lanes[i % 3]), rng);
  const run = (i: number) => i >= 2 && a[i] === a[i - 1] && a[i] === a[i - 2];
  for (let pass = 0; pass < 8; pass++) {
    const bad = a.findIndex((_, i) => run(i));
    if (bad < 0) break;
    const others = shuffle(a.map((_, i) => i).filter((i) => a[i] !== a[bad]), rng);
    for (const j of others) {
      [a[bad], a[j]] = [a[j], a[bad]];
      if (![bad, bad + 1, bad + 2, j, j + 1, j + 2].some((i) => i < n && run(i))) break;
      [a[bad], a[j]] = [a[j], a[bad]];
    }
  }
  return a;
}

/** Richtige Antwort auf einen bestimmten Platz stellen. */
export function placeAt(q: Question, slot: number): Question {
  if (slot === q.correctIndex) return q;
  const swap = <T,>(l: readonly T[]) => l.map((x, i) => (i === slot ? l[q.correctIndex] : i === q.correctIndex ? l[slot] : x));
  const meta = q.meta as QuestionMeta | undefined;
  return { ...q, answers: swap(q.answers), correctIndex: slot, ...(meta?.full ? { meta: { ...meta, full: swap(meta.full) } } : {}) };
}
export function spread(list: readonly Question[], rng: () => number = Math.random): Question[] {
  const slots = balancedSlots(list.length, rng);
  return list.map((q, i) => placeAt(q, slots[i]));
}
/** Laufend neue Plätze für einen Lauf ohne festes Ende */
export function slotMachine(rng: () => number = Math.random): () => number {
  let bag: number[] = [];
  const past: number[] = [];
  return () => {
    if (bag.length < 4) bag = [...bag, ...balancedSlots(12, rng)];
    const same = past.length === 2 && past[0] === past[1];
    const i = Math.max(0, same ? bag.findIndex((x) => x !== past[0]) : 0);
    const [slot] = bag.splice(i, 1);
    past.push(slot);
    if (past.length > 2) past.shift();
    return slot;
  };
}
