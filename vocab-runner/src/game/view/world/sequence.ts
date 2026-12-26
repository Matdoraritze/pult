// Folge der Zonen, endlos und ohne Wiederholung direkt hintereinander. Bahnhofsviertel: Innenstadt, Bahnhof, Tunnel,
// Brücke, Park. Tempelstadt: Tempelhof, Dschungelpfad, Schlucht, Wassergärten, Kristallhöhle.
import type { WorldId } from '../../../modi/welten';
import { makeRng, pick, range, type Rng } from '../../util';
import type { TownBlock } from './bauplan';

export type ChunkKind =
  | 'city'
  | 'stationStart'
  | 'station'
  | 'stationEnd'
  | 'tunnelIn'
  | 'tunnel'
  | 'tunnelOut'
  | 'bridgeIn'
  | 'bridge'
  | 'bridgeOut'
  | 'parkIn'
  | 'park'
  | 'parkOut'
  | 'hof'
  | 'pfadIn'
  | 'pfad'
  | 'pfadOut'
  | 'schluchtIn'
  | 'schlucht'
  | 'schluchtOut'
  | 'gartenIn'
  | 'garten'
  | 'gartenOut'
  | 'hoehleIn'
  | 'hoehle'
  | 'hoehleOut'
  // Wissensstadt: Häuser der gelernten Themen, siehe World.setTown
  | 'viertel'
  | 'tempelviertel';

export type ZoneKind = 'city' | 'station' | 'tunnel' | 'bridge' | 'park' | 'hof' | 'pfad' | 'schlucht' | 'garten' | 'hoehle';

export const VARIANTS: Record<ChunkKind, number> = {
  city: 6,
  stationStart: 1,
  station: 3,
  stationEnd: 1,
  tunnelIn: 1,
  tunnel: 2,
  tunnelOut: 1,
  bridgeIn: 1,
  bridge: 2,
  bridgeOut: 1,
  parkIn: 2,
  park: 4,
  parkOut: 2,
  hof: 6,
  pfadIn: 1,
  pfad: 4,
  pfadOut: 1,
  schluchtIn: 1,
  schlucht: 2,
  schluchtOut: 1,
  gartenIn: 1,
  garten: 4,
  gartenOut: 1,
  hoehleIn: 1,
  hoehle: 3,
  hoehleOut: 1,
  viertel: 1,
  tempelviertel: 1,
};

/** Eine Zone: ihre Abschnitte (Anfang, Mitte, Ende – oder nur Mitte) und wie viele Mittelstücke sie bekommt */
interface ZonePlan {
  parts: readonly [ChunkKind, ChunkKind, ChunkKind] | readonly [ChunkKind];
  count: readonly [number, number];
}

const ZONES: Record<ZoneKind, ZonePlan> = {
  city: { parts: ['city'], count: [5, 10] },
  park: { parts: ['parkIn', 'park', 'parkOut'], count: [3, 7] },
  station: { parts: ['stationStart', 'station', 'stationEnd'], count: [2, 4] },
  tunnel: { parts: ['tunnelIn', 'tunnel', 'tunnelOut'], count: [3, 7] },
  bridge: { parts: ['bridgeIn', 'bridge', 'bridgeOut'], count: [3, 6] },
  hof: { parts: ['hof'], count: [4, 8] },
  pfad: { parts: ['pfadIn', 'pfad', 'pfadOut'], count: [3, 7] },
  schlucht: { parts: ['schluchtIn', 'schlucht', 'schluchtOut'], count: [3, 6] },
  garten: { parts: ['gartenIn', 'garten', 'gartenOut'], count: [3, 6] },
  hoehle: { parts: ['hoehleIn', 'hoehle', 'hoehleOut'], count: [3, 7] },
};

/** Zonen je Welt; die erste ist der Startplatz und kommt am häufigsten vor. */
export const ZONES_OF: Record<WorldId, readonly ZoneKind[]> = {
  stadt: ['city', 'station', 'tunnel', 'bridge', 'park'],
  tempel: ['hof', 'schlucht', 'hoehle', 'garten', 'pfad'],
};

/** Alle Abschnittsarten einer Welt. */
export const kindsOf = (world: WorldId): ChunkKind[] => ZONES_OF[world].flatMap((z) => [...ZONES[z].parts]);

/** Tunnel und Höhle: Hier kommt kein Tageslicht hin. */
export const isCave = (zone: ZoneKind | undefined) => zone === 'tunnel' || zone === 'hoehle';

/** Über diesen Gegenden und Varianten ist etwas im Weg (Dach, Fachwerk, Bogen, Hängebrücke): kein Platz für den Wächter. */
const ROOFED = new Set<ZoneKind>(['station', 'tunnel', 'bridge', 'hoehle', 'pfad']);
const ARCHED: Partial<Record<ChunkKind, number>> = { hof: 4 };

/** Diese Abschnitte dürfen gespiegelt stehen: Sie haben weder Schrift noch feste Lichter auf einer Seite. */
const MIRROR = new Set<ChunkKind>(['city', 'park', 'parkIn', 'parkOut', 'hof', 'pfad', 'garten', 'schlucht']);

export interface ChunkInfo {
  s0: number;
  kind: ChunkKind;
  zone: ZoneKind;
  variant: number;
  mirror: boolean;
  /** Häuser, die hier stehen (nur Wissensstadt) */
  block?: TownBlock;
}

/** Erzeugt eine endlose, abwechslungsreiche Folge von Abschnitten. */
export class ZoneSequence {
  private queue: { kind: ChunkKind; zone: ZoneKind }[] = [];
  private last: ZoneKind;
  private rng: Rng;
  private lastVariant = new Map<ChunkKind, number>();
  private quiet = true;
  /** noch kein Abschnitt ausgegeben */
  private fresh = true;
  private liked: ZoneKind | null = null;
  /** Die Lieblingsgegend war noch nicht an der Reihe */
  private soon = false;

  constructor(
    seed: number,
    readonly world: WorldId = 'stadt',
    private clearSky = false,
  ) {
    this.rng = makeRng(seed ^ 0x5bd1e995);
    // Start in der Innenstadt bzw. im Tempelhof
    const zone = ZONES_OF[world][0];
    this.last = zone;
    for (let i = 0; i < 9; i++) this.queue.push({ kind: ZONES[zone].parts[0], zone });
  }

  /** Ruhige Kulisse (Startbildschirm, Figurenauswahl): keine Tunnel planen – im Dunkeln sieht man die Figur nicht. */
  set calm(on: boolean) {
    this.quiet = on;
    // Ein geplanter, aber noch nicht begonnener Tunnel entfällt; ein begonnener muss zu Ende gebaut werden.
    const next = this.queue[0];
    if (on && next && isCave(next.zone) && next.kind === ZONES[next.zone].parts[0]) this.queue.length = 0;
  }

  /** Lieblingsgegend (Abenteuer): kommt als Nächstes an die Reihe und danach besonders oft. */
  set favor(zone: ZoneKind | null) {
    this.liked = zone && ZONES_OF[this.world].includes(zone) ? zone : null;
    this.soon = !!this.liked && this.liked !== this.last;
    if (!this.liked || !this.soon) return;
    if (this.fresh) {
      // neue Strecke: Der Startplatz reicht nur bis kurz vor die Figur, dann beginnt die Gegend
      this.queue.length = Math.min(this.queue.length, 8);
      return;
    }
    // Was schon begonnen ist, wird nur noch abgeschlossen; was noch nicht begonnen hat, entfällt
    const end = this.queue[this.queue.length - 1];
    const { parts } = end ? ZONES[end.zone] : { parts: [] };
    const closing = parts.length === 3 && this.queue[0].kind !== parts[0] ? end : null;
    this.queue.length = 0;
    if (closing) this.queue.push(closing);
  }

  /** Steht als Nächstes noch ein Stück eines begonnenen Tunnels an? */
  get inTunnel(): boolean {
    return isCave(this.queue[0]?.zone);
  }

  next(s0: number): ChunkInfo {
    this.fresh = false;
    if (!this.queue.length) this.plan();
    const { kind, zone } = this.queue.shift()!;
    const n = VARIANTS[kind];
    let variant = Math.floor(this.rng() * n);
    if (n > 1 && variant === this.lastVariant.get(kind)) variant = (variant + 1) % n;
    if (this.clearSky && variant === ARCHED[kind]) variant = (variant + 1) % n;
    this.lastVariant.set(kind, variant);
    // Bahnhöfe nie spiegeln (Schrift auf den Schildern)
    const mirror = MIRROR.has(kind) ? this.rng() < 0.5 : false;
    return { s0, kind, zone, variant, mirror };
  }

  private plan() {
    const r = this.rng;
    const all = ZONES_OF[this.world];
    const [home, ...others] = all;
    const options = [...others, home].filter((z) => z !== this.last && !(this.quiet && isCave(z)) && !(this.clearSky && ROOFED.has(z)));
    let zone = this.last !== home && r() < 0.45 ? home : pick(r, options);
    const liked = this.liked;
    if (liked && options.includes(liked) && (this.soon || r() < 0.75)) zone = liked;
    // Höhle oder Tunnel als Ziel: Bis der Lauf beginnt, bleibt es hell – solange nur ein kurzes Stück Heimat
    const wait = !!liked && this.soon && isCave(liked) && this.quiet;
    if (wait) zone = home;
    if (zone === liked) this.soon = false;
    const { parts, count } = ZONES[zone];
    const n = wait ? 1 : Math.floor(range(r, count[0], count[1] + 1));
    const push = (kind: ChunkKind, times = 1) => {
      for (let i = 0; i < times; i++) this.queue.push({ kind, zone });
    };
    if (parts.length === 1) push(parts[0], n);
    else {
      push(parts[0]);
      push(parts[1], n);
      push(parts[2]);
    }
    this.last = zone;
  }
}
