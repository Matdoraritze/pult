import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** Figur, die von Anfang an dabei ist (DEFAULT_CHARACTER) */
const FIRST_FIGURE = 'juna';

/**
 * Service Worker für den Offline-Betrieb: erzeugt sw.js mit der Liste aller gebauten Dateien.
 * Die übrigen Figuren stehen in einer eigenen Liste und werden erst gespeichert, wenn sie zu sehen waren.
 * Dasselbe gilt für die eingebaute Stimme des Hörmodus.
 * Die Modelle der Texterkennung (ocr/…) sind nicht dabei – sie haben einen eigenen, geprüften Speicher.
 */
function serviceWorker(): Plugin {
  let shell: string[] = [];
  return {
    name: 'vocab-runner-sw',
    apply: 'build',
    generateBundle: {
      // Erst ganz am Schluss: Vite nimmt leere Hüllen von Stildateien noch aus dem Bündel. Stünde eine davon in der Liste,
      // schlüge die Einrichtung des Service Workers fehl, und die App liefe nicht ohne Netz.
      order: 'post',
      handler(_opts, bundle) {
        const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
        const figure = (f: string) => {
          const b = bundle[f];
          return b.type === 'asset' ? b.originalFileNames.map((n) => /figuren\/([a-z]+)\./.exec(n)?.[1]).find(Boolean) : undefined;
        };
        const later = files.filter((f) => (figure(f) ?? FIRST_FIGURE) !== FIRST_FIGURE);
        if (!later.length) this.error('Service Worker: Figuren nicht erkannt');
        // PDF.js (über 1 MB) kommt erst auf das Gerät, wenn jemand eine PDF-Datei öffnet
        const pdf = files.filter((f) => /\/pdf[.-]/.test(f) && f.endsWith('.js'));
        if (!pdf.length) this.error('Service Worker: PDF.js nicht erkannt');
        later.push(...pdf);
        // Ebenso die eingebaute Stimme: Verzeichnis und Pakete kommen mit dem Hörmodus
        const voice = files.filter((f) => {
          const b = bundle[f];
          return b.type === 'asset' ? b.originalFileNames.some((n) => n.includes('stimme/')) : b.facadeModuleId?.includes('stimme/dateien');
        });
        if (voice.length < 2) this.error('Service Worker: Stimme nicht erkannt');
        later.push(...voice);
        shell = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg', ...files.filter((f) => !later.includes(f))];
        const version = `${pkg.version}-${Date.now().toString(36)}`;
        const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
          .replace('__SW_VERSION__', version)
          .replace('__SW_FILES__', JSON.stringify(shell))
          .replace('__SW_LATER__', JSON.stringify(later));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
    // Zur Sicherheit am fertigen Ergebnis: Jede Datei der Liste muss es geben
    writeBundle(opts) {
      const missing = shell.filter((f) => f !== './' && !existsSync(join(opts.dir!, f)));
      if (missing.length) this.error(`Service Worker: Diese Dateien fehlen im Build: ${missing.join(', ')}`);
    },
  };
}

/** Die 3D-Bühne kommt als eigene Datei. Der Browser soll sie sofort holen, nicht erst, wenn die Oberfläche geladen ist. */
function preloadStage(): Plugin {
  return {
    name: 'vocab-runner-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const engine = Object.values(ctx.bundle ?? {}).find((b) => b.type === 'chunk' && b.isDynamicEntry && b.name === 'engine');
        if (!engine) throw new Error('3D-Bühne im Bündel nicht gefunden');
        return [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `./${engine.fileName}` }, injectTo: 'head' }];
      },
    },
  };
}

// Relativer Basis-Pfad: Der Build funktioniert unter jeder (Unter-)Adresse, z. B. https://<domain>/vocab-runner/
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  worker: { format: 'es' },
  plugins: [serviceWorker(), preloadStage()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 1000, // die 3D-Bühne samt three.js, eigene Datei
    assetsInlineLimit: 4096,
  },
  server: { host: true, port: 5173 },
  preview: { port: 4173 },
});
