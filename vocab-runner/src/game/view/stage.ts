// Die Bühne: Licht, Himmel, Schatten, Oberflächen und Bildausgabe an einem Ort. Spiel und Schaufenster benutzen sie
// gemeinsam – was hier eingestellt wird, gilt für alles im Bild.
import { Color, Vector3, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { WorldId } from '../../modi/welten';
import type { Season } from '../../vocab/types';
import { clamp, damp, smoothstep } from '../util';
import { LEAF_TEX, leafUrls, loadLeaves } from './materials';
import { cloneMood, mixMood, moodsOf, rainFor, rainy, type Mood } from './moods';
import { Pipeline, defaultLook, hdrSupported, type Look } from './pipeline';
import { QUALITY, type Quality, type QualityName } from './quality';
import { U, setFeatures } from './shading';
import { SunShadow, type Casters } from './shadows';
import { Sky } from './sky';
import { Surfaces, surfaceUrls } from './surfaces';
import type { TunnelSpan } from './world';

const _v = new Vector3();

/** Je Welt vier Tageszeiten; dahinter stehen dieselben noch einmal bei Regen */
const TIMES = 4;
const withRain = (dry: readonly Mood[]) => [...dry, ...dry.map(rainy)];

/** Höhle bzw. Tunnel je Welt: halbe Breite und Höhe des dunklen Raums, Farbe seines Lichts. */
const BORE: Record<WorldId, { w: number; h: number; light: readonly [number, number, number] }> = {
  stadt: { w: 4.8, h: 8.4, light: [1.0, 0.86, 0.66] },
  tempel: { w: 8.6, h: 12.4, light: [0.36, 0.94, 1.0] },
};

export interface StageFrame {
  dt: number;
  cam: PerspectiveCamera;
  /** Tunnel in der Nähe (absolute Meter) */
  tunnels: readonly TunnelSpan[];
  /** in der Nähe ist etwas Neues aufgetaucht: Schattenkarte erneuern */
  changed: boolean;
  /** Geschwindigkeitsrausch 0–1 */
  rush: number;
  /** überdachter Abschnitt in der Nähe (absolute Meter) */
  roof: { from: number; to: number } | null;
}

export class Stage {
  readonly look: Look = defaultLook();
  /** 0–1: Farben kurz zurücknehmen (falsche Antwort) */
  drain = 0;
  readonly sky: Sky;
  readonly hdr: boolean;
  /** Grafikstufe, die gerade gezeichnet wird … */
  quality: Quality;
  /** … und die gewünschte: Ihre Bilder laden vielleicht noch */
  private wanted: Quality;
  /** Spielwelt, die gerade gezeichnet wird, und die gewünschte */
  world: WorldId;
  private wantedWorld: WorldId;
  private leavesOf: WorldId | null = null;
  private moods: readonly Mood[];
  /** aktuelle Stimmung (gemischt) */
  readonly mood: Mood;
  private from = 0;
  private to = 0;
  private mix = 1;
  private applied = '';
  private surfaces: Surfaces | null = null;
  private fitting: Promise<void> | null = null;
  private shadow: SunShadow | null = null;
  private pipe!: Pipeline;
  private w = 4;
  private h = 4;
  private adapt = 1;
  private drift = 0;
  private bendS = 0;
  private bendK = 0;
  /** Überstrahlen und Lichtstrahlen dürfen bei Zeitnot entfallen */
  frugal = false;
  /** Bild ausgeben (Tests rechnen manchmal ohne Bild) */
  draw = true;
  /** Krümmung der Strecke an/aus (0–1) */
  curve = 1;
  /** Schattenwurf: die feste Welt und darüber alles Bewegliche */
  casters: Casters = () => {};
  movers: Object3D[] = [];

  constructor(
    private renderer: WebGLRenderer,
    private scene: Scene,
    q: QualityName,
    world: WorldId = 'stadt',
  ) {
    renderer.info.autoReset = false;
    // Weltmatrizen einmal je Bild berechnen (in render), nicht in jedem Durchgang
    scene.matrixWorldAutoUpdate = false;
    this.quality = this.wanted = QUALITY[q];
    this.hdr = hdrSupported(renderer);
    this.sky = new Sky(this.hdr);
    this.world = this.wantedWorld = world;
    this.moods = withRain(moodsOf(world));
    this.mood = cloneMood(this.moods[0]);
    scene.add(this.sky.mesh);
    this.build();
    this.applyWorld();
    this.applyMood();
  }

  private build() {
    const q = this.quality;
    // Die niedrige Stufe rechnet gleich in Bildschirmfarben: ohne Zwischenbild, wenn die Zeichenfläche selbst glättet
    const lite = q.name === 'low';
    const direct = lite || !this.hdr;
    const a = this.renderer.getContext().getContextAttributes();
    setFeatures({ shadow: q.shadow?.taps ?? 0, normalMaps: q.relief, direct, lite });
    this.shadow?.dispose();
    this.shadow = q.shadow ? new SunShadow(q.shadow.w, q.shadow.h, 105, LEAF_TEX) : null;
    this.pipe?.dispose();
    this.pipe = new Pipeline(this.renderer, { samples: q.samples, bloom: q.bloom && !direct, shafts: q.shafts && !direct, direct, screen: direct && !!a?.antialias && !!a.depth });
    this.pipe.setSize(this.w, this.h);
  }

  /** Bilder laden: Oberflächen, Wolken, Blattwerk. */
  async load() {
    this.leavesOf = null;
    await Promise.all([this.fitSurfaces(), this.sky.load(), this.fitLeaves()]);
    this.applied = '';
  }

  private async fitLeaves() {
    const w = this.wantedWorld;
    if (this.leavesOf === w) return;
    await loadLeaves(this.renderer, w);
    this.leavesOf = w;
  }

  /** Bilder einer anderen Welt schon holen. Danach liegen sie im Zwischenspeicher, und setWorld ist schnell. */
  async warm(world: WorldId) {
    await Promise.all(
      [...surfaceUrls(world, this.wanted.relief), ...leafUrls(world)].map(async (url) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Grafik nicht geladen: ${url.slice(0, 80)} (${res.status})`);
        await res.blob();
      }),
    );
  }

  /**
   * Spielwelt wechseln: Oberflächen und Blattwerk laden, dann Licht und Himmel umstellen. Bis dahin zeichnet die
   * bisherige Welt weiter – der Aufrufer blendet dazwischen ab.
   */
  async setWorld(world: WorldId, mood = 0) {
    this.wantedWorld = world;
    try {
      await Promise.all([this.fitSurfaces(), this.fitLeaves()]);
    } catch (err) {
      this.wantedWorld = this.world; // Bilder nicht erreichbar: bei der bisherigen bleiben
      await Promise.all([this.fitSurfaces(), this.fitLeaves()]).catch(() => {});
      throw err;
    }
    if (this.wantedWorld !== world) return;
    this.world = world;
    this.moods = withRain(moodsOf(world, this.snow));
    this.from = this.to = this.moodAt(mood);
    this.mix = 1;
    this.applied = '';
    this.applyWorld();
  }

  /** Winter: Schnee auf allem, was nach oben zeigt, dazu Winterlicht und Flocken. */
  snow = false;

  setSnow(on: boolean) {
    if (on === this.snow) return;
    this.snow = on;
    this.moods = withRain(moodsOf(this.world, on));
    this.applied = '';
    this.applyWorld();
  }

  private season: Season = 'none';
  /** Macht das Wetter von „Auto“ bei jedem Besuch anders */
  weatherSeed = Math.random();
  /** Abschnitt zwischen zwei Tunneln, in dem die Kamera gerade ist */
  private section = 0;

  /** Wetter aus den Einstellungen; Schnee und Regen schließen sich aus. */
  setWeather(season: Season, snow: boolean) {
    this.setSnow(snow);
    this.season = season;
    this.setMood(this.to % TIMES);
  }

  /** Stelle in der Liste: Tageszeit, bei Regen die Fassung dahinter */
  private moodAt(time: number, section = this.section) {
    const i = ((time % TIMES) + TIMES) % TIMES;
    return !this.snowing && rainFor(this.season, section, this.weatherSeed) ? i + TIMES : i;
  }

  /** Regen im jetzigen Licht 0–1 */
  get rain() {
    return this.mood.rain;
  }

  /** Schneit es in der gezeigten Welt? */
  get snowing() {
    return this.snow && this.world === 'stadt';
  }

  private applyWorld() {
    U.uRain.value.y = this.quality.name === 'low' ? 0 : 1;
    U.uSnow.value.set(this.snowing ? 1 : 0, this.snowing && this.quality.name !== 'low' ? 1 : 0);
    const b = BORE[this.world];
    U.uBore.value.set(b.w, b.h);
    U.uTube.value.setRGB(...b.light);
  }

  /** Oberflächen zur gewünschten Grafikstufe laden – nie zwei Fassungen zugleich, sonst gälte die, die zufällig später fertig ist. */
  private fitSurfaces(): Promise<void> {
    return (this.fitting ??= this.fit().finally(() => (this.fitting = null)));
  }

  private async fit() {
    for (;;) {
      const q = this.wanted;
      const w = this.wantedWorld;
      if (this.surfaces?.fits(q.tex, q.relief, w)) return this.surfaces.sharpen(q.aniso);
      const s = new Surfaces(this.renderer, q.tex, q.relief, q.aniso, w);
      const images = await s.fetch();
      const lost = this.renderer.getContext().isContextLost();
      if (lost || q !== this.wanted || w !== this.wantedWorld) {
        for (const x of [...images.colors, ...images.heights]) x.close();
        if (lost) return; // restore() fängt von vorn an
        continue; // inzwischen weitergeschaltet
      }
      s.upload(images);
      this.surfaces?.dispose();
      this.surfaces = s;
    }
  }

  /**
   * Grafikstufe wechseln. Erst kommen die Bilder, dann das Umschalten: Bis dahin zeichnet die bisherige Stufe weiter.
   * Ergebnis: Gilt jetzt eine andere als vorher?
   */
  async setQuality(name: QualityName): Promise<boolean> {
    this.wanted = QUALITY[name];
    try {
      await this.fitSurfaces();
    } catch (err) {
      this.wanted = this.quality; // Bilder nicht erreichbar: bei der bisherigen bleiben
      throw err;
    }
    if (this.wanted === this.quality || this.wanted.name !== name) return false;
    this.quality = this.wanted;
    this.build();
    this.applyWorld();
    return true;
  }

  /** Nach verlorener Grafik: alles, was nur auf der Karte lag, neu anlegen. */
  async restore() {
    this.surfaces = null;
    this.build();
    await this.load();
  }

  setSize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.pipe.setSize(w, h);
  }

  /** Tageszeit, mit der jeder Lauf beginnt; hinter den Tunneln geht es von hier aus weiter. */
  private base = 0;

  setBaseMood(i: number, instant = false) {
    this.base = i;
    this.setMood(i);
    if (instant) this.mix = 1;
  }

  /** Stimmung über eine Zeit wechseln (Menü, neuer Lauf). Ohne Angabe: zurück zur Tageszeit. */
  setMood(i = this.base) {
    i = this.moodAt(i);
    if (this.to === i) return;
    this.from = this.to;
    this.to = i;
    this.mix = 0;
  }

  /** Tageszeit, die gerade gilt (0–3) */
  get moodIndex() {
    return this.to % TIMES;
  }

  private applyMood() {
    const m = this.mood;
    U.uSunDir.value.copy(m.sunDir);
    U.uSunSide.value.set(m.sunDir.x, 0.25, m.sunDir.z).normalize();
    U.uSunCol.value.copy(m.sunCol);
    U.uAmbSky.value.copy(m.ambSky);
    U.uAmbGround.value.copy(m.ambGround);
    U.uAmbSun.value.copy(m.ambSun);
    U.uFogA.value.copy(m.fogA);
    U.uFogB.value.copy(m.fogB);
    U.uFogP.value.set(m.fogStart, m.fogDensity, 0.03, 1);
    U.uLamp.value.set(1, m.lamps, m.windows, m.wet);
    U.uRain.value.x = m.rain;
    const l = this.look;
    l.contrast = m.contrast;
    l.saturation = m.saturation;
    l.bloom = m.bloom;
    l.vignette = m.vignette;
    (l.shadowTint as Color).copy(m.shadowTint);
    (l.lightTint as Color).copy(m.lightTint);
  }

  /** Licht und Belichtung für dieses Bild bestimmen. */
  update(f: StageFrame) {
    const cam = f.cam;
    const camS = -cam.position.z;
    U.uTime.value = (U.uTime.value + f.dt) % 3600;
    this.drift += f.dt * 0.00035;
    if (f.roof) U.uRoof.value.set(-f.roof.from, -f.roof.to, 11, 10.2);
    else U.uRoof.value.set(-1e6, -1e6, 0, 0);

    // Tunnel: die zwei nächsten bestimmen, wo Tageslicht hinkommt
    const t = U.uTunnel.value.set(-1e6, 1e6, -1e6, 1e6);
    let n = 0;
    let inside: TunnelSpan | null = null;
    let ahead: TunnelSpan | null = null;
    for (const s of f.tunnels) {
      if (s.exit < camS - 60 || s.entry > camS + 260 || n > 1) continue;
      const a = -s.entry;
      const b = Number.isFinite(s.exit) ? -s.exit : -1e6;
      if (n++ === 0) t.set(a, b, t.z, t.w);
      else {
        t.z = a;
        t.w = b;
      }
      if (camS > s.entry && camS < s.exit) inside = s;
      if (!ahead && s.exit > camS) ahead = s;
    }

    // hinter jedem Tunnel wartet eine andere Tageszeit – der Wechsel geschieht tief im Berg
    if (inside) {
      const len = Number.isFinite(inside.exit) ? inside.exit - inside.entry : 160;
      const goal = this.moodAt(this.base + inside.index + 1, inside.index + 1);
      const k = clamp((camS - inside.entry - 12) / Math.min(32, len * 0.32), 0, 1);
      if (k > 0) {
        this.section = inside.index + 1;
        if (this.to !== goal) {
          this.from = this.to;
          this.to = goal;
          this.mix = 0;
        }
        this.mix = Math.max(this.mix, k);
      }
    } else if (this.mix < 1) this.mix = Math.min(1, this.mix + f.dt * 0.8);

    // in Zehntelschritten: Jeder Schritt braucht eine neue Umgebungskarte und neue Schatten
    const step = this.mix >= 1 ? 1 : Math.floor(this.mix * 10) / 10;
    const key = step >= 1 ? `${this.to}` : `${this.from}>${this.to}:${step}`;
    const fresh = key !== this.applied;
    if (fresh) {
      this.applied = key;
      mixMood(this.mood, this.moods[this.from], this.moods[this.to], step);
      this.applyMood();
    }
    this.sky.apply(this.mood, this.drift);
    if (fresh) this.sky.capture(this.renderer);

    // Auge gewöhnt sich ans Dunkle und wird am Ausgang kurz geblendet
    let dark = 0;
    if (inside) dark = Math.min(smoothstep(2, 24, camS - inside.entry), Number.isFinite(inside.exit) ? smoothstep(3, 34, inside.exit - camS) : 1);
    const goal = 1 + dark * (0.85 / Math.max(0.6, this.mood.exposure));
    this.adapt = damp(this.adapt, goal, goal > this.adapt ? 2.4 : 3.4, f.dt);
    this.look.exposure = this.mood.exposure * this.adapt;
    U.uExposure.value = this.look.exposure;

    // Lichtstrahlen: von der Tunnelöffnung, draußen von der tief stehenden Sonne
    let shafts = 0;
    if (inside && Number.isFinite(inside.exit)) {
      const d = inside.exit - camS;
      _v.set(0, 3.6, -inside.exit);
      if (d > 2) {
        _v.project(cam);
        shafts = 0.75 * (1 - smoothstep(40, 90, d)) * smoothstep(3, 14, d);
      }
    } else if (this.mood.shafts > 0) {
      _v.copy(this.mood.sunDir).multiplyScalar(400).add(cam.position).project(cam);
      const facing = _v.z < 1 ? 1 - smoothstep(0.9, 1.7, Math.max(Math.abs(_v.x), Math.abs(_v.y))) : 0;
      shafts = this.mood.shafts * facing;
    }
    this.look.shafts = this.frugal ? 0 : shafts;
    this.look.shaftX = _v.x * 0.5 + 0.5;
    this.look.shaftY = _v.y * 0.5 + 0.5;
    this.look.rush = f.rush;

    // sanfte Kurven: Die Strecke biegt sich mal nach links, mal nach rechts und fällt zum Horizont leicht ab
    const s = camS;
    const want = (Math.sin(s * 0.0105 + 0.6) * 0.6 + Math.sin(s * 0.0243 + 2.1) * 0.4) * (inside ? 0.35 : 1);
    if (Math.abs(s - this.bendS) > 60) this.bendK = want;
    this.bendS = s;
    this.bendK = damp(this.bendK, want, 1.2, f.dt);
    U.uBend.value.set(this.bendK * 0.00036 * this.curve, -0.00009 * this.curve, 10, 0);

    if (f.changed) this.shadow?.invalidate();
  }

  render(cam: PerspectiveCamera) {
    if (!this.draw) return;
    this.renderer.info.reset();
    cam.updateMatrixWorld();
    cam.getWorldDirection(_v);
    this.scene.updateMatrixWorld();
    this.shadow?.render(this.renderer, this.casters, this.movers, cam.position.z, _v.z > 0.15 ? 1 : -1);
    this.pipe.render(this.scene, cam, this.look, !this.frugal, this.drain);
  }

  /** wie oft die Schattenkarte der festen Welt neu entstand, davon ohne Verteilung auf mehrere Bilder */
  get shadowRedraws() {
    return { all: this.shadow?.redraws ?? 0, atOnce: this.shadow?.atOnce ?? 0 };
  }

  dispose() {
    this.shadow?.dispose();
    this.pipe.dispose();
    this.sky.dispose();
    this.surfaces?.dispose();
  }
}
