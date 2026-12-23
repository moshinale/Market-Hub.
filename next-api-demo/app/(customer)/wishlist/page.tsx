import type { Metadata } from "next";
import { redirect } from "next/navigation";
import WishlistPage from "@/frontend/pages/WishlistPage";
import { getProductsByIds } from "@/backend/services/catalog";
import { wishlistProductsQuery, wishlistQuery } from "@/frontend/data/queries";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { getCurrentUser } from "@/backend/auth/session";
import { getWishlistIds } from "@/backend/services/wishlist";

export const metadata: Metadata = { title: "MarketHub | Wishlist" };

export default async function Wishlist() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/wishlist");
  if (user.role !== "customer") redirect(`/dashboard/${user.role}`);
  const productIds = await getWishlistIds(user.id);
  const cache = createServerCache();
  cache.setQueryData(wishlistQuery(user.id).queryKey, productIds);
  cache.setQueryData(wishlistProductsQuery(user.id).queryKey, await getProductsByIds(productIds));
  return (
    <WithServerCache cache={cache}>
      <WishlistPage user={{ id: user.id, name: user.name, role: user.role }} embedded />
    </WithServerCache>
  );
}
