// App-Rahmen: eine 3D-Bühne für Start und Spiel (bleibt erhalten), darüber die Seiten.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Engine } from '../game/engine';
import { useStore } from '../vocab/store';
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

declare global {
  interface Window {
    __engine?: Engine;
  }
}

export function App() {
  const route = useRoute();
  const ready = useStore((s) => s.ready);
  const character = useStore((s) => s.profile.character);
  const stage = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineState, setEngineState] = useState<EngineState>('loading');
  /** Das Gerät hat die 3D-Grafik angehalten (kommt meist nach kurzer Zeit zurück). */
  const [graphicsLost, setGraphicsLost] = useState(false);

  useEffect(() => {
    let e: Engine;
    try {
      e = new Engine(stage.current!);
    } catch (err) {
      console.error(err);
      setEngineState('failed');
      return;
    }
    window.__engine = e;
    e.onGraphics = (ok) => setGraphicsLost(!ok);
    setEngine(e);
    e.init().then(
      () => setEngineState('ready'),
      (err) => {
        console.error(err);
        setEngineState('failed');
      },
    );
    return () => e.dispose();
  }, []);

  const onStage = route.name === 'home' || route.name === 'play' || route.name === 'characters';
  useEffect(() => {
    engine?.setActive(onStage);
  }, [engine, onStage]);
  // gewählte Figur auf der Bühne (die Figurenauswahl zeigt zusätzlich ihre Vorschau)
  useEffect(() => {
    if (route.name !== 'characters') engine?.setCharacter(character);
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
      {ready && route.name === 'settings' && <Settings />}
      {ready && route.name === 'characters' && <Characters engine={engine} />}
      {ready && route.name === 'trophies' && <Trophies />}
      <ToastHost />
    </>
  );
}
