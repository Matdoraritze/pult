// Duell: einrichten, Gerät weitergeben oder Link teilen, vergleichen. Läuft ganz ohne Server.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { DUEL_QUESTIONS } from '../../modi/modi';
import { decodeDuel, encodeDuel, winner, type Duel } from '../../modi/duell';
import { currentDuel, setDuel } from '../../modi/plan';
import { drawQuestions } from '../../lernen/runde';
import type { QuestionMeta } from '../../lernen/quelle';
import { subject } from '../../lernen/faecher';
import { useStore } from '../../vocab/store';
import { IconCheck, IconChevron, IconInfo, IconPlay, IconShare, IconX } from '../icons';
import { Screen, Segmented, num, toast } from '../kit';
import { noQuestions } from '../parts/Nachladen';
import { useContent, fixRoute } from '../parts/Start';
import { question } from '../play/Auswertung';
import { back, go, wayBack } from '../router';
import { ModeTile, SubjectTile } from '../symbole';
import type { EngineState } from './Home';

const NAMES_KEY = 'vocab-runner-duell';
function loadNames(): [string, string] {
  try {
    const n = JSON.parse(localStorage.getItem(NAMES_KEY) ?? '');
    if (Array.isArray(n)) return [String(n[0] ?? '').slice(0, 20), String(n[1] ?? '').slice(0, 20)];
  } catch {
    /* noch keine Namen */
  }
  return ['', ''];
}
function saveNames(n: [string, string]) {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(n));
  } catch {
    /* dann eben nur für jetzt */
  }
}

const linkTo = (d: Duel) => `${location.origin}${location.pathname}#/duell/${encodeDuel(d)}`;

export function DuelScreen({ code, engineState }: { code?: string; engineState: EngineState }) {
  const [duel, set] = useState<Duel | null>(() => (code ? null : currentDuel()));
  const [broken, setBroken] = useState(false);
  // Link geöffnet: Duell daraus lesen und die lange Adresse gleich wieder aufräumen
  useEffect(() => {
    if (!code) return;
    const d = decodeDuel(code);
    if (!d) {
      setBroken(true);
      return;
    }
    d.names[1] ||= loadNames()[0];
    setDuel(d);
    set(d);
    history.replaceState(null, '', '#/duell');
  }, [code]);
  const update = (d: Duel | null) => {
    setDuel(d);
    set(d);
  };
  const ready = engineState === 'ready';

  return (
    <Screen title="Duell" {...wayBack({ name: 'home' }, { name: 'modes' }, 'learn', 'material')}>
      {broken ? (
        <div class="material-hero">
          <IconInfo />
          <h3>Dieser Duell-Link ist unvollständig</h3>
          <p>Vermutlich wurde er beim Verschicken abgeschnitten. Lass ihn dir noch einmal schicken – am besten mit „Teilen“ statt abgetippt.</p>
          <button
            class="btn btn-secondary"
            onClick={() => {
              setBroken(false);
              go({ name: 'duel' }, true);
            }}
          >
            Eigenes Duell starten
          </button>
        </div>
      ) : !duel ? (
        <Setup onReady={update} ready={ready} />
      ) : duel.runs[0] && duel.runs[1] ? (
        <Result d={duel} onNew={() => update(null)} />
      ) : (
        <Turn d={duel} ready={ready} onChange={update} onCancel={() => update(null)} />
      )}
    </Screen>
  );
}

function Setup({ onReady, ready }: { onReady: (d: Duel) => void; ready: boolean }) {
  const content = useContent();
  const { choice, worlds } = useStore((s) => s.profile);
  const [names, setNames] = useState<[string, string]>(loadNames);
  const [remote, setRemote] = useState(false);
  const [busy, setBusy] = useState(false);
  const s = subject(content.subject);

  const start = async () => {
    setBusy(true);
    const questions = await drawQuestions(content, DUEL_QUESTIONS, choice.level).catch(noQuestions);
    setBusy(false);
    if (!questions) return;
    if (questions.length < 3) {
      toast('Für ein Duell braucht es mindestens drei verschiedene Fragen');
      return;
    }
    const n: [string, string] = [names[0].trim() || (remote ? 'Du' : 'Spieler 1'), remote ? '' : names[1].trim() || 'Spieler 2'];
    saveNames([names[0].trim(), names[1].trim()]);
    const world = worlds.includes(choice.world) ? choice.world : 'stadt';
    onReady({ subject: content.subject, title: content.title, world, seed: Math.floor(Math.random() * 2 ** 31), questions, names: n, runs: [null, null], remote, mine: true, turn: 0 });
    go({ name: 'play', what: { kind: 'duel' } });
  };

  return (
    <>
      <div class="duel-hero">
        <ModeTile id="duell" size={60} />
        <p>Beide laufen dieselbe Strecke mit denselben {DUEL_QUESTIONS} Fragen. Mehr richtige Antworten gewinnen, bei Gleichstand zählen die Punkte.</p>
      </div>
      <Segmented
        label="Wie spielt ihr?"
        value={remote ? 'link' : 'hier'}
        options={[
          { value: 'hier', label: 'Am selben Gerät' },
          { value: 'link', label: 'Über einen Link' },
        ]}
        onChange={(v) => setRemote(v === 'link')}
      />
      <p class="section-note">{remote ? 'Du läufst zuerst. Danach bekommst du einen Link zum Verschicken – darin stecken die Fragen, die Strecke und dein Ergebnis.' : 'Erst läuft die eine Person, dann gebt ihr das Gerät weiter.'}</p>

      <h2 class="section-title">{remote ? 'Dein Name' : 'Wer spielt?'}</h2>
      <div class="duel-names">
        <input class="field" aria-label={remote ? 'Dein Name' : 'Name der ersten Person'} placeholder={remote ? 'Dein Name' : 'Spieler 1'} maxLength={20} value={names[0]} autoComplete="off" onInput={(e) => setNames([(e.currentTarget as HTMLInputElement).value, names[1]])} />
        {!remote && <input class="field" aria-label="Name der zweiten Person" placeholder="Spieler 2" maxLength={20} value={names[1]} autoComplete="off" onInput={(e) => setNames([names[0], (e.currentTarget as HTMLInputElement).value])} />}
      </div>

      <h2 class="section-title">Fragen aus</h2>
      <div class="group">
        <button class="row" onClick={() => go({ name: 'learn', subject: content.subject })}>
          <SubjectTile id={content.subject} size={36} />
          <span class="row-main">
            <span class="row-title">{s.name}</span>
            <span class="row-sub">{content.title}</span>
          </span>
          <IconChevron />
        </button>
      </div>
      {content.ready ? (
        <button class="btn btn-primary btn-lg btn-block section-gap play-btn" disabled={!ready || busy} onClick={() => void start()}>
          <IconPlay />
          {ready ? 'Erster Lauf' : 'Wird geladen …'}
        </button>
      ) : (
        <button class="btn btn-primary btn-lg btn-block section-gap" onClick={() => go(fixRoute(content).route)}>
          {fixRoute(content).label}
        </button>
      )}
    </>
  );
}

/** Zwischen den Läufen: weitergeben, teilen oder die Herausforderung annehmen */
function Turn({ d, ready, onChange, onCancel }: { d: Duel; ready: boolean; onChange: (d: Duel) => void; onCancel: () => void }) {
  const first = d.runs[0];
  const invited = d.remote && !d.mine;
  const [name, setName] = useState(d.names[1]);
  const begin = () => go({ name: 'play', what: { kind: 'duel' } });

  if (!first)
    return (
      <div class="duel-hero">
        <ModeTile id="duell" size={60} />
        <h2>{d.names[0]} ist dran</h2>
        <p>{d.questions.length} Fragen aus „{d.title}“ warten.</p>
        <button class="btn btn-primary btn-lg btn-block" disabled={!ready} onClick={begin}>
          <IconPlay />
          Lauf starten
        </button>
        <button class="btn btn-plain btn-block" onClick={onCancel}>
          Duell verwerfen
        </button>
      </div>
    );

  if (d.remote && !invited)
    return (
      <div class="duel-hero">
        <ScoreCard name={first.name} run={first} total={d.questions.length} />
        <h2>Jetzt fordere jemanden heraus</h2>
        <p>Der Link enthält alle Fragen und dein Ergebnis. Wer ihn öffnet, läuft dieselbe Strecke und sieht danach, wer gewonnen hat.</p>
        <ShareButton d={d} text={`${first.name} fordert dich zum Duell heraus: ${d.questions.length} Fragen aus „${d.title}“.`} label="Link teilen" />
        <button class="btn btn-plain btn-block" onClick={onCancel}>
          Neues Duell
        </button>
      </div>
    );

  return (
    <div class="duel-hero">
      <ModeTile id="duell" size={60} />
      <h2>{invited ? `${first.name} fordert dich heraus` : `${d.names[1]} ist dran`}</h2>
      <p>
        {invited
          ? `${d.questions.length} Fragen aus „${d.title}“, dieselbe Strecke. Das Ergebnis von ${first.name} siehst du nach deinem Lauf.`
          : `Gib das Gerät weiter. Das Ergebnis von ${first.name} bleibt bis zum Schluss geheim.`}
      </p>
      {invited && <input class="field" aria-label="Dein Name" placeholder="Dein Name" maxLength={20} value={name} autoComplete="off" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />}
      <button
        class="btn btn-primary btn-lg btn-block play-btn"
        disabled={!ready}
        onClick={() => {
          if (invited) {
            const mine = name.trim() || 'Du';
            saveNames([name.trim(), loadNames()[1]]);
            onChange({ ...d, names: [d.names[0], mine] });
          }
          begin();
        }}
      >
        <IconPlay />
        {ready ? (invited ? 'Herausforderung annehmen' : 'Lauf starten') : 'Wird geladen …'}
      </button>
      <button class="btn btn-plain btn-block" onClick={onCancel}>
        {invited ? 'Lieber nicht' : 'Duell verwerfen'}
      </button>
    </div>
  );
}

function ScoreCard({ name, run, total, win }: { name: string; run: NonNullable<Duel['runs'][0]>; total: number; win?: boolean }) {
  return (
    <div class={`score-card${win ? ' win' : ''}`}>
      {win && <span class="badge">Gewonnen</span>}
      <b>{name}</b>
      <span class="score-big">
        {run.correct}
        <small>/{total}</small>
      </span>
      <span class="muted tabular">{num(run.score)} Punkte</span>
    </div>
  );
}

function ShareButton({ d, text, label }: { d: Duel; text: string; label: string }) {
  const url = useMemo(() => linkTo(d), [d]);
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Vocab Runner – Duell', text, url });
        return;
      }
    } catch (err) {
      // abgebrochen: nichts tun; nicht erlaubt: Link kopieren
      if ((err as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('Link kopiert – jetzt verschicken');
    } catch {
      setShown(true);
    }
  };
  const [shown, setShown] = useState(false);
  return (
    <>
      <button class="btn btn-primary btn-lg btn-block" onClick={() => void share()}>
        <IconShare />
        {label}
      </button>
      {shown && <textarea class="field duel-link" readOnly value={url} aria-label="Link zum Kopieren" onFocus={(e) => (e.currentTarget as HTMLTextAreaElement).select()} />}
    </>
  );
}

function Result({ d, onNew }: { d: Duel; onNew: () => void }) {
  const [a, b] = d.runs as [NonNullable<Duel['runs'][0]>, NonNullable<Duel['runs'][1]>];
  const w = winner(a, b);
  const names = [a.name, b.name];
  const mark = (run: typeof a, i: number) => {
    const c = run.chosen[i];
    return c === undefined || c === '-' ? null : Number(c) === d.questions[i].correctIndex;
  };
  return (
    <>
      <div class="duel-result">
        <ScoreCard name={names[0]} run={a} total={d.questions.length} win={w === 0} />
        <span class="versus">:</span>
        <ScoreCard name={names[1]} run={b} total={d.questions.length} win={w === 1} />
      </div>
      <p class="duel-verdict">{w === null ? 'Unentschieden – genau gleich gut!' : a.correct === b.correct ? `Gleich viele richtig. ${names[w]} gewinnt nach Punkten.` : `${names[w]} gewinnt.`}</p>
      {d.remote && !d.mine && <ShareButton d={d} text={`Duell „${d.title}“: ${names[0]} ${a.correct} – ${names[1]} ${b.correct}. Hier ist der Vergleich.`} label={`Ergebnis an ${names[0]} schicken`} />}
      <h2 class="section-title">Frage für Frage</h2>
      <ul class="answer-list duel-answers">
        {d.questions.map((q, i) => {
          const full = (q.meta as QuestionMeta).full;
          return (
            <li key={i}>
              <Mark ok={mark(a, i)} />
              <span class="pair">
                <span class="a-question">{question(q.caption, q.prompt)}</span>
                <span class="a-answer">{full[q.correctIndex]}</span>
              </span>
              <Mark ok={mark(b, i)} />
            </li>
          );
        })}
      </ul>
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={() => back({ name: 'home' })}>
          Fertig
        </button>
        <button class="btn btn-primary" onClick={onNew}>
          Neues Duell
        </button>
      </div>
    </>
  );
}

const Mark = ({ ok }: { ok: boolean | null }) => (ok === null ? <span class="mark">–</span> : ok ? <IconCheck class="mark ok" /> : <IconX class="mark no" />);
