// Lernuhr: zählt Lernzeit neben dem Spiel – mit Buch, Heft oder dem eigenen Material.
import { useEffect, useState } from 'preact/hooks';
import { clockSeconds, closeClock, span, toggleClock, travel, type Booked } from '../../reise/reise';
import { IconClock, IconPause, IconPlay } from '../icons';
import { Sheet } from '../kit';
import { Duration } from '../parts/Zeit';

const face = (sec: number) => {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function LearnClock({ what, onBooked, disabled }: { what: string; onBooked: (b: Booked | null) => void; disabled: boolean }) {
  const clock = travel.use((b) => b.clock);
  const [, tick] = useState(0);
  const [ending, setEnding] = useState<number | null>(null);
  const running = !!clock?.since;
  useEffect(() => {
    if (!running) return;
    // zur vollen Sekunde weiterzählen, nicht im eigenen Takt
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      tick((n) => n + 1);
      t = setTimeout(next, 1000 - ((clockSeconds(travel.get().clock) * 1000) % 1000) + 5);
    };
    next();
    return () => clearTimeout(t);
  }, [running]);

  if (!clock)
    return (
      <button class="btn btn-secondary btn-block" disabled={disabled} onClick={toggleClock}>
        <IconClock />
        Lernuhr starten
      </button>
    );
  const sec = clockSeconds(clock);
  const full = Math.floor(sec / 60);
  const finish = () => {
    if (running) toggleClock();
    if (full < 1) onBooked(closeClock(null, what));
    else setEnding(full);
  };
  return (
    <section class="learn-clock" aria-label="Lernuhr">
      <span class={`clock-face tabular${running ? '' : ' off'}`} role="timer">
        {face(sec)}
      </span>
      <div class="btn-row">
        <button class="btn btn-secondary" onClick={toggleClock}>
          {running ? <IconPause /> : <IconPlay />}
          {running ? 'Pause' : 'Weiter'}
        </button>
        <button class="btn btn-primary" onClick={finish}>
          {full < 1 && !running ? 'Verwerfen' : 'Fertig'}
        </button>
      </div>
      <p class="section-note">Lern mit Buch, Heft oder deinem Material. Die Uhr zählt weiter, auch wenn du die Seite schließt.</p>
      <Sheet open={ending !== null} onClose={() => setEnding(null)} title="Lernzeit eintragen">
        <p class="sheet-text">Die Uhr zeigt {span(full * 60)}. Lief sie zwischendurch ohne dich weiter, trag einfach weniger ein.</p>
        <div class="dur-center">
          <Duration label="Gelernt" value={ending ?? full} min={1} max={Math.max(1, full)} step={5} onChange={setEnding} hours={full >= 60} />
        </div>
        <div class="stack">
          <button
            class="btn btn-primary btn-block"
            data-autofocus
            onClick={() => {
              const minutes = ending ?? full;
              setEnding(null);
              onBooked(closeClock(minutes, what));
            }}
          >
            {span((ending ?? full) * 60)} eintragen
          </button>
          <button
            class="btn btn-secondary btn-block"
            onClick={() => {
              setEnding(null);
              closeClock(null, what);
            }}
          >
            Nicht eintragen
          </button>
        </div>
      </Sheet>
    </section>
  );
}
