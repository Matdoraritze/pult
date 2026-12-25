// Schatzkammer: alle Fundstücke nach Welten. Was noch fehlt, steht als Schatten da.
import { useState } from 'preact/hooks';
import { TREASURES, type TreasureDef } from '../../modi/schaetze';
import { WORLDS } from '../../modi/welten';
import { setChoice, useStore } from '../../vocab/store';
import { Screen, Sheet, num, plural } from '../kit';
import { Treasure } from '../parts/Schatz';
import { backTo, go } from '../router';

export function Treasures() {
  const { treasures, chests } = useStore((s) => s.profile);
  const [open, setOpen] = useState<TreasureDef | null>(null);
  const found = TREASURES.filter((t) => treasures[t.id]).length;
  return (
    <Screen title="Schätze" back={() => backTo({ name: 'collection' }, { name: 'home' })} backLabel="Zurück">
      <div class="trophy-summary">
        <div>
          <div class="trophy-count">
            {found}
            <span> von {TREASURES.length}</span>
          </div>
          <div class="k-sub">{chests ? `aus ${plural(chests, 'Truhe', 'Truhen')}` : 'Schätze liegen in Truhen hinter den Toren'}</div>
        </div>
        <button
          class="btn btn-secondary btn-sm"
          onClick={() => {
            setChoice({ mode: 'schatz' });
            go({ name: 'home' });
          }}
        >
          Zur Schatzsuche
        </button>
        <div class="bar trophy-bar" aria-hidden="true">
          <i style={`width:${(found / TREASURES.length) * 100}%;background:var(--gold)`} />
        </div>
      </div>
      {WORLDS.map((w) => (
        <section key={w.id}>
          <h2 class="section-title">{w.name}</h2>
          <div class="treasure-grid">
            {TREASURES.filter((t) => t.world === w.id).map((t) => {
              const n = treasures[t.id] ?? 0;
              return (
                <button class={`treasure${n ? '' : ' locked'}`} key={t.id} onClick={() => setOpen(t)} aria-label={n ? `${t.name}, ${t.rarity}` : `Noch nicht gefunden, ${t.rarity}`}>
                  <Treasure of={t} size={72} hidden={!n} />
                  <b>{n ? t.name : 'Noch verborgen'}</b>
                  <small class={`rarity r-${t.rarity === 'legendär' ? 'legend' : t.rarity}`}>{t.rarity}</small>
                  {n > 1 && <span class="treasure-n">×{n}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && (
          <div class="trophy-detail">
            <Treasure of={open} size={132} hidden={!treasures[open.id]} />
            <h2>{treasures[open.id] ? open.name : 'Noch verborgen'}</h2>
            <p>{treasures[open.id] ? open.text : `Liegt irgendwo in der Welt „${WORLDS.find((w) => w.id === open.world)!.name}“.`}</p>
            <div class="trophy-reward">
              {open.rarity} · <i class="coin" /> {num(open.coins)} Münzen beim ersten Fund
            </div>
          </div>
        )}
      </Sheet>
    </Screen>
  );
}
