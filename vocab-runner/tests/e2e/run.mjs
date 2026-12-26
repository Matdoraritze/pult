// Ende-zu-Ende-Test im echten Browser (Chromium über Playwright).
//
//   npm run build && npm run test:e2e          (einmalig vorher: npx playwright install chromium)
//   npm run test:e2e -- --teil=welt            nur ein Teil (oder mehrere: --teil=welt,desktop)
//   npm run test:e2e -- --parallel=1           nacheinander statt gleichzeitig, --headed zeigt den Browser
//
// Liefert dist/ unter einem Unterpfad aus – wie GitHub Pages (/<repo>/vocab-runner/) – und spielt die App durch. Jeder
// Teil hat einen eigenen Browser mit leerem Speicher und läuft unabhängig von den anderen:
//   steuerung  Startseite, Spurwechsel/Springen/Rutschen per Tastatur und Wischen, Fragen, Tore, Pause
//   belohnung  Power-ups, Schild, Serien, Zeitlupe bei zehn richtigen, Kollision, Auswertung, Erfolge, Bestenliste
//   modi       alle Fächer und Spielmodi über die Oberfläche bis zur Auswertung, Überlegungsphase, Duell am selben Gerät und
//              über einen Link
//   lernen     Foto und PDF hochladen, echte Texterkennung, Fragen prüfen und ändern, Lauf damit, alles auch ohne Netz
//   hochladen  Weg von der Datei zum Speichern: Kodierungen, ungeeignete, doppelte und große Dateien, Vorschau
//   wege       Rückwege, Fachwahl, lange Aufstellungen, Ergebnisse, Sprungmarken in den Einstellungen
//   erkennung  schwierige Seiten: quer, schief, verschattet, zwei Spalten, gemischte und gedrehte PDF-Seiten, leere Seite
//   vokabeln   anlegen/ändern/löschen, Foto-Import mit echter Texterkennung, Einstellungen, Figuren freischalten und
//              wechseln, Start ohne Netz, neue Version, Wechsel auf https://
//   welt       Tunnel ohne einfarbige Bilder und Helligkeitssprünge, Lesbarkeit der Tore, gleichbleibender Speicher,
//              Verlust der 3D-Grafik
//   tunnel     dieselben Übergänge in der höchsten Grafikstufe
//   klang      Ton erst nach Berührung, Klänge aller Aktionen, Lautstärke, Ton und Musik an/aus
//   bild       Grafikstufen umschalten, alle Figuren, Welt ohne Hintergrund-Worker
//   groessen   vom kleinen Handy bis zum Computer, hoch und quer: Figur frei, nichts verdeckt oder abgeschnitten, beim
//              Überlegen alle drei Tafeln groß im Bild
//   desktop    Tastatur und dunkle Darstellung
//   hoeren     Hörmodus: eingebaute Stimme wirklich hörbar, Gerätestimme, Ausfall, ohne Netz, Einstellungen, kleine Handys
//   winter     Licht nach Tageszeit, Schnee nach Kalender und Wahl, Regen, trockene Tunnel und Halle
//   ghost      Ghost Runner, Hammer und Kisten, knappes Ausweichen mit Zeitlupe, Kamera, Schalter dafür
//   reise      Lernreise planen und über Tage fortsetzen, Lernuhr, Landung, Globus mit Fingern, Maus und Tastatur, ohne Netz
//   pruefung   Prüfungsmodus: einrichten, Aufgaben ändern, schreiben, neu laden, abgeben, Note, Notenschlüssel, Zeitlimit
//   muendlich  mündliche Prüfung schriftlich und gesprochen, Musterantwort, Einschätzung, Fortsetzen, ohne Spracherkennung
//   fehler     Quiz mit Serie und Bonus, Erklärungen, Fehlerliste mit Wiederholung an späteren Tagen
//   wuerfel    Eiswürfel-Timer im Menü und im Spiel, Neuladen, Signal; alte und beschädigte Spielstände
//   spielwelt  Laub, Lichter und Vögel antworten auf den Lauf, ohne ihn zu verändern; Prüfung bleibt geheim, Speicher gleich
//   karten     Lernkarten drehen, bewerten, schreiben, löschen; Mindmap aus Text, bearbeiten, sichern, daraus Karten und Fragen
//   uebergang  Start- und Ladewelt, Fehlerwege, Seitenwechsel, reduzierte Bewegung, Ersatz ohne Unschärfe, alle Größen
//   ausfall    fehlende Dateien, voller Speicher, zwei Tabs, zähes Netz: nichts hängt stumm, nichts geht verloren
// Bildschirmfotos landen in test-results/e2e/.
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { DIST, OUT, SUB, pageHelpers, results, serve } from './lib.mjs';

/** Die langen Teile zuerst, dann passen die kurzen am Ende dazwischen. */
const PARTS = ['belohnung', 'modi', 'lernen', 'erkennung', 'hochladen', 'wege', 'welt', 'vokabeln', 'tunnel', 'steuerung', 'groessen', 'klang', 'bild', 'desktop', 'hoeren', 'winter', 'ghost', 'reise', 'wuerfel', 'pruefung', 'muendlich', 'fehler', 'spielwelt', 'karten', 'uebergang', 'ausfall', 'stadt', 'tore', 'andenken'];

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

const month = option('monat');
const rain = option('wetter') === 'regen';

/** Einen Teil in diesem Prozess ausführen. */
async function runPart(name) {
  const { default: part } = await import(`./teile/${name}.mjs`);
  const server = await serve();
  const browser = await chromium.launch({
    headless: !process.argv.includes('--headed'),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await newContext(options);
    await context.addInitScript(pageHelpers);
    // --monat=0: alles im verschneiten Januar prüfen statt im Juni
    if (month !== undefined) await context.addInitScript((m) => (window.__month ??= m), Number(month));
    // --wetter=regen: überall Regen, egal was eingestellt ist
    if (rain)
      await context.addInitScript(() => {
        let engine;
        Object.defineProperty(window, '__engine', {
          configurable: true,
          get: () => engine,
          set: (e) => {
            engine = e;
            if (!e) return;
            const set = e.stage.setWeather.bind(e.stage);
            e.stage.setWeather = () => set('rain', false);
            e.applySeason();
          },
        });
      });
    return context;
  };
  try {
    await part({ browser, server, BASE: `http://127.0.0.1:${server.address().port}${SUB}` });
  } catch (err) {
    results.push({ name: `${name}: abgebrochen`, ok: false });
    console.log(`  ✗ abgebrochen\n      ${String(err.message || err).split('\n')[0]}`);
  }
  await browser.close();
  server.close();
}

/** Mehrere Teile als eigene Prozesse, höchstens limit gleichzeitig. */
async function runAll(names, limit) {
  const queue = [...names];
  const total = { ok: 0, all: 0 };
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const child = fork(fileURLToPath(import.meta.url), [`--teil=${name}`, '--kind', ...process.argv.slice(2).filter((a) => a === '--headed' || a.startsWith('--monat=') || a.startsWith('--wetter='))], { silent: true });
      for (const stream of [child.stdout, child.stderr]) createInterface({ input: stream }).on('line', (l) => l.trim() && console.log(`${name.padEnd(9)} ${l}`));
      let report = { ok: 0, all: 1 }; // abgestürzt, wenn nichts anderes kommt
      child.on('message', (m) => (report = m));
      await new Promise((done) => child.on('close', done));
      total.ok += report.ok;
      total.all += report.all;
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, names.length) }, worker));
  return total;
}

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ fehlt – bitte zuerst „npm run build“ ausführen.');
  process.exit(1);
}
const names = option('teil')?.split(',') ?? PARTS;
const unknown = names.filter((n) => !PARTS.includes(n));
if (unknown.length) {
  console.error(`Unbekannter Teil: ${unknown.join(', ')} – möglich sind ${PARTS.join(', ')}`);
  process.exit(1);
}

if (process.argv.includes('--kind')) {
  await runPart(names[0]);
  // erst beenden, wenn das Ergebnis angekommen ist
  await new Promise((sent) => process.send({ ok: results.filter((r) => r.ok).length, all: results.length }, sent));
  process.exit(0);
}

const t0 = Date.now();
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// Ein Teil lastet etwa einen Kern aus. Ein Kern bleibt frei, sonst läuft die Spielzeit langsamer als die Uhr.
const limit = Number(option('parallel')) || Math.max(1, Math.min(3, availableParallelism() - 1));
const { ok, all } = await runAll(names, limit);
console.log(`\n${ok}/${all} bestanden in ${Math.round((Date.now() - t0) / 1000)} s · Bilder: ${OUT}`);
process.exit(ok === all ? 0 : 1);
