// Mündliche Prüfung: Stoff wählen, frei antworten (schreiben oder sprechen), vergleichen, sich selbst einschätzen.
import '../lernseiten.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SUBJECTS, subject } from '../../lernen/faecher';
import { chooseTopic, topicLabel, topicName } from '../../lernen/runde';
import { whenText } from '../../lernen/zuletzt';
import { SELF_NAMES } from '../../pruefung/aufgaben';
import { TALK_LEVELS, allowDictation, beginTalk, finishTalk, judge, nextTurn, pickQuestions, removeTalk, restoreTalk, reveal, say, talkResult, talks, type Talk, type TalkLevel, type Turn } from '../../pruefung/muendlich';
import { OPEN_NAMES, type OpenQuestion } from '../../pruefung/offen';
import { poolOf } from '../../pruefung/vorrat';
import { setChoice } from '../../vocab/store';
import { ArtGate } from '../bilder';
import { canDictate, joinSpoken, listen } from '../diktat';
import { IconCheck, IconInfo, IconMic, IconTrash, IconX } from '../icons';
import { Confirm, Screen, Segmented, Sheet, plural, toast } from '../kit';
import { Compare, SelfButtons } from '../parts/Selbst';
import { fixRoute, useContent } from '../parts/Start';
import { ShowPassage } from '../parts/Textstelle';
import { ContentRow } from '../parts/Wahl';
import { SubjectTile } from '../symbole';
import { back, go, wayBack } from '../router';

const COUNTS = [3, 5, 8];

export default function Muendlich({ step, id }: { step?: 'run' | 'result'; id?: string }) {
  if (step === 'run') return <Gespraech />;
  if (step === 'result' && id) return <Rueckblick id={id} />;
  return <Einstieg />;
}

// ---------------------------------------------------------------- Einrichten

function Einstieg() {
  const content = useContent();
  const running = talks.use((b) => b.running);
  const [count, setCount] = useState(5);
  const [level, setLevel] = useState<TalkLevel>('gemischt');
  const [pool, setPool] = useState<OpenQuestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [drop, setDrop] = useState(false);
  const words = content.subject === 'vokabeln';
  const from = `${content.subject}|${content.material?.id ?? ''}|${content.topics.join()}`;

  useEffect(() => {
    let gone = false;
    setPool(null);
    setFailed(false);
    if (!content.ready || words) return;
    poolOf(content).then(
      (p) => !gone && setPool(p.open),
      (err) => {
        console.error(err);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [from, content.ready]);

  // So viele Fragen gibt der Stoff wirklich her, ohne eine Sache doppelt zu fragen
  const most = useMemo(() => (pool ? pickQuestions(pool, COUNTS[COUNTS.length - 1], level, () => 0).length : null), [pool, level]);
  const n = most === null ? count : Math.min(count, most);
  const start = () => {
    if (!pool) return;
    const questions = pickQuestions(pool, count, level);
    if (!questions.length) return;
    beginTalk({ subject: content.subject, title: content.title, questions });
    go({ name: 'oral', step: 'run' }, true);
  };

  return (
    <Screen title="Mündlich" {...wayBack({ name: 'exams' }, { name: 'home' }, 'material')} class="tone-muendlich has-bar">
      <p class="subtitle">Offene Fragen, deine eigenen Worte. Danach siehst du eine Musterantwort und schätzt dich selbst ein.</p>
      {running && (
        <div class="resume">
          <div>
            <b>Eine mündliche Prüfung ist noch offen</b>
            <small>
              {running.title}, Frage {running.at + 1} von {running.turns.length}
            </small>
          </div>
          <div class="btn-row">
            <button class="btn btn-secondary btn-sm" onClick={() => setDrop(true)}>
              Beenden
            </button>
            <button class="btn btn-primary btn-sm" onClick={() => go({ name: 'oral', step: 'run' })}>
              Fortsetzen
            </button>
          </div>
        </div>
      )}

      <h2 class="section-title">Stoff</h2>
      <ContentRow content={content} tone="tone-muendlich" />

      {words ? (
        <div class="empty low">
          <h3>Für Vokabeln gibt es hier keine Fragen</h3>
          <p>Zum freien Erklären gehört Stoff mit Zusammenhängen. Wähl ein anderes Fach:</p>
          <div class="pick-subjects">
            {SUBJECTS.filter((s) => s.id !== 'vokabeln').map((s) => (
              <button key={s.id} onClick={() => setChoice({ subject: s.id })}>
                <SubjectTile id={s.id} size={40} />
                {s.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <h2 class="section-title">Fragen</h2>
          <Segmented label="Zahl der Fragen" value={count} options={COUNTS.map((c) => ({ value: c, label: `${c}` }))} onChange={setCount} />
          <h2 class="section-title">Schwierigkeit</h2>
          <Segmented label="Schwierigkeit" value={level} options={TALK_LEVELS.map((l) => ({ value: l.id, label: l.name }))} onChange={setLevel} />
          <p class="section-note">{TALK_LEVELS.find((l) => l.id === level)!.text}</p>

          <h2 class="section-title">So läuft es ab</h2>
          <ol class="how">
            <li>
              <b>Antworten.</b> Schreib, was du sagen würdest{canDictate() ? ', oder sprich es ein' : ''}. Laut mitzusprechen hilft zusätzlich.
            </li>
            <li>
              <b>Vergleichen.</b> Du siehst die Musterantwort und welche Schlüsselbegriffe in deinem Text vorkommen.
            </li>
            <li>
              <b>Einschätzen.</b> Du entscheidest, wie sicher du warst. Was unsicher war, kommt in die Fehlerliste.
            </li>
          </ol>
          <p class="section-note">Hier bewertet keine KI. Das Programm vergleicht Wörter mit dem vorhandenen Stoff, alles auf deinem Gerät.</p>
          {most !== null && most < count && (
            <p class="notice section-gap-sm">
              <IconInfo />
              <span>{most ? `Dieser Stoff gibt ${plural(most, 'offene Frage', 'offene Fragen')} her. Mit mehr Themen werden es mehr.` : 'Aus diesem Stoff lässt sich keine offene Frage mit verlässlicher Musterantwort bilden. Wähl mehr Themen oder ein anderes Material.'}</span>
            </p>
          )}
          {failed && (
            <p class="notice section-gap-sm">
              <IconInfo />
              <span>Die Fragen für dieses Fach konnten nicht geladen werden. Mit Internetverbindung klappt es, danach geht es auch ohne.</span>
            </p>
          )}
          <div class="start-bar">
            {content.ready ? (
              <button class="btn btn-primary btn-lg btn-block" disabled={!pool || !n} onClick={start}>
                {pool ? (n ? `Mit ${plural(n, 'Frage', 'Fragen')} starten` : 'Keine Fragen in diesem Stoff') : failed ? 'Nicht verfügbar' : 'Stoff wird geladen …'}
              </button>
            ) : (
              <button class="btn btn-primary btn-lg btn-block" onClick={() => go(fixRoute(content).route)}>
                {fixRoute(content).label}
              </button>
            )}
          </div>
        </>
      )}
      <Confirm
        open={drop}
        title="Offene Prüfung beenden?"
        text="Fragen, die du schon verglichen hast, stehen dann im Ergebnis. Der Rest entfällt."
        confirm="Beenden"
        onConfirm={() => {
          const done = finishTalk();
          if (done) go({ name: 'oral', step: 'result', id: done.id });
          else toast('Beendet. Es gab noch keine Antwort zum Auswerten.');
        }}
        onClose={() => setDrop(false)}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------- Gespräch

function Gespraech() {
  const t = talks.use((b) => b.running);
  if (!t)
    return (
      <Screen title="Mündlich" back={() => back({ name: 'exams' })} backLabel="Prüfen" class="tone-muendlich">
        <div class="empty">
          <ArtGate />
          <h3>Keine offene mündliche Prüfung</h3>
          <p>Sie ist schon beendet. Eine neue ist schnell eingerichtet.</p>
          <button class="btn btn-primary" onClick={() => go({ name: 'oral' }, true)}>
            Neue einrichten
          </button>
        </div>
      </Screen>
    );
  return <Frage key={t.turns[t.at].q.id} t={t} />;
}

function Frage({ t }: { t: Talk }) {
  const turn = t.turns[t.at];
  const [text, setText] = useState(turn.text);
  const [leave, setLeave] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const answerBox = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const last = t.at === t.turns.length - 1;

  // Tippen soll flüssig bleiben: gespeichert wird kurz nach dem letzten Buchstaben – und sofort beim Verlassen
  const latest = useRef(turn.text);
  const saved = useRef(turn.text);
  const save = () => {
    if (latest.current === saved.current) return;
    saved.current = latest.current;
    say(latest.current);
  };
  const timer = useRef(0);
  const write = (v: string) => {
    latest.current = v;
    setText(v);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 400);
  };
  useEffect(() => {
    addEventListener('pagehide', save);
    return () => {
      removeEventListener('pagehide', save);
      clearTimeout(timer.current);
      save();
    };
  }, []);

  const show = () => {
    clearTimeout(timer.current);
    save();
    reveal();
  };
  useEffect(() => {
    if (turn.shown) top.current?.closest('.screen')?.scrollTo({ top: 0 });
  }, [turn.shown]);
  const next = () => {
    const done = nextTurn();
    if (done) go({ name: 'oral', step: 'result', id: done.id }, true);
    else top.current?.closest('.screen')?.scrollTo({ top: 0 });
  };

  return (
    <div class="screen desk talk tone-muendlich">
      <div class="desk-top" ref={top}>
        <button class="icon-btn" onClick={() => setLeave(true)} aria-label="Mündliche Prüfung unterbrechen">
          <IconX />
        </button>
        <span class="desk-count">
          <b>Frage {t.at + 1}</b> von {t.turns.length}
        </span>
        <span class="desk-clock" aria-hidden="true" />
      </div>
      <div class="desk-lane" aria-hidden="true">
        {t.turns.map((x, i) => (
          <i key={x.q.id} class={`${x.self === 'sicher' ? 'good' : x.self ? 'half' : x.shown ? 'angefangen' : ''}${i === t.at ? ' here' : ''}`} />
        ))}
      </div>
      <div class="desk-body one">
        <article class="desk-item">
          <p class="desk-kind">
            <span class="badge">{OPEN_NAMES[turn.q.kind]}</span>
            <span>{topicLabel(turn.q.topic)}</span>
          </p>
          <h1 id="frage">{turn.q.prompt}</h1>
          {!turn.shown ? (
            <div ref={answerBox}>
              <textarea ref={field} class="field desk-field tall" aria-labelledby="frage" placeholder="Antworte in eigenen Worten, so wie du es sagen würdest" value={text} onInput={(e) => write(e.currentTarget.value)} />
              <Mic text={text} onText={write} />
            </div>
          ) : (
            <>
              <Compare text={turn.text} model={turn.q.model} points={turn.q.points} terms={turn.q.terms} />
              {turn.q.where && <p class="section-note">Steht in deinem Material: {turn.q.where}</p>}
              <ShowPassage of={{ entryId: turn.q.id, topic: turn.q.topic }} />
              <h2 class="section-title">Wie sicher warst du?</h2>
              <SelfButtons value={turn.self} onPick={judge} />
            </>
          )}
        </article>
      </div>
      <div class="desk-bar">
        {!turn.shown ? (
          <>
            {!text.trim() && (
              <button class="btn btn-secondary btn-lg" onClick={show}>
                Weiß ich nicht
              </button>
            )}
            <button class="btn btn-primary btn-lg" disabled={!text.trim()} onClick={show}>
              Vergleichen
            </button>
          </>
        ) : (
          <button class="btn btn-primary btn-lg" disabled={!turn.self} onClick={next}>
            {!turn.self ? 'Erst einschätzen' : last ? 'Zum Ergebnis' : 'Nächste Frage'}
          </button>
        )}
      </div>
      <Sheet open={leave} onClose={() => setLeave(false)} title="Unterbrechen?" class="tone-muendlich">
        <p class="sheet-text">Deine Antworten sind gespeichert. Du kannst später bei dieser Frage weitermachen.</p>
        <div class="stack">
          <button class="btn btn-primary btn-block" data-autofocus onClick={() => setLeave(false)}>
            Weiter antworten
          </button>
          <button
            class="btn btn-secondary btn-block"
            onClick={() => {
              save();
              go({ name: 'exams' }, true);
            }}
          >
            Später fortsetzen
          </button>
          <button
            class="btn btn-plain btn-block"
            onClick={() => {
              const done = finishTalk();
              if (done) go({ name: 'oral', step: 'result', id: done.id }, true);
              else {
                go({ name: 'exams' }, true);
                toast('Beendet. Es gab noch keine Antwort zum Auswerten.');
              }
            }}
          >
            Hier beenden
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/** Spracheingabe. Vor dem ersten Mal steht da, wohin die Aufnahme gehen kann. */
function Mic({ text, onText }: { text: string; onText: (v: string) => void }) {
  const allowed = talks.use((b) => b.dictation);
  const [ask, setAsk] = useState(false);
  const [live, setLive] = useState(false);
  const [maybe, setMaybe] = useState('');
  const [trouble, setTrouble] = useState('');
  const run = useRef<{ stop: () => void } | null>(null);
  const before = useRef('');
  const put = useRef(onText);
  put.current = onText;
  const gone = useRef(false);

  useEffect(
    () => () => {
      gone.current = true;
      run.current?.stop();
    },
    [],
  );

  if (!canDictate()) return <p class="desk-hint">Dieser Browser bietet keine Spracheingabe. Schreiben geht immer.</p>;

  const start = () => {
    setTrouble('');
    setMaybe('');
    before.current = text;
    setLive(true);
    run.current = listen({
      onText: (sure, open) => {
        if (gone.current) return;
        if (sure) put.current(joinSpoken(before.current, sure));
        setMaybe(open);
      },
      onEnd: (why) => {
        run.current = null;
        if (gone.current) return;
        setLive(false);
        setMaybe('');
        setTrouble(why);
      },
    });
  };
  return (
    <>
      <div class="mic-row">
        <button class={`btn btn-secondary mic${live ? ' live' : ''}`} aria-pressed={live ? 'true' : 'false'} onClick={() => (live ? run.current?.stop() : allowed ? start() : setAsk(true))}>
          <IconMic />
          {live ? 'Aufnahme beenden' : 'Sprechen statt schreiben'}
        </button>
        {live && (
          <span class="mic-wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
      {live && <p class="mic-maybe" role="status">{maybe || 'Ich höre zu …'}</p>}
      {trouble && (
        <p class="notice section-gap-sm" role="alert">
          <IconInfo />
          <span>{trouble}</span>
        </p>
      )}
      {!live && !trouble && (
        <p class="desk-hint">
          {allowed ? 'Dein Browser kann die Aufnahme zur Erkennung an seinen Hersteller senden.' : 'Freiwillig. Vor dem ersten Mal erfährst du, was mit der Aufnahme passiert.'}
          {allowed && (
            <>
              {' '}
              <button class="link" onClick={() => allowDictation(false)}>
                Zustimmung zurücknehmen
              </button>
            </>
          )}
        </p>
      )}
      <Sheet open={ask} onClose={() => setAsk(false)} title="Spracheingabe" class="tone-muendlich">
        <p class="sheet-text">
          Die Erkennung übernimmt dein Browser, nicht diese Seite. Viele Browser schicken die Aufnahme dafür über das Internet an ihren Hersteller, zum Beispiel Google oder Apple. Vocab Runner selbst speichert und verschickt keine Aufnahme, nur der erkannte Text landet in deinem Antwortfeld.
        </p>
        <p class="sheet-text">Wenn du das nicht möchtest, schreib einfach. Es fehlt dir dadurch nichts.</p>
        <div class="stack">
          <button
            class="btn btn-primary btn-block"
            onClick={() => {
              allowDictation(true);
              setAsk(false);
              start();
            }}
          >
            Verstanden, Mikrofon benutzen
          </button>
          <button class="btn btn-secondary btn-block" data-autofocus onClick={() => setAsk(false)}>
            Lieber schreiben
          </button>
        </div>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- Ergebnis

function Rueckblick({ id }: { id: string }) {
  const t = talks.use((b) => b.done.find((x) => x.id === id) ?? null);
  if (!t)
    return (
      <Screen title="Ergebnis" back={() => back({ name: 'exams' })} backLabel="Prüfen" class="tone-muendlich">
        <div class="empty">
          <ArtGate />
          <h3>Dieses Ergebnis gibt es nicht mehr</h3>
          <p>Es wurde gelöscht oder liegt auf einem anderen Gerät.</p>
          <button class="btn btn-primary" onClick={() => go({ name: 'exams' }, true)}>
            Zu den Prüfungen
          </button>
        </div>
      </Screen>
    );
  const r = talkResult(t);
  const drop = () => {
    const gone = removeTalk(t.id);
    go({ name: 'exams' }, true);
    if (gone) toast('Ergebnis gelöscht', { label: 'Rückgängig', run: () => restoreTalk(gone) });
  };
  const known = r.relearn.filter((x) => topicName(x));
  return (
    <Screen title="Ergebnis" large={false} back={() => back({ name: 'exams' })} backLabel="Prüfen" class="tone-muendlich">
      <header class="report-head">
        <div class="report-gate">
          <small>sicher</small>
          <b>{r.sure}</b>
        </div>
        <div class="report-main">
          <h1>{r.sure === t.turns.length ? 'Alles sicher' : r.sure >= r.unsure ? 'Gute Grundlage' : 'Da geht noch mehr'}</h1>
          <p class="report-points">
            <b>
              {r.sure} von {plural(t.turns.length, 'Frage', 'Fragen')} sicher
            </b>
          </p>
          <p class="report-sub">
            {subject(t.subject).name}, {t.title}
            <br />
            {whenText(t.endedAt ?? t.startedAt, Date.now())}. Nach deiner eigenen Einschätzung.
          </p>
        </div>
      </header>
      <div class="self-sum" role="img" aria-label={`${r.sure} sicher, ${r.partly} teilweise sicher, ${r.unsure} noch unsicher`}>
        {t.turns.map((x, i) => (
          <i key={i} class={x.self ?? ''} />
        ))}
      </div>

      {known.length > 0 && (
        <>
          <h2 class="section-title">Noch einmal lernen</h2>
          <div class="group">
            {known.map((x) => (
              <div class="row" key={x}>
                <span class="row-main row-title">{topicLabel(x)}</span>
                <button
                  class="btn btn-plain btn-sm"
                  aria-label={`${topicLabel(x)} üben`}
                  onClick={() => {
                    chooseTopic(x);
                    go({ name: 'quiz' });
                  }}
                >
                  Üben
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <div class="report-actions">
        <button class="btn btn-primary btn-block" onClick={() => go({ name: 'oral' }, true)}>
          Neue mündliche Prüfung
        </button>
        {r.sure < t.turns.length && (
          <button class="btn btn-secondary btn-block" onClick={() => go({ name: 'mistakes' })}>
            Zur Fehlerliste
          </button>
        )}
      </div>

      <h2 class="section-title">Deine Antworten</h2>
      <ol class="answers">
        {t.turns.map((x, i) => (
          <Said key={x.q.id} x={x} n={i + 1} />
        ))}
      </ol>
      <button class="btn btn-danger btn-block section-gap" onClick={drop}>
        <IconTrash />
        Ergebnis löschen
      </button>
    </Screen>
  );
}

function Said({ x, n }: { x: Turn; n: number }) {
  const [open, setOpen] = useState(false);
  return (
    <li class={`answer ${x.self === 'sicher' ? 'good' : x.self === 'teilweise' ? 'half' : 'bad'}`}>
      <button class="answer-head" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}>
        <span class="num-gate">{x.self === 'sicher' ? <IconCheck /> : n}</span>
        <span class="row-main">
          <b>{x.q.prompt}</b>
          <small>
            {x.self ? SELF_NAMES[x.self] : 'Nicht eingeschätzt'}
            {x.found.length + x.missing.length ? ` · ${x.found.length} von ${x.found.length + x.missing.length} Begriffen` : ''}
          </small>
        </span>
      </button>
      {open && (
        <div class="answer-body">
          <Compare text={x.text} model={x.q.model} points={x.q.points} terms={x.q.terms} />
        </div>
      )}
    </li>
  );
}
