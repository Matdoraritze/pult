import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/lib/fonts";
import { ToastProvider } from "@/components/ui/Toast";
import { SyncAgent } from "@/components/app/SyncAgent";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Pult – Präsentationen in Minuten statt Stunden",
    template: "%s · Pult",
  },
  description:
    "Thema eingeben, Zielgruppe wählen, fertig: Pult erstellt vollständige, professionell gestaltete Präsentationen mit Struktur, Texten, Bildern und Diagrammen. Export als PowerPoint und PDF.",
  applicationName: "Pult",
  openGraph: {
    type: "website",
    locale: "de_DE",
    siteName: "Pult",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={`${fontVariables} h-full`}>
      <body className="min-h-full">
        <ToastProvider>
          {children}
          <SyncAgent />
        </ToastProvider>
      </body>
    </html>
  );
}
