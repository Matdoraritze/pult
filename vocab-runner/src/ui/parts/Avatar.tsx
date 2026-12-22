// Porträt einer Figur (Auswahl, Bestenliste) – gerendert aus dem 3D-Modell, siehe grafik/portraets.mjs.
import type { CharacterDef } from '../../game/characters';

const PORTRAITS = import.meta.glob<string>('./portraets/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

export function Avatar({ of, size = 56 }: { of: CharacterDef; size?: number }) {
  return <img class="avatar" src={PORTRAITS[`./portraets/${of.id}.webp`]} width={size} height={size} alt="" draggable={false} decoding="async" />;
}
