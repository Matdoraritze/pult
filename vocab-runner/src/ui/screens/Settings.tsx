// Einstellungen: Fragen, Spiel, Serie und Noten, Ton, Grafik, Texterkennung, Daten (Sicherung), Über.
import { ListenSettings } from '../parts/Hoeren';
import { useEffect, useState } from 'preact/hooks';
import { LOCAL_OCR_MB, localOcrCached, localOcrSupported, preloadLocalOcr } from '../../ocr/handschrift/local-ocr.js';
import type { Engine } from '../../game/engine';
import type { QualityName } from '../../game/view/quality';
import { lang } from '../../vocab/languages';
import { activeList, backupBeforeUpdate, damagedData, dismissDamage, exportBackup, flush, importBackup, updateSettings, useStore } from '../../vocab/store';
import type { Direction, GlassChoice, Graphics, MotionChoice, Settings as Values, Tempo, ThinkTime, Daytime, Season } from '../../vocab/types';
import { BONUS, MILESTONES, STREAK_SHOWS } from '../../lernen/serie';
import { gradeKey } from '../../pruefung/schluessel';
import { isCalm, useCalm } from '../bewegung';
import { saveFile } from '../datei';
import { IconChevron, IconClock, IconDownload, IconInfo, IconSound, IconSoundLow, IconUpload } from '../icons';
import { Screen, Segmented, Slider, Stepper, Switch, toast } from '../kit';
import { KeySheet, percentText } from '../parts/Schluessel';
import { wayBack } from '../router';

declare const __APP_VERSION__: string;

const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;

/** Nur Geräte von Apple schalten auch Webseiten stumm (iPads geben sich als Mac mit Berührung aus). */
const mutedBySwitch = /iPhone|iPod/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPad' : null;

const GRAPHICS_NAME = { low: 'Niedrig', medium: 'Mittel', high: 'Hoch' } as const;

export function Settings({ engine, quality }: { engine: Engine | null; quality: QualityName | null }) {
  const settings = useStore((s) => s.profile.settings);
  const storage = useStore((s) => s.storage);
  const unsaved = useStore((s) => s.unsaved);
  useStore((s) => s.profile.activeListId);
  const list = activeList();
  const src = lang(list?.sourceLang ?? 'en').short, tgt = lang(list?.targetLang ?? 'de').short;

  /** Ton ändern und gleich hören, wie es klingt */
  const hear = (patch: { sound?: boolean; volume?: number }) => {
    updateSettings(patch);
    const s = { ...settings, ...patch };
    engine?.sfx.set({ sound: s.sound, volume: s.volume, music: s.music });
    if (s.sound) engine?.sfx.preview();
  };

  return (
    <Screen title="Einstellungen" {...wayBack({ name: 'home' }, { name: 'collection' }, { name: 'stats' }, { name: 'exams' }, 'learn')}>
      <Jump />
      <h2 class="section-title">Fragen</h2>
      <div class="group">
        <div class="row">
          <span class="row-main">
            <span class="row-title">Abstand</span>
            <span class="row-sub">Zeit von Frage zu Frage</span>
          </span>
          <Stepper label="Abstand zwischen Fragen" value={settings.questionInterval} min={7} max={20} format={(v) => `${v} s`} onChange={(v) => updateSettings({ questionInterval: v })} />
        </div>
        <div class="row row-stack">
          <span class="row-title">Abfragerichtung</span>
          <Segmented<Direction>
            label="Abfragerichtung"
            value={settings.direction}
            onChange={(v) => updateSettings({ direction: v })}
            options={[
              { value: 'forward', label: `${src} → ${tgt}` },
              { value: 'reverse', label: `${tgt} → ${src}` },
              { value: 'mixed', label: 'Gemischt' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">Gefragt wird das Wort oben im Bild, die drei möglichen Antworten stehen auf den Toren.</p>

      <h2 class="section-title">Spiel</h2>
      <div class="group">
        <div class="row row-stack">
          <span class="row-title">Überlegungszeit</span>
          <Segmented<ThinkTime>
            label="Überlegungszeit"
            value={settings.think}
            onChange={(v) => updateSettings({ think: v })}
            options={[
              { value: 7, label: '7 Sekunden' },
              { value: 12, label: '12 Sekunden' },
              { value: 0, label: 'Aus' },
            ]}
          />
        </div>
        <div class="row row-stack">
          <span class="row-title">Tempo</span>
          <Segmented<Tempo>
            label="Tempo"
            value={settings.tempo}
            onChange={(v) => updateSettings({ tempo: v })}
            options={[
              { value: 'relaxed', label: 'Entspannt' },
              { value: 'normal', label: 'Normal' },
              { value: 'fast', label: 'Schnell' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">{settings.think ? 'Die Figur hält vor den Toren an. Ein Tippen beendet die Zeit sofort, sonst läuft sie von selbst weiter.' : 'Die Figur läuft ohne Halt durch die Tore. Du entscheidest dich unterwegs.'}</p>

      <LearnSettings settings={settings} />

      <h2 class="section-title">Ton</h2>
      <div class="group">
        <label class="row" for="set-sound">
          <span class="row-main row-title">Ton</span>
          <Switch id="set-sound" label="Ton" checked={settings.sound} onChange={(v) => hear({ sound: v })} />
        </label>
        <div class="row">
          <Slider
            id="set-volume"
            label="Lautstärke"
            value={settings.volume}
            disabled={!settings.sound}
            onChange={(v) => updateSettings({ volume: v })}
            onDone={(v) => hear({ volume: v })}
            before={<IconSoundLow />}
            after={<IconSound />}
          />
        </div>
        <label class="row" for="set-music">
          <span class="row-main">
            <span class="row-title">Musik</span>
            <span class="row-sub">Wächst mit deiner Serie</span>
          </span>
          <Switch id="set-music" label="Musik" checked={settings.sound && settings.music} disabled={!settings.sound} onChange={(v) => updateSettings({ music: v })} />
        </label>
        {canVibrate && (
          <label class="row" for="set-haptic">
            <span class="row-main row-title">Vibration</span>
            <Switch id="set-haptic" label="Vibration" checked={settings.haptics} onChange={(v) => updateSettings({ haptics: v })} />
          </label>
        )}
      </div>
      {mutedBySwitch && settings.sound && !settings.listen && <p class="section-note">Kein Ton? Ist dein {mutedBySwitch} stummgeschaltet, bleibt auch das Spiel still.</p>}

      <ListenSettings />

      <h2 class="section-title">Grafik</h2>
      <div class="group">
        <div class="row row-stack">
          <span class="row-title">Qualität</span>
          <Segmented<Graphics>
            label="Grafikqualität"
            value={settings.graphics}
            onChange={(v) => updateSettings({ graphics: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'low', label: 'Niedrig' },
              { value: 'medium', label: 'Mittel' },
              { value: 'high', label: 'Hoch' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">
        {settings.graphics === 'auto' && quality
          ? `Auto richtet sich nach deinem Gerät, gerade: ${GRAPHICS_NAME[quality]}. Wird es zu langsam, schaltet das Spiel von selbst zurück.`
          : 'Niedrig spart Akku und läuft auf älteren Geräten flüssiger. Hoch zeigt weiche Schatten, Reliefs und Sonnenstrahlen.'}
      </p>
      <div class="group section-gap-sm">
        <div class="row row-stack">
          <span class="row-title">Tageszeit</span>
          <Segmented<Daytime>
            label="Tageszeit"
            value={settings.daytime}
            onChange={(v) => updateSettings({ daytime: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'morning', label: 'Morgen' },
              { value: 'day', label: 'Tag' },
              { value: 'evening', label: 'Abend' },
              { value: 'night', label: 'Nacht' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">„Auto“ folgt deiner Uhr: morgens frisches Licht, abends Abendrot, nachts leuchten die Laternen. Hinter jedem Tunnel wechselt die Zeit wie gewohnt.</p>
      <div class="group section-gap-sm">
        <div class="row row-stack">
          <span class="row-title">Wetter</span>
          <Segmented<Season>
            label="Wetter"
            value={settings.season}
            onChange={(v) => updateSettings({ season: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'none', label: 'Klar' },
              { value: 'rain', label: 'Regen' },
              { value: 'winter', label: 'Schnee' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">Bei „Auto“ regnet es ab und zu hinter einem Tunnel. Von Dezember bis Februar liegt im Bahnhofsviertel stattdessen Schnee, in der Tempelstadt schneit es nie.</p>

      <div class="group section-gap-sm">
        <div class="row row-stack">
          <span class="row-title">Glasflächen</span>
          <Segmented<GlassChoice>
            label="Glasflächen"
            value={settings.glass}
            onChange={(v) => updateSettings({ glass: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'full', label: 'Klar' },
              { value: 'light', label: 'Dicht' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">Klares Glas zeigt die Spielwelt unscharf durch Karten und Leisten. Dichtes Glas spart Rechenzeit und hebt Texte stärker ab. „Auto“ nimmt es auf schwächeren Geräten und wenn du Transparenz am Gerät reduziert hast.</p>

      <MotionSettings settings={settings} />

      <OcrSection />

      <h2 class="section-title">Daten</h2>
      {unsaved && (
        <div class="notice notice-error" role="alert">
          <IconInfo />
          <span>
            <b>Die letzten Änderungen sind noch nicht gespeichert.</b> Der Browser-Speicher ist voll oder gesperrt. Lass diesen Tab offen, exportiere jetzt eine Sicherung und schaff dann Platz auf dem Gerät. Gespeichert wird von selbst, sobald es wieder geht.
          </span>
        </div>
      )}
      <div class="group">
        <div class="row">
          <span class="row-main">
            <span class="row-title">Speicherort</span>
            <span class="row-sub">{storageText(storage)}</span>
          </span>
        </div>
        <button class="row" onClick={download}>
          <span class="row-icon" style="background: var(--blue)">
            <IconDownload />
          </span>
          <span class="row-main row-title">Sicherung exportieren</span>
        </button>
        <label class="row">
          <span class="row-icon" style="background: var(--green)">
            <IconUpload />
          </span>
          <span class="row-main row-title">Sicherung importieren</span>
          <input type="file" accept="application/json,.json" class="sr-only" onChange={upload} />
        </label>
        <OldData />
      </div>
      <p class="section-note">
        Alles bleibt in diesem Browser – kein Konto, kein Server. In der Sicherung stecken Listen, Material, Lernkarten, Mindmaps, Fortschritt, Fehlerliste, Prüfungen, Notenschlüssel, Ghosts und Lernreisen. Damit ziehst du auch auf ein anderes Gerät um. Importieren ergänzt nur und löscht nichts.
      </p>

      <h2 class="section-title">Über</h2>
      <div class="group">
        <div class="row">
          <span class="row-main row-title">Version</span>
          <span class="row-value tabular">{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.0'}</span>
        </div>
        <a class="row" href="ocr/LIZENZEN.txt" target="_blank" rel="noopener">
          <span class="row-main">
            <span class="row-title">Lizenzen</span>
            <span class="row-sub wrap">PaddleOCR, ONNX Runtime, Tesseract.js, three.js, meshoptimizer, Preact, Inter, Gabarito, CSTR VCTK Corpus (Stimme), Natural Earth (Weltkarte)</span>
          </span>
        </a>
      </div>
      <p class="section-note">Die Texterkennung stammt aus dem Projekt Handschrift und läuft vollständig auf dem Gerät.</p>
    </Screen>
  );
}

/** Zu diesen Abschnitten springt die Leiste oben: Überschrift und kurzer Name */
const PARTS: readonly (readonly [title: string, short: string])[] = [
  ['Fragen', 'Fragen'],
  ['Spiel', 'Spiel'],
  ['Serie und Noten', 'Noten'],
  ['Ton', 'Ton'],
  ['Hörmodus', 'Hörmodus'],
  ['Grafik', 'Grafik'],
  ['Bewegung und Effekte', 'Bewegung'],
  ['Texterkennung', 'Texterkennung'],
  ['Daten', 'Daten'],
  ['Über', 'Über'],
];

/** Direkt zu einem Abschnitt, statt die ganze Seite abzusuchen */
function Jump() {
  const jump = (e: Event, title: string) => {
    const at = [...((e.currentTarget as HTMLElement).closest('.screen')?.querySelectorAll<HTMLElement>('h2.section-title') ?? [])].find((h) => h.textContent === title);
    if (!at) return;
    at.scrollIntoView({ block: 'start', behavior: isCalm() ? 'auto' : 'smooth' });
    at.tabIndex = -1;
    at.focus({ preventScroll: true });
  };
  return (
    <nav class="filters" aria-label="Zum Abschnitt">
      {PARTS.map(([title, short]) => (
        <button key={title} class="filter" onClick={(e) => jump(e, title)}>
          {short}
        </button>
      ))}
    </nav>
  );
}

/** Antwortserie und Notenschlüssel: gilt für Runner, Quiz und Prüfungen gemeinsam */
function LearnSettings({ settings }: { settings: Values }) {
  const key = gradeKey.use((k) => k);
  const [open, setOpen] = useState(false);
  return (
    <>
      <h2 class="section-title">Serie und Noten</h2>
      <div class="group">
        <div class="row row-stack">
          <span class="row-title">Serien feiern</span>
          <Segmented<Values['streak']> label="Serien feiern" value={settings.streak} onChange={(v) => updateSettings({ streak: v })} options={[...STREAK_SHOWS]} />
        </div>
        <label class="row" for="set-streak-sound">
          <span class="row-main">
            <span class="row-title">Töne zur Serie</span>
            <span class="row-sub wrap">Im Quiz und bei Meilensteinen im Lauf</span>
          </span>
          <Switch id="set-streak-sound" label="Töne zur Serie" checked={settings.sound && settings.streakSound} disabled={!settings.sound} onChange={(v) => updateSettings({ streakSound: v })} />
        </label>
        <button class="row" onClick={() => setOpen(true)}>
          <span class="row-main">
            <span class="row-title">Notenschlüssel</span>
            <span class="row-sub wrap">
              {key.name}, 1 ab {percentText(key.from[0])} %, 4 ab {percentText(key.from[3])} %
            </span>
          </span>
          <IconChevron />
        </button>
      </div>
      <p class="section-note">
        Meilensteine sind {MILESTONES.slice(0, -1).join(', ')} und {MILESTONES[MILESTONES.length - 1]} richtige Antworten in Folge. Im Quiz bringt eine Serie bis zu {BONUS[BONUS.length - 1].percent} % mehr Punkte, ob gefeiert oder nicht. Eine falsche Antwort beendet sie, sonst nichts.
      </p>
      <KeySheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function storageText(s: string) {
  if (s === 'indexeddb') return 'In diesem Browser (IndexedDB)';
  if (s === 'localstorage') return 'In diesem Browser (lokaler Speicher)';
  if (s === 'memory') return 'Nur bis zum Schließen – der Browser erlaubt kein Speichern (privater Modus?)';
  return 'Wird geöffnet …';
}

/** Kamera, Zeitlupe, Effekte. Steht „Bewegung reduzieren“ am Gerät oder hier, ruhen Kamera und Zeitlupe ohnehin. */
function MotionSettings({ settings }: { settings: Values }) {
  const calm = useCalm();
  return (
    <>
      <h2 class="section-title">Bewegung und Effekte</h2>
      <div class="group">
        <div class="row row-stack">
          <span class="row-title">Bewegung</span>
          <Segmented<MotionChoice>
            label="Bewegung"
            value={settings.motion}
            onChange={(v) => updateSettings({ motion: v })}
            options={[
              { value: 'auto', label: 'Wie am Gerät' },
              { value: 'less', label: 'Reduziert' },
            ]}
          />
        </div>
        <label class="row" for="set-camera">
          <span class="row-main">
            <span class="row-title">Kamera geht mit</span>
            <span class="row-sub wrap">Bei Sprung, Rutschen, Spurwechsel und Turbo</span>
          </span>
          <Switch id="set-camera" label="Kamera geht mit" checked={settings.camera && !calm} disabled={calm} onChange={(v) => updateSettings({ camera: v })} />
        </label>
        <label class="row" for="set-dodge">
          <span class="row-main">
            <span class="row-title">Zeitlupe beim Ausweichen</span>
            <span class="row-sub wrap">Kurz, wenn es richtig knapp war – mit Bonus</span>
          </span>
          <Switch id="set-dodge" label="Zeitlupe beim Ausweichen" checked={settings.dodge && !calm} disabled={calm} onChange={(v) => updateSettings({ dodge: v })} />
        </label>
        <label class="row" for="set-rewind">
          <span class="row-main">
            <span class="row-title">Zurückspulen nach Fehlern</span>
            <span class="row-sub wrap">Zeigt kurz noch einmal die Tore mit der Lösung</span>
          </span>
          <Switch id="set-rewind" label="Zurückspulen nach Fehlern" checked={settings.rewind && !calm} disabled={calm} onChange={(v) => updateSettings({ rewind: v })} />
        </label>
        <div class="row row-stack">
          <span class="row-title">Splitter, Funken und Staub</span>
          <Segmented<Values['effects']>
            label="Splitter, Funken und Staub"
            value={settings.effects}
            onChange={(v) => updateSettings({ effects: v })}
            options={[
              { value: 'full', label: 'Alle' },
              { value: 'less', label: 'Weniger' },
            ]}
          />
        </div>
      </div>
      <p class="section-note">{calm ? 'Bewegung ist reduziert: Die Kamera bleibt ruhig, und es gibt keine Zeitlupe.' : 'Zeitlupe und Kamera gelten ab der nächsten Runde.'}</p>
    </>
  );
}

/** Was beim Update oder nach einem Schaden aufgehoben wurde – nur zu sehen, wenn es so etwas gibt */
function OldData() {
  const [before, setBefore] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([backupBeforeUpdate(), damagedData()]).then(
      ([b, d]) => {
        if (!alive) return;
        setBefore(b);
        setBroken(d === '{}' ? null : d);
      },
      (err) => console.warn('Aufgehobene Stände nicht lesbar', err),
    );
    // Wer hier war, hat den Hinweis auf der Startseite gesehen
    return () => {
      alive = false;
      dismissDamage();
    };
  }, []);
  return (
    <>
      {before && (
        <button class="row" onClick={() => save(before, 'vocab-runner-vor-dem-update')}>
          <span class="row-icon" style="background: var(--text-3)">
            <IconClock />
          </span>
          <span class="row-main">
            <span class="row-title">Stand vor dem Update</span>
            <span class="row-sub wrap">Automatisch aufgehoben, lässt sich wieder importieren</span>
          </span>
        </button>
      )}
      {broken && (
        <button class="row" onClick={() => save(broken, 'vocab-runner-unlesbare-daten')}>
          <span class="row-icon" style="background: var(--red)">
            <IconInfo />
          </span>
          <span class="row-main">
            <span class="row-title">Unlesbare Daten</span>
            <span class="row-sub wrap">Beiseitegelegt statt gelöscht. Hier als Datei speichern</span>
          </span>
        </button>
      )}
    </>
  );
}

async function download() {
  await flush();
  save(exportBackup(), 'vocab-runner-sicherung');
}

const save = (text: string, name: string) => saveFile(new Blob([text], { type: 'application/json' }), `${name}-${new Date().toISOString().slice(0, 10)}.json`);

async function upload(e: Event) {
  const input = e.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const r = importBackup(await file.text());
    toast(r.lists ? `${r.lists} ${r.lists === 1 ? 'Liste' : 'Listen'} übernommen` : 'Alles war schon aktuell');
  } catch (err) {
    toast((err as Error).message || 'Die Sicherung konnte nicht gelesen werden.');
  }
}

function OcrSection() {
  const supported = localOcrSupported();
  const [state, setState] = useState<'checking' | 'cached' | 'missing' | 'loading' | 'error'>('checking');
  const [pct, setPct] = useState(0);
  useEffect(() => {
    if (!supported) return;
    let alive = true;
    void localOcrCached().then((c) => alive && setState(c ? 'cached' : 'missing'));
    return () => void (alive = false);
  }, []);
  const load = async () => {
    setState('loading');
    setPct(0);
    try {
      await preloadLocalOcr({
        onProgress: (p: { loaded?: number; total?: number }) => {
          if (p.total) setPct(Math.round(((p.loaded ?? 0) / p.total) * 100));
        },
      });
      setState('cached');
    } catch {
      setState('error');
    }
  };
  return (
    <>
      <h2 class="section-title">Texterkennung</h2>
      <div class="group">
        <div class="row">
          <span class="row-main">
            <span class="row-title">Erkennungs&shy;modelle</span>
            <span class="row-sub wrap">
              {!supported
                ? 'Dieser Browser nutzt den einfacheren Ersatzweg (Tesseract).'
                : state === 'cached'
                  ? 'Bereit – funktioniert auch offline'
                  : state === 'loading'
                    ? `Wird geladen … ${pct} %`
                    : state === 'error'
                      ? 'Laden fehlgeschlagen – bitte Verbindung prüfen'
                      : `Wird beim ersten Foto geladen (einmalig ca. ${LOCAL_OCR_MB} MB)`}
            </span>
          </span>
          {supported && (state === 'missing' || state === 'error') && (
            <button class="btn btn-secondary btn-sm" onClick={load}>
              Jetzt laden
            </button>
          )}
        </div>
      </div>
      {state === 'loading' && (
        <div class="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={`width:${pct}%`} />
        </div>
      )}
    </>
  );
}
