// Der Tisch: eine Karte zum Umdrehen, darunter die Kanten der nächsten. Drehen, Heben und Weglegen macht der Browser
// (Transformationen auf der Grafikkarte); was gilt, entscheidet allein der Zustand. Schnelles Tippen überholt deshalb
// höchstens die Bewegung, nie den Durchgang.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardImages, type FlashCard, type Rating } from '../../karten/karten';
import { softHyphens } from '../../game/view/silben';
import { htmlLang } from '../../vocab/languages';
import type { LangCode } from '../../vocab/types';

/** So weit muss eine Karte gezogen werden, damit sie weggelegt ist */
const THROW = 84;

/** Schriftgröße nach Textlänge: Vokabeln groß, ganze Sätze lesbar */
export function sizeFor(text: string): number {
  const n = text.length;
  return n <= 14 ? 46 : n <= 28 ? 38 : n <= 60 ? 29 : n <= 120 ? 23 : n <= 220 ? 19 : 17;
}
/** Längstes Wort: Es soll in eine Zeile passen (das Stylesheet rechnet es gegen die Breite der Karte) */
export const longest = (text: string) => Math.max(4, ...text.split(/[\s–-]+/).map((w) => w.length));

interface Face {
  text: string;
  lang?: LangCode;
  small?: string;
  note?: string;
  image?: string;
}

function Side({ face, which, topic }: { face: Face; which: 'vorn' | 'hinten'; topic?: string }) {
  const images = cardImages.use((v) => v);
  const src = face.image ? images[face.image] : undefined;
  return (
    <div class={`seite ${which}${src ? ' mit-bild' : ''}`}>
      {(face.small || topic) && <span class="seite-kopf">{face.small || topic}</span>}
      <div class="seite-mitte">
        {src && <img src={src} alt={face.text ? '' : 'Bild auf der Karte'} draggable={false} />}
        {face.text && (
          <p class="seite-text" style={`--groesse:${src ? Math.min(26, sizeFor(face.text)) : sizeFor(face.text)}px;--wort:${longest(face.text)}`} lang={face.lang ? htmlLang(face.lang) : 'de'}>
            {softHyphens(face.text, face.lang ?? 'de')}
          </p>
        )}
        {face.note && <p class="seite-notiz">{face.note}</p>}
      </div>
      <span class="seite-glanz" aria-hidden="true">
        <i />
      </span>
    </div>
  );
}

export function facesOf(card: FlashCard, flip: boolean): [Face, Face] {
  const a: Face = { text: card.front, lang: card.frontLang, small: card.caption, image: card.image };
  const b: Face = { text: card.back, lang: card.backLang };
  const [front, back] = flip ? [b, a] : [a, b];
  return [front, card.note ? { ...back, note: card.note } : back];
}

interface Gone {
  key: number;
  card: FlashCard;
  to: Rating;
  x: number;
  turned: boolean;
}

export function Table(props: {
  card: FlashCard;
  /** Wie viele Karten noch darunter liegen */
  below: number;
  /** wechselt mit jeder neuen obersten Karte, auch wenn es dieselbe noch einmal ist */
  turn: number;
  flip: boolean;
  turned: boolean;
  onTurn: () => void;
  onRate: (r: Rating) => void;
  calm: boolean;
  /** Schwächeres Gerät: ohne Neigung, Glanz und Abheben */
  light: boolean;
  /** Zuletzt weggelegt: gleitet als Abbild hinaus */
  last: { card: FlashCard; to: Rating; turn: number } | null;
}) {
  const { card, calm, light, turned } = props;
  const table = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; on: boolean; at: number } | null>(null);
  const suppress = useRef(0);
  const thrown = useRef(0);
  const [gone, setGone] = useState<Gone[]>([]);
  const [front, back] = facesOf(card, props.flip);

  // Weggelegte Karte hinausgleiten lassen; mehr als drei auf einmal sieht niemand
  useLayoutEffect(() => {
    const { last } = props;
    if (!last || calm) return;
    const item: Gone = { key: last.turn, card: last.card, to: last.to, x: thrown.current, turned: true };
    thrown.current = 0;
    setGone((g) => [...g.slice(-2), item]);
    const t = setTimeout(() => setGone((g) => g.filter((x) => x.key !== item.key)), 420);
    return () => clearTimeout(t);
  }, [props.last?.turn]);
  // Ein Wechsel mitten im Räumen lässt nichts liegen
  useEffect(() => {
    if (!gone.length) return;
    const t = setTimeout(() => setGone([]), 900);
    return () => clearTimeout(t);
  }, [gone]);

  // Beim Umdrehen hebt die Karte ab; der Schatten wird dabei weiter und heller
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (calm || light) return;
    const o = { duration: 640, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' };
    grip.current?.animate([{ transform: 'translateZ(0)' }, { transform: 'translateY(-12px) translateZ(90px)', offset: 0.45 }, { transform: 'translateZ(0)' }], { ...o, composite: 'add' });
    shade.current?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0.55, transform: 'scale(1.08, 1.25) translateY(10px)', offset: 0.45 }, { opacity: 1, transform: 'none' }], o);
  }, [turned]);

  const lean = (x: number, y: number) => {
    const el = grip.current;
    if (!el) return;
    el.style.setProperty('--kx', x.toFixed(3));
    el.style.setProperty('--ky', y.toFixed(3));
  };
  const slide = (dx: number) => {
    const el = grip.current;
    if (!el) return;
    el.style.setProperty('--zug', `${dx}px`);
    el.style.setProperty('--links', String(Math.min(1, Math.max(0, -dx / THROW))));
    el.style.setProperty('--rechts', String(Math.min(1, Math.max(0, dx / THROW))));
  };
  useLayoutEffect(() => {
    slide(0);
    drag.current = null;
  }, [props.turn]);

  const onDown = (e: PointerEvent) => {
    if (e.button > 0 || !e.isPrimary) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, at: performance.now() };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) {
      if (e.pointerType === 'mouse' && !calm && !light && table.current) {
        const r = table.current.getBoundingClientRect();
        lean(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
      }
      return;
    }
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      d.on = true;
      grip.current?.setPointerCapture(e.pointerId);
      grip.current?.classList.add('gezogen');
    }
    // Vor dem Umdrehen gibt die Karte nur ein Stück nach: Erst ansehen, dann einschätzen
    d.dx = turned ? dx : Math.sign(dx) * Math.min(26, Math.abs(dx) * 0.22);
    slide(d.dx);
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    grip.current?.classList.remove('gezogen');
    if (!d.on) return;
    suppress.current = performance.now();
    const fast = Math.abs(d.dx) > 34 && Math.abs(d.dx) / Math.max(1, performance.now() - d.at) > 0.55;
    if (turned && e.type !== 'pointercancel' && (Math.abs(d.dx) >= THROW || fast)) {
      thrown.current = d.dx;
      props.onRate(d.dx > 0 ? 'sicher' : 'wiederholen');
    } else slide(0);
  };

  const label = `${turned ? 'Rückseite' : 'Vorderseite'}: ${(turned ? back : front).text || 'Bild'}. ${turned ? 'Zurückdrehen' : 'Umdrehen'}`;
  return (
    <div class={`tisch${calm ? ' ruhig' : ''}${light ? ' einfach' : ''}`} ref={table} onPointerLeave={() => lean(0, 0)}>
      <span class="karte-schatten" ref={shade} aria-hidden="true" />
      {props.below > 1 && <span class="karte-darunter zwei" aria-hidden="true" />}
      {props.below > 0 && <span class="karte-darunter" aria-hidden="true" />}
      <div class="karte-griff neu" key={props.turn} ref={grip} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div
          class={`karte${turned ? ' um' : ''}`}
          role="button"
          tabIndex={0}
          aria-label={label}
          data-seite={turned ? 'hinten' : 'vorn'}
          onClick={() => {
            if (performance.now() - suppress.current < 60) return;
            props.onTurn();
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) props.onTurn();
          }}
        >
          <Side face={front} which="vorn" topic={card.topic} />
          <Side face={back} which="hinten" topic={card.topic} />
        </div>
        <span class="zug-marke wiederholen" aria-hidden="true">
          Wiederholen
        </span>
        <span class="zug-marke sicher" aria-hidden="true">
          Sicher
        </span>
      </div>
      {gone.map((g) => {
        const [f, b] = facesOf(g.card, props.flip);
        return (
          <div class={`karte-griff geht ${g.to}`} key={`g${g.key}`} style={`--zug:${g.x}px`} aria-hidden="true">
            <div class="karte um">
              <Side face={f} which="vorn" />
              <Side face={b} which="hinten" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
