// Bilder der Spielwelten (im Spiel aufgenommen) und die Weltauswahl.
import { useState } from 'preact/hooks';
import { WORLDS, type WorldDef, type WorldId } from '../../modi/welten';
import { levelOf } from '../../lernen/stand';
import { buyWorld, setChoice, useStore } from '../../vocab/store';
import { IconCheck, IconLock } from '../icons';
import { num } from '../kit';

export type PlaceImage = 'stadt' | 'tempel' | 'platz' | 'hoehle' | 'abend';
const IMAGES = import.meta.glob<string>('./orte/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

export const PlacePicture = ({ of, class: cls }: { of: PlaceImage; class?: string }) => (
  <img class={`place-img${cls ? ` ${cls}` : ''}`} src={IMAGES[`./orte/${of}.webp`]} width={768} height={432} alt="" loading="lazy" decoding="async" draggable={false} />
);

/** Zwei Weltkarten nebeneinander bzw. untereinander; gesperrte zeigen, wie man sie öffnet. */
export function WorldPicker({ onPick }: { onPick?: (id: WorldId) => void }) {
  const { worlds, coins, xp, choice } = useStore((s) => s.profile);
  const [fresh, setFresh] = useState<WorldId | null>(null);
  const pick = (w: WorldDef) => {
    if (worlds.includes(w.id)) {
      setChoice({ world: w.id });
      onPick?.(w.id);
    } else if (buyWorld(w.id)) {
      setFresh(w.id);
      onPick?.(w.id);
    }
  };
  return (
    <div class="worlds" role="group" aria-label="Spielwelt">
      {WORLDS.map((w) => {
        const open = worlds.includes(w.id);
        const on = open && choice.world === w.id;
        const affordable = coins >= w.price;
        return (
          <div class={`world${on ? ' on' : ''}${open ? '' : ' locked'}${fresh === w.id ? ' fresh' : ''}`} key={w.id}>
            <button class="world-card" aria-pressed={on ? 'true' : 'false'} disabled={!open && !affordable} onClick={() => pick(w)} aria-label={open ? w.name : `${w.name} für ${w.price} Münzen freischalten`}>
              <PlacePicture of={w.id} />
              <span class="world-text">
                <b>{w.name}</b>
                <small>{w.tagline}</small>
              </span>
              {on && (
                <span class="world-mark">
                  <IconCheck />
                </span>
              )}
              {!open && (
                <span class="world-lock">
                  <IconLock />
                  <span>
                    <i class="coin" /> {num(w.price)}
                  </span>
                </span>
              )}
            </button>
            {!open && (
              <p class="world-note">
                Öffnet sich mit Level {w.level} von selbst (du bist auf Level {levelOf(xp)}){affordable ? ' – oder jetzt für Münzen.' : '.'}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
