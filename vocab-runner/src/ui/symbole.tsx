// Symbole der Fächer und Spielmodi: weiße Zeichen auf einer farbigen Kachel, alle auf demselben 24er-Raster.
import type { JSX } from 'preact';
import { subject } from '../lernen/faecher';
import type { SubjectId } from '../lernen/typen';
import type { ModeId } from '../modi/modi';

const L = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

const SUBJECT_GLYPHS: Record<SubjectId, JSX.Element> = {
  // Sprechblase mit Buchstaben
  vokabeln: (
    <g>
      <path d="M4 6.6A2.6 2.6 0 0 1 6.6 4h10.8A2.6 2.6 0 0 1 20 6.6v7.2a2.6 2.6 0 0 1-2.6 2.6h-5.2l-4 3.5c-.4.4-1 .1-1-.5v-3h-.6A2.6 2.6 0 0 1 4 13.8V6.6Z" fill="currentColor" />
      <path d="m8.7 13 2.4-6h.6l2.4 6M9.6 11h3.6" fill="none" stroke="var(--tile)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    </g>
  ),
  // Säulenhalle
  geschichte: (
    <g fill="currentColor">
      <path d="M11.4 3.3a1.3 1.3 0 0 1 1.2 0l7.6 4a.9.9 0 0 1-.4 1.7H4.2a.9.9 0 0 1-.4-1.7l7.6-4Z" />
      <rect x="5.4" y="10.2" width="2.5" height="6.6" rx=".5" />
      <rect x="10.75" y="10.2" width="2.5" height="6.6" rx=".5" />
      <rect x="16.1" y="10.2" width="2.5" height="6.6" rx=".5" />
      <rect x="3.6" y="18" width="16.8" height="2.4" rx=".8" />
    </g>
  ),
  // vier Rechenzeichen
  mathe: (
    <g {...L} stroke-width="2.1">
      <path d="M8 4.8v5.4M5.3 7.5h5.4M13.6 7.5H19M6.1 14.6l3.8 3.8M9.9 14.6l-3.8 3.8M13.6 16.5H19" />
      <path d="M16.3 13.7h.01M16.3 19.3h.01" stroke-width="2.6" />
    </g>
  ),
  // Erlenmeyerkolben
  chemie: (
    <g>
      <path d="M9 3.6h6M10.2 3.9v5.3L5 18.1a1.6 1.6 0 0 0 1.4 2.4h11.2a1.6 1.6 0 0 0 1.4-2.4l-5.2-8.9V3.9" {...L} />
      <path d="M8.1 14.8h7.8l2 3.5a.7.7 0 0 1-.6 1H6.7a.7.7 0 0 1-.6-1l2-3.5Z" fill="currentColor" />
    </g>
  ),
  // Blatt
  bio: (
    <g>
      <path d="M19.8 4.4c.3 6.8-1.7 12.8-8 13.8-3.6.6-6.4-1.6-6.4-5 0-6.3 7.4-8 13.4-9.3.6-.1 1 .1 1 .5Z" fill="currentColor" />
      <path d="M4.4 20.2c1.4-4.6 4.4-8 8.8-10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
      <path d="M8 14.6c1.4-1.9 3-3.3 5.2-4.4" fill="none" stroke="var(--tile)" stroke-width="1.5" stroke-linecap="round" />
    </g>
  ),
  // Globus
  geo: (
    <g {...L}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M3.9 12h16.2M12 3.8c2.3 2.4 3.4 5.1 3.4 8.2s-1.1 5.8-3.4 8.2c-2.3-2.4-3.4-5.1-3.4-8.2s1.1-5.8 3.4-8.2Z" />
    </g>
  ),
};

export const MODE_COLORS: Record<ModeId, string> = {
  lauf: '#ff6a3d',
  abenteuer: '#1f8f5f',
  boss: '#c0392f',
  schatz: '#c98a10',
  zeit: '#0a7aff',
  duell: '#7a4fd8',
  pruefung: '#3b4a63',
};

const MODE_GLYPHS: Record<ModeId, JSX.Element> = {
  // Läufer
  lauf: (
    <g {...L} stroke-width="2.2">
      <circle cx="14.6" cy="4.9" r="1.7" fill="currentColor" stroke="none" />
      <path d="M8 9.6l3.2-1.7 3 1.2 1.3 2.5 2.9.9M12.2 8.4l-1.6 4.6 3.1 2.3.6 4.7M10.6 13l-1.5 3.2-3.9 1.1" />
    </g>
  ),
  // Weg mit Ziel
  abenteuer: (
    <g>
      <path d="M6.2 19.6h7.9a2.9 2.9 0 0 0 0-5.8h-3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray=".1 3.6" />
      <path d="M12 2.8a4.9 4.9 0 0 1 4.9 4.9c0 3.2-4.9 7.7-4.9 7.7S7.1 10.9 7.1 7.7A4.9 4.9 0 0 1 12 2.8Zm0 3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Z" fill="currentColor" fill-rule="evenodd" />
      <circle cx="6" cy="19.6" r="1.8" fill="currentColor" />
    </g>
  ),
  // Gesicht des Wächters
  boss: (
    <g>
      <path d="M12 3c4.7 0 7.6 3 7.6 7.2 0 2.9-.9 5-2.6 7l-.4 2.6a1.2 1.2 0 0 1-1.2 1H8.6a1.2 1.2 0 0 1-1.2-1L7 17.2c-1.7-2-2.6-4.1-2.6-7C4.4 6 7.3 3 12 3Z" fill="currentColor" />
      <path d="m7.4 9.7 3 1.5-.3 1.7c-1.5.2-2.7-.8-2.7-3.2ZM16.6 9.7l-3 1.5.3 1.7c1.5.2 2.7-.8 2.7-3.2Z" fill="var(--tile)" />
      <path d="M9.4 16.6h5.2M10.9 15.4v2.4M13.1 15.4v2.4" fill="none" stroke="var(--tile)" stroke-width="1.3" stroke-linecap="round" />
    </g>
  ),
  // Truhe
  schatz: (
    <g>
      <path d="M7.6 5h8.8A4.1 4.1 0 0 1 20.5 9.1v1.5h-17V9.1A4.1 4.1 0 0 1 7.6 5Z" fill="currentColor" />
      <path d="M3.5 12.2h6.1v1.2a1 1 0 0 0 1 1h2.8a1 1 0 0 0 1-1v-1.2h6.1v6.1a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2v-6.1Z" fill="currentColor" />
      <rect x="10.9" y="10.7" width="2.2" height="2.7" rx=".6" fill="currentColor" />
    </g>
  ),
  // Stoppuhr
  zeit: (
    <g {...L} stroke-width="2">
      <circle cx="12" cy="13.4" r="7.2" />
      <path d="M12 9.6v3.8l2.5 1.7M9.8 2.9h4.4M12 3v3M18 6.6l1.2 1.2" />
    </g>
  ),
  // zwei Läufer gegeneinander
  duell: (
    <g fill="currentColor">
      <circle cx="7.2" cy="7.4" r="2.9" />
      <circle cx="16.8" cy="7.4" r="2.9" />
      <path d="M2.3 17.6c.3-3.6 2.2-5.6 4.9-5.6 1.5 0 2.7.6 3.6 1.7l-2.4 5H3.2a.9.9 0 0 1-.9-1.1ZM21.7 17.6c-.3-3.6-2.2-5.6-4.9-5.6-1.4 0-2.6.5-3.4 1.5l-2.7 5.7c-.2.4.1.5.5.5h9.6a.9.9 0 0 0 .9-1.1Z" opacity=".96" />
    </g>
  ),
  // Aufgabenblatt
  pruefung: (
    <g>
      <path d="M7 3h7.2L19 7.8V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="currentColor" />
      <path d="m8 10.2 1 1 1.9-2M8 15.6l1 1 1.9-2M13 10.6h3M13 16h3" fill="none" stroke="var(--tile)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
    </g>
  ),
};

function Tile(props: { color: string; size?: number; class?: string; children: JSX.Element }) {
  return (
    <span class={`tile${props.class ? ` ${props.class}` : ''}`} style={`--tile:${props.color}${props.size ? `;--size:${props.size}px` : ''}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">{props.children}</svg>
    </span>
  );
}

export const SubjectTile = ({ id, ...p }: { id: SubjectId; size?: number; class?: string }) => (
  <Tile color={subject(id).color} {...p}>
    {SUBJECT_GLYPHS[id]}
  </Tile>
);

export const ModeTile = ({ id, ...p }: { id: ModeId; size?: number; class?: string }) => (
  <Tile color={MODE_COLORS[id]} {...p}>
    {MODE_GLYPHS[id]}
  </Tile>
);
