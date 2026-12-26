// Wochenrückblick im Fortschritt: die Höhepunkte einer Woche als Bild zum Sichern oder Teilen.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { mistakes } from '../../lernen/fehler';
import { hasWeek, weekLabel, weekOf, type Week } from '../../lernen/rueckblick';
import { toBlob } from '../../mindmap/bild';
import { passStamps, travel } from '../../reise/reise';
import { useStore } from '../../vocab/store';
import { fileName, saveFile } from '../datei';
import { IconChevron, IconDownload, IconPhoto, IconShare } from '../icons';
import { Segmented, Sheet, plural, toast } from '../kit';

type Which = 'diese' | 'letzte';

/** Beide Wochen aus dem Stand im Speicher */
function useWeeks(): Record<Which, Week> {
  const profile = useStore((s) => s.profile);
  const items = mistakes.use((b) => b.items);
  const book = travel.use((b) => b);
  return useMemo(() => {
    const src = { profile, mistakes: items, stamps: passStamps(book) };
    const now = Date.now();
    return { diese: weekOf(src, now), letzte: weekOf(src, now, 1) };
  }, [profile, items, book]);
}

export function WeekCard() {
  const weeks = useWeeks();
  const [open, setOpen] = useState(false);
  const shown = hasWeek(weeks.diese) ? weeks.diese : weeks.letzte;
  if (!hasWeek(shown)) return null;
  return (
    <>
      <div class="group section-gap">
        <button class="row" onClick={() => setOpen(true)}>
          <span class="tile" style="--tile:var(--petrol)">
            <IconPhoto />
          </span>
          <span class="row-main">
            <span class="row-title">Wochenrückblick</span>
            <span class="row-sub">
              {shown === weeks.diese ? 'Diese Woche' : 'Letzte Woche'}: {plural(shown.correct, 'richtige Antwort', 'richtige Antworten')} als Bild
            </span>
          </span>
          <IconChevron />
        </button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Wochenrückblick" class="week-sheet">
        <WeekPicture weeks={weeks} />
      </Sheet>
    </>
  );
}

/** Bildschirmleser bekommen dieselben Angaben als Text */
const inWords = (w: Week) => [`Wochenrückblick ${weekLabel(w)}`, plural(w.correct, 'richtige Antwort', 'richtige Antworten'), plural(w.learnDays, 'Lerntag', 'Lerntage'), ...w.highlights.map((h) => `${h.title}, ${h.text}`)].join('. ');

function WeekPicture({ weeks }: { weeks: Record<Which, Week> }) {
  const character = useStore((s) => s.profile.character);
  const [which, setWhich] = useState<Which>(hasWeek(weeks.diese) ? 'diese' : 'letzte');
  const week = weeks[which];
  const [made, setMade] = useState<{ week: Week; blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const some = hasWeek(week);

  useEffect(() => {
    if (!some) return;
    let gone = false;
    let url = '';
    setFailed(false);
    // Erst beim Öffnen geladen: Die Zeichnung braucht sonst niemand
    import('../rueckblick/bild')
      .then(async ({ drawWeek }) => {
        const blob = await toBlob(await drawWeek(week, character), 'image/png');
        if (gone) return;
        url = URL.createObjectURL(blob);
        setMade({ week, blob, url });
      })
      .catch((err) => {
        console.error(err);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [week, character, some]);

  const ready = made?.week === week ? made : null;
  const name = `${fileName(`Wochenrückblick ${new Date(week.from).toLocaleDateString('de-DE').replace(/\./g, '-')}`)}.png`;
  const file = useMemo(() => (ready && typeof File === 'function' ? new File([ready.blob], name, { type: 'image/png' }) : null), [ready]);
  // Teilen gibt es nur, wo das Gerät Bilder weiterreichen kann (Handy, Tablet, mancher Computer)
  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  const share = async () => {
    try {
      await navigator.share({ files: [file!], title: 'Mein Wochenrückblick' });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') toast('Teilen klappt hier nicht. Sichere das Bild und verschicke es selbst.');
    }
  };

  return (
    <>
      <Segmented
        label="Woche"
        value={which}
        options={[
          { value: 'diese', label: 'Diese Woche' },
          { value: 'letzte', label: 'Letzte Woche' },
        ]}
        onChange={setWhich}
      />
      {!some ? (
        <p class="section-note week-empty">{which === 'diese' ? 'In dieser Woche gibt es noch keinen Lerntag. Nach deiner ersten Runde entsteht hier das Bild.' : 'In der letzten Woche war kein Lerntag.'}</p>
      ) : failed ? (
        <p class="section-note week-empty">Das Bild konnte nicht erstellt werden. Mit Internetverbindung klappt es nach dem Neuladen.</p>
      ) : (
        <div class="week-picture">{ready ? <img src={ready.url} width={1080} height={1350} alt={inWords(week)} /> : <span class="skeleton" role="status" aria-label="Bild wird gezeichnet" />}</div>
      )}
      {some && !failed && (
        <div class="btn-row section-gap">
          <button class={`btn ${canShare ? 'btn-secondary' : 'btn-primary'}`} disabled={!ready} onClick={() => ready && saveFile(ready.blob, name)}>
            <IconDownload />
            Bild sichern
          </button>
          {canShare && (
            <button class="btn btn-primary" onClick={() => void share()}>
              <IconShare />
              Teilen
            </button>
          )}
        </div>
      )}
      {some && <p class="section-note">Das Bild entsteht auf deinem Gerät. Es enthält nur, was du hier siehst, und verlässt das Gerät erst, wenn du es selbst weitergibst.</p>}
    </>
  );
}
