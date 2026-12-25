// Einstieg: Speicher öffnen, Oberfläche zeigen. Die 3D-Bühne baut sich parallel auf.
import '@fontsource-variable/gabarito';
import '@fontsource-variable/inter';
import { render } from 'preact';
import './ui/design.css';
import './ui/design/tokens.css';
import './ui/start.css';
import './ui/teile.css';
import './ui/styles.css';
import './ui/plattform.css';
import './ui/extras.css';
import './ui/design/glas.css';
import './ui/design/karten.css';
import './ui/design/mindmap.css';
import './ui/design/trophaeen.css';
import './ui/design/bewegung.css';
import { preferHttps } from './https';
import { App } from './ui/App';
import { watchTaps } from './ui/design/passage';
import { bootDone } from './ui/parts/Ladebild';
import { initStore } from './vocab/store';

const root = document.getElementById('app')!;

function fatal(err: unknown) {
  console.error(err);
  bootDone();
  root.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  box.innerHTML = '<div><h2>Vocab Runner konnte nicht starten</h2><p>Deine Daten wurden nicht verändert.</p><p class="muted"></p><button class="btn btn-primary">Noch einmal versuchen</button></div>';
  box.querySelector('.muted')!.textContent = String((err as Error)?.message || err);
  box.querySelector('button')!.addEventListener('click', () => location.reload());
  root.appendChild(box);
}

// Schrift für die Tor-Beschriftungen (Canvas) vorab laden, damit sie nicht in der Ersatzschrift erscheinen
void document.fonts?.load('700 64px "Inter Variable"').catch(() => {});

watchTaps();
initStore().then(preferHttps).catch(fatal);
try {
  render(<App />, root);
} catch (err) {
  fatal(err);
}

// Offline-Fähigkeit: Service Worker nur im fertigen Build (nicht beim Entwickeln)
if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext) {
  addEventListener('load', () => {
    // Ausdrücklich nach einer neuen Fassung fragen: Von selbst tut der Browser das erst im Leerlauf, und neben der
    // laufenden 3D-Bühne kann das sehr lange dauern.
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => reg.active && reg.update())
      .catch(() => {});
  });
}
