// Fundstücke der Schatzsuche: kleine Zeichnungen aus zwei, drei Tönen je Werkstoff. Noch nicht Gefundenes steht als Schatten da.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type { TreasureDef } from '../../modi/schaetze';
import type { TreasureIcon } from '../../modi/schatz-symbole';

let uid = 0;

/** g: Kennung der Verläufe (Verlaufsnamen müssen im Dokument eindeutig sein) */
type Draw = (g: (name: string) => string) => JSX.Element;

const ART: Record<TreasureIcon, Draw> = {
  uhr: (g) => (
    <>
      <path d="M32 9.5a4.5 4.5 0 1 1 .1 0M32 14v4" fill="none" stroke="#a8741c" stroke-width="2.6" />
      <circle cx="32" cy="36" r="20" fill={g('gold')} />
      <circle cx="32" cy="36" r="16" fill="#fffaf0" />
      <circle cx="32" cy="36" r="16" fill="none" stroke="#9a6a18" stroke-width="1.4" />
      <path d="M32 22.5v2.6M32 46.9v2.6M18.5 36h2.6M42.9 36h2.6" stroke="#6b4a14" stroke-width="2" stroke-linecap="round" />
      <path d="M32 36V26.5M32 36l6.2 4" stroke="#2b2118" stroke-width="2.4" stroke-linecap="round" fill="none" />
      <circle cx="32" cy="36" r="1.9" fill="#2b2118" />
      <path d="M17 27a18 18 0 0 1 9-8" stroke="#fff3cf" stroke-width="2" stroke-linecap="round" fill="none" opacity=".9" />
    </>
  ),
  karte: (g) => (
    <g transform="rotate(-12 32 32)">
      <path d="M9 21a3 3 0 0 1 3-3h40a3 3 0 0 1 3 3v6a5 5 0 0 0 0 10v6a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3v-6a5 5 0 0 0 0-10v-6Z" fill={g('gold')} />
      <path d="M14 23h36v18H14z" fill="none" stroke="#9a6a18" stroke-width="1.3" stroke-dasharray="2.2 1.8" />
      <path d="M21 36.5v-6.2c0-2 1.5-3.3 3.6-3.3h7.8c2.1 0 3.6 1.3 3.6 3.3v6.2c0 .8-.5 1.3-1.3 1.3H22.3c-.8 0-1.3-.5-1.3-1.3Z" fill="#7a5110" />
      <path d="M23.3 30.5h10.4v3H23.3z" fill="#ffe9ae" />
      <path d="M40.5 28h6M40.5 32h6M40.5 36h4" stroke="#7a5110" stroke-width="1.8" stroke-linecap="round" />
    </g>
  ),
  note: (g) => (
    <>
      <path d="M12 33h40v17a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V33Z" fill={g('holz')} />
      <path d="M12 38h40v4H12z" fill="#e0b04a" />
      <circle cx="32" cy="46.5" r="3.6" fill="#e0b04a" />
      <path d="M12 33 17 13.5a3 3 0 0 1 2.9-2.2h24.2a3 3 0 0 1 2.9 2.2L52 33H12Z" fill={g('holzhell')} />
      <path d="M20 16h24l3 13H17l3-13Z" fill="#6d2333" />
      <path d="M28.5 27.5v-7.7l8-1.6v7.3" fill="none" stroke="#ffe0a0" stroke-width="1.9" stroke-linejoin="round" />
      <ellipse cx="26.7" cy="27.5" rx="2.3" ry="1.7" fill="#ffe0a0" />
      <ellipse cx="34.7" cy="25.5" rx="2.3" ry="1.7" fill="#ffe0a0" />
      <path d="M52 44h4.5v-4.5" fill="none" stroke="#c0922f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    </>
  ),
  kompass: (g) => (
    <>
      <circle cx="32" cy="33" r="22" fill={g('messing')} />
      <circle cx="32" cy="33" r="17.5" fill="#f4ead2" />
      <circle cx="32" cy="33" r="17.5" fill="none" stroke="#8a5d1a" stroke-width="1.3" />
      <path d="m32 19 3.2 10.8L46 33l-10.8 3.2L32 47l-3.2-10.8L18 33l10.8-3.2L32 19Z" fill="#dcc79a" />
      <path d="m41.2 23.8-6 12-6.4-5.6 12.4-6.4Z" fill="#c8402c" />
      <path d="m22.8 42.2 6-12 6.4 5.6-12.4 6.4Z" fill="#3d4654" />
      <circle cx="32" cy="33" r="2.3" fill="#8a5d1a" />
      <path d="M15 25a19.5 19.5 0 0 1 10-9.5" stroke="#fff0c8" stroke-width="2" stroke-linecap="round" fill="none" />
    </>
  ),
  laterne: (g) => (
    <>
      <path d="M22 17c0-7 4.5-11 10-11s10 4 10 11" fill="none" stroke="#5b626d" stroke-width="2.4" />
      <path d="M24 15h16l3 5H21l3-5Z" fill="#454c57" />
      <path d="M20.5 20h23l1.5 26h-26l1.5-26Z" fill={g('glut')} />
      <path d="M32 28.5c4 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 1.5-6 5.5-10Z" fill="#fff6d0" />
      <path d="M32 34c1.8 2 2.6 3.5 2.6 5a2.6 2.6 0 0 1-5.2 0c0-1.5.8-3 2.6-5Z" fill="#ff9a2e" />
      <path d="M26 20l-1 26M38 20l1 26M20 33h24" stroke="#454c57" stroke-width="1.7" />
      <path d="M17.5 46h29a2 2 0 0 1 2 2v3.5a2.5 2.5 0 0 1-2.5 2.5H18a2.5 2.5 0 0 1-2.5-2.5V48a2 2 0 0 1 2-2Z" fill="#454c57" />
      <path d="M19 49h26" stroke="#7b8492" stroke-width="1.6" stroke-linecap="round" />
    </>
  ),
  krone: (g) => (
    <>
      <path d="M11 44 8 20.5l12.5 8.8L32 12l11.5 17.3L56 20.5 53 44H11Z" fill={g('gold')} stroke="#a8741c" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M11 44h42v6.5a2.5 2.5 0 0 1-2.5 2.5h-37a2.5 2.5 0 0 1-2.5-2.5V44Z" fill={g('messing')} />
      <circle cx="32" cy="11.5" r="3.2" fill="#e0483a" />
      <circle cx="8" cy="19.5" r="2.8" fill="#3e8fe0" />
      <circle cx="56" cy="19.5" r="2.8" fill="#3e8fe0" />
      <path d="m32 27 5.5 7.5L32 42l-5.5-7.5L32 27Z" fill="#e0483a" />
      <path d="m32 27 2.2 7.5L32 42l-5.5-7.5L32 27Z" fill="#ff8375" />
      <circle cx="19" cy="48.5" r="2" fill="#fff0c0" />
      <circle cx="32" cy="48.5" r="2" fill="#fff0c0" />
      <circle cx="45" cy="48.5" r="2" fill="#fff0c0" />
    </>
  ),
  krug: (g) => (
    <>
      <path d="M22 18c-9 1-12 9-6.5 15M42 18c9 1 12 9 6.5 15" fill="none" stroke="#9c4a26" stroke-width="3.4" stroke-linecap="round" />
      <path d="M24 9h16v4c0 1.5-1.5 2-1.5 4 0 4 11 8 11 20 0 9.5-6.5 17-17.5 17s-17.5-7.5-17.5-17c0-12 11-16 11-20 0-2-1.5-2.5-1.5-4V9Z" fill={g('ton')} />
      <rect x="22" y="7" width="20" height="4.6" rx="2.3" fill="#b9582c" />
      <path d="M15.5 31.5h33v8.5h-33z" fill="#3a2320" opacity=".88" />
      <path d="M17 35.8l3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6 3-2.6 3 2.6" fill="none" stroke="#f3c98e" stroke-width="1.7" stroke-linejoin="round" />
      <path d="M20 45.5h24M23.5 27.5h17" stroke="#3a2320" stroke-width="1.7" opacity=".7" stroke-linecap="round" />
    </>
  ),
  frosch: (g) => (
    <>
      <path d="M10 48c-2-6 2-11 7-12M54 48c2-6-2-11-7-12" fill="none" stroke="#1d7a58" stroke-width="5" stroke-linecap="round" />
      <path d="M32 21c12 0 18 8 18 18.5S42 54 32 54s-18-4-18-14.5S20 21 32 21Z" fill={g('jade')} />
      <circle cx="21.5" cy="20" r="6.8" fill={g('jade')} />
      <circle cx="42.5" cy="20" r="6.8" fill={g('jade')} />
      <circle cx="21.5" cy="19.5" r="3.5" fill="#fff4d0" />
      <circle cx="42.5" cy="19.5" r="3.5" fill="#fff4d0" />
      <ellipse cx="21.5" cy="19.5" rx="1.3" ry="2.8" fill="#14352a" />
      <ellipse cx="42.5" cy="19.5" rx="1.3" ry="2.8" fill="#14352a" />
      <path d="M19.5 34c4 4.5 21 4.5 25 0" fill="none" stroke="#0f5a40" stroke-width="2" stroke-linecap="round" />
      <path d="M24 45c4 3 12 3 16 0" fill="none" stroke="#bff0d6" stroke-width="1.8" stroke-linecap="round" opacity=".7" />
      <path d="M19 29c2-3 5-4.5 8-5" stroke="#d8ffe9" stroke-width="2" stroke-linecap="round" fill="none" opacity=".8" />
    </>
  ),
  tafel: (g) => (
    <>
      <path d="M13 14.5 20 9l26 1.5 6.5 6L51 49l-6 6-28-1.5-6-7 2-32Z" fill={g('stein')} />
      <path d="M46 10.5 52.5 16.5 51 49l-6 6 1-44.5Z" fill="#6d7168" opacity=".55" />
      <path d="M19 19.5h5v5h-5zM28 19h6M28 23.5h9M20 31l3-3 3 3-3 3-3-3ZM30 29h9M30 33.5h5M19.5 39.5h6v4h-6zM30 39h8.5M30 43.5h6M20 48.5h15" fill="none" stroke="#4a4e47" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M14.5 22c-1 4 1 6-.5 10M12.5 40c2 1 3 3 2.5 6" stroke="#5f9a4a" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".8" />
    </>
  ),
  sonne: (g) => (
    <>
      <path d="m32 4 4 8 7.5-5 .8 9 8.9-1.5-2.5 8.7 9 .8-5 7.5 8 4-8 4 5 7.5-9 .8 2.5 8.7-8.9-1.5-.8 9-7.5-5-4 8-4-8-7.5 5-.8-9-8.9 1.5 2.5-8.7-9-.8 5-7.5-8-4 8-4-5-7.5 9-.8-2.5-8.7 8.9 1.5.8-9 7.5 5 4-8Z" fill={g('gold')} transform="translate(3.2 3) scale(.9)" />
      <circle cx="32" cy="32" r="15.5" fill={g('messing')} />
      <circle cx="32" cy="32" r="15.5" fill="none" stroke="#8a5d1a" stroke-width="1.3" />
      <path d="M25 29.5c1-1.5 3-1.5 4 0M35 29.5c1-1.5 3-1.5 4 0" stroke="#6b4310" stroke-width="2" stroke-linecap="round" fill="none" />
      <path d="M32 30.5v4.5h-2M26 38.5c3.5 3 8.5 3 12 0" stroke="#6b4310" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    </>
  ),
  kristall: (g) => (
    <>
      <path d="M32 55 10 30l7-14.5 9-3.5 6 6 6-6 9 3.5L54 30 32 55Z" fill={g('kristall')} />
      <path d="M32 55 22 29l10-11 10 11-10 26Z" fill="#d6fbff" opacity=".6" />
      <path d="M10 30h12l-5-14.5M54 30H42l5-14.5M22 29h20" fill="none" stroke="#e9feff" stroke-width="1.3" opacity=".8" />
      <path d="M32 55 22 29 26 12l6 6-10 11" fill="#fff" opacity=".28" />
      <path d="M17 21.5l2-3" stroke="#fff" stroke-width="2.2" stroke-linecap="round" />
    </>
  ),
  maske: (g) => (
    <>
      <path d="M20 16 14 4l9 6 3-7 6 8 6-8 3 7 9-6-6 12H20Z" fill="#2f9c78" />
      <path d="M23 15 20 7l6 5 6-6 6 6 6-5-3 8H23Z" fill="#e9b84a" />
      <path d="M15 17h34c2 8 1 18-3 26-3 6-8 13-14 13s-11-7-14-13c-4-8-5-18-3-26Z" fill={g('gold')} />
      <path d="M15 17h34l.5 5h-35l.5-5Z" fill="#2f9c78" />
      <path d="M20 29c3-3 7-2.5 9 .5-2 3.5-7 4-9-.5ZM44 29c-3-3-7-2.5-9 .5 2 3.5 7 4 9-.5Z" fill="#2b1c10" />
      <circle cx="25" cy="29.8" r="1.5" fill="#7df2d0" />
      <circle cx="39" cy="29.8" r="1.5" fill="#7df2d0" />
      <path d="m32 29 3.5 9h-7L32 29Z" fill="#b57d1c" />
      <path d="M24 44h16v3.5c-3 3-13 3-16 0V44Z" fill="#2b1c10" />
      <path d="M27 44v4M32 44v5M37 44v4" stroke="#fff1c4" stroke-width="2" />
      <path d="M17 35l4 1.5M17.5 39l4 1M47 35l-4 1.5M46.5 39l-4 1" stroke="#c8402c" stroke-width="2" stroke-linecap="round" />
    </>
  ),
};

const RAMPS: Record<string, [string, string, string]> = {
  gold: ['#ffeaa3', '#f2bd3f', '#c58a1a'],
  messing: ['#f5d58a', '#cf9a3a', '#93631b'],
  holz: ['#8a4e2c', '#6d3a20', '#4a2514'],
  holzhell: ['#b87244', '#935430', '#6f3b20'],
  glut: ['#ffe9a6', '#ffbf57', '#e07f24'],
  ton: ['#e79158', '#cc6a37', '#96431f'],
  jade: ['#8be3b8', '#3cb685', '#17754f'],
  stein: ['#c2c5b8', '#9da194', '#7a7f73'],
  kristall: ['#a9f6ff', '#4fc3e8', '#6a63d8'],
};

export function Treasure({ of, size = 64, hidden }: { of: TreasureDef; size?: number; hidden?: boolean }) {
  const id = useMemo(() => `sz${++uid}`, []);
  return (
    <span class={`schatz r-${of.rarity === 'legendär' ? 'legend' : of.rarity}${hidden ? ' hidden' : ''}`} style={`--size:${size}px`} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <defs>
          {Object.entries(RAMPS).map(([name, [a, b, c]]) => (
            <linearGradient id={`${id}-${name}`} key={name} x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stop-color={a} />
              <stop offset="0.5" stop-color={b} />
              <stop offset="1" stop-color={c} />
            </linearGradient>
          ))}
        </defs>
        {ART[of.icon]((name) => `url(#${id}-${name})`)}
      </svg>
    </span>
  );
}
