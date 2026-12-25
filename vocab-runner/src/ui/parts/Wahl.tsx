// Stoff wählen: Fach, dann Liste, Themen oder eigenes Material. „Lernen“ zeigt alles, Prüfung und Quiz dieselbe Auswahl in
// einem Blatt. Es gibt nur eine Auswahl für das ganze Programm.
import { useMemo, useState } from 'preact/hooks';
import { SAMPLE_TEXTS } from '../../lernen/beispiele';
import { SUBJECTS, subject as subjectDef } from '../../lernen/faecher';
import { makeCards, topicsOf } from '../../lernen/fragen';
import { MATERIAL_SUBJECTS, canPlayMaterial, playable, type Material } from '../../lernen/material';
import type { Content } from '../../lernen/runde';
import { recentRate } from '../../lernen/stand';
import type { LevelChoice, SubjectId } from '../../lernen/typen';
import { lang } from '../../vocab/languages';
import { createMaterial, setActiveList, setChoice, useStore } from '../../vocab/store';
import { fold, uid } from '../../vocab/text';
import { IconCheck, IconChevron, IconFile, IconPlus, IconSearch, IconUpload } from '../icons';
import { LangTag, Segmented, Sheet, num, plural, toast } from '../kit';
import { canPlay } from '../quiz-provider';
import { go } from '../router';
import { listSummary } from '../screens/Home';
import { SubjectTile } from '../symbole';
import { ListenSwitch } from './Hoeren';

const LEVELS: { value: LevelChoice; label: string }[] = [
  { value: 'auto', label: 'Automatisch' },
  { value: 1, label: 'Leicht' },
  { value: 2, label: 'Mittel' },
  { value: 3, label: 'Schwer' },
];

/** Die sechs Fächer als Tore */
export function SubjectGrid({ current, onPick }: { current: SubjectId; onPick: (id: SubjectId) => void }) {
  return (
    <div class="subjects" role="group" aria-label="Fach">
      {SUBJECTS.map((x) => (
        <button key={x.id} class={`subject${x.id === current ? ' on' : ''}`} style={`--tile:${x.color}`} aria-pressed={x.id === current ? 'true' : 'false'} onClick={() => onPick(x.id)}>
          <SubjectTile id={x.id} size={44} />
          <span>{x.name}</span>
        </button>
      ))}
    </div>
  );
}

/** Zeile „Stoff“ mit dem Blatt zum Ändern – für Prüfung, mündliche Prüfung und Quiz */
export function ContentRow({ content, tone = '' }: { content: Content; tone?: string }) {
  const [open, setOpen] = useState(false);
  const s = subjectDef(content.subject);
  return (
    <>
      <div class="group">
        <button class="row big-row" onClick={() => setOpen(true)} aria-label={`Stoff: ${s.name}, ${content.title}. Ändern`}>
          <SubjectTile id={content.subject} size={48} />
          <span class="row-main">
            <span class="row-title">{s.name}</span>
            <span class="row-sub">{content.ready ? content.title : content.missing}</span>
          </span>
          <span class="row-action">Ändern</span>
        </button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Stoff wählen" class={tone}>
        <SubjectGrid current={content.subject} onPick={(subject) => setChoice({ subject })} />
        {content.subject === 'vokabeln' ? <ListChoice brief /> : <Topics key={content.subject} id={content.subject} brief />}
        <div class="sheet-bar">
          <button class="btn btn-primary btn-block" onClick={() => setOpen(false)}>
            Übernehmen
          </button>
        </div>
      </Sheet>
    </>
  );
}

/** So viele Einträge stehen in einer Aufstellung, bevor sie gekürzt wird */
const SHORT = 6;

/** Lange Aufstellungen kürzen. Was gerade gewählt ist, bleibt immer zu sehen. */
function useShort<T extends { id: string }>(items: readonly T[], chosen: string | undefined) {
  const [all, setAll] = useState(false);
  const short = items.length > SHORT + 1;
  const shown = all || !short ? items : items.filter((x, i) => i < SHORT || x.id === chosen);
  return {
    shown,
    more: short && (
      <button class="row board-more" onClick={() => setAll(!all)}>
        {all ? 'Weniger anzeigen' : `Alle ${num(items.length)} anzeigen`}
      </button>
    ),
  };
}

/** Zuletzt Hinzugefügtes und Geändertes zuerst */
export const byDate = (materials: readonly Material[]) => [...materials].sort((a, b) => b.updatedAt - a.updatedAt);

const materialText = (m: Material) => {
  const n = m.cards.filter(playable).length;
  return `${canPlayMaterial(m) ? plural(n, 'Frage', 'Fragen') : `${plural(n, 'Frage', 'Fragen')} – noch zu wenige`}${m.pages.length ? ` · ${plural(m.pages.length, 'Seite', 'Seiten')}` : ''}`;
};

/** Ein Material mit seinem Fach, führt auf seine Seite */
export function MaterialRow({ m }: { m: Material }) {
  return (
    <button class="row" onClick={() => go({ name: 'material', id: m.id })}>
      <SubjectTile id={m.subject} />
      <span class="row-main">
        <span class="row-title">{m.name}</span>
        <span class="row-sub">
          {subjectDef(m.subject).name} · {materialText(m)}
        </span>
      </span>
      <IconChevron />
    </button>
  );
}

/** Alle Materialien, fachübergreifend: nach Fach filtern, ab neun auch suchen */
export function MaterialList({ materials }: { materials: readonly Material[] }) {
  const [only, setOnly] = useState<SubjectId | null>(null);
  const [query, setQuery] = useState('');
  const subjects = SUBJECTS.filter((s) => materials.some((m) => m.subject === s.id));
  const shown = useMemo(() => {
    const q = fold(query);
    return materials.filter((m) => (!only || m.subject === only) && (!q || fold(`${m.name} ${(m.topics ?? []).map((t) => t.title).join(' ')}`).includes(q)));
  }, [materials, only, query]);
  return (
    <>
      {subjects.length > 1 && <SubjectChips subjects={subjects.map((s) => s.id)} value={only} onChange={setOnly} all />}
      {materials.length > 8 && (
        <div class="search">
          <IconSearch />
          <input class="field" type="search" placeholder="Name oder Thema suchen" aria-label="Material suchen" value={query} onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)} />
        </div>
      )}
      <div class="group section-gap-sm">
        {shown.map((m) => (
          <MaterialRow key={m.id} m={m} />
        ))}
      </div>
      {!shown.length && <p class="section-note">Kein Material gefunden.</p>}
    </>
  );
}

/** Fächer als schmale Knöpfe. all: auch „Alle“ */
export function SubjectChips<T extends SubjectId | null>({ subjects, value, onChange, all }: { subjects: readonly SubjectId[]; value: T; onChange: (id: T) => void; all?: boolean }) {
  return (
    <div class="filters karten-filter" role="group" aria-label="Fach">
      {all && (
        <button class="filter" aria-pressed={value === null ? 'true' : 'false'} onClick={() => onChange(null as T)}>
          Alle
        </button>
      )}
      {subjects.map((id) => (
        <button key={id} class="filter" aria-pressed={value === id ? 'true' : 'false'} onClick={() => onChange(id as T)}>
          {subjectDef(id).name}
        </button>
      ))}
    </div>
  );
}

/** Vokabelliste wählen. brief: nur wählen, ohne Verwalten und Hörmodus */
export function ListChoice({ brief }: { brief?: boolean }) {
  const lists = useStore((s) => s.lists);
  const active = useStore((s) => s.profile.activeListId) ?? lists[0]?.id;
  const { shown, more } = useShort(lists, active);
  return (
    <>
      <h3 class="section-title">Liste</h3>
      {lists.length > 0 && (
        <div class="group">
          {shown.map((l) => (
            <div class="row split-row" key={l.id}>
              <button class="split-main" onClick={() => setActiveList(l.id)} aria-pressed={l.id === active ? 'true' : 'false'}>
                <LangTag code={lang(l.sourceLang).short} class="lang-tag-sm" />
                <span class="row-main">
                  <span class="row-title">{l.name}</span>
                  <span class="row-sub sum-long">{canPlay(l) ? listSummary(l) : 'Noch keine drei Vokabeln'}</span>
                  <span class="row-sub sum-short">{canPlay(l) ? plural(l.entries.length, 'Vokabel', 'Vokabeln') : 'Noch keine drei Vokabeln'}</span>
                </span>
                {l.id === active && <IconCheck class="row-check" />}
              </button>
              {!brief && (
                <button class="split-more" onClick={() => go({ name: 'list', id: l.id })} aria-label={`${l.name}: Vokabeln ansehen und bearbeiten`}>
                  Bearbeiten
                </button>
              )}
            </div>
          ))}
          {more}
        </div>
      )}
      {!brief && <ListenSwitch code={(lists.find((l) => l.id === active) ?? lists[0])?.sourceLang ?? 'en'} />}
      <div class="group section-gap-sm">
        <button class="row" onClick={() => go({ name: 'lists' })}>
          <span class="row-main">
            <span class="row-title">Listen verwalten</span>
            <span class="row-sub">Neue Liste anlegen, alle Listen ansehen</span>
          </span>
          <IconChevron />
        </button>
      </div>
      <p class="section-note">Neue Vokabeln kommen per Foto, Bild oder Tastatur in eine Liste: „Bearbeiten“ antippen.</p>
    </>
  );
}

/** Themen und eigenes Material eines Fachs. brief: nur wählen */
export function Topics({ id, brief }: { id: SubjectId; brief?: boolean }) {
  const s = subjectDef(id);
  const choice = useStore((st) => st.profile.choice);
  const stats = useStore((st) => st.profile.topics);
  const all = useStore((st) => st.materials);
  const materials = all.filter((m) => m.subject === id);
  const material = materials.find((m) => m.id === choice.materials[id]);
  const { shown, more } = useShort(materials, material?.id);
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
                      {Math.round(recentRate(st) * 100)} %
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
                Material hochladen
              </button>
            </div>
          )}
          {materials.length > 0 && (
            <div class="group">
              {shown.map((m) => {
                const on = material?.id === m.id;
                return (
                  <div class="row split-row" key={m.id}>
                    <button class="split-main" aria-pressed={on ? 'true' : 'false'} onClick={() => useMaterial(on && s.topics.length ? null : m)}>
                      <span class="row-icon" style={`background:${s.color}`}>
                        <IconFile />
                      </span>
                      <span class="row-main">
                        <span class="row-title">{m.name}</span>
                        <span class="row-sub">{materialText(m)}</span>
                      </span>
                      {on && <IconCheck class="row-check" />}
                    </button>
                    <button class="split-more" onClick={() => go({ name: 'material', id: m.id })} aria-label={`${m.name}: Fragen ansehen und bearbeiten`}>
                      Bearbeiten
                    </button>
                  </div>
                );
              })}
              {more}
            </div>
          )}
          {(materials.length > 0 || s.topics.length > 0) && (
            <div class={`group${materials.length ? ' section-gap-sm' : ''}`}>
              <button class="row" onClick={() => go({ name: 'upload', subject: id })}>
                <span class="row-icon" style="background:var(--accent)">
                  <IconPlus />
                </span>
                <span class="row-main">
                  <span class="row-title">Neues Material hochladen</span>
                  <span class="row-sub">Foto, Scan, PDF oder Text</span>
                </span>
                <IconChevron />
              </button>
            </div>
          )}
          {!brief && id === 'geschichte' && <Samples have={materials} />}
        </>
      )}

      {!brief && (
        <>
          <h3 class="section-title">Schwierigkeit</h3>
          <Segmented label="Schwierigkeit" value={choice.level} options={LEVELS} onChange={(level) => setChoice({ level })} />
          <p class="section-note">„Automatisch“ richtet sich nach deinem Lernstand: Was sitzt, wird schwerer.</p>
        </>
      )}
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
