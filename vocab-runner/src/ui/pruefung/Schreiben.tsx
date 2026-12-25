// Prüfung schreiben: eine Aufgabe nach der anderen, frei hin und her. Jede Antwort ist sofort gespeichert.
import { useEffect, useRef, useState } from 'preact/hooks';
import { kindOf, type Item, type Reply, type State } from '../../pruefung/aufgaben';
import { addTime, counts, discard, exams, goTo, reply, submit, toggleMark, type Attempt } from '../../pruefung/versuch';
import { levelOf } from '../../lernen/stand';
import { getState, settleLearning } from '../../vocab/store';
import { ArtGate } from '../bilder';
import { IconBack, IconCheck, IconChevron, IconClock, IconFlag, IconX } from '../icons';
import { Confirm, Screen, Sheet, plural } from '../kit';
import { back, go } from '../router';

/** So oft wandert die verbrauchte Zeit in den Speicher (Sekunden) */
const SAVE_EACH = 5;

export const clockText = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
};

const STATE_NAMES: Record<State, string> = { leer: 'offen', angefangen: 'angefangen', fertig: 'beantwortet' };

export function Schreiben() {
  const a = exams.use((b) => b.running);
  if (!a)
    return (
      <Screen title="Prüfung" back={() => back({ name: 'exams' })} backLabel="Prüfen" class="tone-pruefung">
        <div class="empty">
          <ArtGate />
          <h3>Keine offene Prüfung</h3>
          <p>Diese Prüfung ist schon abgegeben oder wurde verworfen.</p>
          <button class="btn btn-primary" onClick={() => go({ name: 'exam' }, true)}>
            Neue Prüfung einrichten
          </button>
        </div>
      </Screen>
    );
  return <Sheetwork a={a} />;
}

function Sheetwork({ a }: { a: Attempt }) {
  const [leave, setLeave] = useState(false);
  const [drop, setDrop] = useState(false);
  const [over, setOver] = useState(false);
  const [hand, setHand] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const ended = useRef(false);
  const it = a.items[a.at];
  const c = counts(a);
  const last = a.at === a.items.length - 1;
  const flagged = a.marked.includes(it.id);

  const finish = (timeUp: boolean) => {
    if (ended.current) return;
    ended.current = true;
    const level = levelOf(getState().profile.xp);
    const done = submit(timeUp);
    settleLearning(level);
    if (done) go({ name: 'exam', step: 'result', id: done.id }, true);
  };
  const to = (at: number) => {
    goTo(Math.max(0, Math.min(a.items.length - 1, at)));
    setOver(false);
    setHand(false);
    top.current?.closest('.screen')?.scrollTo({ top: 0 });
  };

  return (
    <div class="screen desk tone-pruefung">
      <div class="desk-top" ref={top}>
        <button class="icon-btn" onClick={() => setLeave(true)} aria-label="Prüfung unterbrechen">
          <IconX />
        </button>
        <button class="desk-count" onClick={() => setOver(true)} aria-label={`Aufgabe ${a.at + 1} von ${a.items.length}. Übersicht öffnen`}>
          <b>Aufgabe {a.at + 1}</b> von {a.items.length}
          <IconChevron />
        </button>
        <Clock a={a} onEnd={() => finish(true)} />
      </div>
      <div class="desk-lane" aria-hidden="true">
        {c.states.map((s, i) => (
          <i key={a.items[i].id} class={`${s}${i === a.at ? ' here' : ''}${a.marked.includes(a.items[i].id) ? ' flag' : ''}`} />
        ))}
      </div>

      <div class="desk-body">
        <article class="desk-item" key={it.id} aria-labelledby="aufgabe">
          <p class="desk-kind">
            <span class="badge">{kindOf(it.kind).name}</span>
            <span>{plural(it.points, 'Punkt', 'Punkte')}</span>
          </p>
          <Answer it={it} r={a.replies[it.id]} onReply={(r) => reply(it.id, r)} />
        </article>
        <aside class="desk-side">
          <h2>Übersicht</h2>
          <Overview a={a} states={c.states} onPick={to} />
          <button class="btn btn-secondary btn-block" onClick={() => setHand(true)}>
            Abgeben
          </button>
        </aside>
      </div>

      <div class="desk-bar">
        <button class="btn btn-secondary" disabled={a.at === 0} onClick={() => to(a.at - 1)} aria-label="Vorige Aufgabe">
          <IconBack />
        </button>
        <button class={`btn btn-secondary flag${flagged ? ' on' : ''}`} aria-pressed={flagged ? 'true' : 'false'} onClick={() => toggleMark(it.id)}>
          <IconFlag />
          <span>{flagged ? 'Gemerkt' : 'Merken'}</span>
        </button>
        <button class="btn btn-primary" onClick={() => (last ? setHand(true) : to(a.at + 1))}>
          {last ? 'Abgeben' : 'Weiter'}
        </button>
      </div>

      <Sheet open={over} onClose={() => setOver(false)} title="Übersicht" class="tone-pruefung">
        <Overview a={a} states={c.states} onPick={to} />
        <button
          class="btn btn-primary btn-block section-gap"
          onClick={() => {
            setOver(false);
            setHand(true);
          }}
        >
          Zur Abgabe
        </button>
      </Sheet>

      <Sheet open={hand} onClose={() => setHand(false)} title="Prüfung abgeben?" class="tone-pruefung">
        <Handing a={a} states={c.states} onPick={to} />
        <div class="stack section-gap">
          <button class="btn btn-primary btn-block" onClick={() => finish(false)}>
            Jetzt abgeben
          </button>
          <button class="btn btn-secondary btn-block" onClick={() => setHand(false)}>
            Weiterschreiben
          </button>
        </div>
        <p class="section-note">Nach der Abgabe lassen sich die Antworten nicht mehr ändern. Dann siehst du Lösungen und Erklärungen.</p>
      </Sheet>

      <Sheet open={leave} onClose={() => setLeave(false)} title="Unterbrechen?" class="tone-pruefung">
        <p class="sheet-text">Deine Antworten sind gespeichert. {a.limit ? 'Die Zeit läuft erst weiter, wenn du die Prüfung wieder öffnest.' : 'Du kannst später genau hier weitermachen.'}</p>
        <div class="stack">
          <button class="btn btn-primary btn-block" data-autofocus onClick={() => setLeave(false)}>
            Weiterschreiben
          </button>
          <button class="btn btn-secondary btn-block" onClick={() => go({ name: 'exams' }, true)}>
            Später fortsetzen
          </button>
          <button
            class="btn btn-danger btn-block"
            onClick={() => {
              setLeave(false);
              setDrop(true);
            }}
          >
            Prüfung verwerfen
          </button>
        </div>
      </Sheet>
      <Confirm
        open={drop}
        title="Prüfung verwerfen?"
        text="Alle Antworten gehen verloren, und es gibt kein Ergebnis dazu."
        confirm="Verwerfen"
        danger
        onConfirm={() => {
          ended.current = true;
          discard();
          go({ name: 'exams' }, true);
        }}
        onClose={() => setDrop(false)}
      />
    </div>
  );
}

/** Zählt nur, solange die Prüfung zu sehen ist. Antippen blendet die Zeit aus. */
function Clock({ a, onEnd }: { a: Attempt; onEnd: () => void }) {
  const [more, setMore] = useState(0);
  const [hidden, setHidden] = useState(false);
  const open = useRef(0);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    let last = performance.now();
    const save = () => {
      if (open.current <= 0) return;
      const s = open.current;
      open.current = 0;
      setMore(0);
      addTime(s);
    };
    const tick = () => {
      const now = performance.now();
      // Schläft das Gerät oder liegt die Seite im Hintergrund, steht auch die Prüfungszeit
      if (document.visibilityState === 'visible') open.current += Math.min(2, (now - last) / 1000);
      last = now;
      const run = exams.get().running;
      if (run?.limit && run.used + open.current >= run.limit) {
        save();
        clearInterval(t);
        end.current();
        return;
      }
      if (open.current >= SAVE_EACH) save();
      else setMore(open.current);
    };
    const t = setInterval(tick, 500);
    const away = () => {
      tick();
      save();
    };
    addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', away);
    return () => {
      clearInterval(t);
      removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', away);
      if (open.current > 0) addTime(open.current);
      open.current = 0;
    };
  }, [a.id]);
  const used = a.used + more;
  const left = a.limit ? Math.max(0, a.limit - used) : null;
  const low = left !== null && left <= 60;
  const soon = left !== null && left <= 300 && a.limit > 600;
  return (
    <>
      <button class={`desk-clock${low ? ' low' : ''}`} onClick={() => setHidden(!hidden)} aria-label={hidden ? 'Zeit einblenden' : `${left !== null ? 'Noch' : 'Bisher'} ${clockText(left ?? used)}. Zeit ausblenden`}>
        <IconClock />
        {!hidden && <span class="tabular">{clockText(left ?? used)}</span>}
      </button>
      <span class="sr-only" role="status">
        {low ? 'Noch eine Minute' : soon ? 'Noch fünf Minuten' : ''}
      </span>
    </>
  );
}

function Overview({ a, states, onPick }: { a: Attempt; states: State[]; onPick: (i: number) => void }) {
  return (
    <>
      <div class="over">
        {states.map((s, i) => {
          const flag = a.marked.includes(a.items[i].id);
          return (
            <button key={a.items[i].id} class={`${s}${i === a.at ? ' here' : ''}`} aria-current={i === a.at ? 'step' : undefined} aria-label={`Aufgabe ${i + 1}, ${STATE_NAMES[s]}${flag ? ', gemerkt' : ''}`} onClick={() => onPick(i)}>
              {i + 1}
              {flag && <i class="over-flag" />}
            </button>
          );
        })}
      </div>
      <p class="over-key" aria-hidden="true">
        <span class="fertig">beantwortet</span>
        {states.includes('angefangen') && <span class="angefangen">angefangen</span>}
        <span class="leer">offen</span>
      </p>
    </>
  );
}

function Handing({ a, states, onPick }: { a: Attempt; states: State[]; onPick: (i: number) => void }) {
  const open = states.flatMap((s, i) => (s === 'leer' ? [i] : []));
  const half = states.flatMap((s, i) => (s === 'angefangen' ? [i] : []));
  const flag = a.items.flatMap((it, i) => (a.marked.includes(it.id) ? [i] : []));
  const Line = (p: { text: string; list: number[] }) =>
    p.list.length ? (
      <div class="hand-line">
        <span>{p.text}</span>
        <span class="hand-nums">
          {p.list.map((i) => (
            <button key={i} onClick={() => onPick(i)} aria-label={`Zu Aufgabe ${i + 1}`}>
              {i + 1}
            </button>
          ))}
        </span>
      </div>
    ) : null;
  return (
    <div class="hand">
      <p class="sheet-text">{open.length || half.length ? `${a.items.length - open.length - half.length} von ${plural(a.items.length, 'Aufgabe', 'Aufgaben')} ${a.items.length - open.length - half.length === 1 ? 'ist' : 'sind'} fertig beantwortet. Offene zählen null Punkte.` : 'Alle Aufgaben sind beantwortet.'}</p>
      <Line text="Offen" list={open} />
      <Line text="Angefangen" list={half} />
      <Line text="Gemerkt" list={flag} />
    </div>
  );
}

// ---------------------------------------------------------------- Antworten

function Answer({ it, r, onReply }: { it: Item; r: Reply | undefined; onReply: (r: Reply) => void }) {
  const head = (
    <>
      {'caption' in it && it.caption && <p class="desk-caption">{it.caption}</p>}
      <h1 id="aufgabe">{it.prompt}</h1>
    </>
  );
  switch (it.kind) {
    case 'einfach':
      return (
        <>
          {head}
          <div class="options" role="radiogroup" aria-labelledby="aufgabe">
            {it.answers.map((x, i) => {
              const on = r?.pick?.[0] === i;
              return (
                <button key={i} class="option" role="radio" aria-checked={on ? 'true' : 'false'} onClick={() => onReply({ pick: on ? [] : [i] })}>
                  <span class="option-gate">{on ? <IconCheck /> : 'ABCDEF'[i]}</span>
                  <span>{x}</span>
                </button>
              );
            })}
          </div>
        </>
      );
    case 'mehrfach':
      return (
        <>
          {head}
          <p class="desk-hint">Mehrere können stimmen. Ein falsches Kreuz kostet einen Punkt.</p>
          <div class="options" role="group" aria-labelledby="aufgabe">
            {it.statements.map((s, i) => {
              const pick = (r?.pick ?? []).filter((x): x is number => x !== null);
              const on = pick.includes(i);
              return (
                <button key={i} class="option box" role="checkbox" aria-checked={on ? 'true' : 'false'} onClick={() => onReply({ pick: on ? pick.filter((x) => x !== i) : [...pick, i].sort((x, y) => x - y) })}>
                  <span class="option-gate">{on && <IconCheck />}</span>
                  <span>{s.text}</span>
                </button>
              );
            })}
          </div>
        </>
      );
    case 'zuordnen':
      return (
        <>
          {head}
          <Slots n={it.left.length} words={it.right} r={r} onReply={onReply} long label={(i) => it.left[i]} render={(slot) => it.left.map((l, i) => (
            <div class="desk-pair" key={i}>
              <span>{l}</span>
              {slot(i)}
            </div>
          ))} />
        </>
      );
    case 'luecke':
      return (
        <>
          {head}
          <Slots n={it.sentences.length} words={it.bank} r={r} onReply={onReply} label={(i) => `Lücke ${i + 1}`} render={(slot) => it.sentences.map((s, i) => (
            <p class="gap-line" key={i}>
              {s.before}
              {slot(i)}
              {s.after}
            </p>
          ))} />
        </>
      );
    case 'kurz':
      return (
        <>
          {head}
          <input class="field desk-field" type="text" autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="done" aria-labelledby="aufgabe" placeholder="Deine Antwort" value={r?.text ?? ''} onInput={(e) => onReply({ text: e.currentTarget.value })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          <p class="desk-hint">{it.number ? 'Schreib nur das Ergebnis, zum Beispiel 12, 3/4 oder x = 5.' : it.exact ? 'Groß- und Kleinschreibung zählt hier. Tiefgestellte Zahlen darfst du normal schreiben, zum Beispiel H2O.' : 'Ein kleiner Tippfehler kostet nur die halbe Punktzahl.'}</p>
        </>
      );
    case 'offen':
      return (
        <>
          {head}
          <textarea class="field desk-field" aria-labelledby="aufgabe" placeholder="Antworte in eigenen Worten" value={r?.text ?? ''} onInput={(e) => onReply({ text: e.currentTarget.value })} />
          <p class="desk-hint">Nach der Abgabe vergleichst du deinen Text mit der Musterantwort und vergibst die Punkte selbst.</p>
        </>
      );
  }
}

/** Wörter aus einer Auswahl auf Plätze verteilen: Platz antippen, Wort antippen. Der nächste freie Platz ist schon gewählt. */
function Slots(p: { n: number; words: string[]; r: Reply | undefined; onReply: (r: Reply) => void; long?: boolean; label: (i: number) => string; render: (slot: (i: number) => preact.JSX.Element) => preact.ComponentChildren }) {
  const pick = Array.from({ length: p.n }, (_, i) => p.r?.pick?.[i] ?? null);
  const free = pick.findIndex((x) => x === null);
  const [at, setAt] = useState(free);
  const put = (w: number) => {
    const next = pick.map((x) => (x === w ? null : x));
    const i = at >= 0 ? at : free;
    if (i < 0) return;
    next[i] = pick[i] === w ? null : w;
    p.onReply({ pick: next });
    const open = next.findIndex((x) => x === null);
    setAt(open);
  };
  const slot = (i: number) => {
    const w = pick[i];
    return (
      <button class={`slot${at === i ? ' here' : ''}${w !== null ? ' full' : ''}`} aria-pressed={at === i ? 'true' : 'false'} aria-label={`${p.label(i)}: ${w !== null ? p.words[w] : 'noch leer'}`} onClick={() => (at === i && w !== null ? (p.onReply({ pick: pick.map((x, k) => (k === i ? null : x)) }), setAt(i)) : setAt(i))}>
        {w !== null ? p.words[w] : '\u00a0'}
      </button>
    );
  };
  return (
    <>
      <div class="slots">{p.render(slot)}</div>
      <p class="desk-hint">{free < 0 ? 'Alles verteilt. Zum Ändern einen Platz antippen.' : 'Tippe unten auf das, was in den markierten Platz gehört.'}</p>
      <div class={`bank${p.long ? ' long' : ''}`} role="group" aria-label="Auswahl">
        {p.words.map((w, i) => (
          <button key={i} class={pick.includes(i) ? 'used' : ''} aria-pressed={pick.includes(i) ? 'true' : 'false'} onClick={() => put(i)}>
            {w}
          </button>
        ))}
      </div>
    </>
  );
}
