import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { parse as parsePartial } from "partial-json";

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";
type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export const EFFORT = {
  outline: (process.env.AI_EFFORT_OUTLINE || "medium") as Effort,
  write: (process.env.AI_EFFORT_WRITE || "medium") as Effort,
  small: (process.env.AI_EFFORT_SMALL || "low") as Effort,
};

export class AiError extends Error {
  constructor(
    message: string,
    public code: "not_configured" | "refusal" | "truncated" | "invalid_output" | "api" | "rate_limited" | "overloaded" = "api",
  ) {
    super(message);
  }
}

let _client: Anthropic | null = null;
export function client() {
  if (!process.env.ANTHROPIC_API_KEY) throw new AiError("Die KI ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt).", "not_configured");
  _client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 280_000 });
  return _client;
}

export function isAiConfigured() {
  return process.env.AI_PROVIDER === "mock" || !!process.env.ANTHROPIC_API_KEY;
}

function stripFences(t: string) {
  const s = t.trim();
  const m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (m) return m[1];
  const start = s.search(/[[{]/);
  return start > 0 ? s.slice(start) : s;
}

export function parseJsonLoose<T>(t: string): T {
  const s = stripFences(t);
  try {
    return JSON.parse(s) as T;
  } catch {
    return parsePartial(s) as T; // tolerate a truncated tail
  }
}

function mapApiError(e: unknown): never {
  if (e instanceof AiError) throw e;
  if (e instanceof Anthropic.RateLimitError) throw new AiError("Die KI ist gerade stark ausgelastet. Bitte versuche es in einer Minute erneut.", "rate_limited");
  if (e instanceof Anthropic.AuthenticationError) throw new AiError("Der KI-Zugang ist ungültig. Bitte API-Schlüssel prüfen.", "not_configured");
  if (e instanceof Anthropic.InternalServerError) throw new AiError("Die KI ist vorübergehend nicht erreichbar. Bitte versuche es erneut.", "overloaded");
  if (e instanceof Anthropic.APIError) throw new AiError(`KI-Fehler (${e.status ?? "?"}): ${e.message}`.slice(0, 300), "api");
  if (e instanceof Error && e.name === "AbortError") throw e;
  throw new AiError("Verbindung zur KI fehlgeschlagen.", "api");
}

export interface JsonCallOptions {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  effort?: Effort;
  maxTokens?: number;
  /** called with the partially parsed JSON while streaming */
  onPartial?: (partial: unknown) => void;
  /** called once the model starts writing visible output (thinking done) */
  onWriting?: () => void;
  signal?: AbortSignal;
}

/** Streams a structured JSON response. Falls back to prompt-only JSON if the schema is rejected. */
export async function streamJson<T>(o: JsonCallOptions): Promise<T> {
  const base: BetaMessageStreamParams = {
    model: AI_MODEL,
    max_tokens: o.maxTokens ?? 32000,
    system: [{ type: "text", text: o.system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: o.user }],
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: o.effort ?? "medium", format: { type: "json_schema", schema: o.schema } },
  };
  // Attempts in order: full features → without server-side fallback → prompt-only JSON.
  const noFallback: BetaMessageStreamParams = { ...base, betas: undefined, fallbacks: undefined };
  const promptOnly: BetaMessageStreamParams = {
    ...noFallback,
    system: [
      {
        type: "text",
        text: o.system + "\n\nRespond with a single JSON object only (no prose, no code fences) that matches this JSON schema:\n" + JSON.stringify(o.schema),
      },
    ],
    output_config: { effort: o.effort ?? "medium" },
  };
  const attempts = [base, noFallback, promptOnly];
  let lastError: unknown;
  let i = 0;
  while (i < attempts.length) {
    try {
      return await run<T>(attempts[i], o);
    } catch (e) {
      lastError = e;
      if (!(e instanceof Anthropic.BadRequestError)) break;
      if (/schema|output_config|format|complex|compil/i.test(e.message) && i < 2) {
        console.warn("[ai] structured output rejected, retrying with prompt-only JSON:", e.message);
        i = 2;
        continue;
      }
      if (/fallback|beta/i.test(e.message) && i === 0) {
        console.warn("[ai] server-side fallback rejected, retrying without:", e.message);
        i = 1;
        continue;
      }
      break;
    }
  }
  mapApiError(lastError);
}

async function run<T>(params: BetaMessageStreamParams, o: JsonCallOptions): Promise<T> {
  const stream = client().beta.messages.stream(params, { signal: o.signal });
  let text = "";
  let writing = false;
  let lastEmit = 0;
  for await (const ev of stream) {
    if (ev.type === "content_block_start" && ev.content_block.type === "text") {
      text = ""; // a fallback model may restart the answer
      if (!writing) {
        writing = true;
        o.onWriting?.();
      }
    } else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
      text += ev.delta.text;
      if (o.onPartial && Date.now() - lastEmit > 120) {
        lastEmit = Date.now();
        try {
          o.onPartial(parsePartial(stripFences(text)));
        } catch {
          // incomplete token – ignore
        }
      }
    }
  }
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new AiError("Die KI hat diese Anfrage abgelehnt. Bitte formuliere das Thema anders.", "refusal");
  // use the text produced by the model that finished the turn
  const blocks = msg.content;
  let lastFallback = -1;
  blocks.forEach((b, i) => {
    if ((b as { type: string }).type === "fallback") lastFallback = i;
  });
  const finalText = blocks
    .slice(lastFallback + 1)
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (msg.stop_reason === "max_tokens") {
    const partial = parseJsonLoose<T>(finalText || text);
    if (partial) return partial;
    throw new AiError("Die Antwort der KI war unvollständig.", "truncated");
  }
  try {
    const out = parseJsonLoose<T>(finalText || text);
    o.onPartial?.(out);
    return out;
  } catch {
    throw new AiError("Die KI hat ein ungültiges Format geliefert.", "invalid_output");
  }
}

/** Web research with the server-side web search tool. Returns plain-text notes. */
export async function research(
  topic: string,
  context: string,
  onSearch: (query: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const params: BetaMessageStreamParams = {
    model: AI_MODEL,
    max_tokens: 16000,
    system:
      "You are a meticulous research assistant preparing material for a presentation. Search the web for current, reliable facts (official statistics, scientific bodies, reputable encyclopedias and news). " +
      "Then write compact research notes in the language of the topic: 10–25 bullet points with concrete facts, figures (with year) and dates, each followed by its source name in parentheses. Note uncertainties. No introduction, no conclusion.",
    messages: [{ role: "user", content: `Topic: ${topic}\n${context}` }],
    tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 4 }],
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  };
  try {
    return await researchOnce(params, onSearch, signal);
  } catch (e) {
    if (e instanceof Anthropic.BadRequestError && /fallback|beta/i.test(e.message)) {
      try {
        return await researchOnce({ ...params, betas: undefined, fallbacks: undefined }, onSearch, signal);
      } catch (e2) {
        e = e2;
      }
    }
    if (e instanceof Error && e.name === "AbortError") throw e;
    console.warn("[ai] research skipped:", e instanceof Error ? e.message : e);
    return "";
  }
}

async function researchOnce(params: BetaMessageStreamParams, onSearch: (query: string) => void, signal?: AbortSignal): Promise<string> {
  {
    const stream = client().beta.messages.stream(params, { signal });
    const inputs = new Map<number, string>();
    for await (const ev of stream) {
      if (ev.type === "content_block_start" && ev.content_block.type === "server_tool_use") inputs.set(ev.index, "");
      else if (ev.type === "content_block_delta" && ev.delta.type === "input_json_delta" && inputs.has(ev.index)) {
        inputs.set(ev.index, inputs.get(ev.index)! + ev.delta.partial_json);
      } else if (ev.type === "content_block_stop" && inputs.has(ev.index)) {
        try {
          const q = JSON.parse(inputs.get(ev.index) || "{}").query;
          if (q) onSearch(String(q));
        } catch {
          /* ignore */
        }
      }
    }
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") return "";
    return msg.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("")
      .slice(0, 12000);
  }
}
