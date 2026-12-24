// Seiten gliedern: Überschriften, Fließtext, Aufzählungen, Tabellen, Merksätze, Bildunterschriften und Aufgaben
// auseinanderhalten. Was sich nicht sicher lesen lässt, wird gemeldet statt geraten.
import { findVerb } from './satz';

export type BlockType = 'heading' | 'text' | 'list' | 'table' | 'caption' | 'task';

export interface Block {
  type: BlockType;
  page: number;
  /** Fließtext, Überschrift, Beschriftung oder Einleitung einer Aufzählung */
  text: string;
  /** Ebene der Überschrift: 1 = Titel */
  level?: number;
  /** Punkte einer Aufzählung */
  items?: string[];
  /** Tabelle: Zeilen mit Zellen; `head`, wenn die erste Zeile die Spalten benennt */
  rows?: string[][];
  head?: string[];
  /** Merksatz, Kasten „Wichtig“ */
  key?: boolean;
}

/** Aufgaben und Arbeitsaufträge aus Büchern und Arbeitsblättern */
export const TASK_LINE =
  /^(?:Erkläre|Erklärt|Erläutere|Erläutert|Beschreibe|Beschreibt|Nenne|Nennt|Vergleiche|Vergleicht|Begründe|Begründet|Beurteile|Bewerte|Analysiere|Diskutiere|Diskutiert|Lies|Lest|Notiere|Notiert|Arbeite|Arbeitet|Ordne|Ordnet|Fasse|Fasst|Stelle|Stellt|Zeichne|Zeichnet|Untersuche|Untersucht|Recherchiere|Recherchiert|Überlege|Überlegt|Schreibe|Schreibt|Finde|Findet|Finden Sie|Fülle|Ergänze|Kreuze|Markiere|Unterstreiche|Beschrifte|Verbinde|Trage|Berechne|Gib|Gebt|Setze|Betrachte|Betrachtet|Formuliere|Werte|Erstelle|Erstellt|Sammle|Bildet|Skizziere|Benenne|Charakterisiere|Interpretiere|Prüfe|Überprüfe|Vgl|Siehe|Aufgabe|Aufgaben|Übung|Arbeitsauftrag|Hausaufgabe)\b/;
const TASK_HEAD = /^(?:Aufgaben?|Übung(?:en)?|Arbeitsauftr[aä]ge?|Hausaufgaben?|Fragen(?: zum Text)?|Teste dich.*|Arbeite mit dem Text.*)\s*:?$/i;
const KEY = /^(?:Merke|Merksatz|Merkkasten|Wichtig|Definition|Achtung|Beachte|Fazit|Info(?:box)?|Gut zu wissen|Tipp|Zusammenfassung)\s*[:!–]\s*/i;
const CAPTION = /^(?:Abb(?:ildung|\.)?|Bild|Grafik|Karte|Foto|Schaubild|Diagramm|Fig\.?)\s*\d{0,3}[a-z]?\s*[:.–-]\s*/i;
const SOURCE = /^(?:Quellen?|Bildnachweis|Nach|Aus)\s*:\s/;
const FORM = /_{3,}|\.{6,}|…{3,}|^(?:Name|Datum|Klasse|Fach)\s*:/;
const BULLET = /^(?:[•●▪■○◦‣⁃–—*·→-]|\d{1,2}[.)]|[a-z]\))\s+(?=\S)/u;
const SIGN = /^[•●▪■○◦‣⁃–—*·→-]/;
const SPLIT = /\s*\t\s*|\s{3,}|\s*\|\s*/;
/** „M1“, „Q 3a“: Kennungen von Materialien und Quellen */
const MARK = /^(?:M|Q|D|T|VT)\s?\d{1,3}[a-z]?\s+(?=\p{Lu})/u;

const normal = (raw: string) =>
  raw
    .replace(/\r/g, '')
    .replace(/[\u00ad\u200b\ufeff]/g, '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[„“”«»]/g, '"')
    .replace(/[‚‘’`´]/g, "'")
    .replace(/[\u2010\u2011]/g, '-');
const tidy = (l: string) => l.replace(/\s+/g, ' ').trim();
const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, '')
    .split(SPLIT)
    .map(tidy)
    .filter((c) => c && !/^:?-{2,}:?$/.test(c));

/** „DIE ZELLE“ → „Die Zelle“ (kurze Funktionswörter klein) */
const calm = (s: string) =>
  /\p{Ll}/u.test(s) || s.length < 5
    ? s
    : s
        .toLowerCase()
        .split(' ')
        .map((w, i) => (i && /^(?:im|in|am|an|auf|aus|bei|mit|und|oder|von|vom|zu|zum|zur|der|die|das|des|dem|den|ein|eine|für|nach|vor|durch|als)$/.test(w) ? w : w[0] ? w[0].toUpperCase() + w.slice(1) : w))
        .join(' ');

const NUMBERED = /^(?:Kapitel\s+)?(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+(?=\S)|^([IVX]{1,4})\.\s+(?=\S)|^([A-H])[.)]\s+(?=\S)/;

/** Sieht die Zeile wie eine Überschrift aus? (ohne Blick auf die Nachbarzeilen) */
export function headingLike(line: string): boolean {
  const t = line.replace(NUMBERED, '').replace(MARK, '');
  if (!t || t.length > 72 || /[.!;,:]$/.test(t) || /^["']?\p{Ll}/u.test(t) || SIGN.test(t) || /=/.test(t)) return false;
  // „1789: Sturm auf die Bastille“ und „Inflation: Wertverlust des Geldes“ sind Einträge
  if (/^(?:um |ca\. )?\d{1,4}(?:\s?[–-]\s?\d{1,4})?(?: [vn]\. Chr\.)?: /.test(t) || /^\p{Lu}[\p{L}-]{3,}: \p{Ll}/u.test(t)) return false;
  const words = t.split(' ');
  if (words.length > 10) return false;
  const last = words[words.length - 1].replace(/["')?]+$/, '');
  if (/\?$/.test(t)) return !TASK_LINE.test(t);
  // „Warum sich die Platten bewegen“ endet mit dem Verb, „Die Erdkruste ist in etwa“ hat es in der Mitte
  if (/^(?:Warum|Wie|Was|Wo|Wer|Wozu|Welche)\b/.test(t)) return true;
  if (/^(?:und|oder|der|die|das|den|dem|des|ein|eine|einer|von|zu|zur|zum|in|im|an|am|auf|mit|bei|für|als|sich|ist|sind|wird|werden|nur|etwa|auch)$/.test(last)) return false;
  return findVerb(words) < 0;
}

/** Eine Seite in Blöcke zerlegen. */
export function readPage(raw: string, page = 0): Block[] {
  const source = normal(raw).split('\n');
  const lines = source.map(tidy);
  const out: Block[] = [];
  const lengths = lines.filter((l) => l.length > 12).map((l) => l.length).sort((a, b) => a - b);
  const usual = lengths[Math.floor(lengths.length * 0.6)] ?? 0;
  // Umbrochener Fließtext? Dann enden viele lange Zeilen mitten im Satz
  const wrapped = lines.filter((l) => l.length > usual * 0.7 && l.length > 24 && !/[.!?:]["')]?$/.test(l)).length > 2;
  let cur = '';
  let tasks = false;
  let list: Block | null = null;

  const flush = () => {
    if (!cur) return;
    const key = KEY.test(cur);
    const text = cur.replace(KEY, '');
    if (text) out.push({ type: 'text', page, text, ...(key ? { key: true } : {}) });
    cur = '';
  };
  const endList = () => {
    list = null;
  };
  const join = (a: string, b: string) => (/\p{L}-$/u.test(a) && /^\p{Ll}/u.test(b) && !/^(?:und|oder|bzw)\b/.test(b) ? a.slice(0, -1) + b : /\p{L}-$/u.test(a) && /^\p{Lu}/u.test(b) ? a + b : `${a} ${b}`);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1] ?? '';
    if (!line || /^\d{1,3}$/.test(line) || /^(?:Seite|S\.)\s?\d{1,3}$/.test(line) || /^(?:Abb\.?|Bild|M|Q|D|T)\s?\d{1,3}[a-z]?$/i.test(line) || /^[^\p{L}\d]+$/u.test(line)) {
      flush();
      // Eine Leerzeile beendet die Aufzählung nur, wenn danach kein Punkt mehr folgt
      if (list && !BULLET.test(next)) endList();
      continue;
    }
    if (FORM.test(line)) {
      flush();
      endList();
      continue;
    }

    // Tabelle: mehrere Zeilen mit gleich vielen Zellen
    const row = cells(source[i]);
    if (row.length >= 2 && row.length <= 8) {
      const rows = [row];
      let k = i + 1;
      for (; k < source.length; k++) {
        if (/^[\s|:-]+$/.test(source[k]) && source[k].trim()) continue;
        const r = cells(source[k]);
        if (r.length !== row.length) break;
        rows.push(r);
      }
      if (rows.length >= 3 || (rows.length === 2 && row.length >= 3)) {
        flush();
        endList();
        out.push(table(rows, page));
        i = k - 1;
        continue;
      }
    }

    if (TASK_HEAD.test(line)) {
      flush();
      endList();
      tasks = true;
      out.push({ type: 'task', page, text: line });
      continue;
    }
    if (CAPTION.test(line)) {
      flush();
      endList();
      out.push({ type: 'caption', page, text: line.replace(CAPTION, '').replace(/\.$/, '') });
      continue;
    }
    if (SOURCE.test(line) && line.length < 120) {
      flush();
      continue;
    }

    const bullet = BULLET.test(line);
    const body = bullet ? line.replace(BULLET, '') : line;
    if (TASK_LINE.test(body) && !cur) {
      flush();
      endList();
      out.push({ type: 'task', page, text: body });
      // Fortsetzung des Auftrags
      while (lines[i + 1] && !BULLET.test(lines[i + 1]) && !/[.!?]$/.test(lines[i])) i++;
      continue;
    }

    // Überschrift
    const number = NUMBERED.exec(line);
    const fresh = !cur || /[.!?:]["')]?$/.test(cur);
    const nextNew = !next || /^["(]?[\p{Lu}\d]/u.test(next) || BULLET.test(next);
    const alone = !lines[i - 1] && !next;
    const short = !wrapped || alone || line.length < Math.max(usual * 0.8, 30) || (!!number && !!number[1]?.includes('.')) || (!lines[i - 1] && next.length > line.length * 1.5);
    // „1. Mund“, „2. Magen“ dicht untereinander sind eine Aufzählung, „1. Eigenschaften von Säuren“ mit Text danach nicht
    const numberedList = !!number && !number[1]?.includes('.') && (samePattern(lines, i, 1) || samePattern(lines, i, -1));
    if (fresh && nextNew && short && !numberedList && !(SIGN.test(line) && bullet) && headingLike(line) && !(list && !lines[i - 1] === false && !number)) {
      flush();
      endList();
      tasks = false;
      const text = calm(line.replace(NUMBERED, '').replace(MARK, '')).replace(/\s+[-–]\s+Zusammenfassung.*$/, '');
      out.push({ type: 'heading', page, text, level: number?.[1] ? number[1].split('.').length + 1 : 0 });
      continue;
    }
    if (tasks && !SIGN.test(line)) {
      out.push({ type: 'task', page, text: body });
      continue;
    }

    if (bullet && (SIGN.test(line) || numberedList || list)) {
      const lead = cur;
      if (!list) {
        // „Man unterscheidet drei Arten:“ direkt davor leitet die Aufzählung ein
        const intro = /:$/.test(lead) ? lead : '';
        if (intro) cur = '';
        flush();
        const before = out[out.length - 1];
        const label = intro || (before?.type === 'text' && /:$/.test(before.text) ? before.text : '');
        if (!intro && label) out.pop();
        list = { type: 'list', page, text: label.replace(/:$/, ''), items: [] };
        out.push(list);
      }
      list.items!.push(body);
      continue;
    }
    if (list?.items?.length) {
      const last = list.items[list.items.length - 1];
      // Zeile gehört noch zum letzten Punkt
      if (lines[i - 1] && !/[.!?]$/.test(last) && (/^\p{Ll}/u.test(line) || last.length > usual * 0.75)) {
        list.items[list.items.length - 1] = join(last, line);
        continue;
      }
      endList();
    }

    const text = cur ? line : line.replace(MARK, '');
    // „Ausgangsstoffe:“ vor einer Aufzählung bleibt für sich
    if (KEY.test(text)) flush();
    if (cur && /:$/.test(cur) && cur.length < 60 && fresh && !wrapped) flush();
    // Zeittafel und Glossar: jede Zeile ein eigener Eintrag
    if (cur && ENTRY.test(cur) && ENTRY.test(text)) flush();
    cur = cur ? join(cur, text) : text;
    // Notizen: Jede Zeile ist ein eigener Satz oder Stichpunkt
    if (!wrapped && !/[.!?:,;]$/.test(line) && /^\p{Lu}/u.test(next) && line.length < 60) flush();
  }
  flush();
  // Titel: die erste Überschrift, auf die gleich eine weitere folgt
  const heads = out.filter((b) => b.type === 'heading');
  if (heads.length) {
    const numbered = heads.some((b) => b.level);
    for (const b of heads) if (!b.level) b.level = numbered ? 1 : 2;
    if (out[0]?.type === 'heading' && !numbered) out[0].level = 1;
  }
  return out;
}

/** „1789: Sturm auf die Bastille“, „Inflation: rascher Wertverlust“ */
const ENTRY = /^(?:(?:\d{1,2}\. ?\p{L}+ )?\d{3,4}(?: ?(?:–|-|bis) ?\d{3,4})?(?: [vn]\. Chr\.)?\s?[:–-]\s|\p{Lu}[\p{L} -]{2,38}: )\S/u;

/** Steht in der Nachbarzeile dieselbe Art Nummerierung? */
function samePattern(lines: readonly string[], i: number, step: 1 | -1): boolean {
  const n = Number(/^(\d{1,2})[.)]\s/.exec(lines[i])?.[1] ?? NaN);
  if (Number.isNaN(n)) return false;
  let k = i + step;
  if (!lines[k]) k += step;
  return new RegExp(`^${n + step}[.)]\\s`).test(lines[k] ?? '');
}

const HEAD_WORD = /^(?:Begriff|Erklärung|Bedeutung|Merkmal|Jahr|Datum|Ereignis|Name|Beispiele?|Art|Stoff|Funktion|Aufgabe|Eigenschaft|Ort|Zeit|Person|Wirkung|Ursache|Folge|Land|Hauptstadt|Symbol|Element|Organ|Vorgang|Bestandteil|Bezeichnung|Formel|Phase)\b/i;

function table(rows: string[][], page: number): Block {
  const [first, ...rest] = rows;
  const wordy = first.every((c) => c.length <= 32 && !/\d{3}|[.!?]$/.test(c));
  const head = wordy && rest.length >= 1 && (first.length >= 3 || first.some((c) => HEAD_WORD.test(c)));
  return { type: 'table', page, text: '', rows: head ? rest : rows, ...(head ? { head: first } : {}) };
}

/** Text ohne Beiwerk, Absätze durch Leerzeilen getrennt (für die Suche nach Fundstellen). */
export function cleanText(raw: string): string {
  return readPage(raw).map(blockText).filter(Boolean).join('\n\n');
}
export function blockText(b: Block): string {
  if (b.type === 'list') return [b.text && `${b.text}:`, ...b.items!].filter(Boolean).join('\n\n');
  if (b.type === 'table') return [...(b.head ? [b.head] : []), ...b.rows!].map((r) => r.join(' · ')).join('\n\n');
  return b.text;
}

export interface Section {
  /** fest, solange die Überschrift gleich bleibt */
  id: string;
  title: string;
  /** übergeordnetes Kapitel */
  parent?: string;
  page: number;
  blocks: Block[];
  /** keine Überschrift vorhanden – der Name ist nur ein Behelf */
  unnamed?: boolean;
}

export const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Alle Seiten zu Abschnitten zusammenfassen. */
export function outline(pages: readonly { text: string; name?: string }[]): Section[] {
  const out: Section[] = [];
  let title = '';
  let chapter = '';
  const start = (name: string, page: number, unnamed = false): Section => {
    const parent = [title, chapter].filter((x) => x && x !== name).pop();
    let id = hash(name.toLowerCase()).toString(36);
    while (out.some((s) => s.id === id)) id += 'x';
    const s: Section = { id, title: name, page, blocks: [], ...(parent ? { parent } : {}), ...(unnamed ? { unnamed: true } : {}) };
    out.push(s);
    return s;
  };
  pages.forEach((p, page) => {
    const blocks = readPage(p.text, page);
    let cur = out[out.length - 1];
    if (blocks[0] && blocks[0].type !== 'heading') {
      // Seite ohne eigene Überschrift: setzt den letzten Abschnitt fort – oder steht für sich
      const own = cur && !cur.unnamed && blocks.some((b) => b.type === 'heading');
      if (!cur || (!own && !continues(cur, blocks[0]))) cur = start(p.name || `Seite ${page + 1}`, page, true);
      else if (continues(cur, blocks[0])) {
        // Satz läuft über den Seitenwechsel
        const last = cur.blocks[cur.blocks.length - 1];
        last.text = /\p{L}-$/u.test(last.text) ? last.text.slice(0, -1) + blocks[0].text : `${last.text} ${blocks[0].text}`;
        blocks.shift();
      }
    }
    for (const b of blocks) {
      if (b.type === 'heading') {
        const same = out.find((s) => s.title.toLowerCase() === b.text.toLowerCase());
        if (b.level === 1) {
          title = b.text;
          chapter = '';
        } else if (b.level === 2) chapter = '';
        cur = same ?? start(b.text, page);
        if (b.level === 2) chapter = b.text;
      } else (cur ??= start(p.name || `Seite ${page + 1}`, page, true)).blocks.push(b);
    }
  });
  return out;
}

/** Geht der letzte Satz der vorigen Seite hier weiter? */
const continues = (s: Section, b: Block) => {
  const last = s.blocks[s.blocks.length - 1];
  return !!last && last.type === 'text' && b.type === 'text' && !/[.!?:]["')]?$/.test(last.text) && /^\p{Ll}/u.test(b.text) && last.page < b.page;
};

/** Name des Materials: erste echte Überschrift, sonst Dateiname, sonst Datum. Kopfzeilen („Name: ____“) zählen nicht. */
export function titleOf(pages: readonly { text: string; name?: string }[]): string {
  const first = outline(pages).find((s) => !s.unnamed);
  const head = (first?.parent || first?.title || '').replace(/^(?:M ?)?\d+(?:\.\d+)*\.?\s+/, '').trim();
  if (head.length >= 4 && head.length <= 48 && !/[.!?;,:]$/.test(head) && /\p{L}{3}/u.test(head)) return head;
  const file = pages[0]?.name ?? '';
  if (file && !/^(?:Seite|Text) \d+$/.test(file)) return file.replace(/ · S\. \d+$/, '');
  return `Material vom ${new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`;
}
