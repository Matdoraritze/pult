// Fehlerliste: was dran ist, was wartet, was sitzt. Jede Frage lässt sich aufklappen, üben oder entfernen.
import '../lernseiten.css';
import { useMemo, useState } from 'preact/hooks';
import { subject } from '../../lernen/faecher';
import { ORIGIN_NAMES, RIGHT_TO_LEARN, dueMistakes, dueText, isDue, mistakes, removeMistakes, restoreMistakes, type Mistake } from '../../lernen/fehler';
import { topicLabel } from '../../lernen/runde';
import type { Explainer, Place } from '../../lernen/wissen';
import type { SubjectId } from '../../lernen/typen';
import { ArtGate } from '../bilder';
import { IconAgain, IconTrash } from '../icons';
import { Confirm, Screen, plural, toast } from '../kit';
import { Explain, useExplainer } from '../parts/Erklaerung';
import { Marked } from '../parts/Erklaerung';
import { ShowPassage } from '../parts/Textstelle';
import { practise } from '../lernseiten';
import { go, wayBack } from '../router';

const STEP = 20;
const placeOf = (m: Mistake): Place => ({ subject: m.subject, topic: m.topic, ...(m.listId ? { listId: m.listId } : {}) });

export default function Fehler() {
  const items = mistakes.use((b) => b.items);
  const [only, setOnly] = useState<SubjectId | ''>('');
  const [clear, setClear] = useState(false);
  const now = Date.now();
  const subjects = [...new Set(items.map((m) => m.subject))];
  const at = only && subjects.includes(only) ? only : '';
  const shown = at ? items.filter((m) => m.subject === at) : items;
  const due = dueMistakes(shown, now);
  const later = shown.filter((m) => !m.done && !isDue(m, now)).sort((a, b) => a.due - b.due);
  const done = shown.filter((m) => m.done).sort((a, b) => (b.done ?? 0) - (a.done ?? 0));
  const start = (list: Mistake[]) => {
    practise(list.map((m) => m.key));
    go({ name: 'quiz', from: 'mistakes' });
  };
  const drop = (list: Mistake[]) => {
    const gone = removeMistakes(list.map((m) => m.key));
    if (gone.length) toast(gone.length === 1 ? 'Aus der Liste entfernt' : `${plural(gone.length, 'Eintrag', 'Einträge')} entfernt`, { label: 'Rückgängig', run: () => restoreMistakes(gone) });
  };

  return (
    <Screen title="Fehlerliste" {...wayBack({ name: 'exams' }, { name: 'home' }, { name: 'stats' })} class={`tone-fehler${due.length ? ' has-bar' : ''}`}>
      {!items.length ? (
        <div class="empty">
          <ArtGate />
          <h3>Noch keine Fehler gesammelt</h3>
          <p>Was im Runner, im Quiz oder in einer Prüfung danebengeht, landet hier. So übst du gezielt, was noch nicht sitzt.</p>
          <button
            class="btn btn-primary"
            onClick={() => {
              practise(null);
              go({ name: 'quiz' });
            }}
          >
            Quiz starten
          </button>
        </div>
      ) : (
        <>
          <p class="subtitle">
            Eine Frage gilt als gelernt, wenn du sie an {RIGHT_TO_LEARN} verschiedenen Tagen richtig hast. Einen Termin kannst du nicht verpassen: Sie wartet einfach.
          </p>
          {subjects.length > 1 && (
            <div class="filters" role="group" aria-label="Nach Fach filtern">
              <button aria-pressed={!at ? 'true' : 'false'} onClick={() => setOnly('')}>
                Alle {items.length}
              </button>
              {subjects.map((s) => (
                <button key={s} aria-pressed={at === s ? 'true' : 'false'} onClick={() => setOnly(s)}>
                  {subject(s).name} {items.filter((m) => m.subject === s).length}
                </button>
              ))}
            </div>
          )}
          <Part title="Jetzt dran" list={due} now={now} onPractise={start} onDrop={drop} empty={later.length ? `Gerade ist nichts dran. Die nächste Frage kommt ${dueText(later[0], now).replace(' wieder', '')}.` : 'Gerade ist nichts dran.'} />
          <Part title="Kommt später wieder" list={later} now={now} onPractise={start} onDrop={drop} />
          <Part title="Gelernt" list={done} now={now} onPractise={start} onDrop={drop} />
          <button class="btn btn-danger btn-block section-gap" onClick={() => setClear(true)}>
            <IconTrash />
            {at ? `${subject(at).name} aus der Liste entfernen` : 'Fehlerliste leeren'}
          </button>
          {due.length > 0 && (
            <div class="start-bar">
              <button class="btn btn-primary btn-lg btn-block" onClick={() => start(due)}>
                <IconAgain />
                {due.length > 10 ? `10 von ${due.length} üben` : `${plural(due.length, 'Frage', 'Fragen')} üben`}
              </button>
            </div>
          )}
        </>
      )}
      <Confirm open={clear} title={at ? `Alle Fehler aus ${subject(at).name} entfernen?` : 'Fehlerliste leeren?'} text={`${plural(shown.length, 'Eintrag verschwindet', 'Einträge verschwinden')}. Dein Lernstand in den Fächern bleibt erhalten.`} confirm="Entfernen" danger onConfirm={() => drop(shown)} onClose={() => setClear(false)} />
    </Screen>
  );
}

function Part({ title, list, now, empty, onPractise, onDrop }: { title: string; list: Mistake[]; now: number; empty?: string; onPractise: (l: Mistake[]) => void; onDrop: (l: Mistake[]) => void }) {
  const [max, setMax] = useState(STEP);
  const some = list.slice(0, max);
  const places = useMemo(() => some.map(placeOf), [some.map((m) => m.key).join()]);
  const run = useExplainer(places);
  if (!list.length && !empty) return null;
  return (
    <>
      <h2 class="section-title">
        {title}
        {list.length > 0 && <span class="count">{list.length}</span>}
      </h2>
      {!list.length && <p class="section-note">{empty}</p>}
      <ul class="answers">
        {some.map((m) => (
          <Entry key={m.key} m={m} now={now} run={run} onPractise={() => onPractise([m])} onDrop={() => onDrop([m])} />
        ))}
      </ul>
      {list.length > max && (
        <button class="btn btn-secondary btn-block section-gap-sm" onClick={() => setMax(max + STEP)}>
          {list.length - max} weitere zeigen
        </button>
      )}
    </>
  );
}

function Entry({ m, now, run, onPractise, onDrop }: { m: Mistake; now: number; run: Explainer | null; onPractise: () => void; onDrop: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li class={`answer ${m.done ? 'good' : isDue(m, now) ? 'bad' : 'half'}`}>
      <button class="answer-head" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}>
        <span class="steps" role="img" aria-label={`${m.right} von ${RIGHT_TO_LEARN} Wiederholungen richtig`}>
          {Array.from({ length: RIGHT_TO_LEARN }, (_, i) => (
            <i key={i} class={i < m.right || m.done ? 'on' : ''} />
          ))}
        </span>
        <span class="row-main">
          <b>{m.prompt}</b>
          <small>
            {topicLabel(m.topic)} · {plural(m.count, 'Fehler', 'Fehler')}
            {m.done || isDue(m, now) ? '' : ` · ${dueText(m, now)}`}
          </small>
        </span>
      </button>
      {open && (
        <div class="answer-body">
          {m.caption && <p class="part-label">{m.caption}</p>}
          <dl class="part">
            {m.chosen && (
              <div class="said">
                <dt>Zuletzt deine Antwort</dt>
                <dd>{m.chosen}</dd>
              </div>
            )}
            <div class="right">
              <dt>{m.open ? 'Musterantwort' : 'Richtig'}</dt>
              <dd>{m.open ? <Marked text={m.answer} terms={m.open} /> : m.answer}</dd>
            </div>
          </dl>
          {!m.open && <Explain run={run} place={placeOf(m)} asked={{ caption: m.caption, prompt: m.prompt, correctAnswer: m.answer, chosen: m.chosen, options: [m.answer, ...m.wrong], explain: m.explain, source: m.source, where: m.where, entryId: m.entryId, asked: m.asked }} chosen={!!m.chosen} />}
          {m.open && <ShowPassage of={{ entryId: m.entryId, topic: m.topic }} />}
          <p class="section-note">Kam aus: {ORIGIN_NAMES[m.from]}</p>
          <div class="draft-actions">
            <button class="btn btn-secondary btn-sm" onClick={onPractise}>
              <IconAgain />
              Üben
            </button>
            <button class="btn btn-plain btn-sm" onClick={onDrop}>
              Entfernen
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
