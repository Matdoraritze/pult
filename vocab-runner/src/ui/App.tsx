// App-Rahmen: eine 3D-Bühne für Start und Spiel (bleibt erhalten), darüber die Seiten.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Engine } from '../game/engine';
import type { QualityName } from '../game/view/quality';
import { getState, useStore } from '../vocab/store';
import { ToastHost } from './kit';
import { useRoute } from './router';
import { Characters } from './screens/Characters';
import { Home, type EngineState } from './screens/Home';
import { Import } from './screens/Import';
import { ListDetail } from './screens/ListDetail';
import { Lists } from './screens/Lists';
import { Play } from './screens/Play';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { Trophies } from './screens/Trophies';

/** Die 3D-Bühne ist der größte Teil des Programms und kommt als eigene Datei: Die Oberfläche steht schon vorher. */
const stageCode = import('../game/engine');

declare global {
  interface Window {
    __engine?: Engine;
  }
}

export function App() {
  const route = useRoute();
  const ready = useStore((s) => s.ready);
  const character = useStore((s) => s.profile.character);
  const { sound, volume, music, graphics } = useStore((s) => s.profile.settings);
  const stage = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineState, setEngineState] = useState<EngineState>('loading');
  /** Das Gerät hat die 3D-Grafik angehalten (kommt meist nach kurzer Zeit zurück). */
  const [graphicsLost, setGraphicsLost] = useState(false);
  /** Grafikstufe, die gerade gilt */
  const [quality, setQuality] = useState<QualityName | null>(null);

  // erst wenn die Einstellungen geladen sind: Die Grafikstufe entscheidet, welche Bilder überhaupt geladen werden
  useEffect(() => {
    if (!ready) return;
    let e: Engine | null = null;
    let gone = false;
    stageCode
      .then(async ({ Engine }) => {
        if (gone) return;
        try {
          e = new Engine(stage.current!, graphics);
        } catch (err) {
          console.error(err);
          setEngineState('failed');
          return;
        }
        window.__engine = e;
        e.onGraphics = (ok) => setGraphicsLost(!ok);
        e.onQuality = setQuality;
        setQuality(e.quality);
        setEngine(e);
        await e.init(getState().profile.character);
        setEngineState('ready');
      })
      .catch((err) => {
        console.error(err);
        setEngineState('broken');
      });
    return () => {
      gone = true;
      e?.dispose();
    };
  }, [ready]);
  useEffect(() => engine?.sfx.set({ sound, volume, music }), [engine, sound, volume, music]);
  useEffect(() => void engine?.setGraphics(graphics), [engine, graphics]);

  const onStage = route.name === 'home' || route.name === 'play' || route.name === 'characters';
  useEffect(() => {
    engine?.setActive(onStage);
  }, [engine, onStage]);
  // gewählte Figur auf der Bühne (die Figurenauswahl zeigt zusätzlich ihre Vorschau)
  useEffect(() => {
    if (!engine || route.name === 'characters') return;
    const show = () => void engine.setCharacter(character);
    show();
    // ohne Netz fehlt eine Figur, die auf diesem Gerät noch nie zu sehen war – nachholen, sobald es wieder da ist
    addEventListener('online', show);
    return () => removeEventListener('online', show);
  }, [engine, character, route.name]);

  return (
    <>
      <div class="stage" ref={stage} hidden={!onStage} />
      {ready && route.name === 'home' && <Home engine={engine} engineState={engineState} graphicsLost={graphicsLost} />}
      {ready && route.name === 'play' && <Play engine={engine} engineState={engineState} graphicsLost={graphicsLost} />}
      {ready && route.name === 'lists' && <Lists />}
      {ready && route.name === 'list' && <ListDetail id={route.id} key={route.id} />}
      {ready && route.name === 'import' && <Import id={route.id} key={route.id} />}
      {ready && route.name === 'stats' && <Stats />}
      {ready && route.name === 'settings' && <Settings engine={engine} quality={quality} />}
      {ready && route.name === 'characters' && <Characters engine={engine} />}
      {ready && route.name === 'trophies' && <Trophies />}
      <ToastHost />
    </>
  );
}
