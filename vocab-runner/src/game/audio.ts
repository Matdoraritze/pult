// Sounddesign: welcher Klang wann erklingt, wie laut und in welchem Raum. Die Klänge selbst stehen in klang/bank.ts,
// die Musik in klang/musik.ts, gemischt wird in klang/pult.ts – alles berechnet, keine Audiodateien.
//
// Zwei Regeln halten das Ganze angenehm: Belohnungen warten aufeinander statt sich zu überlagern (slot), und die Musik
// weicht wichtigen Klängen kurz aus (duck).
import { Desk } from './klang/pult';
import { STEP, bar, type Note } from './klang/musik';
import { SoundStore } from './klang/vorrat';
import { SLOWMO, type EffectKind, type PowerKind } from './config';
import type { WorldId } from '../modi/welten';
import { Carrier } from './klang/traeger';
import { clamp, damp } from './util';

export interface SoundSettings {
  sound: boolean;
  /** 0…1 */
  volume: number;
  music: boolean;
}

/** off: Seiten ohne Bühne (Listen, Einstellungen) · menu: Startbildschirm · run: Lauf · end: Ergebnis */
export type SoundScene = 'off' | 'menu' | 'run' | 'end';

/** Was die Klangwelt in jedem Bild über das Spiel wissen muss */
export interface SoundState {
  /** Echte Sekunden seit dem letzten Bild */
  dt: number;
  /** 0 Start- … 1 Höchsttempo */
  speed: number;
  tunnel: boolean;
  /** Zeitlupe 0…1 */
  slow: number;
  /** Turbo 0…1 */
  rush: number;
  streak: number;
  distance: number;
  /** Eine Frage wartet auf Antwort */
  asking: boolean;
  /** Figur liegt am Boden */
  down: boolean;
  /** 0 Tag … 1 Nacht */
  night: number;
  /** Wasser in der Nähe 0…1 */
  water: number;
  /** Regen 0…1 */
  rain: number;
}

/** Lautstärke der Musik je Szene */
const MUSIC_LEVEL: Record<SoundScene, number> = { off: 0, menu: 0.62, run: 0.8, end: 0.5 };
/** So weit im Voraus wird die Musik vorgemerkt (überbrückt kurze Hänger der Seite) */
const AHEAD = 0.7;

/** Tonleiter für Münzreihen: Pentatonik, Halbtöne über D */
const LADDER = [0, 2, 4, 7, 9, 12, 14];
/** Dieselbe Tonleiter ab A: So hoch klettert die richtige Antwort mit der Serie (Halbtöne über A4) */
const CLIMB = [0, 2, 5, 7, 9, 12, 14, 17, 19];

/** Kleiner Griff beim Aufheben (Dreiklang der Tonart, je Power-up anders gelegt) */
const PICKUP: Record<PowerKind, readonly [string, string, string]> = { magnet: ['A4', 'D5', 'A5'], shield: ['D5', 'F#5', 'D6'], double: ['F#5', 'A5', 'F#6'], boost: ['D5', 'A5', 'A6'], hammer: ['A4', 'E5', 'A5'] };

export class Sfx {
  readonly store = new SoundStore();
  desk: Desk | null = null;
  private ctx: AudioContext | null = null;
  private settings: SoundSettings = { sound: true, volume: 0.8, music: true };
  private scene: SoundScene = 'off';
  private paused = false;
  /** Bis dahin bleibt der Ton an, obwohl die Szene stumm ist (Hörprobe in den Einstellungen) */
  private previewUntil = 0;
  private sleepTimer: ReturnType<typeof setTimeout> | null = null;
  /** Schwache Geräte: ohne Hall */
  dry = false;
  /** Spielwelt: bestimmt Musik und Umgebungsklänge */
  private world: WorldId = 'stadt';
  private water = 0;
  private dripAt = 0;

  // Musik
  private playing = false;
  private barIndex = 0;
  private barAt = 0;
  private notes: Note[] = [];
  private seed = 1;
  /** 0 Menü … 4 große Serie oder Turbo */
  private intensity = 0;

  // Zustand der Klangwelt
  private lastUpdate = -1;
  private tunnel = 0;
  private wasTunnel = false;
  private birdAt = 0;
  private cueEnd = 0;
  private coinRow = 0;
  private lastCoin = -9;
  private variant = 0;
  private doubled = false;

  constructor() {
    this.store.onReady = (key) => {
      if (key.startsWith('room:')) this.desk?.linkRooms();
      if (key === 'coin1' && this.waiting) {
        this.waiting = false;
        this.preview();
      }
    };
  }

  // ---------------------------------------------------------------- An, aus, freigeben

  /** Klänge im Hintergrund berechnen, sobald das Spiel steht. */
  prepare() {
    if (this.settings.sound) this.store.prepare(this.settings.music);
  }

  /** Browser geben Ton erst nach einer Berührung frei: Jede Berührung ist recht, auch nach einem Anruf oder App-Wechsel. */
  listen(): () => void {
    const go = () => this.unlock();
    const kinds = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    for (const k of kinds) document.addEventListener(k, go, { capture: true, passive: true });
    return () => kinds.forEach((k) => document.removeEventListener(k, go, { capture: true }));
  }

  /** Aus einer Nutzeraktion heraus: Ton einrichten bzw. wieder aufnehmen. */
  unlock() {
    if (this.wanted) this.open();
  }

  /**
   * iPhone und iPad: „ambient“ mischt den Spielton mit der eigenen Musik, schweigt aber bei stumm geschaltetem Gerät –
   * und mit ihm jede Stimme. Im Hörmodus gilt deshalb „playback“ wie in einer Musik-App: Das Wort ist immer zu hören.
   */
  private route() {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    const type = this.speech ? 'playback' : 'ambient';
    try {
      if (session && session.type !== type) session.type = type;
    } catch {
      /* nicht erlaubt: bleibt, wie es ist */
    }
    if (!session) this.carrier.need = this.speech;
  }

  /** Hörmodus an oder aus */
  setSpeech(on: boolean) {
    if (this.speech === on) return;
    this.speech = on;
    if (this.ctx) this.route();
    if (!on) this.stopSpeaking();
  }
  private speech = false;
  private carrier = new Carrier();

  private open() {
    this.route();
    // Nach Anrufen oder langer Pause kann ein Ausgang „laufen“, ohne dass seine Uhr weitergeht: neu anfangen
    if (this.stale && this.ctx) {
      this.stale = false;
      const old = this.ctx;
      this.ctx = this.desk = null;
      this.playing = false;
      this.lastUpdate = -1;
      if (old.state !== 'closed') void old.close().catch(() => {});
    }
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
      // Anruf, Siri oder die Sprachausgabe unterbrechen den Ton: danach von selbst weiter
      ctx.onstatechange = () => {
        if (this.ctx === ctx && ctx.state !== 'running' && ctx.state !== 'closed' && this.wanted) setTimeout(() => this.ctx === ctx && this.sync(), 300);
      };
      this.attach(ctx);
    }
    this.carrier.play();
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {});
  }

  /** Pult an einen Ausgang hängen (für Tests auch an einen gerechneten). */
  attach(ctx: BaseAudioContext) {
    this.desk = new Desk(ctx, this.store, this.dry);
    this.desk.volume(this.settings.sound ? this.settings.volume : 0, 0.01);
    this.desk.roomTo(0, 0.01);
    this.prepare();
    if (this.scene === 'menu') this.startMusic(0.4);
  }

  private get wanted() {
    return this.settings.sound && document.visibilityState !== 'hidden' && ((this.scene !== 'off' && !this.paused) || performance.now() < this.previewUntil);
  }

  /** Ton läuft gerade */
  get running() {
    return !!this.desk && (!this.ctx || this.ctx.state === 'running');
  }

  /** Einstellungen übernehmen – wirkt sofort. */
  set(s: SoundSettings) {
    const before = this.settings;
    this.settings = { sound: s.sound, volume: clamp(s.volume, 0, 1), music: s.music };
    this.desk?.volume(s.sound ? this.settings.volume : 0, 0.06);
    if (before.music && !s.music) this.stopMusic(0.4);
    if (s.sound) {
      this.prepare();
      if (s.music && !this.playing && this.scene !== 'off') this.startMusic(0.15);
    }
    this.sync();
  }

  /** Ton laufen lassen oder schlafen legen – je nachdem, ob ihn gerade jemand braucht. */
  private sync(fade = 0.12) {
    if (!this.ctx) return;
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    this.sleepTimer = null;
    const world = this.scene !== 'off' && !this.paused;
    this.desk?.worldLevel(world ? 1 : 0, world ? 0.25 : fade);
    if (this.wanted) {
      if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {});
      const left = this.previewUntil - performance.now();
      if (!world && left > 0) this.sleepTimer = setTimeout(() => this.sync(), left + 20);
    } else {
      this.sleepTimer = setTimeout(() => {
        this.carrier.stop();
        if (this.ctx?.state === 'running') void this.ctx.suspend();
      }, fade * 1600);
    }
  }

  /** Pause, App im Hintergrund: Spielton blendet aus, dann ruht der ganze Ton. */
  suspend() {
    this.paused = true;
    this.sync();
  }

  resume() {
    this.paused = false;
    this.sync();
  }

  /** App wird unsichtbar: sofort still. */
  sleep() {
    this.carrier.stop();
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  wake() {
    this.sync();
  }

  setScene(scene: SoundScene) {
    if (scene === this.scene) return;
    const before = this.scene;
    this.scene = scene;
    if (scene === 'off') this.stopMusic(0.5);
    else if (scene === 'menu' && (before === 'off' || !this.playing)) this.startMusic(0.5);
    this.sync(scene === 'off' ? 0.5 : 0.12);
  }

  // ---------------------------------------------------------------- Musik

  private startMusic(delay: number) {
    if (!this.desk || !this.settings.music || !this.settings.sound) return;
    this.desk.cutMusic(0.4);
    this.playing = true;
    this.barIndex = 0;
    this.barAt = this.desk.now + delay;
    this.notes = [];
    this.seed = 1 + Math.floor(Math.random() * 9999);
  }

  /** Andere Spielwelt: andere Musik – die alte blendet aus, die neue setzt ein. */
  setWorld(world: WorldId) {
    if (world === this.world) return;
    this.world = world;
    if (this.playing) this.startMusic(0.5);
  }

  private stopMusic(fade: number) {
    this.playing = false;
    this.notes = [];
    this.desk?.cutMusic(fade);
  }

  private tick() {
    const d = this.desk!;
    if (!this.playing) return;
    const now = d.now;
    // nach einem langen Hänger nicht alles auf einmal nachholen
    if (this.barAt + 16 * STEP < now) {
      this.barAt = now + 0.1;
      this.notes = [];
    }
    for (let guard = 0; guard < 4; guard++) {
      if (!this.notes.length) {
        if (this.barAt > now + AHEAD) return;
        this.start = this.barAt;
        this.notes = bar(this.barIndex++, this.intensity, this.seed, this.world).sort((a, b) => a.t - b.t);
        this.barAt += 16 * STEP;
      }
      while (this.notes.length && this.start + this.notes[0].t < now + AHEAD) {
        const n = this.notes.shift()!;
        const at = this.start + n.t;
        if (at < now - 0.03) continue;
        const o = { gain: n.gain, pan: n.pan, room: n.room, at, bus: 'music' } as const;
        if (n.key === 'marimba' || n.key === 'bell' || n.key === 'pluck' || n.key === 'bass' || n.key === 'keys' || n.key === 'pad') d.note(n.key, n.n, o);
        else d.play(n.key, { ...o, rate: n.n });
      }
      if (this.notes.length) return;
    }
  }
  private start = 0;

  // ---------------------------------------------------------------- Je Bild

  update(s: SoundState) {
    const d = this.desk;
    if (!d || !this.running || this.scene === 'off') return;
    const now = d.now;
    if (now - this.lastUpdate < 0.045 && now >= this.lastUpdate) return;
    const dt = clamp(now - this.lastUpdate, 0, 0.5);
    this.lastUpdate = now;
    const run = this.scene === 'run';

    // Musik wächst mit dem Lauf
    this.intensity = !run ? 0 : s.rush > 0.3 || s.streak >= 20 ? 4 : s.streak >= 10 ? 3 : s.streak >= 3 || s.distance > 700 ? 2 : 1;
    this.tick();

    // Tunnel: anderer Raum, tiefes Grollen, dunklere Musik; an den Portalen ein Luftstoß
    this.tunnel = damp(this.tunnel, s.tunnel ? 1 : 0, 7, dt);
    if (s.tunnel !== this.wasTunnel) {
      this.wasTunnel = s.tunnel;
      if (run) {
        if (s.tunnel) d.play('whoosh', { rate: 0.62, gain: 0.75, room: 0.8 });
        else {
          d.play('air', { rate: 0.8, gain: 1.3, room: 0.2 });
          d.play('whoosh', { rate: 1.1, gain: 0.4 });
        }
      }
    }
    d.roomTo(this.tunnel, 0.12);
    const out = 1 - this.tunnel;
    d.loop('wind', out * (run ? 0.4 + 0.5 * s.speed + 0.6 * s.rush : 0.35) * (1 - 0.6 * s.slow), 0.2, (0.9 + 0.25 * s.speed + 0.3 * s.rush) * (1 - 0.4 * s.slow));
    d.loop('tunnel', this.tunnel * (1 + 0.4 * s.rush) * (1 - 0.4 * s.slow), 0.2, 1 - 0.35 * s.slow);

    this.water = damp(this.water, s.water, 2.2, dt);
    const temple = this.world === 'tempel';
    d.loop('water', this.water * (run ? 0.85 : 0.5) * (1 - 0.6 * s.slow), 0.25, 1 - 0.3 * s.slow);
    // Im Tunnel bleibt vom Regen nur ein fernes Rauschen
    d.loop('rain', s.rain * (0.12 + 0.88 * out) * (run ? 0.9 : 0.55) * (1 - 0.6 * s.slow), 0.3, 1 - 0.3 * s.slow);
    d.loop('crickets', temple ? out * (1 - s.rain) * clamp((s.night - 0.3) * 1.6, 0, 1) * (run ? 0.8 : 0.6) * (1 - 0.6 * s.slow) : 0, 0.3, 1);
    if (temple && this.tunnel > 0.6 && now > this.dripAt) {
      if (this.dripAt) d.play('drip', { gain: 0.5 + Math.random() * 0.6, pan: Math.random() * 1.6 - 0.8, room: 1, rate: 0.8 + Math.random() * 0.5 });
      this.dripAt = now + 0.7 + Math.random() * 2.2;
    }
    // Zeitlupe: Musik klingt wie unter Wasser und kommt weich zurück
    d.muffle(clamp(Math.max(s.slow * 0.92, s.down ? 0.7 : 0, this.tunnel * 0.14, this.scene === 'end' ? 0.2 : 0), 0, 1), s.down ? 0.25 : 0.1);
    const level = MUSIC_LEVEL[this.scene] * (s.asking ? 0.76 : 1) * (1 - 0.35 * s.slow) * (s.down ? 0.5 : 1);
    d.musicLevelTo(this.settings.music ? level : 0, 0.3);

    // Vögel: nur draußen, nur bei Tag, selten
    if (now > this.birdAt) {
      if (this.birdAt && out > 0.9 && s.night < 0.4 && s.rain < 0.3 && s.slow < 0.1) d.play(`bird${Math.floor(Math.random() * 4)}`, { gain: 0.6 + Math.random() * 0.6, pan: Math.random() * 1.6 - 0.8, room: 0.5, rate: 0.92 + Math.random() * 0.16 });
      // im Dschungel ist mehr los
      this.birdAt = now + (4 + Math.random() * 9) * (temple ? 0.45 : 1);
    }
  }

  // ---------------------------------------------------------------- Klänge

  private get d(): Desk | null {
    return this.running && this.settings.sound ? this.desk : null;
  }

  /** Belohnungen nacheinander: frühester freier Zeitpunkt, oder null, wenn er zu spät käme. */
  private slot(length: number, delay = 0, patience = 1.6): number | null {
    const now = this.desk!.now;
    const at = Math.max(now + delay, this.cueEnd);
    if (at - now > delay + patience) return null;
    this.cueEnd = at + length;
    return at;
  }

  private next(n: number) {
    return (this.variant = (this.variant + 1 + Math.floor(Math.random() * (n - 1))) % n);
  }

  /** Münze: Jede weitere einer Reihe klingt einen Ton höher; vom Magneten geholte klingen weicher. */
  coin(magnet = false) {
    const d = this.d;
    if (!d) return;
    this.coinRow = d.now - this.lastCoin < 0.5 ? this.coinRow + 1 : 0;
    this.lastCoin = d.now;
    const top = 6;
    const i = this.coinRow <= top ? this.coinRow : top - 1 + (this.coinRow % 2);
    const rate = 2 ** ((LADDER[i] - 7) / 12);
    const gain = (1 - 0.05 * i) * (0.9 + Math.random() * 0.15);
    const pan = Math.random() * 0.3 - 0.15;
    if (magnet) d.play('coinPull', { rate: rate * 1.19, gain, pan, room: 0.12 });
    else d.play(`coin${this.next(3)}`, { rate, gain, pan, room: 0.12 });
    // jede fünfte Münze einer Reihe glitzert
    if (this.coinRow % 5 === 4) d.note('bell', 69 + LADDER[i] + 5, { gain: 0.16, at: d.now + 0.05, pan: -pan, room: 0.5 });
    if (this.doubled) d.play(`coin${this.next(3)}`, { rate: rate * 1.498, gain: gain * 0.5, pan: -pan, at: d.now + 0.06, room: 0.2 });
  }

  jump(rush = 0) {
    this.d?.hush('slide', 0.08);
    this.d?.play(`jump${this.next(3)}`, { rate: 0.96 + Math.random() * 0.08 + rush * 0.1, gain: 0.95 + rush * 0.3, room: 0.14 });
  }

  /** @param force 0 weicher … 1 harter Aufprall (schnelles Abtauchen) */
  land(force = 0.4) {
    this.d?.play(`land${this.next(3)}`, { rate: 1.06 - force * 0.16 + Math.random() * 0.05, gain: 0.65 + force * 0.55, room: 0.16 });
  }

  slide() {
    this.d?.play(`slide${this.next(2)}`, { rate: 0.96 + Math.random() * 0.08, room: 0.14 });
  }

  lane(dir = 0) {
    this.d?.play(`lane${this.next(3)}`, { rate: 0.94 + Math.random() * 0.12, pan: dir * 0.4, room: 0.1 });
  }

  /** Schritte: kaum lauter als die Umgebung, immer etwas anders. */
  step(foot: 1 | 2) {
    this.d?.play(`step${this.next(4)}`, { rate: 0.92 + Math.random() * 0.16, gain: 0.75 + Math.random() * 0.3, pan: foot === 1 ? -0.14 : 0.14, room: 0.12 });
  }

  bump() {
    this.d?.play('bump', { rate: 0.96 + Math.random() * 0.08, room: 0.2 });
  }

  crash() {
    const d = this.d;
    if (!d) return;
    d.play('crash', { room: 0.3 });
    d.duck(0.35, 0.7, 0.9);
    d.hush('slide', 0.05);
  }

  /** Vorlesen im Hörmodus: Die Musik tritt zurück. */
  speaking(seconds = 2.4) {
    this.desk?.hushFor(seconds);
  }

  /** Ton für eine Weile wach halten, auch auf Seiten ohne Bühne (Hörprobe). Aus einer Berührung heraus aufrufen. */
  stayAwake(seconds: number) {
    if (!this.settings.sound) return;
    this.previewUntil = Math.max(this.previewUntil, performance.now() + seconds * 1000);
    this.open();
    this.sync();
  }

  /** Aufnahme (MP3) lesen. Alte Safari-Fassungen kennen nur die Form mit Rückruf. */
  decode(data: ArrayBuffer): Promise<AudioBuffer> {
    return new Promise((ok, no) => {
      if (!this.ctx) return no(new Error('kein Ton'));
      const p = this.ctx.decodeAudioData(data, ok, (e) => no(e ?? new Error('Aufnahme nicht lesbar'))) as Promise<AudioBuffer> | undefined;
      p?.catch(() => {});
    });
  }

  /** Leerer Klang zum Füllen (für gedehnte Aufnahmen) */
  blank(data: Float32Array, rate: number): AudioBuffer {
    const b = this.ctx!.createBuffer(1, Math.max(1, data.length), rate);
    b.getChannelData(0).set(data);
    return b;
  }

  /**
   * Aufgenommene Wörter sprechen, über denselben Weg wie alle Spielklänge. onStart kommt erst, wenn der Ton wirklich
   * läuft; läuft er nicht an, meldet onFail das.
   */
  say(parts: readonly { buffer: AudioBuffer; pause: number }[], o: { onStart?(): void; onEnd?(): void; onFail?(): void } = {}) {
    this.stopSpeaking();
    const turn = this.sayTurn;
    const length = parts.reduce((t, p) => t + p.pause + p.buffer.duration, 0);
    this.stayAwake(length + 2);
    const later = (fn: () => void, s: number) => this.sayTimers.push(setTimeout(() => turn === this.sayTurn && fn(), s * 1000));
    const fail = () => {
      this.stopSpeaking();
      o.onFail?.();
    };
    const go = () => {
      const d = this.desk;
      if (turn !== this.sayTurn || !d) return;
      for (const t of this.sayTimers.splice(0)) clearTimeout(t);
      const from = d.now;
      d.hushFor(length + 0.25);
      d.speak(parts);
      o.onStart?.();
      later(() => {
        if (d.now > from + 0.02) return;
        this.stale = true;
        fail();
      }, 0.5);
      later(() => o.onEnd?.(), length + 0.1);
    };
    if (this.running) return go();
    if (!this.ctx) return fail();
    later(fail, 1.6);
    void this.ctx.resume().then(go, () => {});
  }

  stopSpeaking() {
    this.sayTurn++;
    for (const t of this.sayTimers.splice(0)) clearTimeout(t);
    this.desk?.stopSpeech();
  }
  private sayTurn = 0;
  private sayTimers: ReturnType<typeof setTimeout>[] = [];
  /** Der Ausgang behauptet zu laufen, steht aber: bei der nächsten Berührung einen neuen anlegen */
  private stale = false;

  /** Neue Frage: zwei sanfte Töne, die Musik nimmt sich zurück. */
  question() {
    const d = this.d;
    if (!d) return;
    d.note('keys', 'A4', { gain: 0.42, room: 0.3, pan: -0.1 });
    d.note('keys', 'D5', { gain: 0.46, room: 0.3, pan: 0.1, at: d.now + 0.1 });
    d.play('air', { gain: 0.6, room: 0.2 });
  }

  /** Überlegungsphase: Die Figur bleibt stehen – ein ruhiger, offener Akkord. */
  hold() {
    const d = this.d;
    if (!d) return;
    (['D4', 'A4', 'E5'] as const).forEach((n, i) => d.note('keys', n, { at: d.now + i * 0.05, gain: 0.26 - i * 0.03, pan: (i - 1) * 0.3, room: 0.5 }));
  }

  /** Letzte drei Sekunden: leises Holz, das sanft ansteigt. */
  count(left: number) {
    const d = this.d;
    if (!d) return;
    d.note('marimba', left === 1 ? 'A4' : 'D4', { gain: 0.26 + (3 - left) * 0.05, room: 0.2 });
  }

  /** Loslaufen: Antritt mit Schwung; von selbst etwas leiser. */
  go(tapped: boolean) {
    const d = this.d;
    if (!d) return;
    d.play('whoosh', { gain: tapped ? 0.85 : 0.45, rate: tapped ? 1.18 : 0.95, room: 0.2 });
    if (tapped) d.play('jump1', { gain: 0.5, rate: 0.82, room: 0.12 });
    d.note('marimba', 'D5', { gain: 0.42, at: d.now + 0.02, room: 0.2 });
    d.note('marimba', 'A5', { gain: 0.42, at: d.now + 0.08, room: 0.25 });
  }

  /** Schlüssel eingesammelt */
  key() {
    const d = this.d;
    if (!d) return;
    (['A5', 'D6', 'A6'] as const).forEach((n, i) => d.note('bell', n, { at: d.now + i * 0.055, gain: 0.42, pan: -0.15 + i * 0.15, room: 0.4 }));
    d.play('coin1', { gain: 0.5, rate: 0.75, room: 0.2 });
  }

  /** Truhe springt auf: Holz, dann ein kleiner Glockenlauf */
  chest(open: boolean) {
    const d = this.d;
    if (!d) return;
    d.play('bump', { gain: 0.5, rate: open ? 1.25 : 0.9, room: 0.25 });
    if (!open) {
      d.play('dull', { gain: 0.45, at: d.now + 0.04, room: 0.15 });
      return;
    }
    const at = d.now + 0.12;
    d.duck(0.55, 0.8);
    (['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'] as const).forEach((n, i) => d.note(i % 2 ? 'bell' : 'marimba', n, { at: at + i * 0.07, gain: 0.5, pan: -0.35 + i * 0.14, room: 0.45 }));
    for (const n of ['D4', 'A4', 'F#4']) d.note('keys', n, { at: at + 0.42, gain: 0.4, room: 0.45 });
    d.play('shimmer', { at: at + 0.2, gain: 1, room: 0.5 });
  }

  /** Treffer am Wächter; ein Volltreffer kracht tiefer */
  strike(crit: boolean) {
    const d = this.d;
    if (!d) return;
    const at = d.now + 0.34;
    d.play('whoosh', { gain: 0.7, rate: 1.35, room: 0.25 });
    d.play('boom', { at, gain: crit ? 0.62 : 0.42, rate: crit ? 1.05 : 1.3, room: 0.25 });
    d.play('crash', { at, gain: crit ? 0.4 : 0.24, rate: 1.4, room: 0.3 });
  }

  /** Der Wächter schlägt zurück */
  hurt() {
    const d = this.d;
    if (!d) return;
    d.duck(0.4, 0.6);
    d.play('boom', { gain: 0.5, rate: 0.85, room: 0.3 });
    d.play('bump', { at: d.now + 0.05, gain: 0.9, room: 0.2 });
  }

  /** Sieg oder Ziel erreicht: kleine Fanfare */
  victory(big = false) {
    const d = this.d;
    if (!d) return;
    const at = Math.max(d.now + 0.1, this.cueEnd - 0.25);
    this.cueEnd = at + 1.1;
    d.duck(0.4, 1.2);
    const chord = (t: number, low: string[], bells: string[]) => {
      low.forEach((n, i) => d.note('keys', n, { at: t + i * 0.012, gain: 0.44, pan: (i - 1) * 0.3, room: 0.35 }));
      bells.forEach((n, i) => {
        d.note('bell', n, { at: t + i * 0.06, gain: 0.42, pan: -0.3 + i * 0.2, room: 0.55 });
        d.note('marimba', n, { at: t + i * 0.06, gain: 0.36, pan: -0.3 + i * 0.2, room: 0.3 });
      });
    };
    chord(at, ['G3', 'D4', 'B4'], ['D5', 'G5']);
    chord(at + 0.3, ['A3', 'E4', 'C#4'], ['E5', 'A5']);
    chord(at + 0.6, ['D4', 'A4', 'F#4'], ['F#5', 'A5', 'D6', 'F#6']);
    d.play('shimmer', { at: at + 0.65, gain: 0.9, room: 0.6 });
    if (big) d.play('boom', { at: at + 0.6, gain: 0.5, room: 0.2 });
  }

  /** Durch das Tor laufen */
  gate() {
    this.d?.play('whoosh', { gain: 0.8, room: 0.25 });
  }

  /** Richtig: heller Aufstieg, der mit der Serie höher klettert. */
  correct(streak = 1) {
    const d = this.d;
    if (!d) return;
    const at = this.slot(0.2);
    if (at === null) return;
    const i = clamp(streak - 1, 0, 6);
    const n = (k: number) => 69 + CLIMB[Math.min(CLIMB.length - 1, k)];
    d.duck(0.6, 0.35);
    d.note('marimba', n(i), { gain: 0.8, at, room: 0.22, pan: -0.12 });
    d.note('marimba', n(i + 2), { gain: 0.85, at: at + 0.075, room: 0.25, pan: 0.1 });
    d.note('bell', n(i + 2) + 12, { gain: 0.5, at: at + 0.08, room: 0.4 });
    d.play('shimmer', { gain: 0.45, at: at + 0.09, room: 0.3 });
  }

  /** Falsch: stumpfes Holz, zwei Töne abwärts – deutlich, aber nicht strafend. */
  wrong() {
    const d = this.d;
    if (!d) return;
    d.duck(0.45, 0.45, 0.7);
    d.play('dull', { room: 0.15 });
    d.note('marimba', 'F4', { gain: 0.5, at: d.now + 0.02, room: 0.12 });
    d.note('marimba', 'C4', { gain: 0.55, at: d.now + 0.16, room: 0.15 });
  }

  /** Rückspulen nach einem Fehler: Das Band läuft zurück */
  rewind() {
    this.d?.play('spool', { gain: 0.8, room: 0.12 });
  }

  /** Combo: kurzer Lauf nach oben, je Stufe reicher */
  combo(level: 1 | 2 | 3 | 4) {
    const d = this.d;
    if (!d) return;
    const at = this.slot(0.35 + level * 0.12, 0.2);
    if (at === null) return;
    const run = ['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'].slice(0, 2 + level);
    run.forEach((n, i) => {
      d.note('marimba', n, { gain: 0.55, at: at + i * 0.062, room: 0.25, pan: -0.3 + i * 0.15 });
      if (i === run.length - 1) d.note('bell', n, { gain: 0.6, at: at + i * 0.062, room: 0.5 });
    });
    if (level > 1) for (const n of ['D4', 'A4', 'F#4']) d.note('keys', n, { gain: 0.35, at: at + run.length * 0.062, room: 0.3 });
    d.play('shimmer', { gain: 0.35 + level * 0.15, at: at + 0.12, room: 0.4 });
  }

  /**
   * Große Serie (10, 20, 30 …): Luft schwillt an, im tiefsten Punkt der Zeitlupe fällt der Schlag, darüber ein Akkord –
   * bei 10 einer, bei 20 zwei, ab 30 eine kleine Fanfare. Aufruf im Moment der richtigen Antwort.
   */
  big(stage: 1 | 2 | 3) {
    const d = this.d;
    if (!d) return;
    const hit = d.now + SLOWMO.delay + SLOWMO.ease;
    this.cueEnd = hit + 0.7 + stage * 0.35;
    d.play('rise', { offset: Math.max(0, 0.62 - (hit - d.now)), gain: 0.9 + stage * 0.1, room: 0.2 });
    d.play('boom', { at: hit, gain: 0.5 + stage * 0.08, room: 0.12 });
    const chord = (t: number, low: string[], bells: string[], g: number) => {
      low.forEach((n, i) => d.note('keys', n, { at: t + i * 0.012, gain: 0.44 * g, pan: (i - 1) * 0.3, room: 0.35 }));
      bells.forEach((n, i) => {
        d.note('bell', n, { at: t + 0.02 + i * 0.07, gain: 0.45 * g, pan: -0.4 + i * 0.27, room: 0.6 });
        d.note('marimba', n, { at: t + 0.02 + i * 0.07, gain: 0.26 * g, pan: -0.4 + i * 0.27, room: 0.3 });
      });
    };
    if (stage === 1) chord(hit, ['D4', 'A4', 'F#4'], ['D5', 'F#5', 'A5', 'D6'], 0.95);
    else if (stage === 2) {
      chord(hit, ['G3', 'D4', 'B4'], ['G5', 'B5'], 0.9);
      chord(hit + 0.46, ['D4', 'A4', 'F#4'], ['A5', 'D6', 'F#6', 'A6'], 1);
    } else {
      chord(hit, ['G3', 'D4', 'B4'], ['D5', 'G5'], 0.85);
      chord(hit + 0.33, ['A3', 'E4', 'C#4'], ['E5', 'A5'], 0.92);
      chord(hit + 0.66, ['D4', 'A4', 'F#4'], ['A5', 'D6', 'F#6', 'A6'], 1.08);
      d.play('boom', { at: hit + 0.66, gain: 0.55, rate: 1.12, room: 0.12 });
    }
    d.play('shimmer', { at: hit + 0.1, gain: 0.6 + stage * 0.15, room: 0.6 });
    if (stage > 1) d.play('shimmer', { at: hit + 0.55, gain: 0.7, rate: 0.75, room: 0.6 });
  }

  /** Feuerwerk in der Ferne. @param side −1 links … 1 rechts */
  firework(side: number) {
    this.d?.play('firework', { pan: clamp(side, -1, 1) * 0.8, gain: 0.7 + Math.random() * 0.4, rate: 0.86 + Math.random() * 0.3, room: 0.7 });
  }

  /** Sprung in der Zeitlupe: Die Figur landet wieder. */
  touch() {
    this.land(0.8);
  }

  power(kind: PowerKind) {
    const d = this.d;
    if (!d) return;
    if (kind === 'double') this.doubled = true;
    d.duck(0.5, 0.6);
    this.cueEnd = Math.max(this.cueEnd, d.now + 0.5);
    d.play(kind, { room: 0.25, gain: kind === 'boost' ? 1.05 : 1 });
    // Aufheben: für jedes Power-up ein eigener kleiner Griff
    PICKUP[kind].forEach((n, i) => d.note(i === 2 ? 'bell' : 'marimba', n, { at: d.now + i * 0.05, gain: 0.3 + i * 0.04, pan: (i - 1) * 0.25, room: 0.3 }));
  }

  /** Ein Power-up läuft gleich ab: leises Holz, dreimal */
  powerLow(left: number) {
    const d = this.d;
    if (!d) return;
    d.note('marimba', left > 1 ? 'D5' : 'A4', { gain: 0.24, room: 0.12, pan: -0.3 });
  }

  /** Fokus-Modus: Luft holen, dann öffnet sich ein weiter, ruhiger Akkord. */
  focus() {
    const d = this.d;
    if (!d) return;
    d.duck(0.45, 1.1);
    this.cueEnd = Math.max(this.cueEnd, d.now + 1.2);
    d.play('whoosh', { gain: 0.6, rate: 0.8, room: 0.5 });
    (['D4', 'A4', 'E5'] as const).forEach((n, i) => d.note('keys', n, { at: d.now + 0.1 + i * 0.02, gain: 0.4, pan: (i - 1) * 0.35, room: 0.6 }));
    (['F#5', 'A5', 'E6'] as const).forEach((n, i) => d.note('bell', n, { at: d.now + 0.16 + i * 0.13, gain: 0.34, pan: 0.3 - i * 0.3, room: 0.7 }));
    d.play('shimmer', { at: d.now + 0.3, gain: 0.55, rate: 0.8, room: 0.6 });
  }

  /** Zweite Chance genutzt: zwei Töne, die sich auflösen */
  comeback() {
    const d = this.d;
    if (!d) return;
    const at = this.slot(0.4, 0.3);
    if (at === null) return;
    (['C#5', 'D5', 'A5'] as const).forEach((n, i) => {
      d.note('marimba', n, { at: at + i * 0.11, gain: 0.5, pan: -0.2 + i * 0.2, room: 0.3 });
      if (i) d.note('bell', n, { at: at + i * 0.11, gain: 0.4, room: 0.5 });
    });
  }

  /** Goldregen: eine Handvoll Münzen fällt über die ganze Breite. */
  goldRain() {
    const d = this.d;
    if (!d) return;
    const at = Math.max(d.now + 0.35, this.cueEnd);
    (['A6', 'F#6', 'D6', 'A5', 'F#6', 'D6', 'A5', 'F#5'] as const).forEach((n, i) => d.note('bell', n, { at: at + i * 0.075, gain: 0.3 - i * 0.012, pan: i % 2 ? 0.5 : -0.5, room: 0.55 }));
    d.play('shimmer', { at, gain: 0.9, room: 0.6 });
  }

  powerEnd(kind?: EffectKind) {
    if (kind === 'double') this.doubled = false;
    this.d?.play('powerdown', { room: 0.2 });
  }

  /** Schild fängt ein Hindernis ab: Glas splittert. */
  shield() {
    const d = this.d;
    if (!d) return;
    d.duck(0.5, 0.35);
    d.play('glass', { room: 0.35 });
  }

  /** Hammer trifft: Holz splittert bzw. Ton zerspringt. @param n das wievielte in Folge: ein Ton darüber klettert mit */
  smash(n: number) {
    const d = this.d;
    if (!d) return;
    d.duck(0.7, 0.2);
    d.play(this.world === 'tempel' ? 'jar0' : 'crate0', { room: 0.25, rate: 0.94 + Math.random() * 0.12, gain: 1 });
    d.note('marimba', 74 + LADDER[Math.min(LADDER.length - 1, n - 1)], { at: d.now + 0.05, gain: 0.5, room: 0.25 });
  }

  /** Knapp ausgewichen: ein Luftzug auf der Seite des Hindernisses. @param side −1 links … 1 rechts */
  near(side: number) {
    const d = this.d;
    if (!d) return;
    d.duck(0.75, 0.3);
    d.play('whoosh', { gain: 0.6, rate: 0.72, pan: side * 0.55, room: 0.3 });
  }

  /** Erfolg freigeschaltet */
  achievement() {
    const d = this.d;
    if (!d) return;
    const at = this.slot(1, 0, 2.4);
    if (at === null) return;
    d.duck(0.55, at - d.now + 0.8);
    (['D5', 'A5', 'D6', 'F#6'] as const).forEach((n, i) => d.note('bell', n, { at: at + i * 0.085, gain: 0.55, pan: -0.3 + i * 0.2, room: 0.5, bus: this.scene === 'off' ? 'ui' : 'fx' }));
    for (const n of ['D4', 'F#4', 'A4']) d.note('keys', n, { at: at + 0.26, gain: 0.4, room: 0.4 });
    d.play('shimmer', { at: at + 0.28, gain: 0.9, room: 0.5 });
  }

  /** Spielbeginn: Anlauf über eine Oktave, dann setzt die Musik ein. */
  begin() {
    this.paused = false;
    this.doubled = false;
    this.scene = 'run';
    this.cueEnd = 0;
    this.coinRow = 0;
    this.sync();
    const d = this.desk;
    if (!d || !this.settings.sound) return;
    const now = d.now + 0.02;
    d.cutMusic(0.5);
    (['D4', 'A4', 'D5', 'F#5', 'A5'] as const).forEach((n, i) => d.note('marimba', n, { at: now + i * STEP, gain: 0.6 + i * 0.05, pan: -0.3 + i * 0.15, room: 0.25 }));
    d.note('bell', 'D6', { at: now + 5 * STEP, gain: 0.5, room: 0.5 });
    d.play('whoosh', { at: now, gain: 0.7, room: 0.3 });
    this.startMusic(6 * STEP);
  }

  /** Spielende: Musik blendet aus, drei Akkorde führen ruhig nach Hause. */
  finish() {
    this.paused = false;
    this.doubled = false;
    this.scene = 'end';
    this.sync();
    this.stopMusic(0.7);
    const d = this.desk;
    if (!d || !this.settings.sound) return;
    const at = d.now + 0.5;
    const chords = [
      ['B3', 'D4', 'F#4', 'A4'],
      ['G3', 'B3', 'D4', 'A4'],
      ['D4', 'F#4', 'A4', 'E4'],
    ];
    chords.forEach((c, i) => c.forEach((n, j) => d.note('keys', n, { at: at + i * 0.46 + j * 0.016, gain: 0.42, pan: (j - 1.5) * 0.25, room: 0.4 })));
    (['F#5', 'E5', 'D5'] as const).forEach((n, i) => d.note('marimba', n, { at: at + i * 0.46, gain: 0.5, room: 0.35 }));
    d.note('bell', 'A5', { at: at + 1.06, gain: 0.32, room: 0.6 });
    this.cueEnd = at + 1.7;
    if (this.settings.music) {
      this.startMusic(4.2);
    }
  }

  /** Neuer Rekord auf der Ergebnisseite */
  record() {
    const d = this.d;
    if (!d) return;
    const at = this.slot(1.1, 0, 3);
    if (at === null) return;
    (['A5', 'D6', 'F#6', 'A6'] as const).forEach((n, i) => {
      d.note('bell', n, { at: at + i * 0.1, gain: 0.5, pan: -0.3 + i * 0.2, room: 0.5 });
      d.note('marimba', n, { at: at + i * 0.1, gain: 0.35, room: 0.3 });
    });
    d.play('shimmer', { at: at + 0.3, gain: 1, room: 0.5 });
  }

  /** Bedienelemente der Bühne (Figurenwahl, Pause) */
  tap() {
    this.d?.play('tap', { bus: 'ui' });
  }

  /** Hörprobe in den Einstellungen: ein Münzklang in der eingestellten Lautstärke. */
  preview() {
    if (!this.settings.sound) return;
    this.previewUntil = performance.now() + 900;
    this.open();
    this.sync();
    const play = () => {
      const d = this.desk;
      if (!d) return;
      // Ton war bisher aus: Die Probe erklingt, sobald sie berechnet ist
      if (!this.store.get('coin1')) {
        this.waiting = true;
        this.previewUntil = performance.now() + 2500;
        this.sync();
        return;
      }
      d.play('coin0', { bus: 'ui', rate: 2 ** (-7 / 12) });
      d.play('coin1', { bus: 'ui', at: d.now + 0.09 });
    };
    if (this.running) play();
    else void this.ctx?.resume().then(play, () => {});
  }
  private waiting = false;

  /** Der Eiswürfel-Timer ist abgelaufen: drei gläserne Töne, auch auf Seiten ohne Spielton. Nur mit eingeschaltetem Ton. */
  timeUp() {
    if (!this.settings.sound) return;
    this.previewUntil = performance.now() + 3200;
    this.open();
    this.sync();
    const play = () => {
      const d = this.desk;
      if (!d || !this.settings.sound) return;
      const at = d.now + 0.05;
      (['A5', 'D6', 'A6'] as const).forEach((n, i) => d.note('bell', n, { at: at + i * 0.34, gain: 0.5 - i * 0.06, pan: -0.2 + i * 0.2, room: 0.5, bus: 'ui' }));
    };
    if (this.running) play();
    else void this.ctx?.resume().then(play, () => {});
  }

  /** Lage für Tests und Fehlersuche */
  info() {
    return { state: this.ctx?.state ?? 'none', scene: this.scene, paused: this.paused, playing: this.playing, intensity: this.intensity, bar: this.barIndex, sounds: this.store.count, complete: this.store.complete, voices: this.desk?.active ?? 0, settings: { ...this.settings } };
  }

  dispose() {
    if (this.sleepTimer) clearTimeout(this.sleepTimer);
    this.stopSpeaking();
    this.carrier.stop();
    this.store.dispose();
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close();
  }
}

export function haptic(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* nicht unterstützt */
  }
}
