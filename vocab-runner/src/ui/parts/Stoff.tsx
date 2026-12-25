// Was steckt im Material, was davon ist abgefragt, was ließ sich nicht lesen? Für Hochladen und Materialseite.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { COVER_NAMES, coverage, type TopicCover } from '../../lernen/abdeckung';
import { analyse, type Analysis, type Trouble } from '../../lernen/inhalte';
import type { Card, Page } from '../../lernen/material';
import { IconChevron, IconInfo, IconPencil, IconPlus } from '../icons';
import { Sheet, num, plural } from '../kit';

/** Text auswerten, ohne den Seitenaufbau aufzuhalten. */
export function useAnalysis(pages: Page[] | null | undefined): Analysis | null {
  const [a, setA] = useState<Analysis | null>(null);
  useEffect(() => {
    if (!pages?.length) return setA(null);
    const id = setTimeout(() => setA(analyse(pages)), 0);
    return () => clearTimeout(id);
  }, [pages]);
  return a;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Themen mit Abdeckung. Ohne `onPick` nur zum Ansehen. */
export function TopicList({ a, cards, onPick }: { a: Analysis; cards: readonly Card[]; onPick?: (t: TopicCover) => void }) {
  const cover = useMemo(() => coverage(a, cards), [a, cards]);
  const [all, setAll] = useState(false);
  if (!cover.facts) return null;
  const shown = all ? cover.topics : cover.topics.slice(0, 8);
  const open = cover.topics.filter((t) => t.state === 'offen').length;
  return (
    <>
      <div class="group cover">
        {shown.map((t) => {
          const body = (
            <>
              <span class="row-main">
                <span class="exam-topic">
                  <span class="row-title">{t.title}</span>
                  <span class="tabular">{plural(t.questions, 'Frage', 'Fragen')}</span>
                </span>
                <span class={`exam-bar${t.state === 'offen' ? ' low' : t.state === 'teilweise' ? ' mid' : ''}`}>
                  <i style={`width:${Math.max(3, Math.round((t.asked / t.facts) * 100))}%`} />
                </span>
                <span class={`cover-state ${t.state}`}>
                  {cap(COVER_NAMES[t.state])} · {num(t.asked)} von {plural(t.facts, 'Inhalt', 'Inhalten')}
                </span>
              </span>
              {onPick && <IconChevron />}
            </>
          );
          return onPick ? (
            <button class="row" key={t.id} onClick={() => onPick(t)}>
              {body}
            </button>
          ) : (
            <div class="row" key={t.id}>
              {body}
            </div>
          );
        })}
        {cover.topics.length > shown.length && (
          <button class="row" onClick={() => setAll(true)}>
            <span class="row-main row-title link">{num(cover.topics.length - shown.length)} weitere Themen</span>
          </button>
        )}
      </div>
      <p class="section-note">
        {num(cover.asked)} von {plural(cover.facts, 'gefundenem Inhalt', 'gefundenen Inhalten')} haben eine Frage{open > 0 && onPick ? ' – tippe auf ein Thema, um Lücken zu schließen' : ''}. Gezählt wird, was die Auswertung im Text erkannt hat. Ob damit jedes Detail deiner Seiten dran ist, kann sie nicht garantieren.
      </p>
    </>
  );
}

export function TopicSheet({ topic, onClose, onNew, onOwn, onShow, onPractice }: { topic: TopicCover | null; onClose: () => void; onNew: () => void; onOwn: (source?: string) => void; onShow: () => void; onPractice?: () => void }) {
  return (
    <Sheet open={!!topic} onClose={onClose} title={topic?.title}>
      {topic && (
        <>
          <p class="sheet-text">
            <b>{cap(COVER_NAMES[topic.state])}.</b> {topic.asked === topic.facts ? 'Jeder gefundene Inhalt hat eine Frage.' : `${num(topic.asked)} von ${plural(topic.facts, 'gefundenem Inhalt', 'gefundenen Inhalten')} haben eine Frage.`}
          </p>
          <button class="btn btn-primary btn-block" onClick={onNew}>
            <IconPlus />
            Neue Frage erstellen lassen
          </button>
          <div class="btn-row section-gap-sm">
            {topic.questions > 0 && (
              <button class="btn btn-secondary" onClick={onShow}>
                Fragen ansehen
              </button>
            )}
            {onPractice && (
              <button class="btn btn-secondary" onClick={onPractice}>
                Thema üben
              </button>
            )}
          </div>
          {topic.missing.length > 0 && (
            <>
              <h3 class="section-title">Noch ohne Frage</h3>
              <div class="group">
                {topic.missing.slice(0, 6).map((f) => (
                  <button class="row fact-row" key={f.id} onClick={() => onOwn(f.text)} aria-label={`Eigene Frage schreiben zu: ${f.text}`}>
                    <span class="row-main">
                      <span class="row-sub wrap">{f.text}</span>
                    </span>
                    <IconPencil />
                  </button>
                ))}
              </div>
              <p class="section-note">{topic.missing.length > 6 ? `Und ${num(topic.missing.length - 6)} weitere. ` : ''}Tippe auf einen Satz, um selbst eine Frage dazu zu schreiben.</p>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

interface Gap {
  page: number;
  title: string;
  text: string;
}
/** Hinweise je Seite zusammenfassen: Was fehlt, was ist unsicher, was wird nicht ausgewertet? */
export function gapsOf(troubles: readonly Trouble[], pages: readonly Pick<Page, 'name'>[]): Gap[] {
  const out: Gap[] = [];
  const quote = (l: Trouble[]) => l.slice(0, 2).map((t) => `„${t.text.length > 64 ? `${t.text.slice(0, 62)} …` : t.text}“`).join(', ') + (l.length > 2 ? ` und ${num(l.length - 2)} weitere` : '');
  pages.forEach((p, page) => {
    const of = (...kinds: Trouble['kind'][]) => troubles.filter((t) => t.page === page && kinds.includes(t.kind));
    const add = (title: string, text: string) => out.push({ page, title: `${p.name}: ${title}`, text });
    const empty = of('leer');
    const unsure = of('unsicher', 'unleserlich');
    const cut = of('abbruch');
    const pics = of('abbildung');
    const tongue = of('sprache')[0];
    if (tongue) add(`Text auf ${tongue.text}`, 'Fragen bilde ich nur aus deutschen Sätzen. Eigene Fragen oder Vokabeln kannst du trotzdem anlegen.');
    if (empty.length) add('kaum Text', 'Auf dieser Seite habe ich fast nichts erkannt.');
    if (unsure.length) add(plural(unsure.length, 'unsichere Stelle', 'unsichere Stellen'), `${quote(unsure)} – bitte mit dem Original vergleichen.`);
    if (cut.length) add('endet mitten im Satz', 'Fehlt danach eine Seite?');
    if (pics.length) add('Abbildungen', 'Was auf Bildern und Diagrammen zu sehen ist, kann ich nicht auswerten – nur Text und Beschriftungen.');
  });
  return out;
}

export function Gaps({ gaps, onPage }: { gaps: Gap[]; onPage: (page: number) => void }) {
  const [all, setAll] = useState(false);
  if (!gaps.length) return null;
  return (
    <>
      <h2 class="section-title">Beim Lesen aufgefallen</h2>
      <div class="group gaps">
        {(all ? gaps : gaps.slice(0, 3)).map((g, i) => (
          <button class="row" key={i} onClick={() => onPage(g.page)}>
            <IconInfo />
            <span class="row-main">
              <span class="row-title">{g.title}</span>
              <span class="row-sub wrap">{g.text}</span>
            </span>
            <IconChevron />
          </button>
        ))}
        {!all && gaps.length > 3 && (
          <button class="row" onClick={() => setAll(true)}>
            <span class="row-main row-title link">{num(gaps.length - 3)} weitere Hinweise</span>
          </button>
        )}
      </div>
    </>
  );
}
