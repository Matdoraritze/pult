// App-Rahmen: eine 3D-Bühne für Start und Spiel (bleibt erhalten), darüber die Seiten.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Engine, LoadStep } from '../game/engine';
import type { QualityName } from '../game/view/quality';
import { dropImages } from '../karten/karten';
import { speaker } from '../vocab/speech';
import { prepareVoice, setVoiceOut, usesBuiltin } from '../vocab/vorlesen';
import { getState, useStore, openWorlds } from '../vocab/store';
import { isCalm, useCalm, useFeel } from './bewegung';
import { hintOf, keepHint, showScene } from './startwelt';
import { useGlass, useSheen } from './design/glanz';
import { Kulisse } from './design/Kulisse';
import { usePassage } from './design/passage';
import { ToastHost } from './kit';
import { href, useRoute } from './router';
import { UnlockHost } from './parts/Freischaltung';
import { bootDone } from './parts/Ladebild';
import { TravelRoute } from './parts/Reise';
import { IceCube, useBigCube } from './parts/Wuerfel';
import { Adventure } from './screens/Adventure';
import { Cards } from './screens/Cards';
import { Characters } from './screens/Characters';
import { DeckPage } from './screens/DeckPage';
import { DuelScreen } from './screens/DuelScreen';
import { Ghosts } from './screens/Ghosts';
import { Home, type EngineState } from './screens/Home';
import { Learn } from './screens/Learn';
import { MapEditor } from './screens/MapEditor';
import { Maps, NewMap } from './screens/Maps';
import { MaterialPage } from './screens/MaterialPage';
import { Modes } from './screens/Modes';
import { Import } from './screens/Import';
import { ListDetail } from './screens/ListDetail';
import { Lists } from './screens/Lists';
import { Play } from './screens/Play';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { Study } from './screens/Study';
import { Treasures } from './screens/Treasures';
import { Trophies } from './screens/Trophies';
import { Upload } from './screens/Upload';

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
  const world = useStore((s) => s.profile.choice.world);
  const { sound, volume, music, graphics, daytime, season, listen, builtin, glass } = useStore((s) => s.profile.settings);
  const stage = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineState, setEngineState] = useState<EngineState>('loading');
  /** Schritte, die beim Aufbau der Bühne schon fertig sind */
  const [loaded, setLoaded] = useState<readonly LoadStep[]>([]);
  /** Das Gerät hat die 3D-Grafik angehalten (kommt meist nach kurzer Zeit zurück). */
  const [graphicsLost, setGraphicsLost] = useState(false);
  /** Grafikstufe, die gerade gilt */
  const [quality, setQuality] = useState<QualityName | null>(null);

  // Spielstände aus älteren Fassungen: Was Level oder Abenteuer schon öffnen, ist sofort offen
  useEffect(() => {
    if (!ready) return;
    openWorlds();
    bootDone();
  }, [ready]);

  // erst wenn die Einstellungen geladen sind: Die Grafikstufe entscheidet, welche Bilder überhaupt geladen werden
  useEffect(() => {
    if (!ready) return;
    let e: Engine | null = null;
    let gone = false;
    stageCode
      .then(async ({ Engine }) => {
        if (gone) return;
        const done = (step: LoadStep) => !gone && setLoaded((l) => (l.includes(step) ? l : [...l, step]));
        done('programm');
        try {
          e = new Engine(stage.current!, graphics, getState().profile.choice.world);
        } catch (err) {
          console.error(err);
          setEngineState('failed');
          return;
        }
        window.__engine = e;
        e.sfx.setSpeech(getState().profile.settings.listen);
        setVoiceOut(e.sfx);
        e.setDaytime(getState().profile.settings.daytime, true);
        e.setSeason(getState().profile.settings.season);
        e.onGraphics = (ok) => setGraphicsLost(!ok);
        e.onQuality = setQuality;
        setQuality(e.quality);
        setEngine(e);
        await e.init(getState().profile.character, done);
        setEngineState('ready');
      })
      .catch((err) => {
        console.error(err);
        setEngineState('broken');
      });
    return () => {
      gone = true;
      setVoiceOut(null);
      e?.dispose();
    };
  }, [ready]);
  useEffect(() => engine?.sfx.set({ sound, volume, music }), [engine, sound, volume, music]);
  useEffect(() => void engine?.setGraphics(graphics), [engine, graphics]);
  useEffect(() => engine?.setDaytime(daytime, true), [engine, daytime]);
  useEffect(() => engine?.setSeason(season), [engine, season]);
  useEffect(() => engine?.sfx.setSpeech(listen), [engine, listen]);
  useFeel(engine);
  useSheen(useCalm());
  useGlass(glass, quality);
  usePassage(`${ready} ${href(route)}`, isCalm);
  // iPhone und iPad lassen die Sprachausgabe erst nach einer Berührung zu – als solche gilt das Loslassen, nicht pointerup
  useEffect(() => {
    if (!listen) return;
    const prime = () => speaker.prime();
    const kinds = ['touchend', 'click', 'keydown'] as const;
    for (const k of kinds) document.addEventListener(k, prime, { capture: true, passive: true });
    return () => kinds.forEach((k) => document.removeEventListener(k, prime, { capture: true }));
  }, [listen]);
  // Aufnahmen für die gewählte Liste holen, sobald die Bühne steht
  const list = useStore((s) => s.lists.find((l) => l.id === s.profile.activeListId) ?? s.lists[0]);
  useEffect(() => {
    if (!listen || engineState === 'loading' || !list || !usesBuiltin(list.sourceLang, { builtin })) return;
    const t = setTimeout(() => void prepareVoice(list.entries.map((e) => e.term)), 400);
    return () => clearTimeout(t);
  }, [listen, builtin, engineState, list]);

  const onStage = route.name === 'home' || route.name === 'play' || route.name === 'characters';
  // Startwelt: steht hinter der Oberfläche, bis die 3D-Welt eingeblendet ist – und bleibt, wenn es keine gibt
  const profile = useStore((s) => s.profile);
  const hint = JSON.stringify(hintOf(profile));
  useEffect(() => {
    if (ready) keepHint(JSON.parse(hint));
  }, [ready, hint]);
  // Bilder gelöschter Karten erst beim nächsten Öffnen aufräumen: Bis dahin lässt sich das Löschen widerrufen
  useEffect(() => {
    if (ready) dropImages();
  }, [ready]);
  const scenery = onStage && engineState !== 'ready';
  useEffect(() => {
    if (ready) return showScene(scenery, onStage ? 700 : 0);
  }, [ready, scenery, onStage]);
  // Die große Eiswürfel-Ansicht verdeckt die Bühne ganz – dann muss sie auch nicht zeichnen
  const covered = useBigCube();
  useEffect(() => {
    engine?.setActive(onStage && !covered);
  }, [engine, onStage, covered]);
  const trail = useStore((s) => s.profile.trail);
  useEffect(() => {
    if (engine && route.name !== 'characters') engine.trail = trail;
  }, [engine, trail, route.name]);
  // gewählte Figur auf der Bühne (die Figurenauswahl zeigt zusätzlich ihre Vorschau)
  useEffect(() => {
    if (!engine || route.name === 'characters') return;
    const show = () => void engine.setCharacter(character);
    show();
    // ohne Netz fehlt eine Figur, die auf diesem Gerät noch nie zu sehen war – nachholen, sobald es wieder da ist
    addEventListener('online', show);
    return () => removeEventListener('online', show);
  }, [engine, character, route.name]);

  // Start, Figuren und Auswahlseiten zeigen die gewählte Welt; im Spiel entscheidet der Lauf selbst, wohin es geht
  useEffect(() => {
    if (!engine || engineState !== 'ready' || route.name === 'play') return;
    void engine.travel(world);
  }, [engine, engineState, world, route.name]);

  return (
    <>
      <div class="stage" ref={stage} hidden={!onStage} />
      <Kulisse engine={engine} on={!onStage} ready={engineState === 'ready'} stamp={`${world} ${daytime} ${season}`} />
      {ready && route.name === 'home' && <Home engine={engine} engineState={engineState} loaded={loaded} graphicsLost={graphicsLost} />}
      {ready && route.name === 'play' && <Play key={href(route)} what={route.what ?? { kind: 'mode' }} engine={engine} engineState={engineState} loaded={loaded} graphicsLost={graphicsLost} />}
      {ready && route.name === 'learn' && <Learn subject={route.subject} engineState={engineState} />}
      {ready && route.name === 'modes' && <Modes engineState={engineState} />}
      {ready && route.name === 'ghosts' && <Ghosts engineState={engineState} />}
      {ready && route.name === 'travel' && <TravelRoute engineState={engineState} />}
      {ready && route.name === 'adventure' && <Adventure engineState={engineState} />}
      {ready && route.name === 'duel' && <DuelScreen code={route.code} engineState={engineState} />}
      {ready && route.name === 'treasures' && <Treasures />}
      {ready && route.name === 'upload' && <Upload key={href(route)} subject={route.subject} id={route.id} />}
      {ready && route.name === 'material' && <MaterialPage key={route.id} id={route.id} engineState={engineState} />}
      {ready && route.name === 'lists' && <Lists />}
      {ready && route.name === 'list' && <ListDetail id={route.id} key={route.id} />}
      {ready && route.name === 'import' && <Import id={route.id} key={route.id} />}
      {ready && route.name === 'stats' && <Stats />}
      {ready && route.name === 'settings' && <Settings engine={engine} quality={quality} />}
      {ready && route.name === 'characters' && <Characters key={route.tab ?? 'figures'} engine={engine} tab={route.tab} />}
      {ready && route.name === 'trophies' && <Trophies />}
      {ready && route.name === 'cards' && <Cards />}
      {ready && route.name === 'deck' && <DeckPage key={route.id} id={route.id} />}
      {ready && route.name === 'study' && <Study key={route.id} id={route.id} />}
      {ready && route.name === 'maps' && (route.new ? <NewMap key={route.from ?? 'neu'} from={route.from} /> : <Maps />)}
      {ready && route.name === 'map' && <MapEditor key={route.id} id={route.id} />}
      {ready && <IceCube engine={engine} place={route.name === 'play' ? 'spiel' : route.name === 'home' || route.name === 'characters' ? 'buehne' : 'seite'} />}
      {/* im Raum selbst enthüllt sich eine neue Trophäe an ihrem Platz */}
      <UnlockHost quiet={route.name === 'play' || route.name === 'trophies'} />
      <ToastHost />
    </>
  );
}
