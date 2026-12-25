// Verbindet Lernkarten mit Speicher und Oberfläche: Stapel aus Listen, Material und Themen zusammenstellen, einschätzen.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { SUBJECTS, loadTasks, topicById } from '../../lernen/faecher';
import type { SubjectId, TaskSource } from '../../lernen/typen';
import {
  TOPIC_SUBJECTS,
  cardBook,
  deckId,
  listDeck,
  materialDeck,
  ownDeck,
  parseDeckId,
  progressOfSession,
  rateOwn,
  rateStats,
  topicDeck,
  type Deck,
  type FlashCard,
  type Rating,
} from '../../karten/karten';
import { getState, noteCards, setKnown, useStore } from '../../vocab/store';
import type { WordStats } from '../../vocab/types';

let topicSources: readonly TaskSource[] | null = null;
let loading: Promise<readonly TaskSource[]> | null = null;
/** Aufgaben der eingebauten Fächer (eigene Dateien, einmal geladen) */
function loadTopics() {
  loading ??= Promise.all(TOPIC_SUBJECTS.map((s) => loadTasks(s.id)))
    .then((all) => (topicSources = all.flat()))
    .catch((err) => {
      loading = null; // beim nächsten Öffnen noch einmal versuchen
      throw err;
    });
  return loading;
}

export interface Decks {
  decks: Deck[];
  /** Themen der eingebauten Fächer sind da · kommen noch · ließen sich nicht laden */
  topics: 'da' | 'laden' | 'fehler';
  retry: () => void;
}

export function useDecks(): Decks {
  const lists = useStore((s) => s.lists);
  const materials = useStore((s) => s.materials);
  const tasks = useStore((s) => s.tasks);
  const own = cardBook.use((b) => b.own);
  const [sources, setSources] = useState(topicSources);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (sources) return;
    let alive = true;
    loadTopics().then(
      (s) => alive && setSources(s),
      (err) => {
        console.warn('Themen nicht geladen', err);
        if (alive) setFailed(true);
      },
    );
    return () => void (alive = false);
  }, [turn]);
  const decks = useMemo(
    () => [
      ...own.map(ownDeck),
      ...lists.map(listDeck),
      ...materials.map((m) => materialDeck(m, tasks)),
      ...(sources ? TOPIC_SUBJECTS.flatMap((s) => s.topics.map((t) => topicDeck(t.id, sources, tasks))).filter((d): d is Deck => !!d) : []),
    ],
    [own, lists, materials, tasks, sources],
  );
  return {
    decks,
    topics: sources ? 'da' : failed ? 'fehler' : 'laden',
    retry: () => {
      setFailed(false);
      setTurn((n) => n + 1);
    },
  };
}

/** Ein Stapel. undefined: wird noch geladen, null: gibt es nicht (mehr) */
export function useDeck(id: string): Deck | null | undefined {
  const { decks, topics } = useDecks();
  const deck = decks.find((d) => d.id === id);
  if (deck) return deck;
  return parseDeckId(id)?.kind === 'thema' && topics === 'laden' ? undefined : null;
}

/** Karte einschätzen. Ergebnis: macht genau diese Einschätzung wieder rückgängig. */
export function rate(deck: Deck, card: FlashCard, rating: Rating, now = Date.now()): () => void {
  const before = statsNow(deck, card.id);
  put(deck, card.id, rateStats(before, rating, now));
  noteCards(1, now);
  return () => {
    put(deck, card.id, before);
    noteCards(-1, now);
  };
}

/** Stand direkt aus dem Speicher – beim schnellen Tippen kann die Anzeige noch einen Schritt zurückliegen */
function statsNow(deck: Deck, id: string): WordStats | undefined {
  if (deck.kind === 'liste') return getState().lists.find((l) => l.id === deck.ref)?.entries.find((e) => e.id === id)?.stats;
  if (deck.kind === 'eigen') return cardBook.get().own.find((d) => d.id === deck.ref)?.cards.find((c) => c.id === id)?.stats;
  return getState().tasks[id];
}

function put(deck: Deck, id: string, stats: WordStats | undefined) {
  if (deck.kind === 'eigen') rateOwn(deck.ref, id, stats);
  else setKnown(deck.kind === 'liste' ? { listId: deck.ref, id } : { id }, stats);
}

/** Angefangener Durchgang: Name und Stand, ohne dafür die Karten aller Fächer zu laden */
export interface OpenRound {
  id: string;
  name: string;
  subject: SubjectId;
  done: number;
  total: number;
}

/** Der zuletzt angefangene Durchgang (Startseite) */
export function useOpenRound(): OpenRound | null {
  const lists = useStore((s) => s.lists);
  const materials = useStore((s) => s.materials);
  const { use, own } = cardBook.use((b) => b);
  return useMemo(() => {
    const open = Object.entries(use)
      .filter(([, u]) => u.session)
      .sort((a, b) => b[1].at - a[1].at);
    for (const [id, u] of open) {
      const at = parseDeckId(id);
      const what =
        at?.kind === 'liste'
          ? lists.find((l) => l.id === at.ref) && { name: lists.find((l) => l.id === at.ref)!.name, subject: 'vokabeln' as const }
          : at?.kind === 'material'
            ? materials.find((m) => m.id === at.ref)
            : at?.kind === 'eigen'
              ? own.find((d) => d.id === at.ref)
              : at && topicById(at.ref) && { name: topicById(at.ref)!.name, subject: SUBJECTS.find((s) => s.topics.some((t) => t.id === at.ref))!.id };
      if (!what) continue; // Stapel gibt es nicht mehr
      const { done, total } = progressOfSession(u.session!);
      return { id, name: what.name, subject: what.subject, done, total };
    }
    return null;
  }, [use, own, lists, materials]);
}

export { deckId };

/** „Heute“, „Gestern“, „vor 3 Tagen“ */
export function ago(at: number, now = Date.now()): string {
  if (!at) return 'Noch nicht gelernt';
  const day = (t: number) => new Date(t).setHours(12, 0, 0, 0);
  const d = Math.round((day(now) - day(at)) / 864e5);
  if (d <= 0) return 'Heute gelernt';
  if (d === 1) return 'Gestern gelernt';
  if (d < 14) return `Vor ${d} Tagen gelernt`;
  return `Zuletzt am ${new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`;
}

/** Bild für eine Karte: verkleinern, damit der Speicher nicht vollläuft. Bleibt auf dem Gerät. */
export async function pictureOf(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } catch {
    throw new Error('Dieses Bild lässt sich nicht öffnen.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
