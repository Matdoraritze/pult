// Qualitätskontrolle: Jede Frage muss eindeutig, belegt und fair sein. Was eine schwere Beanstandung bekommt, wird gar
// nicht erst angeboten. Bei eigenen und bearbeiteten Fragen erscheinen dieselben Prüfungen als Hinweis.
import { overlap, shape } from './ablenker';
import { brokenWord, key, keyOf, stems } from './inhalte';

export interface Finding {
  code: 'leer' | 'lang' | 'ablenker' | 'gleich' | 'verraet' | 'auffaellig' | 'bauart' | 'beleg' | 'bezug' | 'sammel' | 'unleserlich' | 'abgeschnitten';
  text: string;
  /** schwer: Die Frage ist so nicht brauchbar */
  severe: boolean;
}

export interface Checked {
  prompt: string;
  answer: string;
  wrong: readonly string[];
  /** Ursprungssatz und Begründung */
  source?: string;
  form?: string;
}

const LONG_PROMPT = 130;
const LONG_ANSWER = 62;
/** Bauarten, deren Antworten ganze Aussagen sind – dort gehört Wiederholung dazu */
const STATEMENTS = /^(?:richtig|falsch|vergleich|reihenfolge|anwenden|umkehrung|je|folge|bedingung|nicht|zeit|geburt|tod)$/;
/** Verweise, die ohne den Text daneben niemand versteht */
const LOOSE = /\b(?:diese[rsnm]?|jene[rsnm]?|dort|dabei|daran|darin|davon|dafür|dadurch|dazu|letztere[rsn]?)\b/i;

/** Antworten, die mit einem Artikel, Verhältnis- oder Bindewort enden */
const CUT_OFF = /(?:\s(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|und|oder|sowie|in|im|am|aus|von|vom|mit|für|durch|zwischen|gegen|als|wie|z\. ?B\.?)|[:,;–-])$/;

export function review(c: Checked): Finding[] {
  const out: Finding[] = [];
  const add = (code: Finding['code'], text: string, severe = false) => out.push({ code, text, severe });
  const prompt = c.prompt.trim();
  const answer = c.answer.trim();
  const wrong = c.wrong.map((w) => w.trim()).filter(Boolean);
  const P = key(prompt);
  const A = keyOf(answer);
  if (!prompt || !answer) add('leer', 'Frage und richtige Antwort dürfen nicht leer sein.', true);
  if (prompt.length > LONG_PROMPT) add('lang', 'Die Frage ist lang – im Lauf bleibt wenig Zeit zum Lesen.');
  if ([answer, ...wrong].some((w) => w.length > LONG_ANSWER)) add('lang', 'Eine Antwort ist sehr lang und lässt sich im Lauf schwer erfassen.');
  if (wrong.length < 2) add('ablenker', 'Es braucht zwei falsche Antworten.', true);
  const keys = wrong.map((w) => keyOf(w) || w);
  if (keys.includes(A || answer) || new Set(keys).size < keys.length) add('gleich', 'Zwei Antworten sind gleich.', true);

  if ([prompt, answer, ...wrong].some(brokenWord)) add('unleserlich', 'Ein Wort sieht nach einem Lesefehler aus.', !!c.source);
  if ([answer, ...wrong].some((w) => CUT_OFF.test(w) || (w.match(/[("„]/g)?.length ?? 0) !== (w.match(/[)"“]/g)?.length ?? 0) && /[()„“]/.test(w))) add('abgeschnitten', 'Eine Antwort bricht mitten im Satz ab.', !!c.source);

  if (A && !STATEMENTS.test(c.form ?? '')) {
    if (A.length > 3 && ` ${P} `.includes(` ${A} `)) add('verraet', 'Die Antwort steht schon in der Frage.', true);
    else {
      const a = stems(answer);
      const p = stems(prompt);
      const hit = [...a].filter((s) => p.has(s)).length;
      if (a.size >= 2 && hit / a.size >= 0.75) add('verraet', 'Die Frage verrät die Antwort fast schon.', true);
      // Nur die richtige Antwort nimmt Wörter der Frage auf
      else if (hit > 0 && wrong.length >= 2 && a.size <= 3 && wrong.every((w) => ![...stems(w)].some((s) => p.has(s)))) add('verraet', 'Nur die richtige Antwort wiederholt ein Wort aus der Frage.');
    }
  }
  if (wrong.length >= 2 && answer) {
    const longest = Math.max(...wrong.slice(0, 2).map((w) => w.length));
    const shortest = Math.min(...wrong.slice(0, 2).map((w) => w.length));
    if (answer.length > longest * 1.8 + 6) add('auffaellig', 'Die richtige Antwort ist deutlich länger als die falschen.', answer.length > longest * 2.6 + 8);
    else if (answer.length * 1.8 + 6 < shortest) add('auffaellig', 'Die richtige Antwort ist deutlich kürzer als die falschen.', answer.length * 2.6 + 8 < shortest);
    const kinds = wrong.slice(0, 2).map(shape);
    if (kinds.every((k) => k === kinds[0]) && kinds[0] !== shape(answer) && /^(?:weil|um|dass|durch|verb|zahl|wegen)$/.test(shape(answer))) add('bauart', 'Die richtige Antwort beginnt als einzige anders.', !!c.source);
    if (wrong.slice(0, 2).some((w) => overlap(w, answer) >= 0.99 && stems(w).size === stems(answer).size && !/\d/.test(w) && key(w).split(' ').sort().join() === A.split(' ').sort().join())) add('gleich', 'Eine falsche Antwort sagt dasselbe wie die richtige.', true);
  }
  if (/^(?:alle|beides|beide|keine|nichts) (?:genannten|davon|antworten|aussagen|der genannten)/im.test([answer, ...wrong].join('\n'))) add('sammel', '„Alle“ oder „keine davon“ macht Fragen unfair.');
  // Der Bezug muss in der Frage selbst stehen: „X. Wie nennt man diesen Vorgang?“
  const parts = prompt.replace(/([.!]) (?=\p{Lu})/gu, '$1\n').split('\n');
  if (parts.length === 1 && LOOSE.test(prompt)) add('bezug', 'Die Frage verweist auf etwas, das nicht genannt wird.', !!c.source);
  if (c.source && c.form && !/^(?:umkehrung|falsch|je|anwenden|nicht)$/.test(c.form)) {
    const s = stems(c.source);
    const a = [...stems(answer)];
    if (a.length && a.filter((x) => s.has(x)).length / a.length < 0.6) add('beleg', 'Die Antwort ist im Material nicht wörtlich belegt.', true);
  }
  return out;
}

export const usable = (c: Checked) => !review(c).some((f) => f.severe);
