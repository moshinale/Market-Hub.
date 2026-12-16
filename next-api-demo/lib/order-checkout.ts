import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export const orderInputSchema = z.object({
  shippingName: z.string().trim().min(2).max(100),
  shippingAddress: z.string().trim().min(5).max(240),
  shippingCity: z.string().trim().min(2).max(100),
  paymentMethod: z.enum(["cod", "card", "card_demo"]),
  items: z.array(z.object({
    productId: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().min(1).max(99),
  })).min(1).max(50),
}).superRefine((value, context) => {
  const ids = value.items.map((item) => item.productId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Your order contains duplicate products." });
  }
});

type ProductTransaction = Pick<Prisma.TransactionClient, "product">;

export class InsufficientStockError extends Error {}
export class ProductServiceError extends Error {}

export type PricedOrderItem = {
  productId: number;
  title: string;
  unitPrice: number;
  quantity: number;
  thumbnail: string;
};

// Read prices from our catalog, not the browser cart, so clients cannot set their own prices.
export async function getPricedOrderItems(
  requested: Array<{ productId: number; quantity: number }>,
  database: ProductTransaction = prisma,
): Promise<PricedOrderItem[]> {
  const products = await database.product.findMany({
    where: {
      id: { in: requested.map((item) => item.productId) },
      isActive: true,
    },
  });
  const productsById = new Map(products.map((product) => [product.id, product]));

  return requested.map(({ productId, quantity }) => {
    const product = productsById.get(productId);
    if (!product) throw new ProductServiceError("A product is no longer available.");

    const unitPrice = Math.round(product.price * (1 - product.discountPercentage / 100) * 100) / 100;
    return { productId, title: product.title, unitPrice, quantity, thumbnail: product.thumbnail };
  });
}

// Decrease available inventory conditionally inside the order transaction. The stock condition
// prevents two customers from buying the last item at the same time.
export async function reserveProductStock(database: ProductTransaction, items: PricedOrderItem[]) {
  for (const item of items) {
    const result = await database.product.updateMany({
      where: { id: item.productId, isActive: true, stock: { gte: item.quantity } },
      data: { stock: { decrement: item.quantity } },
    });

    if (result.count !== 1) {
      const product = await database.product.findUnique({ where: { id: item.productId } });
      if (!product || !product.isActive) {
        throw new ProductServiceError("A product is no longer available.");
      }
      throw new InsufficientStockError(`Only ${product.stock} of ${product.title} are currently available.`);
    }
  }
}

export function getOrderTotal(items: PricedOrderItem[]) {
  const subtotal = Math.round(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) * 100) / 100;
  const delivery = subtotal === 0 || subtotal >= 50 ? 0 : 5.99;
  return Math.round((subtotal + delivery) * 100) / 100;
}

export function createTrackingCode() {
  return `MH-${randomBytes(4).toString("hex").toUpperCase()}`;
}
