// Lernen mit Karten: umdrehen, einschätzen, weiter. Der Durchgang wird nach jeder Karte gespeichert und geht beim
// nächsten Mal dort weiter, wo man aufgehört hat.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cardBook, fitSession, isHard, mark, progressOfSession, setUse, startSession, tally, useOf, type FlashCard, type Rating, type Session } from '../../karten/karten';
import { canSpeakLang } from '../../vocab/speech';
import { readAloud, silence } from '../../vocab/vorlesen';
import { getState, grantAchievements, useStore } from '../../vocab/store';
import { useCalm } from '../bewegung';
import { IconCheck, IconRetry, IconSound, IconSwap, IconUndo } from '../icons';
import { Screen, num, plural } from '../kit';
import { rate, useDeck } from '../karten/daten';
import { StatusBar, cardCount } from '../karten/Teile';
import { Table } from '../karten/Tisch';
import { back, go } from '../router';

const BUTTONS: { rating: Rating; label: string; key: string }[] = [
  { rating: 'wiederholen', label: 'Wiederholen', key: '1' },
  { rating: 'unsicher', label: 'Unsicher', key: '2' },
  { rating: 'sicher', label: 'Sicher', key: '3' },
];

export function Study({ id }: { id: string }) {
  const deck = useDeck(id);
  const use = cardBook.use((b) => b.use[id]);
  const calm = useCalm();
  const speechOn = useStore((s) => s.profile.settings.sound && s.profile.settings.volume > 0);
  const [turned, showTurned] = useState(false);
  /** gilt sofort – zwischen zwei schnellen Tasten ist oft noch nichts neu gezeichnet */
  const isTurned = useRef(false);
  const setTurned = (v: boolean) => {
    isTurned.current = v;
    showTurned(v);
  };
  const turnOver = () => setTurned(!isTurned.current);
  const [turn, setTurn] = useState(0);
  const [last, setLast] = useState<{ card: FlashCard; to: Rating; turn: number } | null>(null);
  const [result, setResult] = useState<Session | null>(null);
  const serial = useRef(0);
  const undo = useRef<{ session: Session; restore: () => void }[]>([]);
  const parent = { name: 'deck', id } as const;

  const byId = useMemo(() => new Map(deck?.cards.map((c) => [c.id, c])), [deck]);
  const session = deck ? fitSession(use?.session ?? null, deck.cards) : null;

  const begin = (hard: boolean) => {
    if (!deck) return;
    undo.current = [];
    setResult(null);
    setTurned(false);
    setTurn((n) => n + 1);
    setLast(null);
    setUse(id, { session: startSession(deck.cards, hard), at: Date.now() });
  };
  // Ohne angefangenen Durchgang gleich einen neuen beginnen
  useEffect(() => {
    if (deck?.cards.length && !session && !result) begin(false);
  }, [!!deck, !!session, !!result]);
  useEffect(() => silence, []);

  const top = session ? byId.get(session.queue[0]) : undefined;

  /** Immer mit dem gespeicherten Stand rechnen: Zwei schnelle Tipper kommen vor dem nächsten Neuzeichnen an */
  const choose = (rating: Rating) => {
    if (!deck) return;
    const now = fitSession(useOf(id).session, deck.cards);
    const card = now && byId.get(now.queue[0]);
    if (!now || !card) return;
    silence();
    undo.current = [...undo.current.slice(-49), { session: now, restore: rate(deck, card, rating) }];
    const next = mark(now, rating);
    setLast({ card, to: rating, turn: ++serial.current });
    setTurned(false);
    setTurn((n) => n + 1);
    if (next.queue.length) setUse(id, { session: next, at: Date.now() });
    else {
      setUse(id, { session: null, at: Date.now() });
      setResult(next);
    }
    grantAchievements();
  };
  const takeBack = () => {
    const step = undo.current.pop();
    if (!step) return;
    step.restore();
    setUse(id, { session: step.session });
    setResult(null);
    setLast(null);
    setTurned(true);
    setTurn((n) => n + 1);
  };
  const flipSides = () => {
    setUse(id, { flip: !useOf(id).flip });
    setTurned(false);
  };

  const flip = use?.flip ?? false;
  const shown = top && (turned !== flip ? { text: top.back, lang: top.backLang } : { text: top.front, lang: top.frontLang });
  const canSay = !!shown?.lang && speechOn && canSpeakLang(shown.lang);
  const say = () => shown?.lang && readAloud(shown.text, shown.lang, getState().profile.settings);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, .sheet')) return;
      const k = e.key.toLowerCase();
      if (!top) return;
      if ((k === ' ' || k === 'enter') && !(e.target as HTMLElement | null)?.closest?.('button, a, .karte')) turnOver();
      else if (k === 'arrowup' || k === 'arrowdown') turnOver();
      else if (isTurned.current && (k === '1' || k === 'arrowleft')) choose('wiederholen');
      else if (isTurned.current && k === '2') choose('unsicher');
      else if (isTurned.current && (k === '3' || k === 'arrowright')) choose('sicher');
      else if (k === 'z' || k === 'backspace') takeBack();
      else if (k === 'r' && canSay) say();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const leave = () => back(parent);
  if (!deck)
    return (
      <Screen title="Lernkarten" back={() => back({ name: 'cards' })} backLabel="Karten" class="tone-karten">
        {deck === undefined ? (
          <div class="empty" role="status">
            <p>Karten werden geholt …</p>
          </div>
        ) : (
          <div class="empty">
            <h3>Stapel nicht gefunden</h3>
            <p>Vielleicht wurde er gelöscht.</p>
          </div>
        )}
      </Screen>
    );

  const prog = session && progressOfSession(session);
  const end = result && progressOfSession(result);
  const hardLeft = deck.cards.filter(isHard).length;
  return (
    <Screen
      title={deck.name}
      large={false}
      class="tone-karten lernseite"
      back={leave}
      backLabel="Stapel"
      right={
        !end && (
          <button class="nav-btn" onClick={flipSides} aria-label="Vorder- und Rückseite tauschen" aria-pressed={flip ? 'true' : 'false'}>
            <IconSwap />
          </button>
        )
      }
    >
      {prog && top && !end && (
        <div class="lernraum">
          <div class="lern-stand">
            <StatusBar t={{ ...prog.marks, total: prog.total }} label={`${prog.done} von ${prog.total} Karten geschafft`} />
            <span class="tabular">
              {num(prog.done)} von {num(prog.total)}
            </span>
          </div>
          <Table card={top} below={session!.queue.length - 1} turn={turn} flip={flip} turned={turned} onTurn={turnOver} onRate={choose} calm={calm} light={document.documentElement.dataset.glas === 'leicht'} last={last} />
          <div class="lern-werkzeug">
            <button class="chip-btn" onClick={takeBack} disabled={!undo.current.length}>
              <IconUndo />
              Zurück
            </button>
            {shown?.lang && (
              <button class="chip-btn" onClick={say} disabled={!canSay} aria-label="Vorlesen">
                <IconSound />
                Anhören
              </button>
            )}
          </div>
          <div class={`lern-knoepfe${turned ? ' offen' : ''}`}>
            {turned ? (
              BUTTONS.map((b) => (
                <button key={b.rating} class={`urteil ${b.rating}`} onClick={() => choose(b.rating)}>
                  {b.label}
                  <kbd aria-hidden="true">{b.key}</kbd>
                </button>
              ))
            ) : (
              <button class="btn btn-primary btn-lg btn-block" onClick={() => setTurned(true)}>
                Umdrehen
              </button>
            )}
          </div>
        </div>
      )}
      {end && (
        <div class="lern-ende" role="status">
          <span class="lern-ende-zeichen" aria-hidden="true">
            <IconCheck />
          </span>
          <h1 class="large-title">Durchgang geschafft</h1>
          <p class="subtitle">
            {plural(end.total, 'Karte', 'Karten')} angesehen und eingeschätzt. {hardLeft ? `${cardCount(hardLeft)} ${hardLeft === 1 ? 'braucht' : 'brauchen'} noch Übung.` : 'Alles sitzt.'}
          </p>
          <dl class="lern-zahlen">
            {[...BUTTONS].reverse().map((b) => (
              <div key={b.rating} class={b.rating}>
                <dt>{b.label}</dt>
                <dd>{num(end.marks[b.rating])}</dd>
              </div>
            ))}
          </dl>
          <StatusBar t={tally(deck.cards)} />
          <p class="section-note">Der Balken zeigt den ganzen Stapel. Derselbe Lernstand gilt auch im Runner.</p>
          <div class="stack section-gap">
            {hardLeft > 0 && (
              <button class="btn btn-accent btn-lg btn-block" onClick={() => begin(true)}>
                <IconRetry />
                Schwierige üben ({num(hardLeft)})
              </button>
            )}
            <button class={`btn btn-block ${hardLeft ? 'btn-secondary' : 'btn-primary btn-lg'}`} onClick={leave}>
              Fertig
            </button>
            <button class="btn btn-plain btn-block" onClick={() => begin(false)}>
              Von vorn
            </button>
          </div>
        </div>
      )}
      {!deck.cards.length && (
        <div class="empty">
          <h3>Noch keine Karten</h3>
          <p>Leg im Stapel die erste Karte an.</p>
          <button class="btn btn-primary" onClick={() => go(parent, true)}>
            Zum Stapel
          </button>
        </div>
      )}
    </Screen>
  );
}
