/** Immutable set of a dotted path like "items.2.title" on a slide. */
export function setByPath<T>(obj: T, path: string, value: unknown): T {
  const keys = path.split(".");
  const rec = (cur: unknown, i: number): unknown => {
    const k = keys[i];
    const isIdx = /^\d+$/.test(k);
    const base: Record<string, unknown> | unknown[] = Array.isArray(cur) ? [...cur] : { ...((cur as Record<string, unknown>) ?? {}) };
    const nextKeyIsIdx = i + 1 < keys.length && /^\d+$/.test(keys[i + 1]);
    if (i === keys.length - 1) {
      if (isIdx && Array.isArray(base)) base[Number(k)] = value;
      else (base as Record<string, unknown>)[k] = value;
      return base;
    }
    const child = isIdx && Array.isArray(base) ? base[Number(k)] : (base as Record<string, unknown>)[k];
    const nextChild = rec(child ?? (nextKeyIsIdx ? [] : {}), i + 1);
    if (isIdx && Array.isArray(base)) base[Number(k)] = nextChild;
    else (base as Record<string, unknown>)[k] = nextChild;
    return base;
  };
  return rec(obj, 0) as T;
}
