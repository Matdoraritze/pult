// Start: oben die Spielwelt mit der eigenen Figur und dem schnellsten Weg in den Lauf, darunter Prüfen und Üben,
// zuletzt Gelerntes und der eigene Stand. Im Querformat steht die Welt rechts neben der Seite und bleibt stehen.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Engine, LoadStep } from '../../game/engine';
import { dueMistakes, mistakes } from '../../lernen/fehler';
import { chooseTopic, testSize, topicName } from '../../lernen/runde';
import { dayKey, lastWeek, levelInfo } from '../../lernen/stand';
import { testLength } from '../../lernen/testarten';
import { greeting, recentTopics, whenText } from '../../lernen/zuletzt';
import { MATERIAL_SUBJECTS } from '../../lernen/material';
import { subject } from '../../lernen/faecher';
import { totalStars, STAGES } from '../../modi/abenteuer';
import { ghostBook, rival } from '../../modi/geister';
import { mode } from '../../modi/modi';
import { worldDef } from '../../modi/welten';
import { counts, exams } from '../../pruefung/versuch';
import { talks } from '../../pruefung/muendlich';
import { lang } from '../../vocab/languages';
import { flush, useStore } from '../../vocab/store';
import type { Profile, VocabList } from '../../vocab/types';
import { Mark } from '../bilder';
import { useGlassDepth } from '../design/Kulisse';
import { useOpenRound } from '../karten/daten';
import { IconCards, IconChevron, IconCube, IconExam, IconGear, IconInfo, IconPin, IconSpeak, IconUpload } from '../icons';
import { Sheet, num, plural } from '../kit';
import { Areas, Tools } from '../parts/Kacheln';
import { Steps } from '../parts/Ladebild';
import { LevelRing } from '../parts/Level';
import { WorldPicker } from '../parts/Orte';
import { StreakGates } from '../parts/Serie';
import { StartButton, useContent } from '../parts/Start';
import { MaterialList, MaterialRow, byDate } from '../parts/Wahl';
import { openTimer } from '../parts/Wuerfel';
import { go } from '../router';
import { useStageSlot } from '../stage';
import { ModeTile, SubjectTile } from '../symbole';

/** failed: Gerät kann keine 3D-Grafik · broken: Dateien fehlen (meist Netz weg), Neuladen hilft */
export type EngineState = 'loading' | 'ready' | 'failed' | 'broken';

export function listSummary(l: VocabList) {
  return `${plural(l.entries.length, 'Vokabel', 'Vokabeln')} · ${lang(l.sourceLang).name} → ${lang(l.targetLang).name}`;
}

/** Kurzform für schmale Karten: „48 Vokabeln · EN → DE“. */
export const listSummaryShort = (l: VocabList) => `${plural(l.entries.length, 'Vokabel', 'Vokabeln')} · ${lang(l.sourceLang).short}\u00a0→\u00a0${lang(l.targetLang).short}`;

export function Home(props: {
  engine: Engine | null;
  engineState: EngineState;
  loaded: readonly LoadStep[];
  graphicsLost: boolean;
  /** Die Seite ist so weit gescrollt, dass von der Bühne nichts mehr zu sehen ist */
  onCover: (covered: boolean) => void;
}) {
  const page = useRef<HTMLElement>(null);
  const hero = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useStageSlot(props.engine, card, bar, page);
  const profile = useStore((s) => s.profile);
  useGlassDepth(props.engine, props.engineState === 'ready', card, `${profile.choice.world} ${profile.settings.daytime} ${profile.settings.season}`);
  const listen = useStore((st) => st.profile.settings.listen);
  const damaged = useStore((st) => st.damaged.length > 0);
  const unsaved = useStore((st) => st.unsaved);
  const content = useContent();
  const [worlds, setWorlds] = useState(false);
  const loading = props.engineState === 'loading';
  const failed = props.engineState === 'failed';
  const broken = props.engineState === 'broken';
  const lost = props.graphicsLost && !failed && !broken;
  const level = levelInfo(profile.xp);

  useEffect(() => {
    const el = hero.current;
    if (!el) return;
    const wide = matchMedia('(min-aspect-ratio: 5/4)');
    let seen = true;
    const tell = () => props.onCover(!seen && !wide.matches);
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.intersectionRatio > 0.04;
        tell();
      },
      { root: page.current, threshold: [0, 0.04, 0.1] },
    );
    io.observe(el);
    wide.addEventListener('change', tell);
    return () => {
      io.disconnect();
      wide.removeEventListener('change', tell);
      props.onCover(false);
    };
  }, []);

  const m = mode(profile.choice.mode);
  ghostBook.use((b) => b.rival);
  const ghost = m.id === 'lauf' ? rival(profile.worlds) : null;
  const best = profile.bests[`zeit.${profile.choice.seconds}`];
  const modeSub =
    m.id === 'abenteuer'
      ? `${totalStars(profile.adventure)} von ${STAGES.length * 3} Sternen`
      : m.id === 'zeit'
        ? `${profile.choice.seconds} Sekunden${best ? ` · Bestwert ${best}` : ''}`
        : m.id === 'pruefung'
          ? `${testLength(profile.choice.test).name}${content.ready ? ` · ${testSize(content, profile.choice.test)} Fragen` : ''}`
          : ghost
            ? `Mit Ghost · ${num(ghost.tape.distance)} m`
            : m.id === 'lauf' && profile.highscore
              ? `Rekord ${num(profile.highscore)} Punkte`
              : m.tagline;

  return (
    <main class="home" aria-label="Start" ref={page}>
      <section class="hero" ref={hero} aria-label="Runner">
        <header class="home-top" ref={bar}>
          <div class="home-bar">
            <span class="brand">
              <Mark size={34} />
              <b class="wordmark">
                Vocab<span>Runner</span>
              </b>
            </span>
            <button class="level-btn" onClick={() => go({ name: 'stats' })} aria-label={`Level ${level.level}, ${level.title}. Fortschritt ansehen`}>
              <LevelRing xp={profile.xp} size={40} />
            </button>
            <button class="round-btn light" onClick={openTimer} aria-label="Eiswürfel-Timer">
              <IconCube />
            </button>
            <button class="round-btn light" onClick={() => go({ name: 'settings' })} aria-label="Einstellungen">
              <IconGear />
            </button>
          </div>
          <div class="hello">
            <h1>{greeting(new Date().getHours())}</h1>
            <Today profile={profile} />
          </div>
        </header>

        {loading && (
          <div class="home-loading" role="status">
            <Steps done={props.loaded} />
          </div>
        )}

        <div class="home-card" ref={card}>
          <button class="place-pill" onClick={() => setWorlds(true)} aria-label={`Spielwelt: ${worldDef(profile.choice.world).name}. Ändern`}>
            <IconPin />
            <span>{worldDef(profile.choice.world).short}</span>
          </button>
          <div class="choice" role="group" aria-label="Was möchtest du spielen?">
            <button class="choice-row" onClick={() => go({ name: 'learn', subject: content.subject })} aria-label={`Fach: ${subject(content.subject).name}, ${content.title}. Ändern`}>
              <SubjectTile id={content.subject} />
              <span class="row-main">
                <span class="row-title">{subject(content.subject).name}</span>
                <span class="row-sub">
                  {content.title}
                  {listen && content.subject === 'vokabeln' ? ' · Hörmodus' : ''}
                </span>
              </span>
              <IconChevron />
            </button>
            <button class="choice-row" onClick={() => go({ name: 'modes' })} aria-label={`Spielmodus: ${m.name}. Ändern`}>
              <ModeTile id={m.id} />
              <span class="row-main">
                <span class="row-title">{m.name}</span>
                <span class="row-sub">{modeSub}</span>
              </span>
              <IconChevron />
            </button>
          </div>

          {damaged && (
            <button class="notice home-notice damage-notice" onClick={() => go({ name: 'settings' })}>
              <IconInfo />
              <span>
                <b>Ein Teil deiner Daten war nicht lesbar.</b> Alles andere ist da. Das Unlesbare ist aufgehoben, du findest es in den Einstellungen unter „Daten“.
              </span>
            </button>
          )}
          {unsaved && (
            <button class="notice home-notice damage-notice" onClick={() => go({ name: 'settings' })}>
              <IconInfo />
              <span>
                <b>Die letzten Änderungen sind noch nicht gespeichert.</b> Der Browser-Speicher ist voll oder gesperrt. Lass diesen Tab offen und exportiere in den Einstellungen unter „Daten“ eine Sicherung.
              </span>
            </button>
          )}
          {failed && (
            <p class="notice home-notice">
              <IconInfo />
              <span>
                <b>3D-Grafik nicht verfügbar.</b> Dieser Browser unterstützt kein WebGL. Quiz, Prüfungen, Listen und Fortschritt funktionieren trotzdem.
              </span>
            </p>
          )}
          {lost && (
            <p class="notice home-notice" role="status">
              <IconInfo />
              <span>
                <b>3D-Grafik unterbrochen.</b> Dein Gerät hat sie angehalten, meist weil der Speicher knapp ist. Dein Fortschritt ist gespeichert.
              </span>
            </p>
          )}
          {broken && (
            <p class="notice home-notice" role="status">
              <IconInfo />
              <span>
                <b>Die Spielwelt konnte nicht geladen werden.</b> Prüfe die Internetverbindung und lade die Seite neu. Deine Daten sind da.
              </span>
            </p>
          )}
          {!failed && !broken && !lost && !content.ready && (
            <p class="notice home-notice">
              <IconInfo />
              <span>{missingText(content)}</span>
            </p>
          )}

          {lost || broken ? (
            <button class="btn btn-primary btn-lg btn-block" onClick={() => void flush().finally(() => location.reload())}>
              Neu laden
            </button>
          ) : (
            <StartButton loading={loading} disabled={failed} />
          )}
        </div>
      </section>

      <div class="home-page">
        <Continue profile={profile} />
        <Own />
        <h2 class="section-title">Karten und Mindmaps</h2>
        <Tools />
        <h2 class="section-title">Prüfen und üben</h2>
        <Areas />
        <Standing profile={profile} />
      </div>

      <Sheet open={worlds} onClose={() => setWorlds(false)} title="Spielwelt">
        <WorldPicker onPick={() => setTimeout(() => setWorlds(false), 260)} />
      </Sheet>
    </main>
  );
}

/** Ein Satz unter der Begrüßung: das, was gerade am nächsten liegt */
function Today({ profile }: { profile: Profile }) {
  const due = mistakes.use((b) => dueMistakes(b.items, Date.now()).length);
  const today = profile.days[profile.days.length - 1];
  const n = today?.day === dayKey(Date.now()) ? today.correct + today.wrong : 0;
  return <p>{n ? `Heute schon ${plural(n, 'Frage', 'Fragen')} beantwortet.` : due ? `${plural(due, 'Aufgabe', 'Aufgaben')} aus deiner Fehlerliste ${due === 1 ? 'passt' : 'passen'} heute gut.` : 'Womit möchtest du lernen?'}</p>;
}

/** Angefangenes und zuletzt Gelerntes */
function Continue({ profile }: { profile: Profile }) {
  const exam = exams.use((b) => b.running);
  const talk = talks.use((b) => b.running);
  const round = useOpenRound();
  const recent = recentTopics(profile.topics, topicName, 3);
  if (!exam && !talk && !round && !recent.length) return null;
  const now = Date.now();
  const c = exam && counts(exam);
  return (
    <>
      <h2 class="section-title">Weiterlernen</h2>
      <div class="group">
        {exam && c && (
          <button class="row tone-pruefung" onClick={() => go({ name: 'exam', step: 'run' })}>
            <span class="tile" style="--tile:var(--tone)">
              <IconExam />
            </span>
            <span class="row-main">
              <span class="row-title">Prüfung: {exam.title}</span>
              <span class="row-sub">
                {c.done} von {c.total} Aufgaben beantwortet
              </span>
            </span>
            <span class="row-action">Fortsetzen</span>
          </button>
        )}
        {talk && (
          <button class="row tone-muendlich" onClick={() => go({ name: 'oral', step: 'run' })}>
            <span class="tile" style="--tile:var(--tone)">
              <IconSpeak />
            </span>
            <span class="row-main">
              <span class="row-title">Mündlich: {talk.title}</span>
              <span class="row-sub">
                Frage {talk.at + 1} von {talk.turns.length}
              </span>
            </span>
            <span class="row-action">Fortsetzen</span>
          </button>
        )}
        {round && (
          <button class="row tone-karten" onClick={() => go({ name: 'study', id: round.id })}>
            <span class="tile" style="--tile:var(--tone)">
              <IconCards />
            </span>
            <span class="row-main">
              <span class="row-title">Karten: {round.name}</span>
              <span class="row-sub">
                {round.done} von {round.total} Karten geschafft
              </span>
            </span>
            <span class="row-action">Fortsetzen</span>
          </button>
        )}
        {recent.map((r) => (
          <button
            class="row"
            key={r.id}
            onClick={() => {
              chooseTopic(r.id);
              go({ name: 'learn', subject: r.subject });
            }}
          >
            <SubjectTile id={r.subject} />
            <span class="row-main">
              <span class="row-title">{r.name}</span>
              <span class="row-sub">
                {r.sub} · {whenText(r.last, now)}
              </span>
            </span>
            {r.rate !== null && (
              <span class="row-value" title="Zuletzt richtig">
                {Math.round(r.rate * 100)} %
              </span>
            )}
            <IconChevron />
          </button>
        ))}
      </div>
    </>
  );
}

const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** Level, Lerntage der Woche und beste Serie auf einen Blick */
function Standing({ profile }: { profile: Profile }) {
  const l = levelInfo(profile.xp);
  const now = Date.now();
  const week = lastWeek(profile.days, now);
  const learned = week.filter(Boolean).length;
  const today = new Date(now).getDay();
  return (
    <>
      <h2 class="section-title">Dein Stand</h2>
      <button class="standing" onClick={() => go({ name: 'stats' })} aria-label={`Level ${l.level}, ${l.title}. In den letzten sieben Tagen an ${plural(learned, 'Tag', 'Tagen')} gelernt. Beste Serie ${profile.bestStreak}. Fortschritt ansehen`}>
        <span class="standing-level">
          <LevelRing xp={profile.xp} size={62} />
          <span>
            <b>{l.title}</b>
            <small>
              Level {l.level} · noch {num(l.span - l.into)} XP bis Level {l.level + 1}
            </small>
          </span>
          <IconChevron />
        </span>
        <span class="standing-week" aria-hidden="true">
          {week.map((on, i) => (
            <span key={i} class={on ? 'on' : ''}>
              <i />
              {i === 6 ? 'Heute' : DAYS[(today + 1 + i) % 7]}
            </span>
          ))}
        </span>
        <span class="standing-streak" aria-hidden="true">
          <span>
            Beste Serie <b>{profile.bestStreak}</b>
          </span>
          <StreakGates best={profile.bestStreak} />
        </span>
      </button>
    </>
  );
}

/** Eigene Buchseiten und Arbeitsblätter: zuletzt bearbeitete, alle und neue */
function Own() {
  const chosen = useStore((s) => s.profile.choice.subject);
  const materials = useStore((s) => s.materials);
  const [all, setAll] = useState(false);
  const latest = byDate(materials);
  // Das Fach lässt sich beim Hochladen noch ändern
  const to = MATERIAL_SUBJECTS.includes(chosen) ? chosen : (latest[0]?.subject ?? 'geschichte');
  return (
    <>
      <h2 class="section-title">Eigenes Material</h2>
      {latest.length > 0 && (
        <div class="group">
          {latest.slice(0, OWN).map((m) => (
            <MaterialRow key={m.id} m={m} />
          ))}
          {latest.length > OWN && (
            <button class="row board-more" onClick={() => setAll(true)}>
              Alle {num(latest.length)} anzeigen
            </button>
          )}
        </div>
      )}
      <button class="own" onClick={() => go({ name: 'upload', subject: to })}>
        <span class="own-icon">
          <IconUpload />
        </span>
        <span class="row-main">
          <b>Neues Material hochladen</b>
          <small>Aus Fotos, Scans, PDFs und Texten werden Fragen. Gelesen wird nur auf diesem Gerät.</small>
        </span>
        <IconChevron />
      </button>
      <Sheet open={all} onClose={() => setAll(false)} title="Eigenes Material">
        <MaterialList materials={latest} />
      </Sheet>
    </>
  );
}

/** So viele Materialien stehen direkt auf der Startseite */
const OWN = 3;

function missingText(c: ReturnType<typeof useContent>) {
  if (c.subject === 'vokabeln')
    return c.list ? (
      <>
        Für eine Runde braucht die Liste <b>mindestens drei Vokabeln</b> mit verschiedenen Bedeutungen.
      </>
    ) : (
      <>
        <b>Noch keine Vokabelliste.</b> Leg eine an – per Foto, Bild oder Tastatur.
      </>
    );
  if (c.material)
    return (
      <>
        „{c.material.name}“ braucht <b>mindestens drei Fragen</b> mit je zwei falschen Antworten.
      </>
    );
  return (
    <>
      <b>{subject(c.subject).name} spielst du mit deinen eigenen Seiten.</b> Fotos, Scans und PDFs werden nur auf diesem Gerät gelesen.
    </>
  );
}
