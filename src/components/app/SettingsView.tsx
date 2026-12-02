"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Cpu, Download, HardDrive, Trash2, Upload, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/client/errors";
import { exportBackup, importBackup, storageEstimate } from "@/lib/local/store";
import { MODELS, detectDevice, recommendedModel, type DeviceInfo, type ModelKey } from "@/lib/local-ai/models";
import { chosenModelKey, deleteDownloadedModel, isModelDownloaded, loadModel, setModelKey } from "@/lib/local-ai/engine";
import { SyncSettings } from "./SyncSettings";

function fmtBytes(b: number) {
  if (b > 1e9) return `${(b / 1e9).toFixed(1).replace(".", ",")} GB`;
  if (b > 1e6) return `${Math.round(b / 1e6)} MB`;
  return `${Math.round(b / 1e3)} KB`;
}

export function SettingsView() {
  const toast = useToast();
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [model, setModel] = useState<ModelKey | null>(null);
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    const d = await detectDevice();
    setDevice(d);
    setModel(await chosenModelKey());
    const entries = await Promise.all(MODELS.map(async (m) => [m.key, await isModelDownloaded(m.key)] as const));
    setDownloaded(Object.fromEntries(entries));
    setStorage(await storageEstimate());
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- device, model and storage info are only available in the browser
    refresh();
  }, []);

  const pick = async (k: ModelKey) => {
    await setModelKey(k);
    setModel(k);
  };

  const download = async () => {
    setProgress(0);
    try {
      await loadModel((p) => setProgress(p.progress));
      toast("Das KI-Modell ist bereit und funktioniert jetzt auch offline.", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setProgress(null);
      refresh();
    }
  };

  const remove = async (k: ModelKey) => {
    try {
      await deleteDownloadedModel(k);
      toast("Modell vom Gerät gelöscht", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
    refresh();
  };

  const backup = async () => {
    const blob = await exportBackup();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pult-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const restore = async (f: File) => {
    try {
      const r = await importBackup(f);
      toast(`${r.decks} Präsentationen und ${r.templates} Vorlagen übernommen`, "success");
      refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  const wipe = async () => {
    await new Promise<void>((res) => {
      const r = indexedDB.deleteDatabase("pult");
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
    window.location.href = window.location.pathname.replace(/settings\/?$/, "");
  };

  const rec = device ? recommendedModel(device) : null;
  return (
    <main className="mx-auto max-w-[720px] px-4 pb-24 pt-10 sm:px-6">
      <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Einstellungen</h1>
      <p className="mt-1 text-[14px] text-ink-3">Pult läuft vollständig in deinem Browser. Hier verwaltest du das KI-Modell und deine Daten.</p>

      <section className="mt-8 rounded-[12px] border border-line p-5">
        <div className="flex items-center gap-2">
          <Cpu size={17} className="text-ink-3" />
          <h2 className="text-[15px] font-semibold">Lokale KI</h2>
        </div>
        {device && !device.webgpu ? (
          <p className="mt-3 flex gap-2 rounded-[8px] bg-[#fff8eb] p-3 text-[13px] leading-[1.5] text-[#7a4a00]">
            <TriangleAlert size={15} className="mt-0.5 shrink-0" />
            {device.reason} Pult erstellt Präsentationen dann im Basis-Modus direkt aus Wikipedia. Für die KI: aktueller Chrome, Edge oder Safari (ab Version 26) auf einem Laptop oder PC.
          </p>
        ) : (
          <p className="mt-2 text-[13px] text-ink-3">
            Das Modell wird beim ersten Einsatz einmalig heruntergeladen und danach im Browser gespeichert. Es läuft auf deiner Grafikeinheit – deine Inhalte verlassen das Gerät nicht.
          </p>
        )}
        <div className="mt-4 grid gap-2.5">
          {MODELS.map((m) => (
            <label key={m.key} className={clsx("flex cursor-pointer items-start gap-3 rounded-[10px] border p-3.5 transition-colors", model === m.key ? "border-accent bg-accent-soft/50" : "border-line hover:border-line-2")}>
              <input type="radio" name="model" className="mt-1 accent-[var(--accent)]" checked={model === m.key} onChange={() => pick(m.key)} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-[14px] font-medium">
                  {m.label}
                  {rec === m.key ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-white">Empfohlen für dieses Gerät</span> : null}
                  {downloaded[m.key] ? (
                    <span className="inline-flex items-center gap-1 text-[12px] font-normal text-ok">
                      <Check size={13} /> heruntergeladen
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-[13px] text-ink-3">
                  {m.description} · ca. {m.downloadGB.toString().replace(".", ",")} GB Download · braucht ca. {m.vramGB.toString().replace(".", ",")} GB Grafikspeicher
                </span>
              </span>
              {downloaded[m.key] ? (
                <button type="button" onClick={(e) => (e.preventDefault(), remove(m.key))} className="rounded-[6px] p-1.5 text-ink-4 hover:bg-canvas hover:text-danger" aria-label={`${m.label} löschen`}>
                  <Trash2 size={15} />
                </button>
              ) : null}
            </label>
          ))}
        </div>
        {device?.webgpu && model && !downloaded[model] ? (
          <div className="mt-4">
            {progress !== null ? (
              <div>
                <div className="h-2 overflow-hidden rounded-full bg-line">
                  <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <p className="mt-1.5 text-[12px] text-ink-3 tnum">{Math.round(progress * 100)} % – du kannst währenddessen weiterarbeiten.</p>
              </div>
            ) : (
              <Button variant="secondary" onClick={download}>
                <Download size={15} /> Modell jetzt herunterladen
              </Button>
            )}
          </div>
        ) : null}
      </section>

      <section className="mt-5 rounded-[12px] border border-line p-5">
        <div className="flex items-center gap-2">
          <HardDrive size={17} className="text-ink-3" />
          <h2 className="text-[15px] font-semibold">Deine Daten</h2>
        </div>
        <p className="mt-2 text-[13px] leading-[1.55] text-ink-3">
          Präsentationen und Vorlagen werden in diesem Browser gespeichert{storage ? ` (belegt: ${fmtBytes(storage.usage)} inkl. KI-Modell)` : ""}. Mit einer Sicherungsdatei überträgst du sie auf ein anderes Gerät oder schützt sie vor dem Löschen der Browserdaten.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={backup}>
            <Download size={15} /> Sicherung herunterladen
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Sicherung einspielen
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) restore(f);
              e.target.value = "";
            }}
          />
        </div>
      </section>

      <SyncSettings />

      <section className="mt-5 rounded-[12px] border border-[#f3c7c3] p-5">
        <h2 className="text-[15px] font-semibold text-danger">Alle Daten löschen</h2>
        <p className="mt-1.5 text-[13px] text-ink-3">Löscht alle Präsentationen und Vorlagen aus diesem Browser.</p>
        <Button variant="secondary" className="mt-4 text-danger" onClick={() => setConfirmWipe(true)}>
          Alle Daten löschen …
        </Button>
      </section>

      <Dialog
        open={confirmWipe}
        onClose={() => setConfirmWipe(false)}
        title="Wirklich alle Daten löschen?"
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmWipe(false)}>
              Abbrechen
            </Button>
            <Button variant="danger" onClick={wipe}>
              Endgültig löschen
            </Button>
          </>
        }
      >
        <p className="px-5 py-4 text-[14px] text-ink-2">Alle Präsentationen und Vorlagen in diesem Browser werden gelöscht. Lade vorher eine Sicherung herunter, wenn du sie behalten möchtest.</p>
      </Dialog>
    </main>
  );
}
