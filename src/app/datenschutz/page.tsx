import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const metadata: Metadata = { title: "Datenschutz" };

export default function Datenschutz() {
  const owner = process.env.LEGAL_NAME || "[Verantwortliche Stelle – siehe Impressum]";
  return (
    <LegalPage title="Datenschutzhinweise">
      <p>Diese Hinweise erklären, welche Daten Pult verarbeitet und warum. Verantwortlich ist: {owner}.</p>
      <h2>Konto und Präsentationen</h2>
      <p>
        Für dein Konto speichern wir Name, E-Mail-Adresse und ein mit scrypt gesichertes Passwort (nie im Klartext). Präsentationen, Vorlagen und hochgeladene Bilder werden in einer
        Datenbank gespeichert und sind nur für dich zugänglich. Rechtsgrundlage ist die Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO). Du kannst dein Konto mit allen Daten jederzeit in den
        Kontoeinstellungen löschen.
      </p>
      <h2>Cookies</h2>
      <p>Wir setzen ausschließlich ein technisch notwendiges Sitzungs-Cookie, damit du angemeldet bleibst. Es gibt kein Tracking und keine Werbe-Cookies.</p>
      <h2>KI-Verarbeitung</h2>
      <p>
        Zur Erstellung und Bearbeitung von Präsentationen werden dein Thema, deine Einstellungen und die Folieninhalte an den KI-Dienst Anthropic (Claude) übermittelt und dort verarbeitet.
        Bitte gib keine sensiblen personenbezogenen Daten in Themenbeschreibungen ein.
      </p>
      <h2>Bilder</h2>
      <p>
        Für die Bildsuche werden Suchbegriffe an Wikimedia Commons, Openverse und ggf. Stockfoto-Dienste übermittelt. Bilder werden über unseren Server geladen, sodass deine IP-Adresse nicht
        an diese Dienste weitergegeben wird. Bei KI-Bildern wird die Bildbeschreibung an den jeweiligen Bilddienst übermittelt.
      </p>
      <h2>Hosting und Schriften</h2>
      <p>Die Anwendung wird bei einem Hosting-Anbieter betrieben. Schriften werden lokal ausgeliefert; es werden keine Daten an Google Fonts übertragen.</p>
      <h2>Deine Rechte</h2>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Beschwerde bei einer Datenschutz-Aufsichtsbehörde.</p>
    </LegalPage>
  );
}
