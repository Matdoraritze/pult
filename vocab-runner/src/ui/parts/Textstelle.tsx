// „Textstelle zeigen“: öffnet nach einem Fehler die Seite des eigenen Materials und springt zu dem Satz, der die Frage
// beantwortet. Als Blatt über der Seite, damit Ergebnis oder Quiz darunter stehen bleiben.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hasPassage, passageOf, type Origin } from '../../lernen/textstelle';
import { findMaterial, useStore } from '../../vocab/store';
import { isCalm } from '../bewegung';
import { IconInfo, IconPin } from '../icons';
import { Sheet } from '../kit';

export function ShowPassage({ of }: { of: Origin }) {
  const [open, setOpen] = useState(false);
  const there = useStore((s) => hasPassage(of, (id) => s.materials.find((m) => m.id === id) ?? null));
  if (!there) return null;
  return (
    <>
      <button type="button" class="explain-toggle" onClick={() => setOpen(true)}>
        <IconPin />
        Textstelle zeigen
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Textstelle" class="passage-sheet">
        <Passage of={of} />
      </Sheet>
    </>
  );
}

function Passage({ of }: { of: Origin }) {
  const p = useMemo(() => passageOf(of, findMaterial), []);
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    // erst wenn das Blatt steht: Der Sprung soll zu sehen sein
    const calm = isCalm();
    const t = setTimeout(() => mark.current?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }), calm ? 0 : 320);
    return () => clearTimeout(t);
  }, []);
  if (!p) return <p class="section-note">Dieses Material gibt es nicht mehr.</p>;
  const { text } = p.page;
  const [from, to] = p.range ?? [0, 0];
  return (
    <>
      <p class="passage-place">
        <b>{p.material.name}</b>
        {p.page.name !== p.material.name && <span>{p.page.name}</span>}
      </p>
      {!p.exact && (
        <p class="explain-gap">
          <IconInfo />
          <span>{p.range ? 'Der Satz steht nicht wörtlich auf der Seite. Markiert ist die Stelle, die am besten passt.' : 'Den Satz zu dieser Frage finde ich hier nicht mehr. Vielleicht hast du den Text seitdem geändert.'}</span>
        </p>
      )}
      <div class="passage" tabIndex={0} role="region" aria-label="Text der Seite">
        {p.range ? (
          <>
            {text.slice(0, from)}
            <mark ref={mark}>{text.slice(from, to)}</mark>
            {text.slice(to)}
          </>
        ) : (
          text
        )}
      </div>
    </>
  );
}
