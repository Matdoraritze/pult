// Eingebaute englische Stimme: mehrere Tausend fertig aufgenommene Wörter und Wendungen, in kleine Pakete gebündelt.
// Ein Paket enthält 32 Wörter. So lädt das Spiel nur, was es braucht, und niemand sieht dem Abruf an, um welches Wort
// es geht. Im Spiel selbst wird nichts erzeugt: Es spielt die Aufnahmen ab wie seine übrigen Klänge.
import { speakable } from '../speech';

export interface BankIndex {
  /** je Paket: die Wörter in ihrer Reihenfolge, mit | getrennt */
  words: string[];
  /** je Paket: die Länge jeder Aufnahme in Bytes */
  sizes: number[][];
}

export interface BankFiles {
  index: BankIndex;
  urls: string[];
}

/** Schreibweise im Verzeichnis: klein, gerade Apostrophe, ohne Satzzeichen am Ende */
export const wordKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[.!?:"“”„]+(?=\s|$)|["“”„]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export interface Spoken {
  /** Aufnahmen der Reihe nach; pause: Stille davor in Sekunden */
  parts: { key: string; pause: number }[];
  /** true: am Stück aufgenommen; false: aus einzelnen Wörtern gereiht */
  whole: boolean;
}

/** So viele Einzelwörter klingen aneinandergereiht noch verständlich. */
const MOST_WORDS = 7;

/** Einen Listeneintrag aus Aufnahmen zusammensetzen – null, wenn ein Wort fehlt. */
export function compose(text: string, has: (key: string) => boolean): Spoken | null {
  const parts: Spoken['parts'] = [];
  let whole = true;
  for (const variant of speakable(text, 'en').split(/\s*[,;]\s*/)) {
    let rest = wordKey(variant);
    if (!rest) continue;
    let pause = parts.length ? 0.32 : 0;
    const add = (key: string, next = 0) => {
      parts.push({ key, pause });
      pause = next;
    };
    if (has(rest)) {
      add(rest);
      continue;
    }
    // Häufige Verben sind samt „to“ aufgenommen. Bei seltenen kommt nur das Verb, das klingt besser als angesetzt
    rest = rest.replace(/^(to|the|an?) (?=.)/, '');
    if (has(rest)) {
      add(rest);
      continue;
    }
    // Bindestriche: „part-time“ steht vielleicht als „part time“ oder „parttime“ im Verzeichnis
    const joined = rest.replace(/-/g, ' ');
    if (has(joined)) {
      add(joined);
      continue;
    }
    whole = false;
    // Sonst aus möglichst langen Stücken: „to look forward to“ + „something“
    const words = wordKey(variant).replace(/-/g, ' ').split(' ');
    for (let i = 0; i < words.length; ) {
      let n = words.length - i;
      while (n > 0 && !has(words.slice(i, i + n).join(' '))) n--;
      if (!n) return null;
      add(words.slice(i, i + n).join(' '), 0.03);
      i += n;
    }
  }
  return parts.length && parts.length <= MOST_WORDS ? { parts, whole } : null;
}

/** So viele Pakete bleiben höchstens im Arbeitsspeicher (etwa 5 MB). */
const KEEP = 36;

export class Bank {
  private files: Promise<BankFiles> | null = null;
  private slots = new Map<string, { band: number; from: number; to: number }>();
  private bands = new Map<number, Promise<ArrayBuffer>>();

  constructor(
    private open: () => Promise<BankFiles>,
    private get: (url: string) => Promise<ArrayBuffer> = async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return res.arrayBuffer();
    },
  ) {}

  /** Verzeichnis laden (einmal; nach einem Fehlschlag beim nächsten Mal von vorn). */
  private ready(): Promise<BankFiles> {
    this.files ??= this.open().then(
      (f) => {
        f.index.words.forEach((list, band) => {
          let at = 0;
          list.split('|').forEach((w, i) => {
            const to = at + f.index.sizes[band][i];
            this.slots.set(w, { band, from: at, to });
            at = to;
          });
        });
        return f;
      },
      (err) => {
        this.files = null;
        throw err;
      },
    );
    return this.files;
  }

  private band(n: number, url: string): Promise<ArrayBuffer> {
    let b = this.bands.get(n);
    if (b) this.bands.delete(n); // zuletzt benutzt: ans Ende
    else {
      b = this.get(url);
      b.catch(() => this.bands.get(n) === b && this.bands.delete(n));
    }
    this.bands.set(n, b);
    while (this.bands.size > KEEP) this.bands.delete(this.bands.keys().next().value!);
    return b;
  }

  async find(text: string): Promise<Spoken | null> {
    await this.ready();
    return compose(text, (k) => this.slots.has(k));
  }

  /** Die Aufnahmen (MP3) zu einem Fund */
  async load(s: Spoken): Promise<ArrayBuffer[]> {
    const { urls } = await this.ready();
    return Promise.all(
      s.parts.map(async ({ key }) => {
        const { band, from, to } = this.slots.get(key)!;
        return (await this.band(band, urls[band])).slice(from, to);
      }),
    );
  }

  /** Pakete für eine Liste vorab holen – die ergiebigsten zuerst, drei gleichzeitig. Ergebnis: Wörter mit Aufnahme. */
  async prefetch(texts: readonly string[], most = 24): Promise<number> {
    const { urls } = await this.ready();
    const count = new Map<number, number>();
    let found = 0;
    for (const t of texts) {
      const s = compose(t, (k) => this.slots.has(k));
      if (!s) continue;
      found++;
      for (const b of new Set(s.parts.map((p) => this.slots.get(p.key)!.band))) count.set(b, (count.get(b) ?? 0) + 1);
    }
    const todo = [...count].sort((a, b) => b[1] - a[1]).slice(0, most).map(([b]) => b);
    const next = async (): Promise<void> => {
      const b = todo.shift();
      if (b === undefined) return;
      await this.band(b, urls[b]).catch(() => {});
      return next();
    };
    await Promise.all([next(), next(), next()]);
    return found;
  }
}
