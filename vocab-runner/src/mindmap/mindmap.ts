// Mindmaps: ein Baum aus Begriffen, der auf dem Gerät gespeichert wird. Alle Änderungen sind reine Funktionen
// (Mindmap rein, neue Mindmap raus) – so kostet Rückgängig nichts, und jede Regel lässt sich ohne Oberfläche prüfen.
import { SUBJECTS } from '../lernen/faecher';
import type { SubjectId } from '../lernen/typen';
import { shelf } from '../vocab/ablage';
import { tidy, uid } from '../vocab/text';

/** Farben der Äste: Weiße Schrift ist auf jeder gut zu lesen (Kontrast über 4,5) */
export const PALETTE: readonly { name: string; hex: string }[] = [
  { name: 'Orange', hex: '#d5430f' },
  { name: 'Petrol', hex: '#0d7f77' },
  { name: 'Violett', hex: '#7050e6' },
  { name: 'Gold', hex: '#9c6700' },
  { name: 'Blau', hex: '#1d6bd2' },
  { name: 'Himbeere', hex: '#cb3069' },
  { name: 'Grün', hex: '#2f7f3b' },
  { name: 'Grau', hex: '#5c6680' },
];

export type Lines = 'bogen' | 'gerade' | 'ecke';
export const LINE_NAMES: Record<Lines, string> = { bogen: 'Geschwungen', gerade: 'Gerade', ecke: 'Eckig' };

export interface MapNode {
  id: string;
  /** null: der Hauptbegriff in der Mitte */
  parent: string | null;
  text: string;
  /** Erklärung unter dem Begriff – wird zur Rückseite einer Lernkarte */
  note?: string;
  /** eigene Farbe (Nummer in PALETTE); sonst gilt die des Astes */
  color?: number;
  /** Hauptast links (−1) oder rechts (1) vom Hauptbegriff */
  side?: -1 | 1;
  /** von Hand verschoben: Abstand zur Mitte des übergeordneten Knotens. Das automatische Anordnen lässt ihn in Ruhe */
  at?: { x: number; y: number };
  /** Unterpunkte eingeklappt */
  folded?: boolean;
  /** Warum die automatische Erstellung hier unsicher war. Verschwindet, sobald jemand den Knoten geprüft hat */
  unsure?: string;
  /** Fundstelle */
  source?: { quote: string; place?: string };
}

export interface Origin {
  kind: 'material' | 'liste' | 'thema' | 'text';
  /** Kennung des Materials, der Liste oder des Themas */
  ref?: string;
  name: string;
}

export interface MindMap {
  id: string;
  name: string;
  subject: SubjectId;
  topic: string;
  nodes: MapNode[];
  lines: Lines;
  origin?: Origin;
  /** daraus erzeugter Kartenstapel und Fragen – ein zweiter Durchgang aktualisiert sie */
  deck?: string;
  quiz?: string;
  /** zählt schon als „selbst erstellt“ (Trophäen) */
  counted?: true;
  createdAt: number;
  updatedAt: number;
}

export const MAX_NODES = 400;
export const MAX_TEXT = 120;
export const MAX_NOTE = 400;

// ---------------------------------------------------------------- Lesen

export const rootOf = (m: Pick<MindMap, 'nodes'>) => m.nodes.find((n) => n.parent === null)!;
export const childrenOf = (m: Pick<MindMap, 'nodes'>, id: string) => m.nodes.filter((n) => n.parent === id);
export const nodeOf = (m: Pick<MindMap, 'nodes'>, id: string | null | undefined) => m.nodes.find((n) => n.id === id);

/** Weg vom Knoten bis zum Hauptbegriff, er selbst zuerst */
export function pathOf(m: Pick<MindMap, 'nodes'>, id: string): MapNode[] {
  const out: MapNode[] = [];
  for (let n = nodeOf(m, id); n && !out.includes(n); n = nodeOf(m, n.parent)) out.push(n);
  return out;
}

/** Knoten mit allem, was daran hängt */
export function branchOf(m: Pick<MindMap, 'nodes'>, id: string): Set<string> {
  const out = new Set([id]);
  for (let size = 0; size !== out.size; ) {
    size = out.size;
    for (const n of m.nodes) if (n.parent && out.has(n.parent)) out.add(n.id);
  }
  return out;
}

/** Farbe eines Knotens: eigene, sonst die des nächsten gefärbten Vorfahren */
export const colorOf = (m: Pick<MindMap, 'nodes'>, id: string) => pathOf(m, id).find((n) => n.color !== undefined)?.color ?? 7;

export const unsureNodes = (m: Pick<MindMap, 'nodes'>) => m.nodes.filter((n) => n.unsure);

// ---------------------------------------------------------------- Ändern

const patchNode = (m: MindMap, id: string, patch: (n: MapNode) => MapNode): MindMap => ({ ...m, nodes: m.nodes.map((n) => (n.id === id ? patch(n) : n)) });

/** Die Seite mit weniger Gewicht bekommt den nächsten Hauptast, damit nichts Bestehendes umspringt */
function lighterSide(m: MindMap): -1 | 1 {
  const root = rootOf(m).id;
  const weight = { '-1': 0, '1': 0 };
  for (const n of childrenOf(m, root)) weight[n.side ?? 1] += branchOf(m, n.id).size;
  return weight['1'] <= weight['-1'] ? 1 : -1;
}

/** Freie Farbe für einen neuen Hauptast: die am seltensten benutzte */
function freshColor(m: MindMap): number {
  const used = childrenOf(m, rootOf(m).id).map((n) => n.color);
  const count = PALETTE.map((_, i) => used.filter((c) => c === i).length);
  return count.slice(0, 7).indexOf(Math.min(...count.slice(0, 7)));
}

export type NodeInput = Pick<MapNode, 'text'> & Partial<Pick<MapNode, 'note' | 'color' | 'unsure' | 'source' | 'folded'>>;

const clean = (n: NodeInput): NodeInput => ({ ...n, text: tidy(n.text).slice(0, MAX_TEXT), note: n.note?.trim().slice(0, MAX_NOTE) || undefined });

/** Knoten anhängen. Ergebnis: neue Mindmap und Kennung des neuen Knotens (null: voll oder ohne Text) */
export function addNode(m: MindMap, parent: string, input: NodeInput): [MindMap, string | null] {
  const c = clean(input);
  if (!c.text || m.nodes.length >= MAX_NODES || !nodeOf(m, parent)) return [m, null];
  const id = uid('n');
  const main = nodeOf(m, parent)!.parent === null;
  const node: MapNode = { id, parent, ...c, ...(main ? { side: lighterSide(m), color: c.color ?? freshColor(m) } : {}) };
  const nodes = m.nodes.map((n) => (n.id === parent && n.folded ? { ...n, folded: false } : n));
  return [{ ...m, nodes: [...nodes, node] }, id];
}

/** Text, Erklärung oder Farbe ändern. Wer einen Knoten bearbeitet, hat ihn geprüft. */
export function editNode(m: MindMap, id: string, patch: Partial<Pick<MapNode, 'text' | 'note' | 'color'>>): MindMap {
  return patchNode(m, id, (n) => {
    const next = { ...n, ...patch };
    const c = clean(next);
    const { unsure: _checked, ...rest } = next;
    return { ...rest, text: c.text || n.text, note: c.note };
  });
}

export const confirmNode = (m: MindMap, id: string): MindMap => patchNode(m, id, ({ unsure: _checked, ...n }) => n);

export function removeNode(m: MindMap, id: string): MindMap {
  if (nodeOf(m, id)?.parent == null) return m;
  const gone = branchOf(m, id);
  return { ...m, nodes: m.nodes.filter((n) => !gone.has(n.id)) };
}

/** Knoten von Hand hinsetzen; alles daran wandert mit */
export const moveNode = (m: MindMap, id: string, at: { x: number; y: number }): MindMap =>
  patchNode(m, id, (n) => (n.parent === null ? n : { ...n, at: { x: Math.round(at.x), y: Math.round(at.y) } }));

export const foldNode = (m: MindMap, id: string, folded: boolean): MindMap => patchNode(m, id, (n) => ({ ...n, folded: folded || undefined }));

/** Unter einen anderen Knoten hängen (nie unter sich selbst oder die eigenen Unterpunkte) */
export function reparent(m: MindMap, id: string, parent: string): MindMap {
  const n = nodeOf(m, id);
  if (!n || n.parent === null || n.parent === parent || !nodeOf(m, parent) || branchOf(m, id).has(parent)) return m;
  const main = nodeOf(m, parent)!.parent === null;
  const { at: _free, side: _side, ...rest } = n;
  // ans Ende der neuen Geschwister
  const next: MapNode = { ...rest, parent, ...(main ? { side: lighterSide(m), color: n.color ?? colorOf(m, id) } : {}) };
  return { ...m, nodes: [...m.nodes.filter((x) => x.id !== id), next] };
}

/** Einen Platz nach oben oder unten in der Reihe der Geschwister */
export function shiftNode(m: MindMap, id: string, by: -1 | 1): MindMap {
  const n = nodeOf(m, id);
  if (!n || n.parent === null) return m;
  const row = childrenOf(m, n.parent).filter((x) => (x.side ?? 1) === (n.side ?? 1));
  const other = row[row.indexOf(n) + by];
  if (!other) return m;
  return { ...m, nodes: m.nodes.map((x) => (x === n ? other : x === other ? n : x)) };
}

/**
 * Hauptäste gleichmäßig verteilen. all: auch von Hand Verschobenes zurück in die Ordnung – das macht die Oberfläche nur
 * auf ausdrücklichen Wunsch.
 */
export function tidyUp(m: MindMap, all: boolean): MindMap {
  const main = childrenOf(m, rootOf(m).id);
  const size = main.map((n) => branchOf(m, n.id).size);
  const half = size.reduce((a, b) => a + b, 0) / 2;
  const right = new Set<string>();
  let sum = 0;
  main.forEach((n, i) => {
    // rechts im Uhrzeigersinn beginnen; wechseln, sobald die Hälfte dort liegt
    if (sum + size[i] / 2 <= half || !right.size) {
      right.add(n.id);
      sum += size[i];
    } else sum = Infinity;
  });
  return {
    ...m,
    nodes: m.nodes.map((n) => {
      const { at, ...rest } = n;
      const kept = all || !at ? rest : n;
      return n.parent === main[0]?.parent && main.includes(n) && (all || !at) ? { ...kept, side: right.has(n.id) ? 1 : -1 } : kept;
    }),
  };
}

// ---------------------------------------------------------------- Speicher

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function cleanMap(v: unknown): MindMap | null {
  const m = v as Partial<MindMap> | null;
  if (!m || typeof m !== 'object' || !text(m.id, 60) || !Array.isArray(m.nodes)) return null;
  const seen = new Set<string>();
  const nodes: MapNode[] = [];
  for (const raw of m.nodes as (Partial<MapNode> | null)[]) {
    if (!raw || typeof raw !== 'object' || !text(raw.id, 60) || seen.has(raw.id!) || !text(raw.text, MAX_TEXT)) continue;
    seen.add(raw.id!);
    const at = raw.at && Number.isFinite(raw.at.x) && Number.isFinite(raw.at.y) ? { x: raw.at.x, y: raw.at.y } : null;
    const quote = text(raw.source?.quote, 600);
    nodes.push({
      id: raw.id!,
      parent: typeof raw.parent === 'string' ? raw.parent : null,
      text: text(raw.text, MAX_TEXT),
      ...(text(raw.note, MAX_NOTE) ? { note: text(raw.note, MAX_NOTE) } : {}),
      ...(Number.isInteger(raw.color) && PALETTE[raw.color!] ? { color: raw.color } : {}),
      ...(raw.side === 1 || raw.side === -1 ? { side: raw.side } : {}),
      ...(at ? { at } : {}),
      ...(raw.folded === true ? { folded: true } : {}),
      ...(text(raw.unsure, 200) ? { unsure: text(raw.unsure, 200) } : {}),
      ...(quote ? { source: { quote, ...(text(raw.source?.place, 120) ? { place: text(raw.source?.place, 120) } : {}) } } : {}),
    });
  }
  const root = nodes.find((n) => n.parent === null);
  if (!root) return null;
  // Was nicht am Hauptbegriff hängt (verwaist oder im Kreis), kommt direkt an ihn
  const safe = nodes.map((n) => (n === root || pathOf({ nodes }, n.id).at(-1) === root ? n : { ...n, parent: root.id }));
  const o = m.origin;
  return {
    id: text(m.id, 60),
    name: text(m.name, 60) || root.text.slice(0, 60),
    subject: SUBJECTS.some((s) => s.id === m.subject) ? m.subject! : 'geschichte',
    topic: text(m.topic, 60),
    nodes: safe.slice(0, MAX_NODES),
    lines: m.lines && m.lines in LINE_NAMES ? m.lines : 'bogen',
    ...(o && typeof o === 'object' && text(o.name, 80) ? { origin: { kind: (['material', 'liste', 'thema', 'text'] as const).find((k) => k === o.kind) ?? 'text', name: text(o.name, 80), ...(text(o.ref, 80) ? { ref: text(o.ref, 80) } : {}) } } : {}),
    ...(text(m.deck, 60) ? { deck: text(m.deck, 60) } : {}),
    ...(text(m.quiz, 60) ? { quiz: text(m.quiz, 60) } : {}),
    ...(m.counted === true ? { counted: true as const } : {}),
    createdAt: num(m.createdAt),
    updatedAt: num(m.updatedAt),
  };
}

export const mapBook = shelf<{ maps: MindMap[] }>({
  key: 'mindmaps',
  version: 1,
  empty: () => ({ maps: [] }),
  clean(raw) {
    const list = (raw as { maps?: unknown[] } | null)?.maps;
    if (!Array.isArray(list)) return null;
    const maps = list.map(cleanMap).filter((m): m is MindMap => !!m);
    return list.length && !maps.length ? null : { maps };
  },
  merge(mine, theirs) {
    const maps = [...mine.maps];
    for (const m of theirs.maps) {
      const i = maps.findIndex((x) => x.id === m.id);
      if (i < 0) maps.push(m);
      else if (m.updatedAt > maps[i].updatedAt) maps[i] = m;
    }
    return { maps };
  },
  isEmpty: (b) => !b.maps.length,
});

export const findMap = (id: string) => mapBook.get().maps.find((m) => m.id === id) ?? null;

/** Leere Mindmap: nur der Hauptbegriff */
export function blankMap(name: string, subject: SubjectId, topic = ''): MindMap {
  const now = Date.now();
  const title = tidy(name).slice(0, 60) || 'Neue Mindmap';
  return { id: uid('mm'), name: title, subject, topic: tidy(topic).slice(0, 60), nodes: [{ id: uid('n'), parent: null, text: title }], lines: 'bogen', createdAt: now, updatedAt: now };
}

export function saveMap(m: MindMap): MindMap {
  const next = { ...m, updatedAt: Date.now() };
  const { maps } = mapBook.get();
  mapBook.set({ maps: maps.some((x) => x.id === m.id) ? maps.map((x) => (x.id === m.id ? next : x)) : [next, ...maps] });
  return next;
}

export function deleteMap(id: string): MindMap | null {
  const m = findMap(id);
  mapBook.set({ maps: mapBook.get().maps.filter((x) => x.id !== id) });
  return m;
}
export const restoreMap = (m: MindMap) => void (findMap(m.id) || mapBook.set({ maps: [m, ...mapBook.get().maps] }));

/** Kopie mit eigenen Kennungen; Kartenstapel und Fragen bleiben beim Original */
export function duplicateMap(m: MindMap): MindMap {
  const ids = new Map(m.nodes.map((n) => [n.id, uid('n')]));
  const { deck: _d, quiz: _q, ...rest } = m;
  return saveMap({ ...rest, id: uid('mm'), name: `${m.name} (Kopie)`.slice(0, 60), createdAt: Date.now(), nodes: m.nodes.map((n) => ({ ...n, id: ids.get(n.id)!, parent: n.parent && ids.get(n.parent)! })) });
}
