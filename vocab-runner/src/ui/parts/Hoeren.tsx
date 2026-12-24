// Hörmodus: Schalter (Lernen und Einstellungen), Stimmen und Probehören.
import { useEffect, useState } from 'preact/hooks';
import { lang } from '../../vocab/languages';
import { canSpeakLang, speaker, voicesFor } from '../../vocab/speech';
import { updateSettings, useStore } from '../../vocab/store';
import type { LangCode } from '../../vocab/types';
import { Switch } from '../kit';

/** Neu zeichnen, sobald die Stimmenliste da ist. */
function useVoices() {
  const [, redraw] = useState(0);
  useEffect(() => speaker.onChange(() => redraw((n) => n + 1)), []);
}

/** Warum (noch) nichts zu hören wäre – null: alles bereit. */
function hearingProblem(code: LangCode, online: boolean): string | null {
  if (!speaker.supported) return 'Dieser Browser hat keine Sprachausgabe.';
  if (!canSpeakLang(code)) return `${lang(code).name} kann kein Gerät vorlesen. Diese Liste wird wie gewohnt angezeigt.`;
  if (speaker.state(code, { online }) === 'none')
    return `Auf diesem Gerät ist keine Stimme für ${lang(code).name} installiert. Du kannst sie in den Systemeinstellungen unter Sprachausgabe laden. Bis dahin steht das Wort auf der Karte.`;
  return null;
}

/** Schalter samt Hinweis für die gewählte Liste. */
export function ListenSwitch({ code }: { code: LangCode }) {
  useVoices();
  const { listen, onlineVoices, sound } = useStore((s) => s.profile.settings);
  const problem = listen ? (hearingProblem(code, onlineVoices) ?? (sound ? null : 'Der Ton ist aus. Schalte ihn ein, um die Wörter zu hören.')) : null;
  return (
    <>
      <div class="group section-gap-sm">
        <label class="row" for="set-listen">
          <span class="row-main">
            <span class="row-title">Hörmodus</span>
            <span class="row-sub">Das Wort wird vorgelesen, du wählst die Bedeutung</span>
          </span>
          <Switch id="set-listen" label="Hörmodus" checked={listen} onChange={(v) => updateSettings({ listen: v })} />
        </label>
      </div>
      {problem && (
        <p class="section-note" role="status">
          {problem}
        </p>
      )}
    </>
  );
}

/** Einstellungen: Stimme je Sprache wählen und probehören. */
export function ListenSettings() {
  useVoices();
  const lists = useStore((s) => s.lists);
  const { listen, onlineVoices, voices, volume } = useStore((s) => s.profile.settings);
  const activeId = useStore((s) => s.profile.activeListId);
  const active = lists.find((l) => l.id === activeId) ?? lists[0];
  const codes = [...new Set([active?.sourceLang ?? 'en', ...lists.map((l) => l.sourceLang)])].filter(canSpeakLang);
  const [silent, setSilent] = useState<LangCode | null>(null);

  const sample = (code: LangCode) => {
    setSilent(null);
    const word = lists.find((l) => l.sourceLang === code)?.entries[0]?.term ?? 'Hello';
    speaker.speak(word, code, { online: onlineVoices, uri: voices[code], rate: 0.95, volume: volume || 1, onFail: () => setSilent(code) });
  };

  return (
    <>
      <h2 class="section-title">Hörmodus</h2>
      <ListenSwitch code={active?.sourceLang ?? 'en'} />
      {listen && speaker.supported && codes.length > 0 && (
        <div class="group section-gap-sm">
          {codes.map((code) => {
            const list = voicesFor(speaker.voices(), code, { online: onlineVoices, uri: voices[code] });
            const chosen = list.some((v) => v.voiceURI === voices[code]) ? voices[code]! : (list[0]?.voiceURI ?? '');
            return (
              <div class="row voice-row" key={code}>
                <label class="row-main" for={`voice-${code}`}>
                  <span class="row-title">{lang(code).name}</span>
                  {!list.length && <span class="row-sub">Keine Stimme gefunden</span>}
                  {silent === code && <span class="row-sub">Nichts zu hören – wähle eine andere Stimme</span>}
                </label>
                {list.length > 0 && (
                  <select id={`voice-${code}`} class="voice-select" value={chosen} onChange={(e) => updateSettings({ voices: { ...voices, [code]: (e.currentTarget as HTMLSelectElement).value } })}>
                    {list.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name}
                        {v.localService ? '' : ' (online)'}
                      </option>
                    ))}
                  </select>
                )}
                <button class="btn btn-secondary voice-test" disabled={!list.length} onClick={() => sample(code)} aria-label={`${lang(code).name}: probehören`}>
                  Probe
                </button>
              </div>
            );
          })}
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
          <p class="section-note">Vorgelesen wird immer das Fremdwort. Am Computer wiederholt die Taste R.</p>
        </>
      )}
    </>
  );
}
