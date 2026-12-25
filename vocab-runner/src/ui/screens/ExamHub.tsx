// Prüfen: Einstieg in Prüfung, mündliche Prüfung, Quiz und Fehlerliste, darunter die letzten Ergebnisse.
import { useState } from 'preact/hooks';
import { whenText } from '../../lernen/zuletzt';
import { GRADE_NAMES } from '../../pruefung/schluessel';
import { exams, resultOf } from '../../pruefung/versuch';
import { talkResult, talks } from '../../pruefung/muendlich';
import { IconChevron, IconSpeak } from '../icons';
import { Screen, num } from '../kit';
import { Areas } from '../parts/Kacheln';
import { go } from '../router';

const SHOWN = 6;

export function ExamHub() {
  const done = exams.use((b) => b.done);
  const spoken = talks.use((b) => b.done);
  const [all, setAll] = useState(false);
  const now = Date.now();
  const rows = [...done.map((a) => ({ at: a.endedAt ?? a.startedAt, exam: a, talk: null })), ...spoken.map((t) => ({ at: t.endedAt ?? t.startedAt, exam: null, talk: t }))].sort((a, b) => b.at - a.at);
  return (
    <Screen title="Prüfen">
      <p class="subtitle">Zeig dir selbst, was sitzt und was noch nicht.</p>
      <Areas />
      <h2 class="section-title">Ergebnisse</h2>
      {rows.length ? (
        <div class="group">
          {rows.slice(0, all ? undefined : SHOWN).map(({ at, exam, talk }) => {
            if (exam) {
              const r = resultOf(exam);
              return (
                <button key={exam.id} class="row tone-pruefung" onClick={() => go({ name: 'exam', step: 'result', id: exam.id })} aria-label={`Prüfung ${exam.title}, ${r.pending ? 'noch nicht fertig bewertet' : `Note ${r.grade}, ${GRADE_NAMES[r.grade]}`}, ${whenText(at, now)}`}>
                  <span class="grade-gate">{r.pending ? '?' : r.grade}</span>
                  <span class="row-main">
                    <span class="row-title">{exam.title}</span>
                    <span class="row-sub">
                      {r.pending ? 'Noch selbst zu bewerten' : `${num(r.percent)} %`} · {exam.no > 1 ? `${exam.no}. Versuch · ` : ''}
                      {whenText(at, now)}
                    </span>
                  </span>
                  <IconChevron />
                </button>
              );
            }
            const r = talkResult(talk!);
            return (
              <button key={talk!.id} class="row tone-muendlich" onClick={() => go({ name: 'oral', step: 'result', id: talk!.id })}>
                <span class="grade-gate">
                  <IconSpeak />
                </span>
                <span class="row-main">
                  <span class="row-title">{talk!.title}</span>
                  <span class="row-sub">
                    {r.sure} von {r.sure + r.partly + r.unsure} sicher · {whenText(at, now)}
                  </span>
                </span>
                <IconChevron />
              </button>
            );
          })}
        </div>
      ) : (
        <p class="section-note">Hier stehen deine Prüfungen, sobald du eine abgegeben hast. Auch ältere Ergebnisse bleiben erhalten, wenn du etwas noch einmal versuchst.</p>
      )}
      {rows.length > SHOWN && !all && (
        <button class="btn btn-plain btn-block" onClick={() => setAll(true)}>
          Alle {rows.length} anzeigen
        </button>
      )}
    </Screen>
  );
}
