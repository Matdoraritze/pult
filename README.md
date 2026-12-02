# Pult – Präsentationen in Minuten statt Stunden

Pult erstellt aus einem Thema eine vollständige, gestaltete Präsentation mit Gliederung, Texten,
Bildern und Design. Danach geht es in den Editor zum Feinschliff, und am Ende steht der Export als
**PowerPoint (bearbeitbar)** oder **PDF**.

**Pult läuft komplett im Browser.** Es gibt keinen Server, keine Datenbank, keine API-Schlüssel und
keine laufenden Kosten. Die Website ist eine statische Seite (z. B. auf GitHub Pages).

## So funktioniert es

| Bereich | Umsetzung |
|---|---|
| KI | Lokales Sprachmodell (Qwen 3.5, 2B/4B/9B) über [WebLLM](https://github.com/mlc-ai/web-llm) auf der Grafikkarte (WebGPU), in einem Web Worker. Das Modell wird einmalig von Hugging Face geladen und im Browser zwischengespeichert. |
| Recherche | Wikipedia-API direkt aus dem Browser. Die Fakten kommen aus dem Artikel, das Modell formuliert sie nur um. |
| Bilder | Freie Bilder von Wikimedia Commons (mit Urheber und Lizenz), eigene Uploads oder lokal erzeugte abstrakte Grafiken. |
| Ohne WebGPU | **Basis-Modus**: Die Folien werden regelbasiert aus dem Wikipedia-Artikel erstellt. |
| Speicher | IndexedDB im Browser. Sicherung als JSON-Datei (Export und Import in den Einstellungen). |
| Konten & Sync | Optional: eigener Pult-Server (`server/`) auf einmal gekaufter Hardware, z. B. einem Raspberry Pi. |
| Folien-Engine | `src/lib/slides/`: ein Layout-Algorithmus (1920×1080) für Web, PPTX und PDF, mit präziser Textvermessung. |
| Export | `pptxgenjs` (PPTX mit Textfeldern, Tabellen, echten Diagrammen und Notizen) sowie `html-to-image` + `jsPDF` (PDF). |

### Erstellung (`src/lib/local-ai/generate.ts`)

Kleine Modelle sind bei langen, freien Aufgaben unzuverlässig. Deshalb gibt der Code den Rahmen vor:

1. **Struktur im Code:** Titel, Agenda, Kapiteltrenner, Zusammenfassung und Abschluss legt der Code
   passend zur Folienzahl fest.
2. **Gliederung:** Das Modell liefert genau so viele Inhaltsfolien wie geplant (JSON-Schema mit fester Länge).
3. **Folien:** Jede Folie wird einzeln geschrieben, mit eigenem kompaktem Schema je Layout und dem
   passenden Wikipedia-Abschnitt als Quelle.
4. **Nachbearbeitung:** Zeichenlimits je Layout, automatisches Kürzen bei Überlauf, abwechslungsreiche
   Layouts, Bilder.

Die Fortschrittsanzeige zeigt echte Schritte: Modell-Download in Prozent, Recherchequelle und jede
fertige Folie live.

## Funktionen

- **Optionale Einstellungen:** Folienzahl, Dauer, Zielgruppe, Stil, Design/Farbe, Bilder
- **16 Layouts:** Titel, Agenda, Kapitel, Kernpunkte, Karten, Text+Bild, Vollbild, Zahlen, Diagramm,
  Zeitachse, Prozess, Vergleich, Tabelle, Zitat, Zusammenfassung, Abschluss
- **12 Vorlagen** plus eigene Vorlagen (manuell oder aus einer Beschreibung)
- **Editor:**
  - Text direkt auf der Folie bearbeiten
  - Layouts, Bilder und Farben ändern
  - Folien per Drag & Drop sortieren
  - KI-Aktionen pro Folie: verbessern, kürzen, ausführlicher, einfacher, formeller, visueller, eigener Auftrag, neue Folie
  - ganze Präsentation neu gestalten
  - Rückgängig/Wiederholen, Autospeichern, Sprechernotizen
  - Layout für Tablet und Smartphone
- **Präsentationsmodus** mit Tastatur, Wischgesten, Vollbild und Notizen

## Lokale Entwicklung

```bash
npm install
npm run dev            # http://localhost:3000
```

Statischer Build (Ausgabe in `out/`):

```bash
NEXT_PUBLIC_BASE_PATH=/pult NEXT_PUBLIC_SITE_URL=https://<user>.github.io/pult npm run build
```

`NEXT_PUBLIC_BASE_PATH` ist der Unterpfad auf GitHub Pages (`/<repo>`). Bei einer eigenen Domain
lässt du ihn leer.

Angaben für Impressum und Datenschutz beim Build (siehe `.env.example`):
`LEGAL_NAME`, `LEGAL_STREET`, `LEGAL_CITY`, `LEGAL_COUNTRY`, `LEGAL_EMAIL`.

### Tests

```bash
npx serve out -l 8080          # oder: python3 -m http.server (mit Unterordner pult/ → out/)
node server/pult-server.mjs    # optional, für den Sync-Test (ALLOWED_ORIGINS=http://localhost:8080)
node tests/e2e-static.cjs http://localhost:8080/pult http://localhost:8787
```

Der E2E-Test ersetzt Wikipedia, Wikimedia und das GPU-Modell durch Testdaten
(`window.__PULT_TEST_LLM__`). Er prüft:

- Erstellung im KI- und im Basis-Modus
- Bearbeiten und Speichern
- KI-Aktionen und Bildsuche
- PPTX- und PDF-Export
- Präsentationsmodus
- Vorlagen
- Sicherung und Wiederherstellung
- Sync zwischen zwei Geräten

## Deployment

Pult ist eine rein statische Seite. Bei jedem Push auf `main` baut und veröffentlicht
`.github/workflows/deploy.yml` sie automatisch auf GitHub Pages. Den Unterpfad leitet der Workflow
aus dem Repo-Namen ab. Einmalig einzustellen: **Settings → Pages → Source: GitHub Actions**.

Die Angaben fürs Impressum werden als Repository-Variablen hinterlegt
(Settings → Secrets and variables → Actions → Variables).

**Eigene Domain:**

1. Variable `CUSTOM_DOMAIN` setzen, z. B. `präsentation.com`. Umlaute sind erlaubt, der Workflow
   wandelt sie um.
2. Beim Domain-Anbieter vier A-Einträge auf die GitHub-Pages-Adressen setzen:
   `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`.
3. Für `www` einen CNAME-Eintrag auf `<user>.github.io` setzen.
4. In **Settings → Pages** die Domain eintragen und „Enforce HTTPS“ aktivieren.

Beim Sync-Server die neue Adresse in `ALLOWED_ORIGINS` aufnehmen.

## Eigener Sync-Server (optional)

Siehe [`server/README.md`](server/README.md). Der Server ist eine einzelne Datei ohne Abhängigkeiten
(Node.js ≥ 22.13, SQLite) und eignet sich für einen Raspberry Pi. Über einen kostenlosen Cloudflare
Tunnel ist er per HTTPS erreichbar.
