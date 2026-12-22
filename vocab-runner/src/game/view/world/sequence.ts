// Folge der Zonen: Innenstadt, Bahnhof, Tunnel, Brücke, Park – endlos und ohne Wiederholung direkt hintereinander.
import { makeRng, pick, range, type Rng } from '../../util';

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
  | 'parkOut';

export type ZoneKind = 'city' | 'station' | 'tunnel' | 'bridge' | 'park';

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
};

export interface ChunkInfo {
  s0: number;
  kind: ChunkKind;
  zone: ZoneKind;
  variant: number;
  mirror: boolean;
}

/** Erzeugt eine endlose, abwechslungsreiche Folge von Abschnitten. */
export class ZoneSequence {
  private queue: { kind: ChunkKind; zone: ZoneKind }[] = [];
  private last: ZoneKind = 'city';
  private rng: Rng;
  private lastVariant = new Map<ChunkKind, number>();
  private quiet = true;

  constructor(seed: number) {
    this.rng = makeRng(seed ^ 0x5bd1e995);
    // Start in der Innenstadt
    for (let i = 0; i < 9; i++) this.queue.push({ kind: 'city', zone: 'city' });
  }

  /** Ruhige Kulisse (Startbildschirm, Figurenauswahl): keine Tunnel planen – im Dunkeln sieht man die Figur nicht. */
  set calm(on: boolean) {
    this.quiet = on;
    // Ein geplanter, aber noch nicht begonnener Tunnel entfällt; ein begonnener muss zu Ende gebaut werden.
    if (on && this.queue[0]?.kind === 'tunnelIn') this.queue.length = 0;
  }

  /** Steht als Nächstes noch ein Stück eines begonnenen Tunnels an? */
  get inTunnel(): boolean {
    return this.queue[0]?.zone === 'tunnel';
  }

  next(s0: number): ChunkInfo {
    if (!this.queue.length) this.plan();
    const { kind, zone } = this.queue.shift()!;
    const n = VARIANTS[kind];
    let variant = Math.floor(this.rng() * n);
    if (n > 1 && variant === this.lastVariant.get(kind)) variant = (variant + 1) % n;
    this.lastVariant.set(kind, variant);
    // Bahnhöfe nie spiegeln (Schrift auf den Schildern)
    const mirror = kind === 'city' || kind === 'park' || kind === 'parkIn' || kind === 'parkOut' ? this.rng() < 0.5 : false;
    return { s0, kind, zone, variant, mirror };
  }

  private plan() {
    const r = this.rng;
    const options = (['station', 'tunnel', 'bridge', 'park', 'city'] as ZoneKind[]).filter((z) => z !== this.last && !(this.quiet && z === 'tunnel'));
    const zone = this.last !== 'city' && r() < 0.45 ? 'city' : pick(r, options);
    const n = (a: number, b: number) => Math.floor(range(r, a, b + 1));
    const push = (kind: ChunkKind, count = 1) => {
      for (let i = 0; i < count; i++) this.queue.push({ kind, zone });
    };
    switch (zone) {
      case 'city':
        push('city', n(5, 10));
        break;
      case 'park':
        push('parkIn');
        push('park', n(3, 7));
        push('parkOut');
        break;
      case 'station':
        push('stationStart');
        push('station', n(2, 4));
        push('stationEnd');
        break;
      case 'tunnel':
        push('tunnelIn');
        push('tunnel', n(3, 7));
        push('tunnelOut');
        break;
      case 'bridge':
        push('bridgeIn');
        push('bridge', n(3, 6));
        push('bridgeOut');
        break;
    }
    this.last = zone;
  }
}
