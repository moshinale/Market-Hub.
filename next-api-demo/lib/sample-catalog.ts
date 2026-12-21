import "server-only";

import { z } from "zod";
import { MAX_ORDER_QUANTITY } from "@/lib/order-quantity";
import { prisma } from "@/lib/prisma";

const SAMPLE_PRODUCTS_URL = "https://dummyjson.com/products?limit=100";
const SAMPLE_PRODUCTS_TIMEOUT_MS = 8_000;

const sampleProductSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  description: z.string().default(""),
  category: z.string().min(1),
  brand: z.string().optional(),
  sku: z.string().optional(),
  price: z.number().positive(),
  discountPercentage: z.number().min(0).max(100),
  rating: z.number().min(0).max(5).default(0),
  stock: z.number().int().nonnegative(),
  thumbnail: z.string().url(),
  images: z.array(z.string().url()).default([]),
  warrantyInformation: z.string().optional(),
  shippingInformation: z.string().optional(),
  returnPolicy: z.string().optional(),
  minimumOrderQuantity: z.number().int().positive().default(1),
  weight: z.number().optional(),
  dimensions: z.object({ width: z.number(), height: z.number(), depth: z.number() }).optional(),
  reviews: z.array(z.object({
    rating: z.number(),
    comment: z.string(),
    date: z.string(),
    reviewerName: z.string(),
  })).default([]),
});

// Import demo products only when the whole catalog is empty. The transaction rechecks
// this so simultaneous customer requests cannot create duplicate sample rows.
export async function importSampleCatalogIfEmpty(): Promise<number | null> {
  if (await prisma.product.count() > 0) return null;

  const response = await fetch(SAMPLE_PRODUCTS_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(SAMPLE_PRODUCTS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Sample catalog service returned an error.");

  const payload = await response.json() as { products?: unknown };
  const parsed = z.array(sampleProductSchema).safeParse(payload.products);
  if (!parsed.success || parsed.data.length === 0) {
    throw new Error("The sample catalog had an unexpected format.");
  }

  const importedProductIds = parsed.data.map((product) => product.id);
  return prisma.$transaction(async (transaction) => {
    if (await transaction.product.count() > 0) return null;

    // Preserve existing demo orders made before product inventory was introduced.
    const existingOrders = await transaction.order.findMany({
      where: { status: { not: "cancelled" } },
      select: { id: true },
    });
    const orderIds = existingOrders.map((order) => order.id);
    const previousItems = orderIds.length
      ? await transaction.orderItem.findMany({
          where: { orderId: { in: orderIds } },
          select: { productId: true, quantity: true },
        })
      : [];
    const previouslySold = new Map<number, number>();
    for (const item of previousItems) {
      previouslySold.set(item.productId, (previouslySold.get(item.productId) ?? 0) + item.quantity);
    }

    const inserted = await transaction.product.createMany({
      data: parsed.data.map((product) => {
        const stock = Math.max(0, product.stock - (previouslySold.get(product.id) ?? 0));
        return {
          id: product.id,
          title: product.title,
          description: product.description,
          category: product.category,
          brand: product.brand ?? null,
          sku: product.sku || null,
          price: product.price,
          discountPercentage: product.discountPercentage,
          rating: product.rating,
          stock,
          thumbnail: product.thumbnail,
          imagesJson: JSON.stringify(product.images.length ? product.images : [product.thumbnail]),
          warrantyInformation: product.warrantyInformation ?? null,
          shippingInformation: product.shippingInformation ?? null,
          returnPolicy: product.returnPolicy ?? null,
          // Some samples ask for more than they have in stock, which nobody could buy.
          minimumOrderQuantity: Math.min(product.minimumOrderQuantity, Math.max(1, stock), MAX_ORDER_QUANTITY),
          weight: product.weight ?? null,
          dimensionsJson: product.dimensions ? JSON.stringify(product.dimensions) : null,
          reviewsJson: JSON.stringify(product.reviews),
          isActive: true,
        };
      }),
    });

    if (orderIds.length > 0) {
      // Imported stock already accounts for these old sales; mark the lines so a later
      // cancellation returns the reserved quantities correctly.
      await transaction.orderItem.updateMany({
        where: { orderId: { in: orderIds }, productId: { in: importedProductIds } },
        data: { inventoryReserved: true },
      });
    }

    return inserted.count;
  });
}
