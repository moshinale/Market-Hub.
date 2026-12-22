import "server-only";

import { prisma } from "@/backend/database/prisma";
import type { Prisma } from "@/backend/generated/prisma/client";
import type { ProductReviews, PublicReview } from "@/shared/types/api";

// Show "Sara K." instead of a customer's full name on public pages.
export function publicName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts.at(-1)![0].toUpperCase()}.` : parts[0];
}

// Only somebody who received the product may review it.
export async function hasReceivedProduct(userId: number, productId: number) {
  const delivered = await prisma.orderItem.findFirst({ where: { productId, order: { userId, status: "delivered" } }, select: { id: true } });
  return Boolean(delivered);
}

export async function getReviews(productId: number): Promise<PublicReview[]> {
  const reviews = await prisma.review.findMany({
    where: { productId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 30,
    include: { user: { select: { name: true } } },
  });
  return reviews.map((review) => ({
    id: review.id, rating: review.rating, comment: review.comment,
    reviewerName: publicName(review.user.name), date: review.updatedAt.toISOString(),
  }));
}

// The review this customer already wrote, so the page can offer to change it.
export function getOwnReview(userId: number, productId: number) {
  return prisma.review.findUnique({ where: { productId_userId: { productId, userId } }, select: { id: true, rating: true, comment: true } });
}

// Everything the reviews area needs. A signed-in customer also learns if they may review and what they wrote.
export async function getProductReviews(productId: number, customerId: number | null): Promise<ProductReviews> {
  const [reviews, canReview, ownReview] = await Promise.all([
    getReviews(productId),
    customerId ? hasReceivedProduct(customerId, productId) : false,
    customerId ? getOwnReview(customerId, productId) : null,
  ]);
  return { reviews, canReview, ownReview };
}

// Save the average on the product so the catalog can sort by it without reading every review.
export async function refreshProductRating(database: Pick<Prisma.TransactionClient, "review" | "product">, productId: number) {
  const { _avg, _count } = await database.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: { _all: true } });
  await database.product.update({ where: { id: productId }, data: { reviewCount: _count._all, reviewAverage: _avg.rating } });
}
