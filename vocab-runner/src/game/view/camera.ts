// Kamera hinter der Figur. Der Bildausschnitt passt sich dem Seitenverhältnis an: Im Hochformat rückt sie
// weiter zurück und öffnet das Sichtfeld, damit alle drei Spuren auf Höhe der Figur sichtbar bleiben.
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp, smoothstep } from '../util';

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
  /** 1 = Figurenauswahl: näher an der Figur, sie steht im oberen Bildteil (unten liegt die Auswahl). */
  showcase = 0;
  showcaseTarget = 0;
  private orbit = 0;
  /** Höhe der Figur, der die Kamera im Menü folgt – ein Sprung bleibt so ganz im Bild. */
  private menuY = 0;
  private tmp = new Vector3();
  private look = new Vector3();

  setAspect(aspect: number) {
    // 0 = schmales Hochformat, 1 = Querformat. Hochformat: steiler von oben, damit die Figur unten im Bild
    // läuft, oben viel Strecke zu sehen ist und alle drei Spuren auf Höhe der Figur hineinpassen.
    const t = clamp((aspect - 0.5) / (1.45 - 0.5), 0, 1);
    this.fovBase = lerp(64, 54, t);
    this.back = lerp(9.0, 7.0, t);
    this.height = lerp(6.0, 4.3, t);
    this.ahead = lerp(12, 9, t);
    this.lookY = lerp(1.4, 1.3, t);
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
    this.x = damp(this.x, px * 0.72, 7, dt);
    this.y = damp(this.y, py * 0.32, 5, dt);
    this.menuY = damp(this.menuY, py, 9, dt);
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

    // Startbildschirm: schräg von vorn auf die Figur, langsam schwenkend
    const a = smoothstep(0, 1, this.attract);
    if (a > 0.001) {
      const sc = smoothstep(0, 1, this.showcase);
      const ang = lerp(0.55 + Math.sin(this.orbit) * 0.25, 0.32 + Math.sin(this.orbit * 1.7) * 0.42, sc);
      // Figurenauswahl: etwas weiter weg und tiefer schauen – die ganze Figur steht über dem Auswahlfeld
      const dist = lerp(4.6, 5.5, sc);
      const ax = px + Math.sin(ang) * dist;
      const ay = lerp(1.55, 1.3, sc) + this.menuY * lerp(0.25, 0.5, sc);
      const az = -s - Math.cos(ang) * dist;
      const lookAt = lerp(1.05, -0.1, sc) + this.menuY * lerp(0.4, 0.85, sc);
      this.cam.position.set(lerp(gx, ax, a), lerp(gy, ay, a), lerp(gz, az, a));
      this.look.set(lerp(lx, px, a), lerp(ly, lookAt, a), lerp(lz, -s - 0.4, a));
    } else {
      this.cam.position.set(gx, gy, gz);
      this.look.set(lx, ly, lz);
    }
    this.cam.lookAt(this.look);
    const fov = this.fovBase + speedFrac * 5 + this.kick * 4 - a * 14;
    if (Math.abs(fov - this.cam.fov) > 0.01) {
      this.cam.fov = fov;
      this.cam.updateProjectionMatrix();
    }
    this.tmp.copy(this.look);
  }
}
