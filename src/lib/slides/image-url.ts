// Remote images are served through our own proxy: same origin (needed for
// PDF/PPTX export), cached, and the visitor's IP is not leaked to third parties.
export function imageSrc(url: string | undefined | null): string {
  if (!url) return "";
  if (url.startsWith("/") || url.startsWith("data:") || url.startsWith("blob:")) return url;
  return `/api/img?u=${encodeURIComponent(url)}`;
}
