/**
 * fetch with retries on 429/503 and on network errors (honours Retry-After, capped).
 * A rate-limited CORS preflight surfaces as a network error in the browser, so those are retried too.
 */
export async function fetchRetry(url: string, init: RequestInit = {}, tries = 4): Promise<Response> {
  let last: Response | null = null;
  let lastErr: unknown = null;
  for (let i = 0; i < tries; i++) {
    let wait = 800 * 2 ** i;
    try {
      const res = await fetch(url, init);
      if (res.status !== 429 && res.status !== 503) return res;
      last = res;
      const ra = Number(res.headers.get("retry-after"));
      if (Number.isFinite(ra) && ra > 0) wait = ra * 1000;
    } catch (e) {
      if (init.signal?.aborted) throw e;
      lastErr = e;
    }
    if (i === tries - 1 || init.signal?.aborted) break;
    await new Promise((r) => setTimeout(r, Math.min(8000, wait)));
  }
  if (last) return last;
  throw lastErr ?? new Error("Netzwerkfehler");
}
