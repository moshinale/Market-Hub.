import { getProductsByIds, searchCatalog } from "@/backend/services/catalog";
import { parseCatalogFilters } from "@/shared/catalog-filters";

// Public catalog API. Only active products are returned.
//   /api/products?search=phone&category=smartphones&sort=price-low&page=2
//   /api/products?ids=1,2,3
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const ids = params.get("ids");
    if (ids !== null) {
      const wanted = [...new Set(ids.split(",").map(Number))].filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 50);
      return Response.json({ products: await getProductsByIds(wanted) });
    }
    const limit = Number(params.get("limit"));
    const pageSize = Number.isInteger(limit) && limit >= 1 && limit <= 50 ? limit : undefined;
    return Response.json(await searchCatalog(parseCatalogFilters(Object.fromEntries(params)), pageSize));
  } catch (error) {
    console.error("[GET /api/products] Failed to load products:", error);
    return Response.json({ error: "Products could not be loaded from the shop database." }, { status: 503 });
  }
}
