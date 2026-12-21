import type { Prisma } from "@/generated/prisma/client";

type ReleasableOrder = {
  items: Array<{ id: number; productId: number; quantity: number; inventoryReserved: boolean }>;
};

// Every cancelled, failed, or expired order gives its reserved stock back through this function.
export async function releaseOrder(
  transaction: Pick<Prisma.TransactionClient, "product" | "orderItem">,
  order: ReleasableOrder,
) {
  for (const item of order.items) {
    if (!item.inventoryReserved) continue;
    await transaction.product.updateMany({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
    await transaction.orderItem.update({ where: { id: item.id }, data: { inventoryReserved: false } });
  }
}
