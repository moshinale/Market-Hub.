import type { Prisma } from "@/backend/generated/prisma/client";

type ReleasableOrder = {
  couponCode: string | null;
  items: Array<{ id: number; productId: number; quantity: number; inventoryReserved: boolean }>;
};

// Every cancelled, failed, or expired order gives its reserved stock and coupon use back here.
export async function releaseOrder(
  transaction: Pick<Prisma.TransactionClient, "product" | "orderItem" | "coupon">,
  order: ReleasableOrder,
) {
  for (const item of order.items) {
    if (!item.inventoryReserved) continue;
    await transaction.product.updateMany({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
    await transaction.orderItem.update({ where: { id: item.id }, data: { inventoryReserved: false } });
  }
  if (order.couponCode) {
    await transaction.coupon.updateMany({ where: { code: order.couponCode, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  }
}
