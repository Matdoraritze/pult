// Anzeigen im Spiel: Combo, Lebenskraft des Wächters, Titelkarte vor dem Start und Ergebnisruf am Ziel.
import type { HudState } from '../../game/engine';
import type { Plan } from '../../modi/plan';
import { IconFlame } from '../icons';
import { MODE_COLORS, ModeTile } from '../symbole';

export interface Toast<T> {
  id: number;
  data: T;
}

/** Combo-Stufe für Farbe und Effekt der Anzeige: 0 unter 3, 1 ab 3, 2 ab 5, 3 ab 10, 4 (goldene Serie) ab 30 in Folge. */
const comboLevel = (streak: number) => (streak >= 30 ? 4 : streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0);

/** Combo-Anzeige unten rechts: Flamme, Anzahl in Folge, Multiplikator und Weg bis zur nächsten Combo-Stufe. */
export function Combo({ hud, lost }: { hud: HudState; lost: Toast<number> | null }) {
  const showLost = !!lost && hud.streak === 0;
  if (hud.streak === 0 && !showLost) return null;
  const streak = showLost ? lost!.data : hud.streak;
  const level = showLost ? 0 : comboLevel(streak);
  const pct = showLost ? 0 : ((streak - hud.comboPrev) / Math.max(1, hud.comboNext - hud.comboPrev)) * 100;
  const label = showLost ? 'Combo vorbei' : streak >= 3 ? 'Combo' : 'in Folge';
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
        {!showLost && <span class="combo-next">noch {hud.comboNext - streak} bis Combo {hud.comboNext}</span>}
      </span>
    </div>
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
