// Startbildschirm: Die Figur joggt im Hintergrund durch die gewählte Welt, unten liegt die Karte mit Fach, Modus und Start.
import { useRef, useState } from 'preact/hooks';
import type { Engine, LoadStep } from '../../game/engine';
import { testSize } from '../../lernen/runde';
import { lastWeek, levelInfo } from '../../lernen/stand';
import { testLength } from '../../lernen/testarten';
import { subject } from '../../lernen/faecher';
import { totalStars, STAGES } from '../../modi/abenteuer';
import { ghostBook, rival } from '../../modi/geister';
import { mode } from '../../modi/modi';
import { TREASURES } from '../../modi/schaetze';
import { worldDef } from '../../modi/welten';
import { travel } from '../../reise/reise';
import { lang } from '../../vocab/languages';
import { flush, useStore } from '../../vocab/store';
import type { VocabList } from '../../vocab/types';
import { CHARACTERS } from '../../game/characters';
import { ACHIEVEMENTS } from '../../vocab/achievements';
import { useGlassDepth } from '../design/Kulisse';
import { IconCards, IconMap, IconChart, IconChest, IconChevron, IconCube, IconGear, IconGlobe, IconInfo, IconPerson, IconPin, IconTrophy } from '../icons';
import { Sheet, num, plural } from '../kit';
import { Runway, Steps } from '../parts/Ladebild';
import { LevelRing } from '../parts/Level';
import { WorldPicker } from '../parts/Orte';
import { StartButton, useContent } from '../parts/Start';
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

export function Home(props: { engine: Engine | null; engineState: EngineState; loaded: readonly LoadStep[]; graphicsLost: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useStageSlot(props.engine, card, bar);
  const profile = useStore((s) => s.profile);
  useGlassDepth(props.engine, props.engineState === 'ready', card, `${profile.choice.world} ${profile.settings.daytime} ${profile.settings.season}`);
  const listen = useStore((st) => st.profile.settings.listen);
  const damaged = useStore((st) => st.damaged.length > 0);
  const content = useContent();
  const [worlds, setWorlds] = useState(false);
  const loading = props.engineState === 'loading';
  const failed = props.engineState === 'failed';
  const broken = props.engineState === 'broken';
  const lost = props.graphicsLost && !failed && !broken;
  const trophies = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;
  const found = TREASURES.filter((t) => profile.treasures[t.id]).length;
  const level = levelInfo(profile.xp);
  const week = lastWeek(profile.days, Date.now());
  const learned = week.filter(Boolean).length;
  // Hinweis-Punkt: eine neue Figur ist bezahlbar
  const canUnlock = CHARACTERS.some((c) => !profile.characters.includes(c.id) && c.price <= profile.coins);
  const m = mode(profile.choice.mode);
  ghostBook.use((b) => b.rival);
  const ghost = m.id === 'lauf' ? rival(profile.worlds) : null;
  const modeSub =
    m.id === 'abenteuer'
      ? `${totalStars(profile.adventure)} von ${STAGES.length * 3} Sternen`
      : m.id === 'zeit'
        ? `${profile.choice.seconds} Sekunden${profile.bests[`zeit.${profile.choice.seconds}`] ? ` · Bestwert ${profile.bests[`zeit.${profile.choice.seconds}`]}` : ''}`
        : m.id === 'pruefung'
          ? `${testLength(profile.choice.test).name}${content.ready ? ` · ${testSize(content, profile.choice.test)} Fragen` : ''}`
          : ghost
            ? `Mit Ghost · ${num(ghost.tape.distance)} m`
            : m.id === 'lauf' && profile.highscore
            ? `Rekord ${num(profile.highscore)} Punkte`
            : m.tagline;

  const trip = travel.use((b) => b.trip);

  return (
    <main class="home" aria-label="Start">
      <div class="home-top" ref={bar}>
        <div class="home-stats">
          <button class="level-pill" onClick={() => go({ name: 'stats' })} aria-label={`Level ${level.level}, ${level.title}. Fortschritt ansehen`}>
            <LevelRing xp={profile.xp} size={36} />
            <span class="level-name">{level.title}</span>
          </button>
          <span class="pill-stat" title="Münzen">
            <i class="coin" />
            <span class="tabular">{num(profile.coins)}</span>
          </span>
          {learned > 0 && (
            <span class="pill-stat week-dots" role="img" aria-label={`In den letzten 7 Tagen an ${learned} ${learned === 1 ? 'Tag' : 'Tagen'} gelernt`} title={`An ${learned} der letzten 7 Tage gelernt`}>
              {week.map((on, i) => (
                <i key={i} class={on ? 'on' : ''} />
              ))}
            </span>
          )}
        </div>
        <button class="round-btn light home-timer" onClick={openTimer} aria-label="Eiswürfel-Timer">
          <IconCube />
        </button>
        <button class="round-btn light" onClick={() => go({ name: 'settings' })} aria-label="Einstellungen">
          <IconGear />
        </button>
      </div>

      {loading && (
        <div class="home-loading" role="status">
          <Runway />
          <Steps done={props.loaded} />
        </div>
      )}

      <div class="home-bottom">
        <div class="home-card" ref={card}>
          <div class="home-head">
            <h1 class="wordmark">
              Vocab<span>Runner</span>
            </h1>
            <button class="place-pill" onClick={() => setWorlds(true)} aria-label={`Spielwelt: ${worldDef(profile.choice.world).name}. Ändern`}>
              <IconPin />
              <span>{worldDef(profile.choice.world).short}</span>
            </button>
          </div>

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
          {failed && (
            <p class="notice home-notice">
              <IconInfo />
              <span>
                <b>3D-Grafik nicht verfügbar.</b> Dieser Browser unterstützt kein WebGL. Listen, Material und Fortschritt funktionieren trotzdem.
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

          <nav class="home-kacheln" aria-label="Ohne Spiel lernen">
            <button class="kachel" onClick={() => go({ name: 'cards' })}>
              <IconCards />
              <span>
                <b>Lernkarten</b>
                <small>Zum Umdrehen</small>
              </span>
            </button>
            <button class="kachel" onClick={() => go({ name: 'maps' })}>
              <IconMap />
              <span>
                <b>Mindmaps</b>
                <small>Zum Überblicken</small>
              </span>
            </button>
          </nav>
          <nav class="home-nav five" aria-label="Bereiche">
            <button onClick={() => go({ name: 'characters' })} aria-label={canUnlock ? 'Figuren – neue Figur verfügbar' : 'Figuren'}>
              <IconPerson />
              Figuren
              {canUnlock && <i class="nav-dot" aria-hidden="true" />}
            </button>
            <button onClick={() => go({ name: 'treasures' })} aria-label={`Schätze – ${found} von ${TREASURES.length}`}>
              <IconChest />
              Schätze
              <small class="nav-count">
                {found}/{TREASURES.length}
              </small>
            </button>
            <button onClick={() => go({ name: 'travel' })} aria-label={trip ? `Lernreise nach ${trip.to.name}, ${Math.floor((trip.done / trip.total) * 100)} Prozent` : 'Lernreise'}>
              <IconGlobe />
              Reise
              {trip && <small class="nav-count">{Math.floor((trip.done / trip.total) * 100)} %</small>}
            </button>
            <button onClick={() => go({ name: 'trophies' })} aria-label={`Trophäen – ${trophies} von ${ACHIEVEMENTS.length}`}>
              <IconTrophy />
              Trophäen
              <small class="nav-count">
                {trophies}/{ACHIEVEMENTS.length}
              </small>
            </button>
            <button onClick={() => go({ name: 'stats' })}>
              <IconChart />
              Fortschritt
            </button>
          </nav>
        </div>
      </div>

      <Sheet open={worlds} onClose={() => setWorlds(false)} title="Spielwelt">
        <WorldPicker onPick={() => setTimeout(() => setWorlds(false), 260)} />
      </Sheet>
    </main>
  );
}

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
