import "server-only";

import { prisma } from "@/backend/database/prisma";
import { MAX_ORDER_QUANTITY } from "@/shared/order-quantity";
import { toProductView } from "@/backend/services/products";
import type { Prisma } from "@/backend/generated/prisma/client";

// Matches the most products one order can hold.
export const MAX_CART_LINES = 50;

type CartEntry = { productId: number; quantity: number };

// Saved carts hold quantities only, so prices and stock are always current.
export async function getSavedCart(userId: number) {
  const items = await prisma.cartItem.findMany({
    where: { userId, product: { isActive: true } },
    orderBy: [{ createdAt: "asc" }, { productId: "asc" }],
    include: { product: true },
  });
  return items.map((item) => ({ ...toProductView(item.product), reviews: undefined, quantity: item.quantity }));
}

// Returns an error message, or null when the line was saved.
export async function saveCartLine(userId: number, { productId, quantity }: CartEntry) {
  if (quantity === 0) {
    await prisma.cartItem.deleteMany({ where: { userId, productId } });
    return null;
  }
  return prisma.$transaction(async (transaction) => {
    const [product, otherLines] = await Promise.all([
      transaction.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } }),
      transaction.cartItem.count({ where: { userId, productId: { not: productId } } }),
    ]);
    if (!product) return "This product is no longer available.";
    if (otherLines >= MAX_CART_LINES) return `A cart can hold up to ${MAX_CART_LINES} different products.`;
    await transaction.cartItem.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId, quantity },
      update: { quantity },
    });
    return null;
  });
}

// Add a cart built before signing in. Keeping the larger quantity means that
// merging the same cart twice never doubles it.
export async function mergeIntoSavedCart(userId: number, entries: CartEntry[]) {
  await prisma.$transaction(async (transaction) => {
    const [saved, products] = await Promise.all([
      transaction.cartItem.findMany({ where: { userId } }),
      transaction.product.findMany({ where: { id: { in: entries.map((entry) => entry.productId) }, isActive: true }, select: { id: true } }),
    ]);
    const quantities = new Map(saved.map((item) => [item.productId, item.quantity]));
    const available = new Set(products.map((product) => product.id));
    for (const { productId, quantity } of entries) {
      const current = quantities.get(productId);
      if (!available.has(productId) || (current === undefined && quantities.size >= MAX_CART_LINES)) continue;
      const merged = Math.min(MAX_ORDER_QUANTITY, Math.max(current ?? 0, quantity));
      quantities.set(productId, merged);
      await transaction.cartItem.upsert({
        where: { userId_productId: { userId, productId } },
        create: { userId, productId, quantity: merged },
        update: { quantity: merged },
      });
    }
  });
}

// After an order is placed, only the products in that order leave the cart.
export function removeFromSavedCart(database: Pick<Prisma.TransactionClient, "cartItem">, userId: number, items: Array<{ productId: number }>) {
  return database.cartItem.deleteMany({ where: { userId, productId: { in: items.map((item) => item.productId) } } });
}
