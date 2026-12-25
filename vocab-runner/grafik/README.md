# Werkstatt für Grafik und Klang

Hier entstehen die Texturen, Figuren und Bilder des Spiels. **Zum Spielen, Bauen und Veröffentlichen braucht man nichts
davon:** Die Ergebnisse sind eingecheckt (`src/game/assets/`, `src/ui/parts/portraets/`).

Alles ist selbst erzeugt, ohne fremde Vorlagen, Modelle oder Aufnahmen. Gebäude, Gleise, Bahnen, Hindernisse, Münzen
und Power-ups entstehen erst im Browser (`src/game/view/world/`, `src/game/view/models/`), ebenso alle Klänge und die
Musik (`src/game/klang/`).

## Texturen und Himmel

Python mit numpy, scipy, numba und Pillow:

```bash
python grafik/texturen.py [name …]   # Oberflächen (Farbe und Höhe) → src/game/assets/tex/
python grafik/pflanzen.py            # Blattwerk → src/game/assets/blatt.c.webp (Farbe), blatt.a.webp (Deckung)
python grafik/wolken.py              # Wolkenband → src/game/assets/himmel.*.webp
```

`--blatt <datei.png>` zeigt bei `texturen.py` alle Oberflächen beleuchtet in einer Übersicht.

## Figuren

Jede Figur ist als Abstandsfeld beschrieben (`figur/figuren.py`, Bausteine in `formen.py`, `koerper.py` und
`kleidung.py`). `backen.py` macht daraus ein Netz mit rund 13.000 Dreiecken samt Gelenkgewichten und backt Farbe,
Falten, Nähte und Schatten in Texturen. Zusätzlich nötig: scikit-image, xatlas und Node.

```bash
python grafik/figur/backen.py juna ben --entwurf   # schnell, zum Ausprobieren
python grafik/figur/backen.py juna                 # endgültig → src/game/assets/figuren/
node grafik/portraets.mjs                          # Porträts für die Auswahl aus den fertigen Figuren
```

Die Bewegungen stehen in `src/game/view/figur/bewegung.ts`.

## Ansehen und Anhören

```bash
node grafik/schau.mjs bilder "platz|1200x700@1|was=stadt&kam=6,3,10&ziel=0,3,-20&stimmung=1"
node grafik/spiel.mjs bilder "lauf|390x844@2|m=420&pilot=correct&grafik=high"
node grafik/klang.mjs toene "lauf|dauer=40&antworten=correct&power=boost@8"
```

- `schau.mjs` zeigt einzelne Modelle und Weltabschnitte im echten Spiellicht.
- `spiel.mjs` nimmt Bilder oder Bildreihen aus dem echten Spiel an einer beliebigen Stelle der Strecke auf.
- `trophaeen.mjs` rechnet die Bilder der Trophäen und des Trophäenraums, `ladewelt.mjs` die Straßenzüge und Laufbilder der
  Startwelt (`public/start/`), beide aus den Modellen des Spiels.
- `klang.mjs` rechnet ganze Läufe in WAV-Dateien und misst Lautheit und Spitzen.
