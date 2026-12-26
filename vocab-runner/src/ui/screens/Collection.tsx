// Sammlung: alles, was man sich erspielt – Figur, Laufspur, Welten, Schätze, Trophäen, Lernreise und Ghosts.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { CHARACTERS, characterById } from '../../game/characters';
import { TRAILS, trailById } from '../../game/spuren';
import { totalStars, STAGES } from '../../modi/abenteuer';
import { ghostBook } from '../../modi/geister';
import { houseName } from '../../lernen/runde';
import { TREASURES } from '../../modi/schaetze';
import { WORLDS, worldDef } from '../../modi/welten';
import { passStamps, travel } from '../../reise/reise';
import { ACHIEVEMENTS } from '../../vocab/achievements';
import { useStore } from '../../vocab/store';
import { IconChevron, IconGhost, IconGlobe, IconPassport, IconPin, IconTown } from '../icons';
import { Screen, Sheet, num, plural } from '../kit';
import { Avatar } from '../parts/Avatar';
import { PlacePicture, WorldPicker } from '../parts/Orte';
import { Treasure } from '../parts/Schatz';
import { TrailIcon } from '../parts/Spur';
import { Trophaee } from '../parts/Trophaee';
import { go } from '../router';

export function Collection() {
  const p = useStore((s) => s.profile);
  const [worlds, setWorlds] = useState(false);
  const trip = travel.use((b) => b.trip);
  const stamps = travel.use((b) => passStamps(b).length);
  const ghosts = ghostBook.use((b) => b.ghosts.length);
  const houses = Object.entries(p.topics).filter(([id, t]) => t.seen && houseName(id)).length;
  const figure = characterById(p.character);
  const trail = trailById(p.trail);
  const world = worldDef(p.choice.world);
  const found = TREASURES.filter((t) => p.treasures[t.id]);
  const trophies = ACHIEVEMENTS.filter((a) => p.achievements[a.id]).sort((a, b) => p.achievements[b.id]! - p.achievements[a.id]!);
  const next = CHARACTERS.filter((c) => !p.characters.includes(c.id) && c.price <= p.coins).length;
  // Zuerst Gefundenes, dann Schatten: So sieht man, dass noch etwas kommt
  const shelf = [...found, ...TREASURES.filter((t) => !p.treasures[t.id])].slice(0, 4);
  const badges = [...trophies, ...ACHIEVEMENTS.filter((a) => !p.achievements[a.id])].slice(0, 4);
  return (
    <Screen
      title="Sammlung"
      right={
        <span class="pill-stat" aria-label={`${p.coins} Münzen`}>
          <i class="coin" />
          <span class="tabular">{num(p.coins)}</span>
        </span>
      }
    >
      <p class="subtitle">Alles, was du dir beim Lernen erläufst.</p>
      <div class="collect">
        <button class="collect-figure" onClick={() => go({ name: 'characters' })} aria-label={`Figuren: ${figure.name} ist ausgewählt, ${p.characters.length} von ${CHARACTERS.length} freigeschaltet${next ? '. Neue Figur verfügbar' : ''}`}>
          <span class="collect-stage">
            <PlacePicture of={p.choice.world} />
            <Avatar of={figure} size={132} />
          </span>
          <span class="collect-text">
            <b>{figure.name}</b>
            <small>
              {p.characters.length} von {CHARACTERS.length} Figuren
            </small>
            {next > 0 && <span class="badge">{next === 1 ? 'Eine neue ist bezahlbar' : `${next} neue sind bezahlbar`}</span>}
          </span>
          <IconChevron />
        </button>

        <Shelf title="Schätze" count={`${found.length} von ${TREASURES.length}`} label={`Schätze – ${found.length} von ${TREASURES.length}`} onClick={() => go({ name: 'treasures' })}>
          {shelf.map((t) => (
            <Treasure key={t.id} of={t} size={50} hidden={!p.treasures[t.id]} />
          ))}
        </Shelf>
        <Shelf title="Trophäen" count={`${trophies.length} von ${ACHIEVEMENTS.length}`} label={`Trophäen – ${trophies.length} von ${ACHIEVEMENTS.length}`} onClick={() => go({ name: 'trophies' })}>
          {badges.map((a) => (
            <span class="collect-trophy" key={a.id}>
              <Trophaee a={a} locked={!p.achievements[a.id]} />
            </span>
          ))}
        </Shelf>
      </div>

      <h2 class="section-title">Unterwegs</h2>
      <div class="group">
        <button class="row" onClick={() => go({ name: 'characters', tab: 'trails' })}>
          <span class="collect-trail">
            <TrailIcon id={p.trail} />
          </span>
          <span class="row-main">
            <span class="row-title">Laufspuren</span>
            <span class="row-sub">
              {trail && trail.id !== 'keine' ? `${trail.name} läuft mit` : 'Keine ausgewählt'} · {p.trails.length - 1} von {TRAILS.length - 1} verdient
            </span>
          </span>
          <IconChevron />
        </button>
        <button class="row" onClick={() => setWorlds(true)}>
          <span class="tile" style="--tile:#1f8f5f">
            <IconPin />
          </span>
          <span class="row-main">
            <span class="row-title">Spielwelten</span>
            <span class="row-sub">
              {world.name} · {plural(p.worlds.length, 'Welt', 'Welten')} von {WORLDS.length} offen
            </span>
          </span>
          <IconChevron />
        </button>
        <button class="row" onClick={() => go({ name: 'travel' })} aria-label={trip ? `Lernreise nach ${trip.to.name}, ${Math.floor((trip.done / trip.total) * 100)} Prozent` : 'Lernreise'}>
          <span class="tile" style="--tile:#0e6a72">
            <IconGlobe />
          </span>
          <span class="row-main">
            <span class="row-title">Lernreise</span>
            <span class="row-sub">{trip ? `Nach ${trip.to.name}, ${Math.floor((trip.done / trip.total) * 100)} % geschafft` : 'Mit richtigen Antworten um die Welt'}</span>
          </span>
          <IconChevron />
        </button>
        <button class="row" onClick={() => go({ name: 'passport' })}>
          <span class="tile" style="--tile:var(--petrol)">
            <IconPassport />
          </span>
          <span class="row-main">
            <span class="row-title">Reisepass</span>
            <span class="row-sub">{stamps ? `${plural(stamps, 'Stempel', 'Stempel')} von deinen Zielen` : 'Ein Stempel für jedes erreichte Ziel'}</span>
          </span>
          <IconChevron />
        </button>
        <button class="row" onClick={() => go({ name: 'town' })}>
          <span class="tile" style="--tile:#c9760f">
            <IconTown />
          </span>
          <span class="row-main">
            <span class="row-title">Wissensstadt</span>
            <span class="row-sub">{houses ? `${plural(houses, 'Haus', 'Häuser')} aus deinen Themen` : 'Jedes gelernte Thema wird ein Haus'}</span>
          </span>
          <IconChevron />
        </button>
        <button class="row" onClick={() => go({ name: 'ghosts' })}>
          <span class="tile" style="--tile:#5b45b8">
            <IconGhost />
          </span>
          <span class="row-main">
            <span class="row-title">Ghosts</span>
            <span class="row-sub">{ghosts ? `${plural(ghosts, 'Lauf', 'Läufe')} gespeichert` : 'Gegen einen eigenen Lauf antreten'}</span>
          </span>
          <IconChevron />
        </button>
        <button class="row" onClick={() => go({ name: 'adventure' })}>
          <span class="tile" style="--tile:#b26b08">
            <span class="tile-star">★</span>
          </span>
          <span class="row-main">
            <span class="row-title">Abenteuer</span>
            <span class="row-sub">
              {totalStars(p.adventure)} von {STAGES.length * 3} Sternen
            </span>
          </span>
          <IconChevron />
        </button>
      </div>

      <Sheet open={worlds} onClose={() => setWorlds(false)} title="Spielwelt">
        <WorldPicker onPick={() => setTimeout(() => setWorlds(false), 260)} />
      </Sheet>
    </Screen>
  );
}

const Shelf = (p: { title: string; count: string; label: string; onClick: () => void; children: ComponentChildren }) => (
  <button class="collect-shelf" onClick={p.onClick} aria-label={p.label}>
    <span class="collect-text">
      <b>{p.title}</b>
      <small>{p.count}</small>
    </span>
    <span class="collect-items">{p.children}</span>
  </button>
);
