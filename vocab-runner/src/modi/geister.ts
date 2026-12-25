// Gespeicherte Ghosts: eigene Läufe, gegen die man noch einmal antreten kann. Liegt nur in diesem Browser.
import { DEFAULT_CHARACTER, CHARACTERS } from '../game/characters';
import { TEMPO } from '../game/config';
import { MILESTONES, TapeCurve, cleanTape, compareTapes, type Duel, type Tape } from '../game/ghost';
import { TRACK_VERSION } from '../game/track';
import { shelf } from '../vocab/ablage';
import { uid } from '../vocab/text';
import type { Tempo } from '../vocab/types';
import { WORLDS, type WorldId } from './welten';

/** Alles, was dieselbe Strecke noch einmal ergibt */
export interface TrackKey {
  /** Fassung des Streckenbaus: Ändert er sich, passt eine alte Aufnahme nicht mehr zur Strecke */
  track: number;
  seed: number;
  tempo: Tempo;
  interval: number;
  think: number;
  world: WorldId;
}

export interface SavedGhost extends TrackKey {
  id: string;
  at: number;
  character: string;
  score: number;
  correct: number;
  tape: Tape;
}

export interface GhostBook {
  /** Gegen diesen Ghost geht der nächste freie Lauf (null: ohne) */
  rival: string | null;
  ghosts: SavedGhost[];
  /** Bestzeiten: „normal.500“ → Sekunden */
  times: Record<string, number>;
}

/** Mehr Aufnahmen werden nicht behalten: Zum Speichern ersetzt man dann eine. */
export const MAX_GHOSTS = 6;
/** Kürzere Läufe taugen nicht als Gegner */
export const MIN_GHOST_METRES = 80;

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function cleanGhost(raw: unknown): SavedGhost | null {
  const g = raw as Partial<SavedGhost> | null;
  if (!g || typeof g !== 'object') return null;
  const tape = cleanTape(g.tape);
  if (!tape || !positive(g.seed) || !positive(g.track) || !positive(g.interval) || !positive(g.think)) return null;
  if (!g.tempo || !(g.tempo in TEMPO) || !WORLDS.some((w) => w.id === g.world)) return null;
  return {
    id: typeof g.id === 'string' && g.id ? g.id : uid('g'),
    at: positive(g.at) ? g.at : 0,
    track: g.track,
    seed: g.seed,
    tempo: g.tempo,
    interval: Math.min(20, Math.max(5, g.interval)),
    think: Math.min(30, g.think),
    world: g.world as WorldId,
    character: CHARACTERS.some((c) => c.id === g.character) ? (g.character as string) : DEFAULT_CHARACTER,
    score: positive(g.score) ? g.score : 0,
    correct: positive(g.correct) ? g.correct : 0,
    tape,
  };
}

export const ghostBook = shelf<GhostBook>({
  key: 'ghosts',
  version: 1,
  empty: () => ({ rival: null, ghosts: [], times: {} }),
  clean(raw) {
    const b = raw as Partial<GhostBook> | null;
    if (!b || typeof b !== 'object' || !Array.isArray(b.ghosts)) return null;
    // Eine unlesbare Aufnahme nimmt die anderen nicht mit
    const ghosts = b.ghosts.map(cleanGhost).filter((g): g is SavedGhost => !!g).slice(0, MAX_GHOSTS);
    if (b.ghosts.length && !ghosts.length) return null;
    const times = Object.fromEntries(Object.entries(b.times && typeof b.times === 'object' ? b.times : {}).filter(([k, v]) => /^\w+\.\d+$/.test(k) && positive(v) && v > 0));
    return { rival: ghosts.some((g) => g.id === b.rival) ? b.rival! : null, ghosts, times };
  },
  merge(mine, theirs) {
    const have = new Set(mine.ghosts.map((g) => g.id));
    const times = { ...theirs.times };
    for (const [k, v] of Object.entries(mine.times)) times[k] = Math.min(v, times[k] ?? Infinity);
    return { rival: mine.rival, ghosts: [...mine.ghosts, ...theirs.ghosts.filter((g) => !have.has(g.id))].slice(0, MAX_GHOSTS), times };
  },
  isEmpty: (b) => !b.ghosts.length && !Object.keys(b.times).length,
});

export const findGhost = (id: string | null | undefined) => ghostBook.get().ghosts.find((g) => g.id === id) ?? null;

/** Passt die Aufnahme noch zur heutigen Strecke, und ist ihre Welt offen? */
export const ghostUsable = (g: SavedGhost, worlds: readonly WorldId[]) => g.track === TRACK_VERSION && worlds.includes(g.world);

/** Der gewählte Gegner für den nächsten freien Lauf */
export function rival(worlds: readonly WorldId[]): SavedGhost | null {
  const g = findGhost(ghostBook.get().rival);
  return g && ghostUsable(g, worlds) ? g : null;
}

export function setRival(id: string | null) {
  ghostBook.set({ ...ghostBook.get(), rival: id });
}

/** Lauf aufheben. replace: an die Stelle dieses Ghosts. null: kein Platz mehr. */
export function saveGhost(g: Omit<SavedGhost, 'id' | 'track'>, replace?: string): SavedGhost | null {
  const b = ghostBook.get();
  const next: SavedGhost = { ...g, id: uid('g'), track: TRACK_VERSION };
  const i = replace ? b.ghosts.findIndex((x) => x.id === replace) : -1;
  if (i < 0 && b.ghosts.length >= MAX_GHOSTS) return null;
  const ghosts = i < 0 ? [next, ...b.ghosts] : b.ghosts.map((x, k) => (k === i ? next : x));
  ghostBook.set({ ...b, ghosts, rival: b.rival === replace && replace ? next.id : b.rival });
  return next;
}

export function deleteGhost(id: string) {
  const b = ghostBook.get();
  ghostBook.set({ ...b, ghosts: b.ghosts.filter((g) => g.id !== id), rival: b.rival === id ? null : b.rival });
}

/** Rückgängig nach dem Löschen: an dieselbe Stelle zurück */
export function restoreGhost(g: SavedGhost, index: number, asRival: boolean) {
  const b = ghostBook.get();
  if (b.ghosts.some((x) => x.id === g.id) || b.ghosts.length >= MAX_GHOSTS) return;
  const ghosts = [...b.ghosts];
  ghosts.splice(index, 0, g);
  ghostBook.set({ ...b, ghosts, rival: asRival ? g.id : b.rival });
}

export interface NewBest {
  metres: number;
  time: number;
  /** vorherige Bestzeit (fehlt beim ersten Mal) */
  before?: number;
}

/** Zeiten an den runden Marken festhalten. Gibt die Verbesserung an der weitesten Marke zurück. */
export function noteTimes(tape: Tape, tempo: Tempo): NewBest | null {
  const b = ghostBook.get();
  const curve = new TapeCurve(tape);
  const times = { ...b.times };
  let best: NewBest | null = null;
  for (const metres of MILESTONES) {
    const time = curve.timeAt(metres);
    if (time === null) break;
    const key = `${tempo}.${metres}`;
    const before = times[key];
    if (before !== undefined && time >= before - 0.005) continue;
    times[key] = Math.round(time * 100) / 100;
    best = { metres, time, ...(before !== undefined ? { before } : {}) };
  }
  if (best) ghostBook.set({ ...b, times });
  return best;
}

export const againstGhost = (mine: Tape, g: SavedGhost): Duel => compareTapes(mine, g.tape);

/** „2:31,4“ */
export const raceTime = (sec: number) => {
  const tenths = Math.round(sec * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor((tenths % 600) / 10)).padStart(2, '0')},${tenths % 10}`;
};
