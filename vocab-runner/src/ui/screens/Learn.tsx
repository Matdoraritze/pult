// Lernen: Fach wählen und festlegen, woraus gefragt wird – Liste, Themen oder eigenes Material.
import { useEffect, useState } from 'preact/hooks';
import { SUBJECTS, subject as subjectDef } from '../../lernen/faecher';
import { MATERIAL_SUBJECTS, canPlayMaterial, playable, type Material } from '../../lernen/material';
import { SAMPLE_TEXTS } from '../../lernen/beispiele';
import { makeCards, topicsOf } from '../../lernen/fragen';
import { recentRate } from '../../lernen/stand';
import type { LevelChoice, SubjectId } from '../../lernen/typen';
import { lang } from '../../vocab/languages';
import { createMaterial, setActiveList, setChoice, useStore } from '../../vocab/store';
import { uid } from '../../vocab/text';
import { IconCheck, IconChevron, IconFile, IconPlus, IconUpload } from '../icons';
import { LangTag, Screen, Segmented, plural, toast } from '../kit';
import { ListenSwitch } from '../parts/Hoeren';
import { StartBar } from '../parts/Start';
import { canPlay } from '../quiz-provider';
import { back, go } from '../router';
import { SubjectTile } from '../symbole';
import type { EngineState } from './Home';
import { listSummary, listSummaryShort } from './Home';

const LEVELS: { value: LevelChoice; label: string }[] = [
  { value: 'auto', label: 'Automatisch' },
  { value: 1, label: 'Leicht' },
  { value: 2, label: 'Mittel' },
  { value: 3, label: 'Schwer' },
];

export function Learn({ subject, engineState }: { subject?: SubjectId; engineState: EngineState }) {
  const choice = useStore((s) => s.profile.choice);
  const [current, setCurrent] = useState<SubjectId>(subject ?? choice.subject);
  const pick = (id: SubjectId) => {
    setCurrent(id);
    setChoice({ subject: id });
  };
  // Adresse mit Fach (z. B. aus „Üben“): Das Fach ist damit gewählt
  useEffect(() => {
    if (subject) pick(subject);
  }, [subject]);
  const s = subjectDef(current);
  return (
    <Screen title="Lernen" back={() => back({ name: 'home' })} backLabel="Start" class="has-bar">
      <div class="subjects" role="group" aria-label="Fach">
        {SUBJECTS.map((x) => (
          <button key={x.id} class={`subject${x.id === current ? ' on' : ''}`} style={`--tile:${x.color}`} aria-pressed={x.id === current ? 'true' : 'false'} onClick={() => pick(x.id)}>
            <SubjectTile id={x.id} size={44} />
            <span>{x.name}</span>
          </button>
        ))}
      </div>

      <div class="subject-page" key={current}>
        <h2 class="subject-title">{s.runner}</h2>
        <p class="subtitle">{s.tagline}</p>
        {current === 'vokabeln' ? <ListChoice /> : <Topics id={current} />}
      </div>
      <StartBar loading={engineState === 'loading'} disabled={engineState === 'failed' || engineState === 'broken'} />
    </Screen>
  );
}

function ListChoice() {
  const lists = useStore((s) => s.lists);
  const active = useStore((s) => s.profile.activeListId) ?? lists[0]?.id;
  return (
    <>
      <h3 class="section-title">Liste</h3>
      {lists.length > 0 && (
        <div class="group">
          {lists.map((l) => (
            <button key={l.id} class="row indent" onClick={() => setActiveList(l.id)} aria-pressed={l.id === active ? 'true' : 'false'}>
              <LangTag code={lang(l.sourceLang).short} class="lang-tag-sm" />
              <span class="row-main">
                <span class="row-title">{l.name}</span>
                <span class="row-sub sum-long">{canPlay(l) ? listSummary(l) : 'Noch keine drei Vokabeln'}</span>
                <span class="row-sub sum-short">{canPlay(l) ? listSummaryShort(l) : 'Noch keine drei Vokabeln'}</span>
              </span>
              {l.id === active && <IconCheck class="row-check" />}
            </button>
          ))}
        </div>
      )}
      <ListenSwitch code={(lists.find((l) => l.id === active) ?? lists[0])?.sourceLang ?? 'en'} />
      <div class="group section-gap-sm">
        <button class="row" onClick={() => go({ name: 'lists' })}>
          <span class="row-main row-title">Listen verwalten</span>
          <IconChevron />
        </button>
      </div>
      <p class="section-note">Neue Vokabeln kommen per Foto, Bild oder Tastatur in eine Liste.</p>
    </>
  );
}

function Topics({ id }: { id: SubjectId }) {
  const s = subjectDef(id);
  const choice = useStore((st) => st.profile.choice);
  const stats = useStore((st) => st.profile.topics);
  const all = useStore((st) => st.materials);
  const materials = all.filter((m) => m.subject === id);
  const material = materials.find((m) => m.id === choice.materials[id]);
  const chosen = material ? [] : (choice.topics[id] ?? []).filter((t) => s.topics.some((x) => x.id === t));
  const everything = !material && (!chosen.length || chosen.length === s.topics.length);

  const useMaterial = (m: Material | null) => setChoice({ materials: { ...choice.materials, [id]: m?.id } });
  const toggle = (t: string) => {
    let next: string[];
    if (everything) next = [t];
    else if (chosen.includes(t)) next = chosen.filter((x) => x !== t);
    else next = [...chosen, t];
    setChoice({ topics: { ...choice.topics, [id]: next.length === s.topics.length ? [] : next }, materials: { ...choice.materials, [id]: undefined } });
  };

  return (
    <>
      {s.topics.length > 0 && (
        <>
          <h3 class="section-title">Themen</h3>
          <div class="group">
            <button class="row" aria-pressed={everything ? 'true' : 'false'} onClick={() => setChoice({ topics: { ...choice.topics, [id]: [] }, materials: { ...choice.materials, [id]: undefined } })}>
              <span class="row-main">
                <span class="row-title">Alle Themen</span>
                <span class="row-sub">Bunt gemischt, Schwächen kommen öfter dran</span>
              </span>
              {everything && <IconCheck class="row-check" />}
            </button>
            {s.topics.map((t) => {
              const st = stats[t.id];
              const on = !material && chosen.includes(t.id);
              return (
                <button class="row topic-row" key={t.id} aria-pressed={on ? 'true' : 'false'} onClick={() => toggle(t.id)}>
                  <span class="row-main">
                    <span class="row-title">{t.name}</span>
                    <span class="row-sub">{t.hint}</span>
                  </span>
                  {st && st.seen >= 3 && (
                    <span class="topic-rate" title="Zuletzt richtig">
                      {Math.round(recentRate(st) * 100)} %
                    </span>
                  )}
                  <span class={`tick${on ? ' on' : ''}`} aria-hidden="true">
                    {on && <IconCheck />}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {MATERIAL_SUBJECTS.includes(id) && (
        <>
          <h3 class="section-title">Eigenes Material</h3>
          {!materials.length && s.topics.length === 0 && (
            <div class="material-hero">
              <IconUpload />
              <h3>Aus deinen Seiten werden Fragen</h3>
              <p>Fotografiere Buchseiten oder Arbeitsblätter, oder wähle ein PDF. Gelesen wird alles direkt hier im Browser – nichts verlässt dein Gerät.</p>
              <button class="btn btn-accent" onClick={() => go({ name: 'upload', subject: id })}>
                Seiten hinzufügen
              </button>
            </div>
          )}
          {materials.length > 0 && (
            <div class="group">
              {materials.map((m) => {
                const on = material?.id === m.id;
                const n = m.cards.filter(playable).length;
                return (
                  <div class="row split-row" key={m.id}>
                    <button class="split-main" aria-pressed={on ? 'true' : 'false'} onClick={() => useMaterial(on && s.topics.length ? null : m)}>
                      <span class="row-icon" style={`background:${s.color}`}>
                        <IconFile />
                      </span>
                      <span class="row-main">
                        <span class="row-title">{m.name}</span>
                        <span class="row-sub">
                          {canPlayMaterial(m) ? plural(n, 'Frage', 'Fragen') : `${plural(n, 'Frage', 'Fragen')} – noch zu wenige`} · {plural(m.pages.length, 'Seite', 'Seiten')}
                        </span>
                      </span>
                      {on && <IconCheck class="row-check" />}
                    </button>
                    <button class="split-more" onClick={() => go({ name: 'material', id: m.id })} aria-label={`${m.name}: Fragen ansehen und bearbeiten`}>
                      Bearbeiten
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {(materials.length > 0 || s.topics.length > 0) && (
            <div class={`group${materials.length ? ' section-gap-sm' : ''}`}>
              <button class="row" onClick={() => go({ name: 'upload', subject: id })}>
                <span class="row-icon" style="background:var(--accent)">
                  <IconPlus />
                </span>
                <span class="row-main">
                  <span class="row-title">Neue Seiten hinzufügen</span>
                  <span class="row-sub">Foto, Scan, PDF oder Text</span>
                </span>
                <IconChevron />
              </button>
            </div>
          )}
          {id === 'geschichte' && <Samples have={materials} />}
        </>
      )}

      <h3 class="section-title">Schwierigkeit</h3>
      <Segmented label="Schwierigkeit" value={choice.level} options={LEVELS} onChange={(level) => setChoice({ level })} />
      <p class="section-note">„Automatisch“ richtet sich nach deinem Lernstand: Was sitzt, wird schwerer.</p>
    </>
  );
}

function Samples({ have }: { have: Material[] }) {
  const open = SAMPLE_TEXTS.filter((t) => !have.some((m) => m.sample && m.name === t.name));
  if (!open.length) return null;
  const load = (t: (typeof SAMPLE_TEXTS)[number]) => {
    const pages = t.pages.map((p) => ({ id: uid('p'), name: p.name, text: p.text, source: 'text' as const }));
    const cards = makeCards(pages, 'geschichte');
    createMaterial(t.name, 'geschichte', pages, cards, topicsOf(pages), true);
    toast(`${plural(cards.length, 'Frage', 'Fragen')} aus „${t.name}“ erstellt`);
  };
  return (
    <>
      <h3 class="section-title">Zum Ausprobieren</h3>
      <div class="group">
        {open.map((t) => (
          <button class="row" key={t.id} onClick={() => load(t)}>
            <span class="row-main">
              <span class="row-title">{t.name}</span>
              <span class="row-sub">Beispieltext mit {plural(t.pages.length, 'Seite', 'Seiten')}</span>
            </span>
            <span class="row-action">Laden</span>
          </button>
        ))}
      </div>
    </>
  );
}
