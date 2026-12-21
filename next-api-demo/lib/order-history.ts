import type { Prisma } from "@/generated/prisma/client";

// Save one row per status change, inside the same transaction as the change itself.
// actorId is empty when Stripe or the system made the change.
export function recordOrderStatus(
  transaction: Pick<Prisma.TransactionClient, "orderStatusEvent">,
  orderId: number,
  status: string,
  actorId: number | null = null,
) {
  return transaction.orderStatusEvent.create({ data: { orderId, status, actorId } });
}

// Everything the tracking page needs to draw an order.
export const orderTrackingInclude = {
  items: true,
  statusEvents: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { status: true, createdAt: true, actor: { select: { name: true } } },
  },
} satisfies Prisma.OrderInclude;

type TrackedOrder = { statusEvents: Array<{ status: string; createdAt: Date }> };

// Customers see when a step happened, but not which staff member did it.
export function hideStaffNames<T extends TrackedOrder>(order: T) {
  return { ...order, statusEvents: order.statusEvents.map(({ status, createdAt }) => ({ status, createdAt })) };
}
