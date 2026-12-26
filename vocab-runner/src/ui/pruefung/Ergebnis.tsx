// Ergebnis einer Prüfung: Note und Punkte, offene Fragen selbst bewerten, Themen, jede Aufgabe mit Lösung und Erklärung.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { LEFT_OUT } from '../../lernen/erklaeren';
import { subject } from '../../lernen/faecher';
import { chooseTopic, topicLabel, topicName } from '../../lernen/runde';
import { whenText } from '../../lernen/zuletzt';
import type { Place } from '../../lernen/wissen';
import { checkText, kindOf, saidIn, type Item, type Mark, type Reply } from '../../pruefung/aufgaben';
import { GRADE_NAMES } from '../../pruefung/schluessel';
import { again, exams, remove, restore, resultOf, review, type Attempt } from '../../pruefung/versuch';
import { ArtGate } from '../bilder';
import { IconAgain, IconCheck, IconChevron, IconInfo, IconScale, IconTrash, IconX } from '../icons';
import { Screen, Sheet, plural, toast } from '../kit';
import { Explain, useExplainer } from '../parts/Erklaerung';
import { GradeScale, GradeTable, percentText, pointText } from '../parts/Schluessel';
import { Compare, SelfButtons } from '../parts/Selbst';
import type { Explainer } from '../../lernen/wissen';
import { back, go } from '../router';
import { clockText } from './Schreiben';

type Filter = 'alle' | 'falsch' | 'richtig';

export function Ergebnis({ id }: { id: string }) {
  const a = exams.use((b) => b.done.find((x) => x.id === id) ?? null);
  if (!a)
    return (
      <Screen title="Ergebnis" back={() => back({ name: 'exams' })} backLabel="Prüfen" class="tone-pruefung">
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
  return <Report a={a} key={a.id} />;
}

function Report({ a }: { a: Attempt }) {
  const r = useMemo(() => resultOf(a), [a]);
  const [table, setTable] = useState(false);
  const [filter, setFilter] = useState<Filter>('alle');
  const series = exams.use((b) => b.done.filter((x) => x.series === a.series).length);
  const attempts = exams.get().done.filter((x) => x.series === a.series).sort((x, y) => x.no - y.no);
  const places = useMemo(() => a.items.map((i): Place => ({ subject: a.subject, topic: i.parts[0].topic, ...(i.parts[0].listId ? { listId: i.parts[0].listId } : {}) })), [a.id]);
  const run = useExplainer(places);
  const open = a.items.flatMap((it, i) => (it.kind === 'offen' && r.marks[i].pending ? [{ it, i }] : []));
  // Was beim Öffnen noch zu bewerten war, bleibt oben stehen, bis alles bewertet ist
  const [judged, setJudged] = useState<string[]>([]);
  const list = a.items.map((it, i) => ({ it, i, m: r.marks[i] })).filter(({ m }) => (filter === 'alle' ? true : filter === 'falsch' ? m.points < m.max : m.points >= m.max));
  const wrong = a.items.length - r.right;
  const weak = r.topics.filter((t) => t.points / t.max < 0.75);
  const maths = a.subject === 'mathe';

  useEffect(() => {
    if (a.timeUp) toast('Die Zeit war um. Gewertet ist alles, was bis dahin da stand.');
  }, []);

  const drop = () => {
    const gone = remove(a.id);
    go({ name: 'exams' }, true);
    if (gone) toast('Ergebnis gelöscht', { label: 'Rückgängig', run: () => restore(gone) });
  };

  return (
    <Screen title="Ergebnis" large={false} back={() => back({ name: 'exams' })} backLabel="Prüfen" class="tone-pruefung">
      <header class="report-head">
        <div class={`report-gate${r.pending ? ' wait' : ''}`} aria-label={r.pending ? 'Note steht noch aus' : `Note ${r.grade}, ${GRADE_NAMES[r.grade]}`}>
          <small>{r.pending ? 'vorläufig' : 'Note'}</small>
          <b>{r.pending ? '–' : r.grade}</b>
        </div>
        <div class="report-main">
          <h1>{r.pending ? 'Fast fertig' : r.grade <= 4 ? cap(GRADE_NAMES[r.grade]) : 'Das wird noch'}</h1>
          <p class="report-points">
            <b>
              {pointText(r.points)} von {pointText(r.max)} Punkten
            </b>
            <span>{percentText(r.percent)} %</span>
          </p>
          <p class="report-sub">
            {subject(a.subject).name}, {a.title}
            <br />
            {whenText(a.endedAt ?? a.startedAt, Date.now())}, {a.limit ? `${clockText(Math.min(a.used, a.limit))} von ${clockText(a.limit)}` : `${clockText(a.used)} gebraucht`}
            {a.timeUp ? ', Zeit abgelaufen' : ''}
          </p>
        </div>
      </header>

      {!!open.length && (
        <section class="judge">
          <h2 class="section-title">{plural(r.pending, 'offene Frage', 'offene Fragen')} selbst bewerten</h2>
          <p class="section-note above">Ob ein freier Text stimmt, kann das Programm nicht entscheiden. Vergleich mit der Musterantwort und vergib die Punkte ehrlich, dann steht die Note fest.</p>
          {open.map(({ it, i }) =>
            it.kind === 'offen' ? (
              <article class="panel" key={it.id}>
                <h3>
                  {i + 1}. {it.prompt}
                </h3>
                <Compare text={a.replies[it.id]?.text ?? ''} model={it.model} terms={it.terms} />
                <SelfButtons
                  points={it.points}
                  onPick={(self) => {
                    setJudged([...judged, it.id]);
                    review(a.id, it.id, { self });
                  }}
                />
              </article>
            ) : null,
          )}
        </section>
      )}

      {!r.pending && (
        <>
          <button class="panel scale-panel" onClick={() => setTable(true)} aria-label="Notenschlüssel ansehen">
            <GradeScale of={a.key} at={r.percent} grade={r.grade} />
            <span class="scale-note">
              <IconScale />
              {a.key.name}: Note {r.grade} {r.grade < 6 ? `ab ${percentText(a.key.from[r.grade - 1])} %` : `unter ${percentText(a.key.from[4])} %`}
              <IconChevron />
            </span>
          </button>
          <div class="report-actions">
            {wrong > 0 && (
              <button class="btn btn-primary btn-block" onClick={() => go({ name: 'mistakes' })}>
                <IconAgain />
                Fehler üben
              </button>
            )}
            <button
              class={`btn ${wrong ? 'btn-secondary' : 'btn-primary'} btn-block`}
              onClick={() => {
                if (exams.get().running) return toast('Es ist noch eine andere Prüfung offen. Schließ sie zuerst ab.', { label: 'Öffnen', run: () => go({ name: 'exam', step: 'run' }) });
                again(a);
                go({ name: 'exam', step: 'run' });
              }}
            >
              Noch einmal schreiben
            </button>
          </div>
        </>
      )}

      {series > 1 && (
        <>
          <h2 class="section-title">Deine Versuche</h2>
          <div class="tries">
            {attempts.map((x) => {
              const y = resultOf(x);
              return (
                <button key={x.id} class={x.id === a.id ? 'on' : ''} aria-current={x.id === a.id ? 'true' : undefined} onClick={() => x.id !== a.id && go({ name: 'exam', step: 'result', id: x.id }, true)}>
                  <small>{x.no}. Versuch</small>
                  <b>{y.pending ? 'offen' : `${percentText(y.percent)} %`}</b>
                  <span class="lane">
                    <i style={`transform:scaleX(${y.percent / 100})`} />
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <h2 class="section-title">Themen</h2>
      <div class="group topics">
        {r.topics.map((t) => {
          const share = t.points / t.max;
          const known = !!topicName(t.id);
          return (
            <div class="row" key={t.id}>
              <span class="row-main">
                <span class="topic-line">
                  <span class="row-title">{topicLabel(t.id)}</span>
                  <span class="row-value">
                    {pointText(t.points)} / {pointText(t.max)}
                  </span>
                </span>
                <span class={`lane${share >= 0.75 ? ' good' : ''}`}>
                  <i style={`transform:scaleX(${share})`} />
                </span>
              </span>
              {share < 0.75 && known && (
                <button
                  class="btn btn-plain btn-sm"
                  onClick={() => {
                    chooseTopic(t.id);
                    go({ name: 'quiz' });
                  }}
                  aria-label={`${topicLabel(t.id)} üben`}
                >
                  Üben
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!r.pending && (
        <p class="section-note">{weak.length ? `Am meisten bringt dir jetzt: ${weak.slice(0, 2).map((t) => topicLabel(t.id)).join(' und ')}.` : 'Alle Themen sitzen. Mit einer höheren Schwierigkeit kannst du weitergehen.'}</p>
      )}

      <div class="list-head">
        <h2 class="section-title">Aufgaben</h2>
        <div class="filters" role="group" aria-label="Aufgaben filtern">
          {(
            [
              ['alle', `Alle ${a.items.length}`],
              ['falsch', `Mit Fehlern ${wrong}`],
              ['richtig', `Richtig ${r.right}`],
            ] as [Filter, string][]
          ).map(([f, label]) => (
            <button key={f} aria-pressed={filter === f ? 'true' : 'false'} onClick={() => setFilter(f)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        <ol class="answers">
          {list.map(({ it, i, m }) => (
            <Row key={it.id} n={i + 1} it={it} m={m} r={a.replies[it.id]} run={run} place={places[i]} plain={maths} onAccept={(accepted) => review(a.id, it.id, { accepted })} onSelf={(self) => review(a.id, it.id, { self })} />
          ))}
        </ol>
      ) : (
        <p class="section-note">{filter === 'falsch' ? 'Keine Aufgabe mit Fehlern.' : 'Hier steht noch keine Aufgabe.'}</p>
      )}

      <button class="btn btn-danger btn-block section-gap" onClick={drop}>
        <IconTrash />
        Ergebnis löschen
      </button>

      <Sheet open={table} onClose={() => setTable(false)} title="So entsteht die Note" class="tone-pruefung">
        <p class="sheet-text">
          {pointText(r.points)} von {pointText(r.max)} Punkten sind {percentText(r.percent)} %. Nach dem Schlüssel „{a.key.name}“, der bei der Abgabe galt, ist das die Note {r.grade}.
        </p>
        <GradeTable of={a.key} max={r.max} grade={r.grade} />
        <p class="section-note">Ein Beispiel, kein offizieller Maßstab. Den Schlüssel für neue Prüfungen stellst du beim Einrichten ein.</p>
      </Sheet>
    </Screen>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Row(p: { n: number; it: Item; m: Mark; r: Reply | undefined; run: Explainer | null; place: Place; plain: boolean; onAccept: (on: boolean) => void; onSelf: (s: 'sicher' | 'teilweise' | 'unsicher') => void }) {
  const { it, m } = p;
  const state = m.pending ? 'wait' : m.points >= m.max ? 'good' : m.points > 0 ? 'half' : 'bad';
  const [open, setOpen] = useState(false);
  const empty = m.parts.every((x) => x === null) && !m.pending;
  return (
    <li class={`answer ${state}`}>
      <button class="answer-head" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}>
        <span class="num-gate">{state === 'good' ? <IconCheck /> : state === 'bad' ? <IconX /> : p.n}</span>
        <span class="row-main">
          <b>
            {p.n}. {it.prompt}
          </b>
          <small>
            {kindOf(it.kind).name}
            {empty ? ' · nicht beantwortet' : ''}
          </small>
        </span>
        <span class="answer-points">
          {m.pending ? '?' : pointText(m.points)}/{pointText(m.max)}
        </span>
      </button>
      {open && (
        <div class="answer-body">
          <Details {...p} />
        </div>
      )}
    </li>
  );
}

function Details({ it, m, r, run, place, onAccept, onSelf }: Parameters<typeof Row>[0]) {
  const said = saidIn(it, r);
  if (it.kind === 'offen')
    return (
      <>
        <Compare text={r?.text ?? ''} model={it.model} terms={it.terms} />
        {r?.text?.trim() && <SelfButtons value={r.self} points={it.points} onPick={onSelf} />}
      </>
    );
  if (it.kind === 'mehrfach')
    return (
      <>
        <ul class="checks">
          {it.statements.map((s, i) => {
            const on = (r?.pick ?? []).includes(i);
            return (
              <li key={i} class={s.right === on ? 'good' : 'bad'}>
                {s.right === on ? <IconCheck /> : <IconX />}
                <span>
                  {s.text}
                  <small>
                    {s.right ? 'Stimmt' : 'Stimmt nicht'}
                    {s.right === on ? '' : on ? ', war aber angekreuzt' : ', war aber nicht angekreuzt'}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
        {it.parts.map((x, i) => m.parts[i] === false && <PartNote key={i} part={x} said={said[i]} run={run} place={place} />)}
      </>
    );
  const many = it.parts.length > 1;
  return (
    <>
      {it.parts.map((x, i) => {
        const ok = m.parts[i];
        const label = it.kind === 'zuordnen' ? it.left[i] : it.kind === 'luecke' ? `${it.sentences[i].before}…${it.sentences[i].after}` : it.prompt;
        const right = it.kind === 'zuordnen' ? it.right[it.pairs[i]] : it.kind === 'luecke' ? it.bank[it.sentences[i].solution] : it.kind === 'kurz' ? it.solutions[0] : x.answer;
        return (
          <div class={`part ${ok ? 'good' : 'bad'}`} key={i}>
            {many && <p class="part-label">{label}</p>}
            <dl>
              {!ok && (
                <div class="said">
                  <dt>Deine Antwort</dt>
                  <dd>{said[i] || 'keine'}</dd>
                </div>
              )}
              <div class="right">
                <dt>Richtig</dt>
                <dd>{right}</dd>
              </div>
            </dl>
            {it.kind === 'kurz' && r?.text?.trim() && (ok === false || r.accepted || checkText(it, r.text) === 'tippfehler') && (
              <div class="accept">
                <p>
                  <IconInfo />
                  <span>{r.accepted ? 'Von dir als richtig anerkannt.' : checkText(it, r.text) === 'tippfehler' ? `Du hast „${r.text.trim()}“ geschrieben. Wegen des Tippfehlers zählt es halb.` : 'Das Programm vergleicht nur die Schreibweise. Meinst du dasselbe mit anderen Worten?'}</span>
                </p>
                <button class="btn btn-secondary btn-sm" onClick={() => onAccept(!r.accepted)}>
                  {r.accepted ? 'Doch nicht anerkennen' : 'Als richtig anerkennen'}
                </button>
              </div>
            )}
            {!(many && ok) && <Explain run={run} place={place} chosen={!ok} asked={{ ...x, entryId: x.id, correctAnswer: x.answer, chosen: ok ? x.answer : said[i] }} />}
          </div>
        );
      })}
    </>
  );
}

const PartNote = ({ part, said, run, place }: { part: Item['parts'][number]; said: string; run: Explainer | null; place: Place }) => (
  <div class="part bad">
    <p class="part-label">
      {part.prompt}: <b>{part.answer}</b>
    </p>
    <Explain run={run} place={place} chosen={!!said && said !== LEFT_OUT} asked={{ ...part, entryId: part.id, correctAnswer: part.answer, chosen: said }} />
  </div>
);
