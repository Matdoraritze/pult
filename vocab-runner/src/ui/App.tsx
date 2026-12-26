// App-Rahmen: eine 3D-Bühne für Start und Spiel (bleibt erhalten), darüber die Seiten.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Engine, LoadStep } from '../game/engine';
import type { QualityName } from '../game/view/quality';
import { dropImages } from '../karten/karten';
import { contentOf, houseName, inChoice } from '../lernen/runde';
import { celebrated } from '../lernen/serie';
import { housesOf, townBlocks } from '../lernen/wissensstadt';
import { speaker } from '../vocab/speech';
import { prepareVoice, setVoiceOut, usesBuiltin } from '../vocab/vorlesen';
import { getState, useStore, openWorlds } from '../vocab/store';
import { isCalm, useCalm, useFeel } from './bewegung';
import { hintOf, keepHint, showScene } from './startwelt';
import { useGlass, useSheen } from './design/glanz';
import { Kulisse } from './design/Kulisse';
import { usePassage } from './design/passage';
import { ToastHost, toast } from './kit';
import { go, href, useRoute } from './router';
import { bootDone } from './parts/Ladebild';
import { Dock, hasDock } from './parts/Dock';
import { UnlockHost } from './parts/Freischaltung';
import { later } from './parts/Nachladen';
import { TravelRoute } from './parts/Reise';
import { IceCube, useBigCube } from './parts/Wuerfel';
import { Adventure } from './screens/Adventure';
import { Cards } from './screens/Cards';
import { Characters } from './screens/Characters';
import { Collection } from './screens/Collection';
import { DeckPage } from './screens/DeckPage';
import { DuelScreen } from './screens/DuelScreen';
import { ExamHub } from './screens/ExamHub';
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

/** Die Lernseiten kommen erst, wenn der Start steht – oder sofort, wenn jemand sie öffnet */
const Pruefung = later<{ step?: 'run' | 'result'; id?: string }>('Prüfung', { name: 'exams' }, () => import('./screens/Pruefung'), 'tone-pruefung');
const Muendlich = later<{ step?: 'run' | 'result'; id?: string }>('Mündlich', { name: 'exams' }, () => import('./screens/Muendlich'), 'tone-muendlich');
const Quiz = later<{ from?: 'mistakes'; engine: Engine | null }>('Quiz', { name: 'exams' }, () => import('./screens/Quiz'), 'tone-quiz');
const Fehler = later<object>('Fehlerliste', { name: 'exams' }, () => import('./screens/Fehler'), 'tone-fehler');
const Reisepass = later<object>('Reisepass', { name: 'collection' }, () => import('./screens/Reisepass'));
const Stadt = later<object>('Wissensstadt', { name: 'collection' }, () => import('./screens/Wissensstadt'));
const LATER = [Pruefung, Muendlich, Quiz, Fehler, Reisepass, Stadt];

/** Seiten ganz ohne 3D-Welt: Wer hier einsteigt, soll sofort tippen können und nicht auf eine Bühne warten, die niemand sieht */
const CALM: ReadonlySet<string> = new Set(['exams', 'exam', 'oral', 'quiz', 'mistakes', 'cards', 'deck', 'study', 'maps', 'map']);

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
  const { sound, volume, music, graphics, daytime, season, listen, builtin, streak, streakSound, glass } = useStore((s) => s.profile.settings);
  const stage = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineState, setEngineState] = useState<EngineState>('loading');
  /** Schritte, die beim Aufbau der Bühne schon fertig sind */
  const [loaded, setLoaded] = useState<readonly LoadStep[]>([]);
  /** Das Gerät hat die 3D-Grafik angehalten (kommt meist nach kurzer Zeit zurück). */
  const [graphicsLost, setGraphicsLost] = useState(false);
  /** Grafikstufe, die gerade gilt */
  const [quality, setQuality] = useState<QualityName | null>(null);

  /** Welt aufbauen? Ab der ersten Seite, die sie zeigt oder zum Spiel führt */
  const [build, setBuild] = useState(!CALM.has(route.name));
  useEffect(() => {
    if (!CALM.has(route.name)) setBuild(true);
  }, [route.name]);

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
      .then(({ Engine }) => {
        if (gone) return;
        setLoaded(['programm']);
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
  // Wissensstadt: vor dem Aufbau der Welt, damit die ersten Häuser gleich mitgebaut werden
  const topics = useStore((s) => s.profile.topics);
  const choice = useStore((s) => s.profile.choice);
  const lists = useStore((s) => s.lists);
  const materials = useStore((s) => s.materials);
  const activeList = useStore((s) => s.profile.activeListId);
  const town = useMemo(() => {
    if (!ready) return [];
    const content = contentOf(choice);
    return townBlocks(housesOf(topics, houseName), (h) => inChoice(h.id, content));
  }, [ready, topics, choice, lists, materials, activeList]);
  useEffect(() => engine?.setTown(town), [engine, town]);
  useEffect(() => {
    if (!engine) return;
    if (!build) return void engine.sfx.prepare(); // Quiz: Töne ja, Welt nein
    let gone = false;
    engine
      .init(getState().profile.character, (step) => !gone && setLoaded((l) => (l.includes(step) ? l : [...l, step])))
      .then(() => !gone && setEngineState('ready'))
      .catch((err) => {
        console.error(err);
        if (!gone) setEngineState('broken');
      });
    return () => void (gone = true);
  }, [engine, build]);
  useEffect(() => engine?.sfx.set({ sound, volume, music }), [engine, sound, volume, music]);
  useEffect(() => void engine?.setGraphics(graphics), [engine, graphics]);
  useEffect(() => engine?.setDaytime(daytime, true), [engine, daytime]);
  useEffect(() => engine?.setSeason(season), [engine, season]);
  useEffect(() => engine?.sfx.setSpeech(listen), [engine, listen]);
  useEffect(() => {
    if (!engine) return;
    engine.party = (n) => celebrated(n, streak);
    engine.partySound = streakSound;
  }, [engine, streak, streakSound]);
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

  // Prüfung, Quiz und Fehlerliste im Voraus holen, sobald die Bühne nicht mehr lädt
  useEffect(() => {
    if (engineState === 'loading' && build) return;
    const t = setTimeout(() => LATER.forEach((p) => p.prefetch()), 1500);
    return () => clearTimeout(t);
  }, [engineState, build]);

  const onStage = route.name === 'home' || route.name === 'play' || route.name === 'characters';
  // Startwelt: steht hinter der Oberfläche, bis die 3D-Welt eingeblendet ist – und bleibt oder kommt wieder, wenn es keine gibt
  const profile = useStore((s) => s.profile);
  const hint = JSON.stringify(hintOf(profile));
  useEffect(() => {
    if (ready) keepHint(JSON.parse(hint));
  }, [ready, hint]);
  // Bilder gelöschter Karten erst beim nächsten Öffnen aufräumen: Bis dahin lässt sich das Löschen widerrufen
  useEffect(() => {
    if (ready) dropImages();
  }, [ready]);
  const scenery = onStage && (engineState !== 'ready' || (graphicsLost && route.name !== 'play'));
  useEffect(() => {
    if (ready) return showScene(scenery, onStage ? 700 : 0);
  }, [ready, scenery, onStage]);
  // Die große Eiswürfel-Ansicht verdeckt die Bühne ganz – dann muss sie auch nicht zeichnen
  const covered = useBigCube();
  useEffect(() => {
    // Wer beim Laden zur Bühne wechselt, sieht das Ladebild: Gezeichnet wird erst, wenn alles steht
    const on = onStage && !covered;
    if (!on || engineState !== 'loading') engine?.setActive(on);
  }, [engine, onStage, covered, engineState]);
  // Ist auf der Startseite die Bühne weggescrollt, zeichnet sie nicht – die Musik läuft weiter
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => engine?.setResting(scrolled), [engine, scrolled]);
  const trail = useStore((s) => s.profile.trail);
  useEffect(() => {
    if (engine && route.name !== 'characters') engine.trail = trail;
  }, [engine, trail, route.name]);
  // gewählte Figur auf der Bühne (die Figurenauswahl zeigt zusätzlich ihre Vorschau)
  useEffect(() => {
    if (!engine || !build || route.name === 'characters') return;
    const show = () => void engine.setCharacter(character);
    show();
    // ohne Netz fehlt eine Figur, die auf diesem Gerät noch nie zu sehen war – nachholen, sobald es wieder da ist
    addEventListener('online', show);
    return () => removeEventListener('online', show);
  }, [engine, build, character, route.name]);

  // Start, Figuren und Auswahlseiten zeigen die gewählte Welt; im Spiel entscheidet der Lauf selbst, wohin es geht
  useEffect(() => {
    if (!engine || engineState !== 'ready' || route.name === 'play') return;
    void engine.travel(world);
  }, [engine, engineState, world, route.name]);

  return (
    <>
      <div class={graphicsLost ? 'stage verloren' : 'stage'} ref={stage} hidden={!onStage} />
      <Kulisse engine={engine} on={!onStage} ready={engineState === 'ready'} stamp={`${world} ${daytime} ${season}`} />
      {ready && route.name === 'home' && <Home engine={engine} engineState={engineState} loaded={loaded} graphicsLost={graphicsLost} onCover={setScrolled} />}
      {ready && route.name === 'play' && <Play key={href(route)} what={route.what ?? { kind: 'mode' }} engine={engine} engineState={engineState} loaded={loaded} graphicsLost={graphicsLost} />}
      {ready && route.name === 'learn' && <Learn subject={route.subject} engineState={engineState} />}
      {ready && route.name === 'modes' && <Modes engineState={engineState} />}
      {ready && route.name === 'ghosts' && <Ghosts engineState={engineState} />}
      {ready && route.name === 'travel' && <TravelRoute engineState={engineState} />}
      {ready && route.name === 'passport' && <Reisepass.Page />}
      {ready && route.name === 'town' && <Stadt.Page />}
      {ready && route.name === 'adventure' && <Adventure engineState={engineState} />}
      {ready && route.name === 'duel' && <DuelScreen code={route.code} engineState={engineState} />}
      {ready && route.name === 'treasures' && <Treasures />}
      {ready && route.name === 'upload' && <Upload key={route.id ?? 'neu'} subject={route.subject} id={route.id} step={route.step} />}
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
      {ready && route.name === 'collection' && <Collection />}
      {ready && route.name === 'exams' && <ExamHub />}
      {ready && route.name === 'exam' && <Pruefung.Page key={href(route)} step={route.step} id={route.id} />}
      {ready && route.name === 'oral' && <Muendlich.Page key={href(route)} step={route.step} id={route.id} />}
      {ready && route.name === 'quiz' && <Quiz.Page key={href(route)} from={route.from} engine={engine} />}
      {ready && route.name === 'mistakes' && <Fehler.Page />}
      {ready && hasDock(route) && <Dock route={route} />}
      {ready && <IceCube engine={engine} place={route.name === 'play' ? 'spiel' : route.name === 'home' || route.name === 'characters' ? 'buehne' : 'seite'} />}
      {/* Im Raum selbst enthüllt sich eine neue Trophäe an ihrem Platz, in einer Prüfung stört nichts */}
      <UnlockHost quiet={route.name === 'play' || route.name === 'trophies' || ((route.name === 'exam' || route.name === 'oral') && route.step === 'run')} />
      {ready && <SaveWatch />}
      <ToastHost />
    </>
  );
}

/** Lässt sich etwas nicht speichern, steht das sofort da. Solange es hakt, versucht der Speicher es von selbst weiter. */
function SaveWatch() {
  const unsaved = useStore((s) => s.unsaved);
  const told = useRef(false);
  useEffect(() => {
    if (unsaved) toast('Nicht gespeichert: Der Browser-Speicher ist voll oder gesperrt.', { label: 'Was tun?', run: () => go({ name: 'settings' }) }, 9000);
    else if (told.current) toast('Jetzt ist alles gespeichert');
    told.current = unsaved;
  }, [unsaved]);
  return null;
}
