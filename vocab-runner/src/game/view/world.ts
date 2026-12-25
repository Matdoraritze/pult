// Die Spielwelt: Abschnitte zu je 24 m werden vor der Figur aufgestellt und hinter ihr wieder abgebaut. Jeder
// Abschnitt liegt in zwei Fassungen vor: nah mit allen Einzelheiten, fern vereinfacht.
import { Box3, BufferGeometry, Frustum, Group, Matrix4, Mesh, type Camera, type ShaderMaterial } from 'three';
import type { WorldId } from '../../modi/welten';
import { CHUNK_LEN, VIEW_AHEAD } from '../config';
import { smoothstep } from '../util';
import { clearMaterial, glassMaterial, leafMaterial, signMaterial, waterMaterial } from './materials';
import { solidMaterial } from './shading';
import { CAST_FIXED, type Casters } from './shadows';
import { ChunkFactory, type PartSet } from './world/factory';
import { horizonGeometry, horizonMesh } from './world/horizon';
import { HALL_FROM, HALL_TO, baseOf, keyOf, type PartName } from './world/names';
import { VARIANTS, ZoneSequence, isCave, type ChunkInfo, type ChunkKind, type ZoneKind } from './world/sequence';
import { signTexture } from './world/signs';
import { EXIT_OPEN, PORTAL_FACE } from './world/tunnel';

export { VARIANTS, ZoneSequence, type ChunkInfo, type ChunkKind, type ZoneKind };

const L = CHUNK_LEN;
const PARTS: readonly PartName[] = ['g', 'glass', 'clear', 'water', 'leaf', 'sign'];
/** Diese Teile werfen Schatten: Körper und Laub */
const SOLID = PARTS.indexOf('g');
const LEAF = PARTS.indexOf('leaf');
const EMPTY = new BufferGeometry();
/** so weit reicht der Schatten – neue Netze dahinter ändern nichts daran */
const SHADOW_REACH = 125;

/** Platz für wachsende Antworttafeln, siehe signRoom (sonst 1,6) */
const ROOM: Partial<Record<ZoneKind, number>> = { tunnel: 1.15, hoehle: 1.15, station: 1.18, bridge: 1.4 };

/** Rauschen von Fluss und Wasserfällen */
const WATER: Partial<Record<ZoneKind, number>> = { bridge: 0.45, hof: 0.15, pfad: 0.3, schlucht: 1, garten: 0.8, hoehle: 0.25 };

/** Gegenden mit Bäumen und Ranken am Wegrand */
const TREES: ReadonlySet<ZoneKind> = new Set<ZoneKind>(['city', 'park', 'hof', 'pfad', 'garten']);

/** Ein Tunnel auf der Strecke: Einfahrt und Ausfahrt (absolute Meter) und seine laufende Nummer. */
export interface TunnelSpan {
  entry: number;
  exit: number;
  index: number;
}

/** Ein aufgestellter Abschnitt: je ein Netz für Boden und Variante und jede Materialart. */
class ChunkView {
  readonly group = new Group();
  readonly base: Mesh[] = [];
  readonly body: Mesh[] = [];
  info!: ChunkInfo;
  /** gezeigte Fassung: true = fern, null = noch nichts */
  far: boolean | null = null;
  baseFar: boolean | null = null;
  seen = true;

  constructor(mats: Record<PartName, ShaderMaterial>) {
    this.group.matrixAutoUpdate = false;
    for (const list of [this.base, this.body])
      PARTS.forEach((p, i) => {
        const m = new Mesh(undefined, mats[p]);
        m.matrixAutoUpdate = false;
        m.frustumCulled = false;
        m.visible = false;
        if (p === 'water') m.renderOrder = 10;
        if (i === SOLID || i === LEAF) m.layers.enable(CAST_FIXED);
        list.push(m);
        this.group.add(m);
      });
  }

  fill(list: Mesh[], set: PartSet, mirror: boolean) {
    PARTS.forEach((p, i) => {
      const g = set[p === 'sign' && mirror ? 'signMirrored' : p];
      const m = list[i];
      m.visible = !!g;
      if (!g) return;
      m.geometry = g;
      const s = (g.userData.scale as number) ?? 1;
      m.scale.set(mirror ? -s : s, s, s);
      m.updateMatrix();
      m.matrixWorldNeedsUpdate = true;
    });
  }

  hide() {
    for (const m of this.base) m.visible = false;
    for (const m of this.body) m.visible = false;
    this.far = null;
    this.baseFar = null;
  }

  show(on: boolean) {
    if (on === this.seen) return;
    this.seen = on;
    for (const list of [this.base, this.body]) for (const m of list) on ? m.layers.enable(0) : m.layers.disable(0);
  }
}

export class World {
  readonly root = new Group();
  readonly horizon: Mesh;
  factory: ChunkFactory;
  /** die gerade gebauten Abschnitte (für bewegte Elemente wie Boote) – gleiche Reihenfolge wie live */
  readonly chunks: ChunkInfo[] = [];
  /** Tunnel in der Nähe, der Reihe nach */
  readonly tunnels: TunnelSpan[] = [];
  /** so weit (m um die Kamera) reicht die genaue Fassung */
  near = 62;
  /** so viel bleibt hinter der Figur stehen (im Menü mehr: dort schaut die Kamera zurück) */
  keep = 130;
  /** in Reichweite des Schattens ist etwas aufgetaucht, das vorher fehlte */
  changed = true;
  /** Bildbogen aller Schilder (auch für Züge und Hindernisse) */
  readonly signs = { value: signTexture() };
  private mats: Record<PartName, ShaderMaterial>;
  private live: ChunkView[] = [];
  private free: ChunkView[] = [];
  private seq: ZoneSequence;
  private nextS = -6 * L;
  private tunnelCount = 0;
  private quiet = true;
  private warm = new Group();
  private frustum = new Frustum();
  private box = new Box3();
  private m4 = new Matrix4();

  constructor(
    private seed: number,
    smoothLeaves: boolean,
    public theme: WorldId = 'stadt',
  ) {
    const sign = signMaterial(this.signs);
    this.mats = { g: solidMaterial(), glass: glassMaterial(), clear: clearMaterial(), water: waterMaterial(), leaf: leafMaterial(smoothLeaves), sign, signMirrored: sign };
    this.seq = new ZoneSequence(seed, theme);
    this.factory = new ChunkFactory(theme);
    this.horizon = horizonMesh(theme);
    this.warm.position.y = -900;
    this.root.add(this.horizon, this.warm);
  }

  /**
   * Andere Spielwelt oder Gegend aufbauen: Alles Stehende verschwindet, die Strecke beginnt mit dem Startplatz der Welt.
   * @param favor diese Zone kommt gleich danach und kehrt oft wieder
   * @param clearSky nur Gegenden ohne Dach über dem Weg
   */
  setTheme(theme: WorldId, favor: ZoneKind | null = null, clearSky = false) {
    for (const v of this.live) this.release(v);
    this.live.length = this.chunks.length = this.tunnels.length = 0;
    this.tunnelCount = 0;
    this.seq = new ZoneSequence(this.seed, theme, clearSky);
    this.seq.calm = this.quiet;
    this.seq.favor = favor;
    this.changed = true;
    if (theme === this.theme) return;
    this.theme = theme;
    const old = this.factory;
    this.warm.clear();
    // Die Netze hängen noch an den abgelegten Abschnitten – erst austauschen, dann freigeben
    for (const v of this.free) for (const m of [...v.base, ...v.body]) m.geometry = EMPTY;
    old.dispose();
    this.factory = new ChunkFactory(theme);
    this.horizon.geometry.dispose();
    this.horizon.geometry = horizonGeometry(theme);
  }

  /** Alles, was am Anfang im Bild ist, bauen lassen (der Rest folgt im Hintergrund). */
  async prepare(playerS: number) {
    this.place(playerS);
    const keys: string[] = [];
    for (const v of this.live) {
      const i = v.info;
      const far = Math.max(i.s0 - playerS, playerS - i.s0 - L) > this.near;
      const b = baseOf(i.kind);
      if (b) keys.push(keyOf(b, 0, far));
      keys.push(keyOf(i.kind, i.variant, far));
    }
    await this.factory.ready([...new Set(keys)]);
  }

  /** Einen Schwung neuer Netze auf die Grafikkarte bringen: einmal unsichtbar unter der Welt mitzeichnen. */
  private upload(max: number) {
    this.warm.clear();
    const f = this.factory.fresh;
    for (let i = 0; i < max && f.length; i++) {
      const set = f.shift()!;
      for (const p of [...PARTS, 'signMirrored'] as PartName[]) {
        const g = set[p];
        if (!g) continue;
        const m = new Mesh(g, this.mats[p]);
        m.frustumCulled = false;
        m.scale.setScalar(0.0001);
        this.warm.add(m);
      }
    }
  }

  /** Alles Fertige auf einmal hochladen (Start, wiederhergestellte Grafik). */
  uploadAll(again = false) {
    if (again) {
      this.factory.fresh.length = 0;
      this.factory.fresh.push(...this.factory.sets());
    }
    this.upload(Infinity);
  }

  private place(playerS: number) {
    const min = playerS - this.keep - L;
    while (this.live.length && this.live[0].info.s0 + L < min) {
      this.release(this.live.shift()!);
      this.chunks.shift();
    }
    if (!this.live.length) this.nextS = Math.floor(min / L) * L;
    while (this.nextS < playerS + VIEW_AHEAD + L) this.append();
  }

  /** Welt so verschieben, dass um die Figur herum alles vorhanden ist. */
  update(playerS: number, cam: Camera) {
    this.place(playerS);
    const camS = -cam.position.z;
    this.horizon.position.set(cam.position.x * 0.9, 0, cam.position.z);
    this.horizon.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const v of this.live) {
      const i = v.info;
      // Fassung wählen; die nahe erst zeigen, wenn sie fertig ist
      const wantFar = Math.max(i.s0 - camS, camS - i.s0 - L) > this.near;
      if (v.far !== wantFar) {
        const set = this.factory.get(keyOf(i.kind, i.variant, wantFar));
        if (set) {
          // Fassungswechsel ändern den Schatten kaum, die nächste Karte bringt sie mit
          if (v.far === null && Math.abs(i.s0 - camS) < SHADOW_REACH) this.changed = true;
          v.fill(v.body, set, i.mirror);
          v.far = wantFar;
        }
      }
      const b = baseOf(i.kind);
      if (b && v.baseFar !== wantFar) {
        const set = this.factory.get(keyOf(b, 0, wantFar));
        if (set) {
          if (v.baseFar === null && Math.abs(i.s0 - camS) < SHADOW_REACH) this.changed = true;
          v.fill(v.base, set, false);
          v.baseFar = wantFar;
        }
      }
      // großzügig, weil sich die Strecke in der Ferne biegt
      this.box.min.set(-90, -16, -i.s0 - L);
      this.box.max.set(90, 34, -i.s0 + 1);
      v.show(this.frustum.intersectsBox(this.box));
    }
    this.upload(1);
  }

  /** Feste Netze, deren Schatten in das Lichtfenster fallen kann. */
  readonly casters: Casters = (view, solid, leaves) => {
    for (const v of this.live) {
      this.box.min.set(-17, -1, -v.info.s0 - L);
      this.box.max.set(17, 19, -v.info.s0);
      if (!view.intersectsBox(this.box)) continue;
      for (const list of [v.base, v.body]) {
        if (list[SOLID].visible) solid.push(list[SOLID]);
        if (list[LEAF].visible) leaves.push(list[LEAF]);
      }
    }
  };

  /** Bahnhofshalle in der Nähe: Beginn und Ende des Dachs (m). Zwei Bahnhöfe stehen nie direkt hintereinander. */
  roofAt(s: number): { from: number; to: number } | null {
    let from = -Infinity;
    let to = Infinity;
    let any = false;
    for (const c of this.chunks) {
      if (c.zone !== 'station' || c.s0 + L < s - 20) continue;
      if (any && c.s0 > to + 1) break; // der nächste Bahnhof
      any = true;
      if (c.kind === 'stationStart') from = c.s0 + HALL_FROM;
      to = c.kind === 'stationEnd' ? c.s0 + HALL_TO : c.s0 + L;
    }
    return any ? { from, to } : null;
  }

  /** Den nächsten Abschnitt an die Strecke anbauen. */
  private append() {
    const info = this.seq.next(this.nextS);
    const v = this.free.pop() ?? new ChunkView(this.mats);
    v.info = info;
    v.group.position.set(0, 0, -info.s0);
    v.group.updateMatrix();
    v.group.matrixWorldNeedsUpdate = true;
    this.root.add(v.group);
    this.live.push(v);
    this.chunks.push(info);
    if (info.kind === 'tunnelIn' || info.kind === 'hoehleIn') this.tunnels.push({ entry: info.s0 + PORTAL_FACE, exit: Infinity, index: this.tunnelCount++ });
    if ((info.kind === 'tunnelOut' || info.kind === 'hoehleOut') && this.tunnels.length) this.tunnels[this.tunnels.length - 1].exit = info.s0 + L - EXIT_OPEN;
    while (this.tunnels.length && this.tunnels[0].exit < this.nextS - VIEW_AHEAD - 3 * L) this.tunnels.shift();
    this.nextS += L;
  }

  private release(v: ChunkView) {
    v.hide();
    this.root.remove(v.group);
    this.free.push(v);
  }

  /** Ruhige Kulisse ohne neue Tunnel ein- oder ausschalten. */
  set calm(on: boolean) {
    this.quiet = on;
    this.seq.calm = on;
  }

  /** Diese Zone soll bald kommen und oft wiederkehren (Abenteuer-Etappen). */
  set favor(zone: ZoneKind | null) {
    this.seq.favor = zone;
  }

  /** Ruhige Kulisse einschalten und die erste Stelle ab s liefern, ab der es keinen Tunnel mehr gibt. */
  openAir(s: number): number {
    this.calm = true;
    while (this.seq.inTunnel) this.append();
    for (const l of this.live) if (isCave(l.info.zone)) s = Math.max(s, l.info.s0 + L + 30);
    return s;
  }

  /** Liegt bei s ein Tunnelabschnitt? */
  isTunnel(s: number): boolean {
    return isCave(this.zoneAt(s)?.zone);
  }

  /** Wie viel Wasser hört man bei s? */
  waterAt(s: number): number {
    return WATER[this.zoneAt(s)?.zone ?? 'city'] ?? 0;
  }

  /** Stehen bei s Bäume am Weg? */
  hasTrees(s: number): boolean {
    return TREES.has(this.zoneAt(s)?.zone ?? 'station');
  }

  /** Welche Zone liegt bei s? */
  zoneAt(s: number): ChunkInfo | null {
    for (const l of this.live) if (s >= l.info.s0 && s < l.info.s0 + L) return l.info;
    return null;
  }

  /**
   * Wie stark dürfen die Antworttafeln eines Tores bei s in der Ferne wachsen, ohne in Wände, Dächer oder
   * Leuchten zu ragen? Tunnel: kaum (Leuchten ab 6,3 m), Bahnhof: wenig (Bahnsteigkanten und Uhren),
   * Brücke: bis kurz vor das Fachwerk (±5,4 m), sonst bis vor Laternen und Baumkronen.
   */
  signRoom(s: number): number {
    const zones = [this.zoneAt(s - 2)?.zone, this.zoneAt(s)?.zone, this.zoneAt(s + 2)?.zone];
    if (zones.some((z) => z === undefined)) return 1;
    return Math.min(...zones.map((z) => ROOM[z!] ?? 1.6));
  }

  /** Tunnel, in dem s liegt (mit etwas Spielraum davor). */
  tunnelAt(s: number, before = 0): TunnelSpan | null {
    for (const t of this.tunnels) if (s > t.entry - before && s < t.exit) return t;
    return null;
  }

  /**
   * 0 = draußen, 1 = tief im Tunnel – gemessen an der Kamera (das, was man sieht). Hinein wird es hinter dem Portal
   * dunkel, hinaus schon vor der Öffnung heller (Tageslicht fällt herein).
   */
  tunnelFactor(s: number): number {
    const t = this.tunnelAt(s, 4);
    if (!t) return 0;
    const fIn = smoothstep(t.entry - 4, t.entry + 14, s);
    const fOut = Number.isFinite(t.exit) ? smoothstep(2, 30, t.exit - s) : 1;
    return Math.min(fIn, fOut);
  }

  dispose() {
    this.factory.dispose();
    this.horizon.geometry.dispose();
    for (const m of new Set(Object.values(this.mats))) m.dispose();
  }
}
