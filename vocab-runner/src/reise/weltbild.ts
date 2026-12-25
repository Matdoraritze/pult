// Zeichnet die Welt der Lernreise auf eine Leinwand: als Kugel zum Drehen oder als flache Karte.
// Gerechnet und gezeichnet wird nur, wenn sich etwas ändert – im Ruhezustand läuft nichts.
import { BORDERS, BY_SIZE, COUNTRIES, LAKES, ROUGH_BORDERS, countryAt, type Country, type Ring } from './laender';
import { CITIES, type City } from './orte';
import { along, angle, toVec, type Point } from './rechnen';

export type ViewMode = 'globus' | 'karte';

export interface Route {
  from: Point;
  to: Point;
  /** 0–1, null: noch nicht unterwegs (nur die Strecke zeigen) */
  at: number | null;
  /** Etappenziele 0–1: erreicht oder noch vor uns */
  stops?: { k: number; done: boolean }[];
}

export interface Tap {
  city: City | null;
  country: Country | null;
}

export interface Colors {
  sea: string;
  land: string;
  border: string;
  coast: string;
  chosen: string;
  text: string;
  halo: string;
  dot: string;
  way: string;
  ahead: string;
  edge: string;
}

interface Label {
  x: number;
  y: number;
  w: number;
  h: number;
}

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Längengrad auf −180…180 bringen */
export const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
/** Miller-Zylinderprojektion: wie eine Seekarte, nur an den Polen weniger gestreckt */
export const millerY = (lat: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD));
export const millerLat = (y: number) => (2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI) / RAD;
const TOP = millerY(84);
const BOTTOM = millerY(-60);

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const smooth = (a: number, b: number, k: number) => {
  const u = clamp((k - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

const DUST_MS = 1100;

/** Anteil der Landung, bei dem die Räder aufsetzen */
export const TOUCH = 0.76;

/** Ablauf der Landung, k: 0–1. Weg: zügig heran, dann lange ausrollen. Höhe: steigen, sinken, bei TOUCH am Boden. */
export function landing(k: number): { way: number; high: number } {
  const u = clamp(k, 0, 1);
  return { way: 1 - (1 - u ** 1.5) ** 3, high: smooth(0, 0.24, u) * (1 - smooth(0.4, TOUCH, u)) };
}
const FONT = "-apple-system, BlinkMacSystemFont, 'Inter Variable', 'Segoe UI', Roboto, system-ui, sans-serif";

export class WorldView {
  mode: ViewMode = 'globus';
  /** Blickmitte und Vergrößerung (1: die ganze Welt passt ins Bild) */
  lon = 10;
  lat = 30;
  zoom = 1;
  route: Route | null = null;
  chosen: string | null = null;
  marks: { city: Point & { name: string }; kind: 'from' | 'to' }[] = [];
  /** ruhig: keine Schwünge und Flüge, alles springt an seinen Platz */
  calm = false;
  colors!: Colors;
  onTap: (t: Tap) => void = () => {};
  /** Das Drehen ruckelt auf diesem Gerät (meldet sich höchstens einmal) */
  onSlow: (() => void) | null = null;
  private slow: number[] = [];
  /** Etappenziel, an dem gerade ein Ring aufgeht */
  private pulse: { k: number; t0: number } | null = null;

  private readonly g: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private spin = { x: 0, y: 0 };
  private flight: { t0: number; ms: number; from: [number, number, number]; to: [number, number, number]; arc: boolean; done?: () => void } | null = null;
  private travel: { t0: number; ms: number; from: number; to: number; done?: () => void } | null = null;
  /** Höhe des Flugzeugs über dem Boden 0–1 (nur beim Landen) */
  private high = 0;
  private arrival: { t0: number; ms: number; from: number; back: number; done?: () => void } | null = null;
  /** Staub der aufsetzenden Räder: Stelle auf der Route und Beginn */
  private dust: { k: number; t0: number } | null = null;
  private last = 0;
  private flat: { land: Path2D; lakes: Path2D; borders: Path2D } | null = null;
  private flatOf = new Map<string, Path2D>();
  private touches = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private track: { t: number; x: number; y: number }[] = [];
  private tapAt = { t: 0, x: 0, y: 0 };
  private readonly off: (() => void)[] = [];
  private readonly watch: ResizeObserver;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(canvas);
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, passive = true) => {
      canvas.addEventListener(type, fn, { passive });
      this.off.push(() => canvas.removeEventListener(type, fn));
    };
    on('pointerdown', (e) => this.down(e));
    on('pointermove', (e) => this.move(e));
    on('pointerup', (e) => this.up(e));
    on('pointercancel', (e) => this.up(e, true));
    on('wheel', (e) => this.wheel(e), false);
    on('keydown', (e) => this.key(e), false);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.watch.disconnect();
    for (const f of this.off) f();
  }

  // -------------------------------------------------------------- Maße und Umrechnung

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.w = r.width;
    this.h = r.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.draw();
  }

  /** Halbmesser der Kugel in Bildpunkten */
  private get radius() {
    return (Math.min(this.w, this.h) / 2 - 14) * this.zoom;
  }

  /** Bildpunkte je Bogenmaß auf der flachen Karte; bei Zoom 1 füllt sie die Höhe oder die Breite ganz */
  private get scale() {
    return Math.max(this.w / (2 * Math.PI), this.h / (TOP - BOTTOM)) * this.zoom;
  }

  get maxZoom() {
    return this.mode === 'globus' ? 14 : 18;
  }

  /** Bildpunkt eines Ortes; null: nicht im Bild (auf der Kugel: Rückseite) */
  project(p: Point): { x: number; y: number } | null {
    if (this.mode === 'karte') {
      const s = this.scale;
      return { x: this.w / 2 + wrap(p.lon - this.lon) * RAD * s, y: this.h / 2 - (millerY(clamp(p.lat, -85, 85)) - millerY(this.lat)) * s };
    }
    const m = this.matrix();
    const v = toVec(p);
    const z = m[6] * v[0] + m[7] * v[1] + m[8] * v[2];
    if (z <= 0.02) return null;
    const r = this.radius;
    return { x: this.w / 2 + (m[0] * v[0] + m[1] * v[1] + m[2] * v[2]) * r, y: this.h / 2 - (m[3] * v[0] + m[4] * v[1] + m[5] * v[2]) * r };
  }

  /** Ort unter einem Bildpunkt */
  locate(x: number, y: number): Point | null {
    if (this.mode === 'karte') {
      const s = this.scale;
      const lat = millerLat(millerY(this.lat) - (y - this.h / 2) / s);
      return Math.abs(lat) > 90 ? null : { lon: wrap(this.lon + (x - this.w / 2) / s / RAD), lat };
    }
    const r = this.radius;
    const px = (x - this.w / 2) / r;
    const py = -(y - this.h / 2) / r;
    const d = px * px + py * py;
    if (d > 1) return null;
    const pz = Math.sqrt(1 - d);
    const m = this.matrix();
    const vx = m[0] * px + m[3] * py + m[6] * pz;
    const vy = m[1] * px + m[4] * py + m[7] * pz;
    const vz = m[2] * px + m[5] * py + m[8] * pz;
    return { lat: Math.asin(clamp(vz, -1, 1)) / RAD, lon: Math.atan2(vy, vx) / RAD };
  }

  /** Drehung: Zeilen sind rechts, oben und zum Betrachter hin */
  private matrix(): number[] {
    const l = this.lon * RAD;
    const b = this.lat * RAD;
    const cl = Math.cos(l);
    const sl = Math.sin(l);
    const cb = Math.cos(b);
    const sb = Math.sin(b);
    return [-sl, cl, 0, -sb * cl, -sb * sl, cb, cb * cl, cb * sl, sb];
  }

  private look(lon: number, lat: number, zoom = this.zoom) {
    this.zoom = clamp(zoom, 1, this.maxZoom);
    this.lon = wrap(lon);
    if (this.mode === 'karte') {
      // Der Rand der Karte bleibt am Rand des Bildes
      const half = this.h / 2 / this.scale;
      const lo = BOTTOM + half;
      const hi = TOP - half;
      this.lat = millerLat(lo > hi ? (BOTTOM + TOP) / 2 : clamp(millerY(clamp(lat, -84, 84)), lo, hi));
    } else this.lat = clamp(lat, -88, 88);
  }

  // -------------------------------------------------------------- Bedienung

  setMode(mode: ViewMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.stop();
    this.look(this.lon, this.lat, this.zoom);
    this.draw();
  }

  private stop() {
    this.spin = { x: 0, y: 0 };
    this.flight = null;
  }

  private at(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent) {
    if (e.button > 0) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    const p = this.at(e);
    this.touches.set(e.pointerId, p);
    if (this.touches.size === 1) {
      this.moved = 0;
      this.track = [{ t: e.timeStamp, ...p }];
    } else this.moved = 99;
    this.stop();
  }

  private move(e: PointerEvent) {
    const before = this.touches.get(e.pointerId);
    if (!before) return;
    const p = this.at(e);
    if (this.touches.size === 1) {
      this.moved += Math.hypot(p.x - before.x, p.y - before.y);
      // kleine Wackler beim Tippen verschieben noch nichts
      if (this.moved > 6) this.pan(p.x - before.x, p.y - before.y);
      this.track.push({ t: e.timeStamp, ...p });
      if (this.track.length > 6) this.track.shift();
    } else if (this.touches.size === 2) {
      const other = [...this.touches].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(before.x - other.x, before.y - other.y) || 1;
      const d1 = Math.hypot(p.x - other.x, p.y - other.y) || 1;
      this.pan((p.x - before.x) / 2, (p.y - before.y) / 2);
      this.zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d1 / d0);
    }
    this.touches.set(e.pointerId, p);
    this.draw();
  }

  private up(e: PointerEvent, cancelled = false) {
    if (!this.touches.delete(e.pointerId) || this.touches.size) return;
    if (cancelled) return;
    if (this.moved <= 6) return this.tap(this.at(e), e.timeStamp);
    // Schwung: Tempo der letzten Zehntelsekunde
    const now = e.timeStamp;
    const first = this.track.find((s) => now - s.t < 110);
    const lastPoint = this.track[this.track.length - 1];
    if (!first || !lastPoint || this.calm || this.moved > 90000 || lastPoint.t - first.t < 8 || now - lastPoint.t > 70) return;
    const dt = lastPoint.t - first.t;
    this.spin = { x: clamp((lastPoint.x - first.x) / dt, -2.5, 2.5), y: clamp((lastPoint.y - first.y) / dt, -2.5, 2.5) };
    this.draw();
  }

  private pan(dx: number, dy: number) {
    if (this.mode === 'karte') {
      const s = this.scale;
      this.look(this.lon - dx / s / RAD, millerLat(millerY(this.lat) + dy / s));
      return;
    }
    const r = this.radius;
    this.look(this.lon - dx / r / RAD / Math.max(0.3, Math.cos(this.lat * RAD)), this.lat + dy / r / RAD);
  }

  /** Heranholen, wobei der Ort unter dem Finger dort bleibt */
  private zoomAt(x: number, y: number, factor: number) {
    const before = this.locate(x, y);
    this.look(this.lon, this.lat, this.zoom * factor);
    const after = before && this.locate(x, y);
    if (before && after) this.look(this.lon + wrap(before.lon - after.lon), this.lat + before.lat - after.lat);
  }

  zoomBy(factor: number) {
    const z = clamp(this.zoom * factor, 1, this.maxZoom);
    this.flyTo({ lon: this.lon, lat: this.lat }, z, 260);
  }

  private wheel(e: WheelEvent) {
    e.preventDefault();
    this.stop();
    const p = this.at(e);
    this.zoomAt(p.x, p.y, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)));
    this.draw();
  }

  private key(e: KeyboardEvent) {
    const step = 60;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => this.pan(step, 0),
      ArrowRight: () => this.pan(-step, 0),
      ArrowUp: () => this.pan(0, step),
      ArrowDown: () => this.pan(0, -step),
      '+': () => this.zoomBy(1.6),
      '=': () => this.zoomBy(1.6),
      '-': () => this.zoomBy(1 / 1.6),
      // Was in der Mitte liegt, ist gemeint
      Enter: () => this.pick(this.w / 2, this.h / 2, 60),
    };
    const run = moves[e.key];
    if (!run || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    this.stop();
    run();
    this.draw();
  }

  private tap(p: { x: number; y: number }, t: number) {
    const twice = t - this.tapAt.t < 320 && Math.hypot(p.x - this.tapAt.x, p.y - this.tapAt.y) < 30;
    this.tapAt = twice ? { t: 0, x: 0, y: 0 } : { t, ...p };
    if (twice) {
      const to = this.locate(p.x, p.y);
      if (to) this.flyTo(to, Math.min(this.maxZoom, this.zoom * 2.2), 320);
      return;
    }
    this.pick(p.x, p.y, 24);
  }

  private pick(x: number, y: number, near: number) {
    let city: City | null = null;
    let least = near;
    for (const c of CITIES) {
      const q = this.project(c);
      if (!q) continue;
      // Sichtbare Punkte sind leichter zu treffen als solche, die erst beim Heranholen erscheinen
      const d = Math.hypot(q.x - x, q.y - y) + (this.shows(c) ? 0 : near * 0.55);
      if (d < least) {
        least = d;
        city = c;
      }
    }
    const spot = this.locate(x, y);
    this.onTap({ city, country: spot ? countryAt(spot) : null });
  }

  /** Blick zu einem Ort schwenken */
  flyTo(p: Point, zoom = this.zoom, ms = 900, done?: () => void) {
    const from: [number, number, number] = [this.lon, this.lat, this.zoom];
    const to: [number, number, number] = [this.lon + wrap(p.lon - this.lon), p.lat, clamp(zoom, 1, this.maxZoom)];
    this.spin = { x: 0, y: 0 };
    if (this.calm || ms <= 0) {
      this.flight = null;
      this.look(...to);
      this.draw();
      done?.();
      return;
    }
    // Weite Wege: unterwegs etwas zurückweichen, sonst rast das Bild vorbei
    this.flight = { t0: 0, ms, from, to, arc: angle({ lon: from[0], lat: from[1] }, p) * Math.min(from[2], to[2]) > 1.2, done };
    this.draw();
  }

  /** Ganze Strecke ins Bild holen */
  showRoute(from: Point, to: Point, ms = 900) {
    const w = angle(from, to);
    const mid = along(from, to, 0.5);
    const span = Math.min(this.w, this.h) || 320;
    let zoom: number;
    if (this.mode === 'globus') {
      zoom = clamp(0.52 / Math.sin(Math.min(w / 2, Math.PI / 2)), 1, 9);
      // knapp über der ganzen Kugel sähe nur angeschnitten aus
      if (zoom < 1.3) zoom = 1;
    }
    else {
      const dx = Math.abs(wrap(to.lon - from.lon)) * RAD;
      const dy = Math.abs(millerY(to.lat) - millerY(from.lat));
      zoom = clamp(Math.min((this.w * 0.76) / Math.max(dx, 0.05), (this.h * 0.7) / Math.max(dy, 0.05)) / (this.scale / this.zoom), 1, 12);
    }
    // Im Atlas liegt der Bogen höher als seine Enden
    this.flyTo({ lon: mid.lon, lat: this.mode === 'globus' ? clamp(mid.lat, -65, 65) : (mid.lat + (from.lat + to.lat) / 2) / 2 }, span ? zoom : 1, ms);
  }

  /** Flugzeug weiterfliegen lassen */
  fly(from: number, to: number, ms: number, done?: () => void) {
    if (!this.route) return;
    if (this.calm || ms <= 0) {
      this.route.at = to;
      this.draw();
      done?.();
      return;
    }
    this.route.at = from;
    this.travel = { t0: 0, ms, from, to, done };
    this.draw();
  }

  /**
   * Am Ziel landen: Der Blick kommt heran, das Flugzeug sinkt, setzt auf und rollt aus. Wer dabei dreht oder heranholt,
   * hält nur den Blick an, gelandet wird trotzdem. Ergebnis: Dauer in Millisekunden.
   */
  land(from: number, done?: () => void): number {
    const r = this.route;
    if (!r) return 0;
    if (this.calm) {
      r.at = 1;
      this.draw();
      done?.();
      return 0;
    }
    const w = Math.max(0.01, angle(r.from, r.to));
    const rest = Math.max(0, 1 - from) * w;
    // Kurzer Rest: näher heran, damit vom Anflug etwas zu sehen ist, und notfalls ein Stück ausholen
    const unit = (this.mode === 'globus' ? this.radius : this.scale) / this.zoom;
    const zoom = clamp(150 / unit / Math.max(rest, 0.01), 3.4, 8);
    const ms = 3300 + Math.min(1000, rest * 900);
    this.travel = null;
    this.arrival = { t0: 0, ms, from, back: Math.max(0, Math.min(from, 1 - 0.07 / w)), done };
    this.dust = null;
    this.flyTo(r.to, zoom, ms * 0.62);
    this.draw();
    return ms;
  }

  /** Etappenziel feiern */
  celebrate(k: number) {
    if (this.calm) return;
    this.pulse = { k, t0: 0 };
    this.draw();
  }

  // -------------------------------------------------------------- Zeichnen

  /** Nächstes Bild bestellen (mehrere Wünsche ergeben ein Bild) */
  draw() {
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private frame(t: number) {
    this.raf = 0;
    const dt = Math.min(50, this.last ? t - this.last : 16);
    let busy = false;
    let done: (() => void)[] = [];
    if (this.flight) {
      const f = this.flight;
      f.t0 ||= t;
      const k = clamp((t - f.t0) / f.ms, 0, 1);
      const e = ease(k);
      const z = Math.exp(Math.log(f.from[2]) + (Math.log(f.to[2]) - Math.log(f.from[2])) * e);
      this.look(f.from[0] + (f.to[0] - f.from[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e, f.arc ? Math.max(1, z * (1 - 0.35 * Math.sin(Math.PI * e))) : z);
      if (k < 1) busy = true;
      else {
        this.flight = null;
        if (f.done) done.push(f.done);
      }
    }
    if (this.spin.x || this.spin.y) {
      this.pan(this.spin.x * dt, this.spin.y * dt);
      const drag = Math.exp(-dt / 320);
      this.spin.x *= drag;
      this.spin.y *= drag;
      if (Math.hypot(this.spin.x, this.spin.y) < 0.012) this.spin = { x: 0, y: 0 };
      else busy = true;
    }
    if (this.travel && this.route) {
      const f = this.travel;
      f.t0 ||= t;
      const k = clamp((t - f.t0) / f.ms, 0, 1);
      this.route.at = f.from + (f.to - f.from) * ease(k);
      if (k < 1) busy = true;
      else {
        this.travel = null;
        if (f.done) done.push(f.done);
      }
    }
    if (this.arrival && this.route) {
      const f = this.arrival;
      f.t0 ||= t;
      const k = clamp((t - f.t0) / f.ms, 0, 1);
      const { way, high } = landing(k);
      const start = f.from + (f.back - f.from) * smooth(0, 0.2, k);
      this.route.at = start + (1 - start) * way;
      this.high = high;
      if (k >= TOUCH) this.dust ??= { k: this.route.at, t0: t };
      if (k < 1) busy = true;
      else {
        this.arrival = null;
        this.high = 0;
        if (f.done) done.push(f.done);
      }
    }
    if (this.dust) {
      if (t - this.dust.t0 > DUST_MS) this.dust = null;
      else busy = true;
    }
    if (this.pulse) {
      this.pulse.t0 ||= t;
      if (t - this.pulse.t0 > 1400) this.pulse = null;
      else busy = true;
    }
    if (this.last && (busy || this.touches.size) && t - this.last < 400) this.rate(t - this.last);
    this.last = busy || this.touches.size ? t : 0;
    if (this.w) this.paint(t);
    for (const f of done) f();
    if (busy) this.draw();
  }

  /** Bilder je Sekunde beim Bewegen: im Mittel unter 22 heißt, die Kugel ist diesem Gerät zu viel */
  private rate(ms: number) {
    // nicht mitten in der Landung umschalten
    if (!this.onSlow || this.mode !== 'globus' || this.arrival) return;
    this.slow.push(ms);
    if (this.slow.length < 24) return;
    const mid = [...this.slow].sort((a, b) => a - b)[12];
    this.slow = [];
    if (mid < 45) return;
    this.onSlow();
    this.onSlow = null;
  }

  /** Ist der Ort in dieser Vergrößerung beschriftet (falls Platz ist)? */
  private shows(c: City) {
    const z = this.mode === 'globus' ? this.zoom : this.zoom * 1.1;
    return c.rank === 1 || (c.rank === 2 && z > 1.7) || (c.rank === 3 && z > 2.8) || z > 4.2;
  }

  private paint(t: number) {
    const { g, w, h, colors: c } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (this.mode === 'globus') this.paintGlobe();
    else this.paintMap();
    if (this.route) this.paintRoute(t);
    this.paintNames();
    this.paintPlane(t);
    if (this.mode === 'globus' && this.zoom < 6) {
      // Rundung der Kugel: nur ein schmaler Schatten am Rand
      const r = this.radius;
      const shade = g.createRadialGradient(w / 2, h / 2, r * 0.82, w / 2, h / 2, r);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, c.edge);
      g.fillStyle = shade;
      g.beginPath();
      g.arc(w / 2, h / 2, r, 0, 7);
      g.fill();
    }
  }

  private paintGlobe() {
    const { g, w, h, colors: c } = this;
    const m = this.matrix();
    const r = this.radius;
    const cx = w / 2;
    const cy = h / 2;
    g.beginPath();
    g.arc(cx, cy, r, 0, 7);
    g.fillStyle = c.sea;
    g.fill();
    // Was der Bildausschnitt überhaupt zeigt: Winkel von der Mitte bis zur Ecke
    const reach = Math.asin(clamp(Math.hypot(w, h) / 2 / r, 0, 1));
    const seen = (ring: Ring) => {
      const z = m[6] * ring.mid[0] + m[7] * ring.mid[1] + m[8] * ring.mid[2];
      return Math.acos(clamp(z, -1, 1)) < reach + ring.reach;
    };
    // Zu kleine Schritte überspringen: spart beim Drehen gut die Hälfte der Punkte
    const least = 0.7;
    const trace = (ring: Ring, closed: boolean) => {
      const v = ring.vec;
      let px = 1e9;
      let py = 1e9;
      let open = false;
      for (let k = 0; k < v.length; k += 3) {
        const x = m[0] * v[k] + m[1] * v[k + 1] + m[2] * v[k + 2];
        const y = m[3] * v[k] + m[4] * v[k + 1] + m[5] * v[k + 2];
        const z = m[6] * v[k] + m[7] * v[k + 1] + m[8] * v[k + 2];
        let sx = x;
        let sy = y;
        if (z < 0) {
          if (!closed) {
            open = false;
            continue;
          }
          // Hinter dem Horizont: am Rand der Kugel entlang
          const l = Math.hypot(x, y) || 1;
          sx = x / l;
          sy = y / l;
        }
        sx = cx + sx * r;
        sy = cy - sy * r;
        if (!open) {
          g.moveTo(sx, sy);
          open = true;
        } else if (Math.abs(sx - px) + Math.abs(sy - py) < least && k < v.length - 3) continue;
        else g.lineTo(sx, sy);
        px = sx;
        py = sy;
      }
      if (closed) g.closePath();
    };
    const front = (ring: Ring) => {
      for (let k = 0; k < ring.vec.length; k += 9) if (m[6] * ring.vec[k] + m[7] * ring.vec[k + 1] + m[8] * ring.vec[k + 2] > 0) return true;
      return false;
    };
    const fill = (rings: readonly Ring[], color: string) => {
      g.beginPath();
      for (const ring of rings) if (seen(ring) && front(ring)) trace(ring, true);
      g.fillStyle = color;
      g.fill();
    };
    g.beginPath();
    const rough = r * RAD * 0.32 < 1.3;
    for (const land of COUNTRIES) for (const ring of rough ? land.rough : land.rings) if (seen(ring) && front(ring)) trace(ring, true);
    g.fillStyle = c.land;
    g.fill();
    const chosen = this.chosen && COUNTRIES.find((x) => x.id === this.chosen);
    if (chosen) fill(chosen.rings, c.chosen);
    fill(LAKES, c.sea);
    g.beginPath();
    for (const line of rough ? ROUGH_BORDERS : BORDERS) if (seen(line)) trace(line, false);
    g.strokeStyle = c.border;
    g.lineWidth = clamp(0.5 + this.zoom * 0.08, 0.5, 1.1);
    g.stroke();
  }

  private paintMap() {
    const { g, w, h, colors: c } = this;
    // Pfade nur einmal bauen; Verschieben und Heranholen erledigt danach die Leinwand
    if (!this.flat) {
      const make = (rings: readonly Ring[], closed: boolean) => {
        const p = new Path2D();
        for (const { pts } of rings) {
          let open = false;
          for (let i = 0; i < pts.length; i += 2) {
            // künstlicher Schnitt an der Datumsgrenze und am Südpol: keine Linie
            const edge = !closed && (Math.abs(pts[i]) >= 179.99 || pts[i + 1] <= -89.9);
            const x = pts[i] * RAD;
            const y = -millerY(clamp(pts[i + 1], -85, 85));
            if (open) p.lineTo(x, y);
            else p.moveTo(x, y);
            open = !edge;
          }
          if (closed) p.closePath();
        }
        return p;
      };
      this.flat = { land: make(COUNTRIES.flatMap((x) => x.rings), true), lakes: make(LAKES, true), borders: make(BORDERS, false) };
      for (const x of COUNTRIES) this.flatOf.set(x.id, make(x.rings, true));
    }
    g.fillStyle = c.sea;
    g.fillRect(0, 0, w, h);
    const s = this.scale;
    const y0 = h / 2 + millerY(this.lat) * s;
    const chosen = this.chosen ? this.flatOf.get(this.chosen) : undefined;
    for (const turn of [-1, 0, 1]) {
      const x0 = w / 2 - (this.lon - turn * 360) * RAD * s;
      if (x0 + Math.PI * s < 0 || x0 - Math.PI * s > w) continue;
      g.save();
      g.translate(x0, y0);
      g.scale(s, s);
      g.fillStyle = c.land;
      g.fill(this.flat.land);
      if (chosen) {
        g.fillStyle = c.chosen;
        g.fill(chosen);
      }
      g.fillStyle = c.sea;
      g.fill(this.flat.lakes);
      g.strokeStyle = c.border;
      g.lineWidth = clamp(0.5 + this.zoom * 0.08, 0.5, 1.1) / s;
      g.stroke(this.flat.borders);
      g.restore();
    }
  }

  /** Teilstück der Route; Sprünge am Kartenrand und die Rückseite der Kugel bleiben frei */
  private traceRoute(a: number, b: number) {
    const { g, route } = this;
    g.beginPath();
    if (!route || b <= a) return;
    const steps = Math.max(2, Math.ceil((b - a) * 120));
    let before: { x: number; y: number } | null = null;
    for (let i = 0; i <= steps; i++) {
      const p = this.project(along(route.from, route.to, a + ((b - a) * i) / steps));
      if (p && before && Math.abs(p.x - before.x) < this.w * 0.6) g.lineTo(p.x, p.y);
      else if (p) g.moveTo(p.x, p.y);
      before = p;
    }
  }

  private paintRoute(t: number) {
    const { g, colors: c } = this;
    const route = this.route!;
    const at = route.at ?? 0;
    g.strokeStyle = c.ahead;
    g.lineWidth = 2.5;
    g.setLineDash(route.at === null ? [] : [1, 7]);
    this.traceRoute(at, 1);
    if (route.at === null) g.strokeStyle = c.way;
    g.stroke();
    g.setLineDash([]);
    if (route.at !== null) {
      g.strokeStyle = c.way;
      g.lineWidth = 3.5;
      this.traceRoute(0, at);
      g.stroke();
    }
    for (const s of route.stops ?? []) {
      const p = this.project(along(route.from, route.to, s.k));
      if (!p) continue;
      g.beginPath();
      g.arc(p.x, p.y, s.done ? 4 : 3, 0, 7);
      g.fillStyle = s.done ? c.way : c.halo;
      g.fill();
      g.strokeStyle = s.done ? c.halo : c.ahead;
      g.lineWidth = 1.5;
      g.stroke();
    }
    if (this.pulse) {
      const k = clamp((t - (this.pulse.t0 || t)) / 1400, 0, 1);
      const p = this.project(along(route.from, route.to, this.pulse.k));
      if (p)
        for (const late of [0, 0.22]) {
          const e = clamp((k - late) / (1 - late), 0, 1);
          if (!e) continue;
          g.beginPath();
          g.arc(p.x, p.y, 6 + 34 * (1 - (1 - e) ** 3), 0, 7);
          g.globalAlpha = (1 - e) * 0.9;
          g.strokeStyle = c.way;
          g.lineWidth = 3 * (1 - e) + 0.5;
          g.stroke();
          g.globalAlpha = 1;
        }
    }
  }

  /** Flugzeug an seiner Stelle der Route, über Punkten und Namen */
  private paintPlane(t: number) {
    const route = this.route;
    if (!route || route.at === null) return;
    const at = route.at;
    const here = this.project(along(route.from, route.to, at));
    const next = this.project(along(route.from, route.to, Math.min(1, at + 0.004)));
    const prev = this.project(along(route.from, route.to, Math.max(0, at - 0.004)));
    if (!here) return;
    const a = next && prev ? Math.atan2(next.y - prev.y, next.x - prev.x) : 0;
    if (this.dust) this.puffs(this.project(along(route.from, route.to, this.dust.k)), a, clamp((t - this.dust.t0) / DUST_MS, 0, 1));
    this.plane(here.x, here.y, a);
  }

  /** Staub hinter den Rädern: weicht zu beiden Seiten aus und verfliegt */
  private puffs(p: { x: number; y: number } | null, a: number, k: number) {
    if (!p) return;
    const { g, colors: c } = this;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(a);
    g.fillStyle = c.text;
    const out = 1 - (1 - k) ** 3;
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const far = 0.55 + 0.15 * ((i * 5) % 4);
      g.globalAlpha = 0.3 * (1 - k) ** 1.4;
      g.beginPath();
      g.arc(-6 - (4 + i * 3.2) * out, side * (4 + 13 * far * out), 1.6 + (3 + (i % 3)) * out, 0, 7);
      g.fill();
    }
    g.restore();
  }

  /** Flugzeug von oben, Nase in Richtung a */
  private plane(x: number, y: number, a: number) {
    const { g, colors: c, high } = this;
    // Im Anflug: Je höher, desto größer und desto weiter weg liegt der Schatten
    for (const shadow of high > 0.01 ? [true, false] : [false]) {
      const size = shadow ? 1.18 : 1.18 + 0.62 * high;
      g.save();
      g.translate(x + (shadow ? 9 * high : 0), y + (shadow ? 20 * high : 0));
      g.rotate(a);
      g.scale(size, size);
      this.outline();
      if (shadow) {
        g.fillStyle = `rgba(0,0,0,${0.3 - 0.14 * high})`;
      } else {
        g.strokeStyle = c.halo;
        g.lineWidth = 3.4;
        g.stroke();
        g.fillStyle = c.way;
      }
      g.fill();
      g.restore();
    }
  }

  private outline() {
    const { g } = this;
    g.beginPath();
    g.moveTo(13, 0);
    g.quadraticCurveTo(11.5, -2, 8, -2);
    g.lineTo(3, -2);
    g.lineTo(-3.5, -11.5);
    g.lineTo(-6.3, -11.5);
    g.lineTo(-2.8, -2);
    g.lineTo(-8.2, -1.7);
    g.lineTo(-10.7, -5);
    g.lineTo(-12.6, -5);
    g.lineTo(-11.2, 0);
    g.lineTo(-12.6, 5);
    g.lineTo(-10.7, 5);
    g.lineTo(-8.2, 1.7);
    g.lineTo(-2.8, 2);
    g.lineTo(-6.3, 11.5);
    g.lineTo(-3.5, 11.5);
    g.lineTo(3, 2);
    g.lineTo(8, 2);
    g.quadraticCurveTo(11.5, 2, 13, 0);
    g.closePath();
  }

  private readonly widths = new Map<string, number>();
  private width(text: string) {
    const key = `${this.g.font}|${text}`;
    let w = this.widths.get(key);
    if (w === undefined) this.widths.set(key, (w = this.g.measureText(text).width));
    return w;
  }

  /** Städte und Ländernamen: Wichtiges zuerst, und nur, wo noch Platz ist */
  private paintNames() {
    const { g, w, h, colors: c } = this;
    const taken: Label[] = [];
    const free = (l: Label) => l.x > 2 && l.y > 2 && l.x + l.w < w - 2 && l.y + l.h < h - 2 && taken.every((o) => l.x + l.w < o.x || l.x > o.x + o.w || l.y + l.h < o.y || l.y > o.y + o.h);
    const write = (text: string, x: number, y: number) => {
      g.strokeStyle = c.halo;
      g.lineWidth = 3;
      g.strokeText(text, x, y);
      g.fillText(text, x, y);
    };
    g.textBaseline = 'middle';
    if (this.route?.at != null) {
      const p = this.project(along(this.route.from, this.route.to, this.route.at));
      if (p) taken.push({ x: p.x - 14, y: p.y - 14, w: 28, h: 28 });
    }
    // Namen sollen nicht auf der Strecke stehen
    if (this.route)
      for (let i = 1; i < 24; i++) {
        const p = this.project(along(this.route.from, this.route.to, i / 24));
        if (p) taken.push({ x: p.x - 3, y: p.y - 3, w: 6, h: 6 });
      }
    // Start und Ziel stehen immer da
    const marked = new Set<string>();
    g.font = `600 14px ${FONT}`;
    for (const { city, kind } of this.marks) {
      const p = this.project(city);
      marked.add(city.name);
      if (!p || p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) continue;
      g.beginPath();
      g.arc(p.x, p.y, 7, 0, 7);
      g.fillStyle = c.halo;
      g.fill();
      g.beginPath();
      g.arc(p.x, p.y, kind === 'to' ? 5.2 : 4.6, 0, 7);
      g.fillStyle = c.way;
      g.fill();
      if (kind === 'from') {
        g.beginPath();
        g.arc(p.x, p.y, 2, 0, 7);
        g.fillStyle = c.halo;
        g.fill();
      }
      const tw = this.width(city.name);
      // Steht das Flugzeug schon hier, rückt der Name zur Seite
      const beside = kind === 'to' && (this.route?.at ?? 0) > 0.985 ? 22 : 11;
      const spots = [
        [p.x + beside, p.y],
        [p.x - beside - tw, p.y],
        [p.x - tw / 2, p.y - 18],
        [p.x - tw / 2, p.y + 18],
      ];
      const spot = spots.find(([x, y]) => free({ x: x - 3, y: y - 10, w: tw + 6, h: 20 })) ?? spots[0];
      g.fillStyle = c.text;
      write(city.name, spot[0], spot[1]);
      taken.push({ x: p.x - 9, y: p.y - 9, w: 18, h: 18 }, { x: spot[0] - 3, y: spot[1] - 10, w: tw + 6, h: 20 });
    }
    const list: { c: City; x: number; y: number; d: number }[] = [];
    const half = Math.min(w, h) / 2;
    for (const city of CITIES) {
      if (marked.has(city.name) || !this.shows(city)) continue;
      const p = this.project(city);
      if (!p || p.x < 0 || p.x > w || p.y < 0 || p.y > h) continue;
      const d = Math.hypot(p.x - w / 2, p.y - h / 2);
      // Am Kugelrand liegen Namen quer zur Rundung und stören
      if (this.mode === 'globus' && d > this.radius * 0.9) continue;
      list.push({ c: city, x: p.x, y: p.y, d: d / half });
    }
    list.sort((a, b) => a.c.rank - b.c.rank || a.d - b.d);
    g.font = `500 12.5px ${FONT}`;
    const gap = 7;
    for (const { c: city, x, y } of list) {
      const tw = this.width(city.name);
      const right = { x: x + 5 - gap / 2, y: y - 8 - gap / 2, w: tw + 4 + gap, h: 16 + gap };
      const left = { ...right, x: x - 5 - tw - 4 - gap / 2 };
      const l = free(right) ? right : free(left) ? left : null;
      const dot = { x: x - 4, y: y - 4, w: 8, h: 8 };
      if (!l || !free(dot)) continue;
      g.beginPath();
      g.arc(x, y, city.capital ? 2.9 : 2.3, 0, 7);
      g.fillStyle = c.dot;
      g.fill();
      g.strokeStyle = c.halo;
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = c.text;
      write(city.name, l === right ? x + 7 : x - 7 - tw, y);
      taken.push(l, dot);
    }
    // Ländernamen erst beim Heranholen und nur, wenn das Land größer ist als sein Name
    const px = (this.mode === 'globus' ? this.radius : this.scale) * RAD;
    g.font = `600 11px ${FONT}`;
    g.fillStyle = c.dot;
    g.globalAlpha = 0.75;
    for (const land of BY_SIZE) {
      if (land.size * px < 60) break;
      const p = this.project(land.label);
      if (!p || (this.mode === 'globus' && Math.hypot(p.x - w / 2, p.y - h / 2) > this.radius * 0.85)) continue;
      const text = land.name;
      const tw = this.width(text);
      if (tw > land.size * px * 0.9) continue;
      const l = { x: p.x - tw / 2 - 5, y: p.y - 9, w: tw + 10, h: 18 };
      if (!free(l)) continue;
      write(text, p.x - tw / 2, p.y);
      taken.push(l);
    }
    g.globalAlpha = 1;
  }
}
