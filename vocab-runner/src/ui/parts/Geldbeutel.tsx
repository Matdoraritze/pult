// Geldbeutel in der Auswertung: Die Münzen der Runde fliegen hinein, und die Zahl zählt mit. Gebucht ist da längst alles
// (store.ts) – hier wird nur gezeigt, was dazugekommen ist.
import { useEffect, useRef, useState } from 'preact/hooks';
import { flock, landed } from '../../lernen/muenzflug';
import { useCalm } from '../bewegung';
import { num } from '../kit';

/** Stand vor und nach der Runde */
export interface Purse {
  before: number;
  after: number;
}

/** So lange liegt die Auswertung schon offen, bevor die erste Münze losfliegt (ms) */
const WAIT = 700;

export function Wallet({ purse, collected }: { purse: Purse; collected: number }) {
  const { before, after } = purse;
  const gain = after - before;
  const calm = useCalm();
  const coins = flock(gain);
  const [value, setValue] = useState(calm ? after : before);
  const row = useRef<HTMLDivElement>(null);
  const pot = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (calm || !coins.length) return setValue(after);
    const goal = pot.current;
    const box = row.current;
    if (!goal || !box) return;
    const sfx = window.__engine?.sfx;
    const flying = [...box.querySelectorAll<HTMLElement>('.purse-fly')];
    const played: Animation[] = [];
    let raf = 0;
    let down = 0;
    const start = () => {
      // Start ist das Münzfeld der Auswertung; im Test gibt es keins, dann kommen sie von oben
      const from = box.closest('.summary')?.querySelector('.summary-stats .coin')?.getBoundingClientRect();
      const to = goal.getBoundingClientRect();
      const dx = from ? from.x + from.width / 2 - to.x - to.width / 2 : 60;
      const dy = from ? from.y + from.height / 2 - to.y - to.height / 2 : -110;
      flying.forEach((el, i) => {
        const c = coins[i];
        // Aufspringen, kurz schweben, dann in den Beutel fallen
        played.push(
          el.animate(
            [
              { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.5)`, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
              { opacity: 1, transform: `translate(${dx + c.x}px, ${dy + c.y}px) scale(1.12)`, offset: 0.38, easing: 'cubic-bezier(0.6, 0, 0.85, 0.6)' },
              { opacity: 1, transform: 'translate(0, 0) scale(0.8)', offset: 0.97 },
              { opacity: 0, transform: 'translate(0, 0) scale(0.6)' },
            ],
            { duration: c.ms, delay: c.delay, fill: 'both' },
          ),
        );
      });
      const t0 = performance.now();
      const step = (t: number) => {
        const { share, count } = landed(coins, t - t0);
        setValue(Math.round(before + gain * share));
        if (count > down) {
          down = count;
          played.push(goal.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16, 1.1)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' }));
          sfx?.coin(true);
        }
        if (share < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    // Auf kleinen Bildschirmen liegt die Zeile erst unterhalb des Randes: Dann warten die Münzen, bis man dort ist
    let wait: ReturnType<typeof setTimeout> | undefined;
    const opened = performance.now();
    const seen = new IntersectionObserver(
      (entries) => {
        // mehrere Meldungen auf einmal: Die letzte gilt
        if (!entries[entries.length - 1].isIntersecting) return;
        seen.disconnect();
        wait = setTimeout(start, Math.max(150, WAIT - (performance.now() - opened)));
      },
      // unten verdecken die Knöpfe einen Streifen
      { threshold: 0.7, rootMargin: '0px 0px -84px 0px' },
    );
    seen.observe(box);
    return () => {
      seen.disconnect();
      clearTimeout(wait);
      cancelAnimationFrame(raf);
      for (const a of played) a.cancel();
    };
  }, [calm, before, after]);

  if (gain <= 0) return null;
  const extra = gain - collected;
  return (
    <div class="purse" ref={row} role="group" aria-label={`Geldbeutel: ${num(after)} Münzen, ${num(gain)} aus dieser Runde`}>
      <span class="purse-pot" aria-hidden="true">
        <svg ref={pot} viewBox="0 0 48 48">
          <path d="M18 15c-1.2-2.7-3.3-4.9-5-6.3-.9-.8-.3-2 .9-1.8 1.9.4 3.4 1.3 5 .7 1.8-.7 3-2.1 5.1-2.1s3.3 1.4 5.1 2.1c1.6.6 3.1-.3 5-.7 1.2-.2 1.8 1 .9 1.8-1.7 1.4-3.8 3.6-5 6.3z" fill="#b5713a" />
          <path d="M18 17h12c6.5 4.3 11 11.5 11 17.6C41 41 35.5 43.5 24 43.5S7 41 7 34.6C7 28.5 11.5 21.3 18 17z" fill="#a4622f" />
          <path d="M12.5 34.5c0-4.6 2.6-9.6 6.3-13" fill="none" stroke="#cf9460" stroke-width="2.6" stroke-linecap="round" />
          <rect x="15.5" y="13.8" width="17" height="4.4" rx="2.2" fill="#f0c04a" />
          <circle cx="24.5" cy="31.5" r="6.2" fill="#f7c64a" stroke="#d9971c" stroke-width="1.6" />
        </svg>
        {!calm && coins.map((_, i) => <i class="coin purse-fly" key={i} />)}
      </span>
      <span class="purse-main" aria-hidden="true">
        <b>{num(value)}</b>
        <small>{extra > 0 ? (collected > 0 ? `${num(collected)} gesammelt, ${num(extra)} als Belohnung` : 'Als Belohnung in deinem Geldbeutel') : 'In deinem Geldbeutel'}</small>
      </span>
      <span class="purse-plus" aria-hidden="true">
        +{num(gain)}
      </span>
    </div>
  );
}
