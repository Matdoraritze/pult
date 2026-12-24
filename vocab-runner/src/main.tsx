// Einstieg: Speicher öffnen, Oberfläche zeigen. Die 3D-Bühne baut sich parallel auf.
import '@fontsource-variable/inter';
import { render } from 'preact';
import './ui/styles.css';
import './ui/plattform.css';
import { preferHttps } from './https';
import { App } from './ui/App';
import { initStore } from './vocab/store';

const root = document.getElementById('app')!;

function fatal(err: unknown) {
  console.error(err);
  root.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  box.innerHTML = '<div><h2>Vocab Runner konnte nicht starten</h2><p class="muted"></p><button class="btn btn-primary">Neu laden</button></div>';
  box.querySelector('p')!.textContent = String((err as Error)?.message || err);
  box.querySelector('button')!.addEventListener('click', () => location.reload());
  root.appendChild(box);
}

// Schrift für die Tor-Beschriftungen (Canvas) vorab laden, damit sie nicht in der Ersatzschrift erscheinen
void document.fonts?.load('700 64px "Inter Variable"').catch(() => {});

root.textContent = '';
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
