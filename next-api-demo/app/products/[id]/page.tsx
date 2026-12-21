import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import ProductDetail from "@/app/products/[id]/ProductDetail";
import { prisma } from "@/lib/prisma";
import { getActiveProductById } from "@/lib/products";
import { getReviews, hasReceivedProduct } from "@/lib/reviews";
import { getCurrentUser } from "@/lib/session";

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
  const [reviews, canReview, ownReview, wishlistItem] = await Promise.all([
    getReviews(product.id),
    customerId ? hasReceivedProduct(customerId, product.id) : false,
    customerId ? prisma.review.findUnique({ where: { productId_userId: { productId: product.id, userId: customerId } }, select: { id: true, rating: true, comment: true } }) : null,
    customerId ? prisma.wishlistItem.findUnique({ where: { userId_productId: { userId: customerId, productId: product.id } } }) : null,
  ]);

  return (
    <ProductDetail
      product={product}
      user={user && { id: user.id, name: user.name, role: user.role }}
      reviews={reviews}
      canReview={canReview}
      ownReview={ownReview}
      savedToWishlist={Boolean(wishlistItem)}
    />
  );
}
