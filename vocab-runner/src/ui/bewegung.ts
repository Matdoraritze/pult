// Bewegung und Effekte: Einstellung des Spiels und „Bewegung reduzieren“ des Geräts zusammen.
import { useEffect, useState } from 'preact/hooks';
import type { Engine } from '../game/engine';
import { getState, useStore } from '../vocab/store';

const query = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);

/** Soll sich gerade möglichst wenig bewegen? */
export const isCalm = () => getState().profile.settings.motion === 'less' || !!query()?.matches;

export function useCalm(): boolean {
  const less = useStore((s) => s.profile.settings.motion === 'less');
  const [device, setDevice] = useState(() => !!query()?.matches);
  useEffect(() => {
    const q = query();
    if (!q) return;
    const on = () => setDevice(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return less || device;
}

/** Hält Oberfläche (Attribut am Dokument) und Spielbühne auf dem Stand der Einstellungen. */
export function useFeel(engine: Engine | null) {
  const calm = useCalm();
  const { camera, dodge, rewind, effects } = useStore((s) => s.profile.settings);
  useEffect(() => {
    if (calm) document.documentElement.dataset.motion = 'less';
    else delete document.documentElement.dataset.motion;
  }, [calm]);
  useEffect(() => engine?.setFeel({ calm, camera, dodge, rewind, effects: effects === 'less' ? 0.4 : 1 }), [engine, calm, camera, dodge, rewind, effects]);
}
