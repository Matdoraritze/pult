// Große Einstiegskarten der Lernbereiche: Prüfung, mündliche Prüfung, Quiz und Fehlerliste. Start und „Prüfen“ zeigen dieselben.
import type { JSX } from 'preact';
import { dueMistakes, mistakes, openMistakes } from '../../lernen/fehler';
import { exams } from '../../pruefung/versuch';
import { talks } from '../../pruefung/muendlich';
import { ArtExam, ArtOral, ArtQuiz, ArtRepeat } from '../bilder';
import { plural } from '../kit';
import { go } from '../router';

export function AreaCard(p: { tone: 'pruefung' | 'muendlich' | 'quiz' | 'fehler'; title: string; text: string; art: JSX.Element; badge?: string; low?: boolean; onClick: () => void }) {
  return (
    <button class={`area tone-${p.tone}${p.low ? ' low' : ''}`} onClick={p.onClick}>
      <span class="area-text">
        <b>{p.title}</b>
        <small>{p.text}</small>
      </span>
      {p.art}
      {p.badge && <span class="area-badge">{p.badge}</span>}
    </button>
  );
}

export function Areas() {
  const due = mistakes.use((b) => dueMistakes(b.items, Date.now()).length);
  const open = mistakes.use((b) => openMistakes(b.items).length);
  const exam = exams.use((b) => !!b.running);
  const talk = talks.use((b) => !!b.running);
  return (
    <div class="areas">
      <AreaCard tone="pruefung" title="Prüfung" text="Mit Punkten, Note und Zeitlimit, wenn du willst" art={<ArtExam />} {...(exam ? { badge: 'Läuft noch' } : {})} onClick={() => go({ name: 'exam', ...(exam ? { step: 'run' as const } : {}) })} />
      <AreaCard tone="muendlich" title="Mündliche Prüfung" text="Frei antworten und mit der Musterantwort vergleichen" art={<ArtOral />} {...(talk ? { badge: 'Läuft noch' } : {})} onClick={() => go({ name: 'oral', ...(talk ? { step: 'run' as const } : {}) })} />
      <AreaCard low tone="quiz" title="Quiz" text="Mit Erklärungen" art={<ArtQuiz />} onClick={() => go({ name: 'quiz' })} />
      <AreaCard low tone="fehler" title="Fehlerliste" text={due ? `${plural(due, 'Aufgabe', 'Aufgaben')} dran` : open ? `${plural(open, 'Aufgabe', 'Aufgaben')} offen` : 'Alles geklärt'} art={<ArtRepeat />} onClick={() => go({ name: 'mistakes' })} />
    </div>
  );
}
