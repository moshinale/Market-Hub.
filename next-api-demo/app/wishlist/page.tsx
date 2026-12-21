import type { Metadata } from "next";
import { redirect } from "next/navigation";
import WishlistPage from "@/app/wishlist/WishlistPage";
import { getProductsByIds } from "@/lib/catalog";
import { wishlistQuery } from "@/lib/queries";
import { createServerCache, WithServerCache } from "@/lib/server-cache";
import { getCurrentUser } from "@/lib/session";
import { getWishlistIds } from "@/lib/wishlist";

export const metadata: Metadata = { title: "MarketHub | Wishlist" };

export default async function Wishlist() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/wishlist");
  if (user.role !== "customer") redirect(`/dashboard/${user.role}`);
  const productIds = await getWishlistIds(user.id);
  const cache = createServerCache();
  cache.setQueryData(wishlistQuery(user.id).queryKey, productIds);
  return (
    <WithServerCache cache={cache}>
      <WishlistPage user={{ id: user.id, name: user.name, role: user.role }} initialProducts={await getProductsByIds(productIds)} />
    </WithServerCache>
  );
}
