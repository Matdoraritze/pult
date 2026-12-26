// Anzeigen im Spiel: Combo, Lebenskraft des Wächters, Titelkarte vor dem Start und Ergebnisruf am Ziel.
import type { HudState } from '../../game/engine';
import type { RewindPhase } from '../../game/view/rueckspulen';
import type { Plan } from '../../modi/plan';
import { IconFlame, IconFocus, IconGhost, IconPause, IconSpool } from '../icons';
import { num } from '../kit';
import { MODE_COLORS, ModeTile } from '../symbole';

export interface Toast<T> {
  id: number;
  data: T;
}

/** Combo-Stufe für Farbe und Effekt der Anzeige: 0 unter 3, 1 ab 3, 2 ab 5, 3 ab 10, 4 (goldene Serie) ab 30 in Folge. */
const comboLevel = (streak: number) => (streak >= 30 ? 4 : streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0);

/** Combo-Anzeige unten rechts: Flamme, Anzahl in Folge, Multiplikator und Weg bis zur nächsten Combo-Stufe. */
export function Combo({ hud, lost, retry }: { hud: HudState; lost: Toast<number> | null; retry: boolean }) {
  const showLost = !!lost && hud.streak === 0;
  // Die unterbrochene Serie ist nicht weg: Sie wartet auf die zweite Chance
  const waiting = retry ? hud.saved : 0;
  if (hud.streak === 0 && waiting && !showLost)
    return (
      <div class="hud-combo waiting" key="waiting" aria-label={`Serie von ${waiting} wartet auf die zweite Chance`}>
        <IconFlame class="combo-flame" />
        <span class="combo-count">{waiting}</span>
        <span class="combo-meta">
          <span class="combo-label">wartet</span>
          <span class="combo-next">auf die zweite Chance</span>
          <FocusMeter focus={hud.focus} />
        </span>
      </div>
    );
  if (hud.streak === 0 && !showLost)
    return hud.focus?.filled && hud.focus.filled < hud.focus.need ? (
      <div class="hud-combo only-focus" key="focus">
        <FocusMeter focus={hud.focus} />
      </div>
    ) : null;
  const streak = showLost ? lost!.data : hud.streak;
  const level = showLost ? 0 : comboLevel(streak);
  const pct = showLost ? 0 : ((streak - hud.comboPrev) / Math.max(1, hud.comboNext - hud.comboPrev)) * 100;
  const label = showLost ? (retry ? 'Serie pausiert' : 'Serie zu Ende') : streak >= 2 ? 'Serie' : 'richtig';
  return (
    <div class={`hud-combo level-${level}${showLost ? ' lost' : ''}`} key={showLost ? `lost-${lost!.id}` : 'combo'} aria-label={`${streak} richtig in Folge`}>
      <IconFlame class="combo-flame" />
      <span class="combo-count" key={streak}>
        {streak}
      </span>
      <span class="combo-meta">
        <span class="combo-label">
          {label}
          {!showLost && hud.multiplier > 1 && <b>×{hud.multiplier}</b>}
        </span>
        <span class="combo-bar">
          <i style={`width:${pct.toFixed(1)}%`} />
        </span>
        {!showLost && <span class="combo-next">{waiting ? `+${waiting} mit zweiter Chance` : `noch ${hud.comboNext - streak} bis Stufe ${hud.comboNext}`}</span>}
        <FocusMeter focus={hud.focus} />
      </span>
    </div>
  );
}

/** Abstand zum Ghost: vorn, gleichauf oder zurück */
export function GhostPill({ of: g }: { of: NonNullable<HudState['ghost']> }) {
  const m = Math.round(g.metres);
  const state = m > 0 ? 'ahead' : m < 0 ? 'behind' : 'even';
  return (
    <span class={`hud-pill ghost-pill ${state}`} aria-label={m ? `${Math.abs(m)} Meter ${m > 0 ? 'vor' : 'hinter'} dem Ghost` : 'gleichauf mit dem Ghost'}>
      <IconGhost />
      {m ? `${num(Math.abs(m))} m` : 'gleichauf'}
      {!!m && <small>{m > 0 ? 'vorn' : 'zurück'}</small>}
    </span>
  );
}

/** Weg zum Fokus-Modus: ein Feld je richtiger Antwort. Erscheint, sobald das erste gefüllt ist. */
function FocusMeter({ focus }: { focus: HudState['focus'] }) {
  if (!focus?.filled || focus.filled >= focus.need) return null;
  return (
    <span class={`hud-focus${focus.need - focus.filled === 1 ? ' close' : ''}`} role="img" aria-label={`Fokus-Modus: ${focus.filled} von ${focus.need} richtigen Antworten`}>
      <IconFocus />
      {Array.from({ length: focus.need }, (_, i) => (
        <i key={i} class={i < focus.filled ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Titelkarte: Wohin geht es, was ist zu tun? Überbrückt den Wechsel der Spielwelt. */
export function Intro({ plan, out }: { plan: Plan; out: boolean }) {
  const { eyebrow, title, text } = plan.intro!;
  return (
    <div class={`intro${out ? ' out' : ''}`} style={`--tile:${MODE_COLORS[plan.mode]}`} role="status">
      <ModeTile id={plan.mode} size={64} />
      <p class="intro-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <i class="intro-line" />
      <p class="intro-text">{text}</p>
    </div>
  );
}

export function BossBar({ name, left, hit }: { name: string; left: number; hit: Toast<{ damage: number; crit: boolean }> | null }) {
  return (
    <div class={`boss-bar${left <= 0.3 ? ' low' : ''}`} role="meter" aria-label={`${name}: ${Math.round(left * 100)} Prozent Lebenskraft`} aria-valuenow={Math.round(left * 100)}>
      <span class="boss-name">{name}</span>
      <span class="boss-track">
        <i class="boss-ghost" style={`transform:scaleX(${left.toFixed(3)})`} />
        <i class="boss-left" style={`transform:scaleX(${left.toFixed(3)})`} />
      </span>
      {hit && (
        <span class={`boss-damage${hit.data.crit ? ' crit' : ''}`} key={hit.id}>
          {hit.data.crit && <small>Volltreffer</small>}−{hit.data.damage}
        </span>
      )}
    </div>
  );
}

/** „1:05“ */
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** Rückspulen nach einem Fehler: Bildzeilen wie auf einem Videoband und das Zeichen der Taste, die gerade „gedrückt“ ist */
export function Tape({ phase }: { phase: RewindPhase }) {
  return (
    <div class={`tape ${phase}`} aria-hidden="true">
      <i class="tape-band" />
      <span class="tape-key">{phase === 'hold' ? <IconPause /> : <IconSpool class={phase === 'back' ? 'left' : ''} />}</span>
    </div>
  );
}
