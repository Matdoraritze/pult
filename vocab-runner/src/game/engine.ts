// Verbindet Spiellogik (GameSim) und Darstellung (three.js): Hauptschleife, Ereignisse, Licht, Leistung.
import { Group, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, NoToneMapping, Scene, SkinnedMesh, Texture, Vector3, WebGLRenderer, type ShaderMaterial } from 'three';
import { Sfx, haptic } from './audio';
import { autopilotStep } from './autopilot';
import { BOOST, EFFECT_KINDS, FOCUS, LANE_X, POWER, SCORE, TEMPO, THINK, brakeDistance, nextComboAt, prevComboAt, streakMoment, type ComboBonus, type EffectKind, type PowerKind, type RunRules, type StreakMoment } from './config';
import { GhostPlayer, type Tape } from './ghost';
import { Controls } from './input';
import type { GateSlot, QuizProvider } from './quiz';
import type { Action } from './runner';
import { cue, soundState } from './klang/regie';
import { GameSim, type AnswerLog, type SimEvent } from './sim';
import { clamp, damp, elapsed, hashString, smoothstep } from './util';
import { ZONE_OF, type Region } from '../modi/abenteuer';
import type { WorldId } from '../modi/welten';
import { Ambient } from './view/ambient';
import { Echo, FORCE, POWER_FORCE, comboForce } from './view/echo';
import { PowerAura } from './view/aura';
import { ThinkRing } from './view/bedenk';
import { BossShow } from './view/boss';
import { CameraRig } from './view/camera';
import { Character } from './view/figur/figur';
import { Fx } from './view/fx';
import { Gates, READ_PX } from './view/gates';
import { GhostFigure } from './view/geist';
import { Halos } from './view/halos';
import { moodFor, snowFor } from './view/moods';
import { FocusPath } from './view/fokus';
import { U } from './view/shading';
import type { TrailId } from './spuren';
import { LetterCoins } from './view/wortmuenzen';
import { Rewind, type Look, type RewindPhase } from './view/rueckspulen';
import { MomentShow } from './view/moment';
import { PowerItems } from './view/powerups';
import { Props, contactGeometry, contactMaterial, propMaterials } from './view/props';
import { TreasureItems } from './view/schatz';
import { Stage } from './view/stage';
import { FRAME_GOAL, FRAME_LIMIT, Governor, autoQuality, below, learn, startRatio, type GraphicsSetting, type QualityName } from './view/quality';
import { World } from './view/world';
import type { TownBlock } from './view/world/bauplan';
import type { RunProgress } from '../vocab/achievements';
import type { Daytime, Season, Tempo } from '../vocab/types';

export interface ActivePower {
  kind: EffectKind;
  /** Restzeit in Sekunden. */
  left: number;
  /** Gesamtdauer in Sekunden. */
  total: number;
}

export interface HudState {
  score: number;
  coins: number;
  multiplier: number;
  streak: number;
  lives: number;
  distance: number;
  /** Aktive Power-ups, das zuletzt eingesammelte zuerst. */
  powers: ActivePower[];
  /** Combo-Fortschritt: von prev bis next richtige Antworten in Folge. */
  comboPrev: number;
  comboNext: number;
  /** Fokus-Modus: gefüllte Felder (null = gibt es in dieser Runde nicht) */
  focus: { filled: number; need: number } | null;
  /** unterbrochene Serie, die die zweite Chance zurückbringt */
  saved: number;
  /** Spur, in der die Figur gerade läuft oder steht */
  lane: number;
  /** Überlegungsphase: Die Figur steht, so viele Sekunden bleiben noch */
  hold: { left: number; total: number } | null;
  /** Runde auf Zeit: verbleibende Sekunden */
  timeLeft: number | null;
  /** Beantwortete Fragen bisher */
  answered: number;
  /** Lebenskraft des Wächters, 0–1 (null = kein Wächter) */
  boss: number | null;
  keys: number;
  chests: number;
  /** Gegen den Ghost: Meter Vorsprung (+) oder Rückstand (−); done = seine Aufnahme ist zu Ende */
  ghost: { metres: number; done: boolean } | null;
}

export interface RunResult {
  score: number;
  coins: number;
  distance: number;
  correct: number;
  wrong: number;
  bestStreak: number;
  durationSec: number;
  answers: AnswerLog[];
  /** Eingesammelte Power-ups und wie oft der Schild einen Aufprall abgefangen hat. */
  powerups: number;
  powerKinds: PowerKind[];
  shieldSaves: number;
  /** Erreichte Combo-Stufen und die Bonus-Münzen daraus. */
  combos: number;
  comboCoins: number;
  comboPoints: number;
  focusRuns: number;
  magnetCoins: number;
  /** Ziel der Runde erreicht (Etappe, Boss, Schatzsuche …) */
  won: boolean;
  chests: number;
  /** Schaden am Wächter in Lebenspunkten */
  damage: number;
  livesLeft: number;
  /** Zerschlagene Kisten und Krüge */
  smashed: number;
}

export interface EngineCallbacks {
  onHud?(h: HudState): void;
  onQuestion?(g: GateSlot): void;
  /** true = die Antworten sind in der Welt groß genug, die Hilfszeile oben darf ausblenden. */
  onBoardsReadable?(g: GateSlot, readable: boolean): void;
  onAnswer?(g: GateSlot, info: { streak: number; multiplier: number; points: number }): void;
  /** Power-up eingesammelt (total: Laufzeit in Sekunden). */
  onPower?(kind: EffectKind, total: number): void;
  /** Power-up abgelaufen oder (Schild) verbraucht. */
  onPowerEnd?(kind: EffectKind, used: boolean): void;
  /** Zweite Chance genutzt: Die unterbrochene Serie ist wieder da. */
  onComeback?(streak: number): void;
  /** Combo-Stufe erreicht. moment: große Serie (10, 20, 30 …), sie wird mit einer Zeitlupe gefeiert. */
  onCombo?(bonus: ComboBonus, moment: StreakMoment | null): void;
  /** Das Bild spult nach einem Fehler zurück, hält an und holt wieder auf (null = vorbei). Der Lauf geht dabei weiter. */
  onRewind?(phase: RewindPhase | null): void;
  /** Falsche Antwort hat eine Combo beendet. */
  onComboLost?(streak: number): void;
  /** Die Figur steht vor den Toren (true) bzw. läuft weiter. */
  onHold?(g: GateSlot, waiting: boolean): void;
  onKey?(keys: number): void;
  /** Kiste zerschlagen: das wievielte mit diesem Hammer */
  onSmash?(coins: number, n: number): void;
  /** Weiter gekommen als der Ghost am Ende seiner Aufnahme */
  onGhostBeaten?(): void;
  /** Truhe geöffnet (Ergebnis: Name des Fundstücks für die Anzeige) oder mangels Schlüssel verschlossen */
  onChest?(open: boolean, count: number): void;
  onBossHit?(damage: number, left: number, crit: boolean): void;
  onBossStrike?(livesLeft: number): void;
  onFinish?(won: boolean): void;
  onCrash?(livesLeft: number): void;
  onRecover?(): void;
  onOver?(r: RunResult): void;
  /** Pause an/aus – auch durch Esc/P, App-Wechsel oder Fensterwechsel. */
  onPauseChange?(paused: boolean): void;
  onFirstAction?(): void;
}

export interface RunOptions {
  tempo: Tempo;
  interval: number;
  quiz: QuizProvider | null;
  haptics: boolean;
  seed?: number;
  /** Überlegungszeit vor den Toren (s), 0 = nicht anhalten */
  think?: number;
  rules?: RunRules;
  /** Dieselbe Zahl (seed) ergibt dieselbe Strecke, und der Lauf wird aufgenommen (für den Ghost) */
  record?: boolean;
  /** Gegen diese Aufnahme laufen. Vorher prepareGhost() aufrufen, damit die Figur da ist. */
  ghost?: Tape;
}

/** Schritte beim Aufbau der Bühne, in keiner festen Reihenfolge */
export type LoadStep = 'programm' | 'bilder' | 'strecke' | 'figur' | 'grafik';

/** Bewegung und Effekte, wie eingestellt */
export interface Feel {
  /** ruhige Kamera, keine Zeitlupe beim Ausweichen */
  calm: boolean;
  /** Kamera geht mit Sprung, Rutschen und Spurwechsel mit */
  camera: boolean;
  /** Zeitlupe bei knappem Ausweichen */
  dodge: boolean;
  /** Nach einem Fehler läuft das Bild kurz zurück und zeigt die Lösung */
  rewind: boolean;
  /** Anteil der Teilchen (0–1) */
  effects: number;
}

/** Hintergrund, bis das erste Bild steht: heller Dunst wie am Horizont */
const CLEAR = 0xf2e2d2;

/** Farbe des Lichtsaums beim Einsammeln */
const POWER_GLOW: Record<PowerKind, [number, number, number]> = { magnet: [1.0, 0.32, 0.26], shield: [0.35, 0.75, 1.0], double: [1.0, 0.72, 0.2], boost: [0.72, 0.42, 1.0], hammer: [0.2, 1.0, 0.86] };

const MOMENT_GLOW: Record<1 | 2 | 3, [number, number, number]> = { 1: [1.0, 0.7, 0.2], 2: [0.45, 0.8, 1.1], 3: [1.1, 0.5, 0.8] };

export const FONT_STACK = `-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", Roboto, system-ui, sans-serif`;

/** Startwert aus der Adresse (?seed=wort), für wiederholbare Läufe beim Prüfen. */
function givenSeed(): number | null {
  const word = new URLSearchParams(location.search).get('seed');
  return word ? hashString(word) : null;
}
const randomSeed = () => (Math.random() * 2 ** 31) | 0;

/** quit: Lauf abgebrochen – Bild bleibt stehen, bis es weitergeht. */
type Mode = 'attract' | 'run' | 'paused' | 'over' | 'quit';

/**
 * Zeichenfläche öffnen. Mittlere und hohe Stufe glätten in einem eigenen Zwischenbild; die niedrige zeichnet ohne
 * Umweg auf den Bildschirm und braucht dafür eine Fläche mit eingebauter Kantenglättung – das ist auf Handys am billigsten.
 */
function openCanvas(pick: (gl: WebGL2RenderingContext) => QualityName) {
  const open = (plain: boolean) => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { antialias: plain, depth: plain, alpha: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Dieser Browser kann keine 3D-Grafik (WebGL 2) anzeigen.');
    return { canvas, gl };
  };
  const first = open(false);
  const quality = pick(first.gl);
  if (quality !== 'low') return { ...first, quality };
  first.gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { ...open(true), quality };
}

/** Zeichenfläche beim ersten Bild einblenden */
function canvasIn(canvas: HTMLCanvasElement) {
  canvas.style.transition = 'opacity 420ms ease';
  canvas.style.opacity = '1';
}

export class Engine {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly rig = new CameraRig();
  readonly sfx = new Sfx();
  readonly stage: Stage;
  readonly world: World;
  readonly character = new Character();
  readonly props: Props;
  readonly gates: Gates;
  readonly fx: Fx;
  readonly powerItems: PowerItems;
  readonly powerAura: PowerAura;
  readonly focusPath: FocusPath;
  readonly thinkRing = new ThinkRing();
  readonly halos = new Halos(140);
  readonly moments: MomentShow;
  /** Wort-Tore: Buchstaben der richtigen Tafel, die als Münzen einfliegen */
  readonly words: LetterCoins;
  /** Rückspulen nach einem Fehler: nur Bild, ohne Einfluss auf die Regeln */
  private readonly rewind = new Rewind();
  private rewindPhase: RewindPhase | null = null;
  /** Einstellung: Wird diese Serie gefeiert, und ist es zu hören? */
  party: (streak: number) => boolean = () => true;
  partySound = true;
  readonly ambient: Ambient;
  /** Antwort der Umgebung auf den Lauf: nur Bild, ohne Einfluss auf die Regeln */
  readonly echo = new Echo();
  readonly treasure: TreasureItems;
  readonly boss: BossShow;
  readonly ghostFigure = new GhostFigure();
  readonly controls: Controls;
  sim: GameSim;
  mode: Mode = 'attract';
  cb: EngineCallbacks = {};
  /** Nur für automatische Tests: Figur läuft selbst (richtige/falsche/abwechselnde Antworten). */
  autopilot: null | 'correct' | 'wrong' | 'alternate' = null;
  private autoCount = 0;

  private simRoot = new Group();
  private offset = 0;
  private shadow: Mesh;
  private raf = 0;
  private last = 0;
  private active = true;
  /** eine Seite liegt gerade ganz über der Bühne */
  private resting = false;
  private hudT = 0;
  private time = 0;
  private hidden = new Set<number>();
  private haptics = true;
  private firstActionSent = false;
  private readableSent = new Set<number>();
  private attractTimer = 0;
  private governor = new Governor();
  private resizeObs: ResizeObserver;
  private startClock = 0;
  private daytime: Daytime = 'auto';
  private season: Season = 'none';
  private powerKinds: PowerKind[] = [];
  /** Alle Arten, zuletzt eingesammelte zuerst (Reihenfolge der Anzeige). */
  private powerOrder: readonly EffectKind[] = EFFECT_KINDS;
  /** gewählte Laufspur */
  trail: TrailId = 'keine';
  /** Lichtwelle entlang der Strecke: Weg der Front (m), Stärke und Anschwellen (0–1) */
  private pulse = { s: 0, k: 0, rise: 0 };
  private fxT = 0;
  private feel: Feel = { calm: false, camera: true, dodge: true, rewind: true, effects: 1 };
  private ghost: GhostPlayer | null = null;
  /** Rennzeit beim letzten Bild (treibt den Ghost an) */
  private raceT = 0;
  private ghostBeaten = false;
  /** Zeitlupe hat ihren langsamsten Punkt erreicht */
  private peak = false;
  /** Schuhe und Hände: Anfangspunkte der Leuchtspuren */
  private heads = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  /** Das Gerät hat den Grafikspeicher entzogen (knapper Speicher, App im Hintergrund): Das Bild ist so lange leer. */
  private lost = false;
  /** So viele Pixel verdeckt die Anzeige oben in der Bildmitte (Fragekarte) – große Zahlen bleiben darunter. */
  set covered(px: number) {
    this.rig.headroom = clamp(px / Math.max(1, this.container.clientHeight), 0, 0.5);
  }
  /** Unterkante der Fragekarte in Pixeln: Beim Überlegen stehen die Tafeln darunter. */
  set cardBottom(px: number) {
    this.rig.card = clamp(px / Math.max(1, this.container.clientHeight), 0, 0.55);
  }
  /** Rechte Kante einer Karte links neben den Tafeln (px, 0 = keine): Reicht sie zu weit, rückt das Bild zur Seite. */
  set cardSide(px: number) {
    this.rig.cardSide = clamp(px / Math.max(1, this.container.clientWidth), 0, 0.5);
  }
  /** Vorschau in der Figurenauswahl: So lange klingen Sprung und Rutschen auch im Menü (Sekunden) */
  private previewing = 0;
  private unlisten: () => void;
  /** Grafik verloren (false) bzw. wieder da (true). */
  onGraphics?: (ok: boolean) => void;
  /** Es gilt eine andere Grafikstufe. */
  onQuality?: (q: QualityName) => void;

  constructor(
    private container: HTMLElement,
    graphics: GraphicsSetting = 'auto',
    world: WorldId = 'stadt',
  ) {
    this.setting = graphics;
    const { canvas, gl, quality } = openCanvas((c) => this.pickQuality(c));
    this.renderer = new WebGLRenderer({ canvas, context: gl });
    this.renderer.toneMapping = NoToneMapping;
    this.stage = new Stage(this.renderer, this.scene, quality, world);
    this.renderer.setClearColor(CLEAR);
    canvas.className = 'game-canvas';
    // bis zum ersten Bild unsichtbar: Eine leere Zeichenfläche ist schwarz
    canvas.style.opacity = '0';
    canvas.setAttribute('aria-label', 'Spielfeld');
    container.appendChild(canvas);

    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    // Jeder Besuch hat seine eigene Strecke; ?seed= macht sie (und den Lauf) wiederholbar
    const seed = givenSeed();
    this.world = new World(seed ?? randomSeed(), this.stage.quality.samples > 0, world);
    if (seed !== null) this.stage.weatherSeed = (Math.abs(seed) % 1000) / 1000;
    // Eigene Materialien für instanzierte Objekte: Teilen sie sich eins mit den Häusern, muss three.js in jedem Bild
    // mehrmals zwischen zwei Programmvarianten desselben Materials umschalten (kostet spürbar Rechenzeit)
    const mats = propMaterials(this.world.signs);
    this.props = new Props(mats, this.halos, world);
    this.gates = new Gates(FONT_STACK, aniso, world);
    this.fx = new Fx();
    this.powerItems = new PowerItems(mats, this.halos);
    this.powerAura = new PowerAura(mats, this.halos);
    this.focusPath = new FocusPath(this.halos);
    this.moments = new MomentShow(this.fx, this.halos);
    this.moments.onBurst = (side) => this.sfx.firework(side);
    this.words = new LetterCoins(this.halos);
    this.ambient = new Ambient(mats);
    this.ambient.setWorld(world);
    this.sfx.setWorld(world);
    this.treasure = new TreasureItems(mats, this.halos);
    this.boss = new BossShow(this.halos, this.fx, world);
    void this.applyQuality();
    this.renderer.setPixelRatio(this.governor.ratio);

    this.shadow = new Mesh(contactGeometry(), contactMaterial());
    this.shadow.renderOrder = 1;
    this.shadow.frustumCulled = false;
    this.simRoot.add(this.character.mesh, this.shadow, this.props.group, this.gates.group, this.thinkRing.mesh, this.powerItems.group, this.powerAura.group, this.focusPath.group, this.ghostFigure.group, this.treasure.group, this.boss.group, this.moments.group, this.words.mesh, this.fx.group, this.halos.mesh);
    this.scene.add(this.world.root, this.simRoot, this.ambient.group);
    this.stage.casters = this.world.casters;
    this.stage.movers = [this.simRoot];

    this.sim = this.attractSim();
    this.controls = new Controls(container, {
      onAction: (a) => this.action(a),
      onTap: () => this.tap(),
      onPause: () => {
        if (this.mode === 'run') this.pause();
        else if (this.mode === 'paused') this.resume();
      },
    });
    this.controls.enabled = false;
    this.setFeel({ ...this.feel, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('blur', this.onBlur);
    this.unlisten = this.sfx.listen();
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  /** Ohne Bild darf niemand weiterlaufen: Der Lauf pausiert, bis der Browser die Grafik zurückgibt. */
  private onLost = (e: Event) => {
    e.preventDefault(); // nur dann gibt der Browser sie zurück
    this.lost = true;
    this.pause();
    this.letGo();
    this.onGraphics?.(false);
  };

  /**
   * Alles freigeben, was auf der Grafikkarte lag – jetzt, solange die Aufrufe ins Leere gehen. Nach der Rückkehr
   * gehören die alten Dinge zu keiner gültigen Zeichenfläche mehr, und jedes Aufräumen wäre ein Fehler.
   */
  private letGo() {
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      for (const x of [m.material].flat()) {
        x?.dispose();
        for (const u of Object.values((x as ShaderMaterial | undefined)?.uniforms ?? {})) if (u.value instanceof Texture) u.value.dispose();
      }
      if (o instanceof InstancedMesh) o.dispose();
      if (o instanceof SkinnedMesh) o.skeleton.dispose();
    });
    for (const set of this.world.factory.sets()) for (const g of Object.values(set)) g.dispose();
    for (const t of [...this.gates.textures(), this.world.plates.map.value]) t.dispose();
    this.stage.dispose();
  }

  private onRestored = async () => {
    // three.js hat sich da schon neu eingerichtet (dabei die Hintergrundfarbe vergessen); alles wieder hochladen
    this.renderer.setClearColor(CLEAR);
    await this.stage.restore();
    this.world.uploadAll(true);
    this.upload();
    this.lost = false;
    this.frame(0);
    this.onGraphics?.(true);
  };

  /** Einmalig: Welt vorbauen und alle Shader übersetzen, damit beim Spielen nichts ruckelt. */
  /** @param done meldet jeden Schritt, sobald er wirklich fertig ist (für die Ladeanzeige) */
  async init(character: string, done: (step: LoadStep) => void = () => {}) {
    const report = (step: LoadStep) => () => done(step);
    await Promise.all([
      this.stage.load().then(report('bilder')),
      this.world.prepare(this.offset + this.sim.P).then(report('strecke')),
      this.setCharacter(character).then(report('figur')),
    ]);
    const warm = this.gates.warm();
    warm.position.set(0, -500, 0);
    this.scene.add(warm);
    this.rig.update(0, 0, 0, this.offset, 0, false);
    this.rig.cam.updateMatrixWorld();
    this.world.update(this.offset + this.sim.P, this.rig.cam);
    this.world.uploadAll();
    try {
      await this.renderer.compileAsync(this.scene, this.rig.cam);
    } catch {
      this.renderer.compile(this.scene, this.rig.cam);
    }
    this.upload();
    this.scene.remove(warm);
    done('grafik');
    await this.calibrate();
    this.stage.render(this.rig.cam);
    this.loop(performance.now());
    canvasIn(this.renderer.domElement);
    // Klänge erst jetzt berechnen: Bis hierhin gehört die Rechenzeit dem Bild
    this.sfx.prepare();
    if (this.active) this.sfx.setScene('menu');
  }

  /**
   * Alles einmal wirklich zeichnen, auch gerade Unsichtbares: So liegen Geometrien, Texturen und Programme vor dem
   * ersten Lauf auf der Grafikkarte. Sonst passiert das beim ersten Auftauchen mitten im Spiel – und ruckelt.
   */
  private upload() {
    for (const t of this.gates.textures()) this.renderer.initTexture(t);
    this.words.prime(this.gates.textures()[0]);
    const back: (() => void)[] = [];
    const tiny = new Matrix4().makeScale(1e-4, 1e-4, 1e-4);
    this.scene.traverse((o) => {
      const { visible, frustumCulled } = o;
      back.push(() => Object.assign(o, { visible, frustumCulled }));
      o.visible = true;
      o.frustumCulled = false;
      // leere Gruppen gleicher Dinge: ein winziges Stück zeichnen, sonst überspringt der Treiber sie
      if (o instanceof InstancedMesh && o.count === 0) {
        o.count = 1;
        o.setMatrixAt(0, tiny);
        o.instanceMatrix.needsUpdate = true;
        back.push(() => void (o.count = 0));
      }
      const g = (o as Mesh).geometry;
      if (g instanceof InstancedBufferGeometry && g.instanceCount === 0) {
        g.instanceCount = 1;
        back.push(() => void (g.instanceCount = 0));
      }
    });
    this.stage.render(this.rig.cam);
    for (const f of back) f();
  }

  /** Gegend, die gerade bevorzugt gebaut wird */
  private region: Region | null = null;
  private clearSky = false;
  private trip: Promise<unknown> = Promise.resolve();
  /** Umbau läuft: nichts zeichnen */
  private moving = false;

  /** Spielwelt, die gerade steht */
  get place(): WorldId {
    return this.world.theme;
  }

  /**
   * In eine andere Welt oder Gegend reisen: Das letzte Bild bleibt stehen, bis die Strecke neu gebaut ist, und blendet
   * dann in das neue über.
   * @param clearSky nur Gegenden ohne Dach (der Wächter braucht Platz über dem Weg)
   * Ergebnis: Hat es geklappt? (Ohne Netz fehlen Bilder einer Welt, die auf diesem Gerät noch nie zu sehen war.)
   */
  travel(world: WorldId, region: Region | null = null, clearSky = false): Promise<boolean> {
    const next = this.trip.then(() => this.move(world, region, clearSky));
    this.trip = next.catch(() => {});
    return next;
  }

  /** Fertig, sobald kein Umbau der Spielwelt mehr aussteht */
  settled(): Promise<unknown> {
    return this.trip;
  }

  private async move(world: WorldId, region: Region | null, clearSky: boolean): Promise<boolean> {
    if (world === this.world.theme && region === this.region && clearSky === this.clearSky) return true;
    if (world !== this.world.theme) {
      // Erst laden, dann umbauen: Bei langsamem Netz läuft die bisherige Welt so lange weiter
      try {
        await this.stage.warm(world);
      } catch (err) {
        console.warn('Spielwelt nicht erreichbar, die bisherige bleibt:', err);
        return false;
      }
    }
    const reveal = this.still();
    this.moving = true;
    let ok = true;
    try {
      try {
        if (world !== this.world.theme) await this.stage.setWorld(world);
      } catch (err) {
        console.warn('Spielwelt nicht erreichbar, die bisherige bleibt:', err);
        ok = false;
      }
      if (ok) await this.rebuild(world, region, clearSky);
    } finally {
      this.moving = false;
      this.last = performance.now();
      if (!this.lost) this.frame(0);
      reveal();
    }
    return ok;
  }

  private async rebuild(world: WorldId, region: Region | null, clearSky: boolean) {
    this.region = region;
    this.clearSky = clearSky;
    this.stage.setMood();
    this.world.setTheme(world, region && ZONE_OF[region], clearSky);
    this.props.setWorld(world);
    this.gates.setWorld(world);
    this.ambient.setWorld(world);
    this.applySeason();
    this.boss.setWorld(world);
    this.sfx.setWorld(world);
    await this.world.prepare(this.offset + this.sim.P);
    if (!this.lost) {
      this.world.update(this.offset + this.sim.P, this.rig.cam);
      this.world.uploadAll();
      this.upload();
    }
  }

  private town: readonly TownBlock[] = [];

  /** Wissensstadt: Häuser der gelernten Themen. Während eines Laufs bleibt die Strecke, wie sie ist. */
  setTown(blocks: readonly TownBlock[]) {
    this.town = blocks;
    if (this.mode === 'attract') this.world.setTown(blocks);
  }

  /** Bewegung und Effekte aus den Einstellungen – wirkt sofort. */
  setFeel(f: Feel) {
    this.feel = f;
    this.rig.calm = f.calm || !f.camera;
    this.fx.amount = this.stage.quality.particles * f.effects;
    this.echo.amount = f.calm ? 0 : Math.min(1, f.effects);
    this.ambient.birds.on = !f.calm;
    this.applySeason();
  }

  /** Figur des Ghosts laden und auf die Grafikkarte bringen, damit der Lauf ohne Ruckler beginnt. */
  async prepareGhost(character: string): Promise<void> {
    await this.ghostFigure.load(character);
    if (this.lost) return;
    const { group } = this.ghostFigure;
    group.visible = true;
    try {
      await this.renderer.compileAsync(this.scene, this.rig.cam);
    } catch {
      this.renderer.compile(this.scene, this.rig.cam);
    }
    this.ghostFigure.hide();
  }

  /** Aufnahme des letzten Laufs (null: Er wurde nicht aufgenommen) */
  tape(): Tape | null {
    return this.sim.recorder?.finish() ?? null;
  }

  /** Tageszeit aus den Einstellungen. Im laufenden Lauf wirkt sie erst beim nächsten Start. */
  setDaytime(daytime: Daytime, instant = false) {
    this.daytime = daytime;
    if (this.mode === 'attract') this.applyDaytime(instant);
  }

  private applyDaytime(instant = false) {
    this.stage.setBaseMood(moodFor(this.daytime, new Date().getHours()), instant);
  }

  /** Wetter aus den Einstellungen. Wirkt sofort, auch im laufenden Lauf. */
  setSeason(season: Season) {
    this.season = season;
    this.applySeason();
  }

  private applySeason() {
    this.stage.setWeather(this.season, snowFor(this.season, new Date().getMonth()));
    this.ambient.setSnow(this.stage.snowing, this.stage.quality.particles);
    this.ambient.rain.amount = this.stage.quality.particles * this.feel.effects * (this.feel.calm ? 0.35 : 1);
  }

  /** Das jetzige Bild als stehende Kopie über die Zeichenfläche legen. Das Ergebnis blendet die Kopie wieder aus. */
  private still(): () => void {
    if (!this.active || this.lost) return () => {};
    const canvas = this.renderer.domElement;
    const copy = document.createElement('canvas');
    copy.className = 'still';
    copy.width = canvas.width;
    copy.height = canvas.height;
    this.stage.render(this.rig.cam); // im selben Takt, sonst ist die Zeichenfläche schon wieder leer
    copy.getContext('2d')!.drawImage(canvas, 0, 0);
    canvas.after(copy);
    return () => {
      copy.classList.add('out');
      setTimeout(() => copy.remove(), 520);
    };
  }

  /** Das jetzige Bild ganz klein, in Bildpunkten (Licht hinter den Seiten, src/ui/design/Kulisse.tsx). null: gerade kein Bild */
  picture(width = 72): { w: number; h: number; data: Uint8ClampedArray } | null {
    if (this.lost || this.moving) return null;
    const canvas = this.renderer.domElement;
    if (canvas.width < 2 || canvas.height < 2) return null;
    const h = Math.max(8, Math.min(160, Math.round((width * canvas.height) / canvas.width)));
    const small = document.createElement('canvas');
    small.width = width;
    small.height = h;
    const ctx = small.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    // Seiten liegen darüber: Tageszeit oder Wetter können sich seit dem letzten Bild geändert haben
    if (!this.active) this.frame(0);
    // ohne Figur, sonst steht ihr Schatten als grauer Fleck im Licht. Zeichnen und kopieren im selben Takt.
    const { mesh } = this.character;
    const seen = [mesh.visible, this.shadow.visible];
    mesh.visible = this.shadow.visible = false;
    this.stage.render(this.rig.cam);
    [mesh.visible, this.shadow.visible] = seen;
    ctx.drawImage(canvas, 0, 0, width, h);
    return { w: width, h, data: ctx.getImageData(0, 0, width, h).data };
  }

  private attractSim() {
    return new GameSim({ tempo: 'relaxed', interval: 10, seed: 7, quiz: null, obstacles: false });
  }

  /** Startbildschirm: Figur joggt durch die Stadt. */
  startAttract() {
    if (this.mode === 'attract') return;
    // unter freiem Himmel weiterlaufen: Die Figur soll im Menü nicht im Tunnel verschwinden
    this.offset = this.world.openAir(this.offset + this.sim.P + 90);
    // Die Uhr kann seit dem letzten Lauf weitergegangen sein
    this.applyDaytime();
    this.sim = this.attractSim();
    this.world.setTown(this.town);
    this.world.hidePlates(false);
    this.hidden.clear();
    this.clearShows();
    this.mode = 'attract';
    this.rig.attractTarget = 1;
    this.rig.cardSide = 0;
    this.controls.enabled = false;
    this.clearGates();
    this.ghost = null;
    this.ghostFigure.hide();
    this.boss.stop();
    this.treasure.clear();
    this.echo.reset();
    this.sfx.resume();
    this.sfx.setScene('menu');
  }

  startRun(o: RunOptions) {
    this.sfx.begin();
    this.haptics = o.haptics;
    const seed = o.seed ?? givenSeed() ?? randomSeed();
    // nahtlos aus der aktuellen Position weiterlaufen
    this.offset += this.sim.P;
    this.world.calm = false;
    this.world.setTown(this.town);
    this.world.hidePlates(!!o.rules?.secret);
    this.clearGates();
    this.clearShows();
    this.moments.stop();
    this.rig.endMoment();
    const lane = this.nearLane();
    this.sim = new GameSim({ tempo: o.tempo, interval: o.interval, seed, quiz: o.quiz, think: o.think, rules: o.rules, fixed: o.record, record: o.record, dodge: this.feel.dodge && !this.feel.calm });
    this.runSeed = seed;
    this.ghost = o.ghost ? new GhostPlayer(o.ghost) : null;
    this.raceT = 0;
    this.ghostBeaten = false;
    this.ghostFigure.hide();
    this.sim.startIn(lane);
    this.treasure.clear();
    if (this.sim.bossMax) this.boss.start();
    else this.boss.stop();
    this.hidden.clear();
    this.readableSent.clear();
    this.powerKinds = [];
    this.powerOrder = EFFECT_KINDS;
    this.firstActionSent = false;
    this.mode = 'run';
    this.rig.attractTarget = 0;
    this.rig.cardSide = 0;
    this.controls.enabled = true;
    this.startClock = performance.now();
    this.emitHud();
  }

  /** Kennzahl der Strecke im letzten Lauf */
  runSeed = 0;

  private nearLane() {
    const x = this.sim.runner.x;
    let best = 1;
    for (let i = 0; i < 3; i++) if (Math.abs(LANE_X[i] - x) < Math.abs(LANE_X[best] - x)) best = i;
    return best;
  }

  /** Wort-Tore und Rückspulen einer früheren Runde abräumen */
  private clearShows() {
    this.words.stop();
    this.rewind.clear();
    this.gates.replay = { gate: null, k: 0 };
    this.tellRewind(null);
  }

  private tellRewind(phase: RewindPhase | null) {
    if (phase === this.rewindPhase) return;
    this.rewindPhase = phase;
    if (phase === 'back') this.sfx.rewind();
    this.cb.onRewind?.(phase);
  }

  /** Was gerade zu sehen ist: die Gegenwart (null) oder eine Stelle davor */
  private filmed(dt: number, sdt: number): Look | null {
    const s = this.sim;
    if (this.mode === 'paused' || this.mode === 'quit') dt = sdt = 0;
    if (this.mode === 'run' && s.state === 'running') this.rewind.record(s.runner, s.P);
    else if (s.state !== 'running') this.rewind.stop();
    const { runner: r } = s;
    const film = this.rewind.update(dt, sdt, { P: s.P, x: r.x, y: r.y, vx: r.vx, vy: r.vy, airborne: r.airborne, airTime: r.airTime, fastFall: r.fastFall, sliding: r.sliding, slideLeft: r.slideLeft }, s.speed);
    this.gates.replay.k = film?.show ?? 0;
    this.tellRewind(film?.phase ?? null);
    return film;
  }

  private clearGates() {
    for (const g of this.sim.plan.gates) g.state = 'passed';
    this.gates.update(0, Number.POSITIVE_INFINITY);
  }

  /** Läuft gerade eine Runde (nicht angehalten, nicht vorbei)? */
  get running() {
    return this.mode === 'run';
  }

  pause() {
    if (this.mode !== 'run') return;
    this.mode = 'paused';
    this.controls.enabled = false;
    this.sfx.suspend();
    this.cb.onPauseChange?.(true);
  }

  resume() {
    if (this.mode !== 'paused' || this.lost) return;
    this.mode = 'run';
    this.controls.enabled = true;
    this.sfx.resume();
    this.last = performance.now();
    this.cb.onPauseChange?.(false);
  }

  /** Lauf abbrechen (z. B. „Beenden“ im Pausenmenü) → Ergebnis wie bei Spielende. */
  quit(): RunResult {
    const r = this.result();
    if (this.mode === 'run' || this.mode === 'paused') {
      this.mode = 'quit';
      this.controls.enabled = false;
      this.sfx.finish();
    }
    return r;
  }

  /** Rendern an/aus (z. B. während Vokabelverwaltung oder Texterkennung – spart Akku und Speicher). */
  setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    if (on) {
      this.last = performance.now();
      this.loop(this.last);
      if (this.mode === 'attract') this.sfx.setScene('menu');
    } else {
      cancelAnimationFrame(this.raf);
      this.sfx.setScene('off');
    }
  }

  /** Zeichnen anhalten, solange eine Seite die Bühne ganz verdeckt. Musik und Zustand laufen weiter. */
  setResting(on: boolean) {
    if (on === this.resting) return;
    this.resting = on;
    if (!this.active) return;
    if (on) cancelAnimationFrame(this.raf);
    else {
      this.last = performance.now();
      this.loop(this.last);
    }
  }

  input(a: Action) {
    this.action(a);
  }

  /** Tippen, Klicken, Eingabetaste: beendet die Überlegungsphase. */
  tap() {
    if (this.mode === 'run') this.sim.go();
  }

  private action(a: Action) {
    if (this.mode !== 'run') return;
    if (!this.firstActionSent) {
      this.firstActionSent = true;
      this.cb.onFirstAction?.();
    }
    this.sim.input(a);
  }

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      this.pause();
      this.sfx.sleep();
    } else this.sfx.wake();
  };

  private onBlur = () => {
    if (this.mode === 'run' && !matchMedia('(pointer: coarse)').matches) this.pause();
  };

  /** @param draw gleich neu zeichnen – nicht nötig, wenn ohnehin sofort das nächste Bild kommt */
  private resize(draw = true) {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    const pr = this.renderer.getPixelRatio();
    this.stage.setSize(Math.floor(w * pr), Math.floor(h * pr));
    this.rig.setView(w / h, h);
    // Größenänderung leert die Zeichenfläche – sofort neu zeichnen, sonst blitzt ein leeres Bild auf
    if (draw && this.active && this.raf && !this.moving) this.stage.render(this.rig.cam);
  }

  private loop = (now: number) => {
    if (!this.active || this.resting) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = elapsed(now, this.last);
    this.last = now;
    if (this.lost || this.moving) return;
    const t = performance.now();
    // Auflösung vor dem Zeichnen anpassen (danach würde das fertige Bild gelöscht)
    this.adapt(raw);
    this.frame(Math.min(raw, 1 / 20));
    if (this.governor.curious) this.governor.measured(this.finish() - t);
  };

  /** Wartet, bis die Grafikkarte das Bild wirklich fertig hat. Ergebnis: Zeitpunkt (ms) */
  private finish(): number {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return performance.now();
  }

  private result(): RunResult {
    const s = this.sim;
    return {
      score: Math.round(s.score),
      coins: s.coins,
      distance: Math.round(s.P),
      correct: s.correct,
      wrong: s.wrong,
      bestStreak: s.bestStreak,
      durationSec: Math.round(s.clock),
      answers: s.answers,
      powerups: s.powerupsCollected,
      powerKinds: [...this.powerKinds],
      shieldSaves: s.shieldSaves,
      combos: s.combos,
      comboCoins: s.comboCoins,
      comboPoints: Math.round(s.comboPoints),
      focusRuns: s.focusRuns,
      magnetCoins: s.magnetCoins,
      won: s.won,
      chests: s.chestsOpened,
      damage: s.bossMax - s.bossHp,
      livesLeft: s.lives,
      smashed: s.smashed,
    };
  }

  private frame(dt: number) {
    this.time += dt;
    const s = this.sim;
    if (this.mode === 'run' || this.mode === 'over' || this.mode === 'attract') {
      if (this.mode === 'attract') this.attractPilot(dt);
      else if (this.mode === 'run' && this.autopilot) this.testPilot();
      s.step(dt);
      this.handle(s.events);
      s.events.length = 0;
    }
    const sdt = this.mode === 'paused' || this.mode === 'quit' ? 0 : dt * s.timeScale;
    // Nach einem Fehler läuft das Bild kurz zurück: Gezeichnet wird dann eine Stelle davor, der Lauf selbst geht weiter
    const film = this.filmed(dt, sdt);
    const r = film ?? s.runner;
    const P = film?.P ?? s.P;

    this.simRoot.position.z = -this.offset;
    this.character.mesh.position.set(r.x, r.y, -P);
    // Vor den Toren stehend: Ein Spurwechsel ist ein kurzer Lauf zur Seite
    const waiting = !!s.hold;
    const pace = film?.speed ?? (waiting ? Math.min(12, Math.abs(r.vx) * 1.1) : s.speed);
    this.character.update({
      dt: film?.dt ?? sdt,
      reverse: film?.reverse,
      speed: pace,
      moving: s.state === 'over' && !s.won ? 0 : clamp(pace / 6, 0, 1),
      wait: waiting,
      x: r.x,
      y: r.y,
      vx: r.vx,
      vy: r.vy,
      airborne: r.airborne,
      airTime: r.airTime,
      fastFall: r.fastFall,
      sliding: r.sliding,
      slideLeft: r.slideLeft,
      crashT: s.state === 'crashed' || (s.state === 'over' && s.lives <= 0 && s.crashT > 0) ? s.crashT : -1,
      over: s.state === 'over',
      relaxed: this.mode === 'attract',
      boost: s.power.boost > 0 && this.mode === 'run' ? 1 : 0,
      ghost: s.invulnerable > 0 && s.state === 'running',
      fill: this.rig.attract,
    });
    // Antwort: Freude leuchtet nach, ein Fehler nimmt der Welt kurz die Farbe
    this.cheer = Math.max(0, this.cheer - sdt / 0.95);
    this.gloom = Math.max(0, this.gloom - sdt / 0.8);
    this.stage.drain = Math.max(0.4 * smoothstep(0, 0.6, this.gloom) * smoothstep(1, 0.86, this.gloom), 0.55 * (film?.film ?? 0));
    const golden = this.mode === 'run' && s.streak >= 30;
    this.character.shine = damp(this.character.shine, golden ? 1 : 0, 3, sdt);
    // Freudensprung: alles, was an der Figur hängt, geht mit
    const up = r.y + this.character.lift;
    if (this.character.motion?.touch) {
      this.fx.land(r.x, -P, 0.9);
      this.sfx.touch();
    }
    const hs = 1 - Math.min(0.6, up / 3);
    this.shadow.position.set(r.x, 0.035, -P + 0.05);
    this.shadow.scale.set(1.15 * hs * (r.sliding ? 1.3 : 1), 1, 1.15 * hs * (r.sliding ? 1.9 : 1.15));

    this.halos.begin();
    this.props.update(sdt, P, s.spawner.obstacles, s.spawner.coins, this.hidden, r, this.stage.mood.lamps, s.power.hammer <= 0 ? 0 : s.power.hammer < 3 ? 0.55 + 0.45 * Math.cos(s.power.hammer * 12) : 1);
    this.moveGhost(sdt);
    this.powerItems.update(sdt, P, s.spawner.powerups, r);
    for (let i = 0; i < 4; i++) this.character.point(i, this.heads[i]);
    this.powerAura.update({ dt: sdt, x: r.x, y: up, z: -P, sliding: r.sliding, power: s.power, heads: this.heads, gold: golden ? 1 : 0, ribbon: this.trail === 'band' && s.state === 'running', moment: s.moment ? s.momentK : 0 });
    this.focusPath.update(sdt, r.x, up, -P, this.mode === 'attract' || s.state !== 'running' ? 0 : s.power.focus);
    this.treasure.update(sdt, P, s.spawner.keys, s.chests, { x: r.x, y: up });
    if (this.boss.active) this.boss.update({ dt: this.mode === 'paused' || this.mode === 'quit' ? 0 : dt, x: r.x, y: up, P, gate: s.plan.gates.some((g) => g.state === 'asked'), think: this.rig.think, health: s.bossMax ? s.bossHp / s.bossMax : 0 });
    this.trailFx(film ? 0 : sdt);
    this.words.update(sdt, r.x, up, -P);
    const look = this.stage.look;
    look.edge.w = 0;
    const live = this.mode === 'paused' || this.mode === 'quit' ? 0 : dt;
    this.moments.update({ dt: live, x: r.x, y: up, z: -P, cam: this.rig.cam, root: this.simRoot.position.z, sky: !this.world.isTunnel(this.offset + P + 38), night: this.stage.mood.lamps, clear: this.rig.headroom }, look.edge);
    this.halos.end();
    this.gates.update(sdt, P, P - this.rig.followDistance, this.mode === 'paused' || this.mode === 'quit' ? 0 : dt, r.x, this.rig.think);
    this.fx.update(film?.fx ?? sdt);
    this.thinkRing.update(this.mode === 'paused' ? 0 : dt, r.x, -P, this.mode === 'run' && s.hold ? s.hold.left / s.think : null);

    const absS = this.offset + P;
    const speedFrac = clamp((s.speed - TEMPO.normal.v0) / (TEMPO.normal.vmax - TEMPO.normal.v0), 0, 1);
    if (this.mode !== 'paused') {
      this.rig.focusTarget = film ? 0 : this.readFocus();
      this.frameGates();
    }
    // Boost: weiter Blick, Schleier zum Bildrand hin und ein Hauch Violett
    this.rig.rush = this.mode === 'attract' ? 0 : clamp((s.pace - 1) / (BOOST.pace - 1), 0, 1.25);
    if (look.edge.w < 0.08 * this.rig.rush) look.edge.set(0.2, 0.05, 0.5, 0.08 * this.rig.rush);
    if (s.power.focus > 0 && look.edge.w < 0.07) look.edge.set(0.03, 0.3, 0.26, 0.07 * smoothstep(0, 0.8, s.power.focus));
    this.runPulse(sdt);
    // Prüfung: Die Welt verrät nicht, ob die Antworten stimmen
    this.echo.update(sdt, this.mode === 'attract' || s.rules.secret ? 0 : s.streak, this.mode === 'attract' ? 0 : s.power.boost > 0 ? 1 : 0);
    const open = this.world.zoneAt(this.offset + P)?.zone === 'station' ? 0 : 1 - this.world.tunnelFactor(this.offset + P);
    this.fx.ground(this.stage.snowing ? open : 0, this.stage.rain * open, this.world.theme === 'tempel');
    // Große Serie: Die Kamera fährt zurück, sobald die Zeit wieder anläuft
    if (s.momentK > 0.99) this.peak = true;
    if (!s.moment || (this.peak && s.momentK < 0.97)) this.rig.endMoment();
    // Beim Standbild steht die Kamera fast mittig: Dann sind alle drei Tafeln und die Figur ganz im Bild
    this.rig.update(dt, r.x * (1 - 0.83 * (film?.show ?? 0)), r.y, absS, this.mode === 'attract' ? 0 : speedFrac, s.state === 'crashed', r.sliding && this.mode === 'run', s.nearK, film?.x);
    const cam = this.rig.cam;
    cam.updateMatrixWorld();
    this.world.keep = this.mode === 'attract' ? 130 : 30;
    this.world.update(absS, cam);
    this.ambient.update({ dt: sdt, cam: cam.position, s: absS, dark: this.world.isTunnel(-cam.position.z), night: this.stage.mood.lamps, rain: this.stage.rain, chunks: this.world.chunks });

    this.sfx.update(soundState(s, this.world.isTunnel(absS), this.stage.mood.lamps, dt, this.world.waterAt(absS), this.stage.rain));
    this.previewing = Math.max(0, this.previewing - dt);
    this.stage.update({ dt, cam, tunnels: this.world.tunnels, changed: this.world.changed, rush: this.rig.calm ? 0 : clamp(this.rig.rush * 0.7, 0, 0.8), roof: this.stage.snowing || this.stage.rain > 0 ? this.world.roofAt(absS) : null });
    this.world.changed = false;
    this.legend();
    this.hudT += dt;
    if (this.hudT > 0.066 && this.mode === 'run') {
      this.hudT = 0;
      this.emitHud();
    }
    this.stage.render(cam);
  }

  /** Der Ghost läuft nach der Rennzeit: Pausen halten ihn an, eine Zeitlupe bremst ihn ebenso wie die Figur. */
  private moveGhost(sdt: number) {
    const g = this.ghost;
    if (!g) return;
    const s = this.sim;
    const dt = Math.max(0, s.raceT - this.raceT);
    this.raceT = s.raceT;
    g.advance(dt);
    // Nach dem Ziel oder dem letzten Sturz steht die Rennzeit still, seine Bewegung läuft aus
    this.ghostFigure.update(dt || sdt, g, { x: s.runner.x, P: s.P });
    if (g.done && !this.ghostBeaten && s.P > g.P && this.mode === 'run') {
      this.ghostBeaten = true;
      this.cb.onGhostBeaten?.();
    }
  }

  private setting: GraphicsSetting = 'auto';
  /** Grafikstufe aus der Adresse (?grafik=…), für Tests und Bilder */
  private get forced(): QualityName | null {
    const q = new URLSearchParams(location.search).get('grafik');
    return q === 'low' || q === 'medium' || q === 'high' ? q : null;
  }

  private pickQuality(gl: WebGL2RenderingContext): QualityName {
    return this.forced ?? (this.setting === 'auto' ? autoQuality(gl) : this.setting);
  }

  /** Werte der Grafikstufe übernehmen (Auflösung, Reichweite, Menge an Teilchen). Fertig, wenn auch die Figur passt. */
  private applyQuality(): Promise<unknown> {
    const q = this.stage.quality;
    this.governor.reset(this.maxRatio, q.minRatio, q.bloom);
    this.world.near = q.near;
    this.props.reach = q.near * 0.62;
    this.fx.amount = q.particles * this.feel.effects;
    this.applySeason();
    this.sfx.dry = q.name === 'low';
    this.stage.frugal = false;
    return this.character.setSize(q.name === 'low' ? 512 : 1024);
  }

  private get maxRatio() {
    return Math.min(window.devicePixelRatio || 1, this.stage.quality.ratio);
  }

  /** Grafikstufe, die gerade gilt */
  get quality(): QualityName {
    return this.stage.quality.name;
  }

  /** Grafikstufe aus den Einstellungen – wirkt sofort, auch mitten im Startbildschirm. */
  async setGraphics(setting: GraphicsSetting) {
    this.setting = setting;
    await this.changeQuality(this.pickQuality(this.renderer.getContext() as WebGL2RenderingContext));
  }

  /** Ergebnis: Gilt jetzt eine andere Stufe? */
  private async changeQuality(name: QualityName): Promise<boolean> {
    try {
      if (!(await this.stage.setQuality(name))) return false;
    } catch (err) {
      console.warn('Bilder der Grafikstufe nicht erreichbar, die bisherige bleibt:', err);
      return false;
    }
    const figure = this.applyQuality();
    this.setRatio(this.governor.ratio);
    this.onQuality?.(name);
    await figure;
    if (!this.lost) {
      this.upload();
      this.frame(0); // das Vorbereitungsbild durch ein richtiges ersetzen
    }
    return true;
  }

  /**
   * Vor dem ersten sichtbaren Bild messen, wie lange das Gerät zum Zeichnen braucht, und die Auflösung danach wählen.
   * Sonst müsste ein schwächeres Handy erst ein paar Sekunden ruckeln, bis die Automatik greift.
   */
  private async calibrate() {
    if (this.forced || this.container.clientWidth < 10) return;
    const max = this.maxRatio;
    const min = Math.min(max, this.stage.quality.minRatio);
    const time = (ratio: number, atLeast: number) => {
      this.setRatio(ratio);
      const end = performance.now() + atLeast;
      let best = Infinity;
      for (let i = 0; i < 3 || (i < 12 && performance.now() < end); i++) {
        const t = performance.now();
        this.stage.render(this.rig.cam);
        best = Math.min(best, this.finish() - t);
      }
      return best;
    };
    // erst warmlaufen lassen: Handys takten den Grafikchip nur unter Last hoch
    const full = time(max, 90);
    const small = full > FRAME_GOAL && min < max ? time(min, 40) : full;
    const ratio = startRatio(full, small, max, min);
    this.governor.start(ratio, ratio === max ? full : ratio === min ? small : FRAME_GOAL);
    this.setRatio(ratio);
    if (this.setting !== 'auto' || small < FRAME_LIMIT) return;
    const q = below(this.stage.quality.name);
    if (!q) return;
    learn(q);
    if (await this.changeQuality(q)) await this.calibrate();
  }

  /**
   * Blick auf die Tore (0–1): In den Sekunden vor einem Tor – dort ist die Strecke hindernisfrei – rückt die Kamera
   * leicht heran, damit die Antworten größer werden. Kurz vor dem Durchlaufen sind wieder alle Spuren im Bild.
   */
  private readFocus() {
    const s = this.sim;
    if (this.mode !== 'run' || s.state !== 'running') return 0;
    const g = s.plan.gates.find((x) => x.state === 'asked');
    if (!g || s.think) return 0;
    const t = (g.s - s.P) / Math.max(s.speed, 1);
    return (1 - smoothstep(3.2, 4.4, t)) * smoothstep(0.35, 1.1, t);
  }

  /** Überlegungsphase: Kamera an die Tore heran, sobald die Figur bremst, und beim Loslaufen wieder zurück. */
  private frameGates() {
    const s = this.sim;
    const { rig } = this;
    rig.thinkTarget = 0;
    if (this.mode !== 'run' || s.state !== 'running' || !s.think) return;
    const g = s.plan.gates.find((x) => x.state === 'asked' && x.hold !== 'done');
    if (!g) {
      const last = s.plan.gates.find((x) => x.state === 'asked');
      if (last) rig.gateAhead = Math.max(0.5, last.s - s.P);
      return;
    }
    rig.gateAhead = g.s - s.P;
    rig.thinkTarget = s.hold || rig.gateAhead < THINK.stop + brakeDistance(s.speed) + 1.5 ? 1 : 0;
  }

  private legend() {
    // Mit Überlegungsphase bleiben die Antworten in der Karte stehen, bis die Figur weiterläuft
    if (this.mode !== 'run' || this.sim.think) return;
    const g = this.sim.plan.gates.find((x) => x.state === 'asked');
    if (!g || this.readableSent.has(g.id)) return;
    const depth = g.s - this.sim.P + this.rig.followDistance;
    const px = this.gates.screenTextPx(g, depth, this.rig.cam.fov, this.container.clientHeight);
    if (px >= READ_PX + 2) {
      this.readableSent.add(g.id);
      this.cb.onBoardsReadable?.(g, true);
    }
  }

  private emitHud() {
    const s = this.sim;
    const powers: ActivePower[] = [];
    for (const k of this.powerOrder) if (s.power[k] > 0) powers.push({ kind: k, left: s.power[k], total: k === 'focus' ? FOCUS.duration : POWER[k].duration });
    this.cb.onHud?.({
      score: Math.round(s.score),
      coins: s.coins,
      multiplier: s.multiplier,
      streak: s.streak,
      lives: s.lives,
      distance: Math.round(s.P),
      powers,
      comboPrev: prevComboAt(s.streak),
      comboNext: nextComboAt(s.streak),
      saved: s.saved,
      focus: s.rules.quiet ? null : { filled: s.power.focus > 0 ? FOCUS.need : s.focus, need: FOCUS.need },
      lane: s.runner.lane,
      hold: s.hold && { left: s.hold.left, total: s.think },
      timeLeft: s.timeLeft,
      answered: s.answers.length,
      boss: s.bossMax ? s.bossHp / s.bossMax : null,
      keys: s.keys,
      chests: s.chestsOpened,
      ghost: this.ghost && { metres: s.P - this.ghost.P, done: this.ghost.done },
    });
  }

  /** Laufende Effekte an der Figur: Glitzern, Leuchtspuren, Staub und Funken beim Rutschen, Schrittstaub. */
  /** Nachklang der letzten Antwort (1 → 0): richtig, falsch */
  private cheer = 0;
  private gloom = 0;

  private trailFx(dt: number) {
    const s = this.sim;
    if (dt <= 0 || s.state !== 'running') return;
    this.fxT += dt;
    const r = s.runner;
    while (this.fxT > 1 / 30) {
      this.fxT -= 1 / 30;
      if (s.power.double > 0 && Math.random() < 0.4) this.fx.sparkle(r.x, r.y + (r.sliding ? -0.4 : 0), -s.P);
      if (s.power.boost > 0 && Math.random() < 0.7) this.fx.streaks(r.x, r.y, -s.P, s.speed);
      if (this.character.shine > 0.5 && Math.random() < 0.5) this.fx.gild(r.x, r.y, -s.P);
      if (this.cheer > 0) this.fx.afterglow(r.x, r.y + (r.sliding ? -0.4 : 0), -s.P, this.cheer, s.speed);
      if (this.trail !== 'keine' && !s.hold) this.fx.trail(this.trail, r.x, r.y, -s.P);
      if (r.sliding && r.slideLeft > 0.12) this.fx.slide(r.x, -s.P);
    }
    const step = this.character.motion?.step ?? 0;
    if (step && !r.airborne && !r.sliding) {
      const f = this.heads[step - 1];
      this.fx.step(f.x, f.z, 1 + this.rig.rush * 0.6);
      if (this.mode === 'run') this.sfx.step(step);
    }
  }

  /**
   * Lichtwelle starten: Sie läuft von der Figur aus die Strecke entlang, über Gleise, Häuser und Bäume. Sie schwillt an,
   * statt aufzublitzen – im dunklen Tunnel würde das Bild sonst von einem Bild zum nächsten springen.
   */
  private sendPulse(r: number, g: number, b: number, strength: number) {
    const at = this.offset + this.sim.P;
    const k = strength * (1 - 0.55 * this.world.tunnelFactor(at));
    // läuft noch eine, geht die neue von der Helligkeit aus, die deren Schweif bei der Figur noch hat
    const p = this.pulse;
    const left = p.k * p.rise * Math.exp(-Math.max(0, p.s - at) / 15);
    this.pulse = { s: at, k, rise: Math.min(1, left / k) };
    U.uPulseCol.value.setRGB(r, g, b);
  }
  private runPulse(dt: number) {
    const p = this.pulse;
    if (p.k > 0) {
      p.s += dt * 74;
      p.k = Math.max(0, p.k - dt * 0.75);
      p.rise = Math.min(1, p.rise + dt * 3.2);
    }
    U.uPulse.value.set(-p.s, p.k * p.rise * p.rise * (3 - 2 * p.rise), 15);
  }

  /**
   * Die Umgebung spürt die Figur: Ein Stoß läuft durch Laub, Staub und Flammen, und in seiner Nähe fliegen Vögel auf.
   * @param shed so viel rieselt aus den Bäumen (0 = nichts)
   */
  private stir(force: number, shed = 0, ahead = 0) {
    const s = this.sim;
    const at = this.offset + s.P + ahead;
    this.echo.stir(s.runner.x, -at, force);
    if (this.feel.calm) return;
    this.ambient.birds.scare(at, 10 + 12 * Math.abs(force));
    if (shed && this.world.hasTrees(at)) this.fx.rustle(-s.P, shed, this.stage.snowing, this.world.theme === 'tempel');
  }

  /** 10, 20, 30 … richtige Antworten in Folge: Kamerafahrt, goldene Zahl, Freudensprung. */
  private startMoment(m: StreakMoment) {
    const s = this.sim;
    this.peak = false;
    this.moments.start(m);
    this.rig.startMoment(m.stage, s.runner.x);
    this.fx.streak(s.runner.x, -s.P, m.stage);
    this.character.play(m.stage === 1 ? 'both' : m.stage === 2 ? 'leap' : 'spin');
    this.character.glow(...MOMENT_GLOW[m.stage], 1.3);
    this.sendPulse(...MOMENT_GLOW[m.stage], 2.6);
    this.stir(FORCE.moment, 2);
    this.echo.spark(1);
    this.ambient.startle(this.world.isTunnel(this.offset + s.P + 30));
    if (this.haptics) haptic([20, 40, 20, 40, 20, 40, 60]);
  }

  private handle(events: SimEvent[]) {
    const s = this.sim;
    for (const e of events) {
      const party = e.type === 'combo' ? this.party(e.bonus.streak) : true;
      if ((this.mode !== 'attract' || this.previewing > 0) && (this.partySound ? party : e.type !== 'combo' && e.type !== 'moment')) cue(this.sfx, e, s);
      switch (e.type) {
        case 'coin':
          this.props.pop(e.coin, s.runner.x, e.magnet);
          if (e.magnet) this.fx.coin(s.runner.x, s.runner.y + 1.0, -s.P - 0.3, true);
          else this.fx.coin(LANE_X[e.coin.lane], e.coin.y, -e.coin.s);
          this.echo.spark(0.09);
          this.character.motion?.coin(e.magnet ? 0 : LANE_X[e.coin.lane] - s.runner.x);
          break;
        case 'power': {
          const p = e.p;
          this.powerItems.pop(p);
          this.fx.power(p.kind, LANE_X[p.lane], p.y, -p.s);
          if (p.kind === 'boost') {
            this.fx.launch(s.runner.x, s.runner.y, -s.P);
            this.rig.launch();
          }
          if (p.kind === 'double') this.moments.double();
          this.character.play(p.kind);
          this.character.glow(...POWER_GLOW[p.kind], 1.1);
          // die Welt nimmt die Farbe des Fundes auf
          this.sendPulse(...POWER_GLOW[p.kind], 1.5);
          this.stir(POWER_FORCE[p.kind], p.kind === 'boost' ? 2 : 1);
          if (p.kind === 'double') this.echo.spark(1);
          this.rig.fovKick(0.6);
          if (this.haptics) haptic([14, 30, 14]);
          if (!this.powerKinds.includes(p.kind)) this.powerKinds.push(p.kind);
          this.powerOrder = [p.kind, ...this.powerOrder.filter((k) => k !== p.kind)];
          this.cb.onPower?.(p.kind, POWER[p.kind].duration);
          this.emitHud();
          break;
        }
        case 'focus':
          this.props.sink(e.cleared, s.P);
          this.fx.focus(s.runner.x, -s.P);
          this.sendPulse(0.15, 1.0, 0.8, 2.2);
          this.stir(FORCE.focus, 1);
          this.character.play('both');
          this.character.glow(0.2, 1.0, 0.85, 1.1);
          this.rig.fovKick(1.1);
          if (this.haptics) haptic([14, 40, 14, 40, 30]);
          this.powerOrder = ['focus', ...this.powerOrder.filter((k) => k !== 'focus')];
          this.cb.onPower?.('focus', FOCUS.duration);
          this.emitHud();
          break;
        case 'comeback':
          this.fx.comeback(s.runner.x, -s.P);
          this.character.glow(0.25, 0.8, 1.0, 1.0);
          this.cb.onComeback?.(e.streak);
          break;
        case 'gold-rain':
          this.props.sink(e.cleared, s.P);
          this.fx.goldRain(s.runner.x, -e.from, e.to - e.from);
          break;
        case 'power-end':
          this.cb.onPowerEnd?.(e.kind, e.used);
          this.emitHud();
          break;
        case 'shield-hit':
          this.fx.shieldBreak(s.runner.x, 1.0, -s.P - 0.6);
          this.powerAura.shatter();
          this.stir(FORCE.shieldHit, 1);
          this.fx.puff(LANE_X[e.o.lane], 1.0, -Math.max(e.o.s, s.P + 1));
          this.rig.shake(0.22);
          if (this.haptics) haptic([20, 30, 40]);
          break;
        case 'smash':
          this.fx.smash(LANE_X[e.o.lane], -Math.max(e.o.s, s.P), this.world.theme === 'tempel', s.speed, e.n);
          this.powerAura.strike();
          this.stir(FORCE.smash);
          this.character.play('hammer');
          this.rig.shake(0.09);
          this.rig.fovKick(0.35);
          if (this.haptics) haptic([16, 20, 26]);
          this.cb.onSmash?.(e.coins, e.n);
          this.emitHud();
          break;
        case 'near':
          // Das Hindernis liegt auf der anderen Seite; beim Springen und Rutschen darunter bzw. darüber
          this.fx.near(s.runner.x, e.how === 'jump' ? s.runner.y + 0.1 : e.how === 'slide' ? 1.0 : 1.05, -s.P, -e.dir, s.speed, e.slow);
          this.stir(FORCE.near);
          if (!e.slow) break;
          this.rig.dodge(e.dir);
          this.character.glow(0.6, 0.85, 1.0, 0.7);
          if (this.haptics) haptic(14);
          break;
        case 'combo': {
          const big = s.rules.plain ? null : streakMoment(e.bonus.streak);
          this.cb.onCombo?.({ ...e.bonus, points: e.bonus.points * s.boost }, big);
          this.emitHud();
          if (big || !party) break; // wird größer gefeiert – oder gar nicht (Einstellung)
          this.fx.combo(s.runner.x, -s.P, e.bonus.level);
          this.stir(comboForce(e.bonus.level), Math.min(2, e.bonus.level * 0.6));
          this.echo.spark(0.35 + 0.15 * e.bonus.level);
          if (e.bonus.level > 1) this.sendPulse(1.0, 0.62, 0.2, e.bonus.level > 2 ? 2.6 : 1.8);
          if (e.bonus.level > 3) this.ambient.startle(this.world.isTunnel(this.offset + s.P + 30));
          this.character.play(e.bonus.level > 3 ? 'leap' : e.bonus.level > 1 ? 'both' : 'fist');
          this.rig.fovKick(1 + e.bonus.level * 0.3);
          if (this.haptics) haptic([12, 24, 12, 24, 30]);
          break;
        }
        case 'moment':
          this.startMoment(e.moment);
          break;
        case 'combo-lost':
          this.cb.onComboLost?.(e.streak);
          break;
        case 'gate-armed':
          this.gates.arm(e.gate, this.world.signRoom(this.offset + e.gate.s));
          break;
        case 'question':
          this.gates.ask(e.gate);
          this.cb.onQuestion?.(e.gate);
          break;
        case 'hold':
          this.cb.onHold?.(e.gate, true);
          this.emitHud();
          break;
        case 'tick':
          this.thinkRing.tick();
          break;
        case 'go':
          this.thinkRing.go();
          this.fx.dash(s.runner.x, -s.P, e.tapped);
          if (e.tapped) {
            this.character.play('boost');
            this.rig.launch();
            if (this.haptics) haptic(12);
          }
          this.cb.onHold?.(e.gate, false);
          this.emitHud();
          break;
        case 'answer': {
          const g = e.gate;
          if (s.rules.secret) {
            // Prüfung: Das Tor verrät nichts, die Antwort ist nur abgegeben
            this.gates.accept(g);
            this.fx.pass(LANE_X[g.chosen], -g.s - 0.5);
            if (this.haptics) haptic(10);
            this.cb.onAnswer?.(g, { streak: s.streak, multiplier: s.multiplier, points: 0 });
            this.emitHud();
            break;
          }
          const big = g.correct && !s.rules.plain && !!streakMoment(s.streak);
          this.gates.resolve(g, big);
          this.fx.gate(LANE_X[g.chosen], -g.s - 0.5, g.correct, big, s.speed);
          if (g.correct) {
            // Wort-Tor: nicht bei der großen Feier (dort räumt das Tor rasch das Bild) und nicht bei ruhiger Bewegung
            const shards = big || this.feel.calm ? null : this.gates.shatter(g);
            if (shards) this.words.burst(shards.map, shards.tiles, shards.w, shards.h, shards.place);
            this.cheer = 1;
            this.stir(FORCE.gate);
            this.echo.spark(0.4);
            this.character.play('fist');
            this.character.glow(0.25, 1.0, 0.45, 0.8);
            this.rig.fovKick(1);
            if (this.haptics) haptic(18);
          } else {
            // Beim Wächter folgt sofort sein Schlag, am Ende der Runde das Ergebnis: Dort wird nicht zurückgespult
            if (this.feel.rewind && !this.feel.calm && this.mode === 'run' && s.state === 'running' && !s.bossMax && this.rewind.start(g.s, this.rig.beforeBoards)) this.gates.replay = { gate: g, k: 0 };
            this.gloom = 1;
            this.character.play('wrong');
            this.rig.shake(0.12);
            if (this.haptics) haptic([30, 50, 30]);
          }
          this.cb.onAnswer?.(g, { streak: s.streak, multiplier: s.multiplier, points: g.correct ? SCORE.correct * s.multiplier * s.boost : 0 });
          this.emitHud();
          break;
        }
        case 'key':
          this.treasure.pop(e.key);
          this.fx.coin(LANE_X[e.key.lane], e.key.y, -e.key.s);
          this.character.glow(1.0, 0.72, 0.2, 0.9);
          if (this.haptics) haptic([12, 24, 12]);
          this.cb.onKey?.(s.keys);
          this.emitHud();
          break;
        case 'chest':
          this.fx.puff(e.chest.x, 0.4, -e.chest.s);
          break;
        case 'chest-open':
          this.fx.loot(e.chest.x, -e.chest.s);
          this.character.play('fist');
          this.rig.fovKick(1);
          if (this.haptics) haptic([20, 30, 20, 30, 40]);
          this.cb.onChest?.(true, s.chestsOpened);
          this.emitHud();
          break;
        case 'chest-locked':
          if (this.haptics) haptic(20);
          this.cb.onChest?.(false, s.chestsOpened);
          break;
        case 'boss-hit':
          this.boss.hit(s.runner.x, -s.P - 1, e.crit);
          this.cb.onBossHit?.(e.damage, e.left, e.crit);
          this.emitHud();
          break;
        case 'boss-strike':
          this.boss.strike();
          this.rig.shake(0.3);
          if (this.haptics) haptic([40, 40, 70]);
          this.cb.onBossStrike?.(e.livesLeft);
          this.emitHud();
          break;
        case 'boss-down':
          this.boss.down();
          this.rig.shake(0.35);
          if (this.haptics) haptic([30, 40, 30, 40, 90]);
          break;
        case 'finish':
          this.controls.enabled = false;
          if (e.won && !s.rules.secret) {
            this.character.play('spin');
            this.fx.streak(s.runner.x, -s.P, 1);
            this.fx.confetti(s.runner.x, 1.6, -s.P - 1, s.speed);
          }
          this.cb.onFinish?.(e.won);
          this.emitHud();
          break;
        case 'bump':
          this.character.motion?.bumped(Math.sign(LANE_X[e.o.lane] - s.runner.x) || 1);
          this.rig.shake(0.16);
          if (this.haptics) haptic(25);
          break;
        case 'crash':
          this.moments.stop();
          this.rig.endMoment();
          this.rig.shake(0.42);
          this.fx.impact(s.runner.x, 1.0, -s.P - 0.6);
          this.stir(FORCE.crash, 1);
          if (this.haptics) haptic([50, 40, 80]);
          this.cb.onCrash?.(e.livesLeft);
          this.emitHud();
          break;
        case 'recover':
          for (const o of e.cleared) this.fx.puff(LANE_X[o.lane], 1.0, -Math.max(o.s, s.P + 1));
          this.cb.onRecover?.();
          break;
        case 'over':
          this.mode = 'over';
          this.controls.enabled = false;
          this.cb.onOver?.(this.result());
          break;
        case 'runner':
          switch (e.e) {
            case 'jump':
              this.fx.jump(s.runner.x, -s.P);
              this.stir(FORCE.jump);
              break;
            case 'land':
              this.fx.land(s.runner.x, -s.P, s.runner.fastFall ? 1.3 : 1);
              this.rig.land(s.runner.fastFall ? 1 : 0.6);
              this.stir(s.runner.fastFall ? FORCE.fastLand : FORCE.land, s.runner.fastFall ? 1 : 0);
              break;
            case 'slide':
              this.fx.slide(s.runner.x, -s.P);
              this.stir(FORCE.slide);
              break;
            case 'lane':
              if (!s.runner.airborne) this.fx.step(s.runner.x, -s.P, 1.7);
              break;
            case 'edge':
              this.rig.shake(0.05);
              break;
            case 'bump':
              break;
          }
          break;
      }
    }
  }

  private testPilot() {
    const mode = this.autopilot;
    autopilotStep(this.sim, (q) => {
      const right = mode === 'correct' || (mode === 'alternate' && this.autoCount % 2 === 0);
      return right ? q.correctIndex : (q.correctIndex + 1) % 3;
    });
    this.autoCount = this.sim.correct + this.sim.wrong;
  }

  /** Startbildschirm: gelegentlich Spur wechseln oder springen, damit die Szene lebt. */
  private attractPilot(dt: number) {
    this.attractTimer -= dt;
    if (this.attractTimer > 0) return;
    this.attractTimer = 1.6 + Math.random() * 2.2;
    const r = this.sim.runner;
    const roll = Math.random();
    if (roll < 0.45) this.sim.input(r.lane === 0 ? 'right' : r.lane === 2 ? 'left' : Math.random() < 0.5 ? 'left' : 'right');
    else if (roll < 0.7) this.sim.input('jump');
  }

  /**
   * Bildrate beobachten und die Grafik anpassen, siehe Governor. Die nächstkleinere Grafikstufe gilt nur bei
   * „Automatisch“ und erst zwischen zwei Läufen, weil dafür neue Bilder geladen werden.
   */
  private adapt(raw: number) {
    const g = this.governor;
    if (g.tick(raw * 1000)) {
      if (g.ratio !== this.renderer.getPixelRatio()) this.setRatio(g.ratio);
      this.stage.frugal = g.frugal;
      const now = this.stage.quality.name;
      const q = g.lower && this.setting === 'auto' ? below(now) : null;
      if (this.nextQuality !== q) {
        this.nextQuality = q;
        learn(q ?? now);
      }
    }
    if (this.nextQuality && this.mode === 'attract') {
      const q = this.nextQuality;
      this.nextQuality = null;
      void this.changeQuality(q);
    }
  }

  private nextQuality: QualityName | null = null;

  private setRatio(r: number) {
    this.renderer.setPixelRatio(r);
    this.resize(false);
  }

  /** Stand der laufenden Runde für die Erfolge (noch nicht im Profil verbucht). */
  runProgress(): RunProgress {
    const s = this.sim;
    return {
      coins: s.coins,
      distance: Math.round(s.P),
      score: Math.round(s.score),
      bestStreak: s.bestStreak,
      powerups: s.powerupsCollected,
      powerKinds: [...this.powerKinds],
      shieldSaves: s.shieldSaves,
      combos: s.combos,
      focusRuns: s.focusRuns,
    };
  }

  /**
   * Figur wechseln (Auswahl im Menü) – sofort sichtbar, auch mitten im Startbildschirm. Ergebnis: Ist sie zu sehen?
   * Ohne Netz fehlen Figuren, die auf diesem Gerät noch nie zu sehen waren.
   */
  setCharacter(id: string): Promise<boolean> {
    return this.character.setLook(id);
  }

  /** Vorschau in der Figurenauswahl: Springen oder Rutschen auf dem Startbildschirm vorführen. */
  preview(a: Action) {
    if (this.mode !== 'attract') return;
    this.attractTimer = 2.5;
    this.previewing = 1.2;
    this.sim.input(a);
  }

  /** Für Tests und Fehlersuche. */
  debugInfo() {
    const s = this.sim;
    return {
      mode: this.mode,
      P: s.P,
      speed: s.speed,
      lane: s.runner.lane,
      x: s.runner.x,
      y: s.runner.y,
      airborne: s.runner.airborne,
      sliding: s.runner.sliding,
      state: s.state,
      score: s.score,
      coins: s.coins,
      lives: s.lives,
      correct: s.correct,
      wrong: s.wrong,
      gates: s.plan.gates.map((g) => ({ s: g.s, state: g.state, correctIndex: g.question?.correctIndex ?? -1, chosen: g.chosen, correct: g.correct })),
      obstacles: s.spawner.obstacles.length,
      streak: s.streak,
      bestStreak: s.bestStreak,
      combos: s.combos,
      power: { ...s.power },
      powerups: s.spawner.powerups.filter((p) => !p.taken).map((p) => ({ s: p.s, lane: p.lane, kind: p.kind })),
      powerupsCollected: s.powerupsCollected,
      shieldSaves: s.shieldSaves,
      smashed: s.smashed,
      timeScale: s.timeScale,
      near: s.nearK,
      /** Bild gerade zurückgespult: Phase und Stelle, die zu sehen ist */
      rewind: this.rewindPhase && { phase: this.rewindPhase, P: -this.character.mesh.position.z },
      letters: this.words.flying,
      seed: this.runSeed,
      ghost: this.ghost && { P: this.ghost.P, x: this.ghost.runner.x, t: this.ghost.t, done: this.ghost.done, visible: this.ghostFigure.group.visible },
      character: this.character.lookId,
      pixelRatio: this.renderer.getPixelRatio(),
      quality: this.stage.quality.name,
      frugal: this.stage.frugal,
      echo: this.echo.state,
      birds: this.ambient.birds.state,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      clock: s.clock,
      sinceStart: (performance.now() - this.startClock) / 1000,
    };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.active = false;
    this.resizeObs.disconnect();
    this.controls.dispose();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('blur', this.onBlur);
    this.unlisten();
    this.sfx.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
