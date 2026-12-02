import { withBase } from "../base-path";

// Images are loaded directly in the browser. Uploaded images are stored inline
// as data URLs; web images come from CORS-enabled hosts (Wikimedia Commons).
export function imageSrc(url: string | undefined | null): string {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (url.startsWith("/")) return withBase(url);
  return url;
}
