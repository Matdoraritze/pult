// Wissensstadt: Jedes geübte Thema ist ein Haus, je sicherer man es kann, desto höher. Dieselben Häuser stehen im Lauf am Weg.
import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { softHyphens } from '../../game/view/silben';
import { subject } from '../../lernen/faecher';
import { houseName } from '../../lernen/runde';
import { FLOORS, MAX_BLOCKS, housesOf, lookOf, styleOf, toNextFloor, type House } from '../../lernen/wissensstadt';
import { useStore } from '../../vocab/store';
import { Screen, num, plural } from '../kit';
import { go, wayBack } from '../router';
import { SubjectTile } from '../symbole';
import { practise } from './Stats';
import '../wissensstadt.css';

/** Maße eines Hauses in der Zeichnung: Breite, Erdgeschoss, Stockwerk, Dach */
const W = 76;
const GROUND = 30;
const FLOOR = 21;
const ROOF = 22;

/** Dachform je Fach, Unterkante bei y = 0, Spitze bei −22: Mansarde, Treppengiebel, Dachgarten, Sheddach, Satteldach, Rundgiebel */
const ROOFS: readonly JSX.Element[] = [
  <path d="M0 0 8-19H68L76 0Z" />,
  <path d="M0 0V-7H14V-14H27V-21H49V-14H62V-7H76V0Z" />,
  <path d="M0 0V-5H76V0ZM12-5c0-9 10-9 10 0ZM25-5c0-13 14-13 14 0ZM52-5v-11h16v11h-2v-9H54v9Z" />,
  <path d="M0 0V-7L24-20V-7L50-20V-7L76-20V0Z" />,
  <path d="M-3 0 38-22 79 0Z" />,
  <path d="M0 0C4-15 20-22 38-22S72-15 76 0Z" />,
];

/** Fenster je Bauart: Breite, Höhe, Rundung oben */
const PANES = [
  [11, 13, 1.5],
  [10, 14, 5],
  [17, 12, 1],
  [16, 13, 8],
  [11, 13, 1.5],
  [11, 14, 5.5],
] as const;

const ground = (h: House) => (h.floors - 1) * FLOOR + GROUND;

function Drawing({ h }: { h: House }) {
  const look = lookOf(h.id);
  const style = styleOf(h.subject);
  const [pw, ph, round] = PANES[style] ?? PANES[0];
  const n = pw > 14 ? 2 : 3;
  const tall = ground(h);
  const windows = [];
  for (let f = 1; f < h.floors; f++)
    for (let c = 0; c < n; c++) {
      const x = (W * (c + 0.5)) / n - pw / 2 + (n === 3 ? (1 - c) * 2 : 0);
      const y = -GROUND - f * FLOOR + 5;
      const lit = (f * 5 + c * 3 + look * 2) % 7 > 1;
      windows.push(<path key={`${f}-${c}`} class={lit ? 'lit' : 'dark'} d={`M${x} ${y + ph}V${y + round}a${Math.min(round, pw / 2)} ${round} 0 0 1 ${Math.min(round, pw / 2)}-${round}H${x + pw - Math.min(round, pw / 2)}a${Math.min(round, pw / 2)} ${round} 0 0 1 ${Math.min(round, pw / 2)} ${round}V${y + ph}Z`} />);
    }
  return (
    <svg class="town-drawing" viewBox={`-4 ${-tall - ROOF - 2} ${W + 8} ${tall + ROOF + 2}`} width={W + 8} height={tall + ROOF + 2} aria-hidden="true">
      <g class="town-wall">
        <path d={`M0 0V${-tall}H${W}V0Z`} />
        <g transform={`translate(0 ${-tall})`}>{ROOFS[style] ?? ROOFS[0]}</g>
      </g>
      <path class="town-shade" d={`M0 0V${-tall}H14V0Z`} />
      <path class="town-ledge" d={`M-1 ${-GROUND - 1}H${W + 1}v3H-1ZM-1 ${-tall - 1}H${W + 1}v3H-1Z`} />
      {windows}
      <path class="lit" d="M8-6V-22H26V-6ZM50-6V-22H68V-6Z" />
      <path class="town-door" d="M31 0V-15a7 7 0 0 1 14 0V0Z" />
    </svg>
  );
}

const height = (h: House) => `${h.floors} von ${FLOORS} Stockwerken`;

export default function Town() {
  const topics = useStore((s) => s.profile.topics);
  const lists = useStore((s) => s.lists);
  const materials = useStore((s) => s.materials);
  const houses = useMemo(() => housesOf(topics, houseName), [topics, lists, materials]);
  const [pick, setPick] = useState<string | null>(null);
  const street = useRef<HTMLDivElement>(null);
  // Vorgewählt ist, was zuletzt dran war
  const at = houses.find((h) => h.id === pick) ?? houses.reduce<House | null>((a, h) => (a && a.stats.last >= h.stats.last ? a : h), null);
  useLayoutEffect(() => {
    const box = street.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - box.clientWidth / 2;
  }, []);
  const left = at && toNextFloor(at.stats);
  return (
    <Screen title="Wissensstadt" {...wayBack({ name: 'collection' }, { name: 'stats' })}>
      <p class="subtitle">{houses.length ? `${plural(houses.length, 'Haus', 'Häuser')} mit zusammen ${plural(houses.reduce((n, h) => n + h.floors, 0), 'Stockwerk', 'Stockwerken')}` : 'Jedes Thema, das du lernst, wird ein Haus.'}</p>
      <section class="town" aria-label="Straße">
        <div class="town-street" ref={street}>
          <ol>
            {houses.map((h, i) => (
              <li key={h.id} style={`--wall:${subject(h.subject).color};--i:${Math.min(i, 9)}`}>
                <button class="town-house" aria-pressed={h === at ? 'true' : 'false'} aria-label={`${h.name}, ${h.sub}: ${height(h)}`} onClick={() => setPick(h.id)}>
                  <Drawing h={h} />
                  <span class="town-name" lang="de">
                    <i class="tabular">{i + 1}</i>
                    {softHyphens(h.name, 'de', 10)}
                  </span>
                </button>
              </li>
            ))}
            <li class="town-free">
              <button class="town-house" onClick={() => go({ name: 'home' })} aria-label="Freier Bauplatz: ein neues Thema auf der Startseite aussuchen">
                <svg class="town-drawing" viewBox="0 0 84 58" width="84" height="58" aria-hidden="true">
                  <path d="M6 56V22H78V56M42 32v14M35 39h14" />
                </svg>
                <span class="town-name">Bauplatz</span>
              </button>
            </li>
          </ol>
        </div>
      </section>
      {at && (
        <div class="group">
          <div class="row" key={at.id}>
            <SubjectTile id={at.subject} size={34} />
            <span class="row-main" aria-live="polite">
              <span class="row-title">{softHyphens(at.name, 'de', 12)}</span>
              <span class="row-sub">{`${at.sub} · ${height(at)}`}</span>
              <span class="row-sub">{left === null ? 'Höher geht es nicht: Das sitzt.' : `Noch etwa ${plural(left, 'richtige Antwort', 'richtige Antworten')} bis zum nächsten Stockwerk`}</span>
            </span>
            <button class="btn btn-secondary btn-sm" onClick={() => void practise(at.id)} aria-label={`${at.name} üben`}>
              Üben
            </button>
          </div>
        </div>
      )}
      <p class="section-note">
        {houses.length
          ? `Je sicherer du in einem Thema antwortest, desto höher wird sein Haus. Hakt es wieder, verliert es ein Stockwerk. Im Lauf kommst du an deinen Häusern vorbei${houses.length > MAX_BLOCKS * 4 ? `: bis zu ${num(MAX_BLOCKS * 4)} stehen an der Strecke, zuerst die Nachbarn deines gewählten Themas` : ''}. In der Tempelstadt sind es Stufentempel.`
          : 'Beantworte ein paar Fragen, dann steht hier dein erstes Haus – und im Lauf direkt am Weg.'}
      </p>
    </Screen>
  );
}
