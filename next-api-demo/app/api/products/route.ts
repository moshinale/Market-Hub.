import { loadMarketplaceProducts } from "@/lib/products";

export const runtime = "nodejs";

// Return only active products so archived inventory disappears from the storefront.
export async function GET() {
  const result = await loadMarketplaceProducts();
  if (result.error) {
    return Response.json({ error: result.error }, { status: 503 });
  }
  return Response.json({ products: result.products });
}
