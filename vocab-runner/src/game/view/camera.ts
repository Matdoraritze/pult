// Kamera hinter der Figur. Der Bildausschnitt passt sich dem Seitenverhältnis an: Im Hochformat rückt sie
// weiter zurück und öffnet das Sichtfeld, damit alle drei Spuren auf Höhe der Figur sichtbar bleiben.
import { PerspectiveCamera, Vector3 } from 'three';
import { THINK } from '../config';
import { clamp, damp, lerp, smoothDamp, smoothstep } from '../util';

/** Freier Teil des Bildes im Menü, als Anteil von Breite und Höhe (y nach unten). */
export interface StageSlot {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Platz, den die Figur im Menü braucht (Meter, mit etwas Luft), und die Höhe ihrer Mitte. */
const FIGURE = { h: 2.05, w: 1.5, mid: 0.93 };
/** Halbe Breite der laufenden Figur (m) */
const FIGURE_HALF = 0.42;
/** Höchstens so groß (Anteil der Bildhöhe) steht sie im Menü. */
const MAX_SHARE = 0.72;
/** Kamerafahrt bei großen Serien: Öffnungswinkel, sichtbare halbe Höhe an der Figur (m), Schwenk je Stufe (Grad) */
const MOMENT = { fov: 46, half: 2.6, turn: [15, 21, 27] };
/** Überlegungsphase: So viel Breite muss ins Bild (drei Tafeln mit Rand), Höhe und Mitte der Tafeln (m) */
const THINK_VIEW = { width: 8.1, board: 1.42, mid: 4.55, half: 3.95 };
/**
 * Kleine Antworten der Kamera auf das, was die Figur tut: beim Rutschen etwas tiefer, beim Spurwechsel ein Blick voraus,
 * bei einem knappen Ausweichen kurz näher heran und zur freien Seite. Meter bzw. Grad – bewusst klein: Tore, Hindernisse
 * und Figur bleiben immer ganz im Bild.
 */
const REACT = { slide: 0.42, slideLook: 0.16, lead: 0.05, near: { fov: 4.2, side: 0.3, down: 0.28, roll: 0.02 } };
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
  private xV = 0;
  /** So weit darf die Figur beim Rückspulen neben der Kamera laufen (m), sonst ragt sie aus dem Bild */
  private reach = 9;
  private y = 0;
  private yV = 0;
  /** 1 = Figur rutscht */
  private low = 0;
  private lowV = 0;
  /** Blick voraus beim Spurwechsel (m), weich geführt: Die Seitengeschwindigkeit selbst springt */
  private lead = 0;
  private leadV = 0;
  /** Knapp ausgewichen: Stärke (0–1) und freie Seite (−1/1) */
  private near = 0;
  private nearSide = 0;
  /** Kurvenlage beim Spurwechsel (rad) und Nachfedern nach der Landung */
  private roll = 0;
  private dipT = 9;
  private dipK = 0;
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
  /** Große Serie: 1 = Die Kamera fährt dicht und tief an die Figur und schwenkt zur Seite. */
  moment = 0;
  private momentGoal = 0;
  private momentV = 0;
  private momentT = 0;
  private momentX = 0;
  private side = 1;
  private stage = 1;
  /** Geschwindigkeitsrausch 0–1: weiter Blick, Kamera tiefer (Boost) */
  rush = 0;
  private surge = 9;
  /** So viel vom oberen Bildrand verdeckt die Anzeige (Anteil der Höhe): Bei großen Serien rückt alles darunter. */
  headroom = 0;
  /** Überlegungsphase 0–1: Die Kamera rückt so heran, dass Figur und alle drei Tafeln groß im Bild stehen. */
  think = 0;
  thinkTarget = 0;
  private thinkV = 0;
  /** Abstand der Figur zu den Toren (m) */
  gateAhead = 12;
  /** So viel vom oberen Bildrand verdeckt die Fragekarte über den Tafeln (Anteil der Höhe) */
  card = 0;
  /** Rechte Kante einer Karte, die links neben den Tafeln steht (Anteil der Breite, 0 = keine) */
  cardSide = 0;
  /** So weit rückt das Bild nach rechts, damit die Tafeln neben einer breiten Karte frei bleiben (Anteil der Breite) */
  private aside = 0;
  private wide = 0;
  private thinkX = 0;
  private thinkFov = 50;
  /** Ruhige Kamera (Bewegung reduzieren oder so eingestellt): kein Schwenk, kein Rütteln, kein Rausch */
  calm = false;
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
    this.wide = t;
    this.thinkFov = lerp(lerp(56, 42, t), 36, tele);
    const before = this.fovBase;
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
    this.reach = 0.88 * tanH * Math.hypot(this.back, this.height) * 0.93 - FIGURE_HALF;
    this.cam.aspect = aspect;
    this.cam.fov += this.fovBase - before; // laufende Kamerabewegung behalten, sonst zuckt das Bild
    this.cam.updateProjectionMatrix();
  }

  /** Überlegungsphase: Abstand der Kamera zu den Tafeln */
  private thinkFar(gateAhead: number) {
    return Math.max(THINK_VIEW.width / (2 * Math.tan((this.thinkFov * Math.PI) / 360) * this.cam.aspect), gateAhead + lerp(5.4, 6.8, this.wide));
  }

  /** Rückspulen: So weit vor den Toren steht die Figur, wenn alle drei Tafeln das Bild füllen (m). */
  get beforeBoards() {
    const tan = Math.tan((this.fovBase * Math.PI) / 360) * this.cam.aspect;
    return clamp((THINK_VIEW.width / 2) / tan - this.back, 5.5, 11);
  }

  /** Linke Kante der Tafeln, wenn die Figur davor steht (Anteil der Bildbreite) */
  private boardsLeft() {
    return 0.5 - THINK_VIEW.half / (2 * this.thinkFar(THINK.stop) * Math.tan((this.thinkFov * Math.PI) / 360) * this.cam.aspect);
  }

  /** Freien Platz im Menü festlegen: Die Figur wird so gezeigt, dass sie ganz hineinpasst. */
  setSlot(slot: StageSlot) {
    this.slot = slot;
  }

  /** Abstand Kamera → Figur entlang der Strecke. */
  followDistance = 8;

  shake(amp: number) {
    this.shakeAmp = Math.max(this.shakeAmp, this.calm ? amp * 0.25 : amp);
  }

  /** Antritt beim Boost: Die Figur zieht der Kamera kurz davon. */
  launch() {
    this.surge = 0;
  }

  /** Große Serie: Kamerafahrt beginnen. Sie schwenkt zur freien Seite. @param x Lage der Figur */
  startMoment(stage: number, x: number) {
    this.stage = stage;
    this.side = Math.abs(x) > 0.6 ? -Math.sign(x) : -this.side;
    this.momentT = 0;
    this.momentX = x;
    this.momentGoal = 1;
  }
  endMoment() {
    this.momentGoal = 0;
  }

  /** Aufkommen nach einem Sprung: Die Kamera federt mit. @param k 0–1 */
  land(k: number) {
    this.dipT = 0;
    this.dipK = this.calm ? k * 0.25 : k;
  }

  fovKick(k: number) {
    this.kick = Math.max(this.kick, k);
  }

  /** Knapp ausgewichen. @param side freie Seite: −1 links, 1 rechts, 0 = darüber oder darunter hinweg */
  dodge(side: number) {
    this.nearSide = side;
  }

  /**
   * @param sliding Figur rutscht
   * @param near    knappes Ausweichen läuft (0–1, von der Zeitlupe vorgegeben)
   * @param keep    beim Rückspulen: Lage der Figur. Die Kamera steht dann mittiger (px) und die Figur wechselt die Spur im
   *                Zeitraffer – sie soll trotzdem ganz im Bild bleiben
   */
  update(dt: number, px: number, py: number, s: number, speedFrac: number, crashed: boolean, sliding = false, near = 0, keep?: number) {
    this.attract = damp(this.attract, this.attractTarget, this.attractTarget > this.attract ? 3 : 2.2, dt);
    this.showcase = damp(this.showcase, this.showcaseTarget, 3.2, dt);
    // bei schnellen (doppelten) Spurwechseln zügiger mitgehen: Die Figur bleibt auch im schmalen Hochformat ganz im Bild
    // und mit weichem An- und Auslauf statt mit einem Ruck
    [this.x, this.xV] = smoothDamp(this.x, px * 0.72, this.xV, lerp(0.17, 0.055, smoothstep(0.8, 1.7, Math.abs(px - this.x))), dt);
    if (keep !== undefined) this.x = clamp(this.x, keep - this.reach, keep + this.reach);
    this.roll = damp(this.roll, this.calm ? 0 : clamp(-this.xV * 0.0036, -0.024, 0.024), 11, dt);
    this.dipT += dt;
    const dip = this.dipK * 0.17 * Math.sin(Math.min(Math.PI * 2, this.dipT * 13)) * Math.exp(-this.dipT * 6.5);
    // Sprung: Die Kamera hebt sich mit und sinkt mit weichem An- und Auslauf wieder ab
    [this.y, this.yV] = smoothDamp(this.y, py * (this.calm ? 0.26 : 0.38), this.yV, 0.19, dt);
    [this.low, this.lowV] = smoothDamp(this.low, sliding && !this.calm ? 1 : 0, this.lowV, sliding ? 0.13 : 0.22, dt);
    [this.lead, this.leadV] = smoothDamp(this.lead, this.calm ? 0 : clamp(this.xV * REACT.lead, -0.45, 0.45), this.leadV, 0.12, dt);
    this.near = damp(this.near, this.calm ? 0 : near, 16, dt);
    // im Menü zügig mitgehen, damit der Kopf beim Sprung nicht oben aus dem Bild läuft
    this.menuY = damp(this.menuY, py, 18, dt);
    this.focus = damp(this.focus, this.focusTarget, 5, dt);
    this.shakeT += dt;
    this.shakeAmp *= Math.exp(-dt * 7);
    this.kick *= Math.exp(-dt * 4);
    this.orbit += dt * 0.12;
    this.surge += dt;
    this.momentT += dt;
    if (this.attractTarget > 0) this.momentGoal = 0;
    [this.moment, this.momentV] = smoothDamp(this.moment, this.momentGoal, this.momentV, this.momentGoal ? 0.17 : 0.2, dt);
    this.momentX = damp(this.momentX, px, 9, dt);
    // dicht hinter der Figur: bei schnellen Wechseln zügiger mit, sonst liefe sie auf schmalen Handys aus dem Bild
    this.thinkX = damp(this.thinkX, px, 24 + 36 * smoothstep(0.2, 0.9, Math.abs(px - this.thinkX)), dt);
    [this.think, this.thinkV] = smoothDamp(this.think, this.thinkTarget, this.thinkV, this.thinkTarget ? 0.36 : 0.3, dt);
    this.aside = damp(this.aside, this.cardSide ? Math.max(0, this.cardSide + 0.03 - this.boardsLeft()) : 0, 6, dt);
    const rush = this.calm ? 0 : this.rush;
    const surge = this.calm ? 0 : (this.surge / 0.2) * Math.exp(1 - this.surge / 0.2);

    const sh = this.shakeAmp;
    const n1 = Math.sin(this.shakeT * 53.1) * 0.6 + Math.sin(this.shakeT * 31.7) * 0.4;
    const n2 = Math.sin(this.shakeT * 47.3 + 1.3) * 0.6 + Math.sin(this.shakeT * 23.9) * 0.4;

    // Spielansicht
    const back = this.back + (crashed ? 1.2 : 0) + 1.5 * surge;
    // Beim Lesen der Tore halten sich die kleinen Bewegungen zurück
    const free = 1 - this.focus;
    const nk = this.near * free;
    const slide = this.low * free;
    let gx = this.x + n1 * (sh + 0.012 * rush) + this.nearSide * REACT.near.side * nk;
    let gy = this.height * (1 - 0.1 * rush) + this.y - dip + n2 * (sh * 0.7 + 0.01 * rush) - REACT.slide * slide - REACT.near.down * nk;
    let gz = -s + back;
    let lx = this.x * 0.85 + this.lead * free;
    let ly = this.lookY + this.y * 0.6 - dip * 0.5 - REACT.slideLook * slide;
    let lz = -s - this.ahead;

    // das Tempo öffnet den Blick etwas, beim Lesen der Tore nur halb so viel
    const a = smoothstep(0, 1, this.attract);
    this.followDistance = back;
    let fov = this.fovBase + speedFrac * 5 * (1 - this.focus * 0.5) - this.focus * this.focusZoom + ((this.calm ? this.kick * 0.25 : this.kick) * 4 + rush * 5 * (1 - this.focus) + surge * 4 - REACT.near.fov * nk) * (1 - a) - a * 14;

    // Überlegungsphase: Alle drei Tafeln füllen die Breite (Handy) bzw. gut die halbe Breite (Computer) unter der Karte
    const q = clamp(this.think, 0, 1) * (1 - a);
    if (q > 0.001) {
      const tan = Math.tan((this.thinkFov * Math.PI) / 360);
      const far = this.thinkFar(this.gateAhead);
      const h = lerp(2.75, 2.2, this.wide);
      // Mitte der Tafeln unter die Fragekarte rücken, daraus folgt die Neigung
      const board = THINK_VIEW.board / (4 * far * tan);
      const top = clamp(this.card + 0.034 + board, 0.17, 0.5);
      const up = Math.atan((THINK_VIEW.mid - h) / far) - Math.atan((1 - 2 * top) * tan);
      // Sie steht hinter der Figur und schaut zur Mitte der Tore: So sind Figur und alle Tafeln in jeder Spur ganz im Bild
      const tx = this.thinkX * lerp(1.05, 0.6, this.wide);
      gx = lerp(gx, tx + n1 * sh, q);
      gy = lerp(gy, h + n2 * sh * 0.7, q);
      gz = lerp(gz, -s - this.gateAhead + far, q);
      this.followDistance = gz + s;
      lx = lerp(lx, 0, q);
      ly = lerp(ly, h + Math.tan(up) * far, q);
      lz = lerp(lz, -s - this.gateAhead, q);
      fov = lerp(fov, this.thinkFov, q);
    }

    // Große Serie: tief und nah hinter die Figur, langsam zur Seite schwenkend – die Zahl steht über ihr im Himmel
    const m1 = clamp(this.moment, 0, 1);
    if (m1 > 0.001) {
      const far = MOMENT.half / Math.tan((MOMENT.fov * Math.PI) / 360);
      const turn = this.calm ? 0 : MOMENT.turn[clamp(this.stage, 1, 3) - 1] * (0.35 + 0.65 * smoothstep(0, 2.4, this.momentT));
      const w = (this.side * turn * Math.PI) / 180;
      const cx = clamp(this.momentX + Math.sin(w) * far, -4.1, 4.1);
      gx = lerp(gx, cx, m1);
      gy = lerp(gy, 2.35 + py * 0.3, m1);
      gz = lerp(gz, -s + Math.cos(w) * far, m1);
      this.followDistance = gz + s;
      lx = lerp(lx, this.momentX, m1);
      ly = lerp(ly, 1.98 + py * 0.4 + clamp(this.headroom - 0.2, 0, 0.12) * MOMENT.half * 1.3, m1);
      lz = lerp(lz, -s - 0.6, m1);
      fov = lerp(fov, MOMENT.fov, m1);
    }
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
      this.cam.setViewOffset(w, 1, ((0.5 - m.cx) * a - this.aside * (1 - a)) * w, (0.5 - m.cy) * a, w, 1);
    } else {
      this.cam.position.set(gx, gy, gz);
      this.look.set(lx, ly, lz);
      if (this.aside > 0.0005) this.cam.setViewOffset(this.cam.aspect, 1, -this.aside * this.cam.aspect, 0, this.cam.aspect, 1);
      else if (this.cam.view?.enabled) this.cam.clearViewOffset();
      else this.cam.updateProjectionMatrix();
    }
    this.cam.lookAt(this.look);
    const tilt = (this.roll - this.nearSide * REACT.near.roll * nk) * (1 - a) * (1 - m1);
    if (Math.abs(tilt) > 1e-5) this.cam.rotateZ(tilt);
  }
}
