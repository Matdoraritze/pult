// Vorrat für eine Prüfung: alle Fragen zum gewählten Stoff – eingebaute Aufgaben, eigenes Material oder eine Vokabelliste.
import { sourcesOf, type Content } from '../lernen/runde';
import type { Level, Task } from '../lernen/typen';
import { buildOptions } from '../vocab/distractors';
import { questionCaption } from '../vocab/languages';
import { getState } from '../vocab/store';
import { answerKey } from '../vocab/text';
import type { VocabList } from '../vocab/types';
import type { Pool, Raw } from './aufgaben';
import { openQuestions } from './offen';

/** So viele verschiedene Rechenaufgaben je Thema und Stufe stehen zur Auswahl */
const MATH_EACH = 10;

export async function poolOf(c: Content, topics: readonly string[] = c.topics, rng: () => number = Math.random): Promise<Pool> {
  if (c.list) return { subject: 'vokabeln', raw: fromList(c.list, rng), open: [] };
  const sources = (await sourcesOf(c)).filter((s) => !topics.length || topics.includes(s.topic));
  const tasks: Task[] = [];
  for (const s of sources) {
    if (s.tasks) tasks.push(...s.tasks);
    if (!s.make) continue;
    const seen = new Set<string>();
    for (const level of [1, 2, 3] as Level[]) {
      for (let i = 0, n = 0; n < MATH_EACH && i < MATH_EACH * 5; i++) {
        const t = s.make(level, rng);
        const k = `${t.caption}|${t.prompt}`;
        if (seen.has(k) || t.wrong.length < 2) continue;
        seen.add(k);
        tasks.push(t);
        n++;
      }
    }
  }
  return { subject: c.subject, raw: tasks, open: openQuestions({ subject: c.subject, tasks, topics, material: c.material }) };
}

/** Vokabelpaare in beiden Richtungen, je nach Einstellung */
function fromList(l: VocabList, rng: () => number): Raw[] {
  const { direction } = getState().profile.settings;
  return l.entries.flatMap((e): Raw[] => {
    const asked = direction === 'forward' ? 'term' : direction === 'reverse' ? 'translation' : rng() < 0.5 ? 'term' : 'translation';
    const prompt = asked === 'term' ? e.term : e.translation;
    const answer = (asked === 'term' ? e.translation : e.term).trim();
    const wrong = new Set<string>();
    for (let i = 0; i < 5 && wrong.size < 3; i++) for (const a of buildOptions(e, l.entries, asked, rng)?.answers ?? []) if (a !== answer) wrong.add(a);
    if (wrong.size < 2) return [];
    // Dasselbe Wort mehrfach eingetragen: Alle Bedeutungen gelten
    const also = l.entries.filter((x) => x.id !== e.id && answerKey(asked === 'term' ? x.term : x.translation) === answerKey(prompt)).map((x) => (asked === 'term' ? x.translation : x.term));
    const box = e.stats?.box ?? 0;
    return [{ id: e.id, topic: `liste.${l.id}`, level: box >= 4 ? 3 : box >= 2 ? 2 : 1, caption: questionCaption(l.sourceLang, asked, prompt), prompt, answer, wrong: [...wrong], listId: l.id, asked, ...(also.length ? { also } : {}) }];
  });
}
