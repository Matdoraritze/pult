import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const metadata: Metadata = { title: "Impressum" };

const v = (key: string, fallback: string) => process.env[key] || fallback;

export default function Impressum() {
  return (
    <LegalPage title="Impressum">
      <p>Angaben gemäß § 5 DDG</p>
      <p>
        {v("LEGAL_NAME", "[Vor- und Nachname / Firma]")}
        <br />
        {v("LEGAL_STREET", "[Straße und Hausnummer]")}
        <br />
        {v("LEGAL_CITY", "[PLZ Ort]")}
        <br />
        {v("LEGAL_COUNTRY", "Deutschland")}
      </p>
      <h2>Kontakt</h2>
      <p>E-Mail: {v("LEGAL_EMAIL", "[E-Mail-Adresse]")}</p>
      <h2>Verantwortlich für den Inhalt</h2>
      <p>{v("LEGAL_NAME", "[Vor- und Nachname]")}, Anschrift wie oben.</p>
      <h2>Hinweis zu KI-generierten Inhalten</h2>
      <p>Präsentationen werden mit Unterstützung künstlicher Intelligenz erstellt. Nutzerinnen und Nutzer sind für die Prüfung und Verwendung der erzeugten Inhalte selbst verantwortlich.</p>
    </LegalPage>
  );
}
