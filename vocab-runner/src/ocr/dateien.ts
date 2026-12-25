// Dateien annehmen: Was ist das, ist es lesbar, ist es zu groß? Und Textdateien richtig entschlüsseln – ältere Programme
// speichern Umlaute anders als heute üblich. Alles hier ist reine Rechnerei ohne Browser-Oberfläche, damit es prüfbar bleibt.

export type FileKind = 'pdf' | 'bild' | 'text';

const MB = 1024 * 1024;
/** Mehr schafft der Arbeitsspeicher eines Handys nicht zuverlässig */
const LIMIT: Readonly<Record<FileKind, number>> = { pdf: 150 * MB, bild: 60 * MB, text: 8 * MB };
/** Etwa 150 Buchseiten – darüber würde das Auswerten den Browser spürbar aufhalten */
export const MAX_CHARS = 400_000;

const IMAGE = /\.(?:jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i;
const TEXT = /\.(?:txt|text|md|markdown)$/i;
const mb = (n: number) => `${Math.max(1, Math.round(n / MB)).toLocaleString('de-DE')} MB`;

/** Dateien, die oft versucht werden – mit dem Weg, der stattdessen klappt */
const ADVICE: readonly [RegExp, string][] = [
  [/\.(?:docx?|odt|pages|rtf)$/i, 'Speichere das Dokument als PDF oder kopiere den Text und wähle „Text einfügen“.'],
  [/\.(?:pptx?|odp|key)$/i, 'Speichere die Präsentation als PDF.'],
  [/\.(?:xlsx?|ods|numbers|csv)$/i, 'Kopiere die Tabelle und wähle „Text einfügen“, oder speichere sie als PDF.'],
  [/\.(?:html?|mhtml|webarchive)$/i, 'Öffne die Seite, kopiere den Text und wähle „Text einfügen“.'],
  [/\.(?:zip|rar|7z)$/i, 'Entpacke das Archiv und wähle die Dateien darin aus.'],
  [/\.epub$/i, 'Kopiere den Abschnitt, um den es geht, und wähle „Text einfügen“.'],
];

export interface Probe {
  name: string;
  type: string;
  size: number;
}

/** Datei einordnen. Der Inhalt entscheidet, wenn die Endung fehlt oder lügt. */
export function kindOf(f: Probe, head: Uint8Array): { kind: FileKind } | { error: string } {
  if (!f.size) return { error: `„${f.name}“ ist leer.` };
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  const advice = ADVICE.find(([re]) => re.test(f.name))?.[1] ?? (ascii(0, 5) === '{\\rtf' ? ADVICE[0][1] : undefined);
  if (advice) return { error: `„${f.name}“ kann ich nicht direkt lesen. ${advice}` };
  const kind: FileKind | null =
    /%PDF-/.test(ascii(0, 1024)) ? 'pdf'
    : (head[0] === 0xff && head[1] === 0xd8) || ascii(1, 4) === 'PNG' || ascii(0, 3) === 'GIF' || (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') || /^ftyp(?:hei|hev|mif|msf|avi)/.test(ascii(4, 11)) ? 'bild'
    : f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? 'pdf'
    : f.type.startsWith('image/') || IMAGE.test(f.name) ? 'bild'
    : TEXT.test(f.name) || f.type.startsWith('text/') ? 'text'
    : null;
  if (!kind) return { error: `„${f.name}“ kann ich nicht lesen. Möglich sind Bilder, PDF- und Textdateien.` };
  if (kind === 'pdf' && !/%PDF-/.test(ascii(0, 1024))) return { error: `„${f.name}“ ist beschädigt oder keine echte PDF-Datei. Öffne sie einmal und speichere sie neu.` };
  if (f.size > LIMIT[kind]) return { error: `„${f.name}“ ist mit ${mb(f.size)} zu groß (höchstens ${mb(LIMIT[kind])}). ${kind === 'bild' ? 'Verkleinere das Bild oder fotografiere die Seite neu.' : 'Teile die Datei, zum Beispiel nach Kapiteln.'}` };
  return { kind };
}

// ---------------------------------------------------------------- Textdateien

/** Umlaute aus DOS-Programmen (Codepage 850), für die Browser keine eigene Entschlüsselung haben */
const DOS: Readonly<Record<number, string>> = { 0x84: 'ä', 0x94: 'ö', 0x81: 'ü', 0x8e: 'Ä', 0x99: 'Ö', 0x9a: 'Ü', 0xe1: 'ß', 0x82: 'é', 0xf8: '°' };
const count = (b: Uint8Array, codes: readonly number[]) => {
  const set = new Set(codes);
  let n = 0;
  for (const x of b) if (set.has(x)) n++;
  return n;
};
const decode = (b: Uint8Array, name: string) => new TextDecoder(name).decode(b);

/** Bytes einer Textdatei → Text. null: Das ist gar kein Text. */
export function decodeText(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return tidyText(decode(bytes, 'utf-16le'));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return tidyText(decode(bytes, 'utf-16be'));
  // UTF-16 ohne Kennung: jedes zweite Byte ist null
  const probe = bytes.subarray(0, 4000);
  const zero = [0, 0];
  probe.forEach((x, i) => x === 0 && zero[i % 2]++);
  if (zero[1] > probe.length * 0.3 && zero[0] < probe.length * 0.05) return tidyText(decode(bytes, 'utf-16le'));
  if (zero[0] > probe.length * 0.3 && zero[1] < probe.length * 0.05) return tidyText(decode(bytes, 'utf-16be'));
  const control = probe.reduce((n, x) => n + (x < 9 || (x > 13 && x < 32 && x !== 27) ? 1 : 0), 0);
  if (control > probe.length * 0.02) return null;
  try {
    return tidyText(repair(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch {
    /* kein UTF-8 */
  }
  // Windows, alter Mac oder DOS? Es zählt, bei wem aus den Bytes Umlaute werden
  const win = count(bytes, [0xe4, 0xf6, 0xfc, 0xdf, 0xc4, 0xd6, 0xdc]);
  const mac = count(bytes, [0x8a, 0x9a, 0x9f, 0xa7, 0x80, 0x85, 0x86]);
  const dos = count(bytes, [0x84, 0x94, 0x81, 0xe1, 0x8e, 0x99, 0x9a]);
  if (mac > win * 2 && mac >= dos) return tidyText(decode(bytes, 'macintosh'));
  if (dos > win * 2) {
    let out = '';
    for (const x of bytes) out += x < 128 ? String.fromCharCode(x) : (DOS[x] ?? '\ufffd');
    return tidyText(out);
  }
  return tidyText(decode(bytes, 'windows-1252'));
}

/** „FlÃ¤che“ → „Fläche“: UTF-8, das irgendwann als Windows-Text gelesen und wieder gespeichert wurde */
export function repair(s: string): string {
  if ((s.match(/Ã[\u0080-\u00bf\u0152-\u0178\u2013-\u203a\u0192\u02c6\u02dc\u20ac\u2122]/g)?.length ?? 0) < 2 || /[äöü]/.test(s)) return s;
  const table = new Map([...new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
  const bytes: number[] = [];
  for (const c of s) {
    const b = table.get(c);
    if (b === undefined) return s;
    bytes.push(b);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
  } catch {
    return s;
  }
}

/** Einheitliche Zeilenenden und Umlaute in einem Zeichen (macOS zerlegt „ä“ gern in „a“ und zwei Punkte). */
export const tidyText = (s: string) => s.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/[\u2028\u2029]/g, '\n').replace(/\u0000/g, '').normalize('NFC');

/** So lang ist ein Teil höchstens, damit er sich noch prüfen und eine Fundstelle sich darin wiederfinden lässt */
const PART = 7000;

/**
 * Langen Text in handliche Teile gliedern: an Seitenumbrüchen, sonst vor Überschriften, sonst zwischen Absätzen.
 * Aneinandergehängt ergeben die Teile wieder den ganzen Text – es geht nichts verloren.
 */
export function splitText(text: string): string[] {
  const sheets = text.split('\f').filter((t) => t.trim());
  return (sheets.length ? sheets : [text]).flatMap((t) => (t.length <= PART * 1.6 ? [t] : cut(t)));
}
function cut(text: string): string[] {
  // Absätze samt ihrer Leerzeilen; gibt es keine, dann Zeilen, notfalls Sätze
  let blocks: string[] = text.match(/[\s\S]+?(?:\n\s*\n+|$)/g) ?? [text];
  blocks = blocks.flatMap((b) => (b.length > PART ? (b.match(/[\s\S]{1,1500}(?:\n|[.!?]\s|$)|[\s\S]{1,1500}/g) ?? [b]) : [b]));
  const heading = (b: string) => {
    const t = b.trim();
    return t.length < 70 && !t.includes('\n') && !/[.!?,;:]$/.test(t);
  };
  const out: string[] = [];
  let cur = '';
  blocks.forEach((b, i) => {
    const head = heading(b);
    const next = blocks[i + 1]?.length ?? 0;
    // eine Überschrift gehört zum folgenden Teil
    if (cur && (cur.length + b.length > PART || (cur.length > PART * 0.6 && head) || (head && cur.length + b.length + next > PART))) {
      out.push(cur);
      cur = '';
    }
    cur += b;
  });
  if (cur.trim()) {
    // kein winziger Rest als eigener Teil
    if (out.length && cur.length < 400) out[out.length - 1] += cur;
    else out.push(cur);
  }
  return out;
}

// ---------------------------------------------------------------- Doppeltes

/** Kennung des Inhalts: Dieselbe Datei ein zweites Mal gewählt? (Größe, Anfang, Mitte, Ende) */
export async function fingerprint(f: Blob): Promise<string> {
  const piece = 65536;
  const at = f.size <= piece * 3 ? [[0, f.size]] : [[0, piece], [(f.size - piece) >> 1, (f.size + piece) >> 1], [f.size - piece, f.size]];
  let h = 2166136261;
  for (const [a, b] of at) for (const x of new Uint8Array(await f.slice(a, b).arrayBuffer())) h = Math.imul(h ^ x, 16777619);
  return `${f.size}-${(h >>> 0).toString(36)}`;
}

const grams = (s: string): Set<string> => {
  const w = s.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  const out = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
};
const gramCache = new Map<string, Set<string>>();
const gramsOf = (s: string) => {
  let g = gramCache.get(s);
  if (!g) {
    if (gramCache.size > 400) gramCache.clear();
    gramCache.set(s, (g = grams(s)));
  }
  return g;
};
/** Derselbe Text, vielleicht einmal als PDF und einmal als Foto? Einzelne Lesefehler stören nicht. */
export function sameText(a: string, b: string): boolean {
  const x = gramsOf(a), y = gramsOf(b);
  if (Math.min(x.size, y.size) < 8) return x.size === y.size && a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim() && !!a.trim();
  if (Math.min(x.size, y.size) < Math.max(x.size, y.size) * 0.7) return false;
  let n = 0;
  for (const g of x) if (y.has(g)) n++;
  return n / Math.min(x.size, y.size) >= 0.8;
}
