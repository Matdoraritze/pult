// Ort suchen: nach Stadt oder Land, auch ohne Umlaute.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { countryName } from '../../reise/laender';
import { searchCities, type City } from '../../reise/orte';
import { IconSearch } from '../icons';
import { Sheet } from '../kit';

export function CitySearch({ open, title, onPick, onClose }: { open: boolean; title: string; onPick: (c: City) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) setQ('');
  }, [open]);
  const hits = useMemo(() => (open ? searchCities(q, countryName).slice(0, 80) : []), [q, open]);
  return (
    <Sheet open={open} onClose={onClose} title={title} class="city-sheet">
      <div class="search">
        <IconSearch />
        <input
          ref={input}
          class="field"
          type="search"
          placeholder="Stadt oder Land"
          aria-label="Stadt oder Land"
          autocomplete="off"
          autocorrect="off"
          spellcheck={false}
          data-autofocus
          value={q}
          onInput={(e) => setQ(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && hits[0] && onPick(hits[0])}
        />
      </div>
      <div class="city-list">
        {hits.length ? (
          <div class="group">
            {hits.map((c) => (
              <button key={c.id} class="row" onClick={() => onPick(c)}>
                <span class="row-main">
                  <span class="row-title">{c.name}</span>
                  <span class="row-sub">
                    {countryName(c.country)}
                    {c.capital ? ' · Hauptstadt' : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p class="sheet-text center">Dazu gibt es hier keinen Ort. Suche nach einer größeren Stadt oder nach dem Land.</p>
        )}
      </div>
    </Sheet>
  );
}
