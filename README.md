# Pult – Präsentationen in Minuten statt Stunden

Pult erstellt aus einem Thema eine vollständige, professionell gestaltete Präsentation:
Recherche, Gliederung, Texte, Bilder, Diagramme und Design – danach Feinschliff im Editor
und Export als **PowerPoint (bearbeitbar)** oder **PDF**.

## Funktionen

- **Erstellung in einem Durchgang** mit echter Fortschrittsanzeige (Analyse → Recherche mit Websuche →
  Gliederung → paralleles Schreiben → Design → Bilder → Qualitätsprüfung)
- **Optionale Einstellungen**: Folienanzahl, Dauer, Zielgruppe, Stil, Design, Bilder
- **16 Folienlayouts** (Titel, Agenda, Kapitel, Kernpunkte, Karten, Text+Bild, Vollbild, Zahlen,
  Diagramm, Zeitachse, Prozess, Vergleich, Tabelle, Zitat, Zusammenfassung, Abschluss)
- **12 Vorlagen** + eigene Vorlagen (manuell oder per KI aus einer Beschreibung), dauerhaft pro Konto
- **Editor**: Text direkt auf der Folie bearbeiten, Layouts/Bilder/Farben ändern, Folien hinzufügen,
  löschen, per Drag & Drop sortieren, KI-Aktionen pro Folie, Neugestaltung der ganzen Präsentation,
  Rückgängig/Wiederholen, Autospeichern, Sprechernotizen, Tablet- und Smartphone-Layout
- **Präsentationsmodus** mit Tastatur, Wischgesten, Vollbild und Notizen
- **Export**: native PPTX (Textfelder, Formen, Tabellen, echte Diagramme, Notizen) und PDF
- **Konten** mit sicherer Anmeldung (scrypt, serverseitige Sessions, Rate-Limits, CSRF-Schutz)

## Architektur

| Bereich | Technik |
|---|---|
| Web-App | Next.js 16 (App Router), React 19, Tailwind CSS 4 |
| Datenbank | Postgres (Neon) mit Drizzle ORM, Migrationen in `drizzle/` |
| KI | Claude API (`@anthropic-ai/sdk`), Structured Outputs, Streaming, Websuche, Refusal-Fallback |
| Bilder | Wikimedia Commons, Openverse, optional Pexels/Unsplash, optional fal.ai/OpenAI; Proxy `/api/img` |
| Folien-Engine | `src/lib/slides/` – ein Layout-Algorithmus für Web, PPTX und PDF (präzise Textvermessung) |
| Export | `pptxgenjs` (PPTX), `html-to-image` + `jsPDF` (PDF) im Browser |

Wichtige Verzeichnisse:

- `src/lib/slides/` – Datenmodell, Vorlagen, Textvermessung, Layout-Engine, Diagramme
- `src/lib/ai/` – Prompts, Schemas, Generierungs-Pipeline, Folien-KI, Offline-Generator
- `src/components/editor/` – Editor
- `src/app/api/` – API-Routen

## Lokale Entwicklung

```bash
cp .env.example .env.local   # DATABASE_URL setzen, AI_PROVIDER=mock für Offline-Betrieb
npm install
npm run db:migrate
npm run dev
```

`scripts/fake-anthropic.mjs` simuliert die Claude-API (SSE), um den echten KI-Codepfad ohne API-Key zu testen:
`ANTHROPIC_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=dummy AI_PROVIDER=claude npm start`.

## Deployment (Vercel)

1. Projekt importieren, Postgres über *Storage → Neon* verbinden (setzt `DATABASE_URL`).
2. `ANTHROPIC_API_KEY` und `NEXT_PUBLIC_SITE_URL` als Umgebungsvariablen setzen.
3. Deploy – der Build führt die Datenbank-Migrationen automatisch aus (`npm run build`).

Die Generierung nutzt Funktionen mit bis zu 300 s Laufzeit (Fluid Compute).

## Kosten (Richtwerte)

Mit `claude-opus-5-5` kostet eine Präsentation mit ca. 12 Folien inkl. Recherche grob 0,40–0,90 USD an API-Gebühren.
Mit `AI_MODEL=claude-sonnet-5-5` etwa die Hälfte. Einzelne Folien-KI-Aktionen kosten wenige Cent.
