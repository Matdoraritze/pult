// Trophäenraum: In der Nische steht die neueste Trophäe, darunter Regale nach Bereichen. Was noch fehlt, steht als Umriss da.
import { softHyphens } from '../../game/view/silben';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ACHIEVEMENTS, SHELVES, earned, fraction, freshTrophies, nextTrophies, onShelf, progressOf, type AchievementDef, type Progress, type Shelf } from '../../vocab/achievements';
import { ownMaterials, trophiesSeen, useStore } from '../../vocab/store';
import type { Profile } from '../../vocab/types';
import { useCalm } from '../bewegung';
import { IconCheck, IconChevron } from '../icons';
import { Screen, Sheet, num } from '../kit';
import { Trophaee } from '../parts/Trophaee';
import nische from '../parts/trophaeen/raum/nische.webp?url&no-inline';
import regal from '../parts/trophaeen/raum/regal.webp?url&no-inline';
import { backTo, go, type Route } from '../router';

const fmtDate = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

type Filter = Shelf | 'alle';

/** Wo es zu dieser Trophäe geht */
const WAYS: [RegExp, string, Route][] = [
  [/^cards-/, 'Zu den Lernkarten', { name: 'cards' }],
  [/^map-/, 'Mindmap anlegen', { name: 'maps', new: true }],
  [/^character-/, 'Figuren ansehen', { name: 'characters' }],
  [/^(chests|treasures)-/, 'Schätze ansehen', { name: 'treasures' }],
  [/^stars-/, 'Zum Abenteuer', { name: 'adventure' }],
  [/^world-/, 'Reise ansehen', { name: 'travel' }],
  [/^(exam|boss|duel|time|modes)-/, 'Modus wählen', { name: 'modes' }],
  [/^(material|subjects|goal|safe|mastered|hard)-/, 'Thema wählen', { name: 'learn' }],
];
const wayTo = (a: AchievementDef): { label: string; route: Route } => {
  const w = WAYS.find(([re]) => re.test(a.id));
  return w ? { label: w[1], route: w[2] } : { label: 'Zum Start', route: { name: 'home' } };
};

export function Trophies() {
  const profile = useStore((s) => s.profile);
  useStore((s) => s.materials);
  const prog = progressOf(profile, undefined, ownMaterials());
  const [open, setOpen] = useState<AchievementDef | null>(null);
  const [filter, setFilter] = useState<Filter>('alle');
  const [only, setOnly] = useState(false);
  // Neues wird einmal enthüllt und gilt danach als gesehen
  const [fresh] = useState(() => freshTrophies(profile));
  useEffect(() => {
    if (Object.values(profile.achievements).some((at) => at > profile.trophiesSeen)) trophiesSeen();
  }, []);

  const count = (shelf: Filter) => {
    const all = ACHIEVEMENTS.filter((a) => shelf === 'alle' || a.shelf === shelf);
    return { have: all.filter((a) => profile.achievements[a.id]).length, all: all.length };
  };
  const shelves = SHELVES.filter((s) => filter === 'alle' || filter === s.id)
    .map((s) => ({ ...s, list: onShelf(s.id).filter((a) => !only || profile.achievements[a.id]) }))
    .filter((s) => s.list.length);
  const next = nextTrophies(profile, prog);

  return (
    <Screen title="Trophäen" back={() => backTo({ name: 'collection' }, { name: 'home' }, { name: 'stats' })} backLabel="Zurück" class="saal">
      <div class="saal-nische" aria-hidden="true">
        <img src={nische} alt="" width={1920} height={1200} draggable={false} decoding="async" />
      </div>
      <Podium profile={profile} fresh={fresh} next={next[0]} onOpen={setOpen} />

      <div class="saal-wahl" role="group" aria-label="Bereich">
        {(['alle', ...SHELVES.map((s) => s.id)] as Filter[]).map((id) => {
          const c = count(id);
          const name = id === 'alle' ? 'Alle' : SHELVES.find((s) => s.id === id)!.name;
          return (
            <button key={id} type="button" aria-pressed={filter === id ? 'true' : 'false'} aria-label={`${name}: ${c.have} von ${c.all}`} onClick={() => setFilter(id)}>
              <span>{name}</span>
              <small>
                {c.have}/{c.all}
              </small>
            </button>
          );
        })}
      </div>

      {!only && filter === 'alle' && next.length > 0 && (
        <section class="saal-naechste">
          <h2 class="section-title">Als Nächstes möglich</h2>
          <div class="saal-tafel">
            {next.map((a) => (
              <button key={a.id} class="saal-ziel" onClick={() => setOpen(a)}>
                <Trophaee a={a} locked now />
                <span class="row-main">
                  <b>{softHyphens(a.name)}</b>
                  <small>{a.desc}</small>
                  <Progressbar a={a} prog={prog} />
                </span>
                <IconChevron />
              </button>
            ))}
          </div>
        </section>
      )}

      <button type="button" class="saal-nur" aria-pressed={only ? 'true' : 'false'} onClick={() => setOnly(!only)}>
        <i>{only && <IconCheck />}</i>
        Nur freigeschaltete zeigen
      </button>

      {shelves.map((s) => (
        <section key={s.id} class="regal" aria-label={s.name}>
          <header>
            <h2 class="section-title">{s.name}</h2>
            <p>{s.hint}</p>
          </header>
          <div class="regal-bretter">
            <div class="regal-wand" style={`background-image:url(${regal})`} aria-hidden="true" />
            <div class="regal-reihen">
              {s.list.map((a) => {
                const at = profile.achievements[a.id];
                const value = a.value(prog);
                return (
                  <button
                    key={a.id}
                    class={`regal-platz${at ? ' da' : ''}`}
                    onClick={() => setOpen(a)}
                    aria-label={`${a.name}. ${a.desc}. ${at ? `Freigeschaltet am ${fmtDate(at)}` : `Noch offen, ${num(Math.min(value, a.goal))} von ${num(a.goal)}`}`}
                  >
                    <Trophaee a={a} locked={!at} glint={!!at} />
                    <b>{softHyphens(a.name)}</b>
                    {fresh.includes(a) ? <small class="neu">Neu</small> : !at && fraction(a, prog) > 0 && a.goal > 1 ? <small>{`${num(Math.min(value, a.goal))} von ${num(a.goal)}`}</small> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ))}
      {!shelves.length && (
        <p class="saal-leer">
          {filter === 'alle' ? 'Noch ist hier Platz. ' : 'In diesem Regal ist noch Platz. '}
          <button type="button" class="link" onClick={() => setOnly(false)}>
            Zeigen, was es gibt
          </button>
        </p>
      )}

      <Records profile={profile} prog={prog} />

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name} class="saal-blatt">
        {open && <Detail a={open} at={profile.achievements[open.id]} prog={prog} close={() => setOpen(null)} />}
      </Sheet>
    </Screen>
  );
}

function Progressbar({ a, prog }: { a: AchievementDef; prog: Progress }) {
  return (
    <span class="saal-stand">
      <span class="mini-bar">
        <i style={`width:${fraction(a, prog) * 100}%`} />
      </span>
      <small>
        {num(Math.min(a.value(prog), a.goal))} von {num(a.goal)}
      </small>
    </span>
  );
}

/** Neigt sich der Hand entgegen: Zeiger und Finger drehen die Trophäe ein Stück, der Lichtstreif wandert mit */
function useTilt(calm: boolean) {
  const el = useRef<HTMLDivElement>(null);
  if (calm) return { ref: el };
  const set = (x: number, y: number) => {
    el.current?.style.setProperty('--dreh', `${x * 26}deg`);
    el.current?.style.setProperty('--nick', `${y * -9}deg`);
    el.current?.style.setProperty('--licht', `${50 + x * 90}%`);
  };
  return {
    ref: el,
    onPointerMove: (e: PointerEvent) => {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    },
    onPointerLeave: () => set(0, 0),
    onPointerCancel: () => set(0, 0),
  };
}

function Podium({ profile, fresh, next, onOpen }: { profile: Profile; fresh: AchievementDef[]; next?: AchievementDef; onOpen: (a: AchievementDef) => void }) {
  const calm = useCalm();
  const latest = useMemo(() => earned(profile)[0], [profile.achievements]);
  const [at, setAt] = useState(0);
  const showing = fresh[at];
  const a = showing ?? latest ?? next;
  const tilt = useTilt(calm);
  if (!a) return null;
  const locked = !profile.achievements[a.id];
  return (
    <section class="podium" aria-live="polite">
      <div class="podium-buehne" {...tilt}>
        <button key={a.id} class={`podium-stueck${showing && !calm ? ' enthuellt' : ''}`} onClick={() => onOpen(a)} aria-label={`${a.name} ansehen`}>
          {showing && !calm && (
            <span class="podium-funken" aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} style={`--w:${(i * 360) / 14 + (i % 3) * 7}deg;--s:${0.75 + ((i * 5) % 7) / 12};--z:${((i * 3) % 5) * 40}ms`} />
              ))}
            </span>
          )}
          <Trophaee a={a} locked={locked} glint now />
        </button>
      </div>
      <div class="podium-text" key={`t${a.id}`}>
        <h2>{softHyphens(a.name)}</h2>
        {locked && <p>Hier steht bald deine erste Trophäe. Dafür gibt es sie:</p>}
        <p>{a.desc}</p>
        {!locked && (
          <small>
            {showing ? 'Neu seit deinem letzten Besuch' : 'Zuletzt freigeschaltet'}, {fmtDate(profile.achievements[a.id])}
          </small>
        )}
        {at < fresh.length - 1 && (
          <button type="button" class="btn btn-primary" onClick={() => setAt(at + 1)}>
            Nächste neue Trophäe
            <IconChevron />
          </button>
        )}
      </div>
    </section>
  );
}

function Detail({ a, at, prog, close }: { a: AchievementDef; at?: number; prog: Progress; close: () => void }) {
  const calm = useCalm();
  const tilt = useTilt(calm);
  const way = wayTo(a);
  const value = a.value(prog);
  const left = a.goal - value;
  return (
    <div class="saal-detail">
      <div class={`saal-detail-bild${at ? ' da' : ''}`} {...tilt}>
        <Trophaee a={a} locked={!at} glint now />
      </div>
      {at ? (
        <>
          <p class="saal-grund">{a.desc}</p>
          <p class="saal-am">
            <IconCheck />
            Freigeschaltet am {fmtDate(at)}
          </p>
          {a.goal > 1 && value > a.goal && <p class="saal-heute">Dein Stand heute: {num(value)}</p>}
        </>
      ) : (
        <>
          <p class="saal-grund">
            <small>Dafür gibt es sie</small>
            {a.desc}
          </p>
          <Progressbar a={a} prog={prog} />
          {fraction(a, prog) > 0 && left > 0 && <p class="saal-heute">Noch {num(left)} bis zum Ziel</p>}
        </>
      )}
      {a.reward > 0 && (
        <p class="saal-lohn">
          <i class="coin" />
          {at ? `${num(a.reward)} Münzen hast du dafür bekommen` : `${num(a.reward)} Münzen Belohnung`}
        </p>
      )}
      {!at && (
        <button
          class="btn btn-primary btn-lg btn-block"
          onClick={() => {
            close();
            go(way.route);
          }}
        >
          {way.label}
        </button>
      )}
    </div>
  );
}

/** Bestleistungen, getrennt: Was du gelernt hast, ist etwas anderes als ein guter Lauf */
function Records({ profile: p, prog }: { profile: Profile; prog: Progress }) {
  const boards: { name: string; rows: [string, string][] }[] = [
    {
      name: 'Beim Lernen',
      rows: [
        ['Richtige Antworten', num(p.correct)],
        ['Lerntage', num(prog.days)],
        ['Eingeschätzte Karten', num(p.cards)],
        ['Themen auf „Sicher“', num(prog.safe)],
        ['Beste Note', p.exams.length ? String(prog.bestGrade) : '–'],
      ],
    },
    {
      name: 'Beim Laufen',
      rows: [
        ['Punkte in einem Lauf', p.highscore ? num(p.highscore) : '–'],
        ['Weitester Lauf', p.bestDistance ? `${num(p.bestDistance)} m` : '–'],
        ['Längste Serie', p.bestStreak ? num(p.bestStreak) : '–'],
        ['Insgesamt gelaufen', p.totalDistance ? `${(p.totalDistance / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : '–'],
        ['Besiegte Wächter', num(p.bossWins)],
      ],
    },
  ];
  return (
    <section class="saal-best">
      <h2 class="section-title">Deine Bestleistungen</h2>
      <div>
        {boards.map((b) => (
          <div class="saal-tafel" key={b.name}>
            <h3>{b.name}</h3>
            <dl>
              {b.rows.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
