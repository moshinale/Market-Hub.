import type { Metadata } from "next";
import Storefront from "@/frontend/pages/Storefront";
import { getRecentOrders, getSavedAddresses } from "@/backend/services/account";
import { loadShopCatalog } from "@/backend/services/catalog";
import { parseCatalogFilters } from "@/shared/catalog-filters";
import { getCurrentUser } from "@/backend/auth/session";
import { wishlistQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { isStripeConfigured } from "@/backend/services/stripe-payments";
import { getWishlistIds } from "@/backend/services/wishlist";

export const metadata: Metadata = {
  title: "MarketHub | Shop",
  description: "Browse everyday finds from MarketHub. No account needed to look around.",
};

// The public storefront. Anyone can browse; only customers see their own orders and addresses.
export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const filters = parseCatalogFilters(await searchParams);
  const user = await getCurrentUser();
  const customerId = user?.role === "customer" ? user.id : null;

  const [{ catalog, categories, biggestDiscount, error }, wishlistIds, recentOrders, addresses] = await Promise.all([
    loadShopCatalog(filters),
    customerId ? getWishlistIds(customerId) : [],
    customerId ? getRecentOrders(customerId) : [],
    customerId ? getSavedAddresses(customerId) : [],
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
