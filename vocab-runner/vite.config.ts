import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Service Worker für den Offline-Betrieb: erzeugt sw.js mit der Liste aller gebauten Dateien.
 * Die Modelle der Texterkennung (ocr/…) sind nicht dabei – sie haben einen eigenen, geprüften Speicher.
 */
function serviceWorker(): Plugin {
  return {
    name: 'vocab-runner-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const shell = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg', ...files];
      const version = `${pkg.version}-${Date.now().toString(36)}`;
      const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        .replace('__SW_VERSION__', version)
        .replace('__SW_FILES__', JSON.stringify(shell));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Relativer Basis-Pfad: Der Build funktioniert unter jeder (Unter-)Adresse, z. B. https://<domain>/vocab-runner/
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  worker: { format: 'es' },
  plugins: [serviceWorker()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    assetsInlineLimit: 4096,
  },
  server: { host: true, port: 5173 },
  preview: { port: 4173 },
});
