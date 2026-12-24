# Werkstatt der eingebauten Stimme

Diese Skripte haben die Aufnahmen in `src/vocab/stimme/en/` einmalig erzeugt. Das Spiel selbst braucht sie nicht und
erzeugt keine Sprache: Es spielt nur fertige MP3-Dateien ab.

1. `liste.py`: Wortliste aus Startliste, Schulwortschatz, Wendungen und den häufigsten englischen Wörtern
2. `zusatz.py` und `verben.py`: Zusammenziehungen und Verben mit „to“
3. `bau.py`: spricht jedes Wort mit [Piper](https://github.com/OHF-Voice/piper1-gpl), Stimme `en_GB-vctk-medium`, Sprecherin p228
   (ersatzweise p225), und hört es mit einer Spracherkennung (Whisper small.en) gegen. Was sie nicht als dieses Wort
   versteht, wird anders gesprochen und nach vier Versuchen zurückgestellt.
4. `nachlese.py` und `bau_nachlese.py`: Die zurückgestellten Wörter bekommen weitere Anläufe, auch mit der Stimme
   `en_GB-cori-high`. Was dann noch undeutlich klingt, bleibt weg. Solche Wörter spricht im Spiel das Gerät.
5. `paket.py`: MP3 (mono, 22,05 kHz, 32 kbit/s), je 32 Wörter eine Datei, dazu `verzeichnis.json`. Bei
   24 kbit/s fehlte alles über 6 kHz und damit die Schärfe von s, f und th.
6. `zweitpruefung.py`: hört die ersten 3600 Wörter noch einmal in anderer Umgebung ab und ersetzt schwache Aufnahmen, wenn
   eine neue zweimal verstanden wird. Danach noch einmal `paket.py`, die neuen Aufnahmen zuerst (Reihenfolge in
   `aufnahmen.json`).

Gebraucht werden Python mit `piper-tts`, `faster-whisper`, `kokoro-onnx` (nur für die Lautschrift), `wordfreq`, `lameenc`
und `scipy`, das Wörterbuch `wbritish`, die Stimme aus `rhasspy/piper-voices` und das Modell `faster-whisper-small.en` im
Ordner `wh2`.

## Herkunft

Die Stimme beruht auf dem **CSTR VCTK Corpus** (Version 0.92) von Junichi Yamagishi, Christophe Veaux und Kirsten MacDonald,
University of Edinburgh, Centre for Speech Technology Research: <https://doi.org/10.7488/ds/2645>, Lizenz
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die Aufnahmen hier sind daraus erzeugt, nicht dem Korpus entnommen.

Einzelne Wörter spricht die Stimme `en_GB-cori-high` von Bryce Beattie. Sie beruht auf gemeinfreien Aufnahmen von
<https://librivox.org> und ist laut ihrer Beschreibung selbst gemeinfrei.
