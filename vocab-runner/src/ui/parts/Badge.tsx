// Erfolgs-Abzeichen: runde Medaille in der Farbe der Stufe (Bronze, Silber, Gold) mit eigenem Symbol.
import type { JSX } from 'preact';
import type { AchievementDef, BadgeIcon } from '../../vocab/achievements';

const S = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

const GLYPHS: Record<BadgeIcon, JSX.Element> = {
  target: (
    <g {...S}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    </g>
  ),
  books: (
    <g {...S}>
      <rect x="4" y="5" width="4.2" height="14.5" rx="1" />
      <rect x="9.6" y="5" width="4.2" height="14.5" rx="1" />
      <path d="m15.4 6.4 3.6-.9 3 13.3-3.6.9-3-13.3Z" />
      <path d="M4 8.5h4.2M9.6 8.5h4.2" />
    </g>
  ),
  hundred: (
    <g {...S} stroke-width="1.9">
      <path d="m3.6 8.6 2.2-1.6v10" />
      <ellipse cx="11.4" cy="12" rx="2.6" ry="4.8" />
      <ellipse cx="18.2" cy="12" rx="2.6" ry="4.8" />
    </g>
  ),
  cap: (
    <g {...S}>
      <path d="M2.5 9.6 12 5.2l9.5 4.4L12 14 2.5 9.6Z" />
      <path d="M6.6 11.6v4.1c0 1.5 2.4 2.9 5.4 2.9s5.4-1.4 5.4-2.9v-4.1" />
      <path d="M21.5 9.6v5.2" />
    </g>
  ),
  flame: (
    <g {...S}>
      <path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.1 2.2-4.8 3.4-7.2.4 1.5 1.3 2.4 2.3 2.8-.2-2.8.9-5.1 3.1-7.2.3 2.9 1.7 4.7 2.7 6.3.8 1.3 1.3 2.6 1.3 4.1 0 3.9-2.8 6.8-6.8 6.8Z" />
      <path d="M12 21c-1.5 0-2.6-1.1-2.6-2.5 0-1.7 1.4-2.6 2.2-4 .9 1.3 2.8 2.2 2.8 4.1 0 1.3-1 2.4-2.4 2.4Z" />
    </g>
  ),
  flames: (
    <g {...S}>
      <path d="M8.4 20.5c-2.6 0-4.4-1.8-4.4-4.1 0-2.3 1.6-3.5 2.5-5.3.3 1.1 1 1.8 1.7 2.1-.1-2 .7-3.8 2.3-5.3.2 2.1 1.2 3.4 2 4.6" />
      <path d="M14.6 21c-3 0-5-2-5-4.6 0-2.6 1.8-4 2.8-6 .3 1.2 1.1 2 1.9 2.3-.2-2.3.8-4.3 2.6-6 .2 2.4 1.4 3.9 2.2 5.2.7 1.1 1.1 2.1 1.1 3.4 0 3.2-2.3 5.7-5.6 5.7Z" />
    </g>
  ),
  rocket: (
    <g {...S}>
      <path d="M12 2.8c3 2 4.5 5.5 4.5 9.5l-1.9 4.5H9.4l-1.9-4.5c0-4 1.5-7.5 4.5-9.5Z" />
      <circle cx="12" cy="9.3" r="1.7" />
      <path d="M7.7 12.6 5 15.4l.5 3.4 3.4-2M16.3 12.6l2.7 2.8-.5 3.4-3.4-2" />
      <path d="M10.6 19.6 12 22l1.4-2.4" />
    </g>
  ),
  coins: (
    <g {...S}>
      <ellipse cx="12" cy="6.8" rx="6.5" ry="2.6" />
      <path d="M5.5 6.8v3.9c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6V6.8" />
      <path d="M5.5 10.7v3.9c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6v-3.9" />
      <path d="M5.5 14.6v2.8c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6v-2.8" />
    </g>
  ),
  chest: (
    <g {...S}>
      <path d="M3.8 10.6h16.4v8.4c0 .6-.4 1-1 1H4.8c-.6 0-1-.4-1-1v-8.4Z" />
      <path d="M3.8 10.6V9.2a4.2 4.2 0 0 1 4.2-4.2h8a4.2 4.2 0 0 1 4.2 4.2v1.4" />
      <path d="M10.4 10.6v3.6h3.2v-3.6M3.8 14.4h6.6M13.6 14.4h6.6" />
    </g>
  ),
  bolt: (
    <g {...S}>
      <path d="M13.4 2.6 5.6 13.4h5.4l-1 8 7.8-10.8h-5.4l1-8Z" />
    </g>
  ),
  grid: (
    <g {...S}>
      <rect x="4" y="4" width="7" height="7" rx="2" />
      <rect x="13" y="4" width="7" height="7" rx="2" />
      <rect x="4" y="13" width="7" height="7" rx="2" />
      <rect x="13" y="13" width="7" height="7" rx="2" />
    </g>
  ),
  shield: (
    <g {...S}>
      <path d="M12 3.2 19 5.8v5.6c0 4.4-3 7.8-7 9.2-4-1.4-7-4.8-7-9.2V5.8l7-2.6Z" />
      <path d="m8.8 12 2.2 2.2 4.3-4.4" />
    </g>
  ),
  star: (
    <g {...S}>
      <path d="m12 3.4 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.8l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.4Z" />
    </g>
  ),
  trophy: (
    <g {...S}>
      <path d="M7.5 4.4h9v4.7a4.5 4.5 0 0 1-9 0V4.4Z" />
      <path d="M7.5 6.4H5.3a2.3 2.3 0 0 0 2.7 4M16.5 6.4h2.2a2.3 2.3 0 0 1-2.7 4" />
      <path d="M12 13.6v3.2M8.5 19.8h7M9.6 19.8l.6-3h3.6l.6 3" />
    </g>
  ),
  flag: (
    <g {...S}>
      <path d="M5.5 21V3.8" />
      <path d="M5.5 4.6c2-1 4-1 6 0s4 1 6.5 0v8.2c-2.5 1-4.5 1-6.5 0s-4-1-6 0" />
      <path d="M11.5 4.6v8.2M5.5 8.7c2-1 4-1 6 0s4 1 6.5 0" />
    </g>
  ),
  medal: (
    <g {...S}>
      <path d="M8.2 3.2 11 9.4M15.8 3.2 13 9.4" />
      <circle cx="12" cy="14.6" r="5.4" />
      <path d="m12 11.9.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3.9-1.8Z" />
    </g>
  ),
  calendar: (
    <g {...S}>
      <rect x="4" y="5.4" width="16" height="14.6" rx="2.6" />
      <path d="M4 10h16M8.4 3.4v3.8M15.6 3.4v3.8" />
      <path d="m9 15 2 2 4-4" />
    </g>
  ),
  shirt: (
    <g {...S}>
      <path d="M8.6 4 4 6.6l1.8 4 2.2-1V20h8V9.6l2.2 1 1.8-4L15.4 4c-.6 1.4-1.9 2.3-3.4 2.3S9.2 5.4 8.6 4Z" />
    </g>
  ),
};

export function Badge(props: { a: AchievementDef; locked?: boolean; size?: number; class?: string }) {
  const { a, locked } = props;
  return (
    <span class={`badge-medal tier-${a.tier}${locked ? ' locked' : ''}${props.class ? ` ${props.class}` : ''}`} style={props.size ? `--size:${props.size}px` : undefined} aria-hidden="true">
      <svg viewBox="0 0 24 24">{GLYPHS[a.icon]}</svg>
    </span>
  );
}
