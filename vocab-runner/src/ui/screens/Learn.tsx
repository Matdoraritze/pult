// Lernen: Fach wählen und festlegen, woraus gefragt wird – Liste, Themen oder eigenes Material.
import { useEffect, useState } from 'preact/hooks';
import { subject as subjectDef } from '../../lernen/faecher';
import type { SubjectId } from '../../lernen/typen';
import { setChoice, useStore } from '../../vocab/store';
import { IconChevron, IconCube } from '../icons';
import { Screen } from '../kit';
import { Tools } from '../parts/Kacheln';
import { StartBar } from '../parts/Start';
import { ListChoice, SubjectGrid, Topics } from '../parts/Wahl';
import { openTimer } from '../parts/Wuerfel';
import { rename } from '../router';
import type { EngineState } from './Home';

export function Learn({ subject, engineState }: { subject?: SubjectId; engineState: EngineState }) {
  const choice = useStore((s) => s.profile.choice);
  const [current, setCurrent] = useState<SubjectId>(subject ?? choice.subject);
  const pick = (id: SubjectId) => {
    setCurrent(id);
    setChoice({ subject: id });
    // Wer von hier weitergeht, kommt zum selben Fach zurück
    rename({ name: 'learn', subject: id });
  };
  // Adresse mit Fach (z. B. aus „Üben“): Das Fach ist damit gewählt
  useEffect(() => {
    if (subject) pick(subject);
  }, [subject]);
  const s = subjectDef(current);
  return (
    <Screen title="Lernen" class="has-bar">
      <SubjectGrid current={current} onPick={pick} />

      <div class="subject-page" key={current}>
        <h2 class="subject-title">{s.runner}</h2>
        <p class="subtitle">{s.tagline}</p>
        {current === 'vokabeln' ? <ListChoice /> : <Topics id={current} />}
      </div>
      <h2 class="section-title">Karten und Mindmaps</h2>
      <Tools />
      <div class="group section-gap">
        <button class="row" onClick={openTimer}>
          <span class="row-icon" style="background:var(--blue)">
            <IconCube />
          </span>
          <span class="row-main">
            <span class="row-title">Eiswürfel-Timer</span>
            <span class="row-sub">Zum Einteilen der Lernzeit</span>
          </span>
          <IconChevron />
        </button>
      </div>
      <StartBar quiz loading={engineState === 'loading'} disabled={engineState === 'failed' || engineState === 'broken'} />
    </Screen>
  );
}
