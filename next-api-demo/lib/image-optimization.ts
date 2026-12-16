/**
 * Only optimize image hosts declared in next.config.ts. Admins can still enter
 * other HTTPS URLs; those are loaded directly so Next Image does not reject
 * them for missing remote-host configuration.
 */
export function shouldOptimizeProductImage(source: string): boolean {
  if (source.startsWith("/")) return true;

  try {
    const url = new URL(source);
    return url.protocol === "https:"
      && url.hostname === "cdn.dummyjson.com"
      && url.pathname.startsWith("/product-images/");
  } catch {
    return false;
  }
}
