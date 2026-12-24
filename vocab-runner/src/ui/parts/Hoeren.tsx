// Hörmodus: Schalter (Lernen und Einstellungen), Hörprobe und Stimmen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { lang } from '../../vocab/languages';
import { canSpeakLang, speaker, voicesFor } from '../../vocab/speech';
import { getState, updateSettings, useStore } from '../../vocab/store';
import type { LangCode } from '../../vocab/types';
import { obstacle, readAloud, silence } from '../../vocab/vorlesen';
import { IconSound } from '../icons';
import { Switch } from '../kit';

/** Auswahl „eingebaute Stimme“ in der Stimmenliste */
const BUILTIN = 'eingebaut';

/** Neu zeichnen, sobald die Stimmenliste da ist. */
function useVoices() {
  const [, redraw] = useState(0);
  useEffect(() => speaker.onChange(() => redraw((n) => n + 1)), []);
}

type Sample = 'idle' | 'wait' | 'on' | 'done' | 'silent';

/** Hörprobe mit einem Wort aus der Liste. Muss aus einer Berührung heraus starten. */
function useSample(code: LangCode) {
  const [state, setState] = useState<Sample>('idle');
  const word = useStore((s) => (s.lists.find((l) => l.id === s.profile.activeListId && l.sourceLang === code) ?? s.lists.find((l) => l.sourceLang === code))?.entries[0]?.term) ?? 'Hello';
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
      silence();
    },
    [],
  );
  const play = () => {
    const s = getState().profile.settings;
    const to = (x: Sample) => () => mounted.current && setState(x);
    setState('wait');
    readAloud(word, code, s, { onStart: to('on'), onEnd: to('done'), onFail: to('silent') });
  };
  return { state, word, play, reset: () => setState('idle') };
}

/** Schalter samt Hörprobe für die gewählte Liste. */
export function ListenSwitch({ code }: { code: LangCode }) {
  useVoices();
  const settings = useStore((s) => s.profile.settings);
  const { listen, sound, volume } = settings;
  const sample = useSample(code);
  const block = listen ? obstacle(code, settings) : null;
  const quiet = !sound || volume <= 0;
  const name = lang(code).name;

  const toggle = (on: boolean) => {
    updateSettings({ listen: on });
    if (!on) {
      silence();
      sample.reset();
    } else if (!quiet && !obstacle(code, settings)) {
      window.__engine?.sfx.setSpeech(true);
      sample.play(); // gleich hören, wie es klingt
    }
  };

  /** Ton einschalten und noch in derselben Berührung die Hörprobe spielen */
  const loud = () => {
    const v = volume || 0.8;
    updateSettings({ sound: true, volume: v });
    window.__engine?.sfx.set({ sound: true, volume: v, music: settings.music });
    if (!block) sample.play();
  };

  const sub: Record<Sample, string> = {
    idle: 'Hör dir ein Wort an, bevor es losgeht',
    wait: 'Stimme wird geladen …',
    on: `„${sample.word}“`,
    done: 'Nichts gehört? Stell die Lautstärke am Gerät höher.',
    silent: 'Gerade kam kein Ton. Tippe noch einmal.',
  };
  return (
    <>
      <div class="group section-gap-sm">
        <label class="row" for="set-listen">
          <span class="row-main">
            <span class="row-title">Hörmodus</span>
            <span class="row-sub">Das Wort wird vorgelesen, du wählst die Bedeutung</span>
          </span>
          <Switch id="set-listen" label="Hörmodus" checked={listen} onChange={toggle} />
        </label>
        {listen && !block && !quiet && (
          <button type="button" class="row hear-sample" onClick={sample.play}>
            <span class={`hear-icon${sample.state === 'on' ? ' on' : ''}`} aria-hidden="true">
              <IconSound />
            </span>
            <span class="row-main">
              <span class="row-title">Hörprobe</span>
              <span class="row-sub" role="status">
                {sub[sample.state]}
              </span>
            </span>
          </button>
        )}
      </div>
      {listen && quiet && (
        <div class="group section-gap-sm">
          <button type="button" class="row" onClick={loud}>
            <span class="row-main">
              <span class="row-title">Ton einschalten</span>
              <span class="row-sub">Der Ton ist aus, so bleibt auch das Wort stumm</span>
            </span>
          </button>
        </div>
      )}
      {block && (
        <p class="section-note" role="status">
          {block === 'language'
            ? `${name} kann kein Gerät vorlesen. Diese Liste wird wie gewohnt angezeigt.`
            : block === 'browser'
              ? 'Dieser Browser hat keine Sprachausgabe. Bis auf Englisch steht das Wort deshalb auf der Karte.'
              : `Auf diesem Gerät ist keine Stimme für ${name} installiert. Du kannst sie in den Systemeinstellungen unter Sprachausgabe laden. Bis dahin steht das Wort auf der Karte.`}
        </p>
      )}
    </>
  );
}

function VoiceRow({ code }: { code: LangCode }) {
  const { builtin, onlineVoices, voices } = useStore((s) => s.profile.settings);
  const sample = useSample(code);
  const list = voicesFor(speaker.voices(), code, { online: onlineVoices, uri: voices[code] });
  const english = code === 'en';
  const device = list.some((v) => v.voiceURI === voices[code]) ? voices[code]! : (list[0]?.voiceURI ?? '');
  const chosen = english && (builtin || !list.length) ? BUILTIN : device;
  const choose = (uri: string) => updateSettings(uri === BUILTIN ? { builtin: true } : { ...(english ? { builtin: false } : {}), voices: { ...voices, [code]: uri } });
  return (
    <div class="row voice-row">
      <label class="row-main" for={`voice-${code}`}>
        <span class="row-title">{lang(code).name}</span>
        {!list.length && !english && <span class="row-sub">Keine Stimme gefunden</span>}
        {sample.state === 'silent' && <span class="row-sub">Nichts zu hören – wähle eine andere Stimme</span>}
      </label>
      {(english || list.length > 0) && (
        <select id={`voice-${code}`} class="voice-select" value={chosen} onChange={(e) => choose((e.currentTarget as HTMLSelectElement).value)}>
          {english && <option value={BUILTIN}>Eingebaute Stimme</option>}
          {list.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name}
              {v.localService ? '' : ' (online)'}
            </option>
          ))}
        </select>
      )}
      <button class="btn btn-secondary voice-test" disabled={!english && !list.length} onClick={sample.play} aria-label={`${lang(code).name}: probehören`}>
        Probe
      </button>
    </div>
  );
}

/** Einstellungen: Stimme je Sprache wählen und probehören. */
export function ListenSettings() {
  useVoices();
  const lists = useStore((s) => s.lists);
  const { listen, onlineVoices } = useStore((s) => s.profile.settings);
  const activeId = useStore((s) => s.profile.activeListId);
  const active = lists.find((l) => l.id === activeId) ?? lists[0];
  const codes = [...new Set([active?.sourceLang ?? 'en', ...lists.map((l) => l.sourceLang)])].filter(canSpeakLang);
  return (
    <>
      <h2 class="section-title">Hörmodus</h2>
      <ListenSwitch code={active?.sourceLang ?? 'en'} />
      {listen && codes.length > 0 && (
        <div class="group section-gap-sm">
          {codes.map((code) => (
            <VoiceRow key={code} code={code} />
          ))}
        </div>
      )}
      {listen && (
        <>
          <div class="group section-gap-sm">
            <label class="row" for="set-online-voices">
              <span class="row-main">
                <span class="row-title">Online-Stimmen erlauben</span>
                <span class="row-sub">Der Anbieter der Stimme erhält dann das vorzulesende Wort</span>
              </span>
              <Switch id="set-online-voices" label="Online-Stimmen erlauben" checked={onlineVoices} onChange={(v) => updateSettings({ onlineVoices: v })} />
            </label>
          </div>
          <p class="section-note">
            Die eingebaute Stimme kennt mehr als 5700 englische Wörter und Wendungen, den Rest spricht dein Gerät. Vorgelesen wird immer das Fremdwort. Im Hörmodus kann der Ton
            auch bei stummgeschaltetem Gerät zu hören sein. Am Computer wiederholt die Taste R.
          </p>
        </>
      )}
    </>
  );
}
