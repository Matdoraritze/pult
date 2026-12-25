// Erfolge: alle Abzeichen mit Fortschritt; freigeschaltete in Farbe mit Datum, die anderen grau mit Balken.
import { useState } from 'preact/hooks';
import { ACHIEVEMENTS, fraction, progressOf, type AchievementDef } from '../../vocab/achievements';
import { ownMaterials, useStore } from '../../vocab/store';
import { IconLock } from '../icons';
import { Screen, Sheet, num } from '../kit';
import { Badge } from '../parts/Badge';
import { backTo } from '../router';

const fmtDate = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

export function Trophies() {
  const profile = useStore((s) => s.profile);
  const [open, setOpen] = useState<AchievementDef | null>(null);
  useStore((s) => s.materials);
  const prog = progressOf(profile, undefined, ownMaterials());
  const done = ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;
  const coins = ACHIEVEMENTS.reduce((n, a) => n + (profile.achievements[a.id] ? a.reward : 0), 0);
  // freigeschaltete zuerst (neueste oben), dann nach Fortschritt
  const sorted = [...ACHIEVEMENTS].sort((a, b) => {
    const ta = profile.achievements[a.id] ?? 0;
    const tb = profile.achievements[b.id] ?? 0;
    if (ta || tb) return tb - ta || (ta ? -1 : 1);
    return fraction(b, prog) - fraction(a, prog);
  });

  return (
    <Screen title="Erfolge" back={() => backTo({ name: 'collection' }, { name: 'home' }, { name: 'stats' })} backLabel="Zurück">
      <div class="trophy-summary">
        <div>
          <div class="trophy-count">
            {done}
            <span> von {ACHIEVEMENTS.length}</span>
          </div>
          <div class="k-sub">{done === ACHIEVEMENTS.length ? 'Alle Erfolge freigeschaltet' : 'Erfolge freigeschaltet'}</div>
        </div>
        <div class="trophy-coins">
          <i class="coin" />+{num(coins)}
          <small>verdient</small>
        </div>
        <div class="bar trophy-bar" aria-hidden="true">
          <i style={`width:${(done / ACHIEVEMENTS.length) * 100}%;background:var(--gold)`} />
        </div>
      </div>

      {(['done', 'open'] as const).map((part) => {
        const list = sorted.filter((a) => !!profile.achievements[a.id] === (part === 'done'));
        if (!list.length) return null;
        return (
          <section key={part}>
            <h2 class="section-title">{part === 'done' ? 'Freigeschaltet' : 'Noch offen'}</h2>
            <div class="trophy-grid">
              {list.map((a) => {
                const at = profile.achievements[a.id];
                const f = fraction(a, prog);
                return (
                  <button key={a.id} class={`trophy${at ? '' : ' locked'}`} onClick={() => setOpen(a)} aria-label={`${a.name}: ${at ? 'freigeschaltet' : `${Math.floor(f * 100)} Prozent`}`}>
                    <Badge a={a} locked={!at} size={52} />
                    <span class="trophy-name">{a.name}</span>
                    <span class="trophy-desc">{a.desc}</span>
                    {at ? (
                      <span class="trophy-meta">{fmtDate(at)}</span>
                    ) : (
                      <span class="trophy-progress">
                        <span class="mini-bar">
                          <i style={`width:${f * 100}%`} />
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && <Detail a={open} at={profile.achievements[open.id]} value={open.value(prog)} />}
      </Sheet>
    </Screen>
  );
}

function Detail({ a, at, value }: { a: AchievementDef; at?: number; value: number }) {
  const shown = Math.min(value, a.goal);
  return (
    <div class="trophy-detail">
      <Badge a={a} locked={!at} size={88} />
      <h2>{a.name}</h2>
      <p>{a.desc}</p>
      {at ? (
        <div class="trophy-state ok">Freigeschaltet am {fmtDate(at)}</div>
      ) : (
        <div class="trophy-state">
          <IconLock />
          {num(shown)} / {num(a.goal)}
        </div>
      )}
      {a.reward > 0 && (
        <div class="trophy-reward">
          Belohnung <i class="coin" /> {num(a.reward)} Münzen
        </div>
      )}
    </div>
  );
}
