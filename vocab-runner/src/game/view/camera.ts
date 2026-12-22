// Kamera hinter der Figur. Der Bildausschnitt passt sich dem Seitenverhältnis an: Im Hochformat rückt sie
// weiter zurück und öffnet das Sichtfeld, damit alle drei Spuren auf Höhe der Figur sichtbar bleiben.
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../util';

/** Freier Teil des Bildes im Menü, als Anteil von Breite und Höhe (y nach unten). */
export interface StageSlot {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Platz, den die Figur im Menü braucht (Meter, mit etwas Luft), und die Höhe ihrer Mitte. */
const FIGURE = { h: 2.05, w: 1.5, mid: 0.93 };
/** Höchstens so groß (Anteil der Bildhöhe) steht sie im Menü. */
const MAX_SHARE = 0.72;
/** So weit neben die Gleismitte darf die Kamera im Menü – daneben stehen Laternen, Bäume und Bahnsteige. */
const MENU_SIDE = 3.3;

export class CameraRig {
  readonly cam = new PerspectiveCamera(60, 1, 0.2, 1500);
  fovBase = 60;
  private back = 8;
  private height = 4.6;
  private ahead = 8;
  private lookY = 1.25;
  private x = 0;
  private y = 0;
  private shakeAmp = 0;
  private shakeT = 0;
  private kick = 0;
  /** 1 = Startbildschirm-Ansicht (von vorn), 0 = Spielansicht. */
  attract = 1;
  attractTarget = 1;
  /** 1 = Figurenauswahl: Die Kamera schwenkt weiter um die Figur, damit man sie von mehreren Seiten sieht. */
  showcase = 0;
  showcaseTarget = 0;
  /** Dort steht die Figur im Menü (freier Platz neben oder über den Bedienelementen). */
  private slot: StageSlot = { x0: 0, y0: 0.08, x1: 1, y1: 0.58 };
  /** Geglättete Bildmitte der Figur und Abstand der Kamera im Menü (dist 0 = noch nicht gesetzt). */
  private menu = { cx: 0.5, cy: 0.33, dist: 0 };
  /** 1 = Blick auf die Tore: leicht herangezoomt, damit die Antworten größer werden. */
  focus = 0;
  focusTarget = 0;
  /** So viele Grad Öffnungswinkel weniger bei vollem Fokus (Hochformat mehr als Querformat). */
  private focusZoom = 8;
  private orbit = 0;
  /** Höhe der Figur, der die Kamera im Menü folgt – ein Sprung bleibt so ganz im Bild. */
  private menuY = 0;
  private look = new Vector3();

  /** Blick an das Seitenverhältnis und die Bildhöhe (CSS-Pixel) anpassen. */
  setView(aspect: number, heightPx: number) {
    // 0 = schmales Hochformat, 1 = Querformat. Hochformat: steiler von oben, damit die Figur unten im Bild
    // läuft, oben viel Strecke zu sehen ist und alle drei Spuren auf Höhe der Figur hineinpassen.
    const t = clamp((aspect - 0.5) / (1.45 - 0.5), 0, 1);
    // 1 = Handy im Querformat: wenig Höhe, aber viel Breite. Längere Brennweite aus größerem Abstand – die Figur
    // bleibt gleich groß, alles in der Ferne (Hindernisse, Antworttafeln) wird deutlich größer.
    const tele = t * clamp((640 - heightPx) / 240, 0, 1);
    this.fovBase = lerp(lerp(64, 54, t), 41, tele);
    this.back = lerp(lerp(9.0, 7.0, t), 9.6, tele);
    this.height = lerp(lerp(6.0, 4.3, t), 5.0, tele);
    this.ahead = lerp(lerp(12, 9, t), 12, tele);
    this.lookY = lerp(lerp(1.4, 1.3, t), 0.1, tele);
    this.focusZoom = lerp(lerp(8, 4, t), 7, tele);
    // sehr schmale Bildschirme: etwas zurück, damit die äußeren Spuren drin bleiben
    const tanH = Math.tan((this.fovBase * Math.PI) / 360) * aspect;
    const need = 2.95 / tanH;
    const depth = Math.hypot(this.back, this.height) * 0.93;
    if (need > depth) {
      const k = need / depth;
      this.back *= k;
      this.height *= Math.sqrt(k);
    }
    this.cam.aspect = aspect;
    this.cam.fov = this.fovBase;
    this.cam.updateProjectionMatrix();
  }

  /** Freien Platz im Menü festlegen: Die Figur wird so gezeigt, dass sie ganz hineinpasst. */
  setSlot(slot: StageSlot) {
    this.slot = slot;
  }

  /** Abstand Kamera → Figur entlang der Strecke. */
  get followDistance() {
    return this.back;
  }

  shake(amp: number) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  fovKick(k: number) {
    this.kick = Math.max(this.kick, k);
  }

  update(dt: number, px: number, py: number, s: number, speedFrac: number, crashed: boolean) {
    this.attract = damp(this.attract, this.attractTarget, this.attractTarget > this.attract ? 3 : 2.2, dt);
    this.showcase = damp(this.showcase, this.showcaseTarget, 3.2, dt);
    // bei schnellen (doppelten) Spurwechseln zügiger mitgehen: Die Figur bleibt auch im schmalen Hochformat ganz im Bild
    this.x = damp(this.x, px * 0.72, 7 + 14 * smoothstep(0.9, 2, Math.abs(px - this.x)), dt);
    this.y = damp(this.y, py * 0.32, 5, dt);
    // im Menü zügig mitgehen, damit der Kopf beim Sprung nicht oben aus dem Bild läuft
    this.menuY = damp(this.menuY, py, 18, dt);
    this.focus = damp(this.focus, this.focusTarget, 5, dt);
    this.shakeT += dt;
    this.shakeAmp *= Math.exp(-dt * 7);
    this.kick *= Math.exp(-dt * 4);
    this.orbit += dt * 0.12;

    const sh = this.shakeAmp;
    const n1 = Math.sin(this.shakeT * 53.1) * 0.6 + Math.sin(this.shakeT * 31.7) * 0.4;
    const n2 = Math.sin(this.shakeT * 47.3 + 1.3) * 0.6 + Math.sin(this.shakeT * 23.9) * 0.4;

    // Spielansicht
    const back = this.back + (crashed ? 1.2 : 0);
    const gx = this.x + n1 * sh;
    const gy = this.height + this.y + n2 * sh * 0.7;
    const gz = -s + back;
    const lx = this.x * 0.85;
    const ly = this.lookY + this.y * 0.6;
    const lz = -s - this.ahead;

    // das Tempo öffnet den Blick etwas, beim Lesen der Tore nur halb so viel
    const a = smoothstep(0, 1, this.attract);
    const fov = this.fovBase + speedFrac * 5 * (1 - this.focus * 0.5) - this.focus * this.focusZoom + this.kick * 4 - a * 14;
    this.cam.fov = fov;

    // Menü: schräg von vorn auf die Figur, langsam schwenkend. Sie steht mitten im freien Platz (setSlot) und so groß,
    // dass sie ganz hineinpasst; die Kamera bleibt dabei über den Gleisen.
    if (a > 0.001) {
      const { x0, y0, x1, y1 } = this.slot;
      const tan = Math.tan(((this.fovBase - 14) * Math.PI) / 360);
      const share = Math.min(y1 - y0, MAX_SHARE);
      const dist = clamp(Math.max(FIGURE.h / (2 * tan * share), FIGURE.w / (2 * tan * this.cam.aspect * (x1 - x0))), 3, 9);
      const m = this.menu;
      const first = m.dist === 0;
      m.cx = first ? (x0 + x1) / 2 : damp(m.cx, (x0 + x1) / 2, 4, dt);
      m.cy = first ? (y0 + y1) / 2 : damp(m.cy, (y0 + y1) / 2, 4, dt);
      m.dist = first ? dist : damp(m.dist, dist, 4, dt);
      const sc = smoothstep(0, 1, this.showcase);
      const want = lerp(0.55 + Math.sin(this.orbit) * 0.25, 0.32 + Math.sin(this.orbit * 1.7) * 0.42, sc);
      const ax = clamp(px + Math.sin(want) * m.dist, -MENU_SIDE, MENU_SIDE);
      const ay = 1.4 + this.menuY * 0.5;
      const az = -s - Math.sqrt(Math.max(1, m.dist * m.dist - (ax - px) * (ax - px)));
      this.cam.position.set(lerp(gx, ax, a), lerp(gy, ay, a), lerp(gz, az, a));
      this.look.set(lerp(lx, px, a), lerp(ly, FIGURE.mid + this.menuY, a), lerp(lz, -s, a));
      // Bildmitte auf den freien Platz verschieben. Die Maße sind Breite = Seitenverhältnis, Höhe = 1:
      // setViewOffset leitet daraus das Seitenverhältnis der Kamera ab, so bleibt es unverändert.
      const w = this.cam.aspect;
      this.cam.setViewOffset(w, 1, (0.5 - m.cx) * a * w, (0.5 - m.cy) * a, w, 1);
    } else {
      this.cam.position.set(gx, gy, gz);
      this.look.set(lx, ly, lz);
      if (this.cam.view?.enabled) this.cam.clearViewOffset();
      else this.cam.updateProjectionMatrix();
    }
    this.cam.lookAt(this.look);
  }
}
