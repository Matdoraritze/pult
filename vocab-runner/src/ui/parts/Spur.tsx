// Bildchen der Laufspuren: ein Schuhabdruck-Bogen mit dem, was die Figur hinter sich herzieht.
import type { JSX } from 'preact';
import type { TrailId } from '../../game/spuren';

const star = (x: number, y: number, r: number, fill: string) => <path d={`M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z`} fill={fill} />;
const leaf = (x: number, y: number, a: number, fill: string) => (
  <g transform={`translate(${x} ${y}) rotate(${a})`}>
    <path d="M0-7C4.4-3.5 4.4 3 0 7-4.4 3-4.4-3.5 0-7Z" fill={fill} />
    <path d="M0-5V7.5" stroke="#fff" stroke-opacity="0.45" stroke-width="0.9" />
  </g>
);

const ART: Record<TrailId, { bg: string; art: JSX.Element }> = {
  keine: {
    bg: '#8e8e93',
    art: (
      <g fill="#fff" fill-opacity="0.9">
        <ellipse cx="17" cy="27" rx="4" ry="6.5" transform="rotate(14 17 27)" />
        <ellipse cx="30" cy="19" rx="4" ry="6.5" transform="rotate(14 30 19)" />
      </g>
    ),
  },
  blaetter: {
    bg: '#2f7d3b',
    art: (
      <g>
        {leaf(14, 31, 40, '#ffb443')}
        {leaf(26, 25, -28, '#c9e265')}
        {leaf(34, 13, 62, '#ff8a4c')}
        {leaf(15, 14, -62, '#e9f3a5')}
      </g>
    ),
  },
  funken: {
    bg: '#c2410c',
    art: (
      <g fill="none" stroke-linecap="round" stroke-width="2.6">
        <path d="M9 37 20 29" stroke="#ffd9a0" />
        <path d="M15 24 26 17" stroke="#ffbf5e" />
        <path d="M24 33l12-6" stroke="#ffe9c4" />
        <path d="M31 15l8-6" stroke="#fff3dd" />
        <path d="M10 14l5-3" stroke="#ffbf5e" />
      </g>
    ),
  },
  gold: {
    bg: '#a16207',
    art: (
      <g>
        {star(14, 32, 7, '#ffe08a')}
        {star(27, 22, 9.5, '#ffd24a')}
        {star(38, 11, 5, '#fff2c4')}
        {star(13, 14, 4, '#ffe9ad')}
      </g>
    ),
  },
  sterne: {
    bg: '#3b3a8f',
    art: (
      <g>
        {star(17, 29, 5.5, '#bcd4ff')}
        {star(30, 15, 8, '#fff')}
        {star(36, 31, 3.6, '#d9c8ff')}
        {star(13, 13, 3.2, '#fff')}
        <g fill="#fff" fill-opacity="0.7">
          <circle cx="24" cy="24" r="1.2" />
          <circle cx="9" cy="22" r="1" />
          <circle cx="28" cy="36" r="1.2" />
        </g>
      </g>
    ),
  },
  band: {
    bg: '#0a5fb4',
    art: (
      <g fill="none" stroke-linecap="round">
        <path d="M5 36c10-2 9-13 18-15s10-9 19-12" stroke="#7cc8ff" stroke-width="4.5" stroke-opacity="0.55" />
        <path d="M5 36c10-2 9-13 18-15s10-9 19-12" stroke="#fff" stroke-width="1.8" />
        <path d="M6 28c8-1 9-10 17-13s9-6 14-9" stroke="#bfe4ff" stroke-width="1.8" stroke-opacity="0.8" />
      </g>
    ),
  },
};

export function TrailIcon({ id, size = 60 }: { id: TrailId; size?: number }) {
  const { bg, art } = ART[id];
  return (
    <svg class="trail-icon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill={bg} />
      <g transform="translate(0.5 0.5)">{art}</g>
    </svg>
  );
}
