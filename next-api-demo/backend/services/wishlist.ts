import "server-only";

import { prisma } from "@/backend/database/prisma";

// IDs of the products a customer saved, newest first.
export async function getWishlistIds(userId: number) {
  const items = await prisma.wishlistItem.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { productId: true } });
  return items.map((item) => item.productId);
}
