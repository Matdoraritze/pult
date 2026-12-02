export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** Prefix an absolute app path (e.g. "/samples/x.jpg") with the deployment base path. */
export function withBase(path: string) {
  return path.startsWith("/") && !path.startsWith("//") ? BASE_PATH + path : path;
}
