// Legt die Dateien der Texterkennung nach public/ocr/ – von dort liefert die eigene Seite sie aus
// (Entwicklung: Vite-Server, Betrieb: GitHub Pages). Nichts davon liegt im Git-Repository.
//
//   node scripts/prepare-ocr-assets.mjs           alles bereitstellen (fehlende Modelle werden geladen)
//   node scripts/prepare-ocr-assets.mjs --quick   nur kopieren/prüfen; Downloads nur, wenn etwas fehlt
//   node scripts/prepare-ocr-assets.mjs --strict  Abbruch, wenn eine Datei nicht bereitgestellt werden kann
//
// PaddleOCR (Erkennung auf dem Gerät, aus dem Handschrift-Repository übernommen): ONNX Runtime Web 1.31.1 und die
// offiziellen PP-OCRv6-small-Modelle, jede Datei mit fester Größe und SHA-256 geprüft. Quellen: die in
// src/ocr/handschrift/local-ocr.js hinterlegten Adressen (jsDelivr, Hugging Face), für die Laufzeit zusätzlich das
// npm-Paket onnxruntime-web. Fehlt eine Datei, lädt die App sie zur Laufzeit von dort (gleiche Prüfsummen).
//
// Tesseract (Ersatzweg): Worker, WASM-Kern und Sprachpakete aus den npm-Paketen (node_modules).
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { LOCAL_OCR } from '../src/ocr/handschrift/local-ocr.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'ocr');
const NM = join(ROOT, 'node_modules');
const args = new Set(process.argv.slice(2));
const quick = args.has('--quick');
const strict = args.has('--strict');
const UA = 'vocab-runner-assets/1.0 (build script)';
const sha = (b) => createHash('sha256').update(b).digest('hex');
let problems = 0;

function ensureDir(p) {
  mkdirSync(p, { recursive: true });
}

function validFile(path, spec) {
  if (!existsSync(path)) return false;
  const b = readFileSync(path);
  return b.length === spec.bytes && sha(b) === spec.sha256;
}

async function download(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Datei aus einem npm-Tarball (tgz) lesen, ohne das ganze Paket zu installieren. */
function fromTarball(tgz, wanted) {
  const tar = gunzipSync(tgz);
  for (let off = 0; off + 512 <= tar.length; ) {
    const name = tar.toString('utf8', off, off + 100).replace(/\0.*$/s, '');
    if (!name) break;
    const prefix = tar.toString('utf8', off + 345, off + 500).replace(/\0.*$/s, '');
    const size = parseInt(tar.toString('utf8', off + 124, off + 136).replace(/\0.*$/s, '').trim() || '0', 8);
    const full = prefix ? `${prefix}/${name}` : name;
    const body = off + 512;
    if (full === wanted) return tar.subarray(body, body + size);
    off = body + Math.ceil(size / 512) * 512;
  }
  return null;
}

let ortTarball = null;
async function ortFromNpm(file) {
  if (!ortTarball) ortTarball = await download(`https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-${LOCAL_OCR.ortVersion}.tgz`);
  return fromTarball(ortTarball, `package/dist/${file}`);
}

async function preparePaddle() {
  const dir = join(OUT, 'paddle');
  ensureDir(dir);
  for (const key of ['ort', 'wasm', 'det', 'rec']) {
    const spec = LOCAL_OCR[key];
    const local = spec.urls.find((u) => u.startsWith('ocr/paddle/'));
    const file = local.slice('ocr/paddle/'.length);
    const target = join(dir, file);
    if (validFile(target, spec)) {
      console.log(`✓ ${spec.name} (vorhanden)`);
      continue;
    }
    const sources = spec.urls.filter((u) => /^https:/.test(u)).map((u) => ({ label: new URL(u).host, get: () => download(u) }));
    if (key === 'ort' || key === 'wasm') sources.push({ label: 'registry.npmjs.org', get: () => ortFromNpm(file) });
    let ok = false;
    for (const src of sources) {
      try {
        process.stdout.write(`↓ ${spec.name} (${(spec.bytes / 1e6).toFixed(1)} MB) von ${src.label} … `);
        const b = await src.get();
        if (!b) throw new Error('nicht gefunden');
        if (b.length !== spec.bytes) throw new Error(`Größe ${b.length} statt ${spec.bytes}`);
        if (sha(b) !== spec.sha256) throw new Error('Prüfsumme stimmt nicht');
        writeFileSync(target, b);
        console.log('ok');
        ok = true;
        break;
      } catch (err) {
        console.log(`Fehler: ${err.message}`);
      }
    }
    if (!ok) {
      problems++;
      console.warn(`! ${spec.name} fehlt – die App lädt die Datei dann zur Laufzeit aus den öffentlichen Quellen.`);
    }
  }
}

function copyIfChanged(from, to) {
  if (existsSync(to) && statSync(to).size === statSync(from).size && sha(readFileSync(to)) === sha(readFileSync(from))) return;
  copyFileSync(from, to);
}

function prepareTesseract() {
  const dir = join(OUT, 'tesseract');
  ensureDir(join(dir, 'core'));
  ensureDir(join(dir, 'lang'));
  copyIfChanged(join(NM, 'tesseract.js', 'dist', 'worker.min.js'), join(dir, 'worker.min.js'));
  // OEM 1 (nur LSTM): der Worker wählt je nach Gerät eine dieser drei Fassungen
  for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
    copyIfChanged(join(NM, 'tesseract.js-core', f), join(dir, 'core', f));
  }
  for (const lang of ['eng', 'deu', 'fra', 'spa', 'ita', 'lat']) {
    copyIfChanged(join(NM, '@tesseract.js-data', lang, '4.0.0_best_int', `${lang}.traineddata.gz`), join(dir, 'lang', `${lang}.traineddata.gz`));
  }
  console.log('✓ Tesseract (Worker, Kern, 6 Sprachpakete)');
}

/** Lizenztexte aller mitgelieferten Bibliotheken: Texterkennung (dieser Ordner), Grafik, Oberfläche und Schrift. */
function writeLicenses() {
  const full = (title, ...path) => `\n${'='.repeat(100)}\n${title}\n\n${readFileSync(join(NM, ...path), 'utf8').trim()}\n`;
  const tessVersion = JSON.parse(readFileSync(join(NM, 'tesseract.js', 'package.json'), 'utf8')).version;
  const pdfVersion = JSON.parse(readFileSync(join(NM, 'pdfjs-dist', 'package.json'), 'utf8')).version;
  const coreVersion = JSON.parse(readFileSync(join(NM, 'tesseract.js-core', 'package.json'), 'utf8')).version;
  writeFileSync(
    join(OUT, 'LIZENZEN.txt'),
    `Vocab Runner – Lizenzen der verwendeten Bibliotheken

Texterkennung (Dateien in diesem Ordner)

paddle/ort.wasm.bundle.min.mjs, paddle/ort-wasm-simd-threaded.wasm
  ONNX Runtime Web ${LOCAL_OCR.ortVersion} – Copyright (c) Microsoft Corporation – MIT License
  https://github.com/microsoft/onnxruntime/blob/main/LICENSE

paddle/ppocrv6-small-det.onnx, paddle/ppocrv6-small-rec.onnx
  PP-OCRv6 small (PaddleOCR, PaddlePaddle Authors) – Apache License 2.0
  https://github.com/PaddlePaddle/PaddleOCR/blob/main/LICENSE
  Quelle: https://huggingface.co/PaddlePaddle (ONNX-Export, unverändert)

tesseract/worker.min.js – tesseract.js ${tessVersion} – Apache License 2.0
tesseract/core/* – tesseract.js-core ${coreVersion} (Tesseract OCR) – Apache License 2.0
tesseract/lang/* – tessdata (4.0.0_best_int) über @tesseract.js-data – Apache License 2.0
  https://github.com/naptha/tesseract.js  ·  https://github.com/tesseract-ocr/tesseract

PDF-Seiten lesen (assets/pdf-*.js): PDF.js ${pdfVersion} (pdfjs-dist) – Copyright (c) Mozilla Foundation – Apache License 2.0
  https://github.com/mozilla/pdf.js

Eingebaute englische Stimme (assets/*.bin): mit Piper und der Stimme en_GB-vctk-medium erzeugt. Sie beruht auf dem CSTR VCTK
Corpus 0.92 – Junichi Yamagishi, Christophe Veaux, Kirsten MacDonald (University of Edinburgh, CSTR) – Creative Commons
Attribution 4.0 (CC BY 4.0), verändert (neu erzeugte Sprache).
  https://doi.org/10.7488/ds/2645  ·  https://creativecommons.org/licenses/by/4.0/
Einzelne Wörter spricht die gemeinfreie Stimme en_GB-cori-high (Bryce Beattie, nach Aufnahmen von librivox.org).

Weltkarte der Lernreise (assets/Reise-*.js): Ländergrenzen und Seen aus Natural Earth, vereinfacht – gemeinfrei (Public Domain)
  https://www.naturalearthdata.com

Spiel und Oberfläche: three.js, meshoptimizer, Preact und die Schriften Inter und Bricolage Grotesque. Vollständige Texte:
${full('three.js', 'three', 'LICENSE')}${full('meshoptimizer', 'meshoptimizer', 'LICENSE.md')}${full('Preact', 'preact', 'LICENSE')}${full('Inter', '@fontsource-variable', 'inter', 'LICENSE')}${full('Bricolage Grotesque', '@fontsource-variable', 'bricolage-grotesque', 'LICENSE')}${full('PDF.js, PaddleOCR, Tesseract (Apache License 2.0)', 'pdfjs-dist', 'LICENSE')}`,
  );
}

ensureDir(OUT);
prepareTesseract();
const paddleDir = join(OUT, 'paddle');
const allPresent = ['ort', 'wasm', 'det', 'rec'].every((k) => {
  const spec = LOCAL_OCR[k];
  return existsSync(join(paddleDir, spec.urls.find((u) => u.startsWith('ocr/paddle/')).slice('ocr/paddle/'.length)));
});
if (quick && allPresent) console.log('✓ PaddleOCR (vorhanden, --quick)');
else await preparePaddle();
writeLicenses();
if (problems && strict) {
  console.error(`${problems} Datei(en) fehlen.`);
  process.exit(1);
}
