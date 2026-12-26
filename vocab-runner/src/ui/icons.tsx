// Schlichte Linien-Icons (24 × 24), angelehnt an die Systemsymbole von iOS.
import type { JSX, SVGAttributes } from 'preact';

type P = SVGAttributes<SVGSVGElement>;

const base = (children: JSX.Element | JSX.Element[], p: P, fill = false) => (
  <svg
    viewBox="0 0 24 24"
    fill={fill ? 'currentColor' : 'none'}
    stroke={fill ? 'none' : 'currentColor'}
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    {...p}
  >
    {children}
  </svg>
);

export const IconBack = (p: P) => base(<path d="M15 4.5 7.5 12l7.5 7.5" stroke-width="2.4" />, p);
export const IconChevron = (p: P) => (
  <svg viewBox="0 0 8 14" class="chev" aria-hidden="true" {...p}>
    <path d="M1.2 1.2 6.8 7l-5.6 5.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
);
export const IconPlay = (p: P) => base(<path d="M8 5.2v13.6c0 .7.8 1.2 1.4.8l10.3-6.8c.6-.4.6-1.2 0-1.6L9.4 4.4C8.8 4 8 4.5 8 5.2Z" />, p, true);
const speaker = <path d="M11 5.2 6.9 8.6H4.4c-.6 0-1 .4-1 1v4.8c0 .6.4 1 1 1h2.5l4.1 3.4c.5.4 1.1.1 1.1-.5V5.7c0-.6-.6-.9-1.1-.5Z" fill="currentColor" />;
export const IconSound = (p: P) => base([speaker, <path d="M15.4 9.2a4 4 0 0 1 0 5.6" />, <path d="M18 6.6a7.7 7.7 0 0 1 0 10.8" />], p);
export const IconSoundLow = (p: P) => base(speaker, p);
export const IconSoundOff = (p: P) => base([speaker, <path d="m15.8 9.6 4.8 4.8M20.6 9.6l-4.8 4.8" />], p);
export const IconMusic = (p: P) =>
  base([<path d="M9 17.6V6.9c0-.5.3-.9.8-1l8-1.9c.6-.1 1.2.3 1.2 1v10.4" />, <path d="M9 9.7 19 7.4" />, <ellipse cx="6.6" cy="17.7" rx="2.5" ry="2.1" fill="currentColor" />, <ellipse cx="16.6" cy="15.5" rx="2.5" ry="2.1" fill="currentColor" />], p);
export const IconPause = (p: P) => base([<rect x="6" y="4.5" width="4" height="15" rx="1.4" />, <rect x="14" y="4.5" width="4" height="15" rx="1.4" />], p, true);
/** Vorspulen; mit der Klasse „left“ zurück */
export const IconSpool = (p: P) => base(<path d="M3.5 6.6v10.8c0 .8.9 1.3 1.6.8l6.4-4.6v3.8c0 .8.9 1.3 1.6.8l7.6-5.4c.6-.4.6-1.2 0-1.6l-7.6-5.4c-.7-.5-1.6 0-1.6.8v3.8L5.1 5.8c-.7-.5-1.6 0-1.6.8Z" />, p, true);
export const IconBook = (p: P) =>
  base(
    [
      <path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5c-.8 0-1.5.5-1.5 1.2V5.5Z" />,
      <path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5.5 1.5 1.2V5.5Z" />,
    ],
    p,
  );
export const IconChart = (p: P) => base([<path d="M5 20V11" />, <path d="M12 20V4" />, <path d="M19 20v-6" />], p);
export const IconGear = (p: P) =>
  base(
    [
      <circle cx="12" cy="12" r="3.2" />,
      <path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.6-1.5L14 2.4h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.7 7.7 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4.9 2-3.4-2-1.6Z" />,
    ],
    p,
  );
export const IconCamera = (p: P) =>
  base([<path d="M3.5 8.5c0-1.1.9-2 2-2h2.2l1.5-2.2h5.6l1.5 2.2h2.2c1.1 0 2 .9 2 2v9c0 1.1-.9 2-2 2h-13c-1.1 0-2-.9-2-2v-9Z" />, <circle cx="12" cy="12.8" r="3.6" />], p);
export const IconPhoto = (p: P) =>
  base([<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />, <circle cx="9" cy="10" r="1.8" />, <path d="m20.5 16-5-5-8.5 8.5" />], p);
export const IconKeyboard = (p: P) =>
  base([<rect x="2.5" y="6" width="19" height="12" rx="2.5" />, <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9" />], p);
export const IconPlus = (p: P) => base(<path d="M12 5v14M5 12h14" stroke-width="2.2" />, p);
export const IconTrash = (p: P) =>
  base([<path d="M4.5 6.5h15" />, <path d="M9.5 6.5V4.8c0-.4.4-.8.8-.8h3.4c.4 0 .8.4.8.8v1.7" />, <path d="M6.5 6.5l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8l.9-12.2" />], p);
export const IconCheck = (p: P) => base(<path d="m5 12.5 4.5 4.5L19 7.5" stroke-width="2.6" />, p);
export const IconX = (p: P) => base(<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke-width="2.4" />, p);
export const IconSwap = (p: P) => base([<path d="M7 4.5 3.5 8 7 11.5" />, <path d="M3.5 8H16" />, <path d="m17 12.5 3.5 3.5-3.5 3.5" />, <path d="M20.5 16H8" />], p);
export const IconSearch = (p: P) => base([<circle cx="10.5" cy="10.5" r="6.5" />, <path d="m15.5 15.5 5 5" />], p);
export const IconInfo = (p: P) => base([<circle cx="12" cy="12" r="9" />, <path d="M12 11v5.5M12 7.5h.01" stroke-width="2.2" />], p);
export const IconText = (p: P) => base([<path d="M5 6h14M5 10.5h14M5 15h9M5 19.5h6" />], p);
export const IconDownload = (p: P) => base([<path d="M12 4v11" />, <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />, <path d="M4.5 19.5h15" />], p);
export const IconUpload = (p: P) => base([<path d="M12 15V4" />, <path d="M7.5 8.5 12 4l4.5 4.5" />, <path d="M4.5 19.5h15" />], p);
export const IconRefresh = (p: P) => base([<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />, <path d="M19.5 4.5v4h-4" />], p);
export const IconUndo = (p: P) => base([<path d="M8.5 5 4 9.5 8.5 14" stroke-width="2.1" />, <path d="M4.5 9.5h9.3a5.4 5.4 0 0 1 0 10.8H9" stroke-width="2.1" />], p);
/** Lernkarten: zwei Karten, die vordere leicht gedreht */
export const IconCards = (p: P) =>
  base([<path d="M8.8 4.6 18 3.4a1.8 1.8 0 0 1 2 1.6l1 9.3a1.8 1.8 0 0 1-1.6 2l-1.6.2" />, <rect x="3.4" y="6.6" width="12.2" height="14" rx="2.4" />, <path d="M7 11.4h5M7 15h3.2" />], p);
/** Mindmap: Mitte mit drei Ästen */
export const IconMap = (p: P) =>
  base([<circle cx="9" cy="12" r="3.4" />, <circle cx="19" cy="5" r="2" />, <circle cx="20" cy="13" r="2" />, <circle cx="15.5" cy="20" r="2" />, <path d="m11.8 10 5.6-3.8M12.4 12.3l5.6.5M11 14.8l3.2 3.6" />], p);
export const IconSparkle = (p: P) => base(<path d="M12 3.5 13.9 10l6.6 2-6.6 2L12 20.5 10.1 14l-6.6-2 6.6-2L12 3.5Z" />, p, true);
export const IconArrow = ({ to, ...p }: Omit<P, 'to'> & { to: 'left' | 'right' | 'up' | 'down' }) => {
  const rot = { up: 0, right: 90, down: 180, left: 270 }[to];
  return base([<path d="M12 19V5.5" />, <path d="m6.5 11 5.5-5.5 5.5 5.5" />], { ...(p as P), style: `transform: rotate(${rot}deg)` });
};
export const IconHand = (p: P) =>
  base(<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v4.5a5.5 5.5 0 0 1-5.5 5.5h-.8a5.5 5.5 0 0 1-4.3-2.1L4.6 15.6a1.6 1.6 0 0 1 2.4-2.1L9 15.5" />, p);
export const IconCrown = (p: P) => base(<path d="M4 18.5h16M4.5 15.5 3.5 7l5 4 3.5-6 3.5 6 5-4-1 8.5h-15Z" />, p);
export const IconPencil = (p: P) => base([<path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5l-4 1Z" />, <path d="m14 7 3 3" />], p);
export const IconCrop = (p: P) => base([<path d="M6.5 3v13.5c0 .6.4 1 1 1H21" />, <path d="M3 6.5h13.5c.6 0 1 .4 1 1V21" />], p);

// ---------------------------------------------------------------- Power-ups (gefüllte Symbole für die Anzeige im Spiel)

export const IconMagnet = (p: P) =>
  base(
    [
      <path d="M6 4.5h3.6v7.6a2.4 2.4 0 0 0 4.8 0V4.5H18v7.8a6 6 0 0 1-12 0V4.5Z" fill="currentColor" stroke="none" />,
      <path d="M6 4.5h3.6v3H6zM14.4 4.5H18v3h-3.6z" fill="#fff" stroke="none" opacity="0.9" />,
    ],
    p,
  );
export const IconShieldFill = (p: P) =>
  base(
    [
      <path d="M12 2.8 19.5 5.6v5.9c0 4.7-3.2 8.3-7.5 9.7-4.3-1.4-7.5-5-7.5-9.7V5.6L12 2.8Z" fill="currentColor" stroke="none" />,
      <path d="m8.6 12 2.3 2.3 4.5-4.6" stroke="#fff" stroke-width="2.2" />,
    ],
    p,
  );
export const IconDouble = (p: P) =>
  base(
    [
      <circle cx="12" cy="12" r="8.6" fill="currentColor" stroke="none" />,
      <path d="m7.6 9.6 3.6 4.8M11.2 9.6l-3.6 4.8" stroke="#fff" stroke-width="1.9" />,
      <path d="M13.4 10.2c.3-.8 1-1.2 1.9-1.2 1 0 1.8.7 1.8 1.6 0 1.6-3.7 2.6-3.7 4.4h3.9" stroke="#fff" stroke-width="1.8" />,
    ],
    p,
  );
export const IconBoost = (p: P) =>
  base(<path d="M13.6 2.6 5.4 13.2h5.3l-1.3 8.2 8.2-10.6h-5.3l1.3-8.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" />, p);
export const IconHammer = (p: P) =>
  base(
    [
      <path d="m13.2 10.2 6.9 6.9a1.9 1.9 0 0 1-2.7 2.7l-6.9-6.9" fill="currentColor" stroke="none" />,
      <path d="M3.9 9.7 9.9 3.7c.5-.5 1.2-.6 1.8-.2l1 .7c1 .7 2 .7 3.1.4l1-.3c.6-.2 1 .5.6.9l-6.5 6.7c-.3.3-.8.3-1.1 0l-.6-.6-1.7 1.7c-.5.5-1.2.5-1.7 0l-1.9-1.8c-.5-.4-.5-1.1 0-1.5Z" fill="currentColor" stroke="none" />,
    ],
    p,
  );
export const IconGhost = (p: P) =>
  base(
    [
      <path d="M12 3a7 7 0 0 0-7 7v9.6c0 .9 1 1.3 1.6.7l1.5-1.4 1.8 1.6c.3.3.8.3 1.1 0l1-1 1 1c.3.3.8.3 1.1 0l1.8-1.6 1.5 1.4c.6.6 1.6.2 1.6-.7V10a7 7 0 0 0-7-7Z" />,
      <path d="M9.5 10.2v.9M14.5 10.2v.9" stroke-width="2.2" />,
    ],
    p,
  );
/** Fokus: Lichtpunkt in zwei Ringen, die sich um ihn schließen */
export const IconFocus = (p: P) =>
  base(
    [
      <circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none" />,
      <path d="M12 5.2a6.8 6.8 0 0 1 6.8 6.8M12 18.8A6.8 6.8 0 0 1 5.2 12" stroke-width="2.4" />,
      <path d="M21.5 12A9.5 9.5 0 0 1 12 21.5M2.5 12A9.5 9.5 0 0 1 12 2.5" stroke-width="1.8" opacity="0.6" />,
    ],
    p,
  );
/** Schwere Frage: Glühbirne */
export const IconBulb = (p: P) => base([<path d="M9.2 17.2c0-2-2.9-3.3-2.9-6.9a5.7 5.7 0 0 1 11.4 0c0 3.6-2.9 4.9-2.9 6.9H9.2Z" />, <path d="M9.8 20.6h4.4" />], p);
/** Zweite Chance: Pfeil im Kreis */
export const IconRetry = (p: P) => base([<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" stroke-width="2.2" />, <path d="M19.8 3v4.6h-4.6" stroke-width="2.2" />], p);
export const IconFlame = (p: P) =>
  base(
    [
      <path d="M12 21.5c-3.9 0-6.6-2.6-6.6-6.1 0-3.4 2.4-5.2 3.7-7.8.4 1.6 1.4 2.6 2.5 3.1-.2-3 1-5.6 3.4-7.9.3 3.2 1.9 5.1 2.9 6.9.9 1.4 1.4 2.8 1.4 4.4 0 4.2-3.1 7.4-7.3 7.4Z" fill="currentColor" stroke="none" />,
      <path d="M12 21.5c-1.7 0-2.9-1.2-2.9-2.8 0-1.9 1.6-2.9 2.5-4.5 1 1.5 3.2 2.5 3.2 4.6 0 1.5-1.2 2.7-2.8 2.7Z" fill="#fff" stroke="none" opacity="0.55" />,
    ],
    p,
  );
export const IconLock = (p: P) => base([<rect x="5" y="10.5" width="14" height="10" rx="2.5" />, <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />], p);
export const IconTrophy = (p: P) =>
  base(
    [
      <path d="M7.5 4.5h9v4.6a4.5 4.5 0 0 1-9 0V4.5Z" />,
      <path d="M7.5 6.5H5.3a2.3 2.3 0 0 0 2.7 4M16.5 6.5h2.2a2.3 2.3 0 0 1-2.7 4" />,
      <path d="M12 13.6v3.2M8.5 19.8h7M9.6 19.8l.6-3h3.6l.6 3" />,
    ],
    p,
  );
export const IconPerson = (p: P) => base([<circle cx="12" cy="7.5" r="3.5" />, <path d="M5 20.5c.6-3.9 3.4-6.5 7-6.5s6.4 2.6 7 6.5" />], p);
export const IconPin = (p: P) => base([<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11Z" />, <circle cx="12" cy="10" r="2.3" fill="currentColor" stroke="none" />], p);
export const IconChest = (p: P) =>
  base([<path d="M4 11h16v7.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V11Z" />, <path d="M4 11V9.2A4.2 4.2 0 0 1 8.2 5h7.6A4.2 4.2 0 0 1 20 9.2V11" />, <path d="M10.3 11v2.7h3.4V11" />], p);
export const IconKey = (p: P) =>
  base([<circle cx="8" cy="12" r="4.2" fill="none" stroke-width="2.4" />, <path d="M12.2 12H21M18 12v3.2M14.9 12v2.4" stroke-width="2.4" />], p);
export const IconGlobe = (p: P) => base([<circle cx="12" cy="12" r="8.5" />, <path d="M3.5 12h17" />, <path d="M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5s1.2-6.1 3.6-8.5Z" />], p);
export const IconTown = (p: P) => base([<path d="M3.5 20.5h17M5 20.5v-9l3.5-3 3.5 3v9M12 20.5v-15h7v15" />, <path d="M15.5 9h.01M15.5 12.5h.01M15.5 16h.01M8.5 14h.01M8.5 17h.01" />], p);
export const IconPassport = (p: P) => base([<path d="M7 3.5h9A1.5 1.5 0 0 1 17.5 5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />, <circle cx="11.5" cy="10.3" r="3.3" />, <path d="M8.2 10.3h6.6M9 17h5" />], p);
export const IconCube = (p: P) => base([<path d="M12 3.2 19.5 7.4v9.2L12 20.8l-7.5-4.2V7.4L12 3.2Z" />, <path d="M4.8 7.6 12 11.6l7.2-4M12 11.6v8.8" />], p);
export const IconClock = (p: P) => base([<circle cx="12" cy="12.5" r="8" />, <path d="M12 8v4.5l3 1.8" />], p);
export const IconShare = (p: P) => base([<path d="M12 14.5V4" />, <path d="m8 7.5 4-4 4 4" />, <path d="M7 11H5.5c-.6 0-1 .4-1 1v7.5c0 .6.4 1 1 1h13c.6 0 1-.4 1-1V12c0-.6-.4-1-1-1H17" />], p);
export const IconStar = (p: P) => base(<path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8L12 3.2Z" />, p, true);
export const IconFile = (p: P) => base([<path d="M7 3.5h6.8L18.5 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" />, <path d="M13.5 3.8V8.3h4.7" />, <path d="M9 12.5h6M9 16h4" />], p);
export const IconRepeat = (p: P) => base([<path d="m16.5 3.5 3 3-3 3" />, <path d="M4.5 11.5V9.5a3 3 0 0 1 3-3h12" />, <path d="m7.5 20.5-3-3 3-3" />, <path d="M19.5 12.5v2a3 3 0 0 1-3 3h-12" />], p);
export const IconHeart = (p: P) => base(<path d="M12 20.3C6.5 16.5 3.5 13.3 3.5 9.5A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.8c0 3.8-3 7-8.5 10.8Z" />, p, true);

// ---- Hauptnavigation und Lernbereiche
/** Start: drei Tore, das mittlere vorn */
export const IconGates = (p: P) => base([<path d="M8 20.5v-10a4 4 0 0 1 8 0v10" stroke-width="2.2" />, <path d="M4 20.5v-7M20 20.5v-7M2.5 20.5h19" />], p);
export const IconExam = (p: P) => base([<path d="M8 4.5H6.5a1.5 1.5 0 0 0-1.5 1.5v13.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H16" />, <rect x="8.5" y="3" width="7" height="3.5" rx="1.2" />, <path d="m8.8 13.7 2.3 2.3 4.3-4.8" stroke-width="2.2" />], p);
export const IconRise = (p: P) => base([<path d="M4 16.5 9 11l3.5 3.5L20 7" stroke-width="2.2" />, <path d="M15.3 6.6H20.2v4.9" stroke-width="2.2" />, <path d="M4 20.5h16" />], p);
export const IconShelf = (p: P) => base([<rect x="3.8" y="4" width="7" height="7" rx="3.5" />, <rect x="13.2" y="4" width="7" height="7" rx="1.8" />, <rect x="3.8" y="13.4" width="7" height="7" rx="1.8" />, <rect x="13.2" y="13.4" width="7" height="7" rx="3.5" />], p);
export const IconSpeak = (p: P) => base([<path d="M5.5 4.5h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7L7 20.5v-4H5.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />, <path d="M8.5 9.5v2M12 8.2v4.6M15.5 9.5v2" />], p);
export const IconMic = (p: P) => base([<rect x="9" y="3" width="6" height="11.5" rx="3" />, <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />], p);
export const IconAgain = (p: P) => base([<path d="M18.5 20v-6.5a5.5 5.5 0 0 0-11 0V17" stroke-width="2.2" />, <path d="m4 14 3.5 3.7L11 14" stroke-width="2.2" />], p);
export const IconFlag = (p: P) => base([<path d="M6 21V4" />, <path d="M6 4.5h11.5l-2.5 4 2.5 4H6" />], p);
export const IconStreak = (p: P) => base([<path d="M3.5 20v-3.5a2.7 2.7 0 0 1 5.4 0V20M9.3 20v-7a2.7 2.7 0 0 1 5.4 0v7M15.1 20V8.5a2.7 2.7 0 0 1 5.4 0V20" />], p);
export const IconScale = (p: P) => base([<path d="M4 6h16M4 12h16M4 18h16" />, <circle cx="15" cy="6" r="2.2" fill="var(--deckend)" />, <circle cx="8.5" cy="12" r="2.2" fill="var(--deckend)" />, <circle cx="13" cy="18" r="2.2" fill="var(--deckend)" />], p);
