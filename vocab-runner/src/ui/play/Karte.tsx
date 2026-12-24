// Fragekarte über dem Spiel und Countdown der Überlegungsphase.
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { cardText, type Measure } from '../../game/view/board-text';
import { softHyphens } from '../../game/view/silben';
import { IconCheck, IconRetry, IconSound, IconX } from '../icons';

export interface QView {
  id: number;
  caption: string;
  prompt: string;
  promptLang?: string;
  labels: string[];
  lang?: string;
  full: string[];
  correctIndex: number;
  legend: boolean;
  /** noted: Prüfung – gewählt, aber ohne Urteil */
  result: null | 'good' | 'bad' | 'noted';
  chosen: number;
  out: boolean;
  /** kurze Begründung, erscheint nach einer falschen Antwort */
  explain?: string;
  /** Vokabelpaar: „knowledge = Wissen“; bei anderen Fächern steht nur die Antwort da */
  pair: boolean;
  /** Hörmodus: Das Wort wird vorgelesen und erst auf Wunsch (oder wenn nichts zu hören ist) gezeigt */
  listen?: boolean;
  /** zweite Chance: Diese Frage ging vorhin daneben */
  again?: boolean;
  /** Nach einer falschen Antwort kommt die Frage in dieser Runde noch einmal */
  retry?: boolean;
  /** Erfahrung für diese Antwort */
  xp?: number;
}

/** Zustand des Vorlesens zur aktuellen Frage. */
export interface Hearing {
  speaking: boolean;
  /** Wort steht da: auf Wunsch oder weil nichts zu hören ist */
  shown: boolean;
  note: string | null;
  onRepeat(slow: boolean): void;
  onShow(): void;
}

const LANE_NAMES = ['Links', 'Mitte', 'Rechts'];

let ruler: CanvasRenderingContext2D | null | undefined;
/** Textbreite in der Schrift der Fragekarte. */
const cardWidth: Measure = (text, size) => {
  if (ruler === undefined) {
    ruler = document.createElement('canvas').getContext('2d');
    if (ruler) ruler.font = `650 100px ${getComputedStyle(document.body).fontFamily}`;
  }
  return ((ruler?.measureText(text).width ?? text.length * 60) * size) / 100;
};

/** Überlegungsphase: ruhiger Countdown am unteren Rand, samt Hinweis, wie es weitergeht. */
export function Think({ left, total, touch, teach }: { left: number; total: number; touch: boolean; teach: boolean }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const n = Math.max(1, Math.ceil(left));
  return (
    <div class={`think${left <= 3 ? ' soon' : ''}`}>
      <span class="think-ring" role="timer" aria-label={`Noch ${n} Sekunden`}>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r={r} />
          <circle class="left" cx="18" cy="18" r={r} stroke-dasharray={c.toFixed(1)} stroke-dashoffset={(c * (1 - left / total)).toFixed(2)} />
        </svg>
        <b>{n}</b>
      </span>
      <span class="think-text">
        <b>{touch ? 'Tippen und los' : 'Leertaste oder Klick'}</b>
        {teach && <small>{touch ? 'Wischen wählt das Tor' : 'Pfeiltasten wählen das Tor'}</small>}
      </span>
    </div>
  );
}

/** Ab dieser Länge stehen die Antworten untereinander statt nebeneinander. */
const LONG_ANSWER = 24;

/** So viel Text, dass die Karte auf einem Handy im Querformat breiter sein muss */
export const isLongCard = (q: QView) => !q.result && q.full.some((a) => a.length > LONG_ANSWER) && q.prompt.length + q.full.join('').length > 96;

export function QuestionCard({ q, lane, hear, onSize }: { q: QView; lane: number; hear?: Hearing; onSize: (bottom: number, side: number) => void }) {
  const rows = q.full.some((a) => a.length > LONG_ANSWER);
  const size = q.prompt.length > 84 ? ' tiny' : q.prompt.length > 40 ? ' small' : '';
  const cls = `qcard${q.result ? ` ${q.result}` : ''}${q.out ? ' out' : ''}${q.again && !q.result ? ' again' : ''}${rows ? ' rows' : ''}${size}`;
  const question = !q.caption.trim().endsWith('?') && !/[?.!:…]$/.test(q.prompt.trim());
  // Gekürzt wird nur auf der Tafel, hier steht jede Antwort ganz
  const answers = useMemo(() => q.full.map((a) => cardText(cardWidth, a, q.lang)), [q.labels]);
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    // Handy im Querformat: Die Karte steht links neben den Tafeln
    const above = box.left < innerWidth * 0.4 && box.right > innerWidth * 0.6;
    onSize(above ? box.bottom : 0, above ? 0 : box.right);
  }, [q.labels, q.result, hear?.shown]);
  const prompt = useMemo(() => {
    const text = softHyphens(q.prompt, q.promptLang);
    // breitestes Stück, das nicht umbrechen kann (in Vielfachen der Schriftgröße), samt Fragezeichen
    const pieces = `${text}${question ? '?' : ''}`.replace(/\u00ad/g, '-').replace(/([-/])(?=\S)/g, '$1 ').split(/\s+/);
    return { text, wide: Math.max(1, ...pieces.map((p) => cardWidth(p, 1))) };
  }, [q.labels]);
  const word = useRef<HTMLDivElement>(null);
  const legend = useRef<HTMLDivElement>(null);
  // Browser ohne cqi (vor Safari 16): Breiten selbst messen
  useLayoutEffect(() => {
    if (CSS.supports('width', '1cqi')) return;
    const unit = (el: Element | null | undefined) => `${(el?.clientWidth ?? 300) / 100}px`;
    word.current?.style.setProperty('--unit', unit(word.current));
    legend.current?.style.setProperty('--unit', unit(legend.current.querySelector('span')));
  }, [q.labels, hear?.shown]);
  if (q.result === 'noted') {
    return (
      <div class={cls} role="status" aria-live="polite">
        <div class="q-result">Antwort notiert</div>
        <div class="q-answer">{softHyphens(q.full[q.chosen] ?? '', q.lang)}</div>
      </div>
    );
  }
  if (q.result) {
    const good = q.result === 'good';
    const correct = q.full[q.correctIndex];
    return (
      <div class={cls} role="status" aria-live="polite">
        <div class="q-result">
          {good ? <IconCheck /> : <IconX />}
          {good ? (q.again ? 'Jetzt sitzt es' : 'Richtig') : q.again ? 'Noch nicht ganz' : 'Nicht ganz'}
          {!!q.xp && <span class="q-xp">+{q.xp} EP</span>}
        </div>
        <div class="q-answer">
          {q.pair ? (
            <>
              <span>{softHyphens(q.prompt, q.promptLang)}</span>
              <span class="eq">=</span>
              <span>{softHyphens(correct, q.lang)}</span>
            </>
          ) : (
            <span>{softHyphens(correct, q.lang)}</span>
          )}
        </div>
        {!good && q.chosen >= 0 && (
          <div class="q-chosen">
            Gewählt: <s>{q.full[q.chosen]}</s>
          </div>
        )}
        {!good && q.explain && <div class="q-explain">{q.explain}</div>}
        {!good && q.retry && (
          <div class="q-retry">
            <IconRetry />
            Kommt gleich noch einmal
          </div>
        )}
      </div>
    );
  }
  return (
    <div class={cls} role="status" aria-live="polite" ref={card}>
      {q.again && (
        <span class="q-again">
          <IconRetry />
          Zweite Chance
        </span>
      )}
      <div class="q-caption">{q.caption}</div>
      {(!hear || hear.shown) && (
        <div class="q-word" ref={word}>
          <div class="q-prompt" style={`--wide:${prompt.wide.toFixed(2)}`}>
            {prompt.text}
            {question && <span class="q-mark">?</span>}
          </div>
        </div>
      )}
      {hear && <HearBar hear={hear} />}
      <div ref={legend} class={`q-legend${q.legend ? '' : ' faded'}`} aria-label="Antworten">
        {answers.map((a, i) => (
          <div key={i} class={i === lane ? 'on' : ''}>
            <small>{LANE_NAMES[i]}</small>
            <span style={`--one:${a.one.toFixed(2)};--two:${a.two.toFixed(2)}`}>
              <b>{a.text}</b>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Knöpfe des Hörmodus. Sie geben den Fokus gleich wieder ab, damit die Leertaste beim Spiel bleibt. */
function HearBar({ hear }: { hear: Hearing }) {
  const press = (fn: () => void) => (e: Event) => {
    (e.currentTarget as HTMLElement).blur();
    fn();
  };
  return (
    <div class={`q-hear${hear.shown ? ' small' : ''}`}>
      <button type="button" class={`q-say${hear.speaking ? ' on' : ''}`} onClick={press(() => hear.onRepeat(false))} aria-label="Wort noch einmal hören">
        <IconSound />
      </button>
      <button type="button" class="q-chip" onClick={press(() => hear.onRepeat(true))}>
        Langsam
      </button>
      {!hear.shown && (
        <button type="button" class="q-chip" onClick={press(hear.onShow)}>
          Wort zeigen
        </button>
      )}
      {hear.note && (
        <small class="q-note" role="status">
          {hear.note}
        </small>
      )}
    </div>
  );
}
