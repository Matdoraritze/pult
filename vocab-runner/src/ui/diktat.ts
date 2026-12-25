// Spracheingabe über die Spracherkennung des Browsers – freiwillig und nur dort, wo es sie gibt. Viele Browser schicken
// die Aufnahme zur Erkennung an ihren Hersteller. Darum fragt die Oberfläche vorher und sagt es genau so. Manche können
// inzwischen auf dem Gerät erkennen; die Abfrage dazu (SpeechRecognition.available) bringt aber Chromium ohne
// Sprachdienst zum Absturz. Sie bleibt weg, und es wird nie behauptet, die Erkennung bleibe auf dem Gerät.
interface Result {
  isFinal: boolean;
  0: { transcript: string };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type Maker = new () => Recognition;

const LANG = 'de-DE';
const maker = (): Maker | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const canDictate = () => !!maker();

const TROUBLE: Record<string, string> = {
  'not-allowed': 'Der Browser darf das Mikrofon nicht benutzen. Du kannst es in den Einstellungen des Browsers erlauben oder einfach schreiben.',
  'service-not-allowed': 'Die Spracherkennung ist auf diesem Gerät abgeschaltet. Schreib deine Antwort bitte.',
  'audio-capture': 'Es wurde kein Mikrofon gefunden. Schreib deine Antwort bitte.',
  network: 'Die Spracherkennung dieses Browsers braucht eine Internetverbindung. Schreiben geht immer.',
  'language-not-supported': 'Dieser Browser erkennt gerade kein Deutsch. Schreib deine Antwort bitte.',
  'no-speech': 'Es war nichts zu hören. Versuch es noch einmal oder schreib deine Antwort.',
};
/** Satz für eine Fehlermeldung; leer: kein Fehler, nur beendet */
export const troubleText = (code: string) => (code === 'aborted' ? '' : (TROUBLE[code] ?? 'Die Spracherkennung hat nicht geklappt. Schreib deine Antwort bitte.'));

/** Bisheriger Text und Gesprochenes, sauber verbunden */
export function joinSpoken(before: string, spoken: string): string {
  const s = spoken.trim();
  if (!s) return before;
  const b = before.trimEnd();
  if (!b) return s.charAt(0).toUpperCase() + s.slice(1);
  const fresh = /[.!?]$/.test(b);
  return `${b} ${fresh ? s.charAt(0).toUpperCase() + s.slice(1) : s}`;
}

/** Zuhören, bis stop() gerufen wird. onText liefert den Text seit dem Start: Feststehendes und noch Vorläufiges. */
export function listen(o: { onText: (sure: string, maybe: string) => void; onEnd: (trouble: string) => void }): { stop: () => void } | null {
  const M = maker();
  if (!M) return null;
  const r = new M();
  r.lang = LANG;
  r.continuous = true;
  r.interimResults = true;
  let trouble = '';
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    o.onEnd(trouble);
  };
  r.onresult = (e) => {
    let sure = '';
    let maybe = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0].transcript.trim();
      if (e.results[i].isFinal) sure = `${sure} ${t}`;
      else maybe = `${maybe} ${t}`;
    }
    o.onText(sure.trim(), maybe.trim());
  };
  r.onerror = (e) => {
    trouble = troubleText(e.error);
  };
  r.onend = end;
  try {
    r.start();
  } catch {
    trouble = troubleText('');
    end();
  }
  return {
    stop: () => {
      try {
        r.stop();
      } catch {
        end();
      }
    },
  };
}
