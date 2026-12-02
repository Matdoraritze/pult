"use client";

import type { MLCEngineInterface, ChatCompletionMessageParam } from "@mlc-ai/web-llm";
import { parse as parsePartial } from "partial-json";
import { getMeta, requestPersistence, setMeta, storageEstimate } from "../local/store";
import { MODELS, detectDevice, modelId, recommendedModel, type ModelKey } from "./models";

export interface LoadProgress {
  progress: number; // 0..1
  text: string;
  fromCache: boolean;
}

/** Test hook: lets automated tests replace the GPU model with a scripted one. */
type TestLLM = (messages: { role: string; content: string }[], schema: object) => Promise<string>;
declare global {
  interface Window {
    __PULT_TEST_LLM__?: TestLLM;
  }
}

let engine: MLCEngineInterface | null = null;
let loadedId: string | null = null;
let loading: Promise<MLCEngineInterface> | null = null;
let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

export class LocalAiError extends Error {
  constructor(
    message: string,
    public code: "unsupported" | "load_failed" | "generation_failed" | "aborted",
  ) {
    super(message);
  }
}

export async function chosenModelKey(): Promise<ModelKey> {
  const saved = await getMeta<ModelKey>("model").catch(() => undefined);
  if (saved) return saved;
  return recommendedModel(await detectDevice());
}

export async function setModelKey(k: ModelKey) {
  await setMeta("model", k);
}

export function testMode() {
  return typeof window !== "undefined" && typeof window.__PULT_TEST_LLM__ === "function";
}

export async function isLocalAiAvailable(): Promise<{ ok: boolean; reason?: string }> {
  if (testMode()) return { ok: true };
  const d = await detectDevice();
  return d.webgpu ? { ok: true } : { ok: false, reason: d.reason };
}

export async function isModelDownloaded(key?: ModelKey): Promise<boolean> {
  if (testMode()) return true;
  const d = await detectDevice();
  if (!d.webgpu) return false;
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return hasModelInCache(modelId(key ?? (await chosenModelKey()), d)).catch(() => false);
}

export async function deleteDownloadedModel(key: ModelKey) {
  const d = await detectDevice();
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(modelId(key, d));
  if (loadedId === modelId(key, d)) {
    await engine?.unload().catch(() => {});
    engine = null;
    loadedId = null;
  }
}

/** Load (download on first use) the local model. */
export async function loadModel(onProgress?: (p: LoadProgress) => void): Promise<void> {
  if (testMode()) {
    onProgress?.({ progress: 1, text: "Testmodell bereit", fromCache: true });
    return;
  }
  const d = await detectDevice();
  if (!d.webgpu) throw new LocalAiError(d.reason ?? "WebGPU wird nicht unterstützt.", "unsupported");
  const key = await chosenModelKey();
  const id = modelId(key, d);
  if (engine && loadedId === id) {
    onProgress?.({ progress: 1, text: "Modell bereit", fromCache: true });
    return;
  }
  if (loading) {
    await loading;
    if (loadedId === id) return;
  }
  const webllm = await import("@mlc-ai/web-llm");
  const fromCache = await webllm.hasModelInCache(id).catch(() => false);
  const label = MODELS.find((m) => m.key === key)?.label ?? key;
  if (!fromCache) {
    // Ask the browser not to evict the model, and fail early with a clear message when space is short.
    await requestPersistence().catch(() => false);
    const est = await storageEstimate().catch(() => null);
    const needGB = (MODELS.find((m) => m.key === key)?.downloadGB ?? 2) * 1.1;
    if (est && est.quota > 0 && (est.quota - est.usage) / 1024 ** 3 < needGB)
      throw new LocalAiError(
        `Im Browser ist nicht genug Speicherplatz für das Modell „${label}“ (ca. ${needGB.toFixed(1).replace(".", ",")} GB nötig). Gib Speicherplatz auf dem Gerät frei, verlasse den privaten Modus oder wähle in den Einstellungen ein kleineres Modell.`,
        "load_failed",
      );
  }
  const cb = (r: { progress: number; text: string }) => onProgress?.({ progress: r.progress, text: r.text, fromCache });
  loading = (async () => {
    try {
      if (engine) {
        engine.setInitProgressCallback(cb);
        await engine.reload(id, { context_window_size: 4096 });
        return engine;
      }
      // Prefer a Web Worker so the page stays responsive. Fall back to the main thread only if the
      // worker itself cannot start – not for download or GPU errors, which would just repeat.
      let w: Worker | null = null;
      try {
        w = worker ?? new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      } catch (e) {
        console.warn("[local-ai] cannot start worker, using main thread", e);
      }
      if (w) {
        worker = w;
        const workerBroken = new Promise<"broken">((res) => w!.addEventListener("error", () => res("broken"), { once: true }));
        const r = await Promise.race([webllm.CreateWebWorkerMLCEngine(w, id, { initProgressCallback: cb }, { context_window_size: 4096 }), workerBroken]);
        if (r !== "broken") return r;
        console.warn("[local-ai] worker failed to load, using main thread");
        w.terminate();
        worker = null;
      }
      return await webllm.CreateMLCEngine(id, { initProgressCallback: cb }, { context_window_size: 4096 });
    } catch (e) {
      console.error("[local-ai] load", e);
      const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
      if (/Quota|Cache|storage|NoSpace/i.test(msg))
        throw new LocalAiError(
          `Das Modell „${label}“ konnte nicht im Browser gespeichert werden – vermutlich ist zu wenig Speicherplatz frei oder der private Modus aktiv. Gib Speicher frei oder wähle ein kleineres Modell.`,
          "load_failed",
        );
      if (/memory|device was lost|OutOfMemory|allocation/i.test(msg))
        throw new LocalAiError("Für dieses Modell reicht der Grafikspeicher nicht. Wähle in den Einstellungen das Modell „Schnell“.", "load_failed");
      throw new LocalAiError("Das KI-Modell konnte nicht geladen werden. Prüfe deine Internetverbindung und versuche es erneut.", "load_failed");
    }
  })();
  try {
    engine = await loading;
    loadedId = id;
  } finally {
    loading = null;
  }
}

export interface JsonCall {
  system: string;
  user: string;
  schema: object;
  maxTokens?: number;
  temperature?: number;
  onPartial?: (partial: unknown) => void;
  signal?: AbortSignal;
}

function cleanJson(text: string) {
  const s = text.trim().replace(/^```(?:json)?\s*/, "").replace(/```$/, "");
  const i = s.search(/[[{]/);
  return i > 0 ? s.slice(i) : s;
}

/** One structured JSON generation. Calls are queued (one GPU, one request at a time). */
export function generateJson<T>(c: JsonCall): Promise<T> {
  const run = async (): Promise<T> => {
    if (c.signal?.aborted) throw new LocalAiError("Abgebrochen", "aborted");
    if (testMode()) {
      const text = await window.__PULT_TEST_LLM__!([{ role: "system", content: c.system }, { role: "user", content: c.user }], c.schema);
      const out = JSON.parse(cleanJson(text)) as T;
      c.onPartial?.(out);
      return out;
    }
    if (!engine) await loadModel();
    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: c.system },
      { role: "user", content: c.user },
    ];
    let text = "";
    try {
      const stream = await engine!.chat.completions.create({
        messages,
        stream: true,
        max_tokens: c.maxTokens ?? 900,
        temperature: c.temperature ?? 0.5,
        top_p: 0.9,
        frequency_penalty: 0.2,
        response_format: { type: "json_object", schema: JSON.stringify(c.schema) },
        extra_body: { enable_thinking: false },
      });
      let last = 0;
      for await (const chunk of stream) {
        if (c.signal?.aborted) {
          engine!.interruptGenerate();
          throw new LocalAiError("Abgebrochen", "aborted");
        }
        text += chunk.choices[0]?.delta?.content ?? "";
        if (c.onPartial && Date.now() - last > 150) {
          last = Date.now();
          try {
            c.onPartial(parsePartial(cleanJson(text)));
          } catch {
            /* incomplete */
          }
        }
      }
    } catch (e) {
      if (e instanceof LocalAiError) throw e;
      console.error("[local-ai]", e);
      throw new LocalAiError("Die lokale KI ist bei der Erstellung abgebrochen.", "generation_failed");
    }
    try {
      return JSON.parse(cleanJson(text)) as T;
    } catch {
      try {
        return parsePartial(cleanJson(text)) as T;
      } catch {
        throw new LocalAiError("Die lokale KI hat ein ungültiges Ergebnis geliefert.", "generation_failed");
      }
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
