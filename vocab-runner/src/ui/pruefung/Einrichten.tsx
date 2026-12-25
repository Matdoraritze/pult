// Prüfung einrichten: Stoff, Umfang, Schwierigkeit, Zeit, Aufgabenarten, Notenschlüssel. Unten steht in einem Satz, was gilt.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { TEST_LEVELS } from '../../lernen/testarten';
import { KINDS, compose, estimate, possible, type Item, type Kind, type Pool } from '../../pruefung/aufgaben';
import { EXAMPLES, gradeKey } from '../../pruefung/schluessel';
import { COUNTS, MAX_MINUTES, begin, discard, exams, setWish } from '../../pruefung/versuch';
import { poolOf } from '../../pruefung/vorrat';
import { IconChevron, IconInfo, IconScale } from '../icons';
import { Confirm, Screen, Segmented, Sheet, Stepper, Switch, plural } from '../kit';
import { KeySheet, percentText } from '../parts/Schluessel';
import { fixRoute, useContent } from '../parts/Start';
import { ContentRow } from '../parts/Wahl';
import { backTo, go } from '../router';
import { Durchsehen } from './Durchsehen';

/** Vorschlag für das Zeitlimit: geschätzte Dauer mit etwas Luft, auf fünf Minuten gerundet */
const suggest = (count: number, kinds: readonly Kind[]) => {
  const list = kinds.length ? kinds : KINDS.map((k) => k.id);
  return Math.max(5, Math.ceil((estimate(Array.from({ length: count }, (_, i) => ({ kind: list[i % list.length] }))) * 1.25) / 5) * 5);
};

export function Einrichten() {
  const content = useContent();
  const wish = exams.use((b) => b.wish);
  const running = exams.use((b) => b.running);
  const key = gradeKey.use((k) => k);
  const [pool, setPool] = useState<Pool | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Item[] | null>(null);
  const [few, setFew] = useState<{ items: Item[]; look: boolean } | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [drop, setDrop] = useState(false);
  const from = `${content.subject}|${content.list?.id ?? ''}|${content.material?.id ?? ''}|${content.topics.join()}`;

  useEffect(() => {
    let gone = false;
    setPool(null);
    setFailed(false);
    if (!content.ready) return;
    poolOf(content).then(
      (p) => !gone && setPool(p),
      (err) => {
        console.error(err);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [from, content.ready]);

  const can = useMemo(() => (pool ? possible(pool) : null), [pool]);
  const kinds = wish.kinds.filter((k) => !can || can[k]);
  const title = `${content.title}`;
  const limitText = wish.minutes ? `${wish.minutes} Minuten` : 'ohne Zeitlimit';

  const start = (items: Item[]) => {
    begin({ subject: content.subject, title, level: wish.level, kinds, limit: wish.minutes * 60, items });
    go({ name: 'exam', step: 'run' }, true);
  };
  const make = (look: boolean) => {
    if (!pool) return;
    const items = compose(pool, { count: wish.count, level: wish.level, kinds });
    if (!items.length) return setFew({ items, look });
    if (items.length < wish.count) return setFew({ items, look });
    if (look) setDraft(items);
    else start(items);
  };
  const toggle = (k: Kind) => {
    const next = wish.kinds.includes(k) ? wish.kinds.filter((x) => x !== k) : [...wish.kinds, k];
    // Mindestens eine mögliche Art bleibt an
    if (next.some((x) => !can || can[x])) setWish({ kinds: KINDS.map((x) => x.id).filter((x) => next.includes(x)) });
  };

  if (draft && pool) return <Durchsehen items={draft} pool={pool} level={wish.level} title={title} limitText={limitText} onChange={setDraft} onBack={() => setDraft(null)} onStart={() => start(draft)} />;

  return (
    <Screen title="Prüfung" back={() => backTo({ name: 'exams' }, { name: 'home' })} backLabel="Zurück" class="tone-pruefung has-bar">
      <p class="subtitle">Aufgaben aus deinem Stoff, mit Punkten und Note. Lösungen siehst du erst nach der Abgabe.</p>
      {running && (
        <div class="resume">
          <div>
            <b>Eine Prüfung ist noch offen</b>
            <small>{running.title}. Deine Antworten sind gespeichert.</small>
          </div>
          <div class="btn-row">
            <button class="btn btn-secondary btn-sm" onClick={() => setDrop(true)}>
              Verwerfen
            </button>
            <button class="btn btn-primary btn-sm" onClick={() => go({ name: 'exam', step: 'run' })}>
              Fortsetzen
            </button>
          </div>
        </div>
      )}

      <h2 class="section-title">Stoff</h2>
      <ContentRow content={content} tone="tone-pruefung" />
      {content.material && (
        <p class="notice section-gap-sm">
          <IconInfo />
          <span>Diese Aufgaben entstehen automatisch aus deinem Material. Geh sie vor der Prüfung einmal durch: Du kannst jede ändern, tauschen oder streichen.</span>
        </p>
      )}

      <h2 class="section-title">Umfang</h2>
      <Segmented label="Zahl der Aufgaben" value={wish.count} options={COUNTS.map((n) => ({ value: n as number, label: `${n}` }))} onChange={(count) => setWish({ count })} />
      <p class="section-note">{plural(wish.count, 'Aufgabe', 'Aufgaben')}, geschätzt {plural(estimate(Array.from({ length: wish.count }, (_, i) => ({ kind: (kinds.length ? kinds : wish.kinds)[i % Math.max(1, kinds.length || wish.kinds.length)] }))), 'Minute', 'Minuten')}</p>

      <h2 class="section-title">Schwierigkeit</h2>
      <Segmented label="Schwierigkeit" value={wish.level} options={TEST_LEVELS.map((t) => ({ value: t.id, label: t.name }))} onChange={(level) => setWish({ level })} />

      <h2 class="section-title">Zeit</h2>
      <div class="group">
        <div class="row">
          <label class="row-main" for="limit">
            <span class="row-title">Zeitlimit</span>
            <span class="row-sub wrap">{wish.minutes ? 'Ist die Zeit um, wird automatisch abgegeben' : 'Aus. Du bestimmst, wann du fertig bist'}</span>
          </label>
          <Switch id="limit" label="Zeitlimit" checked={wish.minutes > 0} onChange={(on) => setWish({ minutes: on ? suggest(wish.count, kinds) : 0 })} />
        </div>
        {wish.minutes > 0 && (
          <div class="row">
            <span class="row-main">
              <span class="row-title">Dauer</span>
              <span class="row-sub wrap">Vorschlag für diesen Umfang: {suggest(wish.count, kinds)} Minuten</span>
            </span>
            <Stepper label="Dauer in Minuten" value={wish.minutes} min={5} max={MAX_MINUTES} step={5} format={(v) => `${v} min`} onChange={(minutes) => setWish({ minutes })} />
          </div>
        )}
      </div>

      <h2 class="section-title">Aufgabenarten</h2>
      <div class="group">
        {KINDS.map((k) => {
          const ok = !can || can[k.id];
          return (
            <div class={`row${ok ? '' : ' off'}`} key={k.id}>
              <label class="row-main" for={`art-${k.id}`}>
                <span class="row-title">{k.name}</span>
                <span class="row-sub wrap">{ok ? `${k.hint} · ${k.rule}` : 'Gibt dieser Stoff nicht eindeutig her'}</span>
              </label>
              <Switch id={`art-${k.id}`} label={k.name} checked={ok && wish.kinds.includes(k.id)} disabled={!ok} onChange={() => toggle(k.id)} />
            </div>
          );
        })}
      </div>

      <h2 class="section-title">Bewertung</h2>
      <div class="group">
        <button class="row" onClick={() => setKeyOpen(true)}>
          <span class="row-icon" style="background:var(--tone)">
            <IconScale />
          </span>
          <span class="row-main">
            <span class="row-title">Notenschlüssel: {key.name}</span>
            <span class="row-sub wrap">
              {EXAMPLES.some((e) => e.id === key.id) ? 'Beispiel, kein offizieller Maßstab. ' : ''}1 ab {percentText(key.from[0])} %, 4 ab {percentText(key.from[3])} %
            </span>
          </span>
          <IconChevron />
        </button>
      </div>

      {failed && (
        <p class="notice section-gap">
          <IconInfo />
          <span>Die Aufgaben für dieses Fach konnten nicht geladen werden. Mit Internetverbindung klappt es, danach geht es auch ohne.</span>
        </p>
      )}

      <div class="start-bar noted">
        {content.ready ? (
          <>
            <p class="bar-note">
              {plural(wish.count, 'Aufgabe', 'Aufgaben')} · {TEST_LEVELS.find((t) => t.id === wish.level)!.name} · {limitText}
            </p>
            <div class="btn-row">
              <button class="btn btn-primary btn-lg" disabled={!pool || !kinds.length} onClick={() => make(false)}>
                {pool || failed ? 'Prüfung starten' : 'Stoff wird geladen …'}
              </button>
              <button class="btn btn-secondary btn-lg" disabled={!pool || !kinds.length} onClick={() => make(true)} aria-label="Aufgaben vorher ansehen">
                Ansehen
              </button>
            </div>
          </>
        ) : (
          <button class="btn btn-primary btn-lg btn-block" onClick={() => go(fixRoute(content).route)}>
            {fixRoute(content).label}
          </button>
        )}
      </div>

      <KeySheet open={keyOpen} onClose={() => setKeyOpen(false)} />
      <Sheet open={!!few} onClose={() => setFew(null)} class="tone-pruefung" title={few?.items.length ? `Es reicht für ${plural(few.items.length, 'Aufgabe', 'Aufgaben')}` : 'Daraus wird keine Prüfung'}>
        <p class="sheet-text">{few?.items.length ? 'Mehr gibt dieser Stoff mit diesen Einstellungen nicht her, ohne sich zu wiederholen oder unklar zu werden.' : 'Mit diesen Einstellungen lässt sich keine eindeutige Aufgabe bilden. Wähl mehr Aufgabenarten, eine andere Schwierigkeit oder mehr Stoff.'}</p>
        <div class="stack">
          {!!few?.items.length && (
            <button
              class="btn btn-primary btn-block"
              data-autofocus
              onClick={() => {
                const f = few;
                setFew(null);
                if (f.look) setDraft(f.items);
                else start(f.items);
              }}
            >
              {few.look ? 'Aufgaben ansehen' : `Mit ${plural(few.items.length, 'Aufgabe', 'Aufgaben')} starten`}
            </button>
          )}
          <button class="btn btn-secondary btn-block" onClick={() => setFew(null)}>
            Einstellungen ändern
          </button>
        </div>
      </Sheet>
      <Confirm open={drop} title="Offene Prüfung verwerfen?" text="Die Antworten gehen verloren, und es gibt kein Ergebnis dazu." confirm="Verwerfen" danger onConfirm={discard} onClose={() => setDrop(false)} />
    </Screen>
  );
}
