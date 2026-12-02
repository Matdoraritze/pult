export function errorMessage(e: unknown, fallback = "Das hat nicht geklappt.") {
  return e instanceof Error && e.message ? e.message : fallback;
}
