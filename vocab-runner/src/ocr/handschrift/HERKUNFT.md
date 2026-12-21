# Herkunft der Texterkennung

Die Dateien in diesem Ordner stammen aus dem Repository
[`arthursideload-star/handschrift`](https://github.com/arthursideload-star/handschrift), Stand `ace8ffc`
(17.12.2026). Vocab Runner übernimmt die dort entwickelte und an echten Fotos gemessene Erkennung auf dem Gerät,
statt eine eigene zu bauen.

| Datei | Quelle | Änderung |
|---|---|---|
| `paddle-ocr.js` | `js/paddle-ocr.js` | keine – PP-OCRv6-Kern (DB-Detektor, CTC-Erkenner, Lesereihenfolge) |
| `ocr-dict.js` | `js/ocr-dict.js` | keine – Zeichenliste des Erkenners |
| `local-ocr-worker.js` | `js/local-ocr-worker.js` | keine – Web Worker, lädt Laufzeit + Modelle mit SHA-256-Prüfung, Cache Storage |
| `local-ocr.js` | `js/local-ocr.js` | eigene Dateien relativ unter `ocr/paddle/` statt `/models/` (Unterordner auf GitHub Pages) |
| `board-ocr.js` | `js/board-ocr.js` | ohne Tafel-Markup; Sprachen für den Ersatzweg Tesseract |
| `board-image.js` | `js/board-image.js` | keine – Blatt/Tafel finden, entzerren, Schatten ausgleichen |
| `ws-scan.js` | `js/ws-scan.js` | keine – Blattkanten, Schräglage, Linien und Rahmen |
| `sheet-prep.js` | `js/pdfimport.js` | nur die Foto-Hilfen `unwarp`, `straighten`, `scanOf`, `withoutLines` herausgelöst und exportiert |
| `ocr.js` | `js/ocr.js` | Tesseract.js v7 aus npm, Dateien selbst gehostet unter `ocr/tesseract/`, mehrere Sprachen |

Ablauf in Vocab Runner (`../scan.ts`): Foto laden → Blatt finden und entzerren (bzw. gerade drehen) → PaddleOCR
PP-OCRv6 small im Web Worker (1600 px, bei Speichermangel 1024 px) → ohne WebAssembly-SIMD oder wenn das Laden
scheitert: Tesseract (Linien vorher wegradiert) → Zeilen mit Positionen → Vokabelpaare (`../vocab-extract.ts`).

Lizenzen der Laufzeit und Modelle: ONNX Runtime Web (MIT, Microsoft), PP-OCRv6 small (Apache-2.0, PaddlePaddle),
Tesseract/tesseract.js und Sprachpakete (Apache-2.0). Hinweise werden beim Build nach `ocr/LIZENZEN.txt` geschrieben.
