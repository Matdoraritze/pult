import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const metadata: Metadata = { title: "Datenschutz" };

export default function Datenschutz() {
  const owner = process.env.LEGAL_NAME || "[Verantwortliche Stelle – siehe Impressum]";
  return (
    <LegalPage title="Datenschutzhinweise">
      <p>Pult ist so gebaut, dass möglichst wenige Daten dein Gerät verlassen. Verantwortlich für dieses Angebot ist: {owner}.</p>
      <h2>Keine Konten, keine Server-Speicherung</h2>
      <p>
        Pult läuft vollständig in deinem Browser. Präsentationen, Vorlagen und hochgeladene Bilder werden nur lokal in deinem Browser (IndexedDB) gespeichert. Wir betreiben keine
        Datenbank mit deinen Inhalten. Du kannst alle Daten jederzeit unter „Einstellungen“ sichern oder löschen.
      </p>
      <h2>KI auf deinem Gerät</h2>
      <p>
        Die Texte werden von einem KI-Modell erzeugt, das direkt auf deinem Gerät läuft. Deine Themen und Inhalte werden dafür nicht an einen KI-Anbieter übertragen. Beim ersten
        Einsatz wird das Modell einmalig von Hugging Face (huggingface.co) heruntergeladen; dabei wird deine IP-Adresse an Hugging Face übermittelt.
      </p>
      <h2>Recherche und Bilder</h2>
      <p>
        Für die Recherche ruft dein Browser Artikel von Wikipedia ab, für Bilder durchsucht er Wikimedia Commons. Dabei werden das Thema bzw. Suchbegriffe und deine IP-Adresse an die
        Wikimedia Foundation übermittelt (Datenschutzerklärung: foundation.wikimedia.org/wiki/Privacy_policy). Eingebundene Bilder werden direkt von upload.wikimedia.org geladen.
      </p>
      <h2>Hosting</h2>
      <p>
        Die Website wird über GitHub Pages (GitHub Inc.) ausgeliefert. Beim Aufruf verarbeitet GitHub technisch notwendige Daten wie deine IP-Adresse, um die Seite bereitzustellen.
        Schriften werden von dieser Website selbst geladen – es werden keine Daten an Google Fonts übertragen.
      </p>
      <h2>Cookies und Tracking</h2>
      <p>Pult setzt keine Cookies und verwendet kein Tracking und keine Analysewerkzeuge.</p>
      <h2>Optionale Synchronisation</h2>
      <p>
        Wenn du in den Einstellungen freiwillig einen eigenen Pult-Server einträgst, werden deine Präsentationen und Vorlagen sowie Name, E-Mail-Adresse und ein mit scrypt gesichertes
        Passwort auf diesem Server gespeichert. Verantwortlich dafür ist der Betreiber dieses Servers.
      </p>
      <h2>Deine Rechte</h2>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Beschwerde bei einer Datenschutz-Aufsichtsbehörde.</p>
    </LegalPage>
  );
}
