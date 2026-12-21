// Startbildschirm: Die Figur joggt im Hintergrund durch die Stadt, unten liegt die Karte zum Loslegen.
import { useState } from 'preact/hooks';
import { lang } from '../../vocab/languages';
import { setActiveList, useStore } from '../../vocab/store';
import type { VocabList } from '../../vocab/types';
import { CHARACTERS } from '../../game/characters';
import { ACHIEVEMENTS } from '../../vocab/achievements';
import { IconBook, IconChart, IconCheck, IconChevron, IconCrown, IconGear, IconInfo, IconPerson, IconPlay, IconPlus, IconTrophy } from '../icons';
import { LangTag, Sheet, num, plural } from '../kit';
import { canPlay } from '../quiz-provider';
import { go } from '../router';

export type EngineState = 'loading' | 'ready' | 'failed';

export function listSummary(l: VocabList) {
  return `${plural(l.entries.length, 'Vokabel', 'Vokabeln')} · ${lang(l.sourceLang).name} → ${lang(l.targetLang).name}`;
}

export function Home(props: { engineState: EngineState }) {
  const profile = useStore((s) => s.profile);
  const lists = useStore((s) => s.lists);
  const [picker, setPicker] = useState(false);
  const list = lists.find((l) => l.id === profile.activeListId) ?? lists[0] ?? null;
  const playable = canPlay(list);
  const loading = props.engineState === 'loading';
  const failed = props.engineState === 'failed';
  const trophies = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;
  // Hinweis-Punkt: eine neue Figur ist bezahlbar
  const canUnlock = CHARACTERS.some((c) => !profile.characters.includes(c.id) && c.price <= profile.coins);

  return (
    <main class="home" aria-label="Start">
      <div class="home-top">
        <div class="home-stats">
          <span class="pill-stat" title="Rekord">
            <IconCrown class="pill-icon" />
            <span class="tabular">{num(profile.highscore)}</span>
            <small>Rekord</small>
          </span>
          <span class="pill-stat" title="Münzen">
            <i class="coin" />
            <span class="tabular">{num(profile.coins)}</span>
          </span>
        </div>
        <button class="round-btn light" onClick={() => go({ name: 'settings' })} aria-label="Einstellungen">
          <IconGear />
        </button>
      </div>

      <div class="home-bottom">
        <div class="home-card">
          <h1 class="wordmark">
            Vocab<span>Runner</span>
          </h1>
          <p class="tagline">Vokabeln lernen. Im Vorbeilaufen.</p>

          {list ? (
            <button class="list-picker" onClick={() => setPicker(true)} aria-label={`Vokabelliste: ${list.name}. Ändern`}>
              <LangTag code={lang(list.sourceLang).short} />
              <span class="row-main">
                <span class="row-title">{list.name}</span>
                <span class="row-sub">{listSummary(list)}</span>
              </span>
              <IconChevron />
            </button>
          ) : (
            <button class="list-picker" onClick={() => go({ name: 'lists' })}>
              <span class="lang-tag">
                <IconPlus />
              </span>
              <span class="row-main">
                <span class="row-title">Erste Liste anlegen</span>
                <span class="row-sub">Foto, Bild oder eintippen</span>
              </span>
              <IconChevron />
            </button>
          )}

          {failed && (
            <p class="notice home-notice">
              <IconInfo />
              <span>
                <b>3D-Grafik nicht verfügbar.</b> Dieser Browser unterstützt kein WebGL. Die Vokabelverwaltung funktioniert trotzdem.
              </span>
            </p>
          )}
          {!failed && list && !playable && (
            <p class="notice home-notice">
              <IconInfo />
              <span>
                Für eine Runde braucht die Liste <b>mindestens drei Vokabeln</b> mit verschiedenen Bedeutungen.
              </span>
            </p>
          )}

          {!failed && list && !playable ? (
            <button class="btn btn-primary btn-lg btn-block" onClick={() => go({ name: 'list', id: list.id })}>
              <IconPlus />
              Vokabeln hinzufügen
            </button>
          ) : (
            <button class="btn btn-primary btn-lg btn-block play-btn" disabled={!playable || loading || failed} onClick={() => go({ name: 'play' })}>
              {loading ? (
                'Wird geladen …'
              ) : (
                <>
                  <IconPlay />
                  Spielen
                </>
              )}
            </button>
          )}

          <nav class="home-nav" aria-label="Bereiche">
            <button onClick={() => go({ name: 'lists' })}>
              <IconBook />
              Vokabeln
            </button>
            <button onClick={() => go({ name: 'characters' })} aria-label={canUnlock ? 'Figuren – neue Figur verfügbar' : 'Figuren'}>
              <IconPerson />
              Figuren
              {canUnlock && <i class="nav-dot" aria-hidden="true" />}
            </button>
            <button onClick={() => go({ name: 'trophies' })} aria-label={`Erfolge – ${trophies} von ${ACHIEVEMENTS.length}`}>
              <IconTrophy />
              Erfolge
              <small class="nav-count">
                {trophies}/{ACHIEVEMENTS.length}
              </small>
            </button>
            <button onClick={() => go({ name: 'stats' })}>
              <IconChart />
              Statistik
            </button>
          </nav>
        </div>
      </div>

      <Sheet open={picker} onClose={() => setPicker(false)} title="Liste wählen">
        <div class="group picker-group">
          {lists.map((l) => (
            <button
              key={l.id}
              class="row"
              onClick={() => {
                setActiveList(l.id);
                setPicker(false);
              }}
              aria-pressed={l.id === list?.id ? 'true' : 'false'}
            >
              <LangTag code={lang(l.sourceLang).short} />
              <span class="row-main">
                <span class="row-title">{l.name}</span>
                <span class="row-sub">{listSummary(l)}</span>
              </span>
              {l.id === list?.id && <IconCheck class="row-check" />}
            </button>
          ))}
        </div>
        <button
          class="btn btn-secondary btn-block sheet-foot"
          onClick={() => {
            setPicker(false);
            go({ name: 'lists' });
          }}
        >
          Listen verwalten
        </button>
      </Sheet>
    </main>
  );
}
