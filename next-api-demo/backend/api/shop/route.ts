import { loadShopCatalog } from "@/backend/services/catalog";
import { parseCatalogFilters } from "@/shared/catalog-filters";

// The shop page's products, categories and biggest discount in one answer. Anyone can ask.
export async function GET(request: Request) {
  return Response.json(await loadShopCatalog(parseCatalogFilters(Object.fromEntries(new URL(request.url).searchParams))));
}
