import type { Metadata } from "next";
import Storefront from "@/frontend/pages/Storefront";
import { getRecentOrders, getSavedAddresses } from "@/backend/services/account";
import { loadShopCatalog } from "@/backend/services/catalog";
import { parseCatalogFilters } from "@/shared/catalog-filters";
import { getCurrentUser } from "@/backend/auth/session";
import { addressesQuery, recentOrdersQuery, shopQuery, wishlistQuery } from "@/frontend/data/queries";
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

  const [shop, wishlistIds, recentOrders, addresses] = await Promise.all([
    loadShopCatalog(filters),
    customerId ? getWishlistIds(customerId) : [],
    customerId ? getRecentOrders(customerId) : [],
    customerId ? getSavedAddresses(customerId) : [],
  ]);

  // The same keys the screen uses, so it starts with this data and does not ask the API again.
  const cache = createServerCache();
  cache.setQueryData(shopQuery(filters).queryKey, shop);
  if (customerId) {
    cache.setQueryData(wishlistQuery(customerId).queryKey, wishlistIds);
    cache.setQueryData(recentOrdersQuery(customerId).queryKey, recentOrders);
    cache.setQueryData(addressesQuery(customerId).queryKey, addresses);
  }
  return (
    <WithServerCache cache={cache}>
      <Storefront user={user && { id: user.id, name: user.name, role: user.role }} filters={filters} cardPaymentsEnabled={isStripeConfigured()} />
    </WithServerCache>
  );
}
