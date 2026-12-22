import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import ProductDetail from "@/frontend/pages/ProductDetail";
import { getActiveProductById } from "@/backend/services/products";
import { productQuery, reviewsQuery, wishlistQuery } from "@/frontend/data/queries";
import { getProductReviews } from "@/backend/services/reviews";
import { createServerCache, WithServerCache } from "@/frontend/data/server-cache";
import { getCurrentUser } from "@/backend/auth/session";
import { getWishlistIds } from "@/backend/services/wishlist";

// Archived and unknown products are not available on the public page.
// cache() lets the page and its metadata share one database read.
const loadProduct = cache(async (id: string) => /^\d{1,15}$/.test(id) && Number(id) > 0 ? getActiveProductById(Number(id)) : null);

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const product = await loadProduct((await params).id);
  return product ? { title: `${product.title} | MarketHub`, description: product.description.slice(0, 160) } : { title: "Product not found | MarketHub" };
}

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const product = await loadProduct((await params).id);
  if (!product) notFound();

  const user = await getCurrentUser();
  const customerId = user?.role === "customer" ? user.id : null;
  const [reviews, wishlistIds] = await Promise.all([
    getProductReviews(product.id, customerId),
    customerId ? getWishlistIds(customerId) : [],
  ]);

  const cache = createServerCache();
  cache.setQueryData(productQuery(product.id).queryKey, product);
  cache.setQueryData(reviewsQuery(product.id, customerId).queryKey, reviews);
  if (customerId) cache.setQueryData(wishlistQuery(customerId).queryKey, wishlistIds);
  return (
    <WithServerCache cache={cache}>
      <ProductDetail productId={product.id} user={user && { id: user.id, name: user.name, role: user.role }} />
    </WithServerCache>
  );
}
