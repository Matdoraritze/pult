// Abenteuerkarte: vier Kapitel, sechzehn Etappen. Der Weg schlängelt sich von oben nach unten.
import { useEffect, useRef, useState } from 'preact/hooks';
import { subject } from '../../lernen/faecher';
import { CHAPTERS, STAGES, chapterOf, isOpen, nextStage, stageById, starReward, totalStars, type Stage } from '../../modi/abenteuer';
import type { ModeId } from '../../modi/modi';
import { useStore } from '../../vocab/store';
import { IconCheck, IconChevron, IconInfo, IconLock, IconPlay, IconStar } from '../icons';
import { Screen, Sheet } from '../kit';
import { PlacePicture, type PlaceImage } from '../parts/Orte';
import { fixRoute, useContent } from '../parts/Start';
import { Stars } from '../play/Auswertung';
import { go, wayBack } from '../router';
import { ModeTile, SubjectTile } from '../symbole';
import type { EngineState } from './Home';

const PICTURES: Record<string, PlaceImage> = { k1: 'stadt', k2: 'platz', k3: 'hoehle', k4: 'abend' };
const KIND: Record<Stage['kind'], { mode: ModeId; name: string }> = {
  lauf: { mode: 'lauf', name: 'Lauf' },
  schatz: { mode: 'schatz', name: 'Schatzsuche' },
  zeit: { mode: 'zeit', name: 'Zeitrennen' },
  boss: { mode: 'boss', name: 'Boss-Kampf' },
};
/** Seitliche Lage der vier Stationen eines Kapitels (Anteil der Breite) */
const X = [0.24, 0.66, 0.36, 0.7];

export function Adventure({ engineState }: { engineState: EngineState }) {
  const stars = useStore((s) => s.profile.adventure);
  const content = useContent();
  const [open, setOpen] = useState<string | null>(null);
  const current = nextStage(stars);
  const here = useRef<HTMLButtonElement>(null);
  // Beim Öffnen steht die nächste Etappe im Bild
  useEffect(() => {
    if (current.id !== STAGES[0].id) here.current?.scrollIntoView({ block: 'center' });
  }, []);
  const stage = stageById(open);
  const playable = engineState === 'ready';

  return (
    <Screen title="Abenteuer" {...wayBack({ name: 'home' }, { name: 'collection' }, { name: 'modes' })}>
      <div class="adventure-head">
        <span class="star-count">
          <IconStar />
          {totalStars(stars)} <small>von {STAGES.length * 3}</small>
        </span>
        <button class="place-pill" onClick={() => go({ name: 'learn', subject: content.subject })} aria-label={`Fragen aus ${subject(content.subject).name}: ${content.title}. Ändern`}>
          <SubjectTile id={content.subject} size={22} />
          <span>{subject(content.subject).name}</span>
          <IconChevron />
        </button>
      </div>
      {!content.ready && (
        <button class="notice adventure-notice" onClick={() => go(fixRoute(content).route)}>
          <IconInfo />
          <span>
            <b>{content.missing}.</b> {fixRoute(content).label}
          </span>
        </button>
      )}

      {CHAPTERS.map((ch, c) => {
        const first = ch.stages[0];
        const unlocked = isOpen(first.id, stars);
        const done = ch.stages.every((s) => stars[s.id]);
        return (
          <section class={`chapter${unlocked ? '' : ' locked'}`} key={ch.id} aria-label={`Kapitel ${c + 1}: ${ch.name}`}>
            <div class="chapter-card">
              <PlacePicture of={PICTURES[ch.id]} />
              <div class="world-text">
                <small>
                  Kapitel {c + 1}
                  {done ? ' · geschafft' : ''}
                </small>
                <b>{ch.name}</b>
                <p>{ch.intro}</p>
              </div>
              {!unlocked && (
                <span class="chapter-lock">
                  <IconLock />
                </span>
              )}
            </div>
            <div class="trail">
              <Trail done={ch.stages.filter((s) => stars[s.id]).length} last={c === CHAPTERS.length - 1} />
              {ch.stages.map((s, i) => {
                const n = stars[s.id] ?? 0;
                const can = isOpen(s.id, stars);
                const now = s.id === current.id && !n;
                return (
                  <button
                    key={s.id}
                    ref={s.id === current.id ? here : undefined}
                    class={`stop k-${s.kind}${n ? ' done' : ''}${can ? '' : ' locked'}${now ? ' now' : ''}${X[i] > 0.5 ? ' right' : ''}`}
                    style={`--x:${X[i]};--row:${i}`}
                    onClick={() => setOpen(s.id)}
                    aria-label={`${s.name}, ${KIND[s.kind].name}, ${n ? `${n} Sterne` : can ? 'offen' : 'noch gesperrt'}`}
                  >
                    <span class="stop-dot">
                      {can ? <ModeTile id={KIND[s.kind].mode} size={s.kind === 'boss' ? 64 : 54} /> : <span class="stop-lock"><IconLock /></span>}
                      {n > 0 && (
                        <span class="stop-check">
                          <IconCheck />
                        </span>
                      )}
                    </span>
                    <span class="stop-text">
                      <b>{s.name}</b>
                      {n > 0 ? <Stars n={n} /> : <small>{KIND[s.kind].name}</small>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      <Sheet open={!!stage} onClose={() => setOpen(null)}>
        {stage && <StageSheet stage={stage} n={stars[stage.id] ?? 0} open={isOpen(stage.id, stars)} ready={playable && content.ready} />}
      </Sheet>
    </Screen>
  );
}

/** Weg zwischen den Stationen: geschwungene Linie, der geschaffte Teil in Farbe */
function Trail({ done, last }: { done: number; last: boolean }) {
  const H = 104;
  const pts = X.map((x, i) => [x * 100, H * i + H / 2]);
  const seg = (a: number[], b: number[]) => `C ${a[0]} ${a[1] + H * 0.5}, ${b[0]} ${b[1] - H * 0.5}, ${b[0]} ${b[1]}`;
  const path = (n: number) => pts.slice(1, n).reduce((d, p, i) => `${d} ${seg(pts[i], p)}`, `M ${pts[0][0]} ${pts[0][1]}`);
  const exit = last ? '' : ` ${seg(pts[3], [50, H * 4 + 24])}`;
  return (
    <svg class="trail-line" viewBox={`0 0 100 ${H * 4}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={path(4) + exit} />
      {done > 0 && <path class="done" d={path(Math.min(4, done + 1)) + (done === 4 ? exit : '')} />}
    </svg>
  );
}

function StageSheet({ stage, n, open, ready }: { stage: Stage; n: number; open: boolean; ready: boolean }) {
  const kind = KIND[stage.kind];
  const before = STAGES[STAGES.indexOf(stage) - 1];
  return (
    <div class="stage-sheet">
      <ModeTile id={kind.mode} size={64} />
      <p class="intro-eyebrow">
        {chapterOf(stage.id).name} · {kind.name}
      </p>
      <h2>{stage.name}</h2>
      <p>{stage.text}</p>
      <Stars n={n} />
      <ul class="star-rules">
        <li>
          <Stars n={1} /> Ziel erreicht
        </li>
        <li>
          <Stars n={2} /> höchstens zwei Fehler
        </li>
        <li>
          <Stars n={3} /> ohne Fehler
        </li>
      </ul>
      {n < 3 && (
        <p class="trophy-reward">
          <i class="coin" /> {starReward(stage, n, n + 1)} Münzen je neuem Stern
        </p>
      )}
      {open ? (
        <button class="btn btn-primary btn-lg btn-block" data-autofocus disabled={!ready} onClick={() => go({ name: 'play', what: { kind: 'stage', id: stage.id } })}>
          <IconPlay />
          {n ? 'Noch einmal laufen' : 'Etappe starten'}
        </button>
      ) : (
        <p class="stage-locked">
          <IconLock />
          Öffnet sich, sobald „{before.name}“ geschafft ist.
        </p>
      )}
    </div>
  );
}
