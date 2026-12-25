// Eine Trophäe als Bild (gerendert mit grafik/trophaeen.mjs). Noch nicht freigeschaltet: nur der Umriss.
import { useState } from 'preact/hooks';
import type { AchievementDef } from '../../vocab/achievements';
import { Badge } from './Badge';

const PICTURES = import.meta.glob<string>('./trophaeen/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

export function Trophaee({ a, locked, glint, now, class: cls }: { a: AchievementDef; locked?: boolean; /** Lichtstreif, der über das Metall wandert */ glint?: boolean; /** gleich laden, nicht erst beim Heranscrollen */ now?: boolean; class?: string }) {
  const [lost, setLost] = useState(false);
  const src = PICTURES[`./trophaeen/${a.id}.webp`];
  return (
    <span class={`trophaee${locked ? ' umriss' : ''}${cls ? ` ${cls}` : ''}`} aria-hidden="true">
      {lost || !src ? (
        <Badge a={a} locked={locked} class="trophaee-ersatz" />
      ) : (
        <img src={src} width={210} height={238} alt="" draggable={false} decoding="async" loading={now ? 'eager' : 'lazy'} onError={() => setLost(true)} />
      )}
      {glint && !locked && !lost && src && <i class="trophaee-glanz" style={`-webkit-mask-image:url(${src});mask-image:url(${src})`} />}
    </span>
  );
}
