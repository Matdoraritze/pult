// Lichtpunkte beim Erreichen eines Meilensteins: einmal, kurz, ohne die Bedienung aufzuhalten.
import { milestoneSize } from '../../lernen/serie';

export function Sparks({ streak }: { streak: number }) {
  const n = [0, 8, 12, 18][milestoneSize(streak)];
  return (
    <span class="sparks" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (i % 2) * 0.25;
        const r = 46 + (i % 3) * 20;
        return <i key={i} style={`--x:${(Math.cos(a) * r).toFixed(1)}px;--y:${(Math.sin(a) * r * 0.8).toFixed(1)}px;--d:${(i % 4) * 35}ms`} class={`s${i % 3}`} />;
      })}
    </span>
  );
}
