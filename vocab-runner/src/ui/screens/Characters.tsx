// Figurenauswahl: Die Figur steht groß auf der 3D-Bühne (live), unten die Auswahl mit Preis und Freischalten.
import { useEffect, useRef, useState } from 'preact/hooks';
import { CHARACTERS, characterById } from '../../game/characters';
import type { Engine } from '../../game/engine';
import { buyCharacter, getState, selectCharacter, useStore } from '../../vocab/store';
import { IconBack, IconCheck, IconLock } from '../icons';
import { num } from '../kit';
import { Avatar } from '../parts/Avatar';
import { back } from '../router';
import { useStageSlot } from '../stage';

export function Characters({ engine }: { engine: Engine | null }) {
  const profile = useStore((s) => s.profile);
  const [shown, setShown] = useState(profile.character);
  /** gerade freigeschaltete Figur (für die Bestätigung unter dem Knopf) */
  const [fresh, setFresh] = useState<string | null>(null);
  /** Figur wird noch geladen (nur bei langsamem Netz zu sehen) bzw. ist ohne Netz nicht zu haben */
  const [waiting, setWaiting] = useState<'loading' | 'missing' | null>(null);
  const def = characterById(shown);
  const owned = profile.characters.includes(def.id);
  const active = profile.character === def.id;
  const missing = def.price - profile.coins;
  const bar = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  useStageSlot(engine, panel, bar);

  // Bühne: Kamera schwenkt um die Figur, die angesehene Figur zeigen; beim Verlassen wieder die gewählte
  useEffect(() => {
    if (!engine) return;
    engine.rig.showcaseTarget = 1;
    return () => {
      engine.rig.showcaseTarget = 0;
    };
  }, [engine]);
  useEffect(() => {
    if (!engine) return;
    let current = true;
    const show = () => {
      setWaiting(null);
      const timer = setTimeout(() => current && setWaiting('loading'), 250);
      void engine.setCharacter(shown).then((ok) => {
        clearTimeout(timer);
        if (current) setWaiting(ok ? null : 'missing');
      });
    };
    show();
    addEventListener('online', show);
    return () => {
      current = false;
      removeEventListener('online', show);
    };
  }, [engine, shown]);
  // beim Verlassen die tatsächlich gewählte Figur (aktueller Stand, nicht der vom letzten Zeichnen)
  useEffect(
    () => () => {
      engine?.setCharacter(getState().profile.character);
    },
    [engine],
  );

  const act = () => {
    if (owned) {
      selectCharacter(def.id);
      return;
    }
    if (buyCharacter(def.id)) {
      if (engine) {
        engine.sfx.achievement();
        engine.preview('jump');
      }
      setFresh(def.id);
    }
  };

  return (
    <div class="chars" aria-label="Figuren">
      <header class="chars-top" ref={bar}>
        <button class="round-btn" onClick={() => back({ name: 'home' })} aria-label="Zurück zum Start">
          <IconBack />
        </button>
        <h1>Figuren</h1>
        <span class="pill-stat" aria-label={`${profile.coins} Münzen`}>
          <i class="coin" />
          <span class="tabular">{num(profile.coins)}</span>
        </span>
      </header>

      <section class="chars-panel" ref={panel}>
        <div class="chars-info">
          <h2>{def.name}</h2>
          <div class="chars-preview" role="group" aria-label="Bewegung vorführen">
            <button class="chip-btn" onClick={() => engine?.preview('jump')}>
              Springen
            </button>
            <button class="chip-btn" onClick={() => engine?.preview('slide')}>
              Rutschen
            </button>
          </div>
          <p>{def.tagline}</p>
        </div>

        <div class="chars-strip" role="listbox" aria-label="Figur ansehen">
          {CHARACTERS.map((c) => {
            const has = profile.characters.includes(c.id);
            return (
              <button
                key={c.id}
                role="option"
                aria-selected={c.id === shown ? 'true' : 'false'}
                class={`char-card${c.id === shown ? ' shown' : ''}${has ? '' : ' locked'}`}
                onClick={() => {
                  engine?.sfx.tap();
                  setShown(c.id);
                }}
              >
                <span class={`char-avatar${c.id === shown && waiting === 'loading' ? ' loading' : ''}`}>
                  <Avatar of={c} size={60} />
                  {c.id === profile.character && (
                    <span class="char-active" aria-label="ausgewählt">
                      <IconCheck />
                    </span>
                  )}
                  {!has && (
                    <span class="char-lock">
                      <IconLock />
                    </span>
                  )}
                </span>
                <span class="char-name">{c.name}</span>
                <span class="char-price">
                  {has ? (
                    c.id === profile.character ? 'Aktiv' : 'Deine'
                  ) : (
                    <>
                      <i class="coin" />
                      {num(c.price)}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {active ? (
          <button class="btn btn-secondary btn-lg btn-block" disabled>
            <IconCheck />
            Ausgewählt
          </button>
        ) : owned ? (
          <button class="btn btn-primary btn-lg btn-block" onClick={act}>
            Auswählen
          </button>
        ) : missing > 0 ? (
          <button class="btn btn-secondary btn-lg btn-block" disabled>
            Noch {num(missing)} Münzen
          </button>
        ) : (
          <button class="btn btn-primary btn-lg btn-block" onClick={act}>
            Freischalten · <i class="coin" /> {num(def.price)}
          </button>
        )}
        <p class={`chars-note${waiting === 'missing' ? ' info' : fresh === shown ? ' done' : ''}`} role="status">
          {waiting === 'missing'
            ? `${def.name} braucht einmal eine Internetverbindung, um hier zu erscheinen.`
            : fresh === shown
              ? `${def.name} ist freigeschaltet und läuft ab jetzt für dich.`
              : 'Münzen sammelst du beim Laufen, mit Combos und für Erfolge.'}
        </p>
      </section>
    </div>
  );
}
