// Welche Vokabel kommt als Nächstes? Leitner-Fächer 0–5: neue und falsch beantwortete Wörter kommen öfter,
// sichere seltener. In einer Runde kommt ein falsch beantwortetes Wort nach 2–4 anderen Fragen noch einmal.
import type { VocabEntry, WordStats } from './types';

const BOX_WEIGHT = [6, 4, 2.6, 1.6, 1, 0.55];

export interface PickContext {
  /** IDs der zuletzt gefragten Wörter (neueste zuletzt). */
  recent: string[];
  /** Falsch beantwortet in dieser Runde: ID → Nummer der Frage, bei der es falsch war. */
  wrongThisRun: Map<string, number>;
  /** Nummer der anstehenden Frage in dieser Runde (0, 1, 2 …). */
  questionIndex: number;
  rng?: () => number;
}

export function emptyStats(): WordStats {
  return { box: 0, seen: 0, correct: 0, wrong: 0, streak: 0, lastSeen: 0 };
}

export function weightOf(e: VocabEntry, ctx: PickContext): number {
  const st = e.stats;
  const box = Math.max(0, Math.min(5, st?.box ?? 0));
  let w = BOX_WEIGHT[box];
  if (!st || st.seen === 0) w *= 1.5;
  const k = ctx.recent.lastIndexOf(e.id);
  if (k >= 0) {
    const ago = ctx.recent.length - k; // 1 = gerade eben
    w *= ago <= 1 ? 0 : ago <= 3 ? 0.08 : 0.5;
  }
  const wrongAt = ctx.wrongThisRun.get(e.id);
  if (wrongAt !== undefined) {
    const since = ctx.questionIndex - wrongAt;
    if (since >= 2 && since <= 5) w *= 6;
  }
  return w;
}

export function pickEntry(entries: VocabEntry[], ctx: PickContext): VocabEntry | null {
  const usable = entries.filter((e) => e.term.trim() && e.translation.trim());
  if (!usable.length) return null;
  const rng = ctx.rng ?? Math.random;
  const ws = usable.map((e) => weightOf(e, ctx));
  let total = ws.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    // alles kürzlich gefragt (sehr kleine Liste): dann eben das am längsten nicht gefragte
    for (let i = 0; i < ws.length; i++) ws[i] = ctx.recent.lastIndexOf(usable[i].id) === ctx.recent.length - 1 && usable.length > 1 ? 0 : 1;
    total = ws.reduce((a, b) => a + b, 0);
  }
  let r = rng() * total;
  for (let i = 0; i < usable.length; i++) {
    r -= ws[i];
    if (r <= 0) return usable[i];
  }
  return usable[usable.length - 1];
}

/** Lernstand nach einer Antwort. */
export function applyAnswer(prev: WordStats | undefined, correct: boolean, chosen: string | null, now = Date.now()): WordStats {
  const st: WordStats = { ...emptyStats(), ...prev };
  st.seen++;
  st.lastSeen = now;
  if (correct) {
    st.correct++;
    st.streak++;
    st.box = Math.min(5, st.box + 1);
  } else {
    st.wrong++;
    st.streak = 0;
    st.box = 0;
    if (chosen) st.confusions = [chosen, ...(st.confusions ?? []).filter((c) => c !== chosen)].slice(0, 3);
  }
  return st;
}

/** Gilt als „sicher gelernt“ ab Fach 4. */
export const isMastered = (e: VocabEntry) => (e.stats?.box ?? 0) >= 4;
