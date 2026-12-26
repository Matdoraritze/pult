// Ladebild: die Startwelt aus index.html (dort steht sie schon, bevor dieses Programm da ist), echte Schritte und ein Hinweis.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { LoadStep } from '../../game/engine';
import { nextTip } from '../tipps';

const SCENE = typeof document === 'undefined' ? '' : (document.getElementById('startwelt')?.innerHTML ?? '');

/** Die Oberfläche steht: Startbild ausblenden. */
export function bootDone() {
  const boot = document.getElementById('boot');
  if (!boot || boot.classList.contains('out')) return;
  boot.classList.add('out');
  setTimeout(() => boot.remove(), 400);
}

/** Dieselbe Szene noch einmal: klein in einer Seite oder groß als eigener Bildschirm. Sie läuft im selben Takt weiter. */
function Scene({ class: cls }: { class?: string }) {
  const since = useRef(`--seit:-${Math.round(typeof performance === 'undefined' ? 0 : performance.now())}ms`);
  return <div class={`welt${cls ? ` ${cls}` : ''}`} style={since.current} aria-hidden="true" dangerouslySetInnerHTML={{ __html: SCENE }} />;
}

export const Runway = () => <Scene class="klein" />;

const STEPS: readonly [LoadStep, string][] = [
  ['programm', 'Spiel wird geholt'],
  ['bilder', 'Bilder der Welt kommen an'],
  ['strecke', 'Strecke wird gebaut'],
  ['figur', 'Deine Figur macht sich bereit'],
  ['grafik', 'Licht und Schatten werden gesetzt'],
];

/** Fertige Schritte als Striche. Es gibt keinen erfundenen Prozentwert: Ein Strich füllt sich, wenn sein Schritt fertig ist. */
export function Steps({ done }: { done: readonly LoadStep[] }) {
  const now = STEPS.find(([id]) => !done.includes(id));
  // Dauert es lange, steht das da – gemessen, nicht geschätzt
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <p class="load-text">{now ? now[1] : 'Gleich geht es los'}</p>
      <div class="load-steps" role="progressbar" aria-label="Laden" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={done.length} aria-valuetext={`${done.length} von ${STEPS.length} Schritten fertig`}>
        {STEPS.map(([id], i) => (
          <i key={id} class={i < done.length ? 'on' : ''} />
        ))}
      </div>
      {slow && <p class="load-slow">Das dauert länger als sonst. Bei langsamer Verbindung hilft ein Moment Geduld.</p>}
    </>
  );
}

/** Ein Hinweis; dauert es länger, kommt der nächste. */
export function Tip() {
  const [tip, setTip] = useState(() => nextTip());
  useEffect(() => {
    const t = setInterval(() => setTip(nextTip()), 7000);
    return () => clearInterval(t);
  }, []);
  return (
    <p class="load-tip" key={tip}>
      {tip}
    </p>
  );
}

/** Ganzer Bildschirm: Das Spiel wurde geöffnet, bevor die Bühne steht, oder der nächste Lauf braucht noch einen Moment. */
export function LoadScreen({ done, text, onBack }: { done?: readonly LoadStep[]; text?: string; onBack?: () => void }) {
  return (
    <div class="load-screen" role="status">
      <Scene />
      <div class="load-box">
        {done ? <Steps done={done} /> : <p class="load-text">{text}</p>}
        <Tip />
        {onBack && (
          <button class="btn btn-plain" onClick={onBack}>
            Zum Start
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Wartet kurz, bevor ein Ladebild erscheint, und zeigt es dann mindestens so lange, dass man es lesen kann.
 * Was schneller fertig ist, zeigt gar keins. So flackert nichts.
 */
export function useHold(active: boolean, after = 350, least = 700): boolean {
  const [shown, setShown] = useState(false);
  const since = useRef(0);
  // Aufgeräumt wird erst nach dem Zeichnen. Wird die Uhr genau dazwischen fällig, gilt sie nicht mehr: Sonst verschwände die
  // eben fertige Seite noch einmal hinter dem Ladebild.
  const latest = useRef(active);
  latest.current = active;
  useEffect(() => {
    if (active === shown) return;
    const wait = active ? after : Math.max(0, since.current + least - performance.now());
    const t = setTimeout(() => {
      if (latest.current !== active) return;
      if (active) since.current = performance.now();
      setShown(active);
    }, wait);
    return () => clearTimeout(t);
  }, [active, shown]);
  return shown;
}
