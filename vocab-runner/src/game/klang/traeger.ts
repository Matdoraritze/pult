// iPhone und iPad vor iOS 16.4 (und Seiten, denen Safari „audioSession“ vorenthält): Dort folgt der Spielton immer dem
// Stummschalter. Läuft daneben eine lautlose Audiodatei, behandelt iOS die Seite wie eine Musik-App – und die Stimme des
// Hörmodus ist auch bei stumm geschaltetem Gerät zu hören.

const isAppleTouch = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Eine Sekunde Stille als WAV (8 Bit, 8 kHz) */
export function silence(seconds = 1): string {
  const n = Math.round(8000 * seconds);
  const v = new DataView(new ArrayBuffer(44 + n));
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  text(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  let raw = '';
  for (let i = 0; i < v.byteLength; i++) raw += String.fromCharCode(v.getUint8(i));
  return `data:audio/wav;base64,${btoa(raw)}`;
}

export class Carrier {
  private el: HTMLAudioElement | null = null;
  private wanted = false;

  constructor(private apple: () => boolean = isAppleTouch) {}

  /** Wird die lautlose Datei gebraucht? (Hörmodus an, kein audioSession) */
  set need(on: boolean) {
    this.wanted = on;
    if (!on) this.stop();
  }

  /** Aus einer Berührung heraus aufrufen, sonst lässt iOS es nicht zu. */
  play() {
    if (!this.wanted || document.visibilityState === 'hidden' || !this.apple()) return;
    if (!this.el) {
      const a = document.createElement('audio');
      a.setAttribute('playsinline', '');
      a.setAttribute('x-webkit-airplay', 'deny');
      a.disableRemotePlayback = true;
      a.loop = true;
      a.preload = 'auto';
      a.src = silence();
      this.el = a;
    }
    if (this.el.paused) void this.el.play()?.catch(() => {});
  }

  stop() {
    this.el?.pause();
  }

  get active() {
    return !!this.el && !this.el.paused;
  }
}
