// Flaches Vorschaubild einer Figur (für die Auswahl) – aus denselben Farben wie das 3D-Modell.
import type { Look } from '../../game/characters';

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Farbe mit Weiß mischen (k = Anteil Weiß). */
const tint = (c: number, k: number) => {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const m = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${m(r)}, ${m(g)}, ${m(b)})`;
};
const shade = (c: number, k: number) => {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`;
};

export function Avatar({ look: L, size = 56 }: { look: Look; size?: number }) {
  const skin = hex(L.skin);
  const human = L.head !== 'robot' && L.head !== 'helmet' && L.head !== 'fox';
  // helle Figuren (Roboter, Raumanzug) brauchen einen kräftigeren Hintergrund, sonst verschwinden sie auf Weiß
  const pale = Math.min((L.top >> 16) & 255, (L.top >> 8) & 255, L.top & 255) > 200;
  const backdrop = pale ? tint(L.accent, 0.5) : tint(L.top, 0.78);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" class="avatar">
      <circle cx="32" cy="32" r="32" fill={backdrop} />
      <clipPath id={`av-${L.top}-${L.head}`}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clip-path={`url(#av-${L.top}-${L.head})`}>
        {L.tail && <path d="M46 62c8-2 13-9 12-17-3 2-6 2-9 1 1 6-1 11-5 14Z" fill={hex(L.top)} />}
        {L.pack && <rect x="14" y="44" width="36" height="22" rx="8" fill={hex(L.pack.dark)} />}
        <path d="M9 66c0-13 10-20.5 23-20.5S55 53 55 66Z" fill={hex(L.top)} />
        {L.topStyle === 'hoodie' && <path d="M21 47.5c2.5 4.5 6.5 6.6 11 6.6s8.5-2.1 11-6.6" fill="none" stroke={hex(L.topDark)} stroke-width="5" stroke-linecap="round" />}
        {L.topStyle === 'jacket' && <path d="M32 50v16" stroke={hex(L.accent)} stroke-width="2" />}
        {L.topStyle === 'jacket' && <path d="M24 47.2 32 53l8-5.8" fill="none" stroke={hex(L.topDark)} stroke-width="4" stroke-linejoin="round" />}
        {L.topStyle === 'jersey' && <rect x="8" y="55" width="48" height="4" fill={hex(L.accent)} />}
        {L.topStyle === 'fur' && <ellipse cx="32" cy="60" rx="9" ry="10" fill={hex(L.accent)} />}
        {L.topStyle === 'robot' && <circle cx="32" cy="57" r="4.5" fill={hex(L.accent)} stroke={hex(L.topDark)} stroke-width="2.5" />}
        {L.topStyle === 'suit' && (
          <>
            <rect x="25" y="53" width="14" height="8" rx="2" fill={hex(L.topDark)} />
            <circle cx="29" cy="57" r="1.4" fill={hex(L.accent)} />
            <circle cx="33" cy="57" r="1.4" fill="#34c759" />
            <circle cx="37" cy="57" r="1.4" fill="#0a84ff" />
          </>
        )}
        {L.pack && L.topStyle !== 'suit' && (
          <>
            <path d="M22 47v19" stroke={hex(L.pack.dark)} stroke-width="3" />
            <path d="M42 47v19" stroke={hex(L.pack.dark)} stroke-width="3" />
          </>
        )}
        <rect x="28" y="38" width="8" height="10" rx="3" fill={L.head === 'robot' ? hex(L.topDark) : skin} />
      </g>

      {L.head === 'robot' && (
        <>
          <path d="M42 20.5v-6" stroke={hex(L.topDark)} stroke-width="1.6" />
          <circle cx="42" cy="13.5" r="2.2" fill="#ff453a" />
          <rect x="17.5" y="24" width="4" height="9" rx="2" fill={hex(L.topDark)} />
          <rect x="42.5" y="24" width="4" height="9" rx="2" fill={hex(L.topDark)} />
          <rect x="20" y="16.5" width="24" height="24" rx="7" fill={hex(L.headColor)} />
          <rect x="22.5" y="24" width="19" height="7" rx="3.5" fill="#1b2430" />
          <circle cx="28" cy="27.5" r="1.8" fill={hex(L.headColor2)} />
          <circle cx="36" cy="27.5" r="1.8" fill={hex(L.headColor2)} />
          <rect x="28" y="34.5" width="8" height="1.6" rx="0.8" fill={shade(L.headColor, 0.7)} />
        </>
      )}
      {L.head === 'helmet' && (
        <>
          <circle cx="32" cy="28" r="15.5" fill={hex(L.headColor)} />
          <ellipse cx="32" cy="29" rx="11.5" ry="9" fill={hex(L.headColor2)} />
          <ellipse cx="27.5" cy="26" rx="3.5" ry="2" fill="#fff" opacity="0.45" />
          <rect x="45" y="22" width="3.5" height="5" rx="1.2" fill={hex(L.accent)} />
        </>
      )}
      {L.head === 'fox' && (
        <>
          <path d="M20 22 19 8.5l10 8Z" fill={skin} />
          <path d="M44 22l1-13.5-10 8Z" fill={skin} />
          <path d="M21.2 19.5 20.6 12l5 4.6Z" fill={hex(L.headColor)} />
          <path d="M42.8 19.5l.6-7.5-5 4.6Z" fill={hex(L.headColor)} />
          <circle cx="32" cy="28" r="12.5" fill={skin} />
          <path d="M20.5 30c3 0 6.5 2 11.5 2s8.5-2 11.5-2c-1 6.5-5.8 10.5-11.5 10.5S21.5 36.5 20.5 30Z" fill={hex(L.headColor)} />
          <circle cx="27" cy="26.5" r="1.7" fill={hex(L.eye)} />
          <circle cx="37" cy="26.5" r="1.7" fill={hex(L.eye)} />
          <ellipse cx="32" cy="32.5" rx="2.4" ry="1.7" fill={hex(L.headColor2)} />
        </>
      )}
      {human && (
        <>
          {L.hairStyle === 'ponytail' && <ellipse cx="45.5" cy="31" rx="4.2" ry="8.5" fill={hex(L.hair)} />}
          {L.hairStyle === 'curly' &&
            [
              [21, 22], [24.5, 16.5], [31, 14], [38, 15.5], [42.5, 20.5], [44, 27], [20, 28.5],
            ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.6" fill={hex(L.hair)} />)}
          {L.head !== 'headphones' && (
            <>
              <circle cx="20" cy="29" r="2.6" fill={skin} />
              <circle cx="44" cy="29" r="2.6" fill={skin} />
            </>
          )}
          <circle cx="32" cy="28" r="12" fill={skin} />
          {(L.hairStyle === 'short' || L.hairStyle === 'ponytail') && (
            <path d="M19.8 27.5c0-8.2 5.4-13 12.2-13s12.2 4.8 12.2 13c-2.6-3.6-6.6-5.6-12.2-5.6s-9.6 2-12.2 5.6Z" fill={hex(L.hair)} />
          )}
          {L.hairStyle === 'curly' && <path d="M20 26c1-7.5 6-11.5 12-11.5s11 4 12 11.5c-3-3.4-7-5-12-5s-9 1.6-12 5Z" fill={hex(L.hair)} />}
          <circle cx="27.5" cy="29" r="1.6" fill={hex(L.eye)} />
          <circle cx="36.5" cy="29" r="1.6" fill={hex(L.eye)} />
          <path d="M28.8 33.6c1.8 1.5 4.6 1.5 6.4 0" fill="none" stroke={shade(L.skin, 0.72)} stroke-width="1.4" stroke-linecap="round" />
          {L.glasses && (
            <g fill="none" stroke="#1d1d1f" stroke-width="1.3">
              <circle cx="27.5" cy="29" r="3.4" />
              <circle cx="36.5" cy="29" r="3.4" />
              <path d="M30.9 28.6h2.2" />
            </g>
          )}
          {L.head === 'cap' && (
            <>
              <path d="M19.4 25.5c0-7.6 5.6-12.4 12.6-12.4s12.6 4.8 12.6 12.4Z" fill={hex(L.headColor)} />
              <path d="M19.6 25.5h-7c0-2.2 1.4-3.3 3.2-3.3h3.8Z" fill={hex(L.headColor2)} />
              <circle cx="32" cy="13.4" r="1.4" fill={hex(L.headColor2)} />
            </>
          )}
          {L.head === 'beanie' && (
            <>
              <path d="M19 25c0-8.2 5.8-13.5 13-13.5S45 16.8 45 25Z" fill={hex(L.headColor)} />
              <rect x="18" y="22" width="28" height="5.5" rx="2.75" fill={shade(L.headColor, 0.86)} />
              <circle cx="32" cy="10.5" r="3.4" fill={hex(L.headColor2)} />
            </>
          )}
          {L.head === 'headphones' && (
            <>
              <path d="M18.5 29c0-9 6-15.6 13.5-15.6S45.5 20 45.5 29" fill="none" stroke={hex(L.headColor)} stroke-width="2.6" />
              <rect x="15" y="24.5" width="7" height="11" rx="3.5" fill={hex(L.headColor)} />
              <rect x="42" y="24.5" width="7" height="11" rx="3.5" fill={hex(L.headColor)} />
              <rect x="16.8" y="27" width="3.4" height="6" rx="1.7" fill={hex(L.headColor2)} />
              <rect x="43.8" y="27" width="3.4" height="6" rx="1.7" fill={hex(L.headColor2)} />
            </>
          )}
          {L.head === 'headband' && <rect x="19.6" y="20.5" width="24.8" height="3.6" rx="1.8" fill={hex(L.headColor)} />}
        </>
      )}
    </svg>
  );
}
