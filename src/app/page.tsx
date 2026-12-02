import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { CreateBox } from "@/components/create/CreateBox";
import { HeroStrip, LayoutGrid, ThemeGrid } from "@/components/site/Showcase";
import { buttonClass } from "@/components/ui/Button";

export default async function Home() {
  const user = await getCurrentUser().catch(() => null);
  const authed = !!user;
  return (
    <>
      <SiteHeader authed={authed} />
      <main>
        <section className="mx-auto max-w-[820px] px-4 pb-12 pt-14 sm:px-6 sm:pt-20">
          <p className="mb-5 text-center text-[13px] font-medium text-ink-3">
            <span className="rounded-full border border-line px-3 py-1">Für Referate, Unterricht und Meetings</span>
          </p>
          <h1 className="text-balance text-center text-[38px] font-semibold leading-[1.04] tracking-[-0.035em] text-ink sm:text-[56px]">
            Welche Präsentation möchtest du erstellen?
          </h1>
          <p className="mx-auto mb-9 mt-5 max-w-[600px] text-balance text-center text-[16px] leading-[1.55] text-ink-3 sm:text-[17px]">
            Gib ein Thema ein. Pult plant die Gliederung, schreibt die Folien und wählt Bilder und Diagramme aus – fertig gestaltet in rund einer Minute.
          </p>
          <CreateBox authed={authed} autoFocus />
        </section>

        <section aria-label="Beispiel" className="pb-20">
          <HeroStrip />
          <p className="mt-3 text-center text-[13px] text-ink-4">Beispiel: „Klimawandel verstehen“ – Geografie, Klasse 10, Vorlage Kobalt</p>
        </section>

        <section id="so-gehts" className="border-t border-line bg-canvas/60">
          <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
            <h2 className="max-w-[640px] text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[40px]">Vom Thema zur fertigen Präsentation, in drei Schritten.</h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {[
                ["Thema eingeben", "Ein Satz genügt. Folienanzahl, Dauer, Zielgruppe, Stil und Design kannst du festlegen – oder Pult entscheiden lassen."],
                ["Pult arbeitet", "Recherche, Gliederung, Texte, Bilder, Diagramme und Design entstehen in einem Durchgang. Du siehst jeden Schritt, während er passiert."],
                ["Anpassen und exportieren", "Im Editor änderst du Texte, Bilder, Layouts und Farben direkt auf der Folie. Danach exportierst du als PowerPoint oder PDF."],
              ].map(([t, d], i) => (
                <li key={t} className="border-t border-ink pt-5">
                  <span className="font-mono text-[13px] text-accent">0{i + 1}</span>
                  <h3 className="mt-2 text-[19px] font-semibold tracking-[-0.015em]">{t}</h3>
                  <p className="mt-2 text-[15px] leading-[1.6] text-ink-3">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[340px_1fr] lg:gap-16">
            <div>
              <h2 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[36px]">Jede Folie mit dem passenden Layout.</h2>
              <p className="mt-4 text-[15px] leading-[1.65] text-ink-3">
                Zeitachsen für Geschichte, Diagramme für Daten, Vergleiche für Debatten. Pult wählt aus 16 Folientypen und passt Schriftgrößen automatisch an, damit nichts überläuft.
              </p>
              <ul className="mt-6 space-y-2.5 text-[14px] text-ink-2">
                {["Abwechslungsreiche Layouts statt Aufzählungswüste", "Echte Diagramme – in PowerPoint weiter bearbeitbar", "Sprechernotizen passend zur Vortragsdauer", "Bildquellen und Lizenzen werden mitgeführt"].map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
            <LayoutGrid />
          </div>
        </section>

        <section id="vorlagen" className="border-t border-line">
          <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-[560px]">
                <h2 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[36px]">Zwölf Vorlagen. Oder deine eigene.</h2>
                <p className="mt-4 text-[15px] leading-[1.65] text-ink-3">
                  Jede Vorlage ist ein vollständiges Designsystem aus Farben, Schriften und Formen. Beschreibe deine eigene in einem Satz, speichere sie und nutze sie für jede neue Präsentation.
                </p>
              </div>
              <Link href={authed ? "/app/templates" : "/register?next=/app/templates"} className={buttonClass("secondary", "md")}>
                Vorlagen ansehen
              </Link>
            </div>
            <div className="mt-12">
              <ThemeGrid />
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-ink text-white">
          <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-20 sm:px-6 md:grid-cols-2 md:items-center">
            <div>
              <h2 className="text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[36px]">Fertig für PowerPoint, Keynote und Google Slides.</h2>
              <p className="mt-4 max-w-[460px] text-[15px] leading-[1.65] text-white/65">
                Der PowerPoint-Export enthält echte Textfelder, Formen, Tabellen und Diagramme – keine Bilder von Folien. Du kannst alles weiter bearbeiten. Für den Druck oder zum Teilen gibt es PDF.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
              <Link href={authed ? "/app" : "/register"} className={buttonClass("secondary", "lg", "border-transparent")}>
                Jetzt kostenlos ausprobieren
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
