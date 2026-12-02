"use client";

export type ModelKey = "klein" | "mittel" | "gross";

export interface ModelOption {
  key: ModelKey;
  label: string;
  description: string;
  f16: string;
  f32: string;
  downloadGB: number;
  vramGB: number;
}

// Qwen 3.5 – strong multilingual (German) quality at small sizes, Apache-2.0.
export const MODELS: ModelOption[] = [
  { key: "klein", label: "Schnell", description: "Für Smartphones, Tablets und ältere Laptops", f16: "Qwen3.5-2B-q4f16_1-MLC", f32: "Qwen3.5-2B-q4f32_1-MLC", downloadGB: 1.3, vramGB: 2.3 },
  { key: "mittel", label: "Ausgewogen", description: "Empfohlen für die meisten Laptops und PCs", f16: "Qwen3.5-4B-q4f16_1-MLC", f32: "Qwen3.5-4B-q4f32_1-MLC", downloadGB: 2.5, vramGB: 3.9 },
  { key: "gross", label: "Beste Qualität", description: "Für leistungsstarke Rechner mit viel Grafikspeicher", f16: "Qwen3.5-9B-q4f16_1-MLC", f32: "Qwen3.5-9B-q4f32_1-MLC", downloadGB: 5.2, vramGB: 6.5 },
];

export interface DeviceInfo {
  webgpu: boolean;
  f16: boolean;
  mobile: boolean;
  memoryGB: number | null;
  maxBufferMB: number | null;
  reason?: string;
}

let cached: Promise<DeviceInfo> | null = null;

export function detectDevice(): Promise<DeviceInfo> {
  if (cached) return cached;
  cached = (async () => {
    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> }; deviceMemory?: number; userAgentData?: { mobile?: boolean } };
    const mobile = nav.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const memoryGB = nav.deviceMemory ?? null;
    if (!nav.gpu) return { webgpu: false, f16: false, mobile, memoryGB, maxBufferMB: null, reason: "Dieser Browser unterstützt kein WebGPU." };
    try {
      const adapter = (await nav.gpu.requestAdapter()) as { features: Set<string>; limits: { maxBufferSize: number } } | null;
      if (!adapter) return { webgpu: false, f16: false, mobile, memoryGB, maxBufferMB: null, reason: "Keine geeignete Grafikeinheit gefunden." };
      return { webgpu: true, f16: adapter.features.has("shader-f16"), mobile, memoryGB, maxBufferMB: Math.round(adapter.limits.maxBufferSize / 1048576) };
    } catch {
      return { webgpu: false, f16: false, mobile, memoryGB, maxBufferMB: null, reason: "WebGPU konnte nicht gestartet werden." };
    }
  })();
  return cached;
}

export function recommendedModel(d: DeviceInfo): ModelKey {
  if (d.mobile || (d.memoryGB !== null && d.memoryGB <= 4) || (d.maxBufferMB !== null && d.maxBufferMB < 1024)) return "klein";
  return "mittel";
}

export function modelId(key: ModelKey, d: DeviceInfo): string {
  const m = MODELS.find((x) => x.key === key) ?? MODELS[1];
  return d.f16 ? m.f16 : m.f32;
}
