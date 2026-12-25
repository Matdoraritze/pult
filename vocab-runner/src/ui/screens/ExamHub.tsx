// Prüfen: Einstieg in Prüfung, mündliche Prüfung, Quiz und Fehlerliste, darunter alle Ergebnisse, auch die der Tests im Lauf.
import { useState } from 'preact/hooks';
import { whenText } from '../../lernen/zuletzt';
import { GRADE_NAMES } from '../../pruefung/schluessel';
import { exams, resultOf } from '../../pruefung/versuch';
import { talkResult, talks } from '../../pruefung/muendlich';
import { useStore } from '../../vocab/store';
import { isRunnerTest } from '../../vocab/types';
import { IconChevron, IconSpeak } from '../icons';
import { Screen, num } from '../kit';
import { Areas } from '../parts/Kacheln';
import { go } from '../router';

const SHOWN = 6;

type Kind = 'exam' | 'talk' | 'test';
const KINDS: readonly { id: Kind; name: string }[] = [
  { id: 'exam', name: 'Prüfungen' },
  { id: 'talk', name: 'Mündlich' },
  { id: 'test', name: 'Tests im Lauf' },
];

export function ExamHub() {
  const done = exams.use((b) => b.done);
  const spoken = talks.use((b) => b.done);
  const listed = useStore((s) => s.profile.exams);
  const [all, setAll] = useState(false);
  const [only, setOnly] = useState<Kind | null>(null);
  const now = Date.now();
  const every = [
    ...done.map((exam) => ({ kind: 'exam' as const, at: exam.endedAt ?? exam.startedAt, exam })),
    ...spoken.map((talk) => ({ kind: 'talk' as const, at: talk.endedAt ?? talk.startedAt, talk })),
    ...listed.filter(isRunnerTest).map((test) => ({ kind: 'test' as const, at: test.at, test })),
  ].sort((a, b) => b.at - a.at);
  const kinds = KINDS.filter((k) => every.some((r) => r.kind === k.id));
  const rows = every.filter((r) => !only || r.kind === only);
  return (
    <Screen title="Prüfen">
      <p class="subtitle">Zeig dir selbst, was sitzt und was noch nicht.</p>
      <Areas />
      <h2 class="section-title">Ergebnisse</h2>
      {every.length > SHOWN && kinds.length > 1 && (
        <div class="filters" role="group" aria-label="Ergebnisse filtern">
          <button class="filter" aria-pressed={only === null ? 'true' : 'false'} onClick={() => setOnly(null)}>
            Alle <small>{every.length}</small>
          </button>
          {kinds.map((k) => (
            <button key={k.id} class="filter" aria-pressed={only === k.id ? 'true' : 'false'} onClick={() => setOnly(only === k.id ? null : k.id)}>
              {k.name} <small>{every.filter((r) => r.kind === k.id).length}</small>
            </button>
          ))}
        </div>
      )}
      {rows.length ? (
        <div class={`group${every.length > SHOWN && kinds.length > 1 ? ' section-gap-sm' : ''}`}>
          {rows.slice(0, all ? undefined : SHOWN).map((row) => {
            if (row.kind === 'exam') {
              const { exam, at } = row;
              const r = resultOf(exam);
              return (
                <button key={exam.id} class="row tone-pruefung" onClick={() => go({ name: 'exam', step: 'result', id: exam.id })} aria-label={`Prüfung ${exam.title}, ${r.pending ? 'noch nicht fertig bewertet' : `Note ${r.grade}, ${GRADE_NAMES[r.grade]}`}, ${whenText(at, now)}`}>
                  <span class="grade-gate">{r.pending ? '?' : r.grade}</span>
                  <span class="row-main">
                    <span class="row-title">{exam.title}</span>
                    <span class="row-sub">
                      {r.pending ? 'Noch selbst zu bewerten' : `Prüfung · ${num(r.percent)} %`} · {exam.no > 1 ? `${exam.no}. Versuch · ` : ''}
                      {whenText(at, now)}
                    </span>
                  </span>
                  <IconChevron />
                </button>
              );
            }
            if (row.kind === 'test') {
              const { test, at } = row;
              return (
                <div key={`t${at}`} class="row tone-pruefung">
                  <span class="grade-gate" aria-label={`Note ${test.grade}, ${GRADE_NAMES[test.grade]}`}>
                    {test.grade}
                  </span>
                  <span class="row-main">
                    <span class="row-title">{test.title}</span>
                    <span class="row-sub">
                      Test im Lauf · {test.correct} von {test.total} richtig · {whenText(at, now)}
                    </span>
                  </span>
                </div>
              );
            }
            const { talk, at } = row;
            const r = talkResult(talk);
            return (
              <button key={talk.id} class="row tone-muendlich" onClick={() => go({ name: 'oral', step: 'result', id: talk.id })}>
                <span class="grade-gate">
                  <IconSpeak />
                </span>
                <span class="row-main">
                  <span class="row-title">{talk.title}</span>
                  <span class="row-sub">
                    Mündlich · {r.sure} von {r.sure + r.partly + r.unsure} sicher · {whenText(at, now)}
                  </span>
                </span>
                <IconChevron />
              </button>
            );
          })}
        </div>
      ) : (
        <p class="section-note">Hier stehen deine Prüfungen und Tests, sobald du eine Prüfung abgegeben oder einen Test gelaufen hast. Auch ältere Ergebnisse bleiben erhalten, wenn du etwas noch einmal versuchst.</p>
      )}
      {rows.length > SHOWN && !all && (
        <button class="btn btn-plain btn-block" onClick={() => setAll(true)}>
          Alle {rows.length} anzeigen
        </button>
      )}
    </Screen>
  );
}
