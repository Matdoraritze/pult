// Liest die Aufgabenlisten: eine Aufgabe je Zeile, „Stufe | Frage | richtig | falsch ; falsch ; falsch | Merksatz“.
// Kurz genug, um hunderte Aufgaben an einer Stelle zu überblicken und zu prüfen.
import type { Level, Task } from './typen';

/** Kurze, feste Kennung aus Frage und Antwort – bleibt gleich, solange die Aufgabe gleich bleibt. */
export function taskId(topic: string, prompt: string, answer: string): string {
  let h = 5381;
  const s = `${prompt}\u0000${answer}`;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${topic}:${h.toString(36)}`;
}

export function readSheet(topic: string, caption: string, text: string): Task[] {
  const out: Task[] = [];
  let cap = caption;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    // „# Überschrift“ setzt die kleine Zeile über den folgenden Fragen
    if (line.startsWith('#')) {
      cap = line.slice(1).trim();
      continue;
    }
    const [lv, prompt, answer, wrong, explain] = line.split('|').map((x) => x.trim());
    out.push({
      id: taskId(topic, prompt, answer),
      topic,
      level: Number(lv) as Level,
      caption: cap,
      prompt,
      answer,
      wrong: (wrong ?? '').split(';').map((x) => x.trim()).filter(Boolean),
      ...(explain ? { explain } : {}),
    });
  }
  return out;
}
