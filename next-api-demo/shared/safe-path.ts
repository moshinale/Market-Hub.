// Only follow links to pages on this site, so a crafted login link cannot send people elsewhere.
export function getSafePath(value: string | undefined) {
  if (!value?.startsWith("/")) return null;
  try {
    const url = new URL(value, "http://site.invalid");
    if (url.origin !== "http://site.invalid" || url.pathname.startsWith("//")) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
