import type { Metadata } from "next";
import Storefront from "@/frontend/pages/Storefront";
import { getBiggestDiscount, getCategories, parseCatalogFilters, searchCatalog, seedDemoCatalog } from "@/backend/services/catalog";
import { prisma } from "@/backend/database/prisma";
import { getCurrentUser } from "@/backend/auth/session";
import { wishlistQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { isStripeConfigured } from "@/backend/services/stripe-payments";
import { getWishlistIds } from "@/backend/services/wishlist";

export const metadata: Metadata = {
  title: "MarketHub | Shop",
  description: "Browse everyday finds from MarketHub. No account needed to look around.",
};

async function loadCatalog(filters: ReturnType<typeof parseCatalogFilters>) {
  try {
    let categories = await getCategories();
    if (categories.length === 0) {
      await seedDemoCatalog();
      categories = await getCategories();
    }
    const [catalog, biggestDiscount] = await Promise.all([searchCatalog(filters), getBiggestDiscount()]);
    return { catalog, categories, biggestDiscount, error: "" };
  } catch (error) {
    console.error("[/shop] Could not load the catalog:", error);
    return { catalog: { products: [], total: 0, page: 1, pageCount: 1 }, categories: [], biggestDiscount: 0, error: "Products could not be loaded from the shop database." };
  }
}

// The public storefront. Anyone can browse; only customers see their own orders and addresses.
export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const filters = parseCatalogFilters(await searchParams);
  const user = await getCurrentUser();
  const customerId = user?.role === "customer" ? user.id : null;

  const [{ catalog, categories, biggestDiscount, error }, wishlistIds, recentOrders, addresses] = await Promise.all([
    loadCatalog(filters),
    customerId ? getWishlistIds(customerId) : [],
    customerId ? prisma.order.findMany({
      where: { userId: customerId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, status: true, total: true, createdAt: true, items: { select: { id: true, title: true, quantity: true } } },
    }) : [],
    customerId ? prisma.address.findMany({
      where: { userId: customerId },
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      select: { id: true, label: true, recipientName: true, streetAddress: true, city: true, phone: true, isDefault: true },
    }) : [],
  ]);

  const cache = createServerCache();
  if (customerId) cache.setQueryData(wishlistQuery(customerId).queryKey, wishlistIds);
  return (
    <WithServerCache cache={cache}>
      <Storefront
        user={user && { id: user.id, name: user.name, role: user.role }}
        filters={filters}
        catalog={catalog}
        categories={categories}
        biggestDiscount={biggestDiscount}
        error={error}
        recentOrders={recentOrders}
        addresses={addresses}
        cardPaymentsEnabled={isStripeConfigured()}
      />
    </WithServerCache>
  );
}
