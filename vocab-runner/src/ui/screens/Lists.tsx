// Übersicht aller Vokabellisten + neue Liste anlegen.
import { useState } from 'preact/hooks';
import { LANGUAGES, lang } from '../../vocab/languages';
import { createList, useStore } from '../../vocab/store';
import type { LangCode } from '../../vocab/types';
import { IconChevron, IconPlus } from '../icons';
import { LangTag, Screen, Sheet } from '../kit';
import { back, go } from '../router';
import { listSummary, listSummaryShort } from './Home';

export function Lists() {
  const lists = useStore((s) => s.lists);
  const activeId = useStore((s) => s.profile.activeListId);
  const [creating, setCreating] = useState(false);

  return (
    <Screen
      title="Vokabellisten"
      back={() => back({ name: 'learn', subject: 'vokabeln' })}
      backLabel="Lernen"
      right={
        <button class="nav-btn" onClick={() => setCreating(true)} aria-label="Neue Liste">
          <IconPlus />
        </button>
      }
    >
      <p class="subtitle">Deine Listen bleiben auf diesem Gerät gespeichert – ohne Konto.</p>
      {lists.length ? (
        <div class="group">
          {lists.map((l) => (
            <button key={l.id} class="row indent" onClick={() => go({ name: 'list', id: l.id })}>
              <LangTag code={lang(l.sourceLang).short} class="lang-tag-sm" />
              <span class="row-main">
                <span class="row-title">{l.name}</span>
                <span class="row-sub sum-long">{listSummary(l)}</span>
                <span class="row-sub sum-short">{listSummaryShort(l)}</span>
              </span>
              {l.id === activeId && <span class="badge">Aktiv</span>}
              <IconChevron />
            </button>
          ))}
        </div>
      ) : (
        <div class="empty">
          <h3>Noch keine Listen</h3>
          <p>Leg eine Liste an und füge Vokabeln per Foto, Bild oder Tastatur hinzu.</p>
        </div>
      )}
      <button class="btn btn-secondary btn-block section-gap" onClick={() => setCreating(true)}>
        <IconPlus />
        Neue Liste
      </button>
      <NewListSheet open={creating} onClose={() => setCreating(false)} />
    </Screen>
  );
}

export function LanguageSelect(props: { id: string; value: LangCode; onChange: (v: LangCode) => void }) {
  return (
    <select id={props.id} class="field select" value={props.value} onChange={(e) => props.onChange((e.currentTarget as HTMLSelectElement).value as LangCode)}>
      {LANGUAGES.map((l) => (
        <option key={l.code} value={l.code}>
          {l.name}
        </option>
      ))}
    </select>
  );
}

function NewListSheet(props: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [source, setSource] = useState<LangCode>('en');
  const [target, setTarget] = useState<LangCode>('de');
  const submit = (e: Event) => {
    e.preventDefault();
    const fallback = `${lang(source).name} – Vokabeln`;
    const l = createList(name.trim() || fallback, source, target);
    setName('');
    props.onClose();
    go({ name: 'list', id: l.id });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title="Neue Liste">
      <form onSubmit={submit}>
        <label class="label" for="nl-name">
          Name
        </label>
        <input
          id="nl-name"
          class="field"
          data-autofocus
          value={name}
          maxLength={60}
          placeholder={`z. B. ${lang(source).name} Unit 3`}
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
          autoComplete="off"
        />
        <div class="two-col">
          <div>
            <label class="label" for="nl-src">
              Fremdsprache
            </label>
            <LanguageSelect id="nl-src" value={source} onChange={setSource} />
          </div>
          <div>
            <label class="label" for="nl-tgt">
              Übersetzung
            </label>
            <LanguageSelect id="nl-tgt" value={target} onChange={setTarget} />
          </div>
        </div>
        <button class="btn btn-primary btn-block section-gap" type="submit">
          Liste anlegen
        </button>
      </form>
    </Sheet>
  );
}
