/** fetch with retries on 429/503 (honours Retry-After, capped). */
export async function fetchRetry(url: string, init: RequestInit = {}, tries = 3): Promise<Response> {
  let last: Response | null = null;
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, init);
    if (res.status !== 429 && res.status !== 503) return res;
    last = res;
    const ra = Number(res.headers.get("retry-after"));
    const wait = Math.min(8000, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 800 * 2 ** i);
    await new Promise((r) => setTimeout(r, wait));
    if (init.signal?.aborted) break;
  }
  return last!;
}
