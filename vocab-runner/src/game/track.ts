// Hindernisse und Münzen entlang der Strecke – reine Logik (testbar).
// Der Erzeuger baut Reihe für Reihe einen garantiert lösbaren Weg („Pfad“): Pro Reihe darf der Pfad höchstens
// eine Spur wechseln, Bahnen stehen nie auf dem Pfad, Sprung- und Rutschhindernisse nur mit genug Abstand.
import { KEEP_BEHIND, LANE_X, PLAYER, POWER, POWER_KINDS, POWER_SPAWN, SMASH, START_CLEAR, VIEW_AHEAD, type PowerKind } from './config';
import { lerp, weighted, type Rng } from './util';

/** crate: Kistenstapel bzw. Tonkrüge – zu hoch zum Springen, als Einziges mit dem Hammer zu zerschlagen */
export type ObstacleKind = 'barrier' | 'overhead' | 'tram' | 'crate';

/**
 * Fassung des Streckenbaus. Aus derselben Zahl entsteht nur mit derselben Fassung dieselbe Strecke – hochzählen, sobald
 * sich hier oder an den Abständen in config.ts etwas ändert (Ghost-Aufnahmen merken sich die Fassung).
 */
export const TRACK_VERSION = 1;

export interface ObstacleSpec {
  len: number;
  /** Halbe Breite der Trefferbox (etwas kleiner als das Modell – fühlt sich fairer an). */
  halfW: number;
  y0: number;
  y1: number;
}

export const SPEC: Record<ObstacleKind, ObstacleSpec> = {
  barrier: { len: 0.4, halfW: 0.98, y0: 0, y1: 0.92 },
  overhead: { len: 0.5, halfW: 1.02, y0: 1.22, y1: 3.4 },
  tram: { len: 10.6, halfW: 1.04, y0: 0, y1: 3.5 },
  crate: { len: 1.1, halfW: 0.94, y0: 0, y1: 2.05 },
};

/** Nur dafür vorgesehene Hindernisse lassen sich zerschlagen. */
export const breakable = (kind: ObstacleKind) => kind === 'crate';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  lane: number;
  /** Vordere Kante (wird zuerst erreicht). Bei fahrenden Bahnen der Treffpunkt. */
  s: number;
  len: number;
  /** 0 = steht. Sonst fährt sie entgegen: vordere Kante = s + k·(s − Position der Figur). */
  k: number;
  variant: number;
  hit: boolean;
}

export interface Coin {
  id: number;
  s: number;
  lane: number;
  y: number;
  taken: boolean;
  bonus?: boolean;
}

/** Einsammelbares Power-up (schwebt über der Spur). */
export interface PowerUp {
  id: number;
  kind: PowerKind;
  s: number;
  lane: number;
  y: number;
  taken: boolean;
}

/** Schlüssel der Schatzsuche: genau einer je Abschnitt zwischen zwei Toren. */
export interface KeyItem {
  id: number;
  s: number;
  lane: number;
  y: number;
  taken: boolean;
}

export const POWER_Y = 1.15;

export interface PathPoint {
  s: number;
  lane: number;
  action: 'none' | 'jump' | 'slide';
}

export const nearEdge = (o: Obstacle, playerS: number) => (o.k ? o.s + o.k * (o.s - playerS) : o.s);

export interface SpawnContext {
  /** Erwartete Geschwindigkeit, wenn die Figur s erreicht. */
  speedAt(s: number): number;
  /** Schwierigkeit 0–1 bei s. */
  difficultyAt(s: number): number;
  /** Gesperrter Bereich (Tore), der [s0, s1] schneidet. */
  reserved(s0: number, s1: number): { s0: number; s1: number } | null;
  /** Steht zwischen s0 und s1 ein Tor? (Fahrweg entgegenkommender Bahnen) */
  gateIn(s0: number, s1: number): boolean;
}

export const COIN_Y = 0.95;

export class Spawner {
  obstacles: Obstacle[] = [];
  coins: Coin[] = [];
  powerups: PowerUp[] = [];
  keys: KeyItem[] = [];
  /** Liegt im laufenden Abschnitt schon ein Schlüssel? */
  private keyDone = false;
  /** Der garantierte Weg (nur für Tests und Fehlersuche). */
  path: PathPoint[] = [];
  frontier: number;
  private pathLane = 1;
  /** Bis hier ist eine Spur durch eine Bahn belegt (für die Wegplanung). */
  private blockedUntil = [0, 0, 0];
  /** Bis hier darf in einer Spur nichts Neues stehen (Fahrweg entgegenkommender Bahnen). */
  private keepClearUntil = [0, 0, 0];
  private lastActionS = -1e9;
  private gentle = true;
  private nextId = 1;
  /** Ab hier darf das nächste Power-up liegen. */
  private nextPowerS: number;
  /** Bis hier stehen mehr Kisten als sonst: Kurz davor lag ein Hammer. */
  private cratesUntil = -1;
  /**
   * Fokus-Modus: Neue Reihen bestehen nur aus Münzen. Gewürfelt wird trotzdem wie immer, damit die Strecke danach dieselbe
   * bleibt – für den Ghost und fürs Duell.
   */
  calm = false;
  /** Zuletzt gewürfelte Hindernisse, auch wenn sie inzwischen weggeräumt sind */
  private lately: { lane: number; s: number }[] = [];
  readonly keepPath: boolean;
  readonly withPowers: boolean;
  readonly withKeys: boolean;

  constructor(
    private rng: Rng,
    private ctx: SpawnContext,
    opts: { start?: number; keepPath?: boolean; powerups?: boolean; keys?: boolean } = {},
  ) {
    this.frontier = opts.start ?? START_CLEAR;
    this.keepPath = !!opts.keepPath;
    this.withPowers = opts.powerups !== false;
    this.withKeys = !!opts.keys;
    this.nextPowerS = this.frontier + POWER_SPAWN.first;
  }

  fill(upTo: number) {
    let guard = 0;
    while (this.frontier < upTo && guard++ < 200) this.row();
  }

  /** Entfernt alles, was weit genug hinter der Figur liegt. */
  prune(playerS: number) {
    const limit = playerS - KEEP_BEHIND;
    this.obstacles = this.obstacles.filter((o) => nearEdge(o, playerS) + o.len > limit);
    this.coins = this.coins.filter((c) => c.s > limit && !(c.taken && c.s < playerS - 2));
    this.powerups = this.powerups.filter((p) => p.s > limit && !(p.taken && p.s < playerS - 2));
    this.keys = this.keys.filter((p) => p.s > limit && !(p.taken && p.s < playerS - 2));
    if (this.keepPath) return;
    while (this.path.length > 64) this.path.shift();
  }

  /** Nach einem Sturz: Bereich frei räumen. Gibt die entfernten Hindernisse zurück. */
  clear(s0: number, s1: number, playerS: number): Obstacle[] {
    const gone: Obstacle[] = [];
    this.obstacles = this.obstacles.filter((o) => {
      const a = nearEdge(o, playerS);
      const hit = a < s1 && a + o.len > s0;
      if (hit) gone.push(o);
      return !hit;
    });
    return gone;
  }

  /** Bonusmünzen nach einer richtigen Antwort (im hindernisfreien Bereich hinter dem Tor). */
  bonusTrail(lane: number, s0: number, count: number, spacing = 2.1): Coin[] {
    const out: Coin[] = [];
    for (let i = 0; i < count; i++) {
      const c: Coin = { id: this.nextId++, s: s0 + i * spacing, lane, y: COIN_Y, taken: false, bonus: true };
      out.push(c);
      this.coins.push(c);
    }
    return out;
  }

  /** Goldregen: Münzen in Wellen auf allen drei Spuren. Der Abschnitt wird frei geräumt (Ergebnis: entfernte Hindernisse). */
  goldRain(s0: number, s1: number, playerS: number, spacing: number): Obstacle[] {
    const gone = this.clear(s0 - 2, s1 + 4, playerS);
    this.coins = this.coins.filter((c) => c.taken || c.s < s0 - 1 || c.s > s1 + 1);
    for (let i = 0; s0 + i * spacing <= s1; i++)
      for (const lane of [0, 1, 2]) this.coins.push({ id: this.nextId++, s: s0 + i * spacing, lane, y: COIN_Y + 0.28 * (1 + Math.sin(i * 0.75 + lane * 1.4)), taken: false, bonus: true });
    return gone;
  }

  private place(kind: ObstacleKind, lane: number, s: number, len = SPEC[kind].len, k = 0): Obstacle {
    const o: Obstacle = { id: this.nextId++, kind, lane, s, len, k, variant: Math.floor(this.rng() * 4), hit: false };
    this.obstacles.push(o);
    this.lately.push({ lane, s });
    return o;
  }

  private coin(lane: number, s: number, y = COIN_Y) {
    this.coins.push({ id: this.nextId++, s, lane, y, taken: false });
  }

  private trail(lane: number, from: number, to: number, spacing = 2.1) {
    if (to - from < spacing * 2) return;
    const n = Math.floor((to - from) / spacing);
    const off = from + ((to - from) - n * spacing) / 2;
    for (let i = 0; i <= n; i++) this.coin(lane, off + i * spacing);
  }

  private row() {
    const { rng, ctx } = this;
    const s0 = this.frontier;
    const first = this.nextId;
    this.lately = this.lately.filter((o) => o.s > s0 - 1);
    const v = ctx.speedAt(s0);
    const d = ctx.difficultyAt(s0);
    const gapT = lerp(1.3, 0.85, d) + rng() * lerp(0.45, 0.25, d);
    const s = s0 + gapT * v;

    const zone = ctx.reserved(s - v * 0.5, s + 1);
    if (zone) {
      // Torbereich: frei lassen. Danach kann die Figur in jeder Spur sein → erste Reihe sanft.
      this.frontier = Math.max(zone.s1, s0 + 1);
      // Liegen die Tore so dicht, dass keine Reihe dazwischen passt, kommt der Schlüssel in die freie Lücke
      const ks = Math.max(s0 + 3, this.blockedUntil[this.pathLane] + 2);
      if (this.withKeys && !this.keyDone && ks < zone.s0 - 1) this.keys.push({ id: this.nextId++, s: ks, lane: this.pathLane, y: POWER_Y, taken: false });
      this.gentle = true;
      this.keyDone = false;
      return;
    }

    const prevLane = this.pathLane;
    const lead = v * 0.5;
    const cands = [prevLane - 1, prevLane, prevLane + 1].filter((l) => l >= 0 && l <= 2 && this.blockedUntil[l] <= s - lead);
    const lane = cands.length ? weighted(rng, cands.map((l) => [l, l === prevLane ? 1 : 1.35] as [number, number])) : prevLane;
    const shifted = lane !== prevLane;

    // Pfadspur: eventuell springen oder rutschen
    let action: PathPoint['action'] = 'none';
    const actionGap = s - this.lastActionS > v * 1.0;
    if (!this.gentle && actionGap && (!shifted || gapT > 1.0) && this.keepClearUntil[lane] <= s && rng() < lerp(0.2, 0.55, d)) {
      action = rng() < 0.55 ? 'jump' : 'slide';
      this.place(action === 'jump' ? 'barrier' : 'overhead', lane, s);
      this.lastActionS = s;
    }

    // Übrige Spuren
    const wall = action !== 'none' && !this.gentle && rng() < 0.12 + 0.25 * d;
    let blocks = 0;
    // Hinter einem Hammer: neben dem Weg reichlich Kisten, meist zwei Stapel hintereinander
    const rich = s < this.cratesUntil;
    const others = [0, 1, 2].filter((l) => l !== lane);
    if (rng() < 0.5) others.reverse();
    for (const l of others) {
      if (this.blockedUntil[l] > s || this.keepClearUntil[l] > s) {
        blocks++;
        continue;
      }
      if (wall) {
        this.place(action === 'jump' ? 'barrier' : 'overhead', l, s);
        continue;
      }
      const maxBlocks = this.gentle ? 1 : 2;
      const canBlock = blocks < maxBlocks;
      const kind = weighted<string>(rng, [
        ['none', lerp(1.3, 0.35, d)],
        ['barrier', canBlock ? 0.5 : 0.4],
        ['overhead', canBlock ? 0.42 : 0.3],
        ['crate', !canBlock ? 0 : rich ? 9 : 0.3],
        ['tram', canBlock ? lerp(0.55, 1.15, d) : 0],
        ['moving', canBlock && d > 0.22 && !this.gentle ? lerp(0.05, 0.5, d) : 0],
      ]);
      if (kind === 'none') continue;
      if (kind === 'barrier' || kind === 'overhead') {
        this.place(kind, l, s);
        continue;
      }
      if (kind === 'crate') {
        this.place(kind, l, s);
        const next = s + SPEC.crate.len + 2.4;
        if (rich && !ctx.reserved(next - 2, next + 4)) {
          this.place(kind, l, next);
          this.blockedUntil[l] = next + SPEC.crate.len + 1;
        }
        blocks++;
        continue;
      }
      const double = d > 0.35 && rng() < 0.3;
      const len = SPEC.tram.len * (double ? 2 : 1);
      if (kind === 'tram') {
        if (ctx.reserved(s - 2, s + len + 4)) continue;
        this.place('tram', l, s, len);
        this.blockedUntil[l] = s + len + v * 0.25;
      } else {
        const k = lerp(0.35, 0.7, d) * (0.85 + rng() * 0.3);
        const travel = (k * VIEW_AHEAD) / (1 + k) + len + 6;
        if (ctx.reserved(s - 2, s + len / (1 + k) + 4) || ctx.gateIn(s - 2, s + travel)) continue;
        this.place('tram', l, s, len, k);
        this.blockedUntil[l] = s + len / (1 + k) + v * 0.3;
        this.keepClearUntil[l] = s + travel;
      }
      blocks++;
    }

    // Power-up gelegentlich am Anfang der Lücke auf dem Pfad (dort ist sicher frei), Münzen erst dahinter
    let trailFrom = Math.max(s0 + 2.5, this.blockedUntil[lane] + 2);
    const trailTo = s - (action === 'none' ? 1.5 : 4.8);
    if (this.withPowers && s0 >= this.nextPowerS && trailTo - trailFrom > 5) {
      const kind = weighted(rng, POWER_KINDS.map((k) => [k, POWER[k].weight] as [PowerKind, number]));
      const ps = trailFrom + 1.4;
      this.powerups.push({ id: this.nextId++, kind, s: ps, lane, y: POWER_Y, taken: false });
      this.nextPowerS = s + lerp(POWER_SPAWN.gapMin, POWER_SPAWN.gapMax, rng());
      if (kind === 'hammer') this.cratesUntil = ps + SMASH.rich * v;
      trailFrom = ps + 2.2;
    }
    // Schlüssel: der erste passende Platz im Abschnitt, ebenfalls sicher auf dem Pfad
    if (this.withKeys && !this.keyDone && trailTo - trailFrom > 4.5) {
      const ks = trailFrom + 1.2;
      this.keys.push({ id: this.nextId++, s: ks, lane, y: POWER_Y, taken: false });
      this.keyDone = true;
      trailFrom = ks + 2.2;
    }
    // Münzen entlang des Pfads, über Sprunghindernisse im Bogen, unter Rutschhindernissen tief
    if (rng() < lerp(0.8, 0.55, d)) this.trail(lane, trailFrom, trailTo);
    if (action === 'jump') {
      for (let i = -3; i <= 3; i++) {
        const t = i / 3.6;
        this.coin(lane, s + i * 1.55, COIN_Y + 1.55 * (1 - t * t));
      }
    } else if (action === 'slide') {
      for (let i = -2; i <= 2; i++) this.coin(lane, s + i * 1.6, 0.48);
    }
    // gelegentlich eine Münzreihe in einer freien Nachbarspur
    if (!wall && rng() < 0.18) {
      const free = others.filter((l) => this.blockedUntil[l] < s0 && this.keepClearUntil[l] < s0 && !this.lately.some((o) => o.lane === l && o.s < s + 1));
      if (free.length) this.trail(free[Math.floor(rng() * free.length)], s0 + 3, s - 3);
    }

    if (this.calm) {
      this.obstacles = this.obstacles.filter((o) => o.id < first);
      this.coins = this.coins.filter((c) => c.id < first);
      this.trail(lane, trailFrom, s - 1);
      action = 'none';
    }

    this.path.push({ s, lane, action });
    this.pathLane = lane;
    this.gentle = false;
    this.frontier = s;
  }
}

/** Trefferprüfung Figur ↔ Hindernis. */
export interface Hit {
  o: Obstacle;
  frontal: boolean;
}

export function testHit(o: Obstacle, playerS: number, prevS: number, x: number, y: number, h: number): Hit | null {
  const spec = SPEC[o.kind];
  const near = nearEdge(o, playerS);
  if (playerS + PLAYER.halfD < near || playerS - PLAYER.halfD > near + o.len) return null;
  const dx = Math.abs(x - LANE_X[o.lane]);
  const reach = spec.halfW + PLAYER.halfW;
  if (dx >= reach) return null;
  if (y + h <= spec.y0 || y >= spec.y1) return null;
  const wasBefore = prevS + PLAYER.halfD <= nearEdge(o, prevS) + 0.06;
  // Nur die Kante gestreift (mitten im Spurwechsel) → seitliches Anstoßen statt Sturz
  const frontal = wasBefore && reach - dx > 0.38;
  return { o, frontal };
}
